import Fluent
import Vapor

extension MCPController {
    static let confirmationNote = " Large action: it does not run immediately. The call returns confirmation_required with an actionRequestID; the user confirms or rejects it in Todolino. Wait with wait_for_events / get_action_request, do not call it again."

    /// Class C tools (ADR 0026): they only create a confirmation request.
    static let actionTools: [Tool] = [
        Tool(name: "delete_project", scope: "projects:write",
             description: "Delete a project with all its tasks and sub-projects (irreversible; owner only)." + confirmationNote,
             properties: ["projectID": Schema.uuid("Project id (must be in this connection's grant, together with all sub-projects)."),
                          "version": Schema.integer("Optional current project version; a stale version fails with version_conflict when the user confirms.", min: 0)],
             required: ["projectID"]),
        Tool(name: "delete_task", scope: "tasks:write",
             description: "Move a task with its comments, questions and attachments to the trash. It can be restored for 30 days (list_trash, restore_task), then it is removed for good." + confirmationNote,
             properties: ["taskID": Schema.uuid("Task id."),
                          "version": Schema.integer("Optional current task version.", min: 0)],
             required: ["taskID"]),
        Tool(name: "list_trash", scope: "tasks:read",
             description: "Deleted tasks that can still be restored, newest first, from the projects of this connection where you may edit. purgeAt is the moment the task is removed for good.",
             properties: [:]),
        Tool(name: "restore_task", scope: "tasks:write",
             description: "Restore a deleted task from the trash, with its comments, questions and attachments. Needs edit rights on the project.",
             properties: ["taskID": Schema.uuid("Task id from list_trash.")], required: ["taskID"]),
        Tool(name: "transfer_project_owner", scope: "projects:write",
             description: "Hand the ownership of a project to another person or team (owner only; the previous owner loses owner rights)." + confirmationNote,
             properties: ["projectID": Schema.uuid("Project id."),
                          "ownerType": Schema.string("person or team.", values: ["person", "team"]),
                          "ownerID": Schema.uuid("Id of the new owner (person or team)."),
                          "version": Schema.integer("Current project version.", min: 0)],
             required: ["projectID", "ownerType", "ownerID", "version"]),
        Tool(name: "list_action_requests", scope: "",
             description: "List the confirmation requests this connection created (newest first) with state pending|rejected|expired|executed|failed, summary and result.",
             properties: ["state": Schema.string("Optional filter.", values: ["pending", "confirmed", "rejected", "expired", "executed", "failed", "withdrawn"])]),
        Tool(name: "get_action_request", scope: "",
             description: "Read one confirmation request of this connection: state, summary and, once decided, the result ({ok, code}). pending means the user has not decided yet.",
             properties: ["id": Schema.uuid("actionRequestID from confirmation_required.")], required: ["id"]),
        Tool(name: "withdraw_action_request", scope: "",
             description: "Take back an own confirmation request that is still pending (e.g. sent by mistake or no longer needed). It disappears from the person's For you list and can no longer be confirmed. Only requests of this connection; decided ones (rejected, expired, executed, failed) answer not_pending. Do not flood: many similar requests are shown as one collective row, but withdraw the ones you no longer need.",
             properties: ["id": Schema.uuid("actionRequestID of a pending request of this connection.")], required: ["id"]),
    ]

    func callActions(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        func versionArg() throws -> [String: String] {
            guard let v = try intArgument(a["version"], reason: "invalid_version") else { return [:] }
            return ["version": String(v)]
        }
        func confirm(_ tool: String, _ args: [String: String]) async throws -> JSONValue {
            let label = try await OAuthClient.find(grant.clientID, on: db)?.name
            let request = try await ActionRequestService.create(tool: tool, args: args, user: user, grant: grant, label: label, on: db)
            throw ConfirmationRequired(requestID: try request.requireID())
        }
        switch name {
        case "delete_project":
            return try await confirm(name, try versionArg().merging(["projectID": uuid(a["projectID"]).uuidString]) { $1 })
        case "delete_task":
            return try await confirm(name, try versionArg().merging(["taskID": uuid(a["taskID"]).uuidString]) { $1 })
        case "list_trash":
            return try .encoded(try await Trash.list(user: user, db: db, allowed: Set(grant.effectiveProjects)))
        case "restore_task":
            let taskID = try uuid(a["taskID"]), allowed = Set(grant.effectiveProjects)
            return try await db.transaction { db in
                try .encoded(try TaskDTO(try await Trash.restore(taskID, user: user, db: db, allowed: allowed)))
            }
        case "transfer_project_owner":
            let type = try requiredString(a, "ownerType")
            guard ["person", "team"].contains(type) else { throw Abort(.badRequest, reason: "invalid_principal") }
            return try await confirm(name, try versionArg().merging(["projectID": uuid(a["projectID"]).uuidString, "ownerType": type,
                "ownerID": uuid(a["ownerID"]).uuidString]) { $1 })
        case "list_action_requests":
            let grantID = try grant.requireID()
            let rows = try await ActionRequestService(user: user, db: db).list(state: try optionalString(a, "state")).filter { $0.grantID == grantID }
            return try .encoded(rows.map { try ActionRequestDTO.forAgent($0) })
        case "get_action_request":
            let r = try await ActionRequestService(user: user, db: db).get(uuid(a["id"]))
            guard r.grantID == (try grant.requireID()) else { throw Abort(.notFound) }
            return try .encoded(try ActionRequestDTO.forAgent(r))
        case "withdraw_action_request":
            return try .encoded(ActionRequestDTO.forAgent(try await ActionRequestService.withdraw(uuid(a["id"]), grantID: grant.requireID(), user: user, on: db)))
        default: return try await callProjectTools(name, a, user: user, grant: grant, db: db)
        }
    }
}
