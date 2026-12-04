import Fluent
import Vapor

/// One business path for REST and MCP. The snapshot belongs to the account that writes it; team members see a filtered
/// copy (ADR 0049, SeatsSharing.swift). Texts are user data: filtered, single line, truncated; never logged.
struct SeatsService: Sendable {
    static let maxSeats = 24
    static let maxQueue = 24
    static let queueTypes = ["folge", "wartet", "rechenlauf", "pruefung"]
    static let wishActions = ["startNow", "moveFirst"]
    static let maxTags = 4
    /// At most one write per account in this window.
    static let minInterval: TimeInterval = 5
    static let staleAfter: TimeInterval = 15 * 60

    let user: User
    let db: any Database
    /// Over MCP: the projects the connection may reach. Other projects appear as `otherProject` in shared seats.
    var allowedProjects: Set<UUID>? = nil

    @discardableResult
    func report(_ raw: JSONValue) async throws -> SeatsSnapshotDTO {
        let payload = try Self.validate(raw)
        let text = String(decoding: try JSONEncoder().encode(payload), as: UTF8.self)
        let uid = try user.requireID()
        let now = ChannelService.now()

        func existing() async throws -> SeatSnapshot? { try await SeatSnapshot.query(on: db).filter(\.$userID == uid).first() }
        let row: SeatSnapshot
        if let found = try await existing() {
            guard now.timeIntervalSince(found.updatedAt) >= Self.minInterval else { throw Self.rateLimited }
            row = found
        } else {
            row = SeatSnapshot(userID: uid, payload: text, updatedAt: now)
        }
        row.payload = text; row.updatedAt = now
        do { try await row.save(on: db) }
        catch {
            // A parallel first report won the unique key: that one counts as this window's write.
            if try await existing() != nil { throw Self.rateLimited }
            throw error
        }
        // A wish ends with its entry: once the Brain no longer reports it as waiting for a seat (started, finished, dropped).
        let waiting = Set((payload.queue ?? []).filter { $0.type == "folge" }.map(\.id))
        let wishes = try await SeatWish.query(on: db).filter(\.$userID == uid).all()
        for wish in wishes where !waiting.contains(wish.entryID) { try await wish.delete(on: db) }
        try await settleInstant(payload.seats)
        return try Self.dto(row, now: now, wishes: wishes.filter { waiting.contains($0.entryID) })
    }

    /// The owner's wish for one queue entry (card 15E7AF83 part 2): `startNow` needs a free instant seat (or none reported: then the
    /// Brain decides) and no other start in flight; `moveFirst` puts the entry at the front, behind waiting priority-1 entries.
    func wish(entryID: String, action raw: JSONValue) async throws -> SeatsSnapshotDTO {
        guard case .object(let o) = raw, o.count == 1, case .string(let action)? = o["action"], Self.wishActions.contains(action) else {
            throw Abort(.badRequest, reason: "invalid_wish")
        }
        let uid = try user.requireID()
        guard let row = try await SeatSnapshot.query(on: db).filter(\.$userID == uid).first() else { throw Abort(.notFound, reason: "not_found") }
        let payload = try JSONDecoder().decode(SeatsPayload.self, from: Data(row.payload.utf8))
        guard let entry = (payload.queue ?? []).first(where: { $0.id == entryID }) else { throw Abort(.notFound, reason: "not_found") }
        guard entry.type == "folge" else { throw Abort(.conflict, reason: "not_startable") }
        let wishes = try await SeatWish.query(on: db).filter(\.$userID == uid).all()
        if action == "startNow" {
            let instant = payload.seats.first { $0.kind == "instant" }
            let promised = wishes.contains { $0.action == "startNow" && $0.entryID != entryID }
            let byHand = try await self.instant() != nil
            if promised || byHand || (instant != nil && instant?.state != "free") { throw Abort(.conflict, reason: "instant_busy") }
        }
        let now = ChannelService.now()
        if let found = wishes.first(where: { $0.entryID == entryID }) {
            found.action = action; found.createdAt = now; try await found.save(on: db)
        } else {
            try await SeatWish(userID: uid, entryID: entryID, action: action, createdAt: now).save(on: db)
        }
        let current = try await SeatWish.query(on: db).filter(\.$userID == uid).all()
        return try Self.dto(row, now: now, wishes: current)
    }

