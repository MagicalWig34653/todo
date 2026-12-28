import Fluent
import SQLKit
import Vapor

/// Deletes an account without leaving other clients' caches behind (ADR 0019).
///
/// The foreign keys cascade owned projects and tasks without model events, which would drop them from other
/// accounts' views silently. So everything the account owns is deleted through the models first (tombstones with
/// the readers frozen at that moment, exactly like a normal delete), the account's own grants are removed, and the
/// visibility diff of the whole sharing graph is recorded (e.g. access that only existed through the account's
/// team memberships). All in one transaction under the sharing-graph lock.
struct AccountDeletion: Sendable {
    struct Report: Sendable, Equatable { var projects = 0, tasks = 0, grants = 0, teams = 0 }

    @discardableResult static func delete(userID: UUID, on database: any Database) async throws -> Report {
        try await database.transaction { db in
            try await lockSharingGraph(on: db)
            guard let user = try await User.find(userID, on: db) else { throw Abort(.notFound, reason: "user_not_found") }
            var report = Report()
            let before = try await SyncRecorder.visibility(on: db)
            // The departing account will not be around to receive tombstones.
            let snapshot = SyncRecorder.VisibilitySnapshot(
                readers: before.readers.mapValues { $0.subtracting([userID]) }, parents: before.parents)

            // Effective ownership is the sharing overlay; projects.owner_id is only the creator (and a cascading FK).
            let overlays = Dictionary(uniqueKeysWithValues: try await ProjectSharing.query(on: db).all().map { ($0.projectID, $0) })
            func ownedByDeparting(_ p: Project) throws -> Bool {
                guard let row = overlays[try p.requireID()] else { return p.ownerID == userID }
                return row.ownerType == "person" && row.ownerID == userID
            }
            /// A surviving account that takes over the creator reference of content that stays.
            func successor(of p: Project) async throws -> UUID? {
                guard let row = overlays[try p.requireID()] else { return nil }
                if row.ownerType == "person" { return row.ownerID == userID ? nil : row.ownerID }
                let members = try await TeamMembership.query(on: db).filter(\.$teamID == row.ownerID)
                    .filter(\.$accepted == true).filter(\.$userID != userID).sort(\.$isAdmin, .descending).sort(\.$id).all()
                return members.first?.userID
            }
            let overlayOwned = overlays.values.filter { $0.ownerType == "person" && $0.ownerID == userID }.map(\.projectID)
            /// Deleted with the account: created or owned by it and nobody takes it over (mirrors the loop below).
            func isDoomed(_ p: Project) async throws -> Bool {
                let id = try p.requireID()
                guard p.ownerID == userID || overlayOwned.contains(id) else { return false }
                if try ownedByDeparting(p) { return true }
                let heir = try await successor(of: p)
                return heir == nil
            }
            /// Projects of other accounts below a project that is about to go must not cascade away with it: they move
            /// to `newParent` (the deleted project's parent; the chain repeats if that goes too), keeping their own subtree.
            func liftSurvivors(below project: Project, to newParent: UUID?) async throws {
                for child in try await Project.query(on: db).filter(\.$parentID == (try project.requireID())).sort(\.$id).all() {
                    if try await isDoomed(child) {
                        try await liftSurvivors(below: child, to: newParent)
                    } else {
                        child.parentID = newParent
                        child.version += 1
                        try await child.save(on: db)
                    }
                }
            }
            let reachBefore = try await SubtreeReach.snapshot(on: db)
            var keptSuccessors: [UUID: UUID] = [:]
            var candidates = try await Project.query(on: db).filter(\.$ownerID == userID).all()
            if !overlayOwned.isEmpty { candidates += try await Project.query(on: db).filter(\.$id ~~ overlayOwned).all() }
            var seen = Set<UUID>()
            for project in candidates.sorted(by: { ($0.id?.uuidString ?? "") < ($1.id?.uuidString ?? "") }) where seen.insert(try project.requireID()).inserted {
                // A parent deleted earlier in this loop already removed its subtree.
                guard let current = try await Project.find(try project.requireID(), on: db) else { continue }
                if try ownedByDeparting(current) {
                    try await liftSurvivors(below: current, to: current.parentID)
                    try await current.delete(on: db)
                    report.projects += 1
                } else if let next = try await successor(of: current) {
                    // Transferred away: keep it and only detach the creator reference.
                    current.ownerID = next
                    try await current.save(on: db)
                    keptSuccessors[try current.requireID()] = next
                } else {
                    try await liftSurvivors(below: current, to: current.parentID)
                    try await current.delete(on: db)
                    report.projects += 1
                }
            }
            // Tasks the account created in projects that stay belong to someone else's project now: keep them.
            for task in try await TodoTask.query(on: db).withDeleted().filter(\.$ownerID == userID).sort(\.$id).all() {
                guard let project = try await Project.find(task.projectID, on: db) else { continue }
                let heir: UUID?
                if let kept = keptSuccessors[task.projectID] { heir = kept } else { heir = try await effectiveOwner(of: project, departing: userID, overlays: overlays, on: db) }
                guard let heir else {
                    try await task.delete(force: true, on: db); report.tasks += 1; continue
                }
                task.ownerID = heir
                // A plain save would skip a card in the trash.
                if task.deletedAt == nil { try await task.save(on: db) } else {
                    try await TodoTask.query(on: db).withDeleted().filter(\.$id == task.requireID()).set(\.$ownerID, to: heir).update()
                }
            }
            // teams.founder_id references the account: hand the role to a remaining member (accepted admins first;
            // a founder is always an admin) or, with nobody left, remove the team and everything pointing at it.
            for team in try await Team.query(on: db).filter(\.$founderID == userID).sort(\.$id).all() {
                let teamID = try team.requireID()
                let heir = try await TeamMembership.query(on: db).filter(\.$teamID == teamID).filter(\.$accepted == true)
                    .filter(\.$userID != userID).sort(\.$isAdmin, .descending).sort(\.$id).first()
                if let heir {
                    heir.isAdmin = true
                    try await heir.save(on: db)
                    team.founderID = heir.userID
                    try await team.save(on: db)
                } else {
                    // Projects still owned by this team fall back to their creator, who is a surviving account here.
                    for row in try await ProjectSharing.query(on: db).filter(\.$ownerType == "team").filter(\.$ownerID == teamID).all() {
                        guard let project = try await Project.find(row.projectID, on: db) else { continue }
                        row.setOwner(type: "person", id: project.ownerID)
                        try await row.save(on: db)
                    }
                    try await ProjectGrant.query(on: db).filter(\.$principalType == "team").filter(\.$principalID == teamID).delete()
                    try await team.delete(on: db)
                }
                report.teams += 1
            }
            // Responsibilities end with the account (ADR 0043); through the models, so that clients see the change.
            for task in try await TodoTask.query(on: db).filter(\.$assigneeID == userID).all() {
                task.assigneeID = nil; task.version += 1
                try await task.save(on: db)
            }
            for q in try await TaskQuestion.query(on: db).filter(\.$assigneeID == userID).all() {
                q.assigneeID = nil; q.version += 1
                try await q.save(on: db)
            }
            for r in try await TaskReview.query(on: db).filter(\.$reviewerID == userID).all() {
                r.reviewerID = nil; r.version += 1
                try await r.save(on: db)
            }
            // GitHub: the connections of the account and everything mapped through them (also in other people's projects).
            let connectionIDs = try await GitHubConnection.query(on: db).filter(\.$userID == userID).all().compactMap(\.id)
            if !connectionIDs.isEmpty { try await GitHubProjectRepository.query(on: db).filter(\.$connectionID ~~ connectionIDs).delete() }
            try await GitHubProjectRepository.query(on: db).filter(\.$assignedBy == userID).delete()
            try await GitHubConnection.query(on: db).filter(\.$userID == userID).delete()
            try await GitHubConnectState.query(on: db).filter(\.$userID == userID).delete()
            try await ReactionService.purge(target: .comment, ids: try await TaskComment.query(on: db).filter(\.$authorID == userID).all().compactMap(\.id), on: db)
            try await ReactionService.purge(target: .channelMessage, ids: try await ChannelMessage.query(on: db).filter(\.$ownerID == userID).all().compactMap(\.id), on: db)
            try await CommentReaction.query(on: db).filter(\.$actorKind == "person").filter(\.$actorID == userID).delete()
            try await TaskComment.query(on: db).filter(\.$authorID == userID).delete()
            try await ProjectComment.query(on: db).filter(\.$authorID == userID).delete()
            let grants = try await ProjectGrant.query(on: db).filter(\.$principalType == "person")
                .filter(\.$principalID == userID).all()
            for grant in grants { try await grant.delete(on: db) }
            report.grants = grants.count

            // Assistant conversations belong to the account (ADR 0051); the foreign keys cascade too, this is explicit.
            try await AssistantJob.query(on: db).filter(\.$userID == userID).delete()
            try await AssistantMessage.query(on: db).filter(\.$userID == userID).delete()
            try await AssistantConversation.query(on: db).filter(\.$userID == userID).delete()
            try await AssistantAccessRequest.query(on: db).filter(\.$userID == userID).delete()
            try await AssistantAccess.query(on: db).filter(\.$userID == userID).delete()
            try await AssistantAPIAccess.query(on: db).filter(\.$userID == userID).delete()
            try await AssistantPreference.query(on: db).filter(\.$userID == userID).delete()
            try await user.delete(on: db)
            // Last: projects of an ended team have fallen back to their creators by now.
            try await SubtreeReach.excludeGained(since: reachBefore, on: db)
            try await SyncRecorder.recordVisibilityChanges(from: snapshot, on: db)
            // Frozen audiences naming the departed account (their own deletions) are useless now.
            try await SyncTombstoneAudience.query(on: db).filter(\.$userID == userID).delete()
            // A team that ended with the account may have carried other people's start right.
            try await AgentService.revokeLostRunnerAccess(on: db)
            return report
        }
    }
}

