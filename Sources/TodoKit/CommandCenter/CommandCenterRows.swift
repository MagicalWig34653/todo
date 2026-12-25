import Fluent
import FluentSQL
import Vapor

/// Slim reads of the command center (card D2B38E1E). The overviews look at every card of the visible projects, so they
/// read only the columns they use, as plain values and without Fluent models. Every query is bound to the project ids of
/// the caller's scope; the models are built off the database event loop.
struct CommandCenterRows: Sendable {
    let db: any Database
    let projectIDs: [UUID]

    /// A class: the overviews keep thousands of them in several lists, and a copy is one reference.
    final class TaskRow: ResponsibleCard, Sendable {
        let id: UUID
        let projectID: UUID
        let title: String
        let status: String
        let version: Int
        let columnID: UUID?
        let assigneeID: UUID?
        let createdVia: String?
        let createdViaName: String?
        let createdAt: Date?
        let updatedAt: Date?

        /// Creation order, ties by id. The id text is built only for equal dates: large lists are sorted on every request.
        static func olderFirst(_ a: TaskRow, _ b: TaskRow) -> Bool {
            let (first, second) = (a.createdAt ?? .distantPast, b.createdAt ?? .distantPast)
            return first == second ? a.id.uuidString < b.id.uuidString : first < second
        }

        init(_ task: TodoTask) throws {
            id = try task.requireID(); projectID = task.projectID; title = task.title; status = task.status; version = task.version
            columnID = task.columnID; assigneeID = task.assigneeID; createdVia = task.createdVia; createdViaName = task.createdViaName
            createdAt = task.createdAt; updatedAt = task.updatedAt
        }

        fileprivate init(_ row: any SQLRow) throws {
            id = try row.value("id"); projectID = try row.value("project_id"); title = try row.value("title")
            status = try row.value("status"); version = try row.value("version"); columnID = try row.optional("column_id")
            assigneeID = try row.optional("assignee_id"); createdVia = try row.optional("created_via")
            createdViaName = try row.optional("created_via_name"); createdAt = try row.optional("created_at")
            updatedAt = try row.optional("updated_at")
        }
    }

    struct Workflow: Sendable {
        let taskID: UUID
        let kind: String
        var parentTaskID: UUID?
        let blockedReason: String?
        let claimedByID: UUID?
        let claimedLabel: String?
        let claimedAt: Date?
    }

    struct Note: Sendable {
        let taskID: UUID
        let note: String
        let percent: Int?
        let actorLabel: String?
        let createdAt: Date?
    }

    struct Planning: Sendable {
        let dueAt: Date?
        let priority: Int
    }

    struct Criteria: Sendable {
        var done = 0
        var total = 0
    }

    /// The cards with what hangs off each one (1:1), read in one go.
    struct Cards: Sendable {
        var tasks: [TaskRow] = []
        var workflows: [UUID: Workflow] = [:]
        var planning: [UUID: Planning] = [:]
    }

    // MARK: Queries

    /// Every card of the scope, finished ones included, with its workflow and planning row.
    func cards() async throws -> Cards {
        let list = try await rows("""
            SELECT t.id, t.project_id, t.title, t.status, t.version, t.column_id, t.assignee_id, t.created_via, t.created_via_name,
              t.created_at, t.updated_at, w.id AS workflow_id, w.kind, w.parent_task_id, w.blocked_reason, w.claimed_by_id,
              w.claimed_label, w.claimed_at, p.id AS planning_id, p.due_at, p.priority
            FROM tasks t LEFT JOIN task_workflow w ON w.id = t.id LEFT JOIN task_planning p ON p.id = t.id WHERE t.deleted_at IS NULL AND t.project_id IN
            """) { row -> (TaskRow, Workflow?, Planning?) in
            let task = try TaskRow(row)
            let workflow: Workflow? = try row.decodeNil(column: "workflow_id") ? nil : Workflow(taskID: task.id, kind: row.value("kind"),
                parentTaskID: row.optional("parent_task_id"), blockedReason: row.optional("blocked_reason"),
                claimedByID: row.optional("claimed_by_id"), claimedLabel: row.optional("claimed_label"), claimedAt: row.optional("claimed_at"))
            let planning: Planning? = try row.decodeNil(column: "planning_id") ? nil
                : Planning(dueAt: row.optional("due_at"), priority: row.value("priority"))
            return (task, workflow, planning)
        }
        var result = Cards()
        result.tasks.reserveCapacity(list.count)
        for (task, workflow, planning) in list {
            result.tasks.append(task)
            result.workflows[task.id] = workflow
            result.planning[task.id] = planning
        }
        return result
    }

