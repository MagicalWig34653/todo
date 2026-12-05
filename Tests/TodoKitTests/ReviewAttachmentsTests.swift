import Fluent
import XCTVapor
@testable import TodoKit

/// A review names the attachments to look at (card 4667F414): REST and MCP `request_review` take `attachmentIDs`.
final class ReviewAttachmentsTests: XCTestCase {
    private struct Env {
        let f: OAuthFixture
        let agent: String
    }

    private func run(_ body: (Env) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { try await body(Env(f: f, agent: try await f.tokens(scope: CommandCenterTests.scopes).access)) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func newTask(_ e: Env) async throws -> String {
        let t = TodoTask(ownerID: try e.f.user.requireID(), projectID: try e.f.project.requireID(), title: "Task", details: "")
        try await t.save(on: e.f.test.app.db)
        return try t.requireID().uuidString
    }

    private func attachment(_ e: Env, _ task: String, mediaType: String = "application/pdf", status: String = "complete") async throws -> String {
        let a = Attachment()
        a.taskID = try XCTUnwrap(UUID(uuidString: task)); a.ownerID = try e.f.user.requireID()
        a.filename = "concept.pdf"; a.role = "result"; a.mediaType = mediaType; a.size = 3; a.checksum = "x"
        a.status = status; a.objectKey = UUID().uuidString
        try await a.save(on: e.f.test.app.db)
        return try a.requireID().uuidString
    }

    private func request(_ e: Env, _ task: String, _ extra: [String: Any]) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        var body: [String: Any] = ["summary": "Fertig"]
        body.merge(extra) { $1 }
        let r = try await e.f.test.json(.POST, "/v1/tasks/\(task)/review", body, token: e.f.session)
        return (r.status, r.body)
    }

    private func tool(_ e: Env, _ name: String, _ args: [String: Any]) async throws -> (isError: Bool, text: String, json: [String: Any]?) {
        let r = try await e.f.rpc("tools/call", ["name": name, "arguments": args], access: e.agent)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any])
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return (result["isError"] as? Bool ?? false, text, (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any])
    }

    private func ids(_ json: [String: Any]?) -> [String]? { (json?["attachmentIDs"] as? [String])?.map { $0.uppercased() } }

    func testValidAttachmentIDsAreStoredAndListed() async throws {
        try await run { e in
            let task = try await newTask(e)
            let pdf = try await attachment(e, task), png = try await attachment(e, task, mediaType: "image/png")
            _ = try await attachment(e, task)  // older, not named

            let r = try await request(e, task, ["attachmentIDs": [pdf, png.lowercased(), pdf]])
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            XCTAssertEqual(ids(r.body), [pdf, png], "order kept, duplicates dropped")

            let list = try await e.f.test.json(.GET, "/v1/reviews?state=pending", token: e.f.session)
            XCTAssertEqual(ids(list.list?.first), [pdf, png])
            let context = try await e.f.test.json(.GET, "/v1/tasks/\(task)/context", token: e.f.session)
            XCTAssertEqual(ids(context.body?["review"] as? [String: Any]), [pdf, png])
            let center = try await e.f.test.json(.GET, "/v1/command-center", token: e.f.session)
            let text = String(decoding: try JSONSerialization.data(withJSONObject: center.body ?? [:]), as: UTF8.self)
            XCTAssertTrue(text.contains("\"attachmentIDs\""), text)
        }
    }

    func testForeignUnfinishedOrMalformedAttachmentsAreRejected() async throws {
        try await run { e in
            let task = try await newTask(e), other = try await newTask(e)
            let own = try await attachment(e, task)
            let foreign = try await attachment(e, other)
            let unfinished = try await attachment(e, task, status: "pending")
            let cases: [[String]] = [[own, foreign], [unfinished], [UUID().uuidString], ["nope"], [],
                                     Array(repeating: own, count: 21)]
            for list in cases {
                let r = try await request(e, task, ["attachmentIDs": list])
                XCTAssertEqual(r.status, .unprocessableEntity, "\(list)")
                XCTAssertEqual(r.body?["reason"] as? String, "invalid_review_attachments", "\(list)")
            }
            let none = try await TaskReview.query(on: e.f.test.app.db).count()
            XCTAssertEqual(none, 0)
        }
    }

    func testWithoutAttachmentIDsNothingChangesAndAskingAgainReplacesTheList() async throws {
        try await run { e in
            let task = try await newTask(e)
            let a = try await attachment(e, task)
            let plain = try await request(e, task, [:])
            XCTAssertEqual(plain.status, .ok, "\(plain.body ?? [:])")
            XCTAssertNil(plain.body?["attachmentIDs"])
            let named = try await request(e, task, ["attachmentIDs": [a]])
            XCTAssertEqual(ids(named.body), [a])
            let again = try await request(e, task, [:])
            XCTAssertNil(again.body?["attachmentIDs"])
        }
    }

    func testRequestReviewToolTakesAttachmentIDs() async throws {
        try await run { e in
            let task = try await newTask(e), other = try await newTask(e)
            let own = try await attachment(e, task), foreign = try await attachment(e, other)
            let bad = try await tool(e, "request_review", ["taskID": task, "summary": "S", "attachmentIDs": [foreign]])
            XCTAssertTrue(bad.isError)
            XCTAssertEqual(bad.text, "invalid_review_attachments")
            let wrongShape = try await tool(e, "request_review", ["taskID": task, "summary": "S", "attachmentIDs": own])
            XCTAssertEqual(wrongShape.text, "invalid_review_attachments")
            let ok = try await tool(e, "request_review", ["taskID": task, "summary": "S", "attachmentIDs": [own]])
            XCTAssertFalse(ok.isError, ok.text)
            XCTAssertEqual(ids(ok.json), [own])
            let r = try await e.f.rpc("tools/list", access: e.agent)
            let tools = try XCTUnwrap((r.body?["result"] as? [String: Any])?["tools"] as? [[String: Any]])
            let schema = tools.first { $0["name"] as? String == "request_review" }?["inputSchema"] as? [String: Any]
            XCTAssertNotNil((schema?["properties"] as? [String: Any])?["attachmentIDs"])
        }
    }
}
