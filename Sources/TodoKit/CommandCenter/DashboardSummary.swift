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
    static func build(scope: CommandCenterScope, staleProjectIDs: Set<UUID>, timeZone: TimeZone, now: Date, on db: any Database) async throws -> DashboardSummary {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        calendar.firstWeekday = 2
        let today = calendar.startOfDay(for: now)
        let weekEnd = calendar.dateInterval(of: .weekOfYear, for: now)?.end ?? today.addingTimeInterval(7 * 86_400)

        var tasks: [TodoTask] = []
        var milestones: [PlanningMilestone] = []
        for chunk in scope.projectIDs.chunked(into: 5000) {
            // Only the columns used below: descriptions of thousands of cards are not read for counting.
            tasks += try await TodoTask.query(on: db).filter(\.$projectID ~~ chunk)
                .field(\.$id).field(\.$projectID).field(\.$title).field(\.$status).field(\.$createdAt).field(\.$updatedAt).allOffEventLoop()
            milestones += try await PlanningMilestone.query(on: db).filter(\.$projectID ~~ chunk).allOffEventLoop()
        }
        var due: [UUID: Date] = [:]
        for chunk in tasks.compactMap(\.id).chunked(into: 5000) {
            for planning in try await TaskPlanning.query(on: db).filter(\.$id ~~ chunk).allOffEventLoop() { due[planning.id!] = planning.dueAt }
        }
        var links: [PlanningMilestoneTask] = []
        for chunk in milestones.compactMap(\.id).chunked(into: 5000) {
            links += try await PlanningMilestoneTask.query(on: db).filter(\.$milestoneID ~~ chunk).all()
        }

        // A done task was finished with its last status change; without such an entry its last write counts.
        let doneTasks = tasks.filter { $0.status == "done" }
        var finishedAt: [UUID: Date] = [:]
        for chunk in doneTasks.compactMap(\.id).chunked(into: 5000) {
            for event in try await ActivityEvent.query(on: db).filter(\.$taskID ~~ chunk).filter(\.$kind == "task.status_changed")
                .field(\.$id).field(\.$taskID).field(\.$createdAt).allOffEventLoop() {
                if let at = event.createdAt { finishedAt[event.taskID] = max(at, finishedAt[event.taskID] ?? .distantPast) }
            }
        }
        var donePerDay = [Int](repeating: 0, count: historyDays)
        // Day starts once, newest first: calendar arithmetic per finished card was most of this request's time.
        let dayStarts = (0..<historyDays).map { calendar.startOfDay(for: calendar.date(byAdding: .day, value: -$0, to: today) ?? today) }
        let tomorrow = calendar.date(byAdding: .day, value: 1, to: today) ?? today.addingTimeInterval(86_400)
        var latePerDay = [Int](repeating: 0, count: historyDays)
        for task in doneTasks {
            guard let at = finishedAt[task.id!] ?? task.updatedAt, at < tomorrow, let age = dayIndex(of: at, in: dayStarts) else { continue }
            donePerDay[historyDays - 1 - age] += 1
            if let dueAt = due[task.id!], at > dueAt { latePerDay[historyDays - 1 - age] += 1 }
        }
        var plannedPerDay = [Int](repeating: 0, count: plannedDays)
        for task in tasks where task.status != "done" {
            guard let dueAt = due[task.id!] else { continue }
            let ahead = calendar.dateComponents([.day], from: today, to: calendar.startOfDay(for: dueAt)).day ?? 0
            if (1...plannedDays).contains(ahead) { plannedPerDay[ahead - 1] += 1 }
        }

        func name(_ id: UUID) -> String { scope.projects[id]?.name ?? "" }
        func isOverdue(_ task: TodoTask) -> Bool { task.status != "done" && (due[task.id!].map { $0 < now } ?? false) }
        func row(_ task: TodoTask) -> Task {
            Task(taskID: task.id!, title: task.title, projectID: task.projectID, projectName: name(task.projectID), dueAt: due[task.id!],
                 overdue: isOverdue(task), inProgress: task.status == "in_progress")
        }

        let open = tasks.filter { $0.status != "done" }.sorted {
            let a = due[$0.id!] ?? .distantFuture, b = due[$1.id!] ?? .distantFuture
            if a != b { return a < b }
            return ($0.createdAt ?? .distantPast, $0.id!.uuidString) < ($1.createdAt ?? .distantPast, $1.id!.uuidString)
        }
        let week = open.filter { task in due[task.id!].map { $0 < weekEnd } ?? false }

        // Milestones only count tasks of the scope, so a link into an invisible project adds nothing.
        let taskByID = Dictionary(tasks.map { ($0.id!, $0) }, uniquingKeysWith: { first, _ in first })
        var members: [UUID: [TodoTask]] = [:]
        for link in links { if let task = taskByID[link.taskID] { members[link.milestoneID, default: []].append(task) } }

        // The oldest passed due date of each project that is behind.
        var lateSince: [UUID: Date] = [:]
        func markLate(_ project: UUID, _ date: Date) { lateSince[project] = min(date, lateSince[project] ?? date) }
        for task in open where isOverdue(task) { markLate(task.projectID, due[task.id!]!) }
        for milestone in milestones {
            if let dueAt = milestone.dueAt, dueAt < today, members[milestone.id!]?.contains(where: { $0.status != "done" }) == true {
                markLate(milestone.projectID, dueAt)
            }
        }
        func daysLate(_ project: UUID) -> Int {
            lateSince[project].map { calendar.dateComponents([.day], from: calendar.startOfDay(for: $0), to: today).day ?? 0 } ?? 0
        }
        let byProject = Dictionary(grouping: tasks, by: \.projectID)
        let projects = scope.projects.map { id, project in
            ProjectProgress(projectID: id, name: project.name, done: byProject[id]?.filter { $0.status == "done" }.count ?? 0,
                            total: byProject[id]?.count ?? 0, onSchedule: lateSince[id] == nil, stale: staleProjectIDs.contains(id),
                            daysLate: daysLate(id))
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

        return DashboardSummary(open: open.count, inProgress: open.filter { $0.status == "in_progress" }.count, done: tasks.count - open.count,
                                overdue: open.filter(isOverdue).count, nextOpen: open.prefix(2).map(row), projects: projects,
                                dueThisWeek: Week(total: week.count, tasks: week.prefix(5).map(row)), nextMilestone: next, donePerDay: donePerDay,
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
