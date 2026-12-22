import Fluent
import XCTVapor
@testable import TodoKit

/// A review that names files marks older result files of its card superseded (card BE8064D1, field `supersededAt` of card 6E62CE6E).
final class ReviewSupersedeTests: XCTestCase {
    private struct Env {
        let f: OAuthFixture
        let agent: String
    }

    private func run(_ body: (Env) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { try await body(Env(f: f, agent: try await f.tokens(scope: CommandCenterTests.scopes + " attachments:write attachments:read").access)) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func newTask(_ e: Env) async throws -> String {
        let t = TodoTask(ownerID: try e.f.user.requireID(), projectID: try e.f.project.requireID(), title: "Task", details: "")
        try await t.save(on: e.f.test.app.db)
        return try t.requireID().uuidString
    }

    /// `minutesAgo` orders the files: a smaller number is newer.
    private func attachment(_ e: Env, _ task: String, role: String = "result", minutesAgo: Int, mediaType: String = "application/pdf") async throws -> String {
        let a = Attachment()
        a.taskID = try XCTUnwrap(UUID(uuidString: task)); a.ownerID = try e.f.user.requireID()
        a.filename = "datei-\(minutesAgo).pdf"; a.role = role; a.mediaType = mediaType; a.size = 3; a.checksum = "x\(minutesAgo)"
        a.status = "complete"; a.objectKey = UUID().uuidString; a.createdAt = Date().addingTimeInterval(Double(-minutesAgo * 60))
        try await a.save(on: e.f.test.app.db)
        return try a.requireID().uuidString
    }

    private func flag(_ e: Env, _ id: String) async throws -> Bool {
        let found = try await Attachment.find(UUID(uuidString: id), on: e.f.test.app.db)
        let a = try XCTUnwrap(found)
        return a.supersededAt != nil
    }

    private func review(_ e: Env, _ task: String, _ extra: [String: Any]) async throws {
        var body: [String: Any] = ["summary": "Fertig"]
        body.merge(extra) { $1 }
        let r = try await e.f.test.json(.POST, "/v1/tasks/\(task)/review", body, token: e.f.session)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    private func tool(_ e: Env, _ name: String, _ args: [String: Any]) async throws -> (isError: Bool, text: String, json: [String: Any]?) {
        let r = try await e.f.rpc("tools/call", ["name": name, "arguments": args], access: e.agent)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any])
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return (result["isError"] as? Bool ?? false, text, (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any])
    }

    func testReviewWithVariantsMarksOlderResultsAndKeepsTheRest() async throws {
        try await run { e in
            let task = try await newTask(e)
            let old1 = try await attachment(e, task, minutesAgo: 90)
            let old2 = try await attachment(e, task, minutesAgo: 80, mediaType: "image/png")
            let oldProgress = try await attachment(e, task, role: "progress", minutesAgo: 85)
            let a = try await attachment(e, task, minutesAgo: 10)
            let b = try await attachment(e, task, minutesAgo: 9)
            let newer = try await attachment(e, task, minutesAgo: 1)
            // A named file that was marked before counts as valid again.
            let pre = try await tool(e, "mark_attachment_superseded", ["attachmentID": a, "superseded": true])
            XCTAssertFalse(pre.isError, pre.text)
            try await review(e, task, ["variants": [["id": "a", "label": "A", "attachmentID": a], ["id": "b", "label": "B", "attachmentID": b]]])
            let flags = [try await flag(e, old1), try await flag(e, old2), try await flag(e, oldProgress), try await flag(e, a), try await flag(e, b), try await flag(e, newer)]
            XCTAssertEqual(flags, [true, true, false, false, false, false], "old results superseded; progress, named and newer stay valid")
        }
    }

    func testReviewWithAttachmentIDsMarksToo_andAReviewWithoutFilesChangesNothing() async throws {
        try await run { e in
            let task = try await newTask(e)
            let old = try await attachment(e, task, minutesAgo: 60)
            let fresh = try await attachment(e, task, minutesAgo: 5)
            try await review(e, task, [:])
            let untouched = try await flag(e, old)
            XCTAssertFalse(untouched, "a review that names nothing changes nothing")
            try await review(e, task, ["attachmentIDs": [fresh]])
            let marked = try await flag(e, old)
            XCTAssertTrue(marked)
            let kept = try await flag(e, fresh)
            XCTAssertFalse(kept)
        }
    }

    func testAnotherCardsAttachmentsAreNeverTouched() async throws {
        try await run { e in
            let task = try await newTask(e), other = try await newTask(e)
            let foreign = try await attachment(e, other, minutesAgo: 90)
            let a = try await attachment(e, task, minutesAgo: 2), b = try await attachment(e, task, minutesAgo: 1)
            try await review(e, task, ["variants": [["id": "a", "label": "A", "attachmentID": a], ["id": "b", "label": "B", "attachmentID": b]]])
            let untouched = try await flag(e, foreign)
            XCTAssertFalse(untouched)
        }
    }
}
