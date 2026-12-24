import Fluent
import SQLKit
import Vapor

/// Live refresh (ADR 0022). Writes that are not part of the sync change log (comments, questions, reviews,
/// progress, attachments, agent jobs, ...) append a row to `live_events` inside the writer's transaction.
/// Insert-only on purpose: no hot row, so no new lock ordering against the sharing-graph lock (a counter row
/// updated by writers that hold task row locks could deadlock with sync writers). The table is a hint log only;
/// it carries no entity data and is trimmed to the newest rows.
struct CreateLiveEvents: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema("live_events")
            .field("id", .int64, .identifier(auto: true))
            .field("kind", .string, .required)
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema("live_events").delete() }
}

/// Optional task reference of a hint row (MCP `wait_for_events`). Still no entity data: only the id of the task the event is about.
struct AddLiveEventTask: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema("live_events").field("task_id", .uuid).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema("live_events").deleteField("task_id").update()
    }
}

func configureLive(_ app: Application) {
    app.migrations.add(CreateLiveEvents())
    app.migrations.add(AddLiveEventTask())
}

/// Models whose events are about one task; their hint rows carry the task id.
protocol LiveTaskScoped { var liveTaskID: UUID? { get } }
/// Models whose hint rows carry their own id instead (action requests; MCP `wait_for_events` reports decisions).
protocol LiveRefScoped { var liveRefID: UUID? { get } }
extension ActionRequest: LiveRefScoped { var liveRefID: UUID? { id } }

extension TaskComment: LiveTaskScoped { var liveTaskID: UUID? { taskID } }
extension TaskQuestion: LiveTaskScoped { var liveTaskID: UUID? { taskID } }
extension TaskReview: LiveTaskScoped { var liveTaskID: UUID? { taskID } }
extension TaskProgressNote: LiveTaskScoped { var liveTaskID: UUID? { taskID } }
extension AcceptanceCriterion: LiveTaskScoped { var liveTaskID: UUID? { taskID } }
extension Attachment: LiveTaskScoped { var liveTaskID: UUID? { taskID } }
extension BuildArtifact: LiveTaskScoped { var liveTaskID: UUID? { taskID } }

/// Appends a hint row after any save/delete of `M`, in the caller's transaction (db is the transaction handle).
struct LiveEventMiddleware<M: Fluent.Model>: AsyncModelMiddleware {
    typealias Model = M
    func create(model: M, on db: any Database, next: any AnyAsyncModelResponder) async throws {
        try await next.create(model, on: db); try await LiveToken.touch(M.schema, task: (model as? any LiveTaskScoped)?.liveTaskID, ref: (model as? any LiveRefScoped)?.liveRefID, on: db)
    }
    func update(model: M, on db: any Database, next: any AnyAsyncModelResponder) async throws {
        try await next.update(model, on: db); try await LiveToken.touch(M.schema, task: (model as? any LiveTaskScoped)?.liveTaskID, ref: (model as? any LiveRefScoped)?.liveRefID, on: db)
    }
    func delete(model: M, force: Bool, on db: any Database, next: any AnyAsyncModelResponder) async throws {
        try await next.delete(model, force: force, on: db); try await LiveToken.touch(M.schema, task: (model as? any LiveTaskScoped)?.liveTaskID, ref: (model as? any LiveRefScoped)?.liveRefID, on: db)
    }
}

func registerLiveMiddleware(_ app: Application) {
    func use<M: Fluent.Model>(_ type: M.Type) { app.databases.middleware.use(LiveEventMiddleware<M>()) }
    use(TaskComment.self); use(CommentReaction.self); use(ActivityEvent.self); use(AcceptanceCriterion.self)
    use(TaskWorkflow.self); use(TaskQuestion.self); use(TaskReview.self); use(TaskProgressNote.self)
    use(BuildArtifact.self); use(ProjectAgentBrief.self); use(Attachment.self)
    use(AgentJob.self); use(AgentQuestion.self); use(AgentAnswer.self)
    use(ProjectComment.self); use(ProjectActivityEvent.self); use(ProjectUserState.self)
    use(PlanningDependency.self); use(PlanningMilestone.self); use(PlanningMilestoneTask.self)
    use(UserPreferences.self); use(ActionRequest.self); use(SystemStatus.self)
    use(TaskLiveSession.self); use(TaskLiveEvent.self); use(SessionStatus.self)
    use(SeatSnapshot.self); use(SeatVisibility.self); use(SeatAssignment.self); use(SeatWish.self)
    use(TaskPlan.self); use(TaskPipelineStep.self); use(TaskPipelineExecution.self)
    // Sharing: invitations, membership changes, team projects and grants must reach the other account's open views.
    use(Team.self); use(TeamMembership.self); use(ProjectGrant.self)
    // Assistant over the runner (ADR 0051): questions, answers, job states and the access list refresh the open sidebar.
    use(AssistantMessage.self); use(AssistantJob.self); use(AssistantAccess.self); use(AssistantAccessRequest.self)
    // Repository bindings and their sync state (bind, unbind, threshold, record_sync): the open repository line and sync chip follow them.
    use(ProjectRepositoryBinding.self)
    // Waiting deploys (card 6F74579B): request, decision and supersede move the counters of every open view.
    use(DeployPlan.self)
    // Profile pictures (card B03E21B4): a new or removed one reaches every open view.
    use(UserAvatar.self)
}

