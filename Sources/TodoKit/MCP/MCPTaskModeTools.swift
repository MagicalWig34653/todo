import Fluent
import Vapor

/// Card E0F78191: the interface between the card modes and the orchestrator (`docs/TASK-MODES.md`).
extension MCPController {
    static let taskModeTools: [Tool] = [
        Tool(name: "get_task_modes", scope: "tasks:read",
             description: "The unfinished cards with a mode other than normal that this connection reaches, in the order to hand them out: the Zerg card first, then the fast lane (higher priority first, then older). Normal cards follow. Zerg: next free seat before everything (never stop running work), up to 10 agents only for really independent parts, at most 50 % of the 5-hour quota per card, then one agent continues and the person is told. Tests, checks and approvals stay.",
             properties: [:], required: []),
        Tool(name: "set_task_mode", scope: "tasks:write",
             description: "Set a card's mode: normal (also ends a Zerg card; finish running work cleanly) or fast (before all normal cards). zerg is refused here (zerg_needs_person): only the person who holds the agent quota starts it, in the app or the PWA. Ending or changing a running Zerg card needs that person's connection.",
             properties: ["id": Schema.uuid("Task id."),
                          "mode": Schema.string("New mode.", values: ["normal", "fast", "zerg"])],
             required: ["id", "mode"]),
        Tool(name: "report_zerg", scope: "tasks:write",
             description: "Orchestrator only (the quota holder's connection): report the real numbers of the Zerg card, shown on the card. Give what you measured and omit the rest; never estimate. Every call replaces the previous numbers.",
             properties: ["id": Schema.uuid("Task id of the Zerg card."),
                          "agents": Schema.integer("Agents working on it right now.", min: 0, max: TaskMode.maxAgents),
                          "quotaPercent": Schema.integer("Percent of the 5-hour quota this card has used.", min: 0, max: 100)],
             required: ["id"]),
    ]

    func callTaskMode(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        if name == "get_task_modes" { return try await taskModeQueue(user: user, grant: grant, db: db) }
        let id = try uuid(a["id"])
        return try await db.transaction { tx -> JSONValue in
            try await lockSharingGraph(on: tx)
            _ = try await self.task(id, user: user, grant: grant, db: tx, role: .edit)
            let service = TaskModeService(user: user, db: tx)
            if name == "set_task_mode" {
                return try .encoded(await service.set(id, to: a["mode"].string ?? "", asPerson: false))
            }
            let report = ZergReportRequest(agents: try intArgument(a["agents"], reason: "invalid_report"),
                                           quotaPercent: try intArgument(a["quotaPercent"], reason: "invalid_report"))
            return try .encoded(await service.report(id, report))
        }
    }

    private func taskModeQueue(user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        var readable: [UUID] = []
        for projectID in grant.effectiveProjects {
            do { readable.append(try await project(projectID, user: user, grant: grant, db: db).requireID()) }
            catch let error as any AbortError where error.status == .notFound || error.status == .forbidden { continue }
        }
        let tasks = try await TodoTask.query(on: db).filter(\.$mode != nil).filter(\.$status != "done")
            .filter(\.$projectID ~~ readable).all()
        let planning = try await TaskPlanning.query(on: db).filter(\.$id ~~ tasks.compactMap(\.id)).all()
        let priority = Dictionary(uniqueKeysWithValues: planning.compactMap { row in row.id.map { ($0, row.priority) } })
        let ordered = tasks.sorted { a, b in
            let lhs = (TaskMode.of(a) == .zerg ? 0 : 1, -(a.id.flatMap { priority[$0] } ?? 0), a.createdAt ?? .distantPast)
            let rhs = (TaskMode.of(b) == .zerg ? 0 : 1, -(b.id.flatMap { priority[$0] } ?? 0), b.createdAt ?? .distantPast)
            return lhs < rhs
        }
        return .array(try ordered.map { task in
            var row = try TaskDTO(task, compact: true)
            row.planning = TaskPlanningSummary(planning.first { $0.id == task.id })
            return try .encoded(row)
        })
    }
}
