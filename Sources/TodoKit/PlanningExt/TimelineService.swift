import Fluent
import Vapor

/// A floating calendar date (`YYYY-MM-DD`, proleptic Gregorian), used for `start_on` and the timeline.
///
/// Time zone rule (UX step 7): a date without a time belongs to no time zone and is stored and sent as text. To compare it
/// with an instant (`dueAt`, `plannedAt`), the instant is mapped to its calendar day in the caller's `timeZone` (IANA,
/// default UTC); never the other way round. Day differences ("days late") are whole calendar days.
struct CalendarDay: Hashable, Comparable, Sendable {
    /// Days since 1970-01-01.
    let ordinal: Int

    private static let utc: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "UTC")!
        return c
    }()

    init(ordinal: Int) { self.ordinal = ordinal }

    /// Strict `YYYY-MM-DD`; impossible dates such as 2027-02-30 are nil.
    init?(_ text: String) {
        let chars = Array(text.utf8)
        guard chars.count == 10, chars[4] == UInt8(ascii: "-"), chars[7] == UInt8(ascii: "-"),
              let year = Int(text.prefix(4)), let month = Int(text.dropFirst(5).prefix(2)), let day = Int(text.suffix(2)),
              text.allSatisfy({ $0 == "-" || ("0"..."9").contains($0) }), year >= 1,
              let date = Self.utc.date(from: DateComponents(year: year, month: month, day: day)) else { return nil }
        self.init(ordinal: Int((date.timeIntervalSince1970 / 86400).rounded(.down)))
        guard self.text == text else { return nil }
    }

    /// The calendar day of `date` in `zone`.
    init(_ date: Date, in zone: TimeZone) {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        let midnight = Self.utc.date(from: DateComponents(year: parts.year, month: parts.month, day: parts.day))!
        self.init(ordinal: Int((midnight.timeIntervalSince1970 / 86400).rounded(.down)))
    }

    var text: String {
        let parts = Self.utc.dateComponents([.year, .month, .day], from: Date(timeIntervalSince1970: Double(ordinal) * 86400))
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    func adding(days: Int) -> CalendarDay { CalendarDay(ordinal: ordinal + days) }

    static func < (a: CalendarDay, b: CalendarDay) -> Bool { a.ordinal < b.ordinal }
}

enum TimelineRules {
    /// About 13 months, enough for a year view with margins.
    static let maxWindowDays = 400
    static let defaultLimit = 200
    static let maxLimit = 500
}

/// `after_due` (start after the due day), `prerequisite_open` (a visible prerequisite is not done) and
/// `prerequisite_later` (a visible open prerequisite ends on or after this card's start day; end → start without buffer).
/// `lateDays`: by how many days the start would have to move (or the due date for `after_due`).
struct TimelineConflictDTO: Content, Equatable {
    var kind: String
    var lateDays: Int?
    var prerequisiteID: UUID?
}

struct TimelineRowDTO: Content {
    var taskID: UUID
    var projectID: UUID
    var title: String
    var status: String
    var version: Int
    var startOn: String?
    var plannedAt: Date?
    var plannedMinutes: Int?
    var plannedAllDay: Bool
    var dueAt: Date?
    /// Effective bar start day: `startOn`, else the day of `plannedAt`. Omitted when there is none (due date only: a point).
    var start: String?
    /// Effective bar end day: the day of `dueAt`, else the day the planned slot ends. Omitted for an open bar (start only).
    var end: String?
    /// Day the real work began, read from the card's history; only finished and running cards. Omitted when unknown.
    var workStart: String?
    /// Day the real work ended (done, or handed over for review). Omitted while the card is still in progress.
    var workEnd: String?
    var progress: ProgressDTO
    /// Milestones of this card inside the selection, earliest due date first (the first one groups the row).
    var milestoneIDs: [UUID]
    /// Any open prerequisite, visible or not.
    var blocked: Bool
    var canEdit: Bool
    var conflicts: [TimelineConflictDTO]
}

struct TimelineMilestoneDTO: Content {
    var id: UUID
    var projectID: UUID
    var title: String
    var dueAt: Date?
    /// Visible member cards inside the selection (also those outside the window or page).
    var taskIDs: [UUID]
    /// Edit role on the milestone's project: rename, move, assign (read-only viewers get no handles).
    var canEdit: Bool
}

/// Real working time of one card; `end == nil` means it is still being worked on.
struct TimelineWorkSpan: Equatable {
    var start: Date
    var end: Date?
}

