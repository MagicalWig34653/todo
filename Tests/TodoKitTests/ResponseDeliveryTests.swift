import Fluent
import Foundation
import XCTVapor
@testable import TodoKit

/// Compression, list validators, slim lists and database pool size (card 0192C7E4).
final class ResponseDeliveryTests: AttachmentTestBase {
    private struct Reply {
        var status: HTTPStatus = .ok
        var headers = HTTPHeaders()
        var body = Data()
        func json() throws -> Any { try JSONSerialization.jsonObject(with: body) }
    }

    private func get(_ t: TestApp, _ path: String, token: String?, headers: [(String, String)] = [], running: Bool = false, method: HTTPMethod = .GET) async throws -> Reply {
        var reply = Reply()
        let tester = running ? try t.app.testable(method: .running(port: 0)) : try t.app.testable()
        try await tester.test(method, path, beforeRequest: { req in
            if let token { req.headers.bearerAuthorization = .init(token: token) }
            for (name, value) in headers { req.headers.replaceOrAdd(name: name, value: value) }
        }, afterResponse: { res async in
            reply = Reply(status: res.status, headers: res.headers, body: Data(res.body.readableBytesView))
        })
        return reply
    }

    private func post(_ t: TestApp, _ path: String, token: String, body: [String: String]) async throws -> HTTPStatus {
        var status = HTTPStatus.imATeapot
        try await t.app.testable().test(.POST, path, beforeRequest: { req in
            req.headers.bearerAuthorization = .init(token: token)
            try req.content.encode(body)
        }, afterResponse: { res async in status = res.status })
        return status
    }

    func testListsAreRevalidatedAndCompressedAndCarryTheirDuration() async throws {
        let (t, _, _, task, a, b) = try await fixture()
        defer { Task { await t.shutdown() } }
        let stored = try await TodoTask.find(task, on: t.app.db)
        let row = try XCTUnwrap(stored)
        row.details = String(repeating: "a long description ", count: 200)
        try await row.save(on: t.app.db)

        let first = try await get(t, "/v1/tasks?projectID=\(row.projectID)", token: a)
        XCTAssertEqual(first.status, .ok)
        XCTAssertEqual(first.headers.first(name: .cacheControl), "private, no-cache")
        XCTAssertTrue(first.headers.first(name: "Server-Timing")?.hasPrefix("app;dur=") == true)
        let tag = try XCTUnwrap(first.headers.first(name: .eTag))
        let again = try await get(t, "/v1/tasks?projectID=\(row.projectID)", token: a, headers: [("If-None-Match", tag)])
        XCTAssertEqual(again.status, .notModified)
        XCTAssertTrue(again.body.isEmpty)
        let foreign = try await get(t, "/v1/tasks?projectID=\(row.projectID)", token: b, headers: [("If-None-Match", tag)])
        XCTAssertEqual(foreign.status, .notFound)

        row.title = "changed"
        try await row.save(on: t.app.db)
        let changed = try await get(t, "/v1/tasks?projectID=\(row.projectID)", token: a, headers: [("If-None-Match", tag)])
        XCTAssertEqual(changed.status, .ok)

        let packed = try await get(t, "/v1/tasks?projectID=\(row.projectID)", token: a, headers: [("Accept-Encoding", "gzip")], running: true)
        XCTAssertEqual(packed.headers.first(name: .contentEncoding), "gzip")
        // Sign-in answers stay uncompressed even when the caller asks for it.
        let signIn = try await get(t, "/v1/auth/login/begin", token: nil, headers: [("Accept-Encoding", "gzip")], running: true, method: .POST)
        XCTAssertEqual(signIn.status, .ok)
        XCTAssertNil(signIn.headers.first(name: .contentEncoding))
    }

