import Fluent
import Vapor

// Seats for team members (card EF38C247, ADR 0049, contracts/seats.yaml 1.1.0). The server filters: a member never receives
// the Brain's display texts (project, card, job, tags, block reason, header); project and card names come from Todolino and
// only for projects the member (and, over MCP, the connection) can read right now.

/// The owner's explicit choice per team. Absent row: teams the owner manages see the seats, others do not (P1).
final class SeatVisibility: Model, @unchecked Sendable {
    static let schema = "seat_visibility"
    @ID(key: .id) var id: UUID?
    @Field(key: "owner_id") var ownerID: UUID
    @Field(key: "team_id") var teamID: UUID
    @Field(key: "visible") var visible: Bool
    init() {}
    init(ownerID: UUID, teamID: UUID, visible: Bool) { self.ownerID = ownerID; self.teamID = teamID; self.visible = visible }
}

struct CreateSeatVisibility: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(SeatVisibility.schema).id()
            .field("owner_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("team_id", .uuid, .required, .references(Team.schema, "id", onDelete: .cascade))
            .field("visible", .bool, .required)
            .unique(on: "owner_id", "team_id")
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(SeatVisibility.schema).delete() }
}

struct SeatsTeamVisibility: Content, Equatable {
    let teamID: String
    let teamName: String
    let memberCount: Int
    let visible: Bool
    let isDefault: Bool
}

struct SeatsVisibilityResponse: Content { let visibleTo: [SeatsTeamVisibility] }

/// `total`/`free`/`running`/`blocked` count the shared tiles. 1.7.0 (Abnahme f-4db85d4a R4 A1): the seats the Brain reports only as a number
/// (`header.hidden*`), as numbers only and left out when zero, so a member's seat line matches the owner's without naming any project.
struct SharedSeatCounts: Content, Equatable {
    let total: Int; let free: Int; let running: Int; let blocked: Int
    var hiddenRunning: Int? = nil
    var hiddenFree: Int? = nil
    var hiddenBlocked: Int? = nil
}

/// A filtered seat. Optional fields are omitted when nil (synthesized Codable), so nothing is sent that a member may not see.
struct SharedSeat: Content, Equatable {
    var id: String
    var kind: String
    var state: String
    var blockCategory: String?
    var otherProject: Bool
    var project: String?
    var projectID: String?
    var card: String?
    var taskID: String?
    var since: String?
    var deadline: String?
    var lastSign: String?
    /// 1.5.0 (Lino 4.12. 14:25, card 42EBA1D0): only for projects the member may read: what runs now (`activity`, else the
    /// Brain's `job` sentence), the verdict, the last steps and whom the seat waits for.
    var activity: String?
    var verdict: SeatVerdict?
    var history: [String]?
    var waitingFor: SeatWaitingFor?
}

/// A queue entry for members (1.2.0, C10D41E1 chapter seats): place, type, priority and deadline; project and card from Todolino only
/// when readable. Never: the Brain's reason, card or project text, model, account, tags, the owner's wish or the entry id.
struct SharedQueueEntry: Content, Equatable {
    var position: Int
    var type: String
    var otherProject: Bool
    var priority: Int?
    var project: String?
    var projectID: String?
    var card: String?
    var taskID: String?
    var deadline: String?
}

struct SharedSeats: Content, Equatable {
    let ownerID: String
    let ownerName: String
    let teamID: String
    let teamName: String
    let updatedAt: String
    let stale: Bool
    let counts: SharedSeatCounts
    let seats: [SharedSeat]
    /// 1.2.0: the owner's queue in the owner's order (wishes count), without finished entries; those only as the number `checking`.
    let queue: [SharedQueueEntry]
    let checking: Int
}

