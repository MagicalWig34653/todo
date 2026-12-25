import Fluent
import Vapor

/// Card E71B0FF1 (ADR 0032 addendum 24.11.2026): a connection that holds the person's brain mandate reads and changes the
/// project lists of the person's other connections, limited to the projects of its own mandate. Domain code lives in
/// `MandatedConnectionService`; there is deliberately no tool that changes a mandate.
extension MCPController {
    static let connectionTools: [Tool] = [
        Tool(name: "list_project_groups", scope: "projects:read",
             description: "List the person's project groups as far as this connection can see them: [{id, name, projects:[{id,name}]}]. Only groups with at least one project this connection reaches, and only those projects. Read-only: groups, memberships and selections are managed by the person in the app (settings, Projektgruppen); there is no tool to change them."),
        Tool(name: "list_connections", scope: "projects:read",
             description: "List the person's other (not revoked) MCP connections: [{grantID, name, clientName, scopes, lastUsedAt, projects:[{id,name}], otherProjects:[{id,name}], subtreeProjectIDs}]. subtreeProjectIDs are the projects whose sub-projects, later ones included, belong to the selection. projects are the ones inside THIS connection's brain mandate; otherProjects the rest the connection reaches (you may remove those, never add them). Needs the person's brain mandate for this connection (brain_mandate_required). Use it to find the grantID for set_connection_projects."),
        Tool(name: "set_connection_projects", scope: "projects:write",
             description: "On behalf of the person, add projects to or remove them from the project list of another connection of the same person (for example a watcher connection that does not see a project and therefore never wakes the brain). Only projects in this connection's brain mandate can be added (outside_brain_mandate, nothing is applied then); removing only takes rights away and may name any project of the target (for example a locked customer project); adding needs that the person can read the project now. Needs the person's brain mandate (brain_mandate_required), a quote of their words (quote_required) and is refused for this connection itself (cannot_change_own_connection); a connection of another person is not_found, a revoked one grant_revoked. Idempotent: adding what is there or removing what is not is no error. Removing the last project of a connection without the scope projects:write is projects_required. An added project brings its sub-projects along, later ones included (includeSubprojects); present sub-projects outside your mandate stay out, their number is leftOutSubprojects, and what the person deselected stays deselected. Answer: {grantID, name, projects (inside the mandate, after the change), otherProjects, added, removed, leftOutSubprojects}. The person sees the change and can undo it. Every change is audited with the quote (GET /v1/settings/brain-mandate/audit). Mandates themselves cannot be changed by agents.",
             properties: ["grantID": Schema.uuid("Id of the target connection (from list_connections)."),
                          "addProjectIDs": Schema.stringArray("Project ids to add to the target connection (up to 50, no overlap with removeProjectIDs).", maxItems: 50),
                          "removeProjectIDs": Schema.stringArray("Project ids to remove from the target connection (up to 50).", maxItems: 50),
                          "includeSubprojects": Schema.boolean("Whether the sub-projects of the added projects belong to the selection too, later ones included. Absent: yes for projects the target does not have yet, no change for the others."),
                          "quote": Schema.string("The person's own words that authorise this change (required, up to 2000 characters).", maxLength: 2000)],
             required: ["grantID"]),
        Tool(name: "request_connection", scope: "projects:write",
             description: "On behalf of the person, ask for a (new) sign-in of a service connection (for example the chat watcher) without a browser login. Nothing changes until the person confirms with one tap in Todolino (confirmation request, push). No duplicates: name the connection with grantID or by its name; an existing connection of the person with that name (alive or ended by replay detection; by grantID also one you revoked) is renewed in place (same grantID, addProjectIDs and scopes are added; its old tokens keep working until the service collects the new ones), otherwise a new connection is created (then scopes are required). Several connections with the name: connection_ambiguous (end the duplicates with revoke_connection first). Answer: {actionRequestID, state: pending, mode: renew|create, grantID?, name, clientID, deviceCode, grantType, tokenEndpoint, interval, expiresIn, summary}. Hand clientID and deviceCode to the service only (never into a card, comment or log); it polls POST tokenEndpoint with grant_type=grantType, client_id, device_code every `interval` seconds: authorization_pending until the tap, access_denied if rejected, then access and refresh token once. Needs the person's brain mandate (brain_mandate_required), projects inside it (outside_brain_mandate) and a quote (quote_required). Never this connection itself (cannot_change_own_connection); a connection the person revoked is grant_revoked. If the renewed or new connection reaches further than this one (scopes, projects, mandate), the person sees a warning listing what is added and decides; your answers do not contain it. Access that grows after you asked is not executed (access_changed; on collection access_denied): ask again. Wait for the decision with get_action_request or wait_for_events.",
             properties: ["grantID": Schema.uuid("Optional id of the connection to renew (from list_connections)."),
                          "name": Schema.string("Name of the connection, for example \"Wächter (Mac)\". Without grantID it finds the connection to renew; it names a new one.", maxLength: 80),
                          "scopes": Schema.stringArray("Scopes the connection needs (required for a new connection; for a renewal they are added to the existing ones).", maxItems: 30),
                          "addProjectIDs": Schema.stringArray("Project ids of your mandate the connection should reach (added to its list, up to 50).", maxItems: 50),
                          "quote": Schema.string("The person's own words that authorise this request (required, up to 2000 characters).", maxLength: 2000)]),
        Tool(name: "revoke_connection", scope: "projects:write",
             description: "On behalf of the person, end another connection of the same person (for example a duplicate left by a setup script). Takes effect at once (never taken over by a later sign-in); the person sees „Vom Brain widerrufen“ with your quote and can restore it. Needs the person's brain mandate (brain_mandate_required) and a quote (quote_required); never this connection itself (cannot_change_own_connection); a connection of another person is not_found. Audited (connection.revoked). Answer: {grantID, name, revoked, wasLive}.",
             properties: ["grantID": Schema.uuid("Id of the connection to end (from list_connections)."),
                          "quote": Schema.string("The person's own words that authorise this (required, up to 2000 characters).", maxLength: 2000)],
             required: ["grantID"]),
    ]

