import Fluent
import Vapor

/// A confirmable action: what it would do (`describe`, which also checks the user's current rights) and how it runs
/// (`execute`, the same domain code as REST). Class C actions of MCP tools are registered here.
struct ConfirmableAction: Sendable {
    struct Description: Sendable {
        let summary: String
        let impact: ActionImpact
        /// Every project the action touches; all of them must be in the connection's grant.
        let projectIDs: Set<UUID>
    }
    let tool: String
    let describe: @Sendable (_ args: [String: String], _ user: User, _ db: any Database) async throws -> Description
    /// Runs the action inside the caller's transaction (sharing graph locked); returns the result code.
    let execute: @Sendable (_ args: [String: String], _ user: User, _ db: any Database) async throws -> String
    var requiredScope: String? = nil
}

/// MCP error: the call was turned into a request, nothing happened yet.
struct ConfirmationRequired: Error {
    let requestID: UUID
    /// `delete_attachments`: one request per item.
    var allIDs: [UUID]? = nil
}

enum ConfirmableActions {
    static let all: [String: ConfirmableAction] = Dictionary(uniqueKeysWithValues: ([deleteProject, deleteTask, transferOwner, deleteColumn, deleteCriterion, deleteMilestone] + discoveryActions + sharingActions + activityActions + [ConnectionRequestService.action]).map { ($0.tool, $0) })

    private static func id(_ args: [String: String], _ key: String) throws -> UUID {
        guard let raw = args[key], let id = UUID(uuidString: raw) else { throw Abort(.badRequest, reason: "invalid_\(key)") }
        return id
    }
    private static func plural(_ n: Int, _ one: String, _ many: String) -> String { "\(n) \(n == 1 ? one : many)" }

    /// Project plus all descendants.
    private static func subtree(of root: UUID, on db: any Database) async throws -> Set<UUID> {
        var children: [UUID: [UUID]] = [:]
        for p in try await Project.query(on: db).all() {
            if let parent = p.parentID, let pid = p.id { children[parent, default: []].append(pid) }
        }
        var result: Set<UUID> = [root]
        var queue = [root]
        while let next = queue.popLast() {
            for child in children[next] ?? [] where result.insert(child).inserted { queue.append(child) }
        }
        return result
    }

    static let deleteProject = ConfirmableAction(
        tool: "delete_project",
        describe: { args, user, db in
            let projectID = try id(args, "projectID")
            let access = ProjectAccess(user: user, db: db)
            let project = try await access.project(projectID)
            try await access.requireDeletion(project)
            if let raw = args["version"], let v = Int(raw), v != project.version { throw Abort(.conflict, reason: "version_conflict") }
            let ids = try await subtree(of: projectID, on: db)
            let tasks = try await TodoTask.query(on: db).filter(\.$projectID ~~ Array(ids)).count()
            let subs = ids.count - 1
            var text = "Projekt „\(project.name)“ mit \(plural(tasks, "Aufgabe", "Aufgaben"))"
            if subs > 0 { text += " und \(plural(subs, "Unterprojekt", "Unterprojekten"))" }
            text += " unwiderruflich löschen"
            return .init(summary: text, impact: ActionImpact(targetType: "project", targetID: projectID, targetName: project.name,
                subprojects: subs, tasks: tasks, destructive: true), projectIDs: ids)
        },
        execute: { args, user, db in
            let version = args["version"].flatMap(Int.init)
            try await PlanningOperations.deleteProject(user: user, db: db, id: try id(args, "projectID"), expectedVersion: version)
            return "deleted"
        })

    static let deleteTask = ConfirmableAction(
        tool: "delete_task",
        describe: { args, user, db in
            let taskID = try id(args, "taskID")
            let access = ProjectAccess(user: user, db: db)
            let task = try await access.task(taskID, role: .edit)
            let project = try await access.project(task.projectID)
            guard try await SharingAccess(user: user, db: db).visibility(project).canDelete else { throw Abort(.forbidden) }
            if let raw = args["version"], let v = Int(raw), v != task.version { throw Abort(.conflict, reason: "version_conflict") }
            let subtasks = try await TaskWorkflow.query(on: db).filter(\.$parentTaskID == taskID).count()
            var text = "Aufgabe „\(task.title)“ im Projekt „\(project.name)“"
            if subtasks > 0 { text += " mit \(plural(subtasks, "Teilaufgabe", "Teilaufgaben"))" }
            text += " unwiderruflich löschen"
            return .init(summary: text, impact: ActionImpact(targetType: "task", targetID: taskID, targetName: task.title,
                tasks: 1 + subtasks, destructive: true), projectIDs: [task.projectID])
        },
        execute: { args, user, db in
            try await PlanningOperations.deleteTask(user: user, db: db, id: try id(args, "taskID"), expectedVersion: args["version"].flatMap(Int.init))
            return "deleted"
        })

