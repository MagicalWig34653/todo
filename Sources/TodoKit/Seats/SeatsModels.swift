import Fluent
import SQLKit
import Vapor

// Seats overview (card 2E48429F, contracts/seats.yaml): the orchestrator reports the state of its work seats as ONE
// snapshot per account (upsert); the PWA reads it. The validated and filtered JSON is stored as one text payload.

final class SeatSnapshot: Model, @unchecked Sendable {
    static let schema = "seat_snapshots"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "payload") var payload: String
    /// Whole milliseconds; base of the write rate limit and of `stale`.
    @Field(key: "updated_at") var updatedAt: Date
    init() {}
    init(userID: UUID, payload: String, updatedAt: Date) { self.userID = userID; self.payload = payload; self.updatedAt = updatedAt }
}

struct CreateSeatSnapshots: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(SeatSnapshot.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("payload", .sql(raw: "TEXT"), .required)
            .field("updated_at", .datetime, .required)
            .unique(on: "user_id")
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(SeatSnapshot.schema).delete() }
}

func configureSeats(_ app: Application) {
    app.migrations.add(CreateSeatSnapshots())
    app.migrations.add(CreateSeatVisibility())
    app.migrations.add(CreateSeatAssignments())
}

struct SeatsHeader: Content, Equatable {
    var ampel: String?
    var freeForBrain: Double?
    var codexUsedPct: Double?
    var codexAllowedPct: Double?
    var nextReset: String?
    var note: String?
}

struct Seat: Content, Equatable {
    var id: String
    var kind: String
    var state: String
    var blockReason: String?
    var project: String?
    var projectID: String?
    var card: String?
    var taskID: String?
    var job: String?
    var since: String?
    var deadline: String?
    var lastSign: String?
    var tags: [String]?
}

/// The stored payload.
struct SeatsPayload: Codable, Equatable {
    var header: SeatsHeader
    var seats: [Seat]
}

struct SeatsSnapshotDTO: Content, Equatable {
    let updatedAt: String
    let stale: Bool
    let header: SeatsHeader
    let seats: [Seat]
}

/// `snapshot` is always present: null while nothing was reported (contract). 1.1.0 adds `visibleTo` (owner) and `shared` (member).
struct SeatsResponse: Content, Equatable {
    let serverTime: String
    let snapshot: SeatsSnapshotDTO?
    var visibleTo: [SeatsTeamVisibility] = []
    var instant: SeatInstant? = nil
    var shared: [SharedSeats] = []
    enum CodingKeys: String, CodingKey { case serverTime, snapshot, visibleTo, instant, shared }
    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(serverTime, forKey: .serverTime)
        if let snapshot { try c.encode(snapshot, forKey: .snapshot) } else { try c.encodeNil(forKey: .snapshot) }
        try c.encode(visibleTo, forKey: .visibleTo)
        if let instant { try c.encode(instant, forKey: .instant) } else { try c.encodeNil(forKey: .instant) }
        try c.encode(shared, forKey: .shared)
    }
}