    func testSlimListsAndBoardsPageFinishedTasks() async throws {
        let (t, alice, _, task, a, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        let stored = try await TodoTask.find(task, on: t.app.db)
        let project = try XCTUnwrap(stored).projectID
        for i in 0..<5 {
            let done = TodoTask(ownerID: try alice.requireID(), projectID: project, title: "done \(i)", details: "text", status: "done")
            try await done.save(on: t.app.db)
        }
        let base = "/v1/tasks?projectID=\(project)"

        let full = try await get(t, base, token: a)
        XCTAssertEqual((try full.json() as? [Any])?.count, 6)
        XCTAssertNil(full.headers.first(name: "X-Done-Total"))

        let slim = try await get(t, base + "&compact=true&doneLimit=2", token: a)
        let rows = try XCTUnwrap(try slim.json() as? [[String: Any]])
        XCTAssertEqual(rows.count, 3)
        XCTAssertTrue(rows.allSatisfy { $0["description"] as? String == "" })
        XCTAssertEqual(slim.headers.first(name: "X-Done-Total"), "5")

        // The project page shows two lines of the description: `excerpt` keeps the first 200 characters.
        let long = try XCTUnwrap(stored)
        long.details = String(repeating: "ä", count: 201)
        try await long.save(on: t.app.db)
        let short = try await get(t, base + "&compact=true&excerpt=true&doneLimit=2", token: a)
        let previews = try XCTUnwrap(try short.json() as? [[String: Any]]).compactMap { $0["description"] as? String }
        XCTAssertEqual(previews.sorted(), ["text", "text", String(repeating: "ä", count: 200)])
        let unknown = try await get(t, base + "&excerpt=yes", token: a)
        XCTAssertEqual(unknown.status, .badRequest)

        let page = try await get(t, base + "&status=done&limit=2&offset=4", token: a)
        let last = try XCTUnwrap(try page.json() as? [[String: Any]])
        XCTAssertEqual(last.map { $0["title"] as? String }, ["done 0"])
        let wrong = try await get(t, base + "&limit=2", token: a)
        XCTAssertEqual(wrong.status, .badRequest)

        let board = try await get(t, "/v1/projects/\(project)/board?compact=true&doneLimit=2", token: a)
        let columns = try XCTUnwrap((try board.json() as? [String: Any])?["columns"] as? [[String: Any]])
        let done = try XCTUnwrap(columns.first { $0["isDone"] as? Bool == true })
        XCTAssertEqual((done["tasks"] as? [Any])?.count, 2)
        XCTAssertEqual(done["doneTotal"] as? Int, 5)

        // Same with real columns: every list counts its own finished tasks, the open one stays.
        let applied = try await post(t, "/v1/projects/\(project)/columns/template", token: a, body: ["source": "status"])
        XCTAssertEqual(applied, .created)
        let lists = try await get(t, "/v1/projects/\(project)/board?compact=true&doneLimit=2", token: a)
        let real = try XCTUnwrap(try lists.json() as? [String: Any])
        let withColumns = try XCTUnwrap(real["columns"] as? [[String: Any]])
        XCTAssertEqual(withColumns.map { ($0["tasks"] as? [Any])?.count ?? -1 }.reduce(0, +)
            + ((real["unassigned"] as? [Any])?.count ?? 0), 3)
        XCTAssertEqual(withColumns.compactMap { $0["doneTotal"] as? Int }.reduce(0, +), 5)
    }

    /// Large lists are packed at the fastest gzip level (byte 8 of the gzip header is then 4), small or refused ones are not.
    func testJSONAnswersArePackedAtTheFastestLevel() async throws {
        let (t, _, _, task, a, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        let stored = try await TodoTask.find(task, on: t.app.db)
        let row = try XCTUnwrap(stored)
        row.details = String(repeating: "a long description ", count: 200)
        try await row.save(on: t.app.db)
        let path = "/v1/tasks?projectID=\(row.projectID)"

        let packed = try await get(t, path, token: a, headers: [("Accept-Encoding", "br, gzip")])
        XCTAssertEqual(packed.headers.first(name: .contentEncoding), "gzip")
        XCTAssertEqual(packed.headers.first(name: .vary), "Accept-Encoding")
        XCTAssertEqual(Array(packed.body.prefix(2)), [0x1f, 0x8b])
        XCTAssertEqual(packed.body.count > 8 ? packed.body[packed.body.startIndex + 8] : 0, 4)

        let refused = try await get(t, path, token: a, headers: [("Accept-Encoding", "gzip;q=0")])
        XCTAssertNil(refused.headers.first(name: .contentEncoding))
    }

    func testDatabasePoolIsSharedAmongTheEventLoops() throws {
        XCTAssertEqual(DatabaseSettings.connectionsPerEventLoop(total: 32, eventLoops: 4), 8)
        XCTAssertEqual(DatabaseSettings.connectionsPerEventLoop(total: 4, eventLoops: 16), 1)
        XCTAssertEqual(try DatabaseSettings.fromEnvironment(get: { _ in nil }).connections, 32)
        XCTAssertEqual(try DatabaseSettings.fromEnvironment(get: { $0 == "DB_CONNECTIONS" ? "12" : nil }).connections, 12)
    }

    func testDayIndexMatchesCalendarDays() {
        let day = { (age: Int) in Date(timeIntervalSince1970: 1_000_000 - Double(age) * 86_400) }
        let starts = (0..<3).map(day)
        XCTAssertEqual(DashboardSummary.dayIndex(of: day(0), in: starts), 0)
        XCTAssertEqual(DashboardSummary.dayIndex(of: day(0).addingTimeInterval(-1), in: starts), 1)
        XCTAssertEqual(DashboardSummary.dayIndex(of: day(2), in: starts), 2)
        XCTAssertNil(DashboardSummary.dayIndex(of: day(2).addingTimeInterval(-1), in: starts))
    }
}
