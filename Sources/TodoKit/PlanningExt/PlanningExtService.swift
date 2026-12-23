import Fluent
import Vapor

struct PlanningData: Content {
    var dueAt: Date?
    var plannedAt: Date?
    /// Duration in minutes (5...1440). Optional on the wire: an absent key keeps the stored value, `null` clears it.
    var plannedMinutes: Int?
    var plannedAllDay: Bool?
    var priority: Int
    var recurrence: RecurrenceRule?
    var reminders: [Date]
    /// Set by decoding when `plannedMinutes` was sent as explicit `null`.
    var clearsPlannedMinutes = false
    /// UX step 7: calendar start date `YYYY-MM-DD`. Taken over only when `hasStartOn` (the key was sent); `null` clears.
    var startOn: String?
    var hasStartOn = false

    init(dueAt: Date? = nil, plannedAt: Date? = nil, plannedMinutes: Int? = nil, plannedAllDay: Bool? = nil, priority: Int,
         recurrence: RecurrenceRule? = nil, reminders: [Date], clearsPlannedMinutes: Bool = false) {
        self.dueAt = dueAt; self.plannedAt = plannedAt; self.plannedMinutes = plannedMinutes; self.plannedAllDay = plannedAllDay
        self.priority = priority; self.recurrence = recurrence; self.reminders = reminders
        self.clearsPlannedMinutes = clearsPlannedMinutes
    }

    private enum CodingKeys: String, CodingKey { case dueAt, plannedAt, plannedMinutes, plannedAllDay, priority, recurrence, reminders, startOn }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        dueAt = try c.decodeIfPresent(Date.self, forKey: .dueAt)
        plannedAt = try c.decodeIfPresent(Date.self, forKey: .plannedAt)
        plannedMinutes = try c.decodeIfPresent(Int.self, forKey: .plannedMinutes)
        clearsPlannedMinutes = c.contains(.plannedMinutes) && plannedMinutes == nil
        plannedAllDay = try c.decodeIfPresent(Bool.self, forKey: .plannedAllDay)
        priority = try c.decode(Int.self, forKey: .priority)
        recurrence = try c.decodeIfPresent(RecurrenceRule.self, forKey: .recurrence)
        reminders = try c.decode([Date].self, forKey: .reminders)
        hasStartOn = c.contains(.startOn)
        if hasStartOn {
            // A wrong type is the same client error as a wrong format.
            do { startOn = try c.decodeIfPresent(String.self, forKey: .startOn) } catch { throw Abort(.badRequest, reason: "invalid_start_on") }
        }
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encodeIfPresent(dueAt, forKey: .dueAt); try c.encodeIfPresent(plannedAt, forKey: .plannedAt)
        try c.encodeIfPresent(plannedMinutes, forKey: .plannedMinutes); try c.encodeIfPresent(plannedAllDay, forKey: .plannedAllDay)
        try c.encode(priority, forKey: .priority); try c.encodeIfPresent(recurrence, forKey: .recurrence)
        try c.encode(reminders, forKey: .reminders)
        if hasStartOn { try c.encode(startOn, forKey: .startOn) }
    }

    func validate() throws {
        guard (0...3).contains(priority), reminders.count <= 100 else { throw Abort(.badRequest) }
        try recurrence?.validate()
        if recurrence != nil && dueAt == nil && plannedAt == nil {
            throw Abort(.badRequest, reason: "recurrence_requires_date")
        }
        try ScheduleRules.validateMinutes(plannedMinutes)
        if plannedAllDay == true && plannedAt == nil { throw Abort(.badRequest, reason: "all_day_requires_planned_at") }
        if hasStartOn, let startOn, CalendarDay(startOn) == nil { throw Abort(.badRequest, reason: "invalid_start_on") }
    }
}

enum ScheduleRules {
    static let defaultMinutes = 30
    static let maxWindowDays = 62
    static let maxItems = 500

    static func validateMinutes(_ minutes: Int?) throws {
        if let minutes, !(5...1440).contains(minutes) { throw Abort(.badRequest, reason: "invalid_planned_minutes") }
    }
}

