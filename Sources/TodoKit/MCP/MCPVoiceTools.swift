import Fluent
import Vapor

/// Local-only voice projects for agents (card 1645237C): the same setting as in the administration of the PWA.
/// Protecting a project is immediate; releasing it to the cloud voice needs the person's confirmation (class C).
extension MCPController {
    static let voiceTools: [Tool] = [
        Tool(name: "list_voice_local_only_projects", scope: "admin:read",
             description: "Administrators only: which of this connection's projects never go to the cloud voice (OpenAI). Returns {locked, projects:[{id,name,path,owner,parentID,selected,always}], otherSelected}. selected = chosen itself (subprojects follow), always = \"Kubus\" project (cannot be released), locked = fixed by the server's environment."),
        Tool(name: "set_voice_local_only_project", scope: "admin:write",
             description: "Administrators only: keep a project and its subprojects away from the cloud voice (localOnly true, takes effect at once) or release it again (localOnly false, the person confirms it in the app).",
             properties: ["projectID": Schema.uuid("Project."), "localOnly": Schema.boolean("true: never send its content to OpenAI.")],
             required: ["projectID", "localOnly"]),
    ]

    private struct VoiceProjects: Encodable {
        let locked: Bool
        let projects: [VoiceLocalOnlyProject]
        /// Chosen projects outside this connection (not named).
        let otherSelected: Int
    }

    func callVoice(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database, app: Application) async throws -> JSONValue {
        guard user.isAdmin else { throw Abort(.forbidden, reason: "forbidden") }
        let runtime = try app.requireSettingsRuntime()
        func state() async throws -> JSONValue {
            let all = try await VoiceLocalOnly.overview(runtime, on: db)
            let granted = Set(grant.effectiveProjects)
            return try .encoded(VoiceProjects(locked: all.locked, projects: all.projects.filter { granted.contains($0.id) },
                                              otherSelected: all.projects.filter { $0.selected && !granted.contains($0.id) }.count))
        }
        if name == "list_voice_local_only_projects" { return try await state() }
        let projectID = try uuid(a["projectID"])
        _ = try await project(projectID, user: user, grant: grant, db: db)
        guard let localOnly = try optionalBool(a, "localOnly") else { throw Abort(.badRequest, reason: "invalid_arguments") }
        if VoiceLocalOnly.isLocked(runtime) { throw Abort(.conflict, reason: "setting_locked") }
        if localOnly {
            try await VoiceLocalOnly.store(projectID, localOnly: true, admin: user, on: db)
            await runtime.refresh(force: true)
        } else if try await VoiceLocalOnly.overview(runtime, on: db).projects.contains(where: { $0.id == projectID && $0.selected }) {
            let label = try await OAuthClient.find(grant.clientID, on: db)?.name
            let request = try await ActionRequestService.create(tool: name, args: ["projectID": projectID.uuidString], user: user,
                                                                grant: grant, label: label, on: db)
            throw ConfirmationRequired(requestID: try request.requireID())
        }
        return try await state()
    }
}

extension ConfirmableActions {
    static let releaseVoiceProject = ConfirmableAction(
        tool: "set_voice_local_only_project",
        describe: { args, user, db in
            guard user.isAdmin else { throw Abort(.forbidden, reason: "forbidden") }
            guard let id = args["projectID"].flatMap(UUID.init(uuidString:)), let project = try await Project.find(id, on: db) else { throw Abort(.notFound) }
            return .init(summary: "Projekt „\(project.name)“ fürs Sprechen nicht mehr nur lokal behandeln: Inhalte dürfen dann an OpenAI gehen",
                         impact: ActionImpact(targetType: "project", targetID: id, targetName: project.name, destructive: false), projectIDs: [id])
        },
        execute: { args, user, db in
            guard let id = args["projectID"].flatMap(UUID.init(uuidString:)) else { throw Abort(.badRequest, reason: "invalid_projectID") }
            try await VoiceLocalOnly.store(id, localOnly: false, admin: user, on: db)
            return "released"
        },
        requiredScope: "admin:write")
}
