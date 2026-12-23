import Fluent
import XCTVapor
@testable import TodoKit

/// Card 39D94974: the lists behind "Aufgaben" must not ask the database once per card.
final class PlanningQueryCountTests: XCTestCase {
    private struct Fixture {
        let t: TestApp
        let user: User
        let projects: [UUID]
        let history: QueryHistory
        /// Same database as `t.app.db`, but every statement is recorded in `history`.
        let db: any Database
        var service: PlanningService { PlanningService(user: user, db: db) }
    }

    private static func makeFixture() async throws -> Fixture {
        let t = try await TestApp.make()
        let user = User(displayName: "Alice", isAdmin: false)
        try await user.save(on: t.app.db)
        var projects: [UUID] = []
        for name in ["One", "Two"] {
            let project = Project(ownerID: try user.requireID(), parentID: nil, name: name)
            try await project.save(on: t.app.db)
            projects.append(try project.requireID())
        }
        let history = QueryHistory()
        let db = try XCTUnwrap(t.app.databases.database(logger: t.app.logger, on: t.app.eventLoopGroup.next(), history: history))
        return Fixture(t: t, user: user, projects: projects, history: history, db: db)
    }

    /// Cards of every kind the lists tell apart: with and without a plan, due before, on and after today, done, blocked.
    private static func addCards(_ count: Int, to f: Fixture) async throws {
        let db = f.t.app.db, owner = try f.user.requireID()
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let start = calendar.startOfDay(for: Date())
        let due: [Date?] = [start, start.addingTimeInterval(-1), start.addingTimeInterval(86_399), start.addingTimeInterval(86_400),
                            start.addingTimeInterval(-86_400 * 3), start.addingTimeInterval(86_400 * 3), nil]
        var previous: UUID?
        for index in 0..<count {
            let task = TodoTask(ownerID: owner, projectID: f.projects[index % 2], title: "Card \(index)", details: "")
            task.status = ["open", "in_progress", "open", "done", "in_review"][index % 5]
            try await task.save(on: db)
            let id = try task.requireID()
            if index % 4 != 3 {
                let plan = TaskPlanning(taskID: id)
                plan.dueAt = due[index % due.count]
                plan.priority = index % 3
                plan.position = index % 6
                plan.plannedAt = start.addingTimeInterval(Double(index) * 60)
                try await plan.save(on: db)
            }
            if index % 3 == 0, let previous { try await PlanningDependency(id, previous).save(on: db) }
            previous = id
            try await addActivity(index, task: id, owner: owner, on: db)
        }
    }

    /// What `now` and `feed` show next to the card itself: claim, progress, question, review, reason of a block.
    private static func addActivity(_ index: Int, task: UUID, owner: UUID, on db: any Database) async throws {
        let workflow = TaskWorkflow(taskID: task)
        workflow.claimedByType = ActivityActorType.person.rawValue
        workflow.claimedByID = owner
        workflow.claimedAt = Date()
        if index % 11 == 0 { workflow.blockedReason = "Waiting for parts" }
        try await workflow.save(on: db)
        let note = TaskProgressNote()
        note.taskID = task; note.actorType = .person; note.actorID = owner; note.note = "Step \(index)"; note.percent = index % 100
        try await note.save(on: db)
        try await appendActivity(taskID: task, actorType: .person, actorID: owner, kind: "progress.posted", subjectID: note.requireID(), on: db)
        if index % 7 == 0 {
            let question = TaskQuestion()
            question.taskID = task; question.askedByType = .person; question.askedByID = owner; question.prompt = "Which one?"
            question.options = ["A", "B"]; question.blocking = false; question.state = "open"; question.version = 1
            question.assigneeID = owner
            try await question.save(on: db)
        }
        if index % 9 == 0 {
            let review = TaskReview()
            review.taskID = task; review.state = "pending"; review.requestedByType = .person; review.requestedByID = owner
            review.summary = "Please look"; review.version = 1; review.reviewerID = owner
            try await review.save(on: db)
        }
    }

    /// Every field of the answer, so that a plan attached to the wrong card is noticed.
    private func text(_ rows: [PlanningTaskDTO]) throws -> [String] {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        return try rows.map { String(decoding: try encoder.encode($0), as: UTF8.self) }
    }

    private func queries(_ f: Fixture, _ work: () async throws -> Void) async throws -> Int {
        f.history.queries = []
        try await work()
        return f.history.queries.count
    }

