import Fluent
import XCTVapor
@testable import TodoKit

/// Card 0261A61C: "Rückgängig" also holds for an answered question. The answering person takes the answer back within
/// `questionUndoWindow`; the question is open again, the card returns to "Frage offen", and the waiting agent sees it
/// (state, activity, chat note) instead of silently keeping a stale answer.
final class QuestionUndoTests: XCTestCase {
    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], access: String) async throws -> (isError: Bool, text: String, json: [String: Any]?) {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], "\(r.body ?? [:])")
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return (result["isError"] as? Bool ?? false, text, (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any])
    }

    private func columnName(_ f: OAuthFixture, _ task: String) async throws -> String? {
        let row = try await TodoTask.find(UUID(uuidString: task), on: f.test.app.db)
        return try await ProjectColumn.find(row?.columnID, on: f.test.app.db)?.name
    }

    /// Agent connection plus a card in "In Arbeit" with one blocking question asked through MCP.
    private func asked(_ f: OAuthFixture) async throws -> (agent: String, task: String, question: String) {
        let t = try await f.tokens(scope: CommandCenterTests.scopes)
        let board = try await call(f, "apply_agent_workflow_columns", ["projectID": f.project.requireID().uuidString], access: t.access)
        XCTAssertFalse(board.isError, board.text)
        let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Card", details: "")
        try await task.save(on: f.test.app.db)
        let tid = try task.requireID().uuidString
        let claim = try await call(f, "claim_task", ["taskID": tid], access: t.access)
        XCTAssertFalse(claim.isError, claim.text)
        let ask = try await call(f, "ask_question", ["taskID": tid, "prompt": "Passkeys only?", "options": ["Yes", "No"]], access: t.access)
        XCTAssertFalse(ask.isError, ask.text)
        return (t.access, tid, try XCTUnwrap(ask.json?["id"] as? String))
    }

    func testAnswerUndoReopensTheQuestionAndTheAgentSeesIt() async throws {
        let f = try await OAuthFixture.make(); defer { Task { await f.test.shutdown() } }
        let (agent, tid, qid) = try await asked(f)
        let before = try await columnName(f, tid)
        XCTAssertEqual(before, "Frage offen")

        let answered = try await f.test.json(.POST, "/v1/questions/\(qid)/answer", ["answer": "Yes"], token: f.session)
        XCTAssertEqual(answered.status, .ok, "\(answered.body ?? [:])")
        XCTAssertNotNil(answered.body?["undoUntil"], "the answer names the end of its undo window")
        let working = try await columnName(f, tid)
        XCTAssertEqual(working, "In Arbeit")

        let undone = try await f.test.json(.POST, "/v1/questions/\(qid)/undo", token: f.session)
        XCTAssertEqual(undone.status, .ok, "\(undone.body ?? [:])")
        XCTAssertEqual(undone.body?["state"] as? String, "open")
        XCTAssertNil(undone.body?["answer"] as? String)
        XCTAssertNil(undone.body?["undoUntil"] as? String)
        let again = try await columnName(f, tid)
        XCTAssertEqual(again, "Frage offen")

        // The waiting agent sees an open question again, with the reason in the question's chat and the activity.
        let read = try await call(f, "get_question", ["questionID": qid], access: agent)
        XCTAssertEqual(read.json?["state"] as? String, "open")
        XCTAssertNil(read.json?["answer"] as? String)
        let open = try await call(f, "list_open_questions", [:], access: agent)
        XCTAssertEqual((open.json?["items"] as? [[String: Any]])?.count, 1, open.text)
        let kinds = try await ActivityEvent.query(on: f.test.app.db).filter(\.$taskID == UUID(uuidString: tid)!).sort(\.$sequence).all().map(\.kind)
        XCTAssertTrue(kinds.contains("question.answer_undone"), "\(kinds)")
        let chat = try await TaskComment.query(on: f.test.app.db).filter(\.$taskID == UUID(uuidString: tid)!).all()
        XCTAssertTrue(chat.contains { $0.body.contains("Antwort zurückgenommen") }, "\(chat.map(\.body))")

        // The person can answer again, differently.
        let second = try await f.test.json(.POST, "/v1/questions/\(qid)/answer", ["answer": "No"], token: f.session)
        XCTAssertEqual(second.status, .ok, "\(second.body ?? [:])")
        XCTAssertEqual(second.body?["answer"] as? String, "No")
    }

    func testUndoIsRefusedWhenNothingToUndoWindowExpiredOrAgentAlreadyActed() async throws {
        let f = try await OAuthFixture.make(); defer { Task { await f.test.shutdown() } }
        let (agent, tid, qid) = try await asked(f)

        let open = try await f.test.json(.POST, "/v1/questions/\(qid)/undo", token: f.session)
        XCTAssertEqual(open.status, .conflict)
        XCTAssertEqual(open.body?["reason"] as? String, "nothing_to_undo")

        _ = try await f.test.json(.POST, "/v1/questions/\(qid)/answer", ["answer": "Yes"], token: f.session)
        // The agent already went on (progress note after the answer): the undo says so instead of rewinding under it.
        let note = try await call(f, "post_progress", ["taskID": tid, "note": "Weiter mit Passkeys"], access: agent)
        XCTAssertFalse(note.isError, note.text)
        let acted = try await f.test.json(.POST, "/v1/questions/\(qid)/undo", token: f.session)
        XCTAssertEqual(acted.status, .conflict)
        XCTAssertEqual(acted.body?["reason"] as? String, "already_acted_on")
        let kept = try await f.test.json(.GET, "/v1/questions/\(qid)", token: f.session)
        XCTAssertEqual(kept.body?["state"] as? String, "answered")

        // Window over: the answer stays.
        let q2 = try await call(f, "ask_question", ["taskID": tid, "prompt": "Second?"], access: agent)
        let qid2 = try XCTUnwrap(q2.json?["id"] as? String)
        _ = try await f.test.json(.POST, "/v1/questions/\(qid2)/answer", ["answer": "ok"], token: f.session)
        let found = try await TaskQuestion.find(UUID(uuidString: qid2), on: f.test.app.db)
        let row = try XCTUnwrap(found)
        row.answeredAt = Date().addingTimeInterval(-(WorkflowLimits.questionUndoWindow + 5))
        try await row.save(on: f.test.app.db)
        let late = try await f.test.json(.POST, "/v1/questions/\(qid2)/undo", token: f.session)
        XCTAssertEqual(late.status, .conflict)
        XCTAssertEqual(late.body?["reason"] as? String, "undo_window_expired")
        let seen = try await f.test.json(.GET, "/v1/questions/\(qid2)", token: f.session)
        XCTAssertNil(seen.body?["undoUntil"] as? String, "no undo offered after the window")
    }

    func testOnlyTheAnsweringPersonCanUndo() async throws {
        let f = try await AssignmentFixture.make(); defer { Task { await f.t.shutdown() } }
        let card = try await f.task()
        let q = try await f.ask(card, by: f.designer)
        let qid = try XCTUnwrap(q.body?["id"] as? String, "\(q.body ?? [:])")
        _ = try await f.t.json(.POST, "/v1/questions/\(qid)/answer", ["answer": "blue"], token: f.commenter.token)
        for who in [f.owner, f.designer, f.editor] {
            let r = try await f.t.json(.POST, "/v1/questions/\(qid)/undo", token: who.token)
            XCTAssertEqual(r.status, .forbidden, "\(r.body ?? [:])")
            XCTAssertEqual(AssignmentFixture.reason(r), "not_answerer")
        }
        let outsider = try await f.t.json(.POST, "/v1/questions/\(qid)/undo", token: f.stranger.token)
        XCTAssertEqual(outsider.status, .notFound)
        let own = try await f.t.json(.POST, "/v1/questions/\(qid)/undo", token: f.commenter.token)
        XCTAssertEqual(own.status, .ok, "\(own.body ?? [:])")
        XCTAssertEqual(own.body?["state"] as? String, "open")
    }
}