struct PlanningTaskDTO: Content {
    var task: TaskDTO
    var dueAt: Date?
    var plannedAt: Date?
    var plannedMinutes: Int?
    var plannedAllDay: Bool
    /// UX step 7: calendar start date `YYYY-MM-DD`; omitted when not set.
    var startOn: String?
    var priority: Int
    var position: Int
    var recurrence: RecurrenceRule?
    var reminders: [Date]
    /// ADR 0033 stage C. Written only through `PUT /v1/tasks/{id}/auto-start`.
    var autoStart: Bool
    var autoStartedAt: Date?
    init(_ task: TodoTask, _ planning: TaskPlanning?) throws {
        self.task = try TaskDTO(task)
        dueAt = planning?.dueAt; plannedAt = planning?.plannedAt
        plannedMinutes = planning?.plannedMinutes; plannedAllDay = planning?.plannedAllDay ?? false
        startOn = planning?.startOn
        priority = planning?.priority ?? 0; position = planning?.position ?? 0
        recurrence = planning?.recurrence; reminders = planning?.reminders ?? []
        autoStart = planning?.autoStart ?? false; autoStartedAt = planning?.autoStartedAt
    }
}

struct PlanningService: Sendable {
    let user: User
    let db: any Database
    var access: ProjectAccess { ProjectAccess(user: user, db: db) }

    /// Effective rights (own, shared, team, inherited) decide; hidden or missing tasks are 404.
    func task(_ id: UUID, role: ProjectRole = .read) async throws -> TodoTask {
        try await access.task(id, role: role)
    }

    /// Serializes graph, ACL and board mutations across replicas using the shared sharing-graph lock.
    func lock() async throws { try await lockSharingGraph(on: db) }

    /// `expectedVersion` is set by the sync path (`task.planning`): the task version must match and is bumped, so a
    /// stale `task.update` or `task.planning` conflicts like any other edit. The REST route passes nil and keeps its
    /// established semantics (no version check, version untouched).
    func put(_ id: UUID, data: PlanningData, expectedVersion: Int? = nil, integrationGrant: UUID? = nil) async throws -> PlanningTaskDTO {
        try data.validate()
        try await lock()
        try await lockRow(table: TodoTask.schema, id: id, on: db)
        let t = try await task(id, role: .edit)
        if let expectedVersion, t.version != expectedVersion { throw Abort(.conflict, reason: "version_conflict") }
        let p = try await TaskPlanning.find(id, on: db) ?? TaskPlanning(taskID: id)
        let before = (start: p.plannedAt, minutes: p.plannedMinutes, allDay: p.plannedAllDay)
        p.dueAt = data.dueAt; p.plannedAt = data.plannedAt; p.priority = data.priority
        // Duration and all-day: absent keys keep the stored value (older clients), a cleared start clears both.
        if data.plannedAt == nil { p.plannedMinutes = nil; p.plannedAllDay = false }
        else {
            if let minutes = data.plannedMinutes { p.plannedMinutes = minutes } else if data.clearsPlannedMinutes { p.plannedMinutes = nil }
            if let allDay = data.plannedAllDay { p.plannedAllDay = allDay }
        }
        p.recurrence = data.recurrence; p.reminders = data.reminders
        // Absent key keeps the stored start date (older clients, sync); it never touches plannedAt or the automatic start.
        if data.hasStartOn { p.startOn = data.startOn }
        try await AutoStartService.scheduleChanged(p, taskID: id, projectID: t.projectID, before: before, user: user, integrationGrant: integrationGrant, on: db)
        try await p.save(on: db)
        // Planning is part of the synced task state: always emit a task upsert (a version bump saves the row).
        if expectedVersion != nil {
            t.version += 1
            try await t.save(on: db)
        } else {
            try await SyncRecorder.recordUpsert(type: "task", id: id, projectID: t.projectID, on: db)
        }
        try await appendActivity(taskID: id, actorType: .person, actorID: user.requireID(), kind: "task.planning_updated", subjectID: nil, on: db)
        // Also reconcile already completed tasks, including completions before recurrence was configured.
        if t.status == "done" { try await spawnNext(t, planning: p) }
        return try PlanningTaskDTO(t, p)
    }

    func addDependency(_ id: UUID, prerequisite: UUID) async throws {
        try await lock()
        _ = try await task(id, role: .edit); _ = try await task(prerequisite)
        guard id != prerequisite else { throw Abort(.unprocessableEntity, reason: "dependency_cycle") }
        let edges = try await PlanningDependency.query(on: db).all()
        var stack = [prerequisite], visited = Set<UUID>()
        while let current = stack.popLast() {
            guard visited.insert(current).inserted else { continue }
            if current == id { throw Abort(.unprocessableEntity, reason: "dependency_cycle") }
            stack.append(contentsOf: edges.filter { $0.taskID == current }.map(\.prerequisiteID))
        }
        if !edges.contains(where: { $0.taskID == id && $0.prerequisiteID == prerequisite }) {
            try await PlanningDependency(id, prerequisite).save(on: db)
            try await appendActivity(taskID: id, actorType: .person, actorID: user.requireID(), kind: "task.dependency_added", subjectID: prerequisite, on: db)
        }
    }

