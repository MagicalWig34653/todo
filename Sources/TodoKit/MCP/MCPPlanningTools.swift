import Fluent
import Vapor

extension MCPController {
    static let planningTools: [Tool] = [
        Tool(name: "get_task_planning", scope: "tasks:read", description: "Read task planning (REST planning DTO; dates in UTC).", properties: ["taskID": Schema.uuid("Task id.")], required: ["taskID"]),
        Tool(name: "update_task_planning", scope: "tasks:write", description: "Patch planning; omitted fields stay, null clears dates/recurrence. recurrence may add weekdays (ISO 1..7, weekly only), basis (due|completion) and monthDay (1..31, monthly only); invalid combinations give invalid_recurrence. dueDate YYYY-MM-DD and dueTime HH:mm use UTC (midnight by default). dueAt/plannedAt accept REST ISO 8601 timestamps. startOn is a calendar date YYYY-MM-DD without time zone (timeline bar start), written only when the key is sent; it never changes plannedAt. Optional version checks and increments task version.", properties: [
            "taskID": Schema.uuid("Task id."), "version": Schema.integer("Optional current task version.", min: 0),
            "dueDate": Schema.nullable("string", "UTC calendar date YYYY-MM-DD; null clears due date."), "dueTime": Schema.nullable("string", "UTC time HH:mm; requires a due date."),
            "dueAt": Schema.nullable("string", "REST due timestamp, ISO 8601. Do not combine with dueDate/dueTime."),
            "plannedAt": Schema.nullable("string", "Planned start, ISO 8601 timestamp with offset. Clearing it also clears plannedMinutes and plannedAllDay."),
            "plannedMinutes": .object(["type": .array([.string("integer"), .string("null")]), "description": .string("Duration in minutes, 5 through 1440; null clears (display default 30)."), "minimum": .number(5), "maximum": .number(1440)]),
            "startOn": Schema.nullable("string", "Calendar start date YYYY-MM-DD (multi-day timeline bar), floating without time zone; null clears, omitted keeps. Independent of plannedAt."),
            "plannedAllDay": Schema.boolean("All-day card: needs plannedAt (start of the day); the watcher never auto-starts all-day cards."),
            "priority": Schema.integer("Priority 0 through 3.", min: 0, max: 3),
            "recurrence": .object(["type": .array([.string("object"), .string("null")]), "description": .string("REST rule: frequency daily|weekly|monthly, interval 1..1000, timeZone (IANA), optional until ISO 8601."), "properties": .object(["frequency": Schema.string("Frequency.", values: ["daily", "weekly", "monthly"]), "interval": Schema.integer("Interval.", min: 1, max: 1000), "timeZone": Schema.string("IANA zone."), "until": Schema.nullable("string", "Optional ISO 8601 end date."), "weekdays": .object(["type": .string("array"), "items": Schema.integer("ISO weekday, 1 Monday to 7 Sunday.", min: 1, max: 7), "minItems": .number(1), "maxItems": .number(7), "uniqueItems": .bool(true), "description": .string("Optional, only with frequency weekly: repeat on these ISO weekdays (1 Monday .. 7 Sunday), unique, not empty. The next one in the same week, else the first one `interval` weeks later.")]), "basis": Schema.string("Optional: due (default, count from the due date) or completion (count from the day the task is completed; the time of day stays).", values: ["due", "completion"]), "monthDay": Schema.integer("Optional, only with frequency monthly: day of the month 1..31; short months use their last day (31 -> 28/29/30) without drifting.", min: 1, max: 31)]), "required": .strings(["frequency", "interval", "timeZone"])]),
            "reminders": Schema.stringArray("ISO 8601 reminder timestamps; replaces all reminders, maximum 100.", maxItems: 100)], required: ["taskID"]),
        Tool(name: "list_planned_tasks", scope: "tasks:read", description: "List open tasks like REST planning views, restricted to granted projects; default limit 50, maximum 200. Today uses UTC and includes overdue tasks first.", properties: ["view": Schema.string("View.", values: ["today", "upcoming", "up_next"]), "projectID": Schema.uuid("Optional project filter."), "limit": Schema.integer("Result limit.", min: 1, max: 200)], required: ["view"]),
        Tool(name: "list_schedule", scope: "tasks:read", description: "Calendar window like REST GET /v1/planning/schedule: cards whose planned start/duration overlaps [from, to) or whose due date lies inside, with plannedAt/plannedMinutes/plannedAllDay, dueAt, blocked, autoStart, jobState and conflicts. Restricted to granted projects; window at most 62 days, default and maximum limit 500.", properties: ["from": Schema.string("Window start, ISO 8601."), "to": Schema.string("Window end (exclusive), ISO 8601."), "projectID": Schema.uuid("Optional project filter (includes sub-projects)."), "limit": Schema.integer("Result limit.", min: 1, max: 500)], required: ["from", "to"]),
        Tool(name: "set_dependencies", scope: "tasks:write", description: "Replace blockers atomically (class B). Both sides must be granted; cycles fail. Empty array clears blockers.", properties: ["taskID": Schema.uuid("Blocked task."), "blockedBy": Schema.stringArray("Prerequisite task UUIDs; maximum 100.", maxItems: 100)], required: ["taskID", "blockedBy"]),
        Tool(name: "list_dependencies", scope: "tasks:read", description: "List visible prerequisite tasks; default limit 50, maximum 200.", properties: ["taskID": Schema.uuid("Blocked task."), "limit": Schema.integer("Result limit.", min: 1, max: 200)], required: ["taskID"]),
        Tool(name: "remove_dependency", scope: "tasks:write", description: "Remove one blocker (class B); both tasks must be granted.", properties: ["taskID": Schema.uuid("Blocked task."), "otherTaskID": Schema.uuid("Prerequisite task.")], required: ["taskID", "otherTaskID"]),
        Tool(name: "list_milestones", scope: "tasks:read", description: "List milestones with granted, readable member tasks; default limit 50, maximum 200 (also per milestone's tasks).", properties: ["projectID": Schema.uuid("Milestone project."), "limit": Schema.integer("Result limit.", min: 1, max: 200)], required: ["projectID"]),
        Tool(name: "create_milestone", scope: "tasks:write", description: "Create a milestone in a granted project (class A, edit role required).", properties: ["projectID": Schema.uuid("Project."), "title": Schema.string("Title, 1..200 characters.", maxLength: 200), "dueDate": Schema.string("Optional UTC date YYYY-MM-DD or ISO 8601 timestamp.")], required: ["projectID", "title"]),
        Tool(name: "assign_milestone", scope: "tasks:write", description: "Assign task to milestone of its project or an ancestor (class A); both projects must be granted and editable.", properties: ["taskID": Schema.uuid("Task."), "milestoneID": Schema.uuid("Milestone.")], required: ["taskID", "milestoneID"]),
        Tool(name: "unassign_milestone", scope: "tasks:write", description: "Remove a task from a granted milestone (class A, edit role required).", properties: ["taskID": Schema.uuid("Task."), "milestoneID": Schema.uuid("Milestone.")], required: ["taskID", "milestoneID"]),
        Tool(name: "update_milestone", scope: "tasks:write", description: "Rename or move a milestone (like REST PATCH /v1/planning/milestones/{id}); only sent keys change, assignments stay. Edit role, project must be granted. Without title and dueDate: invalid_milestone_patch.", properties: ["milestoneID": Schema.uuid("Milestone."), "title": Schema.string("New title, 1..200 characters.", maxLength: 200), "dueDate": Schema.nullable("string", "New date: UTC date YYYY-MM-DD (midnight) or ISO 8601 timestamp; null clears.")], required: ["milestoneID"]),
        Tool(name: "get_timeline", scope: "tasks:read", description: "Timeline like REST GET /v1/planning/timeline, restricted to granted projects: rows with start (startOn, else day of plannedAt) and end (day of dueAt, else end of the planned slot), progress, milestoneIDs, blocked, canEdit and conflicts (after_due, prerequisite_open, prerequisite_later with lateDays), edges of the page's cards, milestones and unscheduledCount. Window from..to (calendar dates, to exclusive) up to 400 days; days in timeZone (default UTC). An open bar (only startOn, no plannedAt and no dueAt, card not done) appears in every window from its start on. With unscheduled=true it lists instead exactly the cards unscheduledCount counts (open, no start, no end; like GET /v1/planning/timeline/unscheduled), from/to not needed. Selection: projectID (with sub-projects) or groupID (own project group) or neither (all granted projects).", properties: ["from": Schema.string("Window start YYYY-MM-DD."), "to": Schema.string("Window end YYYY-MM-DD (exclusive)."), "timeZone": Schema.string("IANA zone for calendar days, default UTC."), "projectID": Schema.uuid("Optional project (includes sub-projects)."), "groupID": Schema.uuid("Optional own project group (not with projectID)."), "limit": Schema.integer("Page size, default 200.", min: 1, max: 500), "cursor": Schema.string("nextCursor of the previous page."), "unscheduled": Schema.boolean("List the cards without any date instead of the window.")], required: []),
        Tool(name: "delete_milestone", scope: "tasks:write", description: "Delete milestone (class C); tasks remain." + confirmationNote, properties: ["milestoneID": Schema.uuid("Milestone.")], required: ["milestoneID"])
    ]