    /// The newest note of each card, if it is younger than `cutoff` (agents post many notes; `perf_notes_task` serves the
    /// subquery).
    func latestNotes(since cutoff: Date) async throws -> [UUID: Note] {
        let list = try await rows("""
            SELECT p.task_id, p.note, p.percent, p.actor_label, p.created_at
            FROM task_progress_notes p JOIN tasks t ON t.id = p.task_id
            WHERE p.created_at >= \(bind: cutoff)
              AND p.id = (SELECT n2.id FROM task_progress_notes n2 WHERE n2.task_id = p.task_id ORDER BY n2.created_at DESC, n2.id DESC LIMIT 1)
              AND t.deleted_at IS NULL AND t.project_id IN
            """) { row in
            Note(taskID: try row.value("task_id"), note: try row.value("note"), percent: try row.optional("percent"),
                 actorLabel: try row.optional("actor_label"), createdAt: try row.optional("created_at"))
        }
        return Dictionary(list.map { ($0.taskID, $0) }, uniquingKeysWith: { first, _ in first })
    }

    func criteria() async throws -> [UUID: Criteria] {
        let list = try await rows("""
            SELECT c.task_id, c.completed FROM acceptance_criteria c JOIN tasks t ON t.id = c.task_id WHERE t.deleted_at IS NULL AND t.project_id IN
            """) { row -> (UUID, Bool) in (try row.value("task_id"), try row.value("completed")) }
        var result: [UUID: Criteria] = [:]
        for (task, completed) in list {
            result[task, default: Criteria()].total += 1
            if completed { result[task]?.done += 1 }
        }
        return result
    }

    /// `(task, prerequisite)` of every dependency of a card of the scope.
    func dependencies() async throws -> [(task: UUID, prerequisite: UUID)] {
        try await rows("""
            SELECT d.task_id, d.prerequisite_id FROM planning_dependencies d JOIN tasks t ON t.id = d.task_id
            JOIN tasks p ON p.id = d.prerequisite_id AND p.deleted_at IS NULL WHERE t.deleted_at IS NULL AND t.project_id IN
            """) { row in (task: try row.value("task_id"), prerequisite: try row.value("prerequisite_id")) }
    }

    /// Time of the last status change of every finished card.
    func finishedAt() async throws -> [UUID: Date] {
        let list = try await rows("""
            SELECT e.task_id, MAX(e.created_at) AS finished_at FROM activity_events e JOIN tasks t ON t.id = e.task_id
            WHERE e.kind = 'task.status_changed' AND t.status = 'done' AND t.deleted_at IS NULL AND t.project_id IN
            """, suffix: " GROUP BY e.task_id") { row -> (UUID, Date?) in (try row.value("task_id"), try row.optional("finished_at")) }
        return Dictionary(list.compactMap { task, at in at.map { (task, $0) } }, uniquingKeysWith: { first, _ in first })
    }

    // MARK: Plumbing

    /// `head` ends with `IN`; the project ids are appended as bound values.
    private func rows<T>(_ head: SQLQueryString, suffix: SQLQueryString = "", _ make: (any SQLRow) throws -> T) async throws -> [T] {
        guard !projectIDs.isEmpty else { return [] }
        guard let sql = db as? any SQLDatabase else { throw Abort(.internalServerError, reason: "sql_database_required") }
        var result: [T] = []
        for chunk in projectIDs.chunked(into: 5000) {
            result += try await sql.collect(head + " (\(binds: chunk))" + suffix).map(make)
        }
        return result
    }
}

private extension SQLRow {
    func value<T: Decodable>(_ column: String) throws -> T { try decode(column: column, as: T.self) }
    func optional<T: Decodable>(_ column: String) throws -> T? { try decodeNil(column: column) ? nil : decode(column: column, as: T.self) }
}