enum LiveToken {
    /// Window (in ids) over which rows are counted. A transaction that commits late with a lower id than an
    /// already visible row still changes the count, so the token changes (no gap blindness).
    static let window = 500
    static let keep = 5000

    static func touch(_ kind: String, task: UUID? = nil, ref: UUID? = nil, on db: any Database) async throws {
        guard let sql = db as? any SQLDatabase else { return }
        if let ref {
            try await sql.raw("INSERT INTO live_events (kind, ref_id) VALUES (\(bind: kind), \(bind: ref))").run()
        } else if let task {
            try await sql.raw("INSERT INTO live_events (kind, task_id) VALUES (\(bind: kind), \(bind: task))").run()
        } else {
            try await sql.raw("INSERT INTO live_events (kind) VALUES (\(bind: kind))").run()
        }
    }

    /// Highest `live_events` id encoded in a token (`l<seq>.<maxId>.<count>`); nil for foreign tokens.
    static func maxEventID(of token: String) -> Int? {
        guard token.hasPrefix("l") else { return nil }
        let parts = token.dropFirst().split(separator: ".")
        return parts.count == 3 ? Int(parts[1]) : nil
    }

    struct TaskHint: Sendable { let kind: String; let taskID: UUID }

    /// Task-scoped hint rows newer than `afterID` (oldest first, bounded). Kind and task id only.
    static func taskHints(after afterID: Int, limit: Int = 200, on db: any Database) async throws -> [TaskHint] {
        guard let sql = db as? any SQLDatabase else { return [] }
        let rows = try await sql.raw("SELECT kind, task_id FROM live_events WHERE id > \(bind: afterID) AND task_id IS NOT NULL AND kind NOT IN ('task_live_events', 'task_live_sessions', 'session_statuses') ORDER BY id DESC LIMIT \(literal: limit)").all()
        return try rows.reversed().compactMap { row in
            guard let task = try row.decode(column: "task_id", as: UUID?.self) else { return nil }
            return TaskHint(kind: try row.decode(column: "kind", as: String.self), taskID: task)
        }
    }

    /// Ids of rows that reference an entity directly (action requests) newer than `afterID`, oldest first.
    static func refHints(after afterID: Int, kind: String, limit: Int = 200, on db: any Database) async throws -> [UUID] {
        guard let sql = db as? any SQLDatabase else { return [] }
        let rows = try await sql.raw("SELECT ref_id FROM live_events WHERE id > \(bind: afterID) AND kind = \(bind: kind) AND ref_id IS NOT NULL ORDER BY id DESC LIMIT \(literal: limit)").all()
        return try rows.reversed().compactMap { try $0.decode(column: "ref_id", as: UUID?.self) }
    }

    struct Snapshot: Equatable, Sendable {
        let token: String
        let cursor: String
    }

    /// Three indexed single-row/range reads; no joins, plain SQL for SQLite and MariaDB.
    static func current(on db: any Database) async throws -> Snapshot {
        guard let sql = db as? any SQLDatabase,
              let head = try await sql.raw("SELECT value FROM sync_counter WHERE id = \(bind: syncCounterID)").first()
        else { throw Abort(.internalServerError) }
        let seq = try head.decode(column: "value", as: Int.self)
        let maxRow = try await sql.raw("SELECT COALESCE(MAX(id), 0) AS m FROM live_events").first()
        let m = try maxRow?.decode(column: "m", as: Int.self) ?? 0
        let low = max(0, m - window)
        let countRow = try await sql.raw("SELECT COUNT(*) AS c FROM live_events WHERE id > \(bind: low)").first()
        let c = try countRow?.decode(column: "c", as: Int.self) ?? 0
        return Snapshot(token: "l\(seq).\(m).\(c)", cursor: SyncController.cursor(seq))
    }

    static func trim(on db: any Database) async throws {
        guard let sql = db as? any SQLDatabase else { return }
        let maxRow = try await sql.raw("SELECT COALESCE(MAX(id), 0) AS m FROM live_events").first()
        let m = try maxRow?.decode(column: "m", as: Int.self) ?? 0
        if m > keep { try await sql.raw("DELETE FROM live_events WHERE id <= \(bind: m - keep)").run() }
    }
}
