import Fluent
import XCTVapor
@testable import TodoKit

/// Card 8250F06C: the counters count every open question and pending review like the lists do (however long ago the card
/// was finished), and finishing a card withdraws its open questions (history stays).
final class FinishedCardRequestsTests: XCTestCase {
    private func backdate(_ f: AssignmentFixture, _ card: String) async throws {
        try await TodoTask.query(on: f.t.app.db).filter(\.$id == XCTUnwrap(UUID(uuidString: card)))
            .set(\.$updatedAt, to: Date().addingTimeInterval(-30 * 86_400)).update()
    }

    private func version(_ f: AssignmentFixture, _ card: String) async throws -> Int {
        let row = try await TodoTask.find(UUID(uuidString: card), on: f.t.app.db)
        return try XCTUnwrap(row).version
    }

    private func finish(_ f: AssignmentFixture, _ card: String) async throws {
        let v = try await version(f, card)
        let r = try await f.t.json(.PATCH, "/v1/tasks/\(card)", ["version": v, "status": "done"], token: f.owner.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    private func ask(_ f: AssignmentFixture, _ card: String) async throws -> String {
        let q = try await f.ask(card, by: f.designer)
        return try XCTUnwrap(q.body?["id"] as? String, "\(q.body ?? [:])")
    }

    private func state(_ f: AssignmentFixture, _ question: String) async throws -> String? {
        let r = try await f.t.json(.GET, "/v1/questions/\(question)", token: f.owner.token)
        return r.body?["state"] as? String
    }

    func testCountersMatchListsForLongFinishedCards() async throws {
        let f = try await AssignmentFixture.make(); defer { Task { await f.t.shutdown() } }
        // A question asked after the card was finished, and a review left over from before (legacy data).
        let asked = try await f.task("Asked")
        try await finish(f, asked)
        _ = try await ask(f, asked)
        let reviewed = try await f.task("Reviewed")
        let rv = try await f.t.json(.POST, "/v1/tasks/\(reviewed)/review", ["summary": "Please check"], token: f.designer.token)
        XCTAssertTrue((200..<300).contains(Int(rv.status.code)), "\(rv.body ?? [:])")
        try await TodoTask.query(on: f.t.app.db).filter(\.$id == XCTUnwrap(UUID(uuidString: reviewed))).set(\.$status, to: "done").update()
        try await backdate(f, asked)
        try await backdate(f, reviewed)

        for path in ["/v1/command-center", "/v1/command-center?projectID=\(f.project)"] {
            let cc = try await f.t.json(.GET, path, token: f.owner.token)
            let summary = try XCTUnwrap(cc.body?["summary"] as? [String: Any], "\(cc.body ?? [:])")
            XCTAssertEqual(summary["openQuestions"] as? Int, 1, path)
            XCTAssertEqual(summary["pendingReviews"] as? Int, 1, path)
            XCTAssertEqual(summary["concerningQuestions"] as? Int, 1, path)
            XCTAssertEqual(summary["concerningReviews"] as? Int, 1, path)
            // Counted, but not brought back as recently finished cards.
            XCTAssertEqual(summary["done"] as? Int, 0, path)
        }
        let questions = try await f.t.json(.GET, "/v1/questions?projectID=\(f.project)&state=open", token: f.owner.token)
        XCTAssertEqual(questions.list?.count, 1)
        let reviews = try await f.t.json(.GET, "/v1/reviews?projectID=\(f.project)&state=pending", token: f.owner.token)
        XCTAssertEqual(reviews.list?.count, 1)
    }

    func testFinishingWithdrawsOpenQuestionsAndKeepsHistory() async throws {
        let f = try await AssignmentFixture.make(); defer { Task { await f.t.shutdown() } }
        let card = try await f.task()
        let open = try await ask(f, card)
        let answered = try await ask(f, try await f.task("Other"))
        try await finish(f, card)
        let after = try await state(f, open)
        XCTAssertEqual(after, "withdrawn")
        let untouched = try await state(f, answered)
        XCTAssertEqual(untouched, "open")
        let activity = try await ActivityEvent.query(on: f.t.app.db).filter(\.$kind == "question.withdrawn").count()
        XCTAssertEqual(activity, 1)
    }

    func testAcceptingAReviewWithdrawsQuestionsAndUndoReopensThem() async throws {
        let f = try await AssignmentFixture.make(); defer { Task { await f.t.shutdown() } }
        let card = try await f.task()
        // Withdrawn by hand before: the undo must not bring this one back.
        let earlier = try await f.ask(card, assignee: f.commenter.id, by: f.designer, prompt: "Old one?")
        let earlierID = try XCTUnwrap(earlier.body?["id"] as? String, "\(earlier.body ?? [:])")
        _ = try await f.t.json(.POST, "/v1/questions/\(earlierID)/withdraw", token: f.designer.token)
        let open = try await ask(f, card)
        _ = try await f.t.json(.POST, "/v1/tasks/\(card)/review", ["summary": "Please check"], token: f.designer.token)
        let accept = try await f.t.json(.POST, "/v1/tasks/\(card)/review/decision", ["decision": "accept"], token: f.owner.token)
        XCTAssertEqual(accept.status, .ok, "\(accept.body ?? [:])")
        let accepted = try await state(f, open)
        XCTAssertEqual(accepted, "withdrawn")
        let undo = try await f.t.json(.POST, "/v1/tasks/\(card)/review/undo", token: f.owner.token)
        XCTAssertEqual(undo.status, .ok, "\(undo.body ?? [:])")
        let undone = try await state(f, open)
        XCTAssertEqual(undone, "open")
        let old = try await state(f, earlierID)
        XCTAssertEqual(old, "withdrawn")
    }
}
