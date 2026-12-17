import Fluent
import SQLKit
import XCTVapor
@testable import TodoKit

/// Card 6F74579B: waiting deploys are visible to whoever may decide them (command center, list_for_me, get_overview_now),
/// a rejection can carry a reason that lands on the plan's cards, and plan decisions reach open views.
extension DeployTargetTests {
    private static func send(_ f: Fixture, _ method: HTTPMethod, _ path: String, _ body: Obj? = nil, session: String? = nil) async throws
        -> (status: HTTPStatus, body: Obj) {
        let r = try await f.test.json(method, path, body, token: session ?? f.session)
        return (r.status, r.body ?? [:])
    }

    private static func waitingTarget(_ f: Fixture, project: String? = nil, name: String = "WH26 Test") async throws -> String {
        let r = try await send(f, .POST, "/v1/projects/\(project ?? f.projectID)/deploy-targets",
            ["name": name, "stage": "test", "protocol": "ftps", "host": "test.example.com", "port": 21, "basePath": "site",
             "username": "deploy", "password": DeployTargetTests.password])
        return try XCTUnwrap(r.body["id"] as? String, "\(r.body)")
    }

    private static func waitingPlan(_ f: Fixture, _ target: String, _ text: String, cards: [UUID] = [], request: Bool = true) async throws -> String {
        var file = entry("index.php", text); file["content"] = Data(text.utf8).base64EncodedString()
        let made = try await send(f, .POST, "/v1/deploy-targets/\(target)/plans", ["files": [file], "ref": "v1.4.0", "taskIDs": cards.map(\.uuidString)])
        let id = try XCTUnwrap((made.body["plan"] as? Obj)?["id"] as? String, "\(made.body)")
        if request {
            let asked = try await send(f, .POST, "/v1/deploy-plans/\(id)/request", ["note": "bitte hochladen"])
            XCTAssertEqual(asked.status, .ok, "\(asked.body)")
        }
        return id
    }

    private static func waitingCard(_ f: Fixture, _ title: String) async throws -> UUID {
        let task = TodoTask(ownerID: try f.o.user.requireID(), projectID: try f.o.project.requireID(), title: title)
        try await task.save(on: f.app.db)
        return try task.requireID()
    }

    private static func member(_ f: Fixture, _ name: String, role: String) async throws -> String {
        let person = User(displayName: name, isAdmin: false)
        try await person.save(on: f.app.db)
        let session = AuthSupport.randomToken()
        try await UserSession(userID: person.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.db)
        let grant = try await send(f, .PUT, "/v1/projects/\(f.projectID)/grants",
            ["principalType": "person", "principalID": try person.requireID().uuidString, "role": role])
        XCTAssertEqual(grant.status, .ok, "\(grant.body)")
        return session
    }

    private static func waiting(_ f: Fixture, session: String? = nil) async throws -> [Obj] {
        let r = try await send(f, .GET, "/v1/command-center", session: session)
        let summary = try XCTUnwrap(r.body["summary"] as? Obj, "\(r.body)")
        return try XCTUnwrap(summary["waitingDeploys"] as? [Obj], "\(summary)")
    }

    private static func ids(_ rows: [Obj]) -> [String] { rows.compactMap { $0["planID"] as? String } }

