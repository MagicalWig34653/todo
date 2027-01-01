import Fluent
import XCTVapor
@testable import TodoKit

/// Card 4F2C1AE5: who may start agents is a right of the project. The owner decides (owner only, from manage, from edit);
/// REST and MCP check the same rule and a refusal names who can change it.
final class AgentStartRightTests: XCTestCase {
    private struct Member { let id: String; let token: String; let access: String; let binding: String }
    private struct Env {
        let f: OAuthFixture
        let task: String
        var db: any Database { f.test.app.db }
        var pid: String { f.project.id!.uuidString }
    }
    private struct Called { let isError: Bool; let text: String; let json: [String: Any] }

    private func run(_ body: (Env) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Runner task")
            try await task.save(on: f.test.app.db)
            try await body(Env(f: f, task: try task.requireID().uuidString))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    /// A person with a role in the project, an MCP connection and an own Mac. The binding is stored directly, so the
    /// tests reach the start check itself.
    private func member(_ e: Env, _ name: String, role: ProjectRole) async throws -> Member {
        let user = User(displayName: name, isAdmin: false)
        try await user.save(on: e.db)
        let id = try user.requireID()
        try await ProjectGrant(projectID: e.f.project.requireID(), principalType: "person", principalID: id, role: role).save(on: e.db)
        let session = AuthSupport.randomToken()
        try await UserSession(userID: id, tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: e.db)
        let own = OAuthFixture(test: e.f.test, user: user, session: session, project: e.f.project, other: e.f.other, clientID: e.f.clientID)
        let access = try await own.tokens(scope: Self.scopes).access
        return Member(id: id.uuidString, token: session, access: access, binding: try await bind(e, owner: id))
    }
    private static let scopes = "projects:read tasks:read tasks:write runs:read runs:write agents:read sharing:read sharing:write"

    private func bind(_ e: Env, owner: UUID) async throws -> String {
        let device = RunnerDevice(ownerID: owner, label: "Mac", tokenHash: "hash-\(UUID().uuidString)", revokedAt: nil)
        try await device.save(on: e.db)
        let binding = ProjectRunnerBinding(projectID: try e.f.project.requireID(), deviceID: try device.requireID(),
            repositoryKey: UUID().uuidString.lowercased(), label: "repo")
        try await binding.save(on: e.db)
        return try binding.requireID().uuidString
    }

    /// Whoever loses the right loses an unused binding with it; this connects the Mac again, so the start check is reached.
    private func rebound(_ e: Env, _ m: Member) async throws -> Member {
        let stored = try await ProjectRunnerBinding.find(UUID(uuidString: m.binding), on: e.db)
        if stored != nil { return m }
        let owner = try XCTUnwrap(UUID(uuidString: m.id))
        return Member(id: m.id, token: m.token, access: m.access, binding: try await bind(e, owner: owner))
    }

    private func call(_ e: Env, _ name: String, _ args: [String: Any], _ access: String) async throws -> Called {
        let r = try await e.f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        guard let result = r.body?["result"] as? [String: Any] else { return Called(isError: true, text: "\(r.body ?? [:])", json: [:]) }
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        let parsed = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
        return Called(isError: result["isError"] as? Bool ?? false, text: text, json: parsed ?? [:])
    }

    private func setRule(_ e: Env, _ rule: String, token: String? = nil) async throws -> (status: HTTPStatus, body: [String: Any]) {
        let found = try await Project.find(e.f.project.id, on: e.db)
        let version = try XCTUnwrap(found).version
        let r = try await e.f.test.json(.PUT, "/v1/projects/\(e.pid)/agent-start", ["version": version, "agentStart": rule], token: token ?? e.f.session)
        return (r.status, r.body ?? [:])
    }

    private func startREST(_ e: Env, _ m: Member) async throws -> (status: HTTPStatus, body: [String: Any]) {
        let r = try await e.f.test.json(.POST, "/v1/agents/jobs", ["id": UUID().uuidString, "taskID": e.task, "bindingID": m.binding,
            "taskRevision": 1, "mode": "implement", "scope": "x"], token: m.token)
        return (r.status, r.body ?? [:])
    }
    private func startPipeline(_ e: Env, _ m: Member) async throws -> (status: HTTPStatus, body: [String: Any]) {
        let r = try await e.f.test.json(.POST, "/v1/tasks/\(e.task)/pipeline/execution", ["id": UUID().uuidString, "bindingID": m.binding], token: m.token)
        return (r.status, r.body ?? [:])
    }

    // MARK: The three levels

    func testEveryLevelInRESTAndMCP() async throws {
        try await run { e in
            var members = [
                "editor": try await self.member(e, "Editor", role: .edit),
                "manager": try await self.member(e, "Manager", role: .manage),
                "reader": try await self.member(e, "Reader", role: .read)
            ]
            let levels: [(rule: String, manager: Bool, editor: Bool)] = [("owner", false, false), ("manage", true, false), ("edit", true, true)]
            for level in levels {
                let set = try await self.setRule(e, level.rule)
                XCTAssertEqual(set.status, .ok, "\(level.rule): \(set.body)")
                XCTAssertEqual(set.body["agentStart"] as? String, level.rule)
                for (name, may) in [("manager", level.manager), ("editor", level.editor), ("reader", false)] {
                    let known = try XCTUnwrap(members[name])
                    let m = try await self.rebound(e, known)
                    members[name] = m
                    let label = "\(level.rule)/\(name)"
                    let rest = try await self.startREST(e, m)
                    XCTAssertEqual(rest.status, may ? .ok : .forbidden, "\(label) REST: \(rest.body)")
                    let mcp = try await self.call(e, "start_agent_job", ["taskID": e.task], m.access)
                    XCTAssertEqual(mcp.isError, !may, "\(label) MCP: \(mcp.text)")
                    let visibility = try await e.f.test.json(.GET, "/v1/projects/\(e.pid)/visibility", token: m.token)
                    XCTAssertEqual(visibility.body?["canStartAgent"] as? Bool, may, label)
                    let projects = try await e.f.test.json(.GET, "/v1/projects", token: m.token)
                    XCTAssertEqual(projects.list?.first?["canStartAgent"] as? Bool, may, label)
                    if !may {
                        let pipeline = try await self.startPipeline(e, m)
                        XCTAssertEqual(pipeline.status, .forbidden, "\(label) pipeline: \(pipeline.body)")
                        let viaMCP = try await self.call(e, "start_pipeline_execution", ["taskID": e.task, "bindingID": m.binding], m.access)
                        XCTAssertTrue(viaMCP.isError, "\(label) pipeline MCP: \(viaMCP.text)")
                    }
                }
            }
            let editor = try XCTUnwrap(members["editor"])
            let pipeline = try await self.startPipeline(e, editor)
            XCTAssertEqual(pipeline.status, .ok, "\(pipeline.body)")
        }
    }

    func testDefaultIsTheOwnerOnly() async throws {
        try await run { e in
            let manager = try await self.member(e, "Manager", role: .manage)
            let started = try await self.startREST(e, manager)
            XCTAssertEqual(started.status, .forbidden)
            let own = try await e.f.test.json(.GET, "/v1/projects/\(e.pid)/visibility", token: e.f.session)
            XCTAssertEqual(own.body?["agentStart"] as? String, "owner")
            XCTAssertEqual(own.body?["canStartAgent"] as? Bool, true)
        }
    }

    // MARK: Refusals in plain words

    func testRefusalNamesWhoCanChangeIt() async throws {
        try await run { e in
            let editor = try await self.member(e, "Editor", role: .edit)
            let expected = "Agenten starten darf hier nur OAuth User. Ändern kann das OAuth User im Projekt unter „Teilen“."
            let rest = try await self.startREST(e, editor)
            XCTAssertEqual(rest.body["reason"] as? String, "agent_start_not_allowed")
            XCTAssertEqual(rest.body["sentence"] as? String, expected)
            let pipeline = try await self.startPipeline(e, editor)
            XCTAssertEqual(pipeline.body["sentence"] as? String, expected)
            let mcp = try await self.call(e, "start_agent_job", ["taskID": e.task], editor.access)
            XCTAssertEqual(mcp.text, "agent_start_not_allowed: \(expected)")

            _ = try await self.setRule(e, "manage")
            let level = try await self.startREST(e, self.rebound(e, editor))
            XCTAssertEqual(level.body["sentence"] as? String,
                "Agenten starten darf man hier ab der Rolle „Verwalten“. Ändern kann das OAuth User im Projekt unter „Teilen“.")
        }
    }

    func testRefusalNamesTheTeamThatOwnsTheProject() async throws {
        try await run { e in
            let editor = try await self.member(e, "Editor", role: .edit)
            let team = Team(name: "Werkstatt", founderID: try e.f.user.requireID())
            try await team.save(on: e.db)
            let sharing = try ProjectSharing(project: e.f.project)
            sharing.ownerType = "team"; sharing.ownerID = try team.requireID()
            try await sharing.save(on: e.db)
            let rest = try await self.startREST(e, editor)
            XCTAssertEqual(rest.body["sentence"] as? String, "Agenten starten dürfen hier nur die Admins des Teams „Werkstatt“. "
                + "Ändern können das die Admins des Teams „Werkstatt“ im Projekt unter „Teilen“.")
        }
    }

    // MARK: Who may change it

    func testOnlyTheOwnerChangesTheRight() async throws {
        try await run { e in
            let manager = try await self.member(e, "Manager", role: .manage)
            let denied = try await self.setRule(e, "edit", token: manager.token)
            XCTAssertEqual(denied.status, .forbidden)
            XCTAssertEqual(denied.body["reason"] as? String, "agent_start_owner_required")
            let viaMCP = try await self.call(e, "set_agent_start_right", ["projectID": e.pid, "agentStart": "edit"], manager.access)
            XCTAssertTrue(viaMCP.isError && viaMCP.text.hasPrefix("agent_start_owner_required: "), viaMCP.text)
            let stale = try await e.f.test.json(.PUT, "/v1/projects/\(e.pid)/agent-start", ["version": 99, "agentStart": "edit"], token: e.f.session)
            XCTAssertEqual(stale.status, .conflict)
            let wrong = try await e.f.test.json(.PUT, "/v1/projects/\(e.pid)/agent-start", ["version": 1, "agentStart": "read"], token: e.f.session)
            XCTAssertEqual(wrong.status, .badRequest)
            let after = try await self.startREST(e, manager)
            XCTAssertEqual(after.status, .forbidden)
        }
    }

    /// A connection may tighten the right itself; widening it waits for the person.
    func testWideningOverMCPNeedsThePerson() async throws {
        try await run { e in
            let owner = try await e.f.tokens(scope: Self.scopes).access
            let editor = try await self.member(e, "Editor", role: .edit)
            let asked = try await self.call(e, "set_agent_start_right", ["projectID": e.pid, "agentStart": "edit"], owner)
            XCTAssertEqual(asked.json["error"] as? String, "confirmation_required", asked.text)
            let before = try await self.startREST(e, editor)
            XCTAssertEqual(before.status, .forbidden)
            let request = try XCTUnwrap(asked.json["actionRequestID"] as? String)
            let confirmed = try await e.f.test.json(.POST, "/v1/action-requests/\(request)/confirm", [:], token: e.f.session)
            XCTAssertEqual(confirmed.status, .ok, "\(confirmed.body ?? [:])")
            let after = try await self.startREST(e, editor)
            XCTAssertEqual(after.status, .ok, "\(after.body)")
            let tightened = try await self.call(e, "set_agent_start_right", ["projectID": e.pid, "agentStart": "owner"], owner)
            XCTAssertFalse(tightened.isError, tightened.text)
            XCTAssertEqual(tightened.json["agentStart"] as? String, "owner")
        }
    }

    // MARK: No wider than starting

    /// The right covers the person's own runs. Runs of others are seen (ADR 0055), but only the owner stops them.
    func testTheRightDoesNotReachRunsOfOthers() async throws {
        try await run { e in
            let editor = try await self.member(e, "Editor", role: .edit)
            let owner = Member(id: "", token: e.f.session, access: "", binding: try await self.bind(e, owner: e.f.user.requireID()))
            _ = try await self.setRule(e, "edit")
            let foreign = try await self.startREST(e, owner)
            let foreignID = try XCTUnwrap(foreign.body["id"] as? String)
            let own = try await self.startREST(e, editor)
            let ownID = try XCTUnwrap(own.body["id"] as? String, "\(own.body)")
            for path in ["/v1/agents/jobs?projectID=\(e.pid)", "/v1/agents/jobs"] {
                let page = try await e.f.test.json(.GET, path, token: editor.token)
                let ids = (page.body?["items"] as? [[String: Any]] ?? []).compactMap { ($0["job"] as? [String: Any])?["id"] as? String }
                XCTAssertEqual(Set(ids), [ownID, foreignID], path)
            }
            let progress = try await self.call(e, "get_progress", ["taskID": e.task], editor.access)
            XCTAssertFalse(progress.isError, progress.text)
            XCTAssertTrue(progress.text.contains(ownID)); XCTAssertTrue(progress.text.contains(foreignID))
            let stop = try await e.f.test.json(.POST, "/v1/agents/jobs/\(foreignID)/stop", [:], token: editor.token)
            XCTAssertEqual(stop.status, .forbidden)
            XCTAssertEqual(stop.body?["reason"] as? String, "agent_run_not_yours")
            let detail = try await e.f.test.json(.GET, "/v1/agents/jobs/\(foreignID)", token: editor.token)
            XCTAssertEqual(detail.status, .ok)
            let stopOwn = try await e.f.test.json(.POST, "/v1/agents/jobs/\(ownID)/stop", [:], token: editor.token)
            XCTAssertEqual(stopOwn.status, .ok, "\(stopOwn.body ?? [:])")
            // The owner keeps every run of the project.
            let all = try await e.f.test.json(.GET, "/v1/agents/jobs?projectID=\(e.pid)", token: e.f.session)
            XCTAssertEqual((all.body?["items"] as? [[String: Any]])?.count, 2)
        }
    }

    func testContinuingAPipelineOfTheOwnerStaysWithTheOwner() async throws {
        try await run { e in
            let editor = try await self.member(e, "Editor", role: .edit)
            let owner = Member(id: "", token: e.f.session, access: "", binding: try await self.bind(e, owner: e.f.user.requireID()))
            _ = try await self.setRule(e, "edit")
            let started = try await self.startPipeline(e, owner)
            XCTAssertEqual(started.status, .ok, "\(started.body)")
            let seen = try await e.f.test.json(.GET, "/v1/tasks/\(e.task)/pipeline", token: editor.token)
            XCTAssertEqual((seen.body?["execution"] as? [String: Any])?["canControl"] as? Bool, false)
            for action in ["continue", "stop"] {
                let r = try await e.f.test.json(.POST, "/v1/tasks/\(e.task)/pipeline/execution/\(action)", [:], token: editor.token)
                XCTAssertEqual(r.status, .forbidden, action)
                XCTAssertEqual(r.body?["reason"] as? String, "agent_run_not_yours", action)
            }
            let own = try await e.f.test.json(.GET, "/v1/tasks/\(e.task)/pipeline", token: e.f.session)
            XCTAssertEqual((own.body?["execution"] as? [String: Any])?["canControl"] as? Bool, true)
        }
    }

    /// The owner ends the run of somebody else, but never queues new work on that person's Mac.
    func testTheOwnerStopsButDoesNotContinueRunsOfOthers() async throws {
        try await run { e in
            let editor = try await self.member(e, "Editor", role: .edit)
            _ = try await self.setRule(e, "edit")
            let started = try await self.startPipeline(e, editor)
            XCTAssertEqual(started.status, .ok, "\(started.body)")
            let seen = try await e.f.test.json(.GET, "/v1/tasks/\(e.task)/pipeline", token: e.f.session)
            let execution = seen.body?["execution"] as? [String: Any]
            XCTAssertEqual(execution?["canControl"] as? Bool, true)
            XCTAssertEqual(execution?["canContinue"] as? Bool, false)
            let further = try await e.f.test.json(.POST, "/v1/tasks/\(e.task)/pipeline/execution/continue", [:], token: e.f.session)
            XCTAssertEqual(further.status, .forbidden)
            XCTAssertEqual(further.body?["reason"] as? String, "agent_run_not_yours")
            let stopped = try await e.f.test.json(.POST, "/v1/tasks/\(e.task)/pipeline/execution/stop", [:], token: e.f.session)
            XCTAssertEqual(stopped.status, .ok, "\(stopped.body ?? [:])")
        }
    }

    /// Everybody who may read the project reads the words of a run in the overview (ADR 0055), without secrets.
    func testTheOverviewShowsTheWordsOfARunToReaders() async throws {
        try await run { e in
            let editor = try await self.member(e, "Editor", role: .edit)
            let reader = try await self.member(e, "Reader", role: .read)
            _ = try await self.setRule(e, "edit")
            let started = try await self.startREST(e, editor)
            let id = try XCTUnwrap(started.body["id"] as? String, "\(started.body)")
            let found = try await AgentJob.find(UUID(uuidString: id), on: e.db)
            let job = try XCTUnwrap(found)
            job.progress = "Baut die Liste, password=hunter2-geheim-4711"
            try await job.save(on: e.db)
            for token in [editor.token, e.f.session, reader.token] {
                let page = try await e.f.test.json(.GET, "/v1/overview/now", token: token)
                XCTAssertTrue("\(page.body ?? [:])".contains("Baut die Liste"))
                XCTAssertFalse("\(page.body ?? [:])".contains("hunter2"))
            }
        }
    }

    /// With the rule "edit" a grant of that role also hands out the start right, so a connection has to ask.
    func testAGrantThatCarriesTheRightNeedsThePerson() async throws {
        try await run { e in
            let owner = try await e.f.tokens(scope: Self.scopes).access
            let editor = try await self.member(e, "Editor", role: .read)
            let grant: [String: Any] = ["projectID": e.pid, "principalType": "person", "principalID": editor.id, "role": "edit"]
            let direct = try await self.call(e, "set_project_grant", grant, owner)
            XCTAssertNil(direct.json["error"], direct.text)
            _ = try await self.setRule(e, "edit")
            let asked = try await self.call(e, "set_project_grant", grant, owner)
            XCTAssertEqual(asked.json["error"] as? String, "confirmation_required", asked.text)
        }
    }

    /// A team ends with its last account; the project falls back to its creator, who has allowed nobody.
    func testATeamThatEndsTakesTheRightWithIt() async throws {
        try await run { e in
            let editor = try await self.member(e, "Editor", role: .edit)
            let admin = User(displayName: "Admin", isAdmin: false)
            try await admin.save(on: e.db)
            let team = Team(name: "Werkstatt", founderID: try admin.requireID())
            try await team.save(on: e.db)
            try await TeamMembership(teamID: team.requireID(), userID: admin.requireID(), isAdmin: true, accepted: true).save(on: e.db)
            let sharing = try ProjectSharing(project: e.f.project)
            sharing.setOwner(type: "team", id: try team.requireID())
            sharing.agentStart = .edit
            try await sharing.save(on: e.db)
            let started = try await self.startREST(e, editor)
            let id = try XCTUnwrap(started.body["id"] as? String, "\(started.body)")
            _ = try await AccountDeletion.delete(userID: admin.requireID(), on: e.db)
            let job = try await AgentJob.find(UUID(uuidString: id), on: e.db)
            XCTAssertEqual(job?.state, "cancelled")
        }
    }

    /// Automatic starts run on the Mac of whoever has the guard, so allowing them stays with the owner.
    func testAutomaticStartsStayWithTheOwner() async throws {
        try await run { e in
            let editor = try await self.member(e, "Editor", role: .edit)
            _ = try await self.setRule(e, "edit")
            let r = try await e.f.test.json(.PUT, "/v1/tasks/\(e.task)/auto-start", ["version": 1, "enabled": true], token: editor.token)
            XCTAssertEqual(r.status, .forbidden)
            let guardStart = try await self.call(e, "start_agent_job", ["taskID": e.task, "origin": "scheduler"], editor.access)
            XCTAssertTrue(guardStart.isError && guardStart.text.hasPrefix("auto_start_owner_only"), guardStart.text)
        }
    }

    // MARK: Losing the right

    func testLosingTheRightEndsOpenRuns() async throws {
        for how in ["rule", "role", "grant", "move"] {
            try await run { e in
                let editor = try await self.member(e, "Editor", role: .edit)
                _ = try await self.setRule(e, "edit")
                let started = try await self.startREST(e, editor)
                let jobID = try XCTUnwrap(started.body["id"] as? String, "\(started.body)")
                let grants = "/v1/projects/\(e.pid)/grants"
                switch how {
                case "rule": _ = try await self.setRule(e, "manage")
                case "role":
                    _ = try await e.f.test.json(.PUT, grants, ["principalType": "person", "principalID": editor.id, "role": "read"], token: e.f.session)
                case "grant":
                    let found = try await ProjectGrant.query(on: e.db).first()
                    let grant = try XCTUnwrap(found).requireID().uuidString
                    _ = try await e.f.test.json(.DELETE, "\(grants)/\(grant)", token: e.f.session)
                default:
                    // The right came through the parent; the project moves away from it.
                    let parent = Project(ownerID: try e.f.user.requireID(), parentID: nil, name: "Parent")
                    try await parent.save(on: e.db)
                    let direct = try await ProjectGrant.query(on: e.db).first()
                    let grant = try XCTUnwrap(direct)
                    grant.projectID = try parent.requireID(); try await grant.save(on: e.db)
                    let stored = try await Project.find(e.f.project.id, on: e.db)
                    let project = try XCTUnwrap(stored)
                    project.parentID = try parent.requireID(); try await project.save(on: e.db)
                    let still = try await self.startREST(e, editor)
                    XCTAssertEqual(still.status, .ok, "\(still.body)")
                    let moved = try await e.f.test.json(.PATCH, "/v1/projects/\(e.pid)", ["version": project.version, "moveToRoot": true], token: e.f.session)
                    XCTAssertEqual(moved.status, .ok, "\(moved.body ?? [:])")
                }
                let job = try await AgentJob.find(UUID(uuidString: jobID), on: e.db)
                XCTAssertEqual(job?.state, "cancelled", how)
            }
        }
    }

    /// A new owner has not allowed anybody yet.
    func testANewOwnerStartsWithTheOwnerOnly() async throws {
        try await run { e in
            let manager = try await self.member(e, "Manager", role: .manage)
            let set = try await self.setRule(e, "edit")
            XCTAssertEqual(set.status, .ok, "\(set.body)")
            let found = try await Project.find(e.f.project.id, on: e.db)
            let version = try XCTUnwrap(found).version
            let transfer = try await e.f.test.json(.PUT, "/v1/projects/\(e.pid)/owner", ["version": version, "ownerType": "person", "ownerID": manager.id], token: e.f.session)
            XCTAssertEqual(transfer.status, .ok, "\(transfer.body ?? [:])")
            let now = try await e.f.test.json(.GET, "/v1/projects/\(e.pid)/visibility", token: manager.token)
            XCTAssertEqual(now.body?["agentStart"] as? String, "owner")
        }
    }
}
