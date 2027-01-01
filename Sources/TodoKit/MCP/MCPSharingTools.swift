import Fluent
import Vapor

/// Shared domain steps of grants and teams. REST (`SharingController`), MCP tools and confirmed actions all run these,
/// so rights checks, validation and sync entries stay identical.
enum SharingOperations {
    /// Runs `operation` and records the visibility changes. The caller already holds the sharing-graph lock inside a transaction.
    static func recorded<T: Sendable>(user: User, db: any Database,
        _ operation: @Sendable (SharingAccess) async throws -> T) async throws -> T {
        let before = try await SyncRecorder.visibility(on: db)
        let result = try await operation(SharingAccess(user: user, db: db))
        try await SyncRecorder.recordVisibilityChanges(from: before, on: db)
        try await AgentService.revokeLostRunnerAccess(on: db)
        return result
    }

    /// Transaction + sharing-graph lock + sync entries (all sharing mutations and planning writes take the same lock).
    static func write<T: Sendable>(user: User, db: any Database,
        _ operation: @escaping @Sendable (SharingAccess) async throws -> T) async throws -> T {
        try await db.transaction { tx in
            try await lockSharingGraph(on: tx)
            return try await recorded(user: user, db: tx, operation)
        }
    }

    static func createTeam(_ access: SharingAccess, name raw: String) async throws -> Team {
        let name = try boundedText(raw)
        let team = Team(name: name, founderID: try access.user.requireID())
        try await team.save(on: access.db)
        try await TeamMembership(teamID: team.requireID(), userID: access.user.requireID(), isAdmin: true, accepted: true).save(on: access.db)
        return team
    }

    /// `keepAdmin`: a plain invitation through a connection never takes admin rights away (the app does that on purpose).
    static func inviteMember(_ access: SharingAccess, teamID: UUID, userID: UUID, isAdmin: Bool,
                             keepAdmin: Bool = false) async throws -> TeamMembership {
        let team = try await access.requireTeam(teamID, admin: true)
        guard let invitee = try await User.find(userID, on: access.db) else { throw Abort(.notFound) }
        if invitee.isLocked { throw Abort(.conflict, reason: "account_disabled") }
        if userID == team.founderID && !isAdmin { throw Abort(.conflict, reason: "team_founder_required") }
        let member = try await TeamMembership.query(on: access.db).filter(\.$teamID == teamID).filter(\.$userID == userID).first()
            ?? TeamMembership(teamID: teamID, userID: userID)
        member.isAdmin = isAdmin || (keepAdmin && member.isAdmin)
        try await member.save(on: access.db)
        return member
    }

    static func putGrant(_ access: SharingAccess, projectID: UUID, principalType: String, principalID: UUID, role: ProjectRole) async throws -> GrantDTO {
        _ = try await ProjectAccess(user: access.user, db: access.db).project(projectID, role: .manage)
        try await access.validatePrincipal(type: principalType, id: principalID)
        let grant = try await ProjectGrant.query(on: access.db).filter(\.$projectID == projectID)
            .filter(\.$principalType == principalType).filter(\.$principalID == principalID).first()
            ?? ProjectGrant(projectID: projectID, principalType: principalType, principalID: principalID, role: role)
        grant.role = role
        try await grant.save(on: access.db)
        return try await GrantDTO(grant, on: access.db)
    }

    /// Who the project is shared with, visible from the read role on (ADR 0055; the caller checked it). `inherited` adds what
    /// parent projects pass down, nearest first. `allowed` (MCP grant) limits which parents are named.
    static func grants(of project: Project, viewer: User, inherited: Bool, allowed: Set<UUID>? = nil, on db: any Database) async throws -> [GrantDTO] {
        let pid = try project.requireID()
        func rows(_ id: UUID) async throws -> [ProjectGrant] {
            try await ProjectGrant.query(on: db).filter(\.$projectID == id).sort(\.$id).all()
        }
        var result: [GrantDTO] = []
        for grant in try await rows(pid) { result.append(try await GrantDTO(grant, on: db)) }
        guard inherited else { return result }
        var current = project
        var seen: Set<UUID> = [pid]
        // The same walk as `SharingAccess.visibility`: up until a project does not inherit.
        while try await ProjectSharing.query(on: db).filter(\.$projectID == current.requireID()).first()?.inherits != false,
              let parentID = current.parentID, seen.insert(parentID).inserted, let parent = try await Project.find(parentID, on: db) {
            let readable = try await SharingAccess(user: viewer, db: db).visibility(parent).role != nil
            let visible = readable && (allowed?.contains(parentID) ?? true)
            for grant in try await rows(parentID) {
                result.append(try await GrantDTO(grant, inheritedFrom: parent, visible: visible, projectID: pid, on: db))
            }
            current = parent
        }
        return result
    }