    func blocked(_ id: UUID) async throws -> Bool {
        for edge in try await PlanningDependency.query(on: db).filter(\.$taskID == id).all() {
            if let prerequisite = try await TodoTask.find(edge.prerequisiteID, on: db), prerequisite.status != "done" {
                return true
            }
        }
        return false
    }

    /// `integrationGrant` is set by MCP (an agent acts, not the person). Agents never settle a card with an open review
    /// (that is `decide_review` under the brain mandate, ADR 0032) and never move a card with an open review or question
    /// to another project; the activity is booked as the integration, not as the person.
    func update(_ id: UUID, body: UpdateTaskRequest, reconcileColumn: Bool = true, integrationGrant: UUID? = nil) async throws -> TaskDTO {
        try await lock()
        try await lockRow(table: TodoTask.schema, id: id, on: db)
        // Subtasks that move along are locked before the first consistent read as well (MariaDB snapshot isolation).
        if body.projectID != nil, body.withSubtasks == true { try await lockSubtaskRows(of: id, on: db) }
        let t = try await task(id, role: .edit)
        guard t.version == body.version else { throw Abort(.conflict, reason: "version_conflict") }
        let before = TaskSnapshot(t)
        if integrationGrant != nil {
            // Withdrawing its own review by settling the card stays possible; settling another connection's review is a decision.
            if body.status == "done", t.status != "done", let grant = integrationGrant {
                let foreign = try await TaskReview.query(on: db).filter(\.$taskID == id).filter(\.$state == "pending").all()
                    .filter { !$0.isOwnRequest(of: .integration, grant) }
                if !foreign.isEmpty { throw Abort(.forbidden, reason: "brain_mandate_required") }
            }
            if let target = body.projectID, target != t.projectID {
                var moving = [id]
                if body.withSubtasks == true {
                    moving += try await TaskWorkflow.query(on: db).filter(\.$parentTaskID == id).all().compactMap(\.id)
                }
                let openQuestions = try await TaskQuestion.query(on: db).filter(\.$taskID ~~ moving).filter(\.$state == "open").count()
                let openReviews = try await TaskReview.query(on: db).filter(\.$taskID ~~ moving).filter(\.$state == "pending").count()
                if openReviews > 0 || openQuestions > 0 { throw Abort(.forbidden, reason: "open_review_or_question") }
            }
        }
        let actorType: ActivityActorType = integrationGrant == nil ? .person : .integration
        let actorID = try integrationGrant ?? user.requireID()
        if let title = body.title {
            t.title = try boundedText(title, reason: "invalid_title")
        }
        if let details = body.description { t.details = details }
        if let status = body.status {
            guard TaskStatus.all.contains(status) else { throw Abort(.badRequest, reason: "invalid_status") }
            t.status = status
        }
        var subtasks: [TodoTask] = []
        if let project = body.projectID {
            _ = try await access.project(project, role: .edit)
            if project != t.projectID {
                if body.withSubtasks == true {
                    let ids = try await TaskWorkflow.query(on: db).filter(\.$parentTaskID == id).all().compactMap(\.id)
                    // Only children of the same project (a legacy cross-project link is released below instead).
                    if !ids.isEmpty {
                        subtasks = try await TodoTask.query(on: db).filter(\.$id ~~ ids).filter(\.$projectID == t.projectID).sort(\.$id).all()
                    }
                }
                try await prepareMove(t, with: subtasks, to: project)
            }
            t.projectID = project
        }
        if reconcileColumn, t.projectID != before.projectID {
            // Columns belong to one project: pick the target project's default column for the status.
            try await ColumnService.placeByStatus(t, on: db)
        } else if reconcileColumn, t.status != before.status {
            try await ColumnService.reconcile(t, on: db)
        }
        // A changed text or project voids the one-time start permission (ADR 0033, attack surface: data triggers code).
        if t.title != before.title || t.details != before.details || t.projectID != before.projectID {
            try await AutoStartService.contentChanged(taskID: id, actorType: actorType, actorID: actorID, on: db)
        }
        t.version += 1
        try await t.save(on: db)
        try await appendTaskChangeActivity(t, from: before, actorID: actorID, actorType: actorType, on: db)
        for child in subtasks {
            let childBefore = TaskSnapshot(child)
            child.projectID = t.projectID
            try await ColumnService.placeByStatus(child, on: db)
            try await AutoStartService.contentChanged(taskID: child.requireID(), actorType: actorType, actorID: actorID, on: db)
            child.version += 1
            try await child.save(on: db)
            try await appendTaskChangeActivity(child, from: childBefore, actorID: actorID, actorType: actorType, on: db)
        }
        if t.projectID != before.projectID {
            for moved in [t] + subtasks {
                try await WorkflowService.reopenPlanApproval(moved, actorType: actorType, actorID: actorID, on: db)
            }
        }
        if t.status == "done", before.status != "done" {
            try await WorkflowMirror.withdrawPendingReviews(taskID: id, actorType: actorType, actorID: actorID, on: db)
            try await WorkflowMirror.withdrawOpenQuestions(taskID: id, actorType: actorType, actorID: actorID, on: db)
        }
        if t.status == "done", let p = try await TaskPlanning.find(id, on: db) { try await spawnNext(t, planning: p) }
        return try TaskDTO(t)
    }