    func callPlanning(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let service = PlanningService(user: user, db: db)
        @Sendable func grantedTask(_ id: UUID, on db: any Database, role: ProjectRole = .read) async throws -> TodoTask {
            // Grant first: a forbidden role must never disclose an out-of-grant object.
            guard let t = try await TodoTask.find(id, on: db), grant.effectiveProjects.contains(t.projectID) else { throw Abort(.notFound) }
            return try await PlanningService(user: user, db: db).task(id, role: role)
        }
        @Sendable func grantedMilestone(_ id: UUID, on db: any Database, role: ProjectRole = .read) async throws -> PlanningMilestone {
            guard let m = try await PlanningMilestone.find(id, on: db), grant.effectiveProjects.contains(m.projectID) else { throw Abort(.notFound) }
            return try await PlanningService(user: user, db: db).milestone(id, role: role)
        }
        func limit() throws -> Int {
            let n = try intArgument(a["limit"], reason: "invalid_limit") ?? 50
            guard (1...200).contains(n) else { throw Abort(.badRequest, reason: "invalid_limit") }; return n
        }
        switch name {
        case "get_task_planning":
            let id = try uuid(a["taskID"]), t = try await grantedTask(id, on: db)
            let planning = try await TaskPlanning.find(id, on: db)
            return try .encoded(PlanningTaskDTO(t, planning))
        case "update_task_planning":
            let id = try uuid(a["taskID"])
            let version = try intArgument(a["version"], reason: "invalid_version")
            guard version == nil || version! >= 0 else { throw Abort(.badRequest, reason: "invalid_version") }
            return try await db.transaction { tx in
                let s = PlanningService(user: user, db: tx)
                try await s.lock()
                _ = try await grantedTask(id, on: tx, role: .edit)
                let p = try await TaskPlanning.find(id, on: tx)
                let data = try planningPatch(a, current: p)
                return try .encoded(await s.put(id, data: data, expectedVersion: version, integrationGrant: grant.requireID()))
            }
        case "list_schedule":
            guard let from = try planningDate(a["from"]), let to = try planningDate(a["to"]) else { throw Abort(.badRequest, reason: "invalid_window") }
            let pid = a["projectID"].isNull ? nil : try uuid(a["projectID"])
            if let pid { _ = try await project(pid, user: user, grant: grant, db: db) }
            let count = try intArgument(a["limit"], reason: "invalid_limit")
            return try .encoded(await service.scheduleWindow(from: from, to: to, projectID: pid, limit: count, allowedProjects: Set(grant.effectiveProjects)))
        case "list_planned_tasks":
            let view = try requiredString(a, "view"), count = try limit()
            guard ["today", "upcoming", "up_next"].contains(view) else { throw Abort(.badRequest, reason: "invalid_view") }
            let pid = a["projectID"].isNull ? nil : try uuid(a["projectID"])
            if let pid { _ = try await project(pid, user: user, grant: grant, db: db) }
            let tasks = try await service.plannedTasks(mode: view == "up_next" ? "up-next" : view)
            return try .encoded(Array(tasks.filter { grant.effectiveProjects.contains($0.task.projectID) && (pid == nil || $0.task.projectID == pid) }.prefix(count)))
        case "set_dependencies", "remove_dependency":
            let id = try uuid(a["taskID"])
            let ids: [UUID]
            if name == "remove_dependency" { ids = [try uuid(a["otherTaskID"])] }
            else {
                guard case .array(let values) = a["blockedBy"], values.count <= 100 else { throw Abort(.badRequest, reason: "invalid_dependencies") }
                ids = try values.map(uuid)
                guard Set(ids).count == ids.count else { throw Abort(.badRequest, reason: "invalid_dependencies") }
            }
            try await db.transaction { tx in
                let s = PlanningService(user: user, db: tx)
                try await s.lock(); _ = try await grantedTask(id, on: tx, role: .edit)
                for other in ids { _ = try await grantedTask(other, on: tx) }
                if name == "remove_dependency" { try await s.removeDependency(id, prerequisite: ids[0]) }
                else {
                    let existing = try await PlanningDependency.query(on: tx).filter(\.$taskID == id).all()
                    // Replacing must not silently remove an edge outside this connection's grant.
                    for edge in existing { _ = try await grantedTask(edge.prerequisiteID, on: tx) }
                    try await s.setDependencies(id, blockedBy: ids)
                }
            }
            return .object(["ok": .bool(true), "effect": .string(name == "set_dependencies" ? "Blockers replaced." : "Blocker removed.")])
        case "list_dependencies":
            let id = try uuid(a["taskID"]), count = try limit()
            _ = try await grantedTask(id, on: db)
            var result: [TaskDTO] = []
            for t in try await service.dependencies(id) where grant.effectiveProjects.contains(t.projectID) {
                if result.count < count { result.append(try TaskDTO(t)) }
            }
            return try .encoded(result)
        case "create_milestone":
            let pid = try uuid(a["projectID"]), title = try requiredString(a, "title")
            return try await db.transaction { tx in
                try await lockSharingGraph(on: tx)
                _ = try await project(pid, user: user, grant: grant, db: tx, role: .edit)
                return try .encoded(await PlanningService(user: user, db: tx).createMilestone(projectID: pid, title: title, dueAt: planningDate(a["dueDate"], dateOnly: true)))
            }
        case "list_milestones":
            let pid = try uuid(a["projectID"]), count = try limit()
            _ = try await project(pid, user: user, grant: grant, db: db)
            return try .encoded(await service.milestones(pid, allowedProjects: Set(grant.effectiveProjects), limit: count))
        case "assign_milestone", "unassign_milestone":
            let id = try uuid(a["taskID"]), mid = try uuid(a["milestoneID"])
            try await db.transaction { tx in
                let s = PlanningService(user: user, db: tx)
                try await s.lock()
                _ = try await grantedTask(id, on: tx, role: .edit); _ = try await grantedMilestone(mid, on: tx, role: .edit)
                try await s.milestoneMembership(mid, taskID: id, remove: name == "unassign_milestone")
            }
            return .object(["ok": .bool(true)])
        case "update_milestone":
            let id = try uuid(a["milestoneID"])
            guard case .object(let fields) = a else { throw Abort(.badRequest) }
            var patch = PlanningMilestonePatch()
            if fields["title"] != nil {
                guard let title = a["title"].string else { throw Abort(.badRequest, reason: "invalid_title") }
                patch.title = title; patch.hasTitle = true
            }
            if fields["dueDate"] != nil { patch.dueAt = try planningDate(a["dueDate"], dateOnly: true); patch.hasDueAt = true }
            let body = patch
            return try await db.transaction { tx in
                _ = try await grantedMilestone(id, on: tx, role: .edit)
                return try .encoded(await PlanningService(user: user, db: tx).updateMilestone(id, patch: body))
            }
        case "get_timeline":
            func optionalUUID(_ key: String) throws -> UUID? { a[key].isNull ? nil : try uuid(a[key]) }
            func optionalString(_ key: String) throws -> String? {
                if a[key].isNull { return nil }
                guard let text = a[key].string else { throw Abort(.badRequest, reason: "invalid_\(key)") }
                return text
            }
            let count = try intArgument(a["limit"], reason: "invalid_limit")
            let allowed = Set(grant.effectiveProjects)
            if case .bool(true) = a["unscheduled"] {
                return try .encoded(await service.timelineUnscheduled(projectID: optionalUUID("projectID"), groupID: optionalUUID("groupID"),
                                                                     limit: count, cursor: optionalString("cursor"), allowedProjects: allowed))
            }
            guard let from = try optionalString("from"), let to = try optionalString("to") else { throw Abort(.badRequest, reason: "invalid_window") }
            return try .encoded(await service.timeline(TimelineQuery(from: from, to: to, timeZone: optionalString("timeZone") ?? "UTC",
                projectID: optionalUUID("projectID"), groupID: optionalUUID("groupID"), limit: count, cursor: optionalString("cursor"), allowedProjects: allowed)))
        case "delete_milestone":
            let id = try uuid(a["milestoneID"])
            _ = try await grantedMilestone(id, on: db, role: .edit)
            let label = try await OAuthClient.find(grant.clientID, on: db)?.name
            let r = try await ActionRequestService.create(tool: name, args: ["milestoneID": id.uuidString], user: user, grant: grant, label: label, on: db)
            throw ConfirmationRequired(requestID: try r.requireID())
        default: throw Abort(.badRequest, reason: "unknown_tool")
        }
    }

