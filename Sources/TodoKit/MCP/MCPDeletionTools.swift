import Fluent
import Vapor

/// Card 0843D13A: tools for the connection that holds the brain mandate. Domain code: `MandatedDeletionService`.
extension MCPController {
    static let deletionTools: [Tool] = [
        Tool(name: "list_deletion_requests", scope: "tasks:read",
             description: "List the open deletion requests of the person's OTHER connections that your brain mandate covers: {bundles:[{taskID, taskTitle, projectID, projectName, tool, agentLabel, reason, count, items:[{id,name}]}], singles:[...]}. items[].id and singles[].id are the ids for decide_deletion_requests. Without a mandate: brain_mandate_required; with the mandate's switch \"Löschanträge\" off (the default, only the person turns it on): deletion_requests_not_allowed.",
             properties: [:]),
        Tool(name: "decide_deletion_requests", scope: "tasks:write",
             description: "On behalf of the person, confirm (delete, cannot be undone) or reject open deletion requests, a whole bundle in one call. Only after the person said so: quote their words. Needs the brain mandate for every card's project (brain_mandate_required / outside_brain_mandate / quote_required) and its switch \"Löschanträge\" on (deletion_requests_not_allowed: do not retry, ask the person); never requests of this same connection (cannot_decide_own_request); only deletions of attachments, comments and criteria (not_a_deletion). If one id is refused nothing is decided. Answer: {results:[{id, state, code}]}.",
             properties: ["actionRequestIDs": Schema.stringArray("Ids from list_deletion_requests (1 to 500).", maxItems: 500),
                          "decision": Schema.string("confirm or reject.", maxLength: 10),
                          "quote": Schema.string("The person's own words that authorise this (required, up to 2000 characters).", maxLength: 2000)],
             required: ["actionRequestIDs", "decision"]),
    ]

    func callDeletion(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        switch name {
        case "list_deletion_requests":
            return try .encoded(try await MandatedDeletionService.list(user: user, grant: grant, db: db))
        case "decide_deletion_requests":
            guard case .array(let items) = a["actionRequestIDs"], items.count <= 500 else { throw Abort(.badRequest, reason: "invalid_ids") }
            let results = try await MandatedDeletionService.decide(try requiredString(a, "decision"), ids: try items.map { try uuid($0) },
                quote: try optionalString(a, "quote"), user: user, grant: grant, db: db)
            return try .encoded(["results": results])
        default: throw Abort(.notFound)
        }
    }
}