    static let transferOwner = ConfirmableAction(
        tool: "transfer_project_owner",
        describe: { args, user, db in
            let projectID = try id(args, "projectID")
            let ownerID = try id(args, "ownerID")
            guard let ownerType = args["ownerType"], ["person", "team"].contains(ownerType) else { throw Abort(.badRequest, reason: "invalid_principal") }
            let access = SharingAccess(user: user, db: db)
            let project = try await ProjectAccess(user: user, db: db).project(projectID)
            guard try await access.visibility(project).canTransferOwnership else { throw Abort(.forbidden) }
            if let raw = args["version"], let v = Int(raw), v != project.version { throw Abort(.conflict, reason: "version_conflict") }
            try await access.validatePrincipal(type: ownerType, id: ownerID)
            if ownerType == "team" { _ = try await access.requireTeam(ownerID, admin: true) }
            let name = ownerType == "team" ? try await Team.find(ownerID, on: db)?.name : try await User.find(ownerID, on: db)?.displayName
            return .init(summary: "Eigentum am Projekt „\(project.name)“ an \(ownerType == "team" ? "das Team" : "") „\(name ?? "?")“ übertragen",
                impact: ActionImpact(targetType: "project", targetID: projectID, targetName: project.name, newOwnerName: name, destructive: true),
                projectIDs: [projectID])
        },
        execute: { args, user, db in
            // Same steps as PUT /v1/projects/{id}/owner.
            let projectID = try id(args, "projectID"), ownerID = try id(args, "ownerID")
            let ownerType = args["ownerType"] ?? ""
            let access = SharingAccess(user: user, db: db)
            let before = try await SyncRecorder.visibility(on: db)
            let project = try await ProjectAccess(user: user, db: db).project(projectID)
            guard try await access.visibility(project).canTransferOwnership else { throw Abort(.forbidden) }
            if let raw = args["version"], let v = Int(raw), v != project.version { throw Abort(.conflict, reason: "version_conflict") }
            try await access.validatePrincipal(type: ownerType, id: ownerID)
            if ownerType == "team" { _ = try await access.requireTeam(ownerID, admin: true) }
            let policy = try await ProjectSharing.query(on: db).filter(\.$projectID == projectID).first() ?? ProjectSharing(project: project)
            policy.ownerType = ownerType; policy.ownerID = ownerID
            try await policy.save(on: db)
            try await AgentService.revokeRunnerAccess(projectID: projectID, on: db)
            project.version += 1
            try await project.save(on: db)
            try await SyncRecorder.recordVisibilityChanges(from: before, on: db)
            return "owner_changed"
        })
}

struct DecisionResult: Content {
    let id: UUID
    /// State after the call; nil when the request could not be decided at all (`code` says why).
    let state: String?
    let code: String
}

/// A decision by a connection instead of the person: checks under the decision's transaction and returns what to record
/// once the decision stands (nothing is recorded when the action fails, because nothing happened).
typealias AgentCheck = @Sendable (ActionRequest, any Database) async throws -> (@Sendable (any Database) async throws -> Void)

struct ActionRequestService: Sendable {
    let user: User
    let db: any Database

    /// The agent's `reason` is only shown to the person; the same deletion asked with another reason is the same request.
    static func fingerprint(grantID: UUID?, tool: String, args: [String: String]) -> String {
        let canonical = args.keys.filter { $0 != "reason" }.sorted().map { "\($0)=\(args[$0] ?? "")" }.joined(separator: "&")
        return AuthSupport.hash("\(grantID?.uuidString ?? "-")|\(tool)|\(canonical)")
    }

