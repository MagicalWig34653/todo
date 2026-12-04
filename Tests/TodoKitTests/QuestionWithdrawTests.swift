import Fluent
import XCTVapor
@testable import TodoKit

/// Card 58CE233C: the asker and the asked person can take a question back (state `withdrawn`, card leaves "Frage offen",
/// the history stays). Nobody else may.
final class QuestionWithdrawTests: XCTestCase {
    private func columnName(_ f: AssignmentFixture, _ task: String) async throws -> String? {
        let row = try await TodoTask.find(UUID(uuidString: task), on: f.t.app.db)
        return try await ProjectColumn.find(row?.columnID, on: f.t.app.db)?.name
    }

    private func workflowFixture() async throws -> AssignmentFixture {
        let f = try await AssignmentFixture.make()
        let r = try await f.t.json(.POST, "/v1/projects/\(f.project)/columns/template", ["source": "agent_workflow"], token: f.owner.token)
        XCTAssertTrue((200..<300).contains(Int(r.status.code)), "\(r.body ?? [:])")
        return f
    }

    func testAskerWithdrawsAndCardLeavesQuestionColumnHistoryStays() async throws {
        let f = try await workflowFixture(); defer { Task { await f.t.shutdown() } }
        let card = try await f.task()
        _ = try await f.t.json(.PATCH, "/v1/tasks/\(card)", ["version": 1, "status": "in_progress"], token: f.owner.token)
        let q = try await f.ask(card, assignee: f.commenter.id, by: f.designer)
        let qid = try XCTUnwrap(q.body?["id"] as? String, "\(q.body ?? [:])")
        let before = try await columnName(f, card)
        XCTAssertEqual(before, "Frage offen")

        let r = try await f.t.json(.POST, "/v1/questions/\(qid)/withdraw", token: f.designer.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        XCTAssertEqual(r.body?["state"] as? String, "withdrawn")
        let after = try await columnName(f, card)
        XCTAssertEqual(after, "In Arbeit")
        // Same call again: idempotent.
        let again = try await f.t.json(.POST, "/v1/questions/\(qid)/withdraw", token: f.designer.token)
        XCTAssertEqual(again.status, .ok, "\(again.body ?? [:])")
        // History: the question is still readable and the activity names the withdrawal.
        let read = try await f.t.json(.GET, "/v1/questions/\(qid)", token: f.owner.token)
        XCTAssertEqual(read.body?["state"] as? String, "withdrawn")
        let open = try await f.t.json(.GET, "/v1/questions?projectID=\(f.project)&state=open", token: f.owner.token)
        XCTAssertEqual(open.list?.count ?? 0, 0)
        let activity = try await ActivityEvent.query(on: f.t.app.db).filter(\.$kind == "question.withdrawn").count()
        XCTAssertEqual(activity, 1)
        // A withdrawn question cannot be answered any more.
        let late = try await f.t.json(.POST, "/v1/questions/\(qid)/answer", ["answer": "x"], token: f.commenter.token)
        XCTAssertEqual(late.status, .conflict, "\(late.body ?? [:])")
    }

    func testAskedPersonWithdraws() async throws {
        let f = try await AssignmentFixture.make(); defer { Task { await f.t.shutdown() } }
        let card = try await f.task()
        let q = try await f.ask(card, assignee: f.commenter.id, by: f.designer)
        let qid = try XCTUnwrap(q.body?["id"] as? String, "\(q.body ?? [:])")
        let r = try await f.t.json(.POST, "/v1/questions/\(qid)/withdraw", token: f.commenter.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        XCTAssertEqual(r.body?["state"] as? String, "withdrawn")
    }

    func testOthersCannotWithdrawAndAnsweredStaysAnswered() async throws {
        let f = try await AssignmentFixture.make(); defer { Task { await f.t.shutdown() } }
        let card = try await f.task()
        let q = try await f.ask(card, assignee: f.commenter.id, by: f.designer)
        let qid = try XCTUnwrap(q.body?["id"] as? String, "\(q.body ?? [:])")
        for who in [f.editor, f.owner, f.reader] {
            let r = try await f.t.json(.POST, "/v1/questions/\(qid)/withdraw", token: who.token)
            XCTAssertEqual(r.status, .forbidden, "\(r.body ?? [:])")
            // A reader is already stopped by the comment role; editor and owner by the asker/assignee rule.
            if who.id != f.reader.id { XCTAssertEqual(AssignmentFixture.reason(r), "not_asker_or_assignee") }
        }
        let outsider = try await f.t.json(.POST, "/v1/questions/\(qid)/withdraw", token: f.stranger.token)
        XCTAssertEqual(outsider.status, .notFound)
        _ = try await f.t.json(.POST, "/v1/questions/\(qid)/answer", ["answer": "blue"], token: f.commenter.token)
        let r = try await f.t.json(.POST, "/v1/questions/\(qid)/withdraw", token: f.designer.token)
        XCTAssertEqual(r.status, .conflict, "\(r.body ?? [:])")
        XCTAssertEqual(AssignmentFixture.reason(r), "question_not_open")
    }
}