    static func deleteGrant(_ access: SharingAccess, projectID: UUID, grantID: UUID) async throws {
        _ = try await ProjectAccess(user: access.user, db: access.db).project(projectID, role: .manage)
        guard let grant = try await ProjectGrant.find(grantID, on: access.db), grant.projectID == projectID else { throw Abort(.notFound) }
        try await grant.delete(on: access.db)
    }

    /// Who may start agents in the project; only the owner decides (card 4F2C1AE5).
    static func setAgentStart(_ access: SharingAccess, projectID: UUID, rule: AgentStartRule, version: Int?) async throws -> EffectiveVisibility {
        let project = try await agentStartProject(access, projectID: projectID, version: version)
        let policy = try await ProjectSharing.query(on: access.db).filter(\.$projectID == projectID).first() ?? ProjectSharing(project: project)
        policy.agentStart = rule
        try await policy.save(on: access.db)
        project.version += 1
        try await project.save(on: access.db)
        return try await access.visibility(project)
    }

    /// The project, if the person owns it and `version` (when given) is current.
    static func agentStartProject(_ access: SharingAccess, projectID: UUID, version: Int?) async throws -> Project {
        let projects = ProjectAccess(user: access.user, db: access.db)
        let project = try await projects.project(projectID)
        guard try await projects.ownsProject(project) else { throw try await AgentStartRefusal.ownerRequired(project, on: access.db) }
        if let version, version != project.version { throw Abort(.conflict, reason: "version_conflict") }
        return project
    }

    /// Someone a connection may invite without asking: the person, a member (or invitee) of this team, a member of one of the
    /// person's teams, or someone with a share on a project the person owns.
    static func isKnownInvitee(_ id: UUID, teamID: UUID, access: SharingAccess) async throws -> Bool {
        let me = try access.user.requireID()
        if id == me { return true }
        if try await TeamMembership.query(on: access.db).filter(\.$teamID == teamID).filter(\.$userID == id).first() != nil { return true }
        let mine = try await access.memberships().map(\.teamID)
        if !mine.isEmpty, try await TeamMembership.query(on: access.db).filter(\.$userID == id).filter(\.$accepted == true)
            .filter(\.$teamID ~~ mine).first() != nil { return true }
        let owned = try await Project.query(on: access.db).filter(\.$ownerID == me).all().map { try $0.requireID() }
        guard !owned.isEmpty else { return false }
        return try await ProjectGrant.query(on: access.db).filter(\.$projectID ~~ owned).filter(\.$principalType == "person")
            .filter(\.$principalID == id).first() != nil
    }

    /// People the account already works with on this project: itself, the owner, existing grantees and members of its accepted teams.
    /// Everyone else is a stranger; sharing a project with a stranger needs the person's confirmation.
    static func isKnownPerson(_ id: UUID, project: Project, access: SharingAccess) async throws -> Bool {
        let me = try access.user.requireID()
        if id == me || id == project.ownerID { return true }
        let pid = try project.requireID()
        if let sharing = try await ProjectSharing.query(on: access.db).filter(\.$projectID == pid).first(),
           sharing.ownerType == "person", sharing.ownerID == id { return true }
        if try await ProjectGrant.query(on: access.db).filter(\.$projectID == pid).filter(\.$principalType == "person")
            .filter(\.$principalID == id).first() != nil { return true }
        let mine = try await access.memberships().map(\.teamID)
        guard !mine.isEmpty else { return false }
        return try await TeamMembership.query(on: access.db).filter(\.$userID == id).filter(\.$accepted == true)
            .filter(\.$teamID ~~ mine).first() != nil
    }

