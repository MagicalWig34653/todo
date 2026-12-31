import Fluent
import Vapor

/// Card E0F78191: how urgently the agents take a card. `normal` waits its turn, `fast` comes before all normal cards,
/// `zerg` takes the next free seat before everything. The rules live here; REST and MCP both call them. What the
/// orchestrator does with a mode (seats, quota limit) is not the server's business: `docs/TASK-MODES.md`.
enum TaskMode: String, Content, CaseIterable {
    case normal, fast, zerg

    static let maxAgents = 10

    /// The account whose agent quota Zerg spends: for now the oldest administrator (the person running the server).
    static func holderID(on db: any Database) async throws -> UUID? {
        try await User.query(on: db).filter(\.$isAdmin == true).sort(\.$createdAt).sort(\.$id).first()?.id
    }

    static func of(_ task: TodoTask) -> TaskMode { task.mode.flatMap(TaskMode.init) ?? .normal }
}

/// The numbers the orchestrator reported for a Zerg card. Nothing reported = nothing to show.
struct ZergReport: Content {
    let agents: Int?
    let quotaPercent: Int?
    let reportedAt: Date
    init?(_ task: TodoTask) {
        guard TaskMode.of(task) == .zerg, let reportedAt = task.zergReportedAt else { return nil }
        agents = task.zergAgents; quotaPercent = task.zergQuotaPercent; self.reportedAt = reportedAt
    }
}

struct TaskModeState: Content {
    let mode: TaskMode
    let zerg: ZergReport?
    /// Whether this person may choose a mode here, and whether Zerg is among the choices.
    let canChange: Bool
    let canZerg: Bool
    /// Only in the answer to a Zerg start: the card that lost its place and moved to the fast lane.
    var movedToFast: MovedCard? = nil
}

/// Without a title when the person can no longer read that card.
struct MovedCard: Content { let title: String? }

struct SetTaskModeRequest: Content { let mode: String }

struct ZergReportRequest: Content {
    let agents: Int?
    let quotaPercent: Int?
}

struct TaskModeService {
    let user: User
    let db: any Database

    private func isHolder() async throws -> Bool { try await TaskMode.holderID(on: db) == user.requireID() }

    func state(_ id: UUID) async throws -> TaskModeState {
        let task = try await ProjectAccess(user: user, db: db).task(id)
        var canChange = task.status != "done"
        if canChange {
            do { _ = try await ProjectAccess(user: user, db: db).task(id, role: .edit) }
            catch let error as any AbortError where error.status == .forbidden { canChange = false }
        }
        let holder = try await isHolder()
        // A running Zerg is the holder's decision: nobody else changes it.
        if TaskMode.of(task) == .zerg && !holder { canChange = false }
        return TaskModeState(mode: TaskMode.of(task), zerg: ZergReport(task), canChange: canChange,
                             canZerg: canChange && holder)
    }

    /// `asPerson`: a signed-in person at the app or the PWA. Agents (MCP) never start Zerg.
    /// Call inside a transaction: the sharing lock keeps two Zerg starts apart.
    func set(_ id: UUID, to name: String, asPerson: Bool) async throws -> TaskModeState {
        guard let mode = TaskMode(rawValue: name) else { throw Abort(.badRequest, reason: "invalid_mode") }
        try await lockSharingGraph(on: db)
        let task = try await ProjectAccess(user: user, db: db).task(id, role: .edit)
        if mode != .normal && task.status == "done" { throw Abort(.conflict, reason: "task_done") }
        if mode == .zerg || TaskMode.of(task) == .zerg {
            guard try await isHolder() else { throw Abort(.forbidden, reason: "zerg_holder_only") }
        }
        var moved: MovedCard?
        if mode == .zerg {
            guard asPerson else { throw Abort(.forbidden, reason: "zerg_needs_person") }
            moved = try await demoteOtherZergs(than: id)
        }
        if mode != TaskMode.of(task) {
            task.mode = mode == .normal ? nil : mode.rawValue
            task.clearZergReport()
            try await task.save(on: db)
        }
        var answer = try await state(id)
        answer.movedToFast = moved
        return answer
    }