/// One card of "Ohne Termin": open, neither a start (`startOn`, `plannedAt`) nor an end (`dueAt`), and no work bar.
struct TimelineUnscheduledDTO: Content {
    var taskID: UUID
    var projectID: UUID
    var title: String
    var status: String
    var version: Int
    var priority: Int
    var canEdit: Bool
}

struct TimelineUnscheduledResponse: Content {
    var items: [TimelineUnscheduledDTO]
    /// Same number as `unscheduledCount` of the timeline for the same selection.
    var total: Int
    var nextCursor: String?
}

struct TimelineResponse: Content {
    var from: String
    var to: String
    var timeZone: String
    var rows: [TimelineRowDTO]
    /// Only edges whose dependent card is a row of this page and whose prerequisite is visible.
    var edges: [PlanningDependencyEdgeDTO]
    var milestones: [TimelineMilestoneDTO]
    /// Open cards of the selection without any date ("Ohne Termin").
    var unscheduledCount: Int
    /// Pass as `cursor` for the next page; omitted on the last page.
    var nextCursor: String?
}

struct TimelineQuery {
    var from: String
    var to: String
    var timeZone: String = "UTC"
    var projectID: UUID?
    var groupID: UUID?
    var limit: Int?
    var cursor: String?
    /// OAuth grant (MCP); nil for sessions.
    var allowedProjects: Set<UUID>? = nil
}

extension PlanningService {
    private static func page(_ limit: Int?, _ cursor: String?) throws -> (limit: Int, offset: Int) {
        let limit = limit ?? TimelineRules.defaultLimit
        guard (1...TimelineRules.maxLimit).contains(limit) else { throw Abort(.badRequest, reason: "invalid_limit") }
        guard let cursor else { return (limit, 0) }
        guard let n = Int(cursor), n >= 0 else { throw Abort(.badRequest, reason: "invalid_cursor") }
        return (limit, n)
    }

    /// The selected projects (validated, readable, inside the grant) and the read scope; counts against the rate limit.
    private func timelineSelection(projectID: UUID?, groupID: UUID?, allowedProjects: Set<UUID>?) async throws -> (ReadScope, Set<UUID>) {
        guard projectID == nil || groupID == nil else { throw Abort(.badRequest, reason: "invalid_scope") }
        if let projectID {
            if let allowedProjects, !allowedProjects.contains(projectID) { throw Abort(.notFound) }
            _ = try await access.project(projectID)
        }
        let me = try user.requireID()
        var groupMembers: Set<UUID>?
        if let groupID {
            guard let group = try await ProjectGroup.find(groupID, on: db), group.userID == me else { throw Abort(.notFound) }
            groupMembers = Set(try await ProjectGroupMember.query(on: db).filter(\.$groupID == groupID).all().map(\.projectID))
        }
        guard try await IdentityRateLimit.take(scope: "timeline", subject: me.uuidString, limit: 120, window: 60, on: db) else {
            throw Abort(.tooManyRequests, reason: "rate_limited")
        }
        var scope = try await readScope()
        var selected = Set<UUID>()
        if let projectID {
            for id in scope.snapshot.projects.keys where scope.isSelfOrDescendant(id, of: projectID) { selected.insert(id) }
        } else if let groupMembers {
            selected = groupMembers
        } else {
            selected = Set(scope.snapshot.projects.keys)
        }
        if let allowedProjects { selected.formIntersection(allowedProjects) }
        selected = try selected.filter { try scope.canRead($0) }
        return (scope, selected)
    }

    /// Working time from the history, computed on read so that it also covers old cards: from the first claim to the last
    /// status change. A card set to `in_progress` by hand (never claimed) runs since that change. Open cards (also released
    /// ones) and finished cards that nobody claimed get no span: nothing is invented.
    private func workSpans(_ tasks: [TodoTask]) async throws -> [UUID: TimelineWorkSpan] {
        let worked = tasks.filter { $0.status != "open" }
        var claimed: [UUID: Date] = [:], changed: [UUID: Date] = [:]
        for chunk in worked.compactMap(\.id).chunked(into: 500) {
            let events = try await ActivityEvent.query(on: db).filter(\.$taskID ~~ chunk)
                .filter(\.$kind ~~ ["task.claimed", "task.status_changed"]).all()
            for e in events {
                guard let at = e.createdAt else { continue }
                if e.kind == "task.claimed" { claimed[e.taskID] = min(claimed[e.taskID] ?? at, at) }
                else { changed[e.taskID] = max(changed[e.taskID] ?? at, at) }
            }
        }
        var spans: [UUID: TimelineWorkSpan] = [:]
        for t in worked {
            guard let id = t.id else { continue }
            if t.status == "in_progress" {
                if let start = claimed[id] ?? changed[id] { spans[id] = TimelineWorkSpan(start: start) }
            } else if let start = claimed[id], let end = changed[id] {
                // A claim can be stored a moment after the status change it caused.
                spans[id] = TimelineWorkSpan(start: start, end: max(start, end))
            }
        }
        return spans
    }