    /// Why a grant cannot be set directly by a connection (nil = direct execution is fine).
    static func grantNeedsConfirmation(_ access: SharingAccess, project: Project, principalType: String, principalID: UUID,
        role: ProjectRole, grantedProjects: Set<UUID>) async throws -> Bool {
        if role == .manage { return true }
        // Where the role also allows starting agents, a grant widens that right too.
        if try await access.visibility(project).agentStart.allows(role: role, owner: false) { return true }
        if principalType == "person", !(try await isKnownPerson(principalID, project: project, access: access)) { return true }
        return !(try await Project.subtree(of: project.requireID(), on: access.db)).isSubset(of: grantedProjects)
    }
}

extension ConfirmableActions {
    private static func uuid(_ args: [String: String], _ key: String) throws -> UUID {
        guard let raw = args[key], let id = UUID(uuidString: raw) else { throw Abort(.badRequest, reason: "invalid_\(key)") }
        return id
    }
    private static func parsedRole(_ args: [String: String]) throws -> ProjectRole {
        guard let raw = args["role"], let role = ProjectRole(rawValue: raw) else { throw Abort(.badRequest, reason: "invalid_role") }
        return role
    }
    private static func principalName(_ type: String, _ id: UUID, on db: any Database) async throws -> String {
        let name = type == "team" ? try await Team.find(id, on: db)?.name : try await User.find(id, on: db)?.displayName
        return name ?? "?"
    }
    private static func checkVersion(_ args: [String: String], _ project: Project) throws {
        if let raw = args["version"], let v = Int(raw), v != project.version { throw Abort(.conflict, reason: "version_conflict") }
    }

    static let setProjectGrant = ConfirmableAction(
        tool: "set_project_grant",
        describe: { args, user, db in
            let projectID = try uuid(args, "projectID"), principalID = try uuid(args, "principalID")
            let role = try parsedRole(args)
            guard let type = args["principalType"], ["person", "team"].contains(type) else { throw Abort(.badRequest, reason: "invalid_principal") }
            let project = try await ProjectAccess(user: user, db: db).project(projectID, role: .manage)
            try checkVersion(args, project)
            try await SharingAccess(user: user, db: db).validatePrincipal(type: type, id: principalID)
            let subs = try await Project.subtree(of: projectID, on: db).count - 1
            let name = try await principalName(type, principalID, on: db)
            var text = "Projekt „\(project.name)“ für \(type == "team" ? "das Team" : "") „\(name)“ mit der Rolle \(role.rawValue) freigeben"
            if subs > 0 { text += " (gilt auch für \(subs) Unterprojekt\(subs == 1 ? "" : "e"))" }
            return .init(summary: text, impact: ActionImpact(targetType: "project", targetID: projectID, targetName: project.name,
                subprojects: subs, destructive: false), projectIDs: [projectID])
        },
        execute: { args, user, db in
            let projectID = try uuid(args, "projectID"), principalID = try uuid(args, "principalID")
            let role = try parsedRole(args)
            let type = args["principalType"] ?? ""
            let project = try await ProjectAccess(user: user, db: db).project(projectID, role: .manage)
            try checkVersion(args, project)
            _ = try await SharingOperations.recorded(user: user, db: db) { access in
                try await SharingOperations.putGrant(access, projectID: projectID, principalType: type, principalID: principalID, role: role)
            }
            return "grant_set"
        },
        requiredScope: "sharing:write")

    static let revokeProjectGrant = ConfirmableAction(
        tool: "revoke_project_grant",
        describe: { args, user, db in
            let projectID = try uuid(args, "projectID"), grantID = try uuid(args, "grantID")
            let project = try await ProjectAccess(user: user, db: db).project(projectID, role: .manage)
            try checkVersion(args, project)
            guard let grant = try await ProjectGrant.find(grantID, on: db), grant.projectID == projectID else { throw Abort(.notFound) }
            let name = try await principalName(grant.principalType, grant.principalID, on: db)
            return .init(summary: "Freigabe von „\(name)“ (\(grant.role.rawValue)) am Projekt „\(project.name)“ entziehen",
                impact: ActionImpact(targetType: "project", targetID: projectID, targetName: project.name, destructive: true), projectIDs: [projectID])
        },
        execute: { args, user, db in
            let projectID = try uuid(args, "projectID"), grantID = try uuid(args, "grantID")
            let project = try await ProjectAccess(user: user, db: db).project(projectID, role: .manage)
            try checkVersion(args, project)
            try await SharingOperations.recorded(user: user, db: db) { access in
                try await SharingOperations.deleteGrant(access, projectID: projectID, grantID: grantID)
            }
            return "grant_revoked"
        },
        requiredScope: "sharing:write")

