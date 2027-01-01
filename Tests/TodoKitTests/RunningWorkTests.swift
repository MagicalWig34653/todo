import Fluent
import XCTVapor
@testable import TodoKit

/// "Läuft gerade" (card 9584F344, contracts/running-work.yaml): what runs in the projects a person may read, without
/// machine names, account names or claimant labels. The server decides what is visible.
final class RunningWorkTests: XCTestCase {
    private struct Member { let id: UUID; let token: String }

    private func fixture(_ run: (OAuthFixture) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { try await run(f) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }
    private func member(_ f: OAuthFixture, _ role: ProjectRole?, name: String = "Secret Person") async throws -> Member {
        let user = User(displayName: name, isAdmin: false)
        try await user.save(on: f.test.app.db)
        if let role { try await ProjectGrant(projectID: f.project.requireID(), principalType: "person", principalID: user.requireID(), role: role).save(on: f.test.app.db) }
        let token = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.test.app.db)
        return Member(id: try user.requireID(), token: token)
    }
    @discardableResult
    private func card(_ f: OAuthFixture, _ title: String, status: String = "in_progress", project: Project? = nil, claimedAgo: TimeInterval = 60) async throws -> UUID {
        let db = f.test.app.db
        let task = TodoTask(ownerID: try f.user.requireID(), projectID: try (project ?? f.project).requireID(), title: title)
        task.status = status
        try await task.save(on: db)
        let id = try task.requireID()
        let workflow = TaskWorkflow(taskID: id)
        workflow.claimedByType = "integration"; workflow.claimedByID = UUID(); workflow.claimedLabel = "claude-code@secret-machine"
        workflow.claimedAt = Date().addingTimeInterval(-claimedAgo)
        try await workflow.save(on: db)
        return id
    }
    private func question(_ f: OAuthFixture, _ taskID: UUID, assignee: UUID? = nil) async throws {
        let q = TaskQuestion(); q.taskID = taskID; q.askedByType = .integration; q.askedByID = UUID(); q.prompt = "Which colour?"
        q.options = []; q.blocking = true; q.state = "open"; q.version = 1; q.assigneeID = assignee
        try await q.save(on: f.test.app.db)
    }
    private func review(_ f: OAuthFixture, _ taskID: UUID, reviewer: UUID? = nil) async throws {
        let r = TaskReview(); r.taskID = taskID; r.state = "pending"; r.requestedByType = .integration; r.requestedByID = UUID()
        r.summary = "Please look"; r.version = 1; r.reviewerID = reviewer
        try await r.save(on: f.test.app.db)
    }
    private func running(_ f: OAuthFixture, _ token: String, query: String = "") async throws -> [String: Any] {
        let r = try await f.test.json(.GET, "/v1/running-work" + query, token: token)
        XCTAssertEqual(r.status, .ok, String(describing: r.body))
        return try XCTUnwrap(r.body)
    }
    private func steps(_ body: [String: Any]) -> [String: String] {
        Dictionary(uniqueKeysWithValues: ((body["tasks"] as? [[String: Any]]) ?? []).map { ($0["title"] as? String ?? "", $0["step"] as? String ?? "") })
    }
    private func projectNames(_ body: [String: Any]) -> [String] {
        ((body["projects"] as? [[String: Any]]) ?? []).compactMap { $0["name"] as? String }
    }

    func testAReaderSeesOnlyReadableProjectsWithoutAnyNames() async throws {
        try await fixture { f in
            let viewer = try await member(f, .read)
            try await card(f, "Visible")
            try await card(f, "Hidden", project: f.other)
            try await card(f, "Stale", claimedAgo: 3 * 3600)
            try await card(f, "Idle", status: "open")
            let body = try await running(f, viewer.token)
            XCTAssertEqual(steps(body), ["Visible": "building"])
            XCTAssertEqual(projectNames(body), ["Allowed"])
            XCTAssertEqual(Set(body.keys), ["serverTime", "doneToday", "projects", "tasks"])
            let task = try XCTUnwrap((body["tasks"] as? [[String: Any]])?.first)
            XCTAssertEqual(Set(task.keys), ["taskID", "projectID", "title", "step", "since"])
            let text = String(decoding: try JSONSerialization.data(withJSONObject: body), as: UTF8.self)
            for secret in ["Excluded", "Hidden", "secret-machine", "OAuth User", "Secret Person"] { XCTAssertFalse(text.contains(secret), secret) }
        }
    }