    /// Everything bound to the source project, before `task` (and the `subtasks` moving with it) change to `project`.
    /// Caller holds the sharing lock and saves the rows.
    private func prepareMove(_ task: TodoTask, with subtasks: [TodoTask], to project: UUID) async throws {
        let source = task.projectID
        let id = try task.requireID()
        let moving = try [id] + subtasks.map { try $0.requireID() }
        try await requireNoAgentWork(moving, in: source)
        // Existing dependency/milestone links must not escape their authorized project scope on move; links between
        // cards that move together stay.
        let edges = try await PlanningDependency.query(on: db).group(.or) {
            $0.filter(\.$taskID ~~ moving).filter(\.$prerequisiteID ~~ moving)
        }.all()
        for edge in edges where !(moving.contains(edge.taskID) && moving.contains(edge.prerequisiteID)) { try await edge.delete(on: db) }
        try await PlanningMilestoneTask.query(on: db).filter(\.$taskID ~~ moving).delete()
        // Subtask links never cross a project: release the card from its parent and every child that stays behind.
        if let wf = try await TaskWorkflow.find(id, on: db), wf.parentTaskID != nil { wf.parentTaskID = nil; try await wf.save(on: db) }
        for child in try await TaskWorkflow.query(on: db).filter(\.$parentTaskID == id).all() where !moving.contains(child.id!) {
            child.parentTaskID = nil
            try await child.save(on: db)
        }
        let resolver = ResponsibilityResolver(db: db)
        for item in [task] + subtasks {
            let itemID = try item.requireID()
            if let p = try await TaskPlanning.find(itemID, on: db) { p.position = 0; try await p.save(on: db) }
            // Plan keys are unique per project: carry the key over so a later import_plan finds the task instead of
            // duplicating it. A key the target already uses for another task wins; the moved task then loses its key.
            if let row = try await TaskExternalKey.query(on: db).filter(\.$taskID == itemID).first() {
                let taken = try await TaskExternalKey.query(on: db).filter(\.$projectID == project).filter(\.$externalKey == row.externalKey).count() > 0
                if taken { try await row.delete(on: db) } else { row.projectID = project; try await row.save(on: db) }
            }
            // Columns belong to one project; cleared here, then placed by status (stays "Ohne Spalte" if the target has no columns).
            item.columnID = nil; item.boardPosition = 0
            // The responsible person stays only if they can see the target project (ADR 0043).
            if let assignee = item.assigneeID,
               !(try await resolver.isAssignable(assignee, to: .task, projectID: project)) { item.assigneeID = nil }
        }
    }

    /// Runner jobs, runs and pipeline executions are bound to the card's project: after a move they could never be
    /// stopped, reviewed or reconciled, and the repository slot would stay occupied. They have to end first.
    private func requireNoAgentWork(_ ids: [UUID], in project: UUID) async throws {
        let refused = Abort(.conflict, reason: "agent_work_open")
        let jobs = try await AgentJob.query(on: db).filter(\.$taskID ~~ ids).filter(\.$projectID == project).all()
        if jobs.contains(where: { PipelineExecution.openJobStates.contains($0.state) || $0.state == "awaiting_review" }) { throw refused }
        if !jobs.isEmpty {
            for run in try await AgentRun.query(on: db).filter(\.$jobID ~~ jobs.map { try $0.requireID() }).filter(\.$endedAt == nil).all() {
                // A device that is revoked, or whose owner no longer owns the project, may never confirm the end of its
                // process; such a run must not pin the card forever (it can still be confirmed after the move).
                guard let device = try await RunnerDevice.find(run.deviceID, on: db), device.revokedAt == nil,
                      let owner = try await User.find(device.ownerID, on: db),
                      let source = try await Project.find(project, on: db) else { continue }
                if try await SharingAccess(user: owner, db: db).visibility(source).canTransferOwnership { throw refused }
            }
        }
        if try await TaskPipelineExecution.query(on: db).filter(\.$taskID ~~ ids).filter(\.$projectID == project)
            .filter(\.$state ~~ ExecutionState.active).first() != nil { throw refused }
    }