    /// GET /v1/planning/timeline/unscheduled: exactly the cards `unscheduledCount` counts (open, no start, no end) for the
    /// same selection rules; priority descending, then id; paged like the timeline.
    func timelineUnscheduled(projectID: UUID?, groupID: UUID?, limit: Int?, cursor: String?, allowedProjects: Set<UUID>? = nil) async throws -> TimelineUnscheduledResponse {
        let (limit, offset) = try Self.page(limit, cursor)
        var (scope, selected) = try await timelineSelection(projectID: projectID, groupID: groupID, allowedProjects: allowedProjects)
        var tasks: [TodoTask] = []
        for chunk in Array(selected).chunked(into: 500) { tasks += try await TodoTask.query(on: db).filter(\.$projectID ~~ chunk).filter(\.$status != "done").all() }
        var plans: [UUID: TaskPlanning] = [:]
        for chunk in tasks.compactMap(\.id).chunked(into: 500) { for p in try await TaskPlanning.query(on: db).filter(\.$id ~~ chunk).all() { if let id = p.id { plans[id] = p } } }
        let work = try await workSpans(tasks)
        var items: [TimelineUnscheduledDTO] = []
        for t in tasks {
            guard let id = t.id else { continue }
            let p = plans[id]
            if p?.startOn != nil || p?.plannedAt != nil || p?.dueAt != nil || work[id] != nil { continue }
            items.append(TimelineUnscheduledDTO(taskID: id, projectID: t.projectID, title: t.title, status: t.status, version: t.version,
                                                priority: p?.priority ?? 0, canEdit: try scope.canEdit(t.projectID)))
        }
        items.sort { $0.priority != $1.priority ? $0.priority > $1.priority : $0.taskID.uuidString < $1.taskID.uuidString }
        let page = Array(items.dropFirst(offset).prefix(limit))
        let next = offset + page.count < items.count ? String(offset + page.count) : nil
        return TimelineUnscheduledResponse(items: page, total: items.count, nextCursor: next)
    }