    func testTheLongestRunningComesFirst() async throws {
        try await fixture { f in
            try await card(f, "Ten minutes", claimedAgo: 600)
            try await card(f, "One minute", claimedAgo: 60)
            try await card(f, "Twenty minutes", claimedAgo: 1200)
            let body = try await running(f, f.session)
            let titles = ((body["tasks"] as? [[String: Any]]) ?? []).compactMap { $0["title"] as? String }
            XCTAssertEqual(titles, ["Twenty minutes", "Ten minutes", "One minute"])
        }
    }

    func testStepsFollowTheRightsOfTheReader() async throws {
        try await fixture { f in
            let viewer = try await member(f, .read), commenter = try await member(f, .comment), editor = try await member(f, .edit)
            let someoneElse = try await member(f, .edit, name: "Other Editor")
            try await question(f, try await card(f, "Asked", claimedAgo: 3 * 3600))
            try await review(f, try await card(f, "Reviewed", status: "in_review"))
            try await review(f, try await card(f, "Named", status: "in_review"), reviewer: someoneElse.id)
            try await card(f, "Checked", status: "in_review")
            // A reader can neither answer nor decide: nothing needs them, a waiting card without work is left out.
            let read = try await running(f, viewer.token)
            XCTAssertEqual(steps(read), ["Reviewed": "checking", "Named": "checking", "Checked": "checking"])
            let comment = try await running(f, commenter.token)
            XCTAssertEqual(steps(comment), ["Asked": "needs_you", "Reviewed": "checking", "Named": "checking", "Checked": "checking"])
            let edit = try await running(f, editor.token)
            XCTAssertEqual(steps(edit), ["Asked": "needs_you", "Reviewed": "needs_you", "Named": "checking", "Checked": "checking"])
        }
    }

    func testDoneCardsAndOldQuestionsOnThemDoNotRun() async throws {
        try await fixture { f in
            let id = try await card(f, "Finished", status: "done")
            try await question(f, id); try await review(f, id)
            let body = try await running(f, f.session)
            XCTAssertEqual(steps(body), [:])
            XCTAssertEqual(body["doneToday"] as? Int, 1)
            let later = try await running(f, f.session, query: "?since=2999-01-01T00:00:00Z")
            XCTAssertEqual(later["doneToday"] as? Int, 0)
        }
    }

    func testAnAccountWithoutAccessSeesNothing() async throws {
        try await fixture { f in
            let stranger = try await member(f, nil)
            try await card(f, "Visible")
            let body = try await running(f, stranger.token)
            XCTAssertEqual(steps(body), [:])
            XCTAssertEqual(projectNames(body), [])
            XCTAssertEqual(body["doneToday"] as? Int, 0)
            let anonymous = try await f.test.json(.GET, "/v1/running-work")
            XCTAssertEqual(anonymous.status, .unauthorized)
        }
    }

    func testMCPReadsTheSameWithinTheGrant() async throws {
        try await fixture { f in
            XCTAssertEqual(MCPController.tools.first { $0.name == "get_running_work" }?.scope, "tasks:read")
            try await card(f, "Visible")
            try await card(f, "Outside grant", project: f.other)
            let tokens = try await f.tokens(scope: "projects:read tasks:read")
            let r = try await f.rpc("tools/call", ["name": "get_running_work", "arguments": [:] as [String: Any]], access: tokens.access)
            let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
            XCTAssertNotEqual(result["isError"] as? Bool, true)
            let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
            let body = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
            XCTAssertEqual(steps(body), ["Visible": "building"])
            XCTAssertEqual(projectNames(body), ["Allowed"])
            XCTAssertFalse(text.contains("secret-machine"))
        }
    }
}
