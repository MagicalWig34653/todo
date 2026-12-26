import Fluent
import Vapor

/// A refusal that also says in plain words what is missing and who can change it. `reason` stays the stable code;
/// REST adds `sentence` (`ExplainedRefusalMiddleware`), MCP answers `reason: sentence`.
struct ExplainedRefusal: AbortError {
    var status: HTTPResponseStatus = .forbidden
    let reason: String
    /// German, shown to the person as it is.
    let sentence: String
}

struct ExplainedRefusalMiddleware: AsyncMiddleware {
    private struct Body: Content { var error = true; let reason: String; let sentence: String }

    func respond(to request: Request, chainingTo next: any AsyncResponder) async throws -> Response {
        do { return try await next.respond(to: request) }
        catch let refusal as ExplainedRefusal {
            return try await Body(reason: refusal.reason, sentence: refusal.sentence).encodeResponse(status: refusal.status, for: request)
        }
    }
}

/// Starting agents is its own right of a project (card 4F2C1AE5, `AgentStartRule`); edit access alone never implies it.
/// It covers the person's own runs. Stopping a run stays with whoever started it and the project owner.
extension ProjectAccess {
    @discardableResult
    func startAgent(in projectID: UUID) async throws -> Project {
        let project = try await project(projectID)
        guard try await SharingAccess(user: user, db: db).visibility(project).canStartAgent else {
            throw try await AgentStartRefusal.notAllowed(project, on: db)
        }
        return project
    }

    /// Stop a run that `requester` started. Seeing, answering and reviewing it follow the project role (ADR 0055).
    func controlAgentRun(in projectID: UUID, requestedBy requester: UUID) async throws {
        let project = try await startAgent(in: projectID)
        if requester == user.id { return }
        guard try await ownsProject(project) else { throw try await AgentStartRefusal.notYours(project, on: db) }
    }

    /// Continuing queues new work on the Mac of whoever started the run, with the card as it is now. Only they accept that.
    func continueAgentRun(in projectID: UUID, requestedBy requester: UUID) async throws {
        try await startAgent(in: projectID)
        guard requester == user.id else {
            throw ExplainedRefusal(reason: "agent_run_not_yours",
                sentence: "Diesen Lauf hat jemand anderes gestartet. Fortsetzen kann ihn nur diese Person, denn er läuft auf ihrem Mac.")
        }
    }

    func ownsProject(_ project: Project) async throws -> Bool {
        try await SharingAccess(user: user, db: db).visibility(project).canTransferOwnership
    }

    /// Automatic starts are taken by the guard of whoever runs one, so only the owner allows and triggers them.
    func requireAutoStartOwner(in projectID: UUID) async throws {
        let project = try await startAgent(in: projectID)
        guard try await ownsProject(project) else { throw try await AgentStartRefusal.autoStart(project, on: db) }
    }
}

enum AgentStartRefusal {
    static func notAllowed(_ project: Project, on db: any Database) async throws -> ExplainedRefusal {
        let owner = try await Owner(project, on: db)
        let who = switch owner.rule {
        case .owner: owner.isTeam ? "Agenten starten dürfen hier nur \(owner.name)." : "Agenten starten darf hier nur \(owner.name)."
        case .manage: "Agenten starten darf man hier ab der Rolle „Verwalten“."
        case .edit: "Agenten starten darf man hier ab der Rolle „Bearbeiten“."
        }
        return ExplainedRefusal(reason: "agent_start_not_allowed", sentence: "\(who) \(owner.changes) im Projekt unter „Teilen“.")
    }

    static func notYours(_ project: Project, on db: any Database) async throws -> ExplainedRefusal {
        let owner = try await Owner(project, on: db)
        return ExplainedRefusal(reason: "agent_run_not_yours",
            sentence: "Diesen Lauf hat jemand anderes gestartet. Steuern \(owner.isTeam ? "können" : "kann") ihn nur diese Person und \(owner.name).")
    }

    static func ownerRequired(_ project: Project, on db: any Database) async throws -> ExplainedRefusal {
        let owner = try await Owner(project, on: db)
        return ExplainedRefusal(reason: "agent_start_owner_required",
            sentence: "Wer hier Agenten starten darf, \(owner.isTeam ? "legen" : "legt") nur \(owner.name) fest.")
    }

    static func autoStart(_ project: Project, on db: any Database) async throws -> ExplainedRefusal {
        let owner = try await Owner(project, on: db)
        return ExplainedRefusal(reason: "auto_start_owner_only",
            sentence: "Automatische Starts \(owner.isTeam ? "erlauben" : "erlaubt") hier nur \(owner.name).")
    }

    /// How the owner is named inside a sentence: a person by name, a team through its admins (they own the project).
    private struct Owner {
        let name: String
        let isTeam: Bool
        let rule: AgentStartRule
        var changes: String { isTeam ? "Ändern können das \(name)" : "Ändern kann das \(name)" }

        init(_ project: Project, on db: any Database) async throws {
            let row = try await ProjectSharing.query(on: db).filter(\.$projectID == project.requireID()).first()
            let id = row?.ownerID ?? project.ownerID
            isTeam = row?.ownerType == "team"
            rule = row?.agentStart ?? .owner
            if isTeam {
                name = try await Team.find(id, on: db).map { "die Admins des Teams „\($0.name)“" } ?? "die Admins des Teams"
            } else {
                name = try await User.find(id, on: db)?.displayName ?? "die Person, der das Projekt gehört"
            }
        }
    }
}