    private func planningDate(_ value: JSONValue, dateOnly: Bool = false) throws -> Date? {
        if value.isNull { return nil }
        guard let text = value.string else { throw Abort(.badRequest, reason: "invalid_date") }
        if dateOnly, text.count == 10 { return try planningDay(text, time: "00:00") }
        let formatter = ISO8601DateFormatter()
        if let date = formatter.date(from: text) { return date }
        formatter.formatOptions.insert(.withFractionalSeconds)
        guard let date = formatter.date(from: text) else { throw Abort(.badRequest, reason: "invalid_date") }; return date
    }

    private func planningDay(_ day: String, time: String) throws -> Date {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(secondsFromGMT: 0)
        f.calendar = Calendar(identifier: .gregorian); f.dateFormat = "yyyy-MM-dd HH:mm"; f.isLenient = false
        let text = day + " " + time
        guard day.count == 10, time.count == 5, let date = f.date(from: text), f.string(from: date) == text else { throw Abort(.badRequest, reason: "invalid_date") }
        return date
    }

    /// `null` or absent means "not set"; anything but an array of whole numbers is `invalid_recurrence` (range and uniqueness: `validate`).
    private func recurrenceWeekdays(_ value: JSONValue) throws -> [Int]? {
        if value.isNull { return nil }
        guard case .array(let items) = value else { throw Abort(.badRequest, reason: "invalid_recurrence") }
        return try items.map { item in
            guard let day = try intArgument(item, reason: "invalid_recurrence") else { throw Abort(.badRequest, reason: "invalid_recurrence") }
            return day
        }
    }

