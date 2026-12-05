import Fluent
import Vapor

// Instant seat (card 0812C8D9, contracts/seats.yaml 1.4.0, ADR 0049): the person hands ONE card to their own instant seat.
// The Brain reads it with get_seats and starts it; the report that shows the card running there fulfils the request.
// Members of a team never see it.

final class SeatAssignment: Model, @unchecked Sendable {
    static let schema = "seat_assignments"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "task_id") var taskID: UUID
    @Field(key: "assigned_at") var assignedAt: Date
    init() {}
    init(userID: UUID, taskID: UUID, assignedAt: Date) { self.userID = userID; self.taskID = taskID; self.assignedAt = assignedAt }
}

struct CreateSeatAssignments: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(SeatAssignment.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("task_id", .uuid, .required, .references(TodoTask.schema, "id", onDelete: .cascade))
            .field("assigned_at", .datetime, .required)
            .unique(on: "user_id")
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(SeatAssignment.schema).delete() }
}

struct SeatInstant: Content, Equatable {
    let taskID: String
    let projectID: String
    let projectName: String
    let title: String
    let assignedAt: String
}

/// `instant` is always present, null without an assignment (contract).
struct SeatsInstantResponse: Content {
    let instant: SeatInstant?
    enum CodingKeys: String, CodingKey { case instant }
    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        if let instant { try c.encode(instant, forKey: .instant) } else { try c.encodeNil(forKey: .instant) }
    }
}

extension SeatsService {
    private func assignment() async throws -> SeatAssignment? {
        try await SeatAssignment.query(on: db).filter(\.$userID == user.requireID()).first()
    }

    /// Nil when the card is finished, no longer writable, or (over MCP) outside the connection's projects.
    func instant() async throws -> SeatInstant? {
        guard let row = try await assignment() else { return nil }
        let access = ProjectAccess(user: user, db: db)
        do {
            let task = try await access.task(row.taskID, role: .edit)
            guard task.status != "done", allowedProjects?.contains(task.projectID) ?? true else { return nil }
            let project = try await access.project(task.projectID, role: .edit)
            return SeatInstant(taskID: row.taskID.uuidString, projectID: task.projectID.uuidString, projectName: project.name,
                               title: task.title, assignedAt: LiveSessionService.iso(row.assignedAt))
        } catch let error as any AbortError where error.status == .notFound || error.status == .forbidden {
            return nil
        }
    }

    /// Replaces an earlier card. Needs reported seats (otherwise nobody would start it) and write access to the card.
    func assignInstant(_ taskID: UUID) async throws -> SeatInstant? {
        let uid = try user.requireID()
        let task = try await ProjectAccess(user: user, db: db).task(taskID, role: .edit)
        guard task.status != "done" else { throw Abort(.conflict, reason: "task_done") }
        guard let snapshot = try await SeatSnapshot.query(on: db).filter(\.$userID == uid).first() else { throw Abort(.conflict, reason: "no_seats") }
        // One thing at a time: not while the seat works or is blocked, nor while a queued job is wished onto it.
        let seat = try JSONDecoder().decode(SeatsPayload.self, from: Data(snapshot.payload.utf8)).seats.first { $0.kind == "instant" }
        let wished = try await SeatWish.query(on: db).filter(\.$userID == uid).filter(\.$action == "startNow").first() != nil
        if wished || (seat != nil && seat?.state != "free") { throw Abort(.conflict, reason: "instant_busy") }
        let row = try await assignment() ?? SeatAssignment(userID: uid, taskID: taskID, assignedAt: ChannelService.now())
        row.taskID = taskID; row.assignedAt = ChannelService.now()
        try await row.save(on: db)
        return try await instant()
    }

    func withdrawInstant() async throws {
        // Deleted as a model so the live token changes.
        try await assignment()?.delete(on: db)
    }

    /// After a report: the instant seat running this card fulfils the request; a finished card ends it too.
    func settleInstant(_ seats: [Seat]) async throws {
        guard let row = try await assignment() else { return }
        let started = seats.contains { $0.kind == "instant" && $0.state == "running" && $0.taskID.flatMap(UUID.init(uuidString:)) == row.taskID }
        let done = try await TodoTask.find(row.taskID, on: db)?.status == "done"
        if started || done { try await row.delete(on: db) }
    }
}