    func testWaitingDeploysAreListedForTheDeployRightOnly() async throws {
        try await fixture { f in
            let target = try await Self.waitingTarget(f)
            let card = try await Self.waitingCard(f, "Startseite umbauen")
            let plan = try await Self.waitingPlan(f, target, "neu\n", cards: [card], request: false)
            let before = try await Self.waiting(f)
            XCTAssertEqual(before.count, 0, "a plan nobody asked for does not wait")
            _ = try await Self.send(f, .POST, "/v1/deploy-plans/\(plan)/request", ["note": "bitte hochladen"])

            let rows = try await Self.waiting(f)
            let row = try XCTUnwrap(rows.first)
            XCTAssertEqual(rows.count, 1)
            XCTAssertEqual(row["planID"] as? String, plan)
            XCTAssertEqual(row["targetID"] as? String, target)
            XCTAssertEqual(row["targetName"] as? String, "WH26 Test")
            XCTAssertEqual(row["stage"] as? String, "test")
            XCTAssertEqual(row["kind"] as? String, "upload")
            XCTAssertEqual(row["projectID"] as? String, f.projectID)
            XCTAssertEqual(row["projectName"] as? String, "Allowed")
            XCTAssertEqual(row["upload"] as? Int, 1)
            XCTAssertEqual(row["delete"] as? Int, 0)
            XCTAssertEqual(row["blocked"] as? Bool, false)
            // Files sent by the caller: whatever state they name is only their claim.
            XCTAssertEqual(row["refClaimed"] as? Bool, true)
            XCTAssertEqual(row["note"] as? String, "bitte hochladen")
            XCTAssertEqual(row["requestedBy"] as? String, "OAuth User")
            XCTAssertEqual(row["ownProposal"] as? Bool, true)
            XCTAssertNotNil(row["requestedAt"]); XCTAssertNotNil(row["expiresAt"])
            XCTAssertEqual((row["cards"] as? [Obj])?.compactMap { $0["title"] as? String }, ["Startseite umbauen"])

            let commenter = try await Self.member(f, "Commenter", role: "comment")
            let editor = try await Self.member(f, "Vaty", role: "edit")
            let forCommenter = try await Self.waiting(f, session: commenter)
            XCTAssertEqual(forCommenter.count, 0)
            let forEditor = try await Self.waiting(f, session: editor)
            XCTAssertEqual(Self.ids(forEditor), [plan])
            XCTAssertEqual(forEditor.first?["ownProposal"] as? Bool, false)

            let sql = try XCTUnwrap(f.app.db as? any SQLDatabase)
            try await sql.raw("UPDATE deploy_plans SET expires_at = \(bind: Date().addingTimeInterval(-10))").run()
            let expired = try await Self.waiting(f)
            XCTAssertEqual(expired.count, 0)
        }
    }

    func testWaitingDeploysReachMCPWithinTheGrant() async throws {
        try await fixture { f in
            let token = try await f.mcpToken()
            let plan = try await Self.waitingPlan(f, try await Self.waitingTarget(f), "neu\n")
            let outside = try await Self.waitingTarget(f, project: try f.o.other.requireID().uuidString, name: "Fremd")
            let other = try await Self.waitingPlan(f, outside, "x\n")

            let person = try await Self.waiting(f)
            XCTAssertEqual(Set(Self.ids(person)), [plan, other])

            let mine = try await f.mcp(token, "list_for_me", [:])
            XCTAssertEqual(Self.ids(mine.json?["deploys"] as? [Obj] ?? []), [plan], mine.text)

            for compact in [false, true] {
                let overview = try await f.mcp(token, "get_overview_now", ["compact": compact])
                let now = try XCTUnwrap(overview.json?["now"] as? Obj, overview.text)
                XCTAssertEqual(Self.ids(now["deploys"] as? [Obj] ?? []), [plan], overview.text)
                XCTAssertEqual((now["counts"] as? Obj)?["deploys"] as? Int, 1, overview.text)
                XCTAssertEqual((now["waiting"] as? [Obj])?.count, 0, "the iOS app only decodes question and review there")
            }

            let center = try await f.mcp(token, "get_command_center", [:])
            XCTAssertNil((center.json?["summary"] as? Obj)?["waitingDeploys"], center.text)
        }
    }