extension SeatsService {
    /// "Wochenziel", "5-h-Fenster", "Maschine belastet", "Platte", "…Kontingent…"; anything else (and no reason) is "other".
    static func blockCategory(_ reason: String?) -> String {
        let r = (reason ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        if r.hasPrefix("wochenziel") { return "weeklyGoal" }
        if r.hasPrefix("5-h-fenster") || r.hasPrefix("5h-fenster") || r.hasPrefix("5-h fenster") { return "timeWindow" }
        if r.hasPrefix("maschine belastet") { return "machineLoad" }
        if r.hasPrefix("platte") { return "disk" }
        if r.contains("kontingent") { return "quota" }   // 1.6.0 (Abnahme R2 N5): Codex-Wochenkontingent, Kontingent gedeckelt
        return "other"
    }

    /// The reported name only in the form "<kind>-<number>" (claude-2), otherwise "Platz n" (position among the shared seats).
    static func sharedName(_ seat: Seat, position: Int) -> String {
        let parts = seat.id.split(separator: "-", omittingEmptySubsequences: false)
        if parts.count == 2, parts[0] == Substring(seat.kind), (1...3).contains(parts[1].count), parts[1].allSatisfy(\.isASCII), parts[1].allSatisfy(\.isNumber) {
            return seat.id
        }
        return "Platz \(position)"
    }

    /// Owner side: the teams the account is an accepted member of and whether they see its seats.
    func visibleTo() async throws -> [SeatsTeamVisibility] {
        let uid = try user.requireID()
        let own = try await TeamMembership.query(on: db).filter(\.$userID == uid).filter(\.$accepted == true).all()
        guard !own.isEmpty else { return [] }
        let teamIDs = own.map(\.teamID)
        let teams = try await Team.query(on: db).filter(\.$id ~~ teamIDs).all()
        let members = try await TeamMembership.query(on: db).filter(\.$teamID ~~ teamIDs).filter(\.$accepted == true).filter(\.$userID != uid).all()
        let settings = try await SeatVisibility.query(on: db).filter(\.$ownerID == uid).filter(\.$teamID ~~ teamIDs).all()
        let choice = Dictionary(settings.map { ($0.teamID, $0.visible) }, uniquingKeysWith: { a, _ in a })
        let admin = Dictionary(own.map { ($0.teamID, $0.isAdmin) }, uniquingKeysWith: { a, b in a || b })
        return try teams.map { team in
            let id = try team.requireID()
            return SeatsTeamVisibility(teamID: id.uuidString, teamName: team.name, memberCount: members.filter { $0.teamID == id }.count,
                                       visible: choice[id] ?? admin[id] ?? false, isDefault: choice[id] == nil)
        }.sorted { ($0.teamName.lowercased(), $0.teamID) < ($1.teamName.lowercased(), $1.teamID) }
    }

    func setVisibility(team: UUID, visible: Bool) async throws -> [SeatsTeamVisibility] {
        let uid = try user.requireID()
        _ = try await SharingAccess(user: user, db: db).requireTeam(team)
        if let row = try await SeatVisibility.query(on: db).filter(\.$ownerID == uid).filter(\.$teamID == team).first() {
            row.visible = visible; try await row.save(on: db)
        } else {
            try await SeatVisibility(ownerID: uid, teamID: team, visible: visible).save(on: db)
        }
        return try await visibleTo()
    }

    /// Member side: other accounts' snapshots this account sees through a shared team, filtered.
    func shared(now: Date) async throws -> [SharedSeats] {
        let uid = try user.requireID()
        let mine = try await TeamMembership.query(on: db).filter(\.$userID == uid).filter(\.$accepted == true).all()
        guard !mine.isEmpty else { return [] }
        let teamIDs = Array(Set(mine.map(\.teamID)))
        let others = try await TeamMembership.query(on: db).filter(\.$teamID ~~ teamIDs).filter(\.$accepted == true).filter(\.$userID != uid).all()
        guard !others.isEmpty else { return [] }
        let snapshots = try await SeatSnapshot.query(on: db).filter(\.$userID ~~ Array(Set(others.map(\.userID)))).all()
        guard !snapshots.isEmpty else { return [] }
        let owners = Array(Set(snapshots.map(\.userID)))
        let settings = try await SeatVisibility.query(on: db).filter(\.$ownerID ~~ owners).filter(\.$teamID ~~ teamIDs).all()
        let teams = Dictionary(try await Team.query(on: db).filter(\.$id ~~ teamIDs).all().map { (try $0.requireID(), $0.name) }, uniquingKeysWith: { a, _ in a })
        let people = Dictionary(try await User.query(on: db).filter(\.$id ~~ owners).all().map { (try $0.requireID(), $0) }, uniquingKeysWith: { a, _ in a })

        // Projects readable right now (and allowed for the connection over MCP).
        var readable = Dictionary(try await ProjectAccess(user: user, db: db).visibleProjects().map { (try $0.requireID(), $0) }, uniquingKeysWith: { a, _ in a })
        if let allowedProjects { readable = readable.filter { allowedProjects.contains($0.key) } }

        var blocks: [(name: String, owner: UUID, team: (id: UUID, name: String), row: SeatSnapshot, payload: SeatsPayload)] = []
        for row in snapshots {
            guard let owner = people[row.userID], !owner.isLocked else { continue }
            let via = others.filter { $0.userID == row.userID }.filter { m in
                settings.first { $0.ownerID == row.userID && $0.teamID == m.teamID }?.visible ?? m.isAdmin
            }.compactMap { m in teams[m.teamID].map { (id: m.teamID, name: $0) } }
                .sorted { ($0.name.lowercased(), $0.id.uuidString) < ($1.name.lowercased(), $1.id.uuidString) }
            guard let team = via.first else { continue }
            let payload = try JSONDecoder().decode(SeatsPayload.self, from: Data(row.payload.utf8))
            blocks.append((owner.displayName, row.userID, team, row, payload))
        }
        guard !blocks.isEmpty else { return [] }

        let ownerWishes = try await SeatWish.query(on: db).filter(\.$userID ~~ blocks.map(\.owner)).all()
        let queues = Dictionary(blocks.map { block in
            (block.owner, Self.ordered(block.payload.queue ?? [], wishes: ownerWishes.filter { $0.userID == block.owner }))
        }, uniquingKeysWith: { a, _ in a })
        let refs = blocks.flatMap { $0.payload.seats.map { ($0.projectID, $0.taskID) } } + queues.values.flatMap { $0.map { ($0.projectID, $0.taskID) } }
        let taskIDs = refs.compactMap { pair -> UUID? in
            guard let p = pair.0.flatMap(UUID.init(uuidString:)), readable[p] != nil else { return nil }
            return pair.1.flatMap(UUID.init(uuidString:))
        }
        let tasks = taskIDs.isEmpty ? [:] : Dictionary(try await TodoTask.query(on: db).filter(\.$id ~~ Array(Set(taskIDs))).all().map { (try $0.requireID(), $0) }, uniquingKeysWith: { a, _ in a })

        return blocks.sorted { ($0.name.lowercased(), $0.owner.uuidString) < ($1.name.lowercased(), $1.owner.uuidString) }.map { block in
            let visible = block.payload.seats.filter { $0.kind != "instant" }
            let seats = visible.enumerated().map { index, seat -> SharedSeat in
                var out = SharedSeat(id: Self.sharedName(seat, position: index + 1), kind: seat.kind, state: seat.state, otherProject: false)
                if seat.state == "blocked" { out.blockCategory = Self.blockCategory(seat.blockReason) }
                if let pid = seat.projectID.flatMap(UUID.init(uuidString:)), let project = readable[pid] {
                    out.project = project.name; out.projectID = pid.uuidString
                    if let tid = seat.taskID.flatMap(UUID.init(uuidString:)), let task = tasks[tid], task.projectID == pid {
                        out.card = task.title; out.taskID = tid.uuidString
                    }
                    out.since = seat.since; out.deadline = seat.deadline; out.lastSign = seat.lastSign
                    if seat.state == "running" {
                        out.activity = seat.activity ?? seat.job; out.verdict = seat.verdict; out.history = seat.history; out.waitingFor = seat.waitingFor
                    }
                } else {
                    out.otherProject = seat.state == "running" || seat.projectID != nil || seat.project != nil || seat.card != nil || seat.taskID != nil || seat.job != nil
                }
                return out
            }
            let header = block.payload.header
            let positive = { (n: Int?) -> Int? in (n ?? 0) > 0 ? n : nil }
            let counts = SharedSeatCounts(total: seats.count, free: seats.filter { $0.state == "free" }.count,
                                          running: seats.filter { $0.state == "running" }.count, blocked: seats.filter { $0.state == "blocked" }.count,
                                          hiddenRunning: positive(header.hiddenRunning), hiddenFree: positive(header.hiddenFree),
                                          hiddenBlocked: positive(header.hiddenBlocked))
            let ownQueue = queues[block.owner] ?? []
            let queue = ownQueue.filter { $0.type != "pruefung" }.enumerated().map { index, entry -> SharedQueueEntry in
                var out = SharedQueueEntry(position: index + 1, type: entry.type, otherProject: false, priority: entry.priority, deadline: entry.deadline)
                if let pid = entry.projectID.flatMap(UUID.init(uuidString:)), let project = readable[pid] {
                    out.project = project.name; out.projectID = pid.uuidString
                    if let tid = entry.taskID.flatMap(UUID.init(uuidString:)), let task = tasks[tid], task.projectID == pid {
                        out.card = task.title; out.taskID = tid.uuidString
                    }
                } else {
                    out.otherProject = true
                }
                return out
            }
            return SharedSeats(ownerID: block.owner.uuidString, ownerName: block.name, teamID: block.team.id.uuidString, teamName: block.team.name,
                               updatedAt: LiveSessionService.iso(block.row.updatedAt), stale: now.timeIntervalSince(block.row.updatedAt) > Self.staleAfter,
                               counts: counts, seats: seats, queue: queue, checking: ownQueue.filter { $0.type == "pruefung" }.count)
        }
    }
}