    func read() async throws -> SeatsResponse {
        let now = ChannelService.now()
        let uid = try user.requireID()
        let row = try await SeatSnapshot.query(on: db).filter(\.$userID == uid).first()
        let wishes = row == nil ? [] : try await SeatWish.query(on: db).filter(\.$userID == uid).all()
        return SeatsResponse(serverTime: LiveSessionService.iso(now), snapshot: try row.map { try Self.dto($0, now: now, wishes: wishes) },
                             visibleTo: row == nil ? [] : try await visibleTo(), instant: try await instant(), shared: try await shared(now: now))
    }

    private static var rateLimited: Abort { Abort(.tooManyRequests, headers: ["Retry-After": "5"], reason: "rate_limited") }

    private static func dto(_ row: SeatSnapshot, now: Date, wishes: [SeatWish]) throws -> SeatsSnapshotDTO {
        let payload = try JSONDecoder().decode(SeatsPayload.self, from: Data(row.payload.utf8))
        return SeatsSnapshotDTO(updatedAt: LiveSessionService.iso(row.updatedAt), stale: now.timeIntervalSince(row.updatedAt) > staleAfter,
                                header: payload.header, seats: payload.seats, queue: ordered(payload.queue ?? [], wishes: wishes))
    }

    /// Entries waiting for a seat by the Brain's rank (reported order on ties), then the owner's "moveFirst" wishes, oldest first, so the
    /// newest wish is in front: each goes behind the run of priority-1 entries at the front (a priority-1 entry itself to the very front;
    /// Lino 1BB8EFC2). Then the stuck ones (wartet, rechenlauf) and the finished ones (pruefung), each in reported order.
    static func ordered(_ queue: [QueueEntry], wishes: [SeatWish]) -> [QueueEntry] {
        let byEntry = Dictionary(wishes.map { ($0.entryID, $0) }, uniquingKeysWith: { a, _ in a })
        let marked = queue.map { e -> QueueEntry in
            var e = e
            if e.type == "folge", let w = byEntry[e.id] { e.wish = w.action; e.wishedAt = LiveSessionService.iso(w.createdAt) } else { e.wish = nil; e.wishedAt = nil }
            return e
        }
        var waiting = marked.enumerated().filter { $0.element.type == "folge" }
            .sorted { ($0.element.rank ?? Int.max, $0.offset) < ($1.element.rank ?? Int.max, $1.offset) }.map(\.element)
        let moves = wishes.filter { $0.action == "moveFirst" }.sorted { ($0.createdAt, $0.entryID) < ($1.createdAt, $1.entryID) }
        for move in moves {
            guard let index = waiting.firstIndex(where: { $0.id == move.entryID }) else { continue }
            let entry = waiting.remove(at: index)
            let target = entry.priority == 1 ? 0 : (waiting.firstIndex { $0.priority != 1 } ?? waiting.count)
            waiting.insert(entry, at: target)
        }
        return waiting + ["wartet", "rechenlauf", "pruefung"].flatMap { type in marked.filter { $0.type == type } }
    }

    // MARK: Validation

    private static var invalid: Abort { Abort(.badRequest, reason: "invalid_seats") }

