import Fluent
import Vapor

// MARK: - DTOs

/// Numbers of the start page widgets (card 6D4BB1C9), part of the command center so that REST and MCP answer the same.
struct DashboardSummary: Content {
    struct Task: Content {
        let taskID: UUID
        let title: String
        let projectID: UUID
        let projectName: String
        let dueAt: Date?
        let overdue: Bool
        let inProgress: Bool
    }
    struct ProjectProgress: Content {
        let projectID: UUID
        let name: String
        let done: Int
        let total: Int
        /// No overdue task and no passed milestone with open tasks.
        let onSchedule: Bool
        /// Repository bound, but the board has not been synced recently (ADR 0018).
        let stale: Bool
        /// Calendar days since the oldest passed due date (open task or milestone with open tasks); 0 on schedule or due today.
        let daysLate: Int
    }
    struct Week: Content {
        let total: Int
        let tasks: [Task]
    }
    struct Milestone: Content {
        let milestoneID: UUID
        let projectID: UUID
        let projectName: String
        let title: String
        let dueAt: Date
        let done: Int
        let total: Int
        let daysLeft: Int
    }

    let open: Int
    let inProgress: Int
    let done: Int
    let overdue: Int
    let nextOpen: [Task]
    let projects: [ProjectProgress]
    /// Overdue and due until the end of the current week (Monday start) in the requested time zone.
    let dueThisWeek: Week
    let nextMilestone: Milestone?
    /// Finished tasks per calendar day of the requested time zone, `historyDays` entries, oldest first, today last.
    let donePerDay: [Int]
    /// Per entry of `donePerDay`: how many of them were finished after their due date.
    let latePerDay: [Int]
    /// Open tasks due on each of the next `plannedDays` calendar days, tomorrow first.
    let plannedPerDay: [Int]

    static let historyDays = 365
    static let plannedDays = 63
}

// MARK: - Aggregate

