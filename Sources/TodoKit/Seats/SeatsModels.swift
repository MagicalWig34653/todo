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

/// MariaDB's TEXT ends at 64 KB; a report with every seat is larger (card 7BBD6482). SQLite has no such limit.
struct WidenSeatSnapshotPayload: AsyncMigration {
    func prepare(on db: any Database) async throws {
        guard let sql = db as? any SQLDatabase, sql.dialect.name == "mysql" else { return }
        try await sql.raw("ALTER TABLE seat_snapshots MODIFY payload MEDIUMTEXT NOT NULL").run()
    }
    func revert(on db: any Database) async throws {}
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
    app.migrations.add(WidenSeatSnapshotPayload())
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
    /// 1.3.0 (card 42EBA1D0): seats lie free although cards are ready; the PWA shows it in red with the Brain's reason.
    var idleWithWork: SeatsIdleWithWork?
    /// 1.5.0 (Abnahme f-4db85d4a B4): the Brain's own head numbers over all seats, hidden ones included (tools/seats.py
    /// `header.verdicts`); `freeDespiteReadyWork` > 0 means seats lie free although work is ready.
    var verdicts: SeatsVerdictCounts?
}

struct SeatsVerdictCounts: Content, Equatable {
    var working: Int?
    var waiting: Int?
    var stuck: Int?
    var free: Int?
    var freeDespiteReadyWork: Int?
}

struct SeatsIdleWithWork: Content, Equatable {
    var free: Int
    var ready: Int
    /// 1.6.0: optional; the orchestrator sends none when its round named no reason (the PWA then says so).
    var reason: String?
}

/// 1.3.0 (card 42EBA1D0): the Brain's verdict on a busy seat. kind working (arbeitet), waiting (wartet berechtigt auf `text`),
/// stuck (hängt seit `since`, `text` = why), idle (wartet grundlos). 1.5.0: the orchestrator's `code` (arbeitet, wartet_berechtigt,
/// wartet_grundlos, haengt, leiche) is accepted and stored as `kind`.
struct SeatVerdict: Content, Equatable {
    var kind: String
    var text: String?
    var since: String?
}

/// 1.3.0 (card 382D5679): the seat waits for a person. kind question|review|deploy|deleteConfirm|chat|other; refID is the
/// question, review or request the PWA can jump to (the card dialog opens via the seat's taskID).
struct SeatWaitingFor: Content, Equatable {
    var person: String
    var personID: String?
    var kind: String
    var refID: String?
    var since: String?
    var text: String?
}

/// 1.3.0 (card 42EBA1D0): one of Lino's orders to the Brain (HITL). status open|assigned (job = f-ID, card)|done|question
/// (`question` = what the Brain asks back). Only the owner sees them.
struct BrainOrder: Content, Equatable {
    var id: String
    var number: Int?
    var text: String
    var status: String
    var deadline: String?
    var createdAt: String?
    var doneAt: String?
    var job: String?
    var card: String?
    var taskID: String?
    var projectID: String?
    var question: String?
    /// 1.6.0: the question the Brain waits on; only in answers, resolved by the server from "Frage XXXXXXXX-XX" (readable project).
    var questionID: String?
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
    /// 1.3.0: what the order is doing right now, one sentence.
    var activity: String?
    var verdict: SeatVerdict?
    var waitingFor: SeatWaitingFor?
    /// 1.5.0 (Lino 4.12. 14:25): the last steps, oldest first, at most 5, each "HH:MM Schritt" (up to 80).
    var history: [String]?
    /// 1.10.0 (card 4DB2D02B): key of the machine the order runs on (docs/MACHINES.md), absent = unknown.
    var machine: String?
    /// 1.8.0 (card 76496935): the time of each station change, and whether this is rework after a rejection.
    var trail: [PipelineStep]?
    var rework: PipelineRework?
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
    /// 1.3.0: who checks a finished entry (type pruefung), e.g. "Abnahme-Agent"; since = since when.
    var reviewer: String?
    /// 1.10.0 (card 4DB2D02B): key of the machine the entry waits for or runs on.
    var machine: String?
    var wish: String?
    var wishedAt: String?
    /// 1.8.0 (card 76496935): where a finished order stands (test, review, merge), its station changes, rework and "hängt".
    var station: PipelineStation?
    var trail: [PipelineStep]?
    var rework: PipelineRework?
    var stuck: PipelineStuck?
}

/// The stored payload. `queue` is nil in snapshots written before 1.2.0.
struct SeatsPayload: Codable, Equatable {
    var header: SeatsHeader
    var seats: [Seat]
    var queue: [QueueEntry]?
    /// nil in snapshots written before 1.3.0.
    var orders: [BrainOrder]?
    /// 1.8.0: nil = not reported.
    var releases: [PipelineRelease]?
    var deployments: [PipelineDeployment]?
    var jams: [PipelineJam]?
}

struct SeatsSnapshotDTO: Content, Equatable {
    let updatedAt: String
    let stale: Bool
    let header: SeatsHeader
    let seats: [Seat]
    /// 1.2.0: sorted by the server (rank, the owner's wishes; priority 1 stays in front), with `wish` where the owner wished something.
    let queue: [QueueEntry]
    /// 1.3.0: Lino's orders to the Brain in reported order (the PWA puts overdue ones first); empty without a report.
    let orders: [BrainOrder]
    /// 1.8.0: as reported; the keys are absent without a report.
    let releases: [PipelineRelease]?
    let deployments: [PipelineDeployment]?
    let jams: [PipelineJam]?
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