    /// MCP path: validates, then stores (or returns the already open) request. Nothing is executed.
    static func create(tool: String, args: [String: String], user: User, grant: OAuthGrant, label: String?, on db: any Database) async throws -> ActionRequest {
        guard let action = ConfirmableActions.all[tool] else { throw Abort(.badRequest, reason: "unknown_action") }
        if let scope = action.requiredScope, !grant.scopes.contains(scope) { throw Abort(.forbidden, reason: "insufficient_scope") }
        let grantID = try grant.requireID(), userID = try user.requireID()
        return try await db.transaction { tx in
            // Serialises concurrent identical calls of one connection (same pattern as create_project).
            try await lockRow(table: OAuthGrant.schema, id: grantID, on: tx)
            let description = try await action.describe(args, user, tx)
            guard description.projectIDs.isSubset(of: Set(grant.effectiveProjects)) else { throw Abort(.notFound) }
            let print = fingerprint(grantID: grantID, tool: tool, args: args)
            let now = Date()
            if let open = try await ActionRequest.query(on: tx).filter(\.$fingerprint == print).filter(\.$state == "pending")
                .filter(\.$expiresAt > now).first() { return open }
            let r = ActionRequest()
            r.userID = userID; r.grantID = grantID; r.agentLabel = label; r.tool = tool; r.args = args; r.fingerprint = print
            r.summary = description.summary; r.impact = description.impact; r.state = "pending"
            r.expiresAt = now.addingTimeInterval(ActionRequest.lifetime)
            try await r.save(on: tx)
            return r
        }
    }

    private func owned(_ id: UUID) async throws -> ActionRequest {
        guard let r = try await ActionRequest.find(id, on: db), r.userID == (try user.requireID()) else { throw Abort(.notFound) }
        return r
    }

    func list(state: String?) async throws -> [ActionRequest] {
        let uid = try user.requireID()
        var q = ActionRequest.query(on: db).filter(\.$userID == uid)
        let now = Date()
        switch state {
        case nil, "all": break
        case "pending": q = q.filter(\.$state == "pending").filter(\.$expiresAt > now)
        case let s?:
            guard ["confirmed", "rejected", "expired", "executed", "failed", "withdrawn"].contains(s) else { throw Abort(.badRequest, reason: "invalid_state") }
            q = q.filter(\.$state == s)
        }
        return try await q.sort(\.$createdAt, .descending).sort(\.$id).limit(100).all()
    }

    func get(_ id: UUID) async throws -> ActionRequest { try await owned(id) }

    /// MariaDB (snapshot isolation) gives up a whole transaction when another one wrote in between and asks for it again
    /// (error 1020 "Record has changed since last read", 1213 "Deadlock found"). Card DCF70AB8.
    private static func isConflict(_ error: any Error) -> Bool {
        let text = String(reflecting: error)
        return text.contains("Record has changed since last read") || text.contains("Deadlock found")
    }

    /// Runs `work` (one whole transaction) again after such a conflict; nothing of the failed attempt is committed.
    private static func restarting<T>(_ work: () async throws -> T) async throws -> T {
        for attempt in 1...4 {
            do { return try await work() }
            catch where isConflict(error) { try await Task.sleep(for: .milliseconds(50 * attempt)) }
        }
        return try await work()
    }

    func reject(_ id: UUID, agent: AgentCheck? = nil) async throws -> ActionRequest {
        try await Self.restarting { try await rejectOnce(id, agent: agent) }
    }

    private func rejectOnce(_ id: UUID, agent: AgentCheck?) async throws -> ActionRequest {
        try await db.transaction { tx in
            try await lockRow(table: ActionRequest.schema, id: id, on: tx)
            let r = try await ActionRequestService(user: user, db: tx).owned(id)
            switch r.state {
            case "rejected": return r
            case "pending":
                let record = try await agent?(r, tx)
                guard r.expiresAt > Date() else { r.state = "expired"; try await r.save(on: tx); throw Abort(.gone, reason: "request_expired") }
                r.state = "rejected"; r.decidedAt = Date(); try await r.save(on: tx)
                try await ConnectionRequestService.recordRejection(r, on: tx)
                try await record?(tx)
                return r
            case "expired": throw Abort(.gone, reason: "request_expired")
            default: throw Abort(.conflict, reason: "already_decided")
            }
        }
    }