    func callConnection(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database, issuer: String = "") async throws -> JSONValue {
        switch name {
        case "list_project_groups":
            let reach = Set(grant.effectiveProjects)
            var out: [JSONValue] = []
            for g in try await ProjectGroup.query(on: db).filter(\.$userID == user.requireID()).sort(\.$nameKey).all() {
                let members = try await ProjectGroupMember.query(on: db).filter(\.$groupID == g.requireID()).all().map(\.projectID).filter(reach.contains)
                guard !members.isEmpty else { continue }
                let projects = try await Project.query(on: db).filter(\.$id ~~ members).sort(\.$name).all()
                out.append(.object(["id": .string(try g.requireID().uuidString), "name": .string(g.name),
                    "projects": .array(try projects.map { .object(["id": .string(try $0.requireID().uuidString), "name": .string($0.name)]) })]))
            }
            return .array(out)
        case "list_connections":
            return try .encoded(try await MandatedConnectionService.list(user: user, caller: grant, db: db))
        case "set_connection_projects":
            let target = try uuid(a["grantID"])
            let add = try projectIDs(a, "addProjectIDs"), remove = try projectIDs(a, "removeProjectIDs")
            return try .encoded(try await MandatedConnectionService.set(user: user, caller: grant, target: target, add: add, remove: remove,
                includeSubprojects: try optionalBool(a, "includeSubprojects"),
                quote: try optionalString(a, "quote"), db: db))
        case "request_connection":
            let grantID = a["grantID"].isNull ? nil : try uuid(a["grantID"])
            var scopes: [String]?
            if !a["scopes"].isNull {
                guard case .array(let items) = a["scopes"], items.count <= 30 else { throw Abort(.badRequest, reason: "invalid_scope") }
                scopes = try items.map { guard let s = $0.string else { throw Abort(.badRequest, reason: "invalid_scope") }; return s }
            }
            return try await ConnectionRequestService.request(user: user, caller: grant, grantID: grantID, name: try optionalString(a, "name"),
                scopes: scopes, adds: try projectIDs(a, "addProjectIDs"), quote: try optionalString(a, "quote"), issuer: issuer, db: db)
        case "revoke_connection":
            return try await ConnectionRequestService.revoke(user: user, caller: grant, target: try uuid(a["grantID"]),
                quote: try optionalString(a, "quote"), db: db)
        default: throw Abort(.notFound)
        }
    }

    /// Absent or null = empty; anything but an array of UUID strings is rejected (`invalid_projects` / `invalid_id`).
    private func projectIDs(_ a: JSONValue, _ key: String) throws -> [UUID] {
        if a[key].isNull { return [] }
        guard case .array(let items) = a[key], items.count <= MandatedConnectionService.maxProjectsPerCall else { throw Abort(.badRequest, reason: "invalid_projects") }
        return try items.map { try uuid($0) }
    }
}