    private func recurrenceBasis(_ value: JSONValue) throws -> String? {
        if value.isNull { return nil }
        guard let text = value.string else { throw Abort(.badRequest, reason: "invalid_recurrence") }
        return text
    }

    private func planningPatch(_ a: JSONValue, current p: TaskPlanning?) throws -> PlanningData {
        guard case .object(let fields) = a else { throw Abort(.badRequest) }
        var data = PlanningData(dueAt: p?.dueAt, plannedAt: p?.plannedAt, plannedMinutes: p?.plannedMinutes, plannedAllDay: p?.plannedAllDay, priority: p?.priority ?? 0, recurrence: p?.recurrence, reminders: p?.reminders ?? [])
        if fields["dueAt"] != nil {
            guard fields["dueDate"] == nil, fields["dueTime"] == nil else { throw Abort(.badRequest, reason: "invalid_date") }
            data.dueAt = try planningDate(a["dueAt"])
        }
        if fields["dueDate"] != nil || fields["dueTime"] != nil {
            if fields["dueDate"] != nil && a["dueDate"].isNull {
                guard a["dueTime"].isNull else { throw Abort(.badRequest, reason: "invalid_date") }
                data.dueAt = nil
            } else {
                let day: String
                if fields["dueDate"] != nil { day = try requiredString(a, "dueDate") }
                else if let due = data.dueAt { day = String(ISO8601DateFormatter().string(from: due).prefix(10)) }
                else { throw Abort(.badRequest, reason: "invalid_date") }
                data.dueAt = try planningDay(day, time: a["dueTime"].isNull ? "00:00" : requiredString(a, "dueTime"))
            }
        }
        // Auto start is a human decision on the card (session only), never settable by an agent.
        if fields["autoStart"] != nil || fields["autoStartedAt"] != nil { throw Abort(.badRequest, reason: "invalid_arguments") }
        if fields["plannedAt"] != nil {
            data.plannedAt = try planningDate(a["plannedAt"])
            if data.plannedAt == nil && fields["plannedAllDay"] == nil { data.plannedAllDay = false }
        }
        if fields["plannedMinutes"] != nil {
            if a["plannedMinutes"].isNull { data.plannedMinutes = nil; data.clearsPlannedMinutes = true }
            else {
                guard let n = try intArgument(a["plannedMinutes"], reason: "invalid_planned_minutes") else { throw Abort(.badRequest, reason: "invalid_planned_minutes") }
                data.plannedMinutes = n
            }
        }
        if fields["startOn"] != nil {
            if a["startOn"].isNull { data.startOn = nil }
            else {
                guard let day = a["startOn"].string, CalendarDay(day) != nil else { throw Abort(.badRequest, reason: "invalid_start_on") }
                data.startOn = day
            }
            data.hasStartOn = true
        }
        if fields["plannedAllDay"] != nil {
            guard case .bool(let flag) = a["plannedAllDay"] else { throw Abort(.badRequest, reason: "invalid_planned_all_day") }
            data.plannedAllDay = flag
        }
        if fields["priority"] != nil {
            guard let n = try intArgument(a["priority"], reason: "invalid_priority") else { throw Abort(.badRequest, reason: "invalid_priority") }; data.priority = n
        }
        if fields["recurrence"] != nil {
            if a["recurrence"].isNull { data.recurrence = nil }
            else {
                let r = a["recurrence"]
                guard case .object(let object) = r, Set(object.keys).isSubset(of: ["frequency", "interval", "timeZone", "until", "weekdays", "basis", "monthDay"]),
                      let interval = try intArgument(r["interval"], reason: "invalid_recurrence") else { throw Abort(.badRequest, reason: "invalid_recurrence") }
                data.recurrence = RecurrenceRule(frequency: try requiredString(r, "frequency"), interval: interval, timeZone: try requiredString(r, "timeZone"), until: try planningDate(r["until"]),
                                                 weekdays: try recurrenceWeekdays(r["weekdays"]), basis: try recurrenceBasis(r["basis"]), monthDay: try intArgument(r["monthDay"], reason: "invalid_recurrence"))
            }
        }
        if fields["reminders"] != nil {
            guard case .array(let values) = a["reminders"], values.count <= 100 else { throw Abort(.badRequest, reason: "invalid_reminders") }
            data.reminders = try values.map { guard let date = try planningDate($0) else { throw Abort(.badRequest, reason: "invalid_reminders") }; return date }
        }
        try data.validate(); return data
    }
}

extension ConfirmableActions {
    static let deleteMilestone = ConfirmableAction(tool: "delete_milestone", describe: { args, user, db in
        guard let raw = args["milestoneID"], let id = UUID(uuidString: raw) else { throw Abort(.badRequest, reason: "invalid_id") }
        let m = try await PlanningService(user: user, db: db).milestone(id, role: .edit)
        var projects: Set<UUID> = [m.projectID]
        let links = try await PlanningMilestoneTask.query(on: db).filter(\.$milestoneID == id).all()
        for link in links {
            let task = try await PlanningService(user: user, db: db).task(link.taskID)
            projects.insert(task.projectID)
        }
        return .init(summary: "Meilenstein „\(m.title)“ löschen (Aufgaben bleiben erhalten)", impact: ActionImpact(targetType: "milestone", targetID: id, targetName: m.title, tasks: links.count, destructive: true), projectIDs: projects)
    }, execute: { args, user, db in
        guard let raw = args["milestoneID"], let id = UUID(uuidString: raw) else { throw Abort(.badRequest, reason: "invalid_id") }
        try await PlanningService(user: user, db: db).deleteMilestone(id)
        return "deleted"
    })
}