    /// Card 5E80AD8D: the asking connection takes back its own open request (MCP `withdraw_action_request`). Only `pending`
    /// ones of this grant; asking again is harmless; every decided state stays as it is. Nothing ran, so nothing to undo.
    static func withdraw(_ id: UUID, grantID: UUID, user: User, on db: any Database) async throws -> ActionRequest {
        try await db.transaction { tx in
            try await lockRow(table: ActionRequest.schema, id: id, on: tx)
            let r = try await ActionRequestService(user: user, db: tx).owned(id)
            guard r.grantID == grantID else { throw Abort(.notFound) }
            switch r.state {
            case "withdrawn": return r
            case "pending" where r.expiresAt > Date():
                r.state = "withdrawn"; r.decidedAt = Date(); try await r.save(on: tx)
                return r
            default: throw Abort(.conflict, reason: "not_pending")
            }
        }
    }

    /// Confirm and run. A second confirmation returns the stored outcome without running anything again.
    func confirm(_ id: UUID, drop: [UUID] = [], agent: AgentCheck? = nil) async throws -> ActionRequest {
        try await Self.restarting { try await confirmOnce(id, drop: drop, agent: agent) }
    }

    private func confirmOnce(_ id: UUID, drop: [UUID], agent: AgentCheck?) async throws -> ActionRequest {
        struct Failed: Error { let code: String }
        do {
            return try await db.transaction { tx in
                try await lockSharingGraph(on: tx)
                try await lockRow(table: ActionRequest.schema, id: id, on: tx)
                let r = try await ActionRequestService(user: user, db: tx).owned(id)
                switch r.state {
                case "executed", "failed": return r
                case "rejected", "withdrawn": throw Abort(.conflict, reason: "already_decided")
                case "expired": throw Abort(.gone, reason: "request_expired")
                default: break
                }
                guard r.expiresAt > Date() else { r.state = "expired"; try await r.save(on: tx); throw Abort(.gone, reason: "request_expired") }
                if !drop.isEmpty {
                    // Card 5DE65616 V2: only a connection request has projects to strike; a refused strike leaves it open.
                    guard r.tool == ConnectionRequestService.tool else { throw Abort(.badRequest, reason: "cannot_drop_projects") }
                    try ConnectionRequestService.strike(drop, from: &r.args)
                }
                // Lock order of ADR 0032: mandate and grants before anything the action touches.
                let record = try await agent?(r, tx)
                guard let action = ConfirmableActions.all[r.tool] else { throw Failed(code: "unknown_action") }
                // The connection's limits apply at execution time too.
                guard let grantID = r.grantID, let grant = try await OAuthGrant.find(grantID, on: tx), !grant.revoked else { throw Failed(code: "connection_revoked") }
                // ADR 0037: what the connection reaches now (rule and groups included), resolved under the sharing lock.
                try await grant.resolveProjects(on: tx, locking: true)
                if let scope = action.requiredScope, !grant.scopes.contains(scope) { throw Failed(code: "insufficient_scope") }
                do {
                    // describe re-checks the account's current rights; execute is the REST code path.
                    let description = try await action.describe(r.args, user, tx)
                    guard description.projectIDs.isSubset(of: Set(grant.effectiveProjects)) else { throw Failed(code: "not_found") }
                    let code = try await action.execute(r.args, user, tx)
                    // What was granted, not what was asked: after a strike the record names only the remaining projects.
                    if !drop.isEmpty { r.summary = description.summary; r.impact = description.impact }
                    r.state = "executed"; r.result = ActionResult(ok: true, code: code)
                } catch let e as Failed { throw e }
                // A conflict is no outcome of the action: roll back and run again instead of recording "failed" for good.
                catch where !Self.isConflict(error) { throw Failed(code: Self.code(error)) }
                r.decidedAt = Date(); r.executedAt = Date()
                try await r.save(on: tx)
                try await record?(tx)
                return r
            }
        } catch let failure as Failed {
            // The action's own writes rolled back; record the failure in a fresh transaction.
            return try await db.transaction { tx in
                try await lockRow(table: ActionRequest.schema, id: id, on: tx)
                let r = try await ActionRequestService(user: user, db: tx).owned(id)
                guard r.state == "pending" || r.state == "confirmed" else { return r }
                r.state = "failed"
                let names = failure.code == "outside_brain_mandate" ? try await ConnectionRequestService.uncoveredProjectNames(r, user: user, on: tx) : nil
                r.result = ActionResult(ok: false, code: failure.code, projectNames: names)
                r.decidedAt = r.decidedAt ?? Date(); r.executedAt = Date()
                try await r.save(on: tx)
                return r
            }
        }
    }

