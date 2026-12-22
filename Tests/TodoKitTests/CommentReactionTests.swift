import Fluent
import SQLKit
import XCTVapor
@testable import TodoKit

/// Card 8727B0D2: a pure receipt is a reaction on the message (received, forwarded, working, done), not a reply.
final class CommentReactionTests: XCTestCase {
    private struct Called { let isError: Bool; let json: Any?; let text: String }

    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], _ access: String) async throws -> Called {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return Called(isError: result["isError"] as? Bool ?? false, json: try? JSONSerialization.jsonObject(with: Data(text.utf8)), text: text)
    }

    private func withFixture(scope: String = "projects:read tasks:read tasks:write comments:write",
                             _ run: (OAuthFixture, String, String, String) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Card", details: "")
            try await task.save(on: f.test.app.db)
            let taskID = try task.requireID().uuidString
            let said = try await f.test.json(.POST, "/v1/tasks/\(taskID)/comments", ["body": "Bitte prüfen"], token: f.session)
            let commentID = try XCTUnwrap(said.body?["id"] as? String, "\(said.status)")
            let t = try await f.tokens(scope: scope)
            try await run(f, t.access, taskID, commentID)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func reactions(_ f: OAuthFixture, _ task: String, _ comment: String) async throws -> [[String: Any]] {
        let list = try await f.test.json(.GET, "/v1/tasks/\(task)/comments", token: f.session)
        let row = try XCTUnwrap(list.list?.first { ($0["id"] as? String) == comment })
        return row["reactions"] as? [[String: Any]] ?? []
    }

    func testPersonReactsAndTakesItBack() async throws {
        try await withFixture { f, _, task, comment in
            let base = "/v1/tasks/\(task)/comments/\(comment)/reactions"
            let none = try await reactions(f, task, comment)
            XCTAssertTrue(none.isEmpty, "a message without reactions carries none")
            let received = try await f.test.json(.PUT, "\(base)/received", token: f.session)
            XCTAssertEqual(received.status, .ok, "\(received.body ?? [:])")
            let again = try await f.test.json(.PUT, "\(base)/received", token: f.session)
            XCTAssertEqual(again.list?.count, 1, "the same reaction of the same actor is stored once")
            let list = try await reactions(f, task, comment)
            XCTAssertEqual(list.first?["kind"] as? String, "received")
            XCTAssertEqual(list.first?["actorKind"] as? String, "person")
            XCTAssertEqual(list.first?["actorName"] as? String, "OAuth User")
            let gone = try await f.test.json(.DELETE, "\(base)/received", token: f.session)
            XCTAssertEqual(gone.status, .ok)
            let after = try await reactions(f, task, comment)
            XCTAssertTrue(after.isEmpty)
        }
    }

    func testForwardedNeedsToWhomAndUnknownKindsAreRefused() async throws {
        try await withFixture { f, _, task, comment in
            let base = "/v1/tasks/\(task)/comments/\(comment)/reactions"
            let bare = try await f.test.json(.PUT, "\(base)/forwarded", token: f.session)
            XCTAssertEqual(bare.status, .badRequest); XCTAssertEqual(bare.body?["reason"] as? String, "note_required")
            let ok = try await f.test.json(.PUT, "\(base)/forwarded", ["note": "an das Brain"], token: f.session)
            XCTAssertEqual(ok.status, .ok)
            let odd = try await f.test.json(.PUT, "\(base)/thumbsup", token: f.session)
            XCTAssertEqual(odd.status, .badRequest); XCTAssertEqual(odd.body?["reason"] as? String, "invalid_reaction")
            let long = try await f.test.json(.PUT, "\(base)/working", ["note": String(repeating: "x", count: 201)], token: f.session)
            XCTAssertEqual(long.status, .badRequest)
            let list = try await reactions(f, task, comment)
            XCTAssertEqual(list.first?["note"] as? String, "an das Brain")
        }
    }

    func testAgentReactsThroughMCPAndItAppearsInTheList() async throws {
        try await withFixture { f, access, task, comment in
            let bare = try await call(f, "react_to_comment", ["commentID": comment, "reaction": "forwarded"], access)
            XCTAssertTrue(bare.isError); XCTAssertTrue(bare.text.contains("note_required"), bare.text)
            let got = try await call(f, "react_to_comment", ["commentID": comment, "reaction": "forwarded", "note": "an Vaty", "agentName": "claude-code@mac"], access)
            XCTAssertFalse(got.isError, got.text)
            let working = try await call(f, "react_to_comment", ["commentID": comment, "reaction": "working"], access)
            XCTAssertFalse(working.isError, working.text)
            let list = try await call(f, "list_comments", ["taskID": task], access)
            let rows = try XCTUnwrap(list.json as? [[String: Any]])
            let marks = try XCTUnwrap(rows.first { ($0["id"] as? String) == comment }?["reactions"] as? [[String: Any]])
            XCTAssertEqual(marks.map { $0["kind"] as? String }, ["forwarded", "working"])
            XCTAssertEqual(marks.first?["actorKind"] as? String, "agent")
            XCTAssertEqual(marks.first?["actorName"] as? String, "claude-code@mac")
            XCTAssertEqual(marks.first?["note"] as? String, "an Vaty")
            let unknown = try await call(f, "react_to_comment", ["commentID": UUID().uuidString, "reaction": "done"], access)
            XCTAssertTrue(unknown.isError); XCTAssertTrue(unknown.text.contains("not_found"), unknown.text)
            let replies = rows.filter { ($0["authorKind"] as? String) == "agent" }
            XCTAssertTrue(replies.isEmpty, "a reaction is no message")
        }
    }

    func testReactingNeedsTheCommentScope() async throws {
        try await withFixture(scope: "projects:read tasks:read tasks:write") { f, access, _, comment in
            let r = try await call(f, "react_to_comment", ["commentID": comment, "reaction": "received"], access)
            XCTAssertEqual(r.text, "insufficient_scope")
        }
    }

    func testDeletingTheMessageTakesItsReactionsAlong() async throws {
        try await withFixture { f, _, task, comment in
            _ = try await f.test.json(.PUT, "/v1/tasks/\(task)/comments/\(comment)/reactions/done", token: f.session)
            let del = try await f.test.json(.DELETE, "/v1/tasks/\(task)/comments/\(comment)", ["version": 1], token: f.session)
            XCTAssertTrue([.ok, .noContent].contains(del.status), "\(del.status)")
            let sql = try XCTUnwrap(f.test.app.db as? any SQLDatabase)
            let rows = try await sql.raw("SELECT COUNT(*) AS n FROM comment_reactions").all()
            XCTAssertEqual(try rows.first?.decode(column: "n", as: Int.self), 0)
        }
    }
}
