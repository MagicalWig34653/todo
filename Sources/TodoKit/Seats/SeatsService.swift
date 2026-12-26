import Fluent
import Vapor

/// One business path for REST and MCP. The snapshot belongs to the account that writes it; team members see a filtered
/// copy (ADR 0049, SeatsSharing.swift). Texts are user data: filtered, single line, truncated; never logged.
struct SeatsService: Sendable {
    /// Safety bound only (card 7BBD6482): every seat of the Brain gets a figure, so there is no display limit.
    static let maxSeats = 500
    static let maxQueue = 24
    static let queueTypes = ["folge", "wartet", "rechenlauf", "pruefung"]
    static let wishActions = ["startNow", "moveFirst"]
    static let maxTags = 4
    static let maxOrders = 50
    static let verdictKinds = ["working", "waiting", "stuck", "idle"]
    /// 1.5.0: the orchestrator's German verdict codes (tools/seats.py since 1a78928d).
    static let verdictCodes = ["arbeitet": "working", "wartet_berechtigt": "waiting", "wartet_grundlos": "idle", "haengt": "stuck", "leiche": "stuck"]
    static let maxHistory = 5
    /// Queue entries the orchestrator uses for the person's orders while it sends no `orders` (tools/seats.py lino_warteschlange).
    static let ordersLabel = "Lino-Auftrag"
    static let waitingKinds = ["question", "review", "deploy", "deleteConfirm", "chat", "other"]
    static let orderStatuses = ["open", "assigned", "done", "question"]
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
        var snapshot = try row.map { try Self.dto($0, now: now, wishes: wishes) }
        if let current = snapshot { snapshot = try await withCardTitles(current) }
        return SeatsResponse(serverTime: LiveSessionService.iso(now), snapshot: snapshot,
                             visibleTo: row == nil ? [] : try await visibleTo(), instant: try await instant(), shared: try await shared(now: now))
    }

    /// 1.5.0 (Abnahme f-4db85d4a): the orchestrator reports a seat's card as its short id ("47829A7A"); where the reader may read the
    /// task (and, over MCP, the connection reaches its project), the seat shows the card's title from Todolino instead.
    /// Card titles instead of short ids, for seats and orders, and a question an order waits on ("Frage 7F3A2B1C-0D", 1.6.0): only for
    /// projects the reader (and an MCP connection) may read; anything else stays as reported.
    private func withCardTitles(_ snap: SeatsSnapshotDTO) async throws -> SeatsSnapshotDTO {
        let refs = Set(snap.orders.compactMap(Self.questionRef))
        let released = (snap.releases ?? []).flatMap { ($0.published?.cards ?? []) + ($0.pending?.cards ?? []) }.map(\.taskID)
        var ids = Set((snap.seats.map(\.taskID) + snap.orders.map(\.taskID) + released).compactMap { $0.flatMap(UUID.init(uuidString:)) })
        guard !ids.isEmpty || !refs.isEmpty else { return snap }
        var questions: [String: TaskQuestion] = [:]
        if !refs.isEmpty {
            for q in try await TaskQuestion.query(on: db).filter(\.$state == "open").all() {
                guard let id = q.id?.uuidString.uppercased(), let ref = refs.first(where: { id.hasPrefix($0) }), questions[ref] == nil else { continue }
                questions[ref] = q
                ids.insert(q.taskID)
            }
        }
        var readable = Set(try await ProjectAccess(user: user, db: db).visibleProjects().map { try $0.requireID() })
        if let allowedProjects { readable.formIntersection(allowedProjects) }
        var tasks: [UUID: TodoTask] = [:]
        for task in try await TodoTask.query(on: db).filter(\.$id ~~ Array(ids)).all() where readable.contains(task.projectID) {
            if let id = task.id { tasks[id] = task }
        }
        guard !tasks.isEmpty else { return snap }
        let seats = snap.seats.map { seat -> Seat in
            var seat = seat
            if let id = seat.taskID.flatMap(UUID.init(uuidString:)), let task = tasks[id] { seat.card = task.title }
            return seat
        }
        let orders = snap.orders.map { order -> BrainOrder in
            var order = order
            if let ref = Self.questionRef(order), let q = questions[ref], let task = tasks[q.taskID] {
                order.questionID = q.id?.uuidString
                order.question = String(q.prompt.prefix(200))
                order.taskID = q.taskID.uuidString
                order.projectID = task.projectID.uuidString
                order.card = task.title
            } else if let id = order.taskID.flatMap(UUID.init(uuidString:)), let task = tasks[id] {
                order.card = task.title
            }
            return order
        }
        func titled(_ version: PipelineVersion?) -> PipelineVersion? {
            guard var version, let cards = version.cards else { return version }
            version.cards = cards.map { card in
                var card = card
                if let id = card.taskID.flatMap(UUID.init(uuidString:)), let task = tasks[id] { card.card = task.title }
                return card
            }
            return version
        }
        let releases = snap.releases?.map { release -> PipelineRelease in
            var release = release
            release.published = titled(release.published)
            release.pending = titled(release.pending)
            return release
        }
        return SeatsSnapshotDTO(updatedAt: snap.updatedAt, stale: snap.stale, header: snap.header, seats: seats, queue: snap.queue, orders: orders,
                                releases: releases, deployments: snap.deployments, jams: snap.jams)
    }

    private static var rateLimited: Abort { Abort(.tooManyRequests, headers: ["Retry-After": "5"], reason: "rate_limited") }

    private static func dto(_ row: SeatSnapshot, now: Date, wishes: [SeatWish]) throws -> SeatsSnapshotDTO {
        let payload = try JSONDecoder().decode(SeatsPayload.self, from: Data(row.payload.utf8))
        return SeatsSnapshotDTO(updatedAt: LiveSessionService.iso(row.updatedAt), stale: now.timeIntervalSince(row.updatedAt) > staleAfter,
                                header: payload.header, seats: payload.seats, queue: ordered(payload.queue ?? [], wishes: wishes),
                                orders: payload.orders ?? [], releases: payload.releases, deployments: payload.deployments, jams: payload.jams)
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
            header.idleWithWork = idleWithWork(h["idleWithWork"])
            header.verdicts = verdictCounts(h["verdicts"])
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
            seat.activity = try text(o["activity"], max: 160)
            seat.verdict = verdict(o["verdict"])
            seat.waitingFor = try waitingFor(o["waitingFor"])
            seat.history = history(o["history"])
            seat.machine = try? MachineService.machineKey(o["machine"])
            seat.trail = pipelineTrail(o["trail"])
            seat.rework = pipelineRework(o["rework"])
            switch o["tags"] {
            case nil, .null?: break
            case .array(let tags)?:
                guard tags.count <= maxTags else { throw invalid }
                seat.tags = try tags.compactMap { try text($0, max: 40) }
            default: throw invalid
            }
            seats.append(seat)
        }
        var queue = try validateQueue(top["queue"])
        var orders = try validateOrders(top["orders"])
        if orders == nil, let q = queue, q.contains(where: isOrderEntry) {
            let rest = q.filter { !isOrderEntry($0) }
            orders = q.filter(isOrderEntry).map { linked(order(from: $0), seats: seats, queue: rest) }
            queue = rest
        }
        return SeatsPayload(header: header, seats: seats, queue: queue, orders: orders, releases: pipelineReleases(top["releases"]),
                            deployments: pipelineDeployments(top["deployments"]), jams: pipelineJams(top["jams"]))
    }

    // 1.5.0 (Abnahme f-4db85d4a B4): while the orchestrator reports the person's orders as queue entries ("Lino-Auftrag L-…",
    // reason "<text> · <state>"), they become `orders`, so they show once, in their own section. A reported `orders` list wins.

    private static func isOrderEntry(_ e: QueueEntry) -> Bool { e.priorityLabel == ordersLabel }

    static func order(from e: QueueEntry) -> BrainOrder {
        let reason = e.reason ?? ""
        let cut = reason.range(of: " · ", options: .backwards)
        let text = cut.map { String(reason[..<$0.lowerBound]) } ?? reason
        let state = cut.map { String(reason[$0.upperBound...]) } ?? ""
        let status: String
        if state.hasPrefix("vergeben") { status = "assigned" }
        else if state.hasPrefix("wartet auf") { status = "question" }
        else { status = "open" }
        var order = BrainOrder(id: e.id, text: text.isEmpty ? (e.card ?? e.id) : text, status: status)
        order.createdAt = e.since
        order.deadline = e.deadline
        if status == "assigned", let r = state.range(of: #"f-[0-9a-f]{8}"#, options: .regularExpression) { order.job = String(state[r]) }
        // 1.6.0 (Abnahme R2 N3): the reporter names the question as "Frage 7F3A2B1C-0D"; read() resolves it to the question itself.
        if status == "question", let r = state.range(of: #"Frage [0-9A-Fa-f]{8}(-[0-9A-Fa-f]{1,4})?"#, options: .regularExpression) {
            order.question = String(state[r])
        }
        order.projectID = e.projectID
        order.taskID = e.taskID
        return order
    }

    /// 1.6.0 (Abnahme R2 N3): an assigned order gets the card of the seat or queue entry that carries its job's f-ID in the same report.
    static func linked(_ order: BrainOrder, seats: [Seat], queue: [QueueEntry]) -> BrainOrder {
        guard let job = order.job, order.taskID == nil, order.card == nil else { return order }
        var order = order
        if let seat = seats.first(where: { ($0.id == job || ($0.tags ?? []).contains(job)) && ($0.taskID != nil || $0.card != nil) }) {
            order.card = seat.card; order.taskID = seat.taskID; order.projectID = order.projectID ?? seat.projectID
        } else if let entry = queue.first(where: { ($0.id == job || ($0.tags ?? []).contains(job)) && ($0.taskID != nil || $0.card != nil) }) {
            order.card = entry.card; order.taskID = entry.taskID; order.projectID = order.projectID ?? entry.projectID
        }
        return order
    }

    /// "Frage 7F3A2B1C-0D" → "7F3A2B1C-0D" (upper case), the start of the question's id.
    static func questionRef(_ order: BrainOrder) -> String? {
        guard order.status == "question", order.questionID == nil, let q = order.question,
              let r = q.range(of: #"^Frage [0-9A-Fa-f]{8}(-[0-9A-Fa-f]{1,4})?$"#, options: .regularExpression) else { return nil }
        return String(q[r].dropFirst("Frage ".count)).uppercased()
    }

    // 1.5.0: `verdict`, `history` and `header.verdicts` only decorate the picture. A value the server cannot read is dropped,
    // the report still lands (Abnahme B1: a refused report freezes the page; the reporter retries only on invalid_arguments).

    private static func verdict(_ value: JSONValue?) -> SeatVerdict? {
        guard case .object(let o)? = value else { return nil }
        if let kind = try? enumValue(o["kind"], verdictKinds) {
            return SeatVerdict(kind: kind, text: try? text(o["text"], max: 120), since: try? date(o["since"]))
        }
        // The orchestrator's form: its text is the whole marker ("wartet: Rechenlauf", "hängt seit 21:40") and its since is the
        // time of the evaluation. Keep only whom a waiting seat waits for; "hängt seit" then comes from lastSign. When the wait
        // began comes separately as `waitingSince` (1.9.0).
        guard case .string(let code)? = o["code"], let kind = verdictCodes[code] else { return nil }
        var on: String? = nil
        if kind == "waiting", let t = (try? text(o["text"], max: 120)) ?? nil {
            let rest = t.replacingOccurrences(of: #"^wartet( berechtigt)?(:| auf)?\s*"#, with: "", options: .regularExpression)
            on = rest.isEmpty ? nil : rest
        }
        let began = kind == "waiting" || kind == "idle" ? (try? date(o["waitingSince"])) ?? nil : nil
        return SeatVerdict(kind: kind, text: on, since: began)
    }

    private static func history(_ value: JSONValue?) -> [String]? {
        guard case .array(let items)? = value else { return nil }
        let steps = items.compactMap { item -> String? in
            guard case .string(let s) = item else { return nil }
            return (try? text(.string(String(s.prefix(80))), max: 80)) ?? nil
        }.suffix(maxHistory)
        return steps.isEmpty ? nil : Array(steps)
    }

    private static func verdictCounts(_ value: JSONValue?) -> SeatsVerdictCounts? {
        guard case .object(let o)? = value else { return nil }
        do {
            let v = SeatsVerdictCounts(working: try count(o["working"]), waiting: try count(o["waiting"]), stuck: try count(o["stuck"]),
                                       free: try count(o["free"]), freeDespiteReadyWork: try count(o["freeDespiteReadyWork"]))
            return v == SeatsVerdictCounts() ? nil : v
        } catch { return nil }
    }

    // 1.3.0 (cards 42EBA1D0, 382D5679). Same rule as `queue`: a malformed value rejects the whole report.

    private static func object(_ value: JSONValue?) throws -> [String: JSONValue]? {
        switch value {
        case nil, .null?: return nil
        case .object(let o)?: return o
        default: throw invalid
        }
    }

    /// 1.6.0 (agreed with the orchestrator side): `reason` is optional, and an unreadable value is dropped like the other decorations;
    /// a refused report would freeze the page.
    private static func idleWithWork(_ value: JSONValue?) -> SeatsIdleWithWork? {
        guard let o = try? object(value), let free = try? count(o["free"]), let ready = try? count(o["ready"]) else { return nil }
        let reason: String?
        do { reason = try text(o["reason"], max: 200) } catch { return nil }   // missing is fine, unreadable drops the field
        return SeatsIdleWithWork(free: free, ready: ready, reason: reason)
    }

    private static func waitingFor(_ value: JSONValue?) throws -> SeatWaitingFor? {
        guard let o = try object(value) else { return nil }
        guard let person = try text(o["person"], max: 60), let kind = try enumValue(o["kind"], waitingKinds) else { throw invalid }
        return SeatWaitingFor(person: person, personID: try uuid(o["personID"]), kind: kind, refID: try uuid(o["refID"]),
                              since: try date(o["since"]), text: try text(o["text"], max: 120))
    }

    private static func validateOrders(_ value: JSONValue?) throws -> [BrainOrder]? {
        switch value {
        case nil, .null?: return nil
        case .array(let items)?:
            guard items.count <= maxOrders else { throw invalid }
            var seen = Set<String>()
            return try items.map { item in
                guard case .object(let o) = item, let id = try text(o["id"], max: 60), seen.insert(id).inserted,
                      let body = try text(o["text"], max: 200), let status = try enumValue(o["status"], orderStatuses) else { throw invalid }
                var order = BrainOrder(id: id, text: body, status: status)
                order.number = try integer(o["number"], 1...100_000)
                order.deadline = try date(o["deadline"])
                order.createdAt = try date(o["createdAt"])
                order.doneAt = try date(o["doneAt"])
                order.job = try text(o["job"], max: 60)
                order.card = try text(o["card"], max: 200)
                order.taskID = try uuid(o["taskID"])
                order.projectID = try uuid(o["projectID"])
                order.question = try text(o["question"], max: 200)
                return order
            }
        default: throw invalid
        }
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
                e.reviewer = try text(o["reviewer"], max: 60)
                e.machine = try? MachineService.machineKey(o["machine"])
                e.station = pipelineStation(o["station"])
                e.trail = pipelineTrail(o["trail"])
                e.rework = pipelineRework(o["rework"])
                e.stuck = pipelineStuck(o["stuck"])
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

    static func integer(_ value: JSONValue?, _ range: ClosedRange<Int>) throws -> Int? {
        guard let n = try number(value, range: Double(range.lowerBound)...Double(range.upperBound)) else { return nil }
        guard n == n.rounded() else { throw invalid }
        return Int(n)
    }

    /// Length is checked on the input, then the filter runs, then whitespace is flattened to a single line.
    static func text(_ value: JSONValue?, max: Int) throws -> String? {
        switch value {
        case nil, .null?: return nil
        case .string(let s)?:
            guard let cleaned = try LiveSessionService.clean(s, max: max, reason: "invalid_seats") else { return nil }
            return SecretFilter.redact(cleaned).text.shortened(max, singleLine: true)
        default: throw invalid
        }
    }

    static func enumValue(_ value: JSONValue?, _ allowed: [String]) throws -> String? {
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

    static func count(_ value: JSONValue?) throws -> Int? {
        guard let n = try number(value, range: 0...1000) else { return nil }
        guard n == n.rounded() else { throw invalid }
        return Int(n)
    }

    static func uuid(_ value: JSONValue?) throws -> String? {
        switch value {
        case nil, .null?: return nil
        case .string(let s)?: guard let id = UUID(uuidString: s) else { throw invalid }; return id.uuidString
        default: throw invalid
        }
    }

    static func date(_ value: JSONValue?) throws -> String? {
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