    /// Card E0BAE513: one tap decides a bundle. Every request runs on its own (same rights checks as the single route),
    /// so one that cannot run does not stop the others.
    func decide(_ decision: String, ids: [UUID], agent: AgentCheck? = nil) async throws -> [DecisionResult] {
        guard ["confirm", "reject"].contains(decision) else { throw Abort(.badRequest, reason: "invalid_decision") }
        guard (1...500).contains(ids.count) else { throw Abort(.badRequest, reason: "invalid_ids") }
        var results: [DecisionResult] = []
        for id in ids {
            do {
                let r = decision == "confirm" ? try await confirm(id, agent: agent) : try await reject(id, agent: agent)
                results.append(DecisionResult(id: id, state: r.state, code: r.result?.code ?? r.state))
            } catch let error as any AbortError {
                results.append(DecisionResult(id: id, state: nil, code: Self.code(error)))
            } catch {
                // Card DCF70AB8: a database error on one entry must not answer 500 for the whole batch (what ran before
                // would stay unreported). Its transaction rolled back, so it is still open.
                // Fixed words, so a recurrence is found in the server log (docs/STATUS.md, card DCF70AB8).
                db.logger.error("action_requests.decide_item_failed decision=\(decision) id=\(id): \(String(reflecting: error))")
                results.append(DecisionResult(id: id, state: nil, code: "server_error"))
            }
        }
        return results
    }

    static func code(_ error: any Error) -> String {
        guard let abort = error as? any AbortError else { return "failed" }
        return abort.status == .notFound ? "not_found" : abort.reason
    }

    /// Pending requests of the account, newest first (the feed's confirmation cards).
    static func pending(of userID: UUID, limit: Int = 20, on db: any Database) async throws -> (items: [ActionRequest], total: Int) {
        let now = Date()
        func base() -> QueryBuilder<ActionRequest> {
            ActionRequest.query(on: db).filter(\.$userID == userID).filter(\.$state == "pending").filter(\.$expiresAt > now)
        }
        let total = try await base().count()
        return (try await base().sort(\.$createdAt, .descending).sort(\.$id).limit(limit).all(), total)
    }
}

struct ActionRequestController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let g = routes.grouped("v1", "action-requests")
        g.get(use: list)
        g.post("decide", use: decide)
        g.get(":id", use: get)
        g.post(":id", "confirm", use: confirm)
        g.post(":id", "reject", use: reject)
    }

    private func id(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        return id
    }
    private func service(_ req: Request) async throws -> ActionRequestService { ActionRequestService(user: try await req.requireUser(), db: req.db) }

    @Sendable func list(_ req: Request) async throws -> [ActionRequestDTO] {
        try await service(req).list(state: req.query[String.self, at: "state"]).map { try ActionRequestDTO($0) }
    }
    @Sendable func get(_ req: Request) async throws -> ActionRequestDTO { try ActionRequestDTO(try await service(req).get(id(req))) }
    /// Optional body `{"dropProjectIDs": [...]}` (card 5DE65616 V2): projects of a connection request the person strikes.
    struct ConfirmBody: Content { var dropProjectIDs: [UUID]? }
    @Sendable func confirm(_ req: Request) async throws -> ActionRequestDTO {
        let drop = req.body.data == nil ? [] : (try req.content.decode(ConfirmBody.self).dropProjectIDs ?? [])
        return try ActionRequestDTO(try await service(req).confirm(id(req), drop: drop))
    }
    struct DecideBody: Content { var decision: String; var ids: [UUID] }
    struct DecideResponse: Content { var results: [DecisionResult] }
    @Sendable func decide(_ req: Request) async throws -> DecideResponse {
        let body = try req.content.decode(DecideBody.self)
        do {
            return DecideResponse(results: try await service(req).decide(body.decision, ids: body.ids))
        } catch let error where !(error is any AbortError) {
            // What still answers 500 here (e.g. the session cannot be read) is marked too.
            req.logger.error("action_requests.decide_failed ids=\(body.ids.count): \(String(reflecting: error))")
            throw error
        }
    }
    @Sendable func reject(_ req: Request) async throws -> ActionRequestDTO { try ActionRequestDTO(try await service(req).reject(id(req))) }
}