private func effectiveOwner(of project: Project, departing: UUID, overlays: [UUID: ProjectSharing], on db: any Database) async throws -> UUID? {
    guard let row = overlays[try project.requireID()] else { return project.ownerID == departing ? nil : project.ownerID }
    if row.ownerType == "person" { return row.ownerID == departing ? nil : row.ownerID }
    return try await TeamMembership.query(on: db).filter(\.$teamID == row.ownerID).filter(\.$accepted == true)
        .filter(\.$userID != departing).sort(\.$isAdmin, .descending).sort(\.$id).first()?.userID
}

struct DeleteAccountCommand: AsyncCommand {
    struct Signature: CommandSignature {
        @Argument(name: "user-id") var userID: String
        @Flag(name: "yes", help: "Confirm the irreversible deletion.")
        var yes: Bool
    }
    let help = "Delete an account including everything it owns; other accounts receive sync tombstones for objects they lose."
    func run(using context: CommandContext, signature: Signature) async throws {
        guard let id = UUID(uuidString: signature.userID) else { throw Abort(.badRequest, reason: "invalid_user_id") }
        guard context.isConfirmed(signature.yes) else {
            throw Abort(.badRequest, reason: "confirmation_required: pass --yes")
        }
        let r = try await AccountDeletion.delete(userID: id, on: context.application.db)
        context.console.print("Deleted account \(id): \(r.projects) owned projects, \(r.tasks) remaining owned tasks, \(r.grants) grants, \(r.teams) founded teams handed over or removed.")
    }
}
