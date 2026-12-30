import Fluent
import Vapor

/// "Läuft gerade" (card 9584F344, contracts/running-work.yaml). Same service as `GET /v1/running-work`.
extension MCPController {
    static let runningTools: [Tool] = [
        Tool(name: "get_running_work", scope: "tasks:read",
             description: "What runs right now in the projects you may read and that are in your grant, as the person sees it on the page \"Läuft gerade\": {serverTime, doneToday (cards done since UTC midnight), projects:[{id, name}], tasks:[{taskID, projectID, title, step, since}]}. step: needs_you = an open question or pending review you may act on; checking = the card is in review; building = in progress with a sign of life in the last 30 minutes. No machine names, account names or claimant labels. At most 200 tasks, longest running first.",
             properties: [:]),
    ]

    func callRunning(user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        try .encoded(try await RunningWorkService(user: user, db: db, allowedProjects: Set(grant.effectiveProjects)).read())
    }
}
