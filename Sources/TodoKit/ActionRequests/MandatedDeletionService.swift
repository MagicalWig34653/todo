import Fluent
import Vapor

/// Card 0843D13A (ADR 0032 addendum 5.12.2026): a connection with the person's brain mandate reads and decides the deletion
/// requests of the person's OTHER connections. Same requests, same bundles (`DeletionBundles`) and the same confirm/reject
/// path as the person; on top: mandate for the project, a quote, one audit row per request and one note per card.
enum MandatedDeletionService {
    /// The person's switch "Löschanträge" of the mandate (read under lock with it): off by default, only the person sets it.
    private static func requireSwitch(_ authority: BrainAuthority) throws {
        guard authority.allowDeletionRequests else { throw Abort(.forbidden, reason: "deletion_requests_not_allowed") }
    }

    struct Listing: Content {
        let bundles: [DeletionBundleDTO]
        let singles: [ActionRequestDTO]
    }

    static func list(user: User, grant: OAuthGrant, db: any Database) async throws -> Listing {
        let uid = try user.requireID(), caller = try grant.requireID()
        let covered = try await db.transaction { tx -> Set<UUID> in
            // No project and a dummy quote: this only answers "is there a mandate, and for what".
            let authority = try await lockedBrainAuthority(userID: uid, grantID: caller, projectIDs: [], quote: "list", on: tx).authority
            try requireSwitch(authority)
            return Set(authority.mandateProjects)
        }
        let reach = covered.intersection(grant.effectiveProjects)
        let parts = try await DeletionBundles.split(user: user, on: db)
        let own = try await ActionRequest.query(on: db).filter(\.$userID == uid).filter(\.$grantID == caller).filter(\.$state == "pending").all().compactMap(\.id)
        let bundles = parts.bundles.filter { b in reach.contains(b.projectID) && !b.items.contains { own.contains($0.id) } }
        var singles: [ActionRequestDTO] = []
        for r in parts.singles where DeletionBundles.tools[r.tool] != nil && r.grantID != caller {
            guard let task = try await DeletionBundles.task(of: r, on: db), reach.contains(task.projectID) else { continue }
            singles.append(try ActionRequestDTO(r))
        }
        return Listing(bundles: bundles, singles: singles)
    }

    /// Every id is checked before the first one is decided: a refusal changes nothing.
    static func decide(_ decision: String, ids: [UUID], quote: String?, user: User, grant: OAuthGrant, db: any Database) async throws -> [DecisionResult] {
        guard ["confirm", "reject"].contains(decision) else { throw Abort(.badRequest, reason: "invalid_decision") }
        guard (1...500).contains(ids.count), Set(ids).count == ids.count else { throw Abort(.badRequest, reason: "invalid_ids") }
        let uid = try user.requireID(), caller = try grant.requireID()
        let reach = Set(grant.effectiveProjects)
        var projects = Set<UUID>()
        var tasks: [UUID: TodoTask] = [:]
        for id in ids {
            guard let r = try await ActionRequest.find(id, on: db), r.userID == uid else { throw Abort(.notFound) }
            guard DeletionBundles.tools[r.tool] != nil else { throw Abort(.forbidden, reason: "not_a_deletion") }
            if let requester = r.grantID, try await OAuthGrant.isSameRequester(requester, as: caller, on: db) {
                throw Abort(.forbidden, reason: "cannot_decide_own_request")
            }
            guard let task = try await DeletionBundles.task(of: r, on: db), reach.contains(task.projectID) else { throw Abort(.notFound) }
            projects.insert(task.projectID)
            tasks[id] = task
        }
        let all = Array(projects)
        try await db.transaction { tx in
            try requireSwitch(try await lockedBrainAuthority(userID: uid, grantID: caller, projectIDs: all, quote: quote, on: tx).authority)
        }
        let kind = decision == "confirm" ? "deletion.confirmed" : "deletion.rejected"
        let found = tasks
        let results = try await ActionRequestService(user: user, db: db).decide(decision, ids: ids) { request, tx in
            let id = try request.requireID()
            guard let task = found[id] else { throw Abort(.notFound) }
            let requester = request.grantID
            let authority = try await lockedBrainAuthority(userID: uid, grantID: caller, projectIDs: [task.projectID], quote: quote,
                                                           alsoLocking: requester.map { [$0] } ?? [], on: tx).authority
            // The person may turn the switch off between the check above and this request: the mandate row is read again here.
            try requireSwitch(authority)
            let taskID = try task.requireID(), projectID = task.projectID, summary = request.summary
            return { tx in
                let row = BrainDecisionAudit()
                row.mandateID = authority.mandateID; row.userID = uid; row.grantID = authority.grantID
                row.kind = kind; row.taskID = taskID; row.projectID = projectID; row.subjectID = id
                row.quote = authority.quote; row.note = String(summary.prefix(500)); row.createdAt = Date()
                try await row.save(on: tx)
            }
        }
        try await note(decision, results: results, tasks: found, quote: quote, user: user, grant: grant, db: db)
        return results
    }

    /// One chat note per card, not one per file.
    private static func note(_ decision: String, results: [DecisionResult], tasks: [UUID: TodoTask], quote: String?, user: User,
                             grant: OAuthGrant, db: any Database) async throws {
        let done = results.filter { $0.state == (decision == "confirm" ? "executed" : "rejected") }
        let perTask = Dictionary(grouping: done.compactMap { tasks[$0.id]?.id }, by: { $0 })
        let words = (quote ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let caller = try grant.requireID(), reach = Set(grant.effectiveProjects)
        for (taskID, hits) in perTask {
            let what = hits.count == 1 ? "1 Löschantrag" : "\(hits.count) Löschanträge"
            let verb = decision == "confirm" ? "bestätigt" : "abgelehnt"
            // The decisions stand already: a note that cannot be written must not turn their report into an error.
            do {
                _ = try await db.transaction { tx in try await CommentService.create(taskID: taskID, user: user,
                    body: "\(what) \(verb). Entscheidung von \(user.displayName) (Zitat): „\(words)“", idempotencyKey: nil,
                    actor: (.integration, caller), target: .init(), agentLabel: WorkflowService.brainLabel(user),
                    scope: { t in if !reach.contains(t.projectID) { throw Abort(.notFound) } }, allowReservedLabel: true, on: tx) }
            } catch { db.logger.report(error: error) }
        }
    }
}