    static func validate(_ raw: JSONValue) throws -> SeatsPayload {
        guard case .object(let top) = raw, case .array(let items)? = top["seats"], items.count <= maxSeats else { throw invalid }
        var header = SeatsHeader()
        switch top["header"] {
        case nil, .null?: break
        case .object(let h)?:
            header.ampel = try enumValue(h["ampel"], ["gruen", "gelb", "rot"])
            header.freeForBrain = try number(h["freeForBrain"])
            header.codexUsedPct = try number(h["codexUsedPct"], range: 0...100)
            header.codexAllowedPct = try number(h["codexAllowedPct"], range: 0...100)
            header.nextReset = try date(h["nextReset"])
            header.note = try text(h["note"], max: 200)
            header.hiddenRunning = try count(h["hiddenRunning"])
            header.hiddenFree = try count(h["hiddenFree"])
            header.hiddenBlocked = try count(h["hiddenBlocked"])
        default: throw invalid
        }
        var seen = Set<String>()
        var seats: [Seat] = []
        for item in items {
            guard case .object(let o) = item,
                  let id = try text(o["id"], max: 60), seen.insert(id).inserted,
                  let kind = try enumValue(o["kind"], ["claude", "codex", "instant"]),
                  let state = try enumValue(o["state"], ["running", "free", "blocked"]) else { throw invalid }
            var seat = Seat(id: id, kind: kind, state: state)
            seat.blockReason = try text(o["blockReason"], max: 160)
            seat.project = try text(o["project"], max: 120)
            seat.projectID = try uuid(o["projectID"])
            seat.card = try text(o["card"], max: 200)
            seat.taskID = try uuid(o["taskID"])
            seat.job = try text(o["job"], max: 160)
            seat.since = try date(o["since"])
            seat.deadline = try date(o["deadline"])
            seat.lastSign = try date(o["lastSign"])
            switch o["tags"] {
            case nil, .null?: break
            case .array(let tags)?:
                guard tags.count <= maxTags else { throw invalid }
                seat.tags = try tags.compactMap { try text($0, max: 40) }
            default: throw invalid
            }
            seats.append(seat)
        }
        return SeatsPayload(header: header, seats: seats, queue: try validateQueue(top["queue"]))
    }

    /// 1.2.0 (card 15E7AF83): at most 24 entries with unique ids; texts like the seats; rank 0-10000, priority 1-3, konto 0-1000.
    private static func validateQueue(_ value: JSONValue?) throws -> [QueueEntry]? {
        switch value {
        case nil, .null?: return nil
        case .array(let items)?:
            guard items.count <= maxQueue else { throw invalid }
            var seen = Set<String>()
            return try items.map { item in
                guard case .object(let o) = item, let id = try text(o["id"], max: 60), seen.insert(id).inserted,
                      let type = try enumValue(o["type"], queueTypes) else { throw invalid }
                var e = QueueEntry(id: id, type: type)
                e.kind = try enumValue(o["kind"], ["claude", "codex"])
                e.card = try text(o["card"], max: 200)
                e.reason = try text(o["reason"], max: 200)
                e.project = try text(o["project"], max: 120)
                e.projectID = try uuid(o["projectID"])
                e.taskID = try uuid(o["taskID"])
                e.since = try date(o["since"])
                e.deadline = try date(o["deadline"])
                e.konto = try integer(o["konto"], 0...1000)
                e.rank = try integer(o["rank"], 0...10000)
                e.priority = try integer(o["priority"], 1...3)
                e.priorityLabel = try text(o["priorityLabel"], max: 40)
                e.model = try text(o["model"], max: 60)
                switch o["tags"] {
                case nil, .null?: break
                case .array(let tags)?:
                    guard tags.count <= maxTags else { throw invalid }
                    e.tags = try tags.compactMap { try text($0, max: 40) }
                default: throw invalid
                }
                return e
            }
        default: throw invalid
        }
    }

    private static func integer(_ value: JSONValue?, _ range: ClosedRange<Int>) throws -> Int? {
        guard let n = try number(value, range: Double(range.lowerBound)...Double(range.upperBound)) else { return nil }
        guard n == n.rounded() else { throw invalid }
        return Int(n)
    }

    /// Length is checked on the input, then the filter runs, then whitespace is flattened to a single line.
    private static func text(_ value: JSONValue?, max: Int) throws -> String? {
        switch value {
        case nil, .null?: return nil
        case .string(let s)?:
            guard let cleaned = try LiveSessionService.clean(s, max: max, reason: "invalid_seats") else { return nil }
            let flat = SecretFilter.redact(cleaned).text.split(whereSeparator: { $0.isWhitespace || $0.isNewline }).joined(separator: " ")
            return flat.count > max ? String(flat.prefix(max - 1)) + "…" : flat
        default: throw invalid
        }
    }