    func testListsDoNotAskPerCard() async throws {
        let f = try await Self.makeFixture()
        defer { Task { await f.t.shutdown() } }
        func measure() async throws -> [String: Int] {
            var result: [String: Int] = [:]
            for mode in ["today", "upcoming", "up-next"] {
                result[mode] = try await queries(f) { _ = try await f.service.plannedTasks(mode: mode, includeOverdue: true) }
            }
            result["board"] = try await queries(f) { _ = try await f.service.boardTasks(projectID: f.projects[0], status: "open") }
            result["now"] = try await queries(f) { _ = try await OverviewNowService(user: f.user, db: f.db).now() }
            result["feed"] = try await queries(f) {
                _ = try await FeedService(user: f.user, db: f.db).feed(projectID: nil, mode: nil, cursor: nil, limit: nil)
            }
            return result
        }
        try await Self.addCards(35, to: f)
        let few = try await measure()
        try await Self.addCards(140, to: f)
        let many = try await measure()
        print("Query counts with 35 cards: \(few), with 175 cards: \(many)")
        for (name, count) in many {
            XCTAssertEqual(count, few[name], "\(name) asks the database more often when there are more cards")
        }
        for name in ["today", "upcoming", "up-next", "board"] {
            XCTAssertLessThanOrEqual(many[name] ?? .max, 15, "\(name) stays a handful of queries")
        }
    }

    /// The lists as they were defined before the queries were bundled: one card at a time.
    private func reference(_ f: Fixture, mode: String, includeOverdue: Bool) async throws -> [PlanningTaskDTO] {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let start = calendar.startOfDay(for: Date()), end = calendar.date(byAdding: .day, value: 1, to: start)!
        let service = PlanningService(user: f.user, db: f.t.app.db)
        var rows: [PlanningTaskDTO] = []
        for task in try await service.visibleTasks() where task.status != "done" {
            let id = try task.requireID()
            let plan = try await TaskPlanning.find(id, on: f.t.app.db)
            if mode == "up-next" {
                if try await service.blocked(id) { continue }
            } else {
                guard let due = plan?.dueAt else { continue }
                if mode == "today" ? due >= end || (!includeOverdue && due < start) : due < end { continue }
            }
            rows.append(try PlanningTaskDTO(task, plan))
        }
        rows.sort { a, b in
            if mode == "up-next", a.priority != b.priority { return a.priority > b.priority }
            if a.dueAt != b.dueAt { return (a.dueAt ?? .distantFuture) < (b.dueAt ?? .distantFuture) }
            return a.task.id.uuidString < b.task.id.uuidString
        }
        return rows
    }

    func testListsKeepContentAndOrder() async throws {
        let f = try await Self.makeFixture()
        defer { Task { await f.t.shutdown() } }
        try await Self.addCards(140, to: f)
        // Somebody else's card must neither appear nor lift a block.
        let bob = User(displayName: "Bob", isAdmin: false)
        try await bob.save(on: f.t.app.db)
        let foreign = Project(ownerID: try bob.requireID(), parentID: nil, name: "Foreign")
        try await foreign.save(on: f.t.app.db)
        let hidden = TodoTask(ownerID: try bob.requireID(), projectID: try foreign.requireID(), title: "Hidden", details: "")
        try await hidden.save(on: f.t.app.db)
        let hiddenPlan = TaskPlanning(taskID: try hidden.requireID())
        hiddenPlan.dueAt = Date()
        try await hiddenPlan.save(on: f.t.app.db)
        let waiting = TodoTask(ownerID: try f.user.requireID(), projectID: f.projects[0], title: "Waits for a hidden card", details: "")
        try await waiting.save(on: f.t.app.db)
        try await PlanningDependency(waiting.requireID(), hidden.requireID()).save(on: f.t.app.db)

        for (mode, overdue) in [("today", false), ("today", true), ("upcoming", false), ("up-next", false)] {
            let expected = try await reference(f, mode: mode, includeOverdue: overdue)
            let actual = try await f.service.plannedTasks(mode: mode, includeOverdue: overdue)
            XCTAssertFalse(expected.isEmpty)
            XCTAssertEqual(try text(actual), try text(expected), "\(mode), overdue \(overdue)")
            XCTAssertFalse(actual.contains { $0.task.title == "Hidden" || (mode == "up-next" && $0.task.title == "Waits for a hidden card") })
        }

        for status in ["open", "in_progress", "in_review", "done"] {
            let board = try await f.service.boardTasks(projectID: f.projects[0], status: status)
            var expected: [PlanningTaskDTO] = []
            for task in try await f.service.visibleTasks() where task.projectID == f.projects[0] && task.status == status {
                expected.append(try PlanningTaskDTO(task, try await TaskPlanning.find(task.requireID(), on: f.t.app.db)))
            }
            expected.sort { $0.position == $1.position ? $0.task.id.uuidString < $1.task.id.uuidString : $0.position < $1.position }
            XCTAssertFalse(expected.isEmpty)
            XCTAssertEqual(try text(board), try text(expected), status)
        }
    }
}
