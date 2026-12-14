import Fluent
import XCTVapor
@testable import TodoKit

/// Card 24F7DABC: the sidebar marks projects with open questions and reviews that wait for the signed-in person, blocking
/// questions stronger. The command center summary carries the breakdown per project (`concerningByProject`).
final class SidebarAttentionTests: XCTestCase {
    private typealias Entry = [String: Int]

    private func byProject(_ f: AssignmentFixture, _ a: AssignmentFixture.Account,
                           file: StaticString = #filePath, line: UInt = #line) async throws -> [String: Entry] {
        let r = try await f.t.json(.GET, "/v1/command-center?scope=account&view=list&limit=1&updatesLimit=1", token: a.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])", file: file, line: line)
        let summary = try XCTUnwrap(r.body?["summary"] as? [String: Any], file: file, line: line)
        let rows = try XCTUnwrap(summary["concerningByProject"] as? [[String: Any]], "concerningByProject missing in \(summary)", file: file, line: line)
        var out: [String: Entry] = [:]
        for row in rows {
            let id = try XCTUnwrap(row["projectID"] as? String, file: file, line: line)
            out[id] = ["questions": row["questions"] as? Int ?? -1, "reviews": row["reviews"] as? Int ?? -1, "blocking": row["blocking"] as? Int ?? -1]
        }
        return out
    }

    private func ask(_ f: AssignmentFixture, _ task: String, assignee: UUID? = nil, blocking: Bool, by: AssignmentFixture.Account? = nil) async throws -> String {
        var body: [String: Any] = ["prompt": blocking ? "Blocking?" : "Later?", "blocking": blocking]
        if let assignee { body["assigneeID"] = assignee.uuidString }
        let r = try await f.t.json(.POST, "/v1/tasks/\(task)/questions", body, token: (by ?? f.owner).token)
        XCTAssertLessThan(r.status.code, 300, "\(r.body ?? [:])")
        return try XCTUnwrap(r.body?["id"] as? String)
    }

    func testSummaryBreaksDownWhatWaitsForThePersonPerProject() async throws {
        let f = try await AssignmentFixture.make(); defer { Task { await f.t.shutdown() } }
        let card = try await f.task("Sidebar")
        let blocking = try await ask(f, card, assignee: f.designer.id, blocking: true)
        _ = try await ask(f, card, blocking: false)
        _ = try await ask(f, card, assignee: f.commenter.id, blocking: true)
        let review = try await f.review(card, assignee: f.designer.id)
        XCTAssertLessThan(review.status.code, 300, "\(review.body ?? [:])")
        _ = try await f.review(try await f.task("Other"), assignee: f.editor.id)

        // A project the designer cannot see: its blocking question never counts for the designer.
        let foreign = try await f.t.json(.POST, "/v1/projects", ["name": "Foreign"], token: f.stranger.token)
        let foreignID = try XCTUnwrap(foreign.body?["id"] as? String)
        let foreignCard = try await f.t.json(.POST, "/v1/tasks", ["projectID": foreignID, "title": "Theirs"], token: f.stranger.token)
        _ = try await ask(f, try XCTUnwrap(foreignCard.body?["id"] as? String), blocking: true, by: f.stranger)

        // Named for the designer or for nobody; the commenter's question and the editor's review are not the designer's.
        let designer = try await byProject(f, f.designer)
        XCTAssertEqual(designer, [f.project: ["questions": 2, "reviews": 1, "blocking": 1]])
        let got1 = try await byProject(f, f.commenter)
        XCTAssertEqual(got1, [f.project: ["questions": 2, "reviews": 0, "blocking": 1]])
        let got2 = try await byProject(f, f.stranger)
        XCTAssertEqual(got2, [foreignID: ["questions": 1, "reviews": 0, "blocking": 1]])
        // Same totals as the account-wide counters.
        let s = try await f.t.json(.GET, "/v1/command-center?scope=account&view=list&limit=1", token: f.designer.token).body?["summary"] as? [String: Any]
        XCTAssertEqual(s?["concerningQuestions"] as? Int, 2)
        XCTAssertEqual(s?["concerningReviews"] as? Int, 1)

        // Answering and deciding removes the entries at once.
        let answered = try await f.t.json(.POST, "/v1/questions/\(blocking)/answer", ["answer": "Yes"], token: f.designer.token)
        XCTAssertEqual(answered.status, .ok, "\(answered.body ?? [:])")
        let got3 = try await byProject(f, f.designer)
        XCTAssertEqual(got3, [f.project: ["questions": 1, "reviews": 1, "blocking": 0]])
        let decided = try await f.t.json(.POST, "/v1/tasks/\(card)/review/decision", ["decision": "accept"], token: f.designer.token)
        XCTAssertEqual(decided.status, .ok, "\(decided.body ?? [:])")
        let got4 = try await byProject(f, f.designer)
        // Accepting finishes the card, which withdraws its open questions (card 8250F06C).
        XCTAssertEqual(got4, [:])

        // Losing access to the project drops it from the breakdown.
        _ = try await ask(f, try await f.task("Later"), blocking: false)
        let before = try await byProject(f, f.designer)
        XCTAssertEqual(before, [f.project: ["questions": 1, "reviews": 0, "blocking": 0]])
        try await f.revoke(f.designer)
        let got5 = try await byProject(f, f.designer)
        XCTAssertEqual(got5, [:])
    }

    func testContractDescribesTheBreakdown() throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let center = (try? String(contentsOf: root.appendingPathComponent("contracts/command-center.yaml"), encoding: .utf8)) ?? ""
        XCTAssertTrue(center.contains("version: 1.19.0"))
        XCTAssertTrue(center.contains("concerningByProject"))
        // R5: pendingRoleRequests belongs to the summary of getCommandCenter (not of getDailyBrief) and 1.17.0 has its own entry.
        let parts = center.components(separatedBy: "operationId: getDailyBrief")
        XCTAssertEqual(parts.count, 2)
        XCTAssertTrue(parts[0].contains("openQuestions,pendingReviews,pendingRoleRequests,features"), "getCommandCenter must name the field")
        XCTAssertFalse(parts[1].contains("pendingRoleRequests"), "the daily brief does not deliver the field")
        XCTAssertTrue(center.contains("1.17.0 (Karte 1E22D7E9, additiv): summary von getCommandCenter"))
    }
}