    /// Used for admin invitations (an admin can later share team-owned projects) and for people not known yet; other
    /// invitations run directly.
    static let inviteTeamAdmin = ConfirmableAction(
        tool: "invite_team_member",
        describe: { args, user, db in
            let teamID = try uuid(args, "teamID"), userID = try uuid(args, "userID")
            let team = try await SharingAccess(user: user, db: db).requireTeam(teamID, admin: true)
            guard let invitee = try await User.find(userID, on: db) else { throw Abort(.notFound) }
            if invitee.isLocked { throw Abort(.conflict, reason: "account_disabled") }
            let isAdmin = args["isAdmin"] == "true"
            let invitation = "„\(invitee.displayName)“ in das Team „\(team.name)“ einladen\(isAdmin ? " (als Admin)" : "")"
            let names = try await teamProjectNames(teamID, on: db)
            var text = invitation
            if !names.isEmpty {
                let listed = 10, rest = names.count - listed
                text += " und damit nach Annahme Zugriff auf \(names.prefix(listed).joined(separator: ", "))"
                if rest > 0 { text += " und \(rest == 1 ? "1 weiteres Projekt" : "\(rest) weitere Projekte")" }
                text += " geben"
            }
            // The names are for the person only: the asking connection may not reach those projects.
            return .init(summary: text,
                impact: ActionImpact(targetType: "team", targetID: teamID, targetName: team.name, destructive: false,
                                     agentSummary: invitation), projectIDs: [])
        },
        execute: { args, user, db in
            let teamID = try uuid(args, "teamID"), userID = try uuid(args, "userID")
            _ = try await SharingOperations.recorded(user: user, db: db) { access in
                try await SharingOperations.inviteMember(access, teamID: teamID, userID: userID, isAdmin: args["isAdmin"] == "true", keepAdmin: true)
            }
            return "invited"
        },
        requiredScope: "teams:write")

    /// Only used to let more people start agents; tightening the right runs directly.
    static let setAgentStartRight = ConfirmableAction(
        tool: "set_agent_start_right",
        describe: { args, user, db in
            let projectID = try uuid(args, "projectID"), rule = try parsedAgentStart(args)
            let access = SharingAccess(user: user, db: db)
            let project = try await SharingOperations.agentStartProject(access, projectID: projectID, version: args["version"].flatMap(Int.init))
            let role = rule == .edit ? "Bearbeiten" : "Verwalten"
            let who = rule == .owner ? "nur noch, wem das Projekt gehört" : "alle ab der Rolle „\(role)“"
            return .init(summary: "Agenten starten im Projekt „\(project.name)“ dürfen künftig \(who)",
                impact: ActionImpact(targetType: "project", targetID: projectID, targetName: project.name, destructive: false), projectIDs: [projectID])
        },
        execute: { args, user, db in
            let projectID = try uuid(args, "projectID"), rule = try parsedAgentStart(args)
            _ = try await SharingOperations.recorded(user: user, db: db) { access in
                try await SharingOperations.setAgentStart(access, projectID: projectID, rule: rule, version: args["version"].flatMap(Int.init))
            }
            return "agent_start_set"
        },
        requiredScope: "sharing:write")

    private static func parsedAgentStart(_ args: [String: String]) throws -> AgentStartRule {
        guard let rule = args["agentStart"].flatMap(AgentStartRule.init(rawValue:)) else { throw Abort(.badRequest, reason: "invalid_agent_start") }
        return rule
    }

    /// Every project a member of the team can see (mirrors `SharingAccess.visibility`): owned by the team or shared with it,
    /// plus the sub-projects that inherit from those. Sorted by name.
    private static func teamProjectNames(_ teamID: UUID, on db: any Database) async throws -> [String] {
        let owned = try await ProjectSharing.query(on: db).filter(\.$ownerType == "team").filter(\.$ownerID == teamID).all().map(\.projectID)
        let granted = try await ProjectGrant.query(on: db).filter(\.$principalType == "team").filter(\.$principalID == teamID).all().map(\.projectID)
        var reached = Set(granted)
        var frontier = Array(reached)
        while !frontier.isEmpty {
            let children = try await Project.query(on: db).filter(\.$parentID ~~ frontier).all().compactMap(\.id)
            guard !children.isEmpty else { break }
            let closed = Set(try await ProjectSharing.query(on: db).filter(\.$projectID ~~ children).filter(\.$inherits == false).all().map(\.projectID))
            frontier = children.filter { !closed.contains($0) && reached.insert($0).inserted }
        }
        // Team ownership itself is not inherited.
        reached.formUnion(owned)
        return try await Project.query(on: db).filter(\.$id ~~ Array(reached)).all().map(\.name).sorted()
    }