    /// Caller holds the source task row lock. Receipt and successor commit with completion in one transaction.
    /// `completedAt` is the completion time for rules with `basis: completion`; injectable so tests need no clock.
    func spawnNext(_ source: TodoTask, planning: TaskPlanning, completedAt: Date = Date()) async throws {
        let id = try source.requireID()
        guard let rule = planning.recurrence, try await PlanningOccurrence.find(id, on: db) == nil else { return }
        let due = try planning.dueAt.map { try rule.successor(of: $0, completedAt: completedAt) }
        let planned = try planning.plannedAt.map { try rule.successor(of: $0, completedAt: completedAt) }
        guard let anchor = due ?? planned else { throw Abort(.badRequest, reason: "recurrence_requires_date") }
        if let until = rule.until, anchor > until {
            try await PlanningOccurrence(source: id, next: nil).save(on: db)
            return
        }
        let next = TodoTask(ownerID: source.ownerID, projectID: source.projectID, title: source.title, details: source.details)
        next.assigneeID = source.assigneeID
        try await next.save(on: db)
        try await appendActivity(taskID: next.requireID(), actorType: .person, actorID: source.ownerID, kind: "task.created", subjectID: id, on: db)
        let p = TaskPlanning(taskID: try next.requireID())
        p.dueAt = due; p.plannedAt = planned; p.priority = planning.priority; p.recurrence = rule
        p.plannedMinutes = planning.plannedMinutes; p.plannedAllDay = planning.plannedAllDay
        // The start date keeps its distance in calendar days to the anchor (due date, else planned start) in the rule's zone.
        if let startOn = planning.startOn.flatMap(CalendarDay.init), let oldAnchor = planning.dueAt ?? planning.plannedAt,
           let zone = TimeZone(identifier: rule.timeZone) {
            let shift = CalendarDay(anchor, in: zone).ordinal - CalendarDay(oldAnchor, in: zone).ordinal
            p.startOn = startOn.adding(days: shift).text
        }
        if rule.usesExtendedRules, let oldAnchor = planning.dueAt ?? planning.plannedAt {
            // Reminders keep their distance to the card: they move by the same time difference as the due date (or start).
            let shift = anchor.timeIntervalSince(oldAnchor)
            p.reminders = planning.reminders.map { $0.addingTimeInterval(shift) }
        } else {
            p.reminders = try planning.reminders.map(rule.next)
        }
        try await p.save(on: db)
        try await PlanningOccurrence(source: id, next: next.requireID()).save(on: db)
    }

    /// All tasks in projects the actor may read (effective rights including teams).
    /// `open`: only cards that are not done.
    func visibleTasks(open: Bool = false) async throws -> [TodoTask] {
        let ids = try await access.visibleProjects().map { try $0.requireID() }
        guard !ids.isEmpty else { return [] }
        let query = TodoTask.query(on: db).filter(\.$projectID ~~ ids).sort(\.$id)
        if open { query.filter(\.$status != "done") }
        return try await query.all()
    }
}

/// Keep the established PATCH API as the atomic completion entry point without editing its controller.
struct PlanningCompletionMiddleware: AsyncMiddleware {
    func respond(to request: Request, chainingTo next: any AsyncResponder) async throws -> Response {
        let parts = request.url.path.split(separator: "/")
        guard request.method == .PATCH, parts.count == 3, parts[0] == "v1", parts[1] == "tasks",
              let id = UUID(uuidString: String(parts[2])) else { return try await next.respond(to: request) }
        let user = try await request.requireUser()
        let body = try request.content.decode(UpdateTaskRequest.self)
        let dto = try await request.db.transaction { db in
            try await PlanningService(user: user, db: db).update(id, body: body)
        }
        return try await dto.encodeResponse(for: request)
    }
}