extension DashboardSummary {
    /// Counts every task of the scope (subtasks and backlog included), not only the cards of the board window.
    static func build(scope: CommandCenterScope, staleProjectIDs: Set<UUID>, timeZone: TimeZone, now: Date, tasks: [CommandCenterRows.TaskRow],
                      due: [UUID: Date], milestones: [PlanningMilestone], links: [PlanningMilestoneTask], finishedAt: [UUID: Date]) -> DashboardSummary {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        calendar.firstWeekday = 2
        let today = calendar.startOfDay(for: now)
        let weekEnd = calendar.dateInterval(of: .weekOfYear, for: now)?.end ?? today.addingTimeInterval(7 * 86_400)

        var donePerDay = [Int](repeating: 0, count: historyDays)
        // Day starts once, newest first, one calendar call per day: calendar arithmetic is most of the time here.
        // Twelve hours before a day start lies in the day before, also across a clock change.
        var dayStarts = [today]
        for _ in 1..<historyDays { dayStarts.append(calendar.startOfDay(for: dayStarts[dayStarts.count - 1].addingTimeInterval(-43_200))) }
        // Start of tomorrow and of each following day, plus the end of the last planned one.
        var nextStarts: [Date] = []
        var last = today
        for _ in 0...plannedDays { last = calendar.startOfDay(for: last.addingTimeInterval(129_600)); nextStarts.append(last) }
        let tomorrow = nextStarts[0]
        var latePerDay = [Int](repeating: 0, count: historyDays)
        var plannedPerDay = [Int](repeating: 0, count: plannedDays)

        func name(_ id: UUID) -> String { scope.projects[id]?.name ?? "" }
        func isOverdue(_ task: CommandCenterRows.TaskRow) -> Bool { task.status != "done" && (due[task.id].map { $0 < now } ?? false) }
        func row(_ task: CommandCenterRows.TaskRow) -> Task {
            Task(taskID: task.id, title: task.title, projectID: task.projectID, projectName: name(task.projectID), dueAt: due[task.id],
                 overdue: isOverdue(task), inProgress: task.status == "in_progress")
        }

        // One pass over all cards. Only the first few open ones are listed, so they are picked instead of sorting all.
        let listed = 5
        var first: [(due: Date, task: CommandCenterRows.TaskRow)] = []
        var open = 0, inProgress = 0, overdue = 0, weekTotal = 0
        var totals: [UUID: (done: Int, total: Int)] = [:]
        // The oldest passed due date of each project that is behind.
        var lateSince: [UUID: Date] = [:]
        func markLate(_ project: UUID, _ date: Date) { lateSince[project] = min(date, lateSince[project] ?? date) }
        for task in tasks {
            let dueAt = due[task.id]
            totals[task.projectID, default: (0, 0)].total += 1
            if task.status == "done" {
                totals[task.projectID]?.done += 1
                // A done task was finished with its last status change; without such an entry its last write counts.
                guard let at = finishedAt[task.id] ?? task.updatedAt, at < tomorrow, let age = dayIndex(of: at, in: dayStarts) else { continue }
                donePerDay[historyDays - 1 - age] += 1
                if let dueAt, at > dueAt { latePerDay[historyDays - 1 - age] += 1 }
                continue
            }
            open += 1
            if task.status == "in_progress" { inProgress += 1 }
            let key = dueAt ?? .distantFuture
            func before(_ other: (due: Date, task: CommandCenterRows.TaskRow)) -> Bool {
                key == other.due ? CommandCenterRows.TaskRow.olderFirst(task, other.task) : key < other.due
            }
            if first.count < listed || before(first[listed - 1]) {
                first.insert((key, task), at: first.firstIndex(where: before) ?? first.count)
                if first.count > listed { first.removeLast() }
            }
            guard let dueAt else { continue }
            if dueAt < weekEnd { weekTotal += 1 }
            if dueAt < now { overdue += 1; markLate(task.projectID, dueAt) }
            if dueAt >= tomorrow, dueAt < nextStarts[plannedDays] {
                var low = 0, high = plannedDays
                while low < high {
                    let middle = (low + high + 1) / 2
                    if nextStarts[middle] <= dueAt { low = middle } else { high = middle - 1 }
                }
                plannedPerDay[low] += 1
            }
        }

        // Milestones only count tasks of the scope, so a link into an invisible project adds nothing.
        let linkedIDs = Set(links.map(\.taskID))
        let taskByID = Dictionary(tasks.lazy.filter { linkedIDs.contains($0.id) }.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        var members: [UUID: [CommandCenterRows.TaskRow]] = [:]
        for link in links { if let task = taskByID[link.taskID] { members[link.milestoneID, default: []].append(task) } }

        for milestone in milestones {
            if let dueAt = milestone.dueAt, dueAt < today, members[milestone.id!]?.contains(where: { $0.status != "done" }) == true {
                markLate(milestone.projectID, dueAt)
            }
        }
        func daysLate(_ project: UUID) -> Int {
            lateSince[project].map { calendar.dateComponents([.day], from: calendar.startOfDay(for: $0), to: today).day ?? 0 } ?? 0
        }
        let projects = scope.projects.map { id, project in
            ProjectProgress(projectID: id, name: project.name, done: totals[id]?.done ?? 0, total: totals[id]?.total ?? 0,
                            onSchedule: lateSince[id] == nil, stale: staleProjectIDs.contains(id), daysLate: daysLate(id))
        }.sorted { ($0.name.lowercased(), $0.projectID.uuidString) < ($1.name.lowercased(), $1.projectID.uuidString) }

        let next = milestones.compactMap { milestone -> Milestone? in
            guard let dueAt = milestone.dueAt, dueAt >= today else { return nil }
            let linked = members[milestone.id!] ?? []
            let done = linked.filter { $0.status == "done" }.count
            guard linked.isEmpty || done < linked.count else { return nil }
            let days = calendar.dateComponents([.day], from: today, to: calendar.startOfDay(for: dueAt)).day ?? 0
            return Milestone(milestoneID: milestone.id!, projectID: milestone.projectID, projectName: name(milestone.projectID),
                             title: milestone.title, dueAt: dueAt, done: done, total: linked.count, daysLeft: days)
        }.min { ($0.dueAt, $0.milestoneID.uuidString) < ($1.dueAt, $1.milestoneID.uuidString) }

        // Ordered by due date, so those of this week lead the list.
        let week = first.filter { $0.due < weekEnd }.map { row($0.task) }
        return DashboardSummary(open: open, inProgress: inProgress, done: tasks.count - open, overdue: overdue,
                                nextOpen: first.prefix(2).map { row($0.task) }, projects: projects,
                                dueThisWeek: Week(total: weekTotal, tasks: week), nextMilestone: next, donePerDay: donePerDay,
                                latePerDay: latePerDay, plannedPerDay: plannedPerDay)
    }

    /// Index of the first day that starts at or before `date`; `dayStarts` is ordered newest first. nil = older.
    static func dayIndex(of date: Date, in dayStarts: [Date]) -> Int? {
        var low = 0, high = dayStarts.count
        while low < high {
            let middle = (low + high) / 2
            if dayStarts[middle] <= date { high = middle } else { low = middle + 1 }
        }
        return low < dayStarts.count ? low : nil
    }
}
