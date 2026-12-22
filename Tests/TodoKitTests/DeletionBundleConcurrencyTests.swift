import Fluent
import MySQLNIO
import SQLKit
import XCTVapor
@testable import TodoKit

/// Card DCF70AB8: deciding several deletion requests (several bundle cards tapped one after the other) answered HTTP 500.
final class DeletionBundleConcurrencyTests: XCTestCase {
    private static let scopes = "projects:read tasks:read tasks:write comments:write attachments:read attachments:write"

    private func requested(_ f: OAuthFixture, _ access: String, _ title: String, _ count: Int) async throws -> [String] {
        let t = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: title, details: "")
        try await t.save(on: f.test.app.db)
        var ids: [String] = []
        for n in 1...count {
            let a = Attachment()
            a.id = UUID(); a.taskID = try t.requireID(); a.ownerID = try f.user.requireID()
            a.filename = "bild-\(n).png"; a.role = "result"; a.mediaType = "image/png"; a.size = 12
            a.checksum = String(repeating: "a", count: 64); a.status = "complete"; a.objectKey = "k\(UUID().uuidString)"
            try await a.save(on: f.test.app.db)
            ids.append(try a.requireID().uuidString)
        }
        let args: [String: Any] = ["attachmentIDs": ids, "reason": "Ersetzt."]
        let r = try await f.rpc("tools/call", ["name": "delete_attachments", "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any])
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        let json = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any], text)
        return try XCTUnwrap(json["actionRequestIDs"] as? [String], text)
    }

    private func decideAtOnce(_ decisions: [String], bundles: Int = 6, each: Int = 8) async throws {
        let f = try await OAuthFixture.make()
        do {
            let access = try await f.tokens(scope: Self.scopes).access
            var calls: [Data] = []
            for n in 0..<bundles {
                let ids = try await requested(f, access, "Karte \(n)", each)
                calls.append(try JSONSerialization.data(withJSONObject: ["decision": decisions[n % decisions.count], "ids": ids] as [String: Any]))
            }
            let test = f.test, session = f.session
            let replies = try await withThrowingTaskGroup(of: (HTTPStatus, String).self) { group in
                for body in calls {
                    group.addTask {
                        let r = try await test.rawReply(.POST, "/v1/action-requests/decide", body: body, token: session)
                        return (r.status, r.text)
                    }
                }
                return try await group.reduce(into: []) { $0.append($1) }
            }
            for (status, text) in replies {
                XCTAssertEqual(status, .ok, text)
                XCTAssertFalse(text.contains("\"failed\""), text)
            }
            let open = try await ActionRequest.query(on: f.test.app.db).filter(\.$state == "pending").count()
            XCTAssertEqual(open, 0)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    /// One request the database refuses must not turn the whole batch into HTTP 500 with the rest unreported.
    func testOneBrokenRequestDoesNotAnswer500AndTheOthersRun() async throws {
        for (decision, done) in [("confirm", "executed"), ("reject", "rejected")] {
            let f = try await OAuthFixture.make()
            do {
                let access = try await f.tokens(scope: Self.scopes).access
                let ids = try await requested(f, access, "Karte", 3)
                try await breakUpdates(of: ids[1], f)
                let body: [String: Any] = ["decision": decision, "ids": ids]
                let r = try await f.test.json(.POST, "/v1/action-requests/decide", body, token: f.session)
                XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
                let results = r.body?["results"] as? [[String: Any]] ?? []
                XCTAssertEqual(results.map { $0["code"] as? String == "server_error" }, [false, true, false], "\(results)")
                XCTAssertEqual([results.first?["state"] as? String, results.last?["state"] as? String], [done, done])
                let open = try await ActionRequest.query(on: f.test.app.db).filter(\.$state == "pending").all().map { try $0.requireID().uuidString }
                XCTAssertEqual(open, [ids[1]], "the broken one stays open and can be decided again")
            } catch { await f.test.shutdown(); throw error }
            await f.test.shutdown()
        }
    }

    /// Another 500 on this route has to be findable in the server log by one fixed word.
    func testServerErrorsOfDecideAreMarkedInTheLog() async throws {
        let f = try await OAuthFixture.make()
        do {
            let access = try await f.tokens(scope: Self.scopes).access
            let ids = try await requested(f, access, "Karte", 2)
            try await breakUpdates(of: ids[1], f)
            let log = DecideLogLines()
            f.test.app.logger = Logger(label: "test") { _ in DecideLogHandler(lines: log) }
            let body: [String: Any] = ["decision": "confirm", "ids": ids]
            _ = try await f.test.json(.POST, "/v1/action-requests/decide", body, token: f.session)
            let item = log.all.filter { $0.contains("action_requests.decide_item_failed") }
            XCTAssertEqual(item.count, 1, "\(log.all)")
            XCTAssertTrue(item.first?.contains(ids[1]) == true && item.first?.contains("broken row") == true, "\(item)")
            // A failure before the first entry (here: the sessions cannot be read) still answers 500, and says where.
            let sql = try XCTUnwrap(f.test.app.db as? any SQLDatabase)
            try await sql.raw("ALTER TABLE \(unsafeRaw: UserSession.schema) RENAME TO sessions_gone").run()
            let broken = try await f.test.json(.POST, "/v1/action-requests/decide", body, token: f.session)
            XCTAssertEqual(broken.status, .internalServerError)
            XCTAssertEqual(log.all.filter { $0.contains("action_requests.decide_failed") }.count, 1, "\(log.all)")
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func breakUpdates(of id: String, _ f: OAuthFixture) async throws {
        let found = try await ActionRequest.find(UUID(uuidString: id), on: f.test.app.db)
        let row = try XCTUnwrap(found)
        row.summary = "kaputt"
        try await row.save(on: f.test.app.db)
        if let mysql = f.test.app.db as? any MySQLDatabase {
            _ = try await mysql.simpleQuery("CREATE TRIGGER broken BEFORE UPDATE ON action_requests FOR EACH ROW IF OLD.summary = 'kaputt' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'broken row'; END IF").get()
        } else {
            let sql = try XCTUnwrap(f.test.app.db as? any SQLDatabase)
            try await sql.raw("CREATE TRIGGER broken BEFORE UPDATE ON action_requests WHEN OLD.summary = 'kaputt' BEGIN SELECT RAISE(ABORT, 'broken row'); END").run()
        }
    }

    /// The cause on MariaDB (snapshot isolation): an agent writes to the card while the confirmation runs, the database
    /// answers "Record has changed since last read ... try restarting transaction". The confirmation has to run again.
    func testWriteOnTheCardDuringConfirmationDoesNotLoseIt() async throws {
        try XCTSkipUnless(TestApp.useMariaDB, "SQLite serialises writers")
        let f = try await OAuthFixture.make()
        do {
            let access = try await f.tokens(scope: Self.scopes).access
            let ids = try await requested(f, access, "Karte", 2)
            let first = try await TodoTask.query(on: f.test.app.db).first()
            let taskID = try XCTUnwrap(first?.id), userID = try f.user.requireID()
            let agent = try await f.test.replica()
            let (locked, signal) = AsyncStream.makeStream(of: Void.self)
            async let write: Void = agent.app.db.transaction { tx in
                try await lockRow(table: TodoTask.schema, id: taskID, on: tx)
                signal.yield()
                try await Task.sleep(for: .seconds(2))
                try await appendActivity(taskID: taskID, actorType: .person, actorID: userID, kind: "comment.created", subjectID: nil, on: tx)
            }
            for await _ in locked { break }
            let body: [String: Any] = ["decision": "confirm", "ids": ids]
            let r = try await f.test.json(.POST, "/v1/action-requests/decide", body, token: f.session)
            try await write
            await agent.shutdown()
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            XCTAssertEqual((r.body?["results"] as? [[String: Any]])?.map { $0["state"] as? String }, ["executed", "executed"], "\(r.body ?? [:])")
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testDecidingSeveralBundlesAtOnce() async throws { try await decideAtOnce(["confirm", "reject"]) }
}

private final class DecideLogLines: @unchecked Sendable {
    private let lock = NSLock()
    private var lines: [String] = []
    func add(_ line: String) { lock.withLock { lines.append(line) } }
    var all: [String] { lock.withLock { lines } }
}

private struct DecideLogHandler: LogHandler {
    let lines: DecideLogLines
    var metadata: Logger.Metadata = [:]
    var logLevel: Logger.Level = .info
    subscript(metadataKey key: String) -> Logger.Metadata.Value? {
        get { metadata[key] }
        set { metadata[key] = newValue }
    }
    func log(level: Logger.Level, message: Logger.Message, metadata: Logger.Metadata?, source: String, file: String, function: String, line: UInt) {
        lines.add("\(level) \(message)")
    }
}