    func testWaitingDeploysNeedProjectsReadOverMCP() async throws {
        try await fixture { f in
            _ = try await Self.waitingPlan(f, try await Self.waitingTarget(f), "neu\n")
            let token = try await f.o.tokens(scope: "tasks:read").access

            let mine = try await f.mcp(token, "list_for_me", [:])
            XCTAssertEqual((mine.json?["deploys"] as? [Obj])?.count, 0, mine.text)
            let overview = try await f.mcp(token, "get_overview_now", [:])
            let now = try XCTUnwrap(overview.json?["now"] as? Obj, overview.text)
            XCTAssertEqual((now["deploys"] as? [Obj])?.count, 0, overview.text)
            XCTAssertEqual((now["counts"] as? Obj)?["deploys"] as? Int, 0, overview.text)

            let tool = try XCTUnwrap(MCPController.tools.first { $0.name == "get_overview_now" })
            XCTAssertTrue(tool.description.contains("now.deploys"), tool.description)
        }
    }

    func testARejectionReasonBecomesOneCommentOnEveryCard() async throws {
        try await fixture { f in
            let target = try await Self.waitingTarget(f)
            let first = try await Self.waitingCard(f, "A"), second = try await Self.waitingCard(f, "B")
            let plan = try await Self.waitingPlan(f, target, "neu\n", cards: [first, second])

            let long = try await Self.send(f, .POST, "/v1/deploy-plans/\(plan)/reject", ["reason": String(repeating: "a", count: 2001)])
            XCTAssertEqual(long.status, .badRequest, "\(long.body)")
            let still = try await Self.waiting(f)
            XCTAssertEqual(Self.ids(still), [plan])

            for _ in 0..<2 {
                let done = try await Self.send(f, .POST, "/v1/deploy-plans/\(plan)/reject", ["reason": "  Falscher Stand  "])
                XCTAssertEqual(done.body["state"] as? String, "rejected", "\(done.body)")
            }
            let comments = try await TaskComment.query(on: f.app.db).all()
            XCTAssertEqual(comments.map(\.taskID.uuidString).sorted(), [first.uuidString, second.uuidString].sorted())
            XCTAssertEqual(Set(comments.map(\.body)), ["Deploy auf „WH26 Test“ abgelehnt: Falscher Stand"])
            XCTAssertEqual(Set(comments.compactMap(\.authorKind)), ["person"])
            let after = try await Self.waiting(f)
            XCTAssertEqual(after.count, 0)

            // The old call without a body still works and writes no comment.
            let next = try await Self.waitingPlan(f, target, "noch neuer\n", cards: [first])
            let plain = try await Self.send(f, .POST, "/v1/deploy-plans/\(next)/reject")
            XCTAssertEqual(plain.body["state"] as? String, "rejected", "\(plain.body)")
            let count = try await TaskComment.query(on: f.app.db).count()
            XCTAssertEqual(count, 2)
        }
    }

    func testPlanDecisionsMoveTheLiveToken() async throws {
        try await fixture { f in
            let target = try await Self.waitingTarget(f)
            var seen: [String] = []
            func moved(_ step: String, line: UInt = #line) async throws {
                let token = try await LiveToken.current(on: f.app.db).token
                XCTAssertFalse(seen.contains(token), step, line: line)
                seen.append(token)
            }
            let first = try await Self.waitingPlan(f, target, "eins\n", request: false)
            try await moved("planned")
            _ = try await Self.send(f, .POST, "/v1/deploy-plans/\(first)/request", [:])
            try await moved("requested")
            _ = try await Self.send(f, .POST, "/v1/deploy-plans/\(first)/reject")
            try await moved("rejected")
            let second = try await Self.waitingPlan(f, target, "zwei\n")
            try await moved("second requested")
            _ = try await Self.send(f, .POST, "/v1/deploy-plans/\(second)/approve", ["overrideDrift": false])
            try await moved("approved")
            let hints = try XCTUnwrap(f.app.db as? any SQLDatabase)
            let rows = try await hints.raw("SELECT kind FROM live_events WHERE kind = 'deploy_plans'").all()
            XCTAssertGreaterThanOrEqual(rows.count, 4)
        }
    }
}
