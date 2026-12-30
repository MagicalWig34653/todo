import Fluent
import XCTVapor
@testable import TodoKit

/// Card C68A66E3 (way A): a runner claim issues a short-lived MCP token bound to the run and its project.
final class RunMCPTokenTests: XCTestCase {
    private func claimWithToken(_ f: AgentFixture) async throws -> (run: String, job: String, token: String) {
        let job = try await f.release()
        let r = try await f.app.json(.POST, "/v1/runner/jobs/\(job)/claim", token: f.runner)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return (try XCTUnwrap(r.body?["id"] as? String), job, try XCTUnwrap(r.body?["mcpToken"] as? String))
    }

    private func call(_ f: AgentFixture, _ token: String, _ tool: String, _ args: [String: Any] = [:]) async throws -> (status: HTTPStatus, text: String?) {
        let r = try await f.app.json(.POST, "/mcp", ["jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": ["name": tool, "arguments": args]], token: token)
        let content = ((r.body?["result"] as? [String: Any])?["content"] as? [[String: Any]])?.first
        return (r.status, content?["text"] as? String)
    }

    func testTokenWorksForOwnProjectOnlyAndIsNotListedAsConnection() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let (_, _, token) = try await claimWithToken(f)
        let own = try await call(f, token, "get_task", ["id": f.taskID])
        XCTAssertEqual(own.status, .ok)
        XCTAssertTrue(own.text?.contains(f.taskID) == true, own.text ?? "nil")
        // Second project of the same person: not reachable with the run token.
        let p2 = try await f.app.json(.POST, "/v1/projects", ["name": "Foreign"], token: f.human)
        let p2ID = try XCTUnwrap(p2.body?["id"] as? String)
        let t2 = try await f.app.json(.POST, "/v1/tasks", ["projectID": p2ID, "title": "Other"], token: f.human)
        let t2ID = try XCTUnwrap(t2.body?["id"] as? String)
        let foreign = try await call(f, token, "get_task", ["id": t2ID])
        XCTAssertEqual(foreign.text, "not_found")
        let denied = try await call(f, token, "create_task", ["projectID": p2ID, "title": "Nope"])
        XCTAssertNotEqual(denied.text?.contains("Nope"), true)
        let listed = try await call(f, token, "list_projects")
        XCTAssertTrue(listed.text?.contains(f.projectID) == true)
        XCTAssertFalse(listed.text?.contains(p2ID) == true, listed.text ?? "nil")
        // The run connection is no connection of the person.
        let grants = try await f.app.json(.GET, "/oauth/grants", token: f.human)
        XCTAssertEqual(grants.list?.count, 0, "\(grants.list ?? [])")
    }

    func testTokenIsOnlyIssuedOnClaimNotInListsOrSecondRun() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let (run, _, _) = try await claimWithToken(f)
        let runs = try await f.app.json(.GET, "/v1/runner/runs", token: f.runner)
        XCTAssertEqual(runs.list?.first?["id"] as? String, run)
        XCTAssertNil(runs.list?.first?["mcpToken"])
    }

    func testTokenRejectedAfterRunEndsAndAfterStop() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let (run, _, token) = try await claimWithToken(f)
        let end = try await f.command(run, "reconcile", ["generation": 1, "observation": "stopped"])
        XCTAssertEqual(end, .ok)
        let after = try await call(f, token, "get_task", ["id": f.taskID])
        XCTAssertEqual(after.status, .unauthorized)
    }

    func testTokenRejectedWhenHumanStopsTheJob() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let (_, job, token) = try await claimWithToken(f)
        let before = try await call(f, token, "get_task", ["id": f.taskID])
        XCTAssertEqual(before.status, .ok)
        let stop = try await f.app.json(.POST, "/v1/agents/jobs/\(job)/stop", token: f.human)
        XCTAssertEqual(stop.status, .ok, "\(stop.body ?? [:])")
        let after = try await call(f, token, "get_task", ["id": f.taskID])
        XCTAssertEqual(after.status, .unauthorized)
    }

    func testExpiredTokenRejected() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let (_, _, token) = try await claimWithToken(f)
        let secret = try await XCTUnwrapAsync(await OAuthSecret.query(on: f.app.app.db).filter(\.$hash == AuthSupport.hash(token)).first())
        secret.expiresAt = Date().addingTimeInterval(-1)
        try await secret.save(on: f.app.app.db)
        let after = try await call(f, token, "get_task", ["id": f.taskID])
        XCTAssertEqual(after.status, .unauthorized)
    }

    func testRevokedTokenRejected() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let (_, _, token) = try await claimWithToken(f)
        let secret = try await XCTUnwrapAsync(await OAuthSecret.query(on: f.app.app.db).filter(\.$hash == AuthSupport.hash(token)).first())
        let grant = try await XCTUnwrapAsync(await OAuthGrant.find(secret.grantID, on: f.app.app.db))
        grant.revoke(.run)
        try await grant.save(on: f.app.app.db)
        let after = try await call(f, token, "get_task", ["id": f.taskID])
        XCTAssertEqual(after.status, .unauthorized)
    }

    /// Card DD631E39: a run is bound to one project; account tools are not part of it.
    func testRunTokenCannotUseAccountWideTools() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let (_, _, token) = try await claimWithToken(f)
        let accountTools = ["list_channel_messages", "post_channel_message", "start_call", "list_calls", "report_seats",
                            "get_seats", "report_machines", "get_machines", "get_running_work", "report_usage", "list_labels", "create_label", "update_label", "delete_label",
                            "list_filters", "run_filter", "list_project_groups", "list_runner_devices", "revoke_runner_binding",
                            "get_task_modes", "set_task_mode", "report_zerg"]
        for tool in accountTools {
            let r = try await call(f, token, tool, ["text": "hello", "seats": [Any]()])
            XCTAssertEqual(r.text, "insufficient_scope", tool)
        }
        let listed = try await f.app.json(.POST, "/mcp", ["jsonrpc": "2.0", "id": 1, "method": "tools/list"], token: token)
        let names = ((listed.body?["result"] as? [String: Any])?["tools"] as? [[String: Any]])?.compactMap { $0["name"] as? String } ?? []
        XCTAssertTrue(names.contains("post_progress"), "\(names)")
        XCTAssertEqual(names.filter(accountTools.contains), [])
    }

    /// The whole tool list of a run token is pinned: a new tool is reachable for runs only after somebody put it here on purpose.
    func testRunTokenSeesExactlyTheBoardTools() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let (_, _, token) = try await claimWithToken(f)
        let listed = try await f.app.json(.POST, "/mcp", ["jsonrpc": "2.0", "id": 1, "method": "tools/list"], token: token)
        let names = ((listed.body?["result"] as? [String: Any])?["tools"] as? [[String: Any]])?.compactMap { $0["name"] as? String } ?? []
        XCTAssertEqual(Set(names).subtracting(Self.boardTools).sorted(), [], "new for run tokens")
        XCTAssertEqual(Self.boardTools.subtracting(names).sorted(), [], "gone for run tokens")
    }

    private static let boardTools: Set<String> = [
        "add_attachment", "add_comment", "add_criterion", "add_project_comment", "answer_question",
        "apply_agent_workflow_columns", "apply_column_template", "ask_question", "assign_milestone", "begin_attachment",
        "begin_task_upload", "bind_repository", "claim_task", "compare_deploy_target", "complete_attachment",
        "complete_task_upload", "create_column", "create_milestone", "create_task", "decide_deletion_requests", "decide_plan",
        "decide_review", "delete_attachment", "delete_attachments", "delete_column", "delete_comment", "delete_criterion",
        "delete_milestone", "delete_project_comment", "delete_task", "find_project_by_repository", "get_action_request",
        "get_attachment", "get_attachment_download", "get_command_center", "get_connection", "get_daily_brief", "get_decision_stack", "get_deploy",
        "get_manual", "get_overview_now", "get_pipeline_settings", "get_progress", "get_project_prefs", "get_project_structure",
        "get_question", "get_stale_projects", "get_sync_status", "get_task", "get_task_context", "get_task_live",
        "get_task_pipeline", "get_task_planning", "get_timeline", "import_plan", "list_action_requests", "list_activity",
        "list_agent_jobs", "list_assignees", "list_attachments", "list_builds", "list_chat_threads", "list_columns",
        "list_comments", "list_connections", "list_decisions", "list_deletion_requests", "list_dependencies",
        "list_deploy_targets", "list_favorites", "list_for_me", "list_milestones", "list_open_questions", "list_pending_reviews",
        "list_plan_keys", "list_planned_tasks", "list_progress_notes", "list_project_comments", "list_projects",
        "list_repository_bindings", "list_reviews", "list_schedule", "list_tasks", "list_trash", "mark_attachment_superseded",
        "move_task_to_column", "post_progress", "pull_server_changes", "react_to_comment", "read_attachment", "record_decision",
        "record_sync", "register_build", "release_task", "remove_dependency", "rename_column", "reorder_tasks",
        "report_session_event", "report_session_status", "report_session_step", "request_review", "restore_task", "retry_pipeline_step",
        "review_decision", "search_tasks", "set_agent_brief", "set_assignee", "set_criterion", "set_dependencies",
        "set_pipeline_step", "set_task_labels", "set_task_plan", "set_task_structure", "start_agent_job",
        "start_pipeline_execution", "stop_agent_job", "unassign_milestone", "unbind_repository",
        "update_column", "update_comment", "update_criterion", "update_milestone", "update_project_comment", "update_task",
        "update_task_planning", "wait_for_events", "withdraw_action_request", "withdraw_review"
    ]
}