    /// GET /v1/planning/timeline. Selection: one project with its sub-projects, one own project group (exactly its member
    /// projects) or, without both, every readable project. Rows are cards whose bar [start, end] touches the window
    /// [from, to); a constant number of queries per page (batched), dependency edges only for the page's cards.
    func timeline(_ q: TimelineQuery) async throws -> TimelineResponse {
        guard let from = CalendarDay(q.from), let to = CalendarDay(q.to), from < to else { throw Abort(.badRequest, reason: "invalid_window") }
        guard to.ordinal - from.ordinal <= TimelineRules.maxWindowDays else { throw Abort(.badRequest, reason: "window_too_large") }
        guard let zone = TimeZone(identifier: q.timeZone) else { throw Abort(.badRequest, reason: "invalid_time_zone") }
        let (limit, offset) = try Self.page(q.limit, q.cursor)
        var (scope, selected) = try await timelineSelection(projectID: q.projectID, groupID: q.groupID, allowedProjects: q.allowedProjects)

        var tasks: [TodoTask] = []
        for chunk in Array(selected).chunked(into: 500) { tasks += try await TodoTask.query(on: db).filter(\.$projectID ~~ chunk).all() }
        let taskIDs = tasks.compactMap(\.id)
        var plans: [UUID: TaskPlanning] = [:]
        for chunk in taskIDs.chunked(into: 500) { for p in try await TaskPlanning.query(on: db).filter(\.$id ~~ chunk).all() { if let id = p.id { plans[id] = p } } }

        func bar(_ p: TaskPlanning?) -> (start: CalendarDay?, end: CalendarDay?) {
            guard let p else { return (nil, nil) }
            let start = p.startOn.flatMap(CalendarDay.init) ?? p.plannedAt.map { CalendarDay($0, in: zone) }
            var end = p.dueAt.map { CalendarDay($0, in: zone) }
            if end == nil, let s = p.plannedAt {
                // A slot ending exactly at midnight still belongs to the previous day.
                let finish = p.plannedAllDay ? s : s.addingTimeInterval(max(0, Double(p.plannedMinutes ?? ScheduleRules.defaultMinutes) * 60 - 1))
                end = CalendarDay(finish, in: zone)
            }
            return (start, end)
        }

        let work = try await workSpans(tasks)
        let today = CalendarDay(Date(), in: zone)
        var unscheduled = 0
        var inWindow: [(task: TodoTask, low: CalendarDay, start: CalendarDay?, end: CalendarDay?, workStart: CalendarDay?, workEnd: CalendarDay?)] = []
        for t in tasks {
            guard let id = t.id else { continue }
            let (start, end) = bar(plans[id])
            let low: CalendarDay, high: CalendarDay
            var workStart: CalendarDay?, workEnd: CalendarDay?
            if let span = work[id] {
                // The real work is what gets drawn. A running card reaches today, or its due day when that is later.
                let first = CalendarDay(span.start, in: zone)
                workStart = first
                workEnd = span.end.map { CalendarDay($0, in: zone) }
                low = first
                high = workEnd ?? max(today, end ?? today, first)
            } else {
                guard let anyDay = start ?? end else {
                    if t.status != "done" { unscheduled += 1 }
                    continue
                }
                low = min(start ?? anyDay, end ?? anyDay)
                // An open bar (start only) of an open card runs on until today and beyond: it touches every later window.
                // A done card's open bar ends on its start day.
                high = (end == nil && t.status != "done") ? CalendarDay(ordinal: Int.max) : max(start ?? anyDay, end ?? anyDay)
            }
            if low < to && high >= from { inWindow.append((t, low, start, end, workStart, workEnd)) }
        }
        inWindow.sort { $0.low != $1.low ? $0.low < $1.low : ($0.task.id?.uuidString ?? "") < ($1.task.id?.uuidString ?? "") }
        let page = Array(inWindow.dropFirst(offset).prefix(limit))
        let nextCursor = offset + page.count < inWindow.count ? String(offset + page.count) : nil
        let pageIDs = page.compactMap(\.task.id)

        // Dependencies of the page's cards only.
        var edges: [PlanningDependency] = []
        for chunk in pageIDs.chunked(into: 500) { edges += try await PlanningDependency.query(on: db).filter(\.$taskID ~~ chunk).all() }
        edges.sort { ($0.id?.uuidString ?? "") < ($1.id?.uuidString ?? "") }
        let prerequisiteIDs = Array(Set(edges.map(\.prerequisiteID)))
        var prerequisites: [UUID: TodoTask] = [:], prerequisitePlans: [UUID: TaskPlanning] = [:]
        for chunk in prerequisiteIDs.chunked(into: 500) {
            for t in try await TodoTask.query(on: db).filter(\.$id ~~ chunk).all() { if let id = t.id { prerequisites[id] = t } }
            for p in try await TaskPlanning.query(on: db).filter(\.$id ~~ chunk).all() { if let id = p.id { prerequisitePlans[id] = p } }
        }

        // Progress, batched like the command center (status, subtasks, criteria, newest agent percentage).
        let children = try await WorkflowService.children(of: pageIDs, on: db)
        var criteria: [UUID: [AcceptanceCriterion]] = [:]
        var latestPercent: [UUID: Int] = [:]
        for chunk in pageIDs.chunked(into: 500) {
            for c in try await AcceptanceCriterion.query(on: db).filter(\.$taskID ~~ chunk).all() { criteria[c.taskID, default: []].append(c) }
            let notes = try await TaskProgressNote.query(on: db).filter(\.$taskID ~~ chunk).filter(\.$percent != nil)
                .sort(\.$createdAt, .descending).sort(\.$id, .descending).all()
            for n in notes where latestPercent[n.taskID] == nil { latestPercent[n.taskID] = n.percent }
        }

        // Milestones of the selected projects with their visible members inside the selection.
        var milestones: [PlanningMilestone] = []
        for chunk in Array(selected).chunked(into: 500) { milestones += try await PlanningMilestone.query(on: db).filter(\.$projectID ~~ chunk).all() }
        milestones.sort { a, b in
            if a.dueAt != b.dueAt { return (a.dueAt ?? .distantFuture) < (b.dueAt ?? .distantFuture) }
            return (a.id?.uuidString ?? "") < (b.id?.uuidString ?? "")
        }
        var links: [PlanningMilestoneTask] = []
        for chunk in milestones.compactMap(\.id).chunked(into: 500) { links += try await PlanningMilestoneTask.query(on: db).filter(\.$milestoneID ~~ chunk).all() }
        let selectedTasks = Set(taskIDs)
        var members: [UUID: Set<UUID>] = [:]
        for l in links where selectedTasks.contains(l.taskID) { members[l.milestoneID, default: []].insert(l.taskID) }
        let milestoneDTOs = try milestones.map { m in
            let id = try m.requireID()
            return TimelineMilestoneDTO(id: id, projectID: m.projectID, title: m.title, dueAt: m.dueAt,
                                        taskIDs: (members[id] ?? []).sorted { $0.uuidString < $1.uuidString },
                                        canEdit: try scope.canEdit(m.projectID))
        }

        var rows: [TimelineRowDTO] = []
        var visibleEdges: [PlanningDependencyEdgeDTO] = []
        for item in page {
            let t = item.task, id = try t.requireID(), p = plans[id]
            var conflicts: [TimelineConflictDTO] = []
            // after_due: the start lies after the bar's end (the due day, else the day the planned slot ends).
            if let start = item.start, let end = item.end, start > end {
                conflicts.append(TimelineConflictDTO(kind: "after_due", lateDays: start.ordinal - end.ordinal))
            }
            var blocked = false
            for edge in edges where edge.taskID == id {
                guard let pre = prerequisites[edge.prerequisiteID] else { continue }
                let open = pre.status != "done"
                if open { blocked = true }
                // Hidden prerequisites block but never appear (no id, no edge, no conflict).
                guard try scope.canRead(pre.projectID) else { continue }
                visibleEdges.append(PlanningDependencyEdgeDTO(taskID: id, prerequisiteID: edge.prerequisiteID))
                guard open else { continue }
                conflicts.append(TimelineConflictDTO(kind: "prerequisite_open", prerequisiteID: edge.prerequisiteID))
                let preBar = bar(prerequisitePlans[edge.prerequisiteID])
                // A point (due only) counts from its due day.
                if let start = item.start ?? item.end, let preEnd = preBar.end ?? preBar.start, preEnd >= start {
                    conflicts.append(TimelineConflictDTO(kind: "prerequisite_later", lateDays: preEnd.ordinal - start.ordinal + 1, prerequisiteID: edge.prerequisiteID))
                }
            }
            let progress = ProgressCalc.compute(task: t, children: children[id] ?? [], criteria: criteria[id] ?? [], latestPercent: latestPercent[id])
            rows.append(TimelineRowDTO(
                taskID: id, projectID: t.projectID, title: t.title, status: t.status, version: t.version,
                startOn: p?.startOn, plannedAt: p?.plannedAt, plannedMinutes: p?.plannedMinutes, plannedAllDay: p?.plannedAllDay ?? false,
                dueAt: p?.dueAt, start: item.start?.text, end: item.end?.text,
                workStart: item.workStart?.text, workEnd: item.workEnd?.text, progress: progress,
                milestoneIDs: milestoneDTOs.filter { $0.taskIDs.contains(id) }.map(\.id),
                blocked: blocked, canEdit: try scope.canEdit(t.projectID), conflicts: conflicts))
        }
        return TimelineResponse(from: from.text, to: to.text, timeZone: q.timeZone, rows: rows, edges: visibleEdges,
                                milestones: milestoneDTOs, unscheduledCount: unscheduled, nextCursor: nextCursor)
    }