    /// There is one Zerg card at most; the one before moves to the fast lane.
    private func demoteOtherZergs(than id: UUID) async throws -> MovedCard? {
        var moved: MovedCard?
        for other in try await TodoTask.query(on: db).filter(\.$mode == TaskMode.zerg.rawValue).all() where other.id != id {
            other.mode = TaskMode.fast.rawValue
            other.clearZergReport()
            try await other.save(on: db)
            moved = MovedCard(title: (try? await ProjectAccess(user: user, db: db).task(other.requireID()))?.title)
        }
        // A card in the trash must not come back as a second Zerg card.
        try await TodoTask.query(on: db).withDeleted().filter(\.$mode == TaskMode.zerg.rawValue).filter(\.$deletedAt != nil)
            .set(\.$mode, to: TaskMode.fast.rawValue).update()
        return moved
    }

    /// Real numbers from the orchestrator, which works with the holder's connection.
    func report(_ id: UUID, _ report: ZergReportRequest) async throws -> TaskModeState {
        guard report.agents != nil || report.quotaPercent != nil,
              report.agents.map({ (0...TaskMode.maxAgents).contains($0) }) ?? true,
              report.quotaPercent.map({ (0...100).contains($0) }) ?? true
        else { throw Abort(.badRequest, reason: "invalid_report") }
        let task = try await ProjectAccess(user: user, db: db).task(id, role: .edit)
        guard try await isHolder() else { throw Abort(.forbidden, reason: "zerg_holder_only") }
        guard TaskMode.of(task) == .zerg else { throw Abort(.conflict, reason: "not_zerg") }
        task.zergAgents = report.agents
        task.zergQuotaPercent = report.quotaPercent
        task.zergReportedAt = Date()
        try await task.save(on: db)
        return try await state(id)
    }
}

/// A finished card keeps no mode, whichever way it was finished.
struct DoneTaskModeMiddleware: AsyncModelMiddleware {
    func update(model: TodoTask, on db: any Database, next: any AnyAsyncModelResponder) async throws {
        if model.status == "done" && model.mode != nil {
            model.mode = nil
            model.clearZergReport()
        }
        try await next.update(model, on: db)
    }
}

extension TodoTask {
    func clearZergReport() {
        // Only a real change: an unchanged field stays out of the write.
        if zergAgents != nil { zergAgents = nil }
        if zergQuotaPercent != nil { zergQuotaPercent = nil }
        if zergReportedAt != nil { zergReportedAt = nil }
    }
}

struct AddTaskMode: AsyncMigration {
    func prepare(on db: any Database) async throws {
        // One column per statement: SQLite adds no two columns at once.
        try await db.schema(TodoTask.schema).field("mode", .string).update()
        try await db.schema(TodoTask.schema).field("zerg_agents", .int).update()
        try await db.schema(TodoTask.schema).field("zerg_quota_percent", .int).update()
        try await db.schema(TodoTask.schema).field("zerg_reported_at", .datetime).update()
    }
    func revert(on db: any Database) async throws {
        for column: FieldKey in ["mode", "zerg_agents", "zerg_quota_percent", "zerg_reported_at"] {
            try await db.schema(TodoTask.schema).deleteField(column).update()
        }
    }
}

struct TaskModeController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let mode = routes.grouped("v1", "tasks", ":id")
        mode.get("mode", use: read)
        mode.put("mode", use: write)
    }

    private func taskID(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.notFound) }
        return id
    }

    @Sendable func read(_ req: Request) async throws -> TaskModeState {
        let user = try await req.requireUser()
        return try await TaskModeService(user: user, db: req.db).state(try taskID(req))
    }

    @Sendable func write(_ req: Request) async throws -> TaskModeState {
        let user = try await req.requireUser()
        let id = try taskID(req)
        let body = try req.content.decode(SetTaskModeRequest.self)
        return try await req.db.transaction { db in
            try await TaskModeService(user: user, db: db).set(id, to: body.mode, asPerson: true)
        }
    }
}
