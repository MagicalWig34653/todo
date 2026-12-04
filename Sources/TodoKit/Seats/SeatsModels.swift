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

/// The owner's wish for one queue entry (card 15E7AF83 part 2): "startNow" (instant seat) or "moveFirst" (to the front, priority 1 stays
/// in front). One row per entry; the Brain reads it with get_seats and the next report drops it once the entry left the queue.
final class SeatWish: Model, @unchecked Sendable {
    static let schema = "seat_wishes"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "entry_id") var entryID: String
    @Field(key: "action") var action: String
    @Field(key: "created_at") var createdAt: Date
    init() {}
    init(userID: UUID, entryID: String, action: String, createdAt: Date) {
        self.userID = userID; self.entryID = entryID; self.action = action; self.createdAt = createdAt
    }
}

struct CreateSeatWishes: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(SeatWish.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("entry_id", .string, .required)
            .field("action", .string, .required)
            .field("created_at", .datetime, .required)
            .unique(on: "user_id", "entry_id")
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(SeatWish.schema).delete() }
}

func configureSeats(_ app: Application) {
    app.migrations.add(CreateSeatSnapshots())
    app.migrations.add(CreateSeatVisibility())
    app.migrations.add(CreateSeatAssignments())
    app.migrations.add(CreateSeatWishes())
}

struct SeatsHeader: Content, Equatable {
    var ampel: String?
    var freeForBrain: Double?
    var codexUsedPct: Double?
    var codexAllowedPct: Double?
    var nextReset: String?
    var note: String?
    /// Seats the Brain left out of `seats` (at most 24 tiles); the PWA still counts them (card 15E7AF83).
    var hiddenRunning: Int?
    var hiddenFree: Int?
    var hiddenBlocked: Int?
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

/// A queue entry (contracts/seats.yaml 1.2.0): an order without a seat. `type` folge (waits for a seat), wartet (on Lino), rechenlauf
/// (on a test run), pruefung (done, the Brain checks). `wish`/`wishedAt` are never reported; the server adds them from `SeatWish`.
struct QueueEntry: Content, Equatable {
    var id: String
    var type: String
    var kind: String?
    var card: String?
    var reason: String?
    var project: String?
    var projectID: String?
    var taskID: String?
    var since: String?
    var deadline: String?
    var konto: Int?
    var tags: [String]?
    var rank: Int?
    var priority: Int?
    var priorityLabel: String?
    var model: String?
    var wish: String?
    var wishedAt: String?
}

/// The stored payload. `queue` is nil in snapshots written before 1.2.0.
struct SeatsPayload: Codable, Equatable {
    var header: SeatsHeader
    var seats: [Seat]
    var queue: [QueueEntry]?
}

struct SeatsSnapshotDTO: Content, Equatable {
    let updatedAt: String
    let stale: Bool
    let header: SeatsHeader
    let seats: [Seat]
    /// 1.2.0: sorted by the server (rank, the owner's wishes; priority 1 stays in front), with `wish` where the owner wished something.
    let queue: [QueueEntry]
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