    /// PATCH /v1/planning/milestones/{id}: only sent keys change; `dueAt: null` clears the date. Edit role on its project.
    func updateMilestone(_ id: UUID, patch: PlanningMilestonePatch) async throws -> PlanningMilestone {
        guard patch.hasTitle || patch.hasDueAt else { throw Abort(.badRequest, reason: "invalid_milestone_patch") }
        let m = try await milestone(id, role: .edit)
        if patch.hasTitle {
            m.title = try boundedText(patch.title ?? "", reason: "invalid_title")
        }
        if patch.hasDueAt { m.dueAt = patch.dueAt }
        try await m.save(on: db)
        return m
    }
}

struct PlanningMilestonePatch: Content {
    var title: String?
    var dueAt: Date?
    var hasTitle = false, hasDueAt = false

    private enum CodingKeys: String, CodingKey { case title, dueAt }

    init(title: String?? = nil, dueAt: Date?? = nil) {
        if let title { hasTitle = true; self.title = title }
        if let dueAt { hasDueAt = true; self.dueAt = dueAt }
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        hasTitle = c.contains(.title); title = try c.decodeIfPresent(String.self, forKey: .title)
        hasDueAt = c.contains(.dueAt); dueAt = try c.decodeIfPresent(Date.self, forKey: .dueAt)
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        if hasTitle { try c.encode(title, forKey: .title) }
        if hasDueAt { try c.encode(dueAt, forKey: .dueAt) }
    }
}
