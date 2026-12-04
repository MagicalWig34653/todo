import Fluent
import Vapor

/// Seats overview (card 2E48429F, contracts/seats.yaml). Same service as REST (`SeatsService`). The own snapshot belongs to
/// the account (the OAuth scope is the gate); seats shared by team members are filtered to the connection's projects (ADR 0049).
extension MCPController {
    static let seatsTools: [Tool] = [
        Tool(name: "report_seats", scope: "tasks:write",
             description: "Report the state of your work seats as ONE snapshot per account (every call overwrites the previous one; at most one write per 5 seconds, 429 rate_limited). Used by the orchestrator so the person sees on the Seats page who works on what. Never report job texts, paths or transcripts. Texts are single line, shortened and masked ([gefiltert]). Limits: at most 24 seats with unique ids, at most 4 tags per seat; anything else is 400 invalid_seats. Answer {updatedAt, stale:false, header, seats}.",
             properties: ["header": .object(["type": .string("object"), "description": .string("Optional summary: ampel (gruen|gelb|rot), freeForBrain (number), codexUsedPct and codexAllowedPct (0 to 100), nextReset (ISO 8601), note (one sentence, up to 200 characters). All fields optional.")]),
                          "seats": .object(["type": .string("array"), "maxItems": .number(Double(SeatsService.maxSeats)),
                                            "description": .string("The seats: {id (1 to 60, unique), kind claude|codex|instant, state running|free|blocked, blockReason?, project?, projectID?, card?, taskID?, job?, since?, deadline?, lastSign?, tags? (up to 4)}. Dates are ISO 8601."),
                                            "items": .object(["type": .string("object")])])],
             required: ["seats"]),
        Tool(name: "get_seats", scope: "tasks:read",
             description: "Read your last seats snapshot and the seats team members share with you: {serverTime, snapshot:{updatedAt, stale, header, seats}|null, instant:{taskID, projectID, projectName, title, assignedAt}|null, visibleTo:[{teamID, teamName, memberCount, visible, isDefault}], shared:[{ownerID, ownerName, teamID, teamName, updatedAt, stale, counts:{total, free, running, blocked}, seats:[{id, kind, state, blockCategory?, otherProject, project?, projectID?, card?, taskID?, since?, deadline?, lastSign?}]}]}. snapshot is null while nothing was reported; stale is true when it is older than 15 minutes (set by the server). Shared seats show project and card only for projects you and this connection may read, otherwise otherProject is true; blockCategory is weeklyGoal|timeWindow|machineLoad|disk|other. instant is the card the person handed to their instant seat by hand and that is not started yet: start it and report a seat {kind: instant, state: running, taskID}, which clears instant.",
             properties: [:]),
    ]

    func callSeats(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let service = SeatsService(user: user, db: db, allowedProjects: Set(grant.effectiveProjects))
        switch name {
        case "report_seats": return try .encoded(try await service.report(a))
        case "get_seats": return try .encoded(try await service.read())
        default: throw Abort(.badRequest, reason: "invalid_arguments")
        }
    }
}