    private static func enumValue(_ value: JSONValue?, _ allowed: [String]) throws -> String? {
        switch value {
        case nil, .null?: return nil
        case .string(let s)?: guard allowed.contains(s) else { throw invalid }; return s
        default: throw invalid
        }
    }

    private static func number(_ value: JSONValue?, range: ClosedRange<Double>? = nil) throws -> Double? {
        switch value {
        case nil, .null?: return nil
        case .number(let n)?:
            guard n.isFinite, range?.contains(n) ?? true else { throw invalid }
            return n
        default: throw invalid
        }
    }

    private static func count(_ value: JSONValue?) throws -> Int? {
        guard let n = try number(value, range: 0...1000) else { return nil }
        guard n == n.rounded() else { throw invalid }
        return Int(n)
    }

    private static func uuid(_ value: JSONValue?) throws -> String? {
        switch value {
        case nil, .null?: return nil
        case .string(let s)?: guard let id = UUID(uuidString: s) else { throw invalid }; return id.uuidString
        default: throw invalid
        }
    }

    private static func date(_ value: JSONValue?) throws -> String? {
        switch value {
        case nil, .null?: return nil
        case .string(let s)?:
            guard s.utf8.count <= 40, SystemStatusService.parseDate(s) != nil else { throw invalid }
            return s
        default: throw invalid
        }
    }
}

struct SeatsController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        routes.put("v1", "seats", use: put)
        routes.get("v1", "seats", use: get)
        routes.put("v1", "seats", "visibility", use: putVisibility)
        routes.put("v1", "seats", "instant", use: putInstant)
        routes.delete("v1", "seats", "instant", use: deleteInstant)
        routes.post("v1", "seats", "queue", ":entryID", "wish", use: postWish)
    }

    @Sendable func postWish(_ req: Request) async throws -> SeatsSnapshotDTO {
        let user = try await req.requireUser()
        guard let entryID = req.parameters.get("entryID"), !entryID.isEmpty, entryID.count <= 60 else { throw Abort(.notFound, reason: "not_found") }
        guard let body = try? req.content.decode(JSONValue.self) else { throw Abort(.badRequest, reason: "invalid_wish") }
        return try await SeatsService(user: user, db: req.db).wish(entryID: entryID, action: body)
    }

    @Sendable func putVisibility(_ req: Request) async throws -> SeatsVisibilityResponse {
        let user = try await req.requireUser()
        guard case .object(let o)? = try? req.content.decode(JSONValue.self), Set(o.keys) == ["teamID", "visible"],
              case .string(let raw)? = o["teamID"], let team = UUID(uuidString: raw), case .bool(let visible)? = o["visible"]
        else { throw Abort(.badRequest, reason: "invalid_visibility") }
        return SeatsVisibilityResponse(visibleTo: try await SeatsService(user: user, db: req.db).setVisibility(team: team, visible: visible))
    }

    @Sendable func putInstant(_ req: Request) async throws -> SeatsInstantResponse {
        let user = try await req.requireUser()
        guard case .object(let o)? = try? req.content.decode(JSONValue.self), Set(o.keys) == ["taskID"],
              case .string(let raw)? = o["taskID"], let task = UUID(uuidString: raw)
        else { throw Abort(.badRequest, reason: "invalid_instant") }
        return SeatsInstantResponse(instant: try await SeatsService(user: user, db: req.db).assignInstant(task))
    }

    @Sendable func deleteInstant(_ req: Request) async throws -> SeatsInstantResponse {
        try await SeatsService(user: try await req.requireUser(), db: req.db).withdrawInstant()
        return SeatsInstantResponse(instant: nil)
    }

    @Sendable func put(_ req: Request) async throws -> SeatsSnapshotDTO {
        let user = try await req.requireUser()
        guard let body = try? req.content.decode(JSONValue.self) else { throw Abort(.badRequest, reason: "invalid_seats") }
        return try await SeatsService(user: user, db: req.db).report(body)
    }

    @Sendable func get(_ req: Request) async throws -> SeatsResponse {
        try await SeatsService(user: try await req.requireUser(), db: req.db).read()
    }
}
