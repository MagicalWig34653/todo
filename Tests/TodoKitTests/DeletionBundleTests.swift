import Fluent
import XCTVapor
@testable import TodoKit

/// Card E0BAE513: deletion requests are bundled per card and requester and decided with one tap.
final class DeletionBundleTests: XCTestCase {
    private struct Called { let isError: Bool; let json: [String: Any]?; let text: String }
    private static let scopes = "projects:read tasks:read tasks:write comments:write attachments:read attachments:write"

    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], _ access: String) async throws -> Called {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any])
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return Called(isError: result["isError"] as? Bool ?? false, json: (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any], text: text)
    }

    private func fixture(_ run: (OAuthFixture, String) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { let t = try await f.tokens(scope: Self.scopes); try await run(f, t.access) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func makeTask(_ f: OAuthFixture, _ title: String, project: Project? = nil) async throws -> TodoTask {
        let projectID = try (project ?? f.project).requireID()
        let t = TodoTask(ownerID: try f.user.requireID(), projectID: projectID, title: title, details: "")
        try await t.save(on: f.test.app.db)
        return t
    }

    private func attachments(_ f: OAuthFixture, _ task: TodoTask, _ count: Int) async throws -> [String] {
        var ids: [String] = []
        for n in 1...count {
            let a = Attachment()
            a.id = UUID(); a.taskID = try task.requireID(); a.ownerID = try f.user.requireID()
            a.filename = "bild-\(n).png"; a.role = "result"; a.mediaType = "image/png"; a.size = 12
            a.checksum = String(repeating: "a", count: 64); a.status = "complete"; a.objectKey = "k\(UUID().uuidString)"
            try await a.save(on: f.test.app.db)
            ids.append(try a.requireID().uuidString)
        }
        return ids
    }

    private func requestIDs(_ c: Called, file: StaticString = #filePath, line: UInt = #line) throws -> [String] {
        XCTAssertTrue(c.isError, file: file, line: line)
        XCTAssertEqual(c.json?["error"] as? String, "confirmation_required", c.text, file: file, line: line)
        return try XCTUnwrap(c.json?["actionRequestIDs"] as? [String], c.text, file: file, line: line)
    }

    private func bundles(_ f: OAuthFixture) async throws -> (bundles: [[String: Any]], singles: [[String: Any]]) {
        let feed = try await f.test.json(.GET, "/v1/feed?bundled=true", token: f.session)
        XCTAssertEqual(feed.status, .ok)
        return (try XCTUnwrap(feed.body?["confirmationBundles"] as? [[String: Any]]), try XCTUnwrap(feed.body?["confirmations"] as? [[String: Any]]))
    }

    private func decide(_ f: OAuthFixture, _ decision: String, _ ids: [String], token: String? = nil) async throws -> [[String: Any]] {
        let body: [String: Any] = ["decision": decision, "ids": ids]
        let r = try await f.test.json(.POST, "/v1/action-requests/decide", body, token: token ?? f.session)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return try XCTUnwrap(r.body?["results"] as? [[String: Any]])
    }

    private func status(_ f: OAuthFixture, _ id: String) async throws -> String? {
        try await Attachment.find(UUID(uuidString: id), on: f.test.app.db)?.status
    }

    /// Pretends the request was made `minutes` ago (the bundle window is about requests close in time).
    private func backdate(_ f: OAuthFixture, attachmentID: String, minutes: Double) async throws {
        let rows = try await ActionRequest.query(on: f.test.app.db).filter(\.$tool == "delete_attachment").all()
        let row = try XCTUnwrap(rows.first { $0.args["attachmentID"] == attachmentID })
        try await ActionRequest.query(on: f.test.app.db).filter(\.$id == row.requireID()).set(\.$createdAt, to: Date().addingTimeInterval(-minutes * 60)).update()
    }

    func testBundledToolAsksOnceForSeveralAttachmentsAndDeletesNothing() async throws {
        try await fixture { f, access in
            let task = try await makeTask(f, "Startseite")
            let ids = try await attachments(f, task, 3)
            let args: [String: Any] = ["attachmentIDs": ids, "reason": "Durch neuere Bilder ersetzt."]
            let first = try requestIDs(try await call(f, "delete_attachments", args, access))
            XCTAssertEqual(first.count, 3)
            let again = try requestIDs(try await call(f, "delete_attachments", args, access))
            XCTAssertEqual(again, first)
            let rows = try await ActionRequest.query(on: f.test.app.db).count()
            XCTAssertEqual(rows, 3)
            let state = try await status(f, ids[0])
            XCTAssertEqual(state, "complete")
        }
    }

    func testBundledToolIsAllOrNothingAndValidatesInput() async throws {
        try await fixture { f, access in
            let mine = try await attachments(f, try await makeTask(f, "A"), 2)
            let foreign = try await attachments(f, try await makeTask(f, "B", project: f.other), 1)
            let mixed = try await call(f, "delete_attachments", ["attachmentIDs": mine + foreign, "reason": "alt"], access)
            XCTAssertEqual(mixed.text, "not_found")
            let rows = try await ActionRequest.query(on: f.test.app.db).count()
            XCTAssertEqual(rows, 0)
            let tooMany = (0..<201).map { _ in UUID().uuidString }
            let bad: [[String: Any]] = [
                ["attachmentIDs": [String](), "reason": "x"], ["attachmentIDs": mine], ["attachmentIDs": mine, "reason": "  "],
                ["attachmentIDs": ["nope"], "reason": "x"], ["attachmentIDs": tooMany, "reason": "x"],
                ["attachmentIDs": mine, "reason": String(repeating: "x", count: 501)],
            ]
            for args in bad {
                let r = try await call(f, "delete_attachments", args, access)
                XCTAssertTrue(r.isError, r.text)
                XCTAssertNotEqual(r.json?["error"] as? String, "confirmation_required", r.text)
            }
            let after = try await ActionRequest.query(on: f.test.app.db).count()
            XCTAssertEqual(after, 0)
        }
    }

    func testFeedBundlesPerCardAndKindAndKeepsTheRestSingle() async throws {
        try await fixture { f, access in
            let task = try await makeTask(f, "Startseite")
            // More than the 20 single cards the feed ever showed.
            let ids = try await attachments(f, task, 25)
            _ = try requestIDs(try await call(f, "delete_attachments", ["attachmentIDs": ids, "reason": "Ersetzt."], access))
            let other = try await makeTask(f, "Impressum")
            let lone = try await attachments(f, other, 1)
            _ = try await call(f, "delete_attachment", ["attachmentID": lone[0]], access)
            try await backdate(f, attachmentID: lone[0], minutes: 60)
            let feed = try await bundles(f)
            XCTAssertEqual(feed.bundles.count, 1)
            let bundle = try XCTUnwrap(feed.bundles.first)
            XCTAssertEqual(bundle["tool"] as? String, "delete_attachment")
            XCTAssertEqual(bundle["count"] as? Int, 25)
            XCTAssertEqual(bundle["taskTitle"] as? String, "Startseite")
            XCTAssertEqual(bundle["taskID"] as? String, try task.requireID().uuidString)
            XCTAssertEqual(bundle["reason"] as? String, "Ersetzt.")
            let items = try XCTUnwrap(bundle["items"] as? [[String: Any]])
            XCTAssertEqual(items.count, 25)
            XCTAssertEqual(Set(items.compactMap { $0["name"] as? String }), Set((1...25).map { "bild-\($0).png" }))
            XCTAssertEqual(Set(items.compactMap { $0["attachmentID"] as? String }), Set(ids))
            XCTAssertEqual(items.first?["mediaType"] as? String, "image/png")
            XCTAssertEqual(feed.singles.count, 1)
            // Clients without the parameter keep the old shape.
            let old = try await f.test.json(.GET, "/v1/feed", token: f.session)
            XCTAssertEqual((old.body?["confirmations"] as? [Any])?.count, 20)
            XCTAssertEqual((old.body?["confirmationBundles"] as? [Any])?.count ?? 0, 0)
            // The badge counts entries: one bundle and one single request.
            let cc = try await f.test.json(.GET, "/v1/command-center", token: f.session)
            XCTAssertEqual((cc.body?["summary"] as? [String: Any])?["pendingConfirmations"] as? Int, 2)
        }
    }

    func testExistingSingleRequestsAreBundledTooIncludingComments() async throws {
        try await fixture { f, access in
            let task = try await makeTask(f, "Startseite")
            for id in try await attachments(f, task, 2) { _ = try await call(f, "delete_attachment", ["attachmentID": id], access) }
            let tid = try task.requireID().uuidString
            for text in ["erste Notiz", "zweite Notiz"] {
                // An agent may only ask to delete its own comments.
                let added = try await call(f, "add_comment", ["taskID": tid, "body": text], access)
                let commentID = try XCTUnwrap(added.json?["id"] as? String, added.text)
                let args: [String: Any] = ["taskID": tid, "commentID": commentID]
                _ = try await call(f, "delete_comment", args, access)
            }
            let feed = try await bundles(f)
            XCTAssertEqual(Set(feed.bundles.compactMap { $0["tool"] as? String }), ["delete_attachment", "delete_comment"])
            let comments = try XCTUnwrap(feed.bundles.first { $0["tool"] as? String == "delete_comment" }?["items"] as? [[String: Any]])
            XCTAssertEqual(Set(comments.compactMap { $0["name"] as? String }), ["erste Notiz", "zweite Notiz"])
            XCTAssertTrue(feed.singles.isEmpty)
        }
    }

    func testOneCallConfirmsASelectionAndRejectsTheRest() async throws {
        try await fixture { f, access in
            let ids = try await attachments(f, try await makeTask(f, "Startseite"), 4)
            let requests = try requestIDs(try await call(f, "delete_attachments", ["attachmentIDs": ids, "reason": "alt"], access))
            let confirmed = try await decide(f, "confirm", Array(requests.prefix(2)))
            XCTAssertEqual(confirmed.compactMap { $0["state"] as? String }, ["executed", "executed"])
            let gone = try await status(f, ids[0]), kept = try await status(f, ids[2])
            XCTAssertEqual(gone, "deleted")
            XCTAssertEqual(kept, "complete")
            let still = try await bundles(f)
            XCTAssertEqual(still.bundles.first?["count"] as? Int, 2)
            let rejected = try await decide(f, "reject", Array(requests.suffix(2)))
            XCTAssertEqual(rejected.compactMap { $0["state"] as? String }, ["rejected", "rejected"])
            let after = try await status(f, ids[2])
            XCTAssertEqual(after, "complete")
        }
    }

    func testDecideReportsEveryRequestAndStrangersCannotDecide() async throws {
        try await fixture { f, access in
            let ids = try await attachments(f, try await makeTask(f, "Startseite"), 2)
            let requests = try requestIDs(try await call(f, "delete_attachments", ["attachmentIDs": ids, "reason": "alt"], access))
            let stranger = User(displayName: "Stranger", isAdmin: false); try await stranger.save(on: f.test.app.db)
            let token = AuthSupport.randomToken()
            try await UserSession(userID: stranger.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.test.app.db)
            let foreign = try await decide(f, "confirm", requests, token: token)
            XCTAssertEqual(foreign.compactMap { $0["code"] as? String }, ["not_found", "not_found"])
            let untouched = try await status(f, ids[0])
            XCTAssertEqual(untouched, "complete")
            _ = try await decide(f, "reject", [requests[0]])
            // A request already decided does not stop the others.
            let mixed = try await decide(f, "confirm", requests)
            XCTAssertEqual(mixed.compactMap { $0["code"] as? String }, ["already_decided", "deleted"])
            let bad: [[String: Any]] = [["decision": "maybe", "ids": requests], ["decision": "confirm", "ids": [String]()]]
            for body in bad {
                let r = try await f.test.json(.POST, "/v1/action-requests/decide", body, token: f.session)
                XCTAssertEqual(r.status, .badRequest)
            }
        }
    }

    /// Goal 2 (Lino 6.12.): similar requests of one connection in a short time are ONE entry, whatever the card.
    func testRequestsOnSeveralCardsInShortTimeAreOneBundle() async throws {
        try await fixture { f, access in
            var all: [String] = []
            var titles = Set<String>()
            for (title, n) in [("Startseite", 25), ("Impressum", 14), ("Kontakt", 10)] {
                titles.insert(title)
                let ids = try await attachments(f, try await makeTask(f, title), n)
                all += ids
                for id in ids { _ = try await call(f, "delete_attachment", ["attachmentID": id], access) }
            }
            XCTAssertEqual(all.count, 49)
            let feed = try await bundles(f)
            XCTAssertEqual(feed.bundles.count, 1)
            XCTAssertTrue(feed.singles.isEmpty)
            let bundle = try XCTUnwrap(feed.bundles.first)
            XCTAssertEqual(bundle["count"] as? Int, 49)
            XCTAssertEqual(bundle["taskCount"] as? Int, 3)
            let items = try XCTUnwrap(bundle["items"] as? [[String: Any]])
            XCTAssertEqual(Set(items.compactMap { $0["taskTitle"] as? String }), titles)
            let cc = try await f.test.json(.GET, "/v1/command-center", token: f.session)
            XCTAssertEqual((cc.body?["summary"] as? [String: Any])?["pendingConfirmations"] as? Int, 1)
            // One decision for all 49, across the cards.
            let results = try await decide(f, "confirm", items.compactMap { $0["id"] as? String })
            XCTAssertEqual(results.compactMap { $0["state"] as? String }, Array(repeating: "executed", count: 49))
        }
    }

    func testRequestsFarApartStayInSeparateBundles() async throws {
        try await fixture { f, access in
            let a = try await attachments(f, try await makeTask(f, "Alt"), 2)
            let b = try await attachments(f, try await makeTask(f, "Neu"), 2)
            for id in a + b { _ = try await call(f, "delete_attachment", ["attachmentID": id], access) }
            for id in a { try await backdate(f, attachmentID: id, minutes: 120) }
            let feed = try await bundles(f)
            XCTAssertEqual(feed.bundles.count, 2)
            XCTAssertEqual(Set(feed.bundles.compactMap { $0["taskCount"] as? Int }), [1])
        }
    }
}
