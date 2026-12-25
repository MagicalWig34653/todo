import Fluent
import Vapor

/// One card in the trash (ADR 0054).
struct TrashEntry: Content {
    var id: UUID
    var title: String
    var projectID: UUID
    var projectName: String
    var deletedAt: Date
    /// From this moment on the cleanup run removes the card for good.
    var purgeAt: Date
}

/// The card trash: deleted cards stay restorable for `retention`, then the cleanup run removes them with their files.
enum Trash {
    static let retention: TimeInterval = 30 * 86_400

    /// Moves a card into the trash. The caller has checked the edit role and holds the sharing lock.
    static func put(_ task: TodoTask, on db: any Database) async throws {
        let taskID = try task.requireID()
        // A runner must not keep working on a card nobody can see any more: stop the job first.
        guard try await AgentJob.query(on: db).filter(\.$taskID == taskID).filter(\.$state ~~ PipelineExecution.openJobStates).count() == 0 else {
            throw Abort(.conflict, reason: "task_has_open_agent_job")
        }
        try await task.delete(on: db)
        try await LiveToken.touch(TodoTask.schema, task: taskID, on: db)
    }

    /// Cards of the projects the person may edit, newest first. `allowed` narrows to an agent connection's projects.
    static func list(user: User, db: any Database, allowed: Set<UUID>? = nil) async throws -> [TrashEntry] {
        let (snapshot, projects) = try await SharingAccess(user: user, db: db).snapshot()
        var names: [UUID: String] = [:]
        for project in projects {
            let id = try project.requireID()
            guard allowed?.contains(id) ?? true, let role = try snapshot.visibility(project).role, role.rank >= ProjectRole.edit.rank else { continue }
            names[id] = project.name
        }
        guard !names.isEmpty else { return [] }
        let tasks = try await TodoTask.query(on: db).withDeleted().filter(\.$deletedAt != nil).filter(\.$projectID ~~ Array(names.keys))
            .sort(\.$deletedAt, .descending).sort(\.$id).all()
        return try tasks.compactMap { task in
            guard let deletedAt = task.deletedAt, let name = names[task.projectID] else { return nil }
            return TrashEntry(id: try task.requireID(), title: task.title, projectID: task.projectID, projectName: name,
                              deletedAt: deletedAt, purgeAt: deletedAt.addingTimeInterval(retention))
        }
    }

    /// Brings a card back with everything attached to it. Needs the edit role, like deleting it.
    static func restore(_ taskID: UUID, user: User, db: any Database, allowed: Set<UUID>? = nil) async throws -> TodoTask {
        try await lockSharingGraph(on: db)
        guard let task = try await TodoTask.query(on: db).withDeleted().filter(\.$id == taskID).filter(\.$deletedAt != nil).first(),
              allowed?.contains(task.projectID) ?? true else { throw Abort(.notFound) }
        _ = try await ProjectAccess(user: user, db: db).project(task.projectID, role: .edit)
        try await task.restore(on: db)
        // The column may have been removed while the card was away.
        if let columnID = task.columnID, try await ProjectColumn.find(columnID, on: db)?.projectID != task.projectID {
            task.columnID = nil
            try await ColumnService.placeByStatus(task, on: db)
        } else {
            try await ColumnService.reconcile(task, on: db)
        }
        task.version += 1
        try await task.save(on: db)
        try await LiveToken.touch(TodoTask.schema, task: taskID, on: db)
        return task
    }

    /// Removes cards that have been in the trash longer than `retention`, together with their files. A card whose files
    /// cannot be removed (for example S3 is unreachable) stays and is tried again by the next run.
    static func purge(on db: any Database, now: Date, attachments: AttachmentService) async throws -> Int {
        let due = try await TodoTask.query(on: db).withDeleted().filter(\.$deletedAt <= now.addingTimeInterval(-retention))
            .field(\.$id).all().map { try $0.requireID() }
        var purged = 0
        var firstError: (any Error)?
        for taskID in due {
            do {
                let removed = try await db.transaction { db -> Bool in
                    try await lockSharingGraph(on: db)
                    // Restored since the list was read?
                    guard let task = try await TodoTask.query(on: db).withDeleted().filter(\.$id == taskID)
                        .filter(\.$deletedAt <= now.addingTimeInterval(-retention)).first() else { return false }
                    try await removeAgentHistory(of: taskID, on: db)
                    for attachment in try await Attachment.query(on: db).filter(\.$taskID == taskID).all() {
                        try await attachments.store(for: attachment).delete(key: attachment.objectKey, db: db)
                        try await attachment.delete(on: db)
                    }
                    try await task.delete(force: true, on: db)
                    return true
                }
                if removed { purged += 1 }
            } catch { firstError = firstError ?? error }
        }
        if let firstError { throw firstError }
        return purged
    }

    /// Agent rows do not cascade from the card (`onDelete: .restrict`), so they go first, leaves before parents.
    private static func removeAgentHistory(of taskID: UUID, on db: any Database) async throws {
        let jobs = try await AgentJob.query(on: db).filter(\.$taskID == taskID).all()
        let jobIDs = try jobs.map { try $0.requireID() }
        guard !jobIDs.isEmpty else { return }
        let runIDs = try await AgentRun.query(on: db).filter(\.$jobID ~~ jobIDs).all().map { try $0.requireID() }
        let questionIDs = try await AgentQuestion.query(on: db).filter(\.$jobID ~~ jobIDs).all().map { try $0.requireID() }
        if !questionIDs.isEmpty {
            try await AgentAnswer.query(on: db).filter(\.$questionID ~~ questionIDs).delete()
            try await AgentQuestion.query(on: db).filter(\.$id ~~ questionIDs).delete()
        }
        try await AgentEvent.query(on: db).filter(\.$jobID ~~ jobIDs).delete()
        if !runIDs.isEmpty {
            try await AgentCheckpoint.query(on: db).filter(\.$runID ~~ runIDs).delete()
            try await AgentRun.query(on: db).filter(\.$id ~~ runIDs).delete()
        }
        // Jobs may point to an earlier job of the same card.
        for job in jobs where job.previousJobID != nil {
            job.previousJobID = nil
            try await job.save(on: db)
        }
        try await AgentJob.query(on: db).filter(\.$id ~~ jobIDs).delete()
    }
}