    static let sharingActions: [ConfirmableAction] = [setProjectGrant, revokeProjectGrant, inviteTeamAdmin, setAgentStartRight]
}

extension MCPController {
    static let sharingTools: [Tool] = [
        Tool(name: "list_project_grants", scope: "sharing:read",
             description: "List who a project is shared with (person or team, role read|comment|edit|manage), visible from the read role on; the project must be in this connection's grant. The owner is not in the list (get_project_structure). With includeInherited also the shares parent projects pass down (inherited: true, inheritedFromID/inheritedFromName only if you can reach that parent).",
             properties: ["projectID": Schema.uuid("Project id."), "includeInherited": Schema.boolean("Also list shares passed down by parent projects (default false).")], required: ["projectID"]),
        Tool(name: "list_project_connections", scope: "sharing:read",
             description: "List the MCP connections that reach a project: grantID, name, ownerID, ownerName, isOwn, role (the role of its person; a connection never has more). Visible from the read role on. scopes, clientName and lastUsedAt only for your own connections and for people who manage the project. Read only; people remove connections in the app.",
             properties: ["projectID": Schema.uuid("Project id.")], required: ["projectID"]),
        Tool(name: "get_project_visibility", scope: "sharing:read",
             description: "Effective rights on a project: your role (read|comment|edit|manage), whether you own it, can delete it, whether it inherits grants from its parent, who may start agents (agentStart owner|manage|edit) and whether you may (canStartAgent). With userID (manage rights needed) the same for another person.",
             properties: ["projectID": Schema.uuid("Project id."), "userID": Schema.uuid("Optional other person; needs manage rights.")], required: ["projectID"]),
        Tool(name: "set_project_grant", scope: "sharing:write",
             description: "Share a project with a person or team or change their role (needs manage rights; the project must be in this connection's grant). This never widens the connection itself. Runs directly for your own teams and for people you already work with on the project (owner, grantees, members of your teams) with roles read|comment|edit. Role manage, strangers, and projects with sub-projects outside this connection's grant are turned into a confirmation request instead." + confirmationNote,
             properties: ["projectID": Schema.uuid("Project id."), "principalType": Schema.string("person or team.", values: ["person", "team"]),
                          "principalID": Schema.uuid("Id of the person or team (team: you must be an accepted member)."),
                          "role": Schema.string("Role to give.", values: ProjectRole.allCases.map(\.rawValue))],
             required: ["projectID", "principalType", "principalID", "role"]),
        Tool(name: "revoke_project_grant", scope: "sharing:write",
             description: "Withdraw a project share (needs manage rights)." + confirmationNote,
             properties: ["projectID": Schema.uuid("Project id."), "grantID": Schema.uuid("Grant id from list_project_grants."),
                          "version": Schema.integer("Optional current project version; a stale version fails with version_conflict when the user confirms.", min: 1)],
             required: ["projectID", "grantID"]),
        Tool(name: "set_agent_start_right", scope: "sharing:write",
             description: "Set who may start agents in a project: owner (only the owner), manage (everyone with role manage) or edit (role edit and above). Only the project owner can (agent_start_owner_required names them); it counts for this project, not for its sub-projects. Tightening runs directly and ends open runs of people who lose the right; letting more people start agents is turned into a confirmation request instead. The current value is in get_project_visibility." + confirmationNote,
             properties: ["projectID": Schema.uuid("Project id."),
                          "agentStart": Schema.string("Who may start agents.", values: AgentStartRule.allCases.map(\.rawValue)),
                          "version": Schema.integer("Optional current project version; a stale version fails with version_conflict.", min: 1)],
             required: ["projectID", "agentStart"]),
        Tool(name: "list_teams", scope: "teams:read",
             description: "List the teams you are an accepted member of, with your admin flag and the founder."),
        Tool(name: "list_team_members", scope: "teams:read",
             description: "List the members of one of your teams with display name, admin flag and whether the invitation was accepted.",
             properties: ["teamID": Schema.uuid("Team id (you must be an accepted member).")], required: ["teamID"]),
        Tool(name: "create_team", scope: "teams:write",
             description: "Create a team; you become its founder and admin. A team grants no access to anything by itself.",
             properties: ["name": Schema.string("Team name, 1 to 200 characters.", maxLength: 200)], required: ["name"]),
        Tool(name: "invite_team_member", scope: "teams:write",
             description: "Invite a person to a team you administer. The person has to accept in Todolino; until then they have no access. Inviting as admin, or inviting someone the person does not already work with (not in one of their teams, no share on their projects), is turned into a confirmation request instead. A plain invitation never removes admin rights." + confirmationNote,
             properties: ["teamID": Schema.uuid("Team id."), "userID": Schema.uuid("Account id of the person."),
                          "isAdmin": Schema.boolean("Invite as team admin (default false; true needs confirmation).")],
             required: ["teamID", "userID"]),
    ]

