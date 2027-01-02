import Fluent
import Vapor

/// Card C68A66E3 (way A): the claim of a runner job issues a short-lived MCP token for exactly that run. It is an ordinary
/// access token of a hidden `OAuthGrant` (`run_id` set) that reaches only the job's project, with the device owner's rights
/// cut by the grant's scopes. Every `/mcp` request re-checks the run; the token is rejected as soon as the run ended, the job
/// is no longer open, the person lost the start right, the device was revoked, the token expired or the grant was revoked. No refresh token exists.
enum RunMCPToken {
    /// Upper bound; the token normally ends earlier with the run (see `isLive`).
    static let lifetime: TimeInterval = 12 * 3600
    static let clientName = "Todolino Runner"
    /// Work on the project's board; no account, sharing, team or admin tools and no creating projects.
    static let scopes = OAuthController.scopes.filter {
        !($0.hasPrefix("account:") || $0.hasPrefix("sharing:") || $0.hasPrefix("teams:") || $0.hasPrefix("admin:")
          || $0 == "projects:write" || $0 == "filters:write" || $0 == "priorities:write")
    }

    /// Tools that act on the account instead of one project; their scopes overlap with board work, so they are named.
    static let accountTools = Set((MCPController.channelTools + MCPController.callTools + MCPController.seatsTools + MCPController.machineTools
        + MCPController.runningTools + MCPController.taskModeTools).map(\.name))
        .union(["report_usage", "list_labels", "create_label", "update_label", "delete_label", "list_filters", "run_filter",
                "list_project_groups", "list_runner_devices", "revoke_runner_binding"])

    static func allows(_ tool: String, for grant: OAuthGrant) -> Bool { grant.runID == nil || !accountTools.contains(tool) }

    /// Called inside the claim transaction. Returns the raw token, shown once.
    static func issue(run: AgentRun, job: AgentJob, device: RunnerDevice, settings: AppSettings, on db: any Database) async throws -> String {
        let client: OAuthClient
        if let existing = try await OAuthClient.query(on: db).filter(\.$name == clientName).first() { client = existing }
        else { client = OAuthClient(name: clientName, redirects: []); try await client.save(on: db) }
        let grant = OAuthGrant(userID: device.ownerID, clientID: try client.requireID(), resource: settings.oauthResource,
                               scopes: scopes, projects: [job.projectID], name: "Lauf \(try run.requireID().uuidString.prefix(8))")
        grant.runID = try run.requireID()
        try await grant.save(on: db)
        let raw = AuthSupport.randomToken()
        try await OAuthSecret(raw: raw, kind: "access", grantID: grant.requireID(), lifetime: lifetime).save(on: db)
        return raw
    }

    /// Whether the run behind a run grant still allows MCP access. Grants without a run are not affected.
    static func isLive(_ grant: OAuthGrant, on db: any Database) async throws -> Bool {
        guard let runID = grant.runID else { return true }
        guard let run = try await AgentRun.find(runID, on: db), run.endedAt == nil,
              let job = try await AgentJob.find(run.jobID, on: db), PipelineExecution.openJobStates.contains(job.state),
              let device = try await RunnerDevice.find(run.deviceID, on: db), device.revokedAt == nil,
              let binding = try await ProjectRunnerBinding.find(job.bindingID, on: db) else { return false }
        return try await AgentService.isAuthorized(binding, device: device, on: db)
    }
}

struct AddOAuthGrantRunID: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema("oauth_grants").field("run_id", .uuid).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema("oauth_grants").deleteField("run_id").update()
    }
}