    private struct TeamSummary: Encodable { let id: UUID; let name: String; let founderID: UUID; let isAdmin: Bool }

    func callSharing(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        guard let tool = Self.sharingTools.first(where: { $0.name == name }), grant.scopes.contains(tool.scope) else { throw Abort(.forbidden, reason: "insufficient_scope") }
        func role() throws -> ProjectRole {
            guard let raw = a["role"].string, let r = ProjectRole(rawValue: raw) else { throw Abort(.badRequest, reason: "invalid_role") }
            return r
        }
        func principalType() throws -> String {
            guard let t = a["principalType"].string, ["person", "team"].contains(t) else { throw Abort(.badRequest, reason: "invalid_principal") }
            return t
        }
        func confirm(_ tool: String, _ args: [String: String]) async throws -> JSONValue {
            let label = try await OAuthClient.find(grant.clientID, on: db)?.name
            let request = try await ActionRequestService.create(tool: tool, args: args, user: user, grant: grant, label: label, on: db)
            throw ConfirmationRequired(requestID: try request.requireID())
        }
        switch name {
        case "list_project_grants":
            let pid = try uuid(a["projectID"])
            let p = try await project(pid, user: user, grant: grant, db: db)
            return try .encoded(try await SharingOperations.grants(of: p, viewer: user, inherited: optionalBool(a, "includeInherited") ?? false,
                                                                   allowed: Set(grant.effectiveProjects), on: db))
        case "list_project_connections":
            let p = try await project(uuid(a["projectID"]), user: user, grant: grant, db: db)
            return try .encoded(try await ConnectionService.visibleList(project: p, viewer: user, db: db))
        case "get_project_visibility":
            let pid = try uuid(a["projectID"])
            let p = try await project(pid, user: user, grant: grant, db: db)
            if let target = try optionalUUID(a, "userID"), target != user.id {
                _ = try await SharingAccess(user: user, db: db).require(p, role: .manage)
                guard let other = try await User.find(target, on: db) else { throw Abort(.notFound) }
                return try .encoded(try await SharingAccess(user: other, db: db).visibility(p))
            }
            return try .encoded(try await SharingAccess(user: user, db: db).visibility(p))
        case "set_project_grant":
            let pid = try uuid(a["projectID"]), principalID = try uuid(a["principalID"])
            let type = try principalType(), r = try role()
            let p = try await project(pid, user: user, grant: grant, db: db, role: .manage)
            let args = ["projectID": pid.uuidString, "principalType": type, "principalID": principalID.uuidString, "role": r.rawValue]
            let access = SharingAccess(user: user, db: db)
            try await access.validatePrincipal(type: type, id: principalID)
            let needsConfirmation = try await SharingOperations.grantNeedsConfirmation(access, project: p, principalType: type,
                principalID: principalID, role: r, grantedProjects: Set(grant.effectiveProjects))
            if needsConfirmation { return try await confirm(name, args) }
            let granted = Set(grant.effectiveProjects)
            let dto = try await SharingOperations.write(user: user, db: db) { access in
                guard granted.contains(pid) else { throw Abort(.notFound) }
                return try await SharingOperations.putGrant(access, projectID: pid, principalType: type, principalID: principalID, role: r)
            }
            return try .encoded(dto)
        case "revoke_project_grant":
            let pid = try uuid(a["projectID"]), gid = try uuid(a["grantID"])
            _ = try await project(pid, user: user, grant: grant, db: db, role: .manage)
            var args = ["projectID": pid.uuidString, "grantID": gid.uuidString]
            if let v = try intArgument(a["version"], reason: "invalid_version") {
                guard v > 0 else { throw Abort(.badRequest, reason: "invalid_version") }
                args["version"] = String(v)
            }
            return try await confirm(name, args)
        case "set_agent_start_right":
            let pid = try uuid(a["projectID"])
            guard let raw = a["agentStart"].string, let rule = AgentStartRule(rawValue: raw) else { throw Abort(.badRequest, reason: "invalid_agent_start") }
            let version = try intArgument(a["version"], reason: "invalid_version")
            _ = try await project(pid, user: user, grant: grant, db: db)
            let access = SharingAccess(user: user, db: db)
            let current = try await access.visibility(SharingOperations.agentStartProject(access, projectID: pid, version: version)).agentStart
            if rule.rank > current.rank {
                var args = ["projectID": pid.uuidString, "agentStart": rule.rawValue]
                if let version { args["version"] = String(version) }
                return try await confirm(name, args)
            }
            return try .encoded(try await SharingOperations.write(user: user, db: db) { access in
                // Read again under the lock: somebody may have tightened it further in the meantime.
                let now = try await access.visibility(SharingOperations.agentStartProject(access, projectID: pid, version: version)).agentStart
                guard rule.rank <= now.rank else { throw Abort(.conflict, reason: "version_conflict") }
                return try await SharingOperations.setAgentStart(access, projectID: pid, rule: rule, version: version)
            })
        case "list_teams":
            let access = SharingAccess(user: user, db: db)
            let memberships = try await access.memberships()
            guard !memberships.isEmpty else { return .array([]) }
            let admin = Dictionary(uniqueKeysWithValues: memberships.map { ($0.teamID, $0.isAdmin) })
            let teams = try await Team.query(on: db).filter(\.$id ~~ memberships.map(\.teamID)).sort(\.$name).limit(200).all()
            return try .encoded(teams.map { TeamSummary(id: $0.id!, name: $0.name, founderID: $0.founderID, isAdmin: admin[$0.id!] ?? false) })
        case "list_team_members":
            let tid = try uuid(a["teamID"])
            _ = try await SharingAccess(user: user, db: db).requireTeam(tid)
            let members = try await TeamMembership.query(on: db).filter(\.$teamID == tid).sort(\.$id).limit(500).all()
            let names = try await displayNames(members.map(\.userID), on: db)
            return try .encoded(members.map { try TeamMembershipDTO($0, teamName: nil, displayName: names[$0.userID]) })
        case "create_team":
            guard let raw = a["name"].string else { throw Abort(.badRequest, reason: "invalid_name") }
            let team = try await SharingOperations.write(user: user, db: db) { try await SharingOperations.createTeam($0, name: raw) }
            return try .encoded(TeamSummary(id: try team.requireID(), name: team.name, founderID: team.founderID, isAdmin: true))
        case "invite_team_member":
            let tid = try uuid(a["teamID"]), uid = try uuid(a["userID"])
            let isAdmin = try optionalBool(a, "isAdmin") ?? false
            if isAdmin { return try await confirm(name, ["teamID": tid.uuidString, "userID": uid.uuidString, "isAdmin": "true"]) }
            let access = SharingAccess(user: user, db: db)
            _ = try await access.requireTeam(tid, admin: true)
            guard try await User.find(uid, on: db) != nil else { throw Abort(.notFound) }
            guard try await SharingOperations.isKnownInvitee(uid, teamID: tid, access: access) else {
                return try await confirm(name, ["teamID": tid.uuidString, "userID": uid.uuidString, "isAdmin": "false"])
            }
            let member = try await SharingOperations.write(user: user, db: db) {
                try await SharingOperations.inviteMember($0, teamID: tid, userID: uid, isAdmin: false, keepAdmin: true)
            }
            let names = try await displayNames([uid], on: db)
            return try .encoded(try TeamMembershipDTO(member, teamName: nil, displayName: names[uid]))
        default: throw Abort(.badRequest, reason: "invalid_arguments")
        }
    }
}
