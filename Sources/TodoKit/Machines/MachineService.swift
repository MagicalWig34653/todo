import Fluent
import Vapor

// Machine view (card 4DB2D02B, docs/MACHINES.md): devices report their own measurements (MCP `report_machines`, scope
// `machines:write`); the PWA and agents read the same answer. The server never measures anything itself. One row per account
// and machine; which task runs where comes from the seats report (`seats[].machine`), not from here.

final class MachineReport: Model, @unchecked Sendable {
    static let schema = "machine_reports"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "machine_key") var key: String
    @Field(key: "payload") var payload: String
    /// Whole milliseconds; base of the write rate limit and of `stale`.
    @Field(key: "updated_at") var updatedAt: Date
    init() {}
    init(userID: UUID, key: String, payload: String, updatedAt: Date) {
        self.userID = userID; self.key = key; self.payload = payload; self.updatedAt = updatedAt
    }
}

struct CreateMachineReports: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(MachineReport.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("machine_key", .string, .required)
            .field("payload", .sql(raw: "TEXT"), .required)
            .field("updated_at", .datetime, .required)
            .unique(on: "user_id", "machine_key")
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(MachineReport.schema).delete() }
}

/// What one device reports. Every measurement is optional: what a device does not send stays unknown.
struct MachineValues: Codable, Equatable {
    var name: String?
    var kind: String?
    var cpuPercent: Double?
    var memoryUsedGB: Double?
    var memoryTotalGB: Double?
    var diskFreeGB: Double?
    var diskTotalGB: Double?
    var slotsUsed: Int?
    var slotsTotal: Int?
    /// What the device can do (e.g. "xcode", "docker"), kept as data; the UI offers nothing for it yet.
    var capabilities: [String]?
    var note: String?
}

struct MachineDTO: Content, Equatable {
    var key: String
    var name: String
    var kind: String
    /// Time of the last report; absent while the device never reported.
    var reportedAt: String?
    /// The last report is older than 15 minutes: its measurements are left out.
    var stale: Bool
    var cpuPercent: Double?
    var memoryUsedGB: Double?
    var memoryTotalGB: Double?
    var diskFreeGB: Double?
    var diskTotalGB: Double?
    var slotsUsed: Int?
    var slotsTotal: Int?
    var capabilities: [String]
    var note: String?
    /// "disk_low" when less than 10 GB or less than 5 % are free.
    var warning: String?
}

struct MachinesResponse: Content, Equatable {
    let serverTime: String
    /// Tasks set to done since `since` in the projects the reader may see.
    let doneToday: Int
    let machines: [MachineDTO]
}

struct MachineService: Sendable {
    static let kinds = ["laptop", "server", "cloud"]
    static let maxMachines = 20
    static let maxCapabilities = 20
    static let minInterval: TimeInterval = 5
    static let staleAfter: TimeInterval = SeatsService.staleAfter
    /// The orchestrator's machines: shown (as unknown) from the first seats report on, before their first own report.
    static let defaults: [(key: String, name: String, kind: String)] = [
        ("mac", "Mac", "laptop"), ("github", "GitHub", "cloud"), ("vm132", "VM132", "server"), ("vm133", "VM133", "server"),
    ]

    let user: User
    let db: any Database
    /// Over MCP: the projects the connection may reach (limits `doneToday`).
    var allowedProjects: Set<UUID>? = nil

    private static var invalid: Abort { Abort(.badRequest, reason: "invalid_machines") }

    func report(_ raw: JSONValue) async throws -> MachinesResponse {
        let (entries, removed) = try Self.validate(raw)
        let uid = try user.requireID()
        // One report of an account at a time: rate limit and machine limit are read and written together.
        try await db.transaction { tx in
            try await lockRow(table: User.schema, id: uid, on: tx)
            let now = ChannelService.now()
            let rows = try await MachineReport.query(on: tx).filter(\.$userID == uid).all()
            var byKey = Dictionary(rows.map { ($0.key, $0) }, uniquingKeysWith: { a, _ in a })
            // Check every limit before the first write: a refused report changes nothing.
            for (key, _) in entries {
                if let row = byKey[key], now.timeIntervalSince(row.updatedAt) < Self.minInterval {
                    throw Abort(.tooManyRequests, headers: ["Retry-After": "5"], reason: "rate_limited")
                }
            }
            let keys = Set(byKey.keys).union(entries.map(\.0)).subtracting(removed)
            guard keys.count <= Self.maxMachines else { throw Abort(.badRequest, reason: "too_many_machines") }
            for key in removed { if let row = byKey.removeValue(forKey: key) { try await row.delete(on: tx) } }
            for (key, values) in entries {
                let payload = String(decoding: try JSONEncoder().encode(values), as: UTF8.self)
                let row = byKey[key] ?? MachineReport(userID: uid, key: key, payload: payload, updatedAt: now)
                row.payload = payload; row.updatedAt = now
                try await row.save(on: tx)
            }
        }
        return try await read()
    }

    func read(since: Date? = nil) async throws -> MachinesResponse {
        let uid = try user.requireID()
        let now = ChannelService.now()
        let rows = try await MachineReport.query(on: db).filter(\.$userID == uid).all()
        let reports = try await SeatSnapshot.query(on: db).filter(\.$userID == uid).count()
        var known: [(key: String, name: String, kind: String)] = rows.isEmpty && reports == 0 ? [] : Self.defaults
        let standard = Set(known.map(\.key))
        known += rows.filter { !standard.contains($0.key) }.sorted { $0.key < $1.key }.map { (key: $0.key, name: $0.key, kind: "server") }
        let byKey = Dictionary(rows.map { ($0.key, $0) }, uniquingKeysWith: { a, _ in a })
        let machines = try known.map { entry -> MachineDTO in
            var dto = MachineDTO(key: entry.key, name: entry.name, kind: entry.kind, reportedAt: nil, stale: false, capabilities: [])
            guard let row = byKey[entry.key] else { return dto }
            let v = try JSONDecoder().decode(MachineValues.self, from: Data(row.payload.utf8))
            dto.name = v.name ?? dto.name
            dto.kind = v.kind ?? dto.kind
            dto.capabilities = v.capabilities ?? []
            dto.reportedAt = LiveSessionService.iso(row.updatedAt)
            dto.stale = now.timeIntervalSince(row.updatedAt) > Self.staleAfter
            guard !dto.stale else { return dto }
            dto.cpuPercent = v.cpuPercent
            dto.memoryUsedGB = v.memoryUsedGB; dto.memoryTotalGB = v.memoryTotalGB
            dto.diskFreeGB = v.diskFreeGB; dto.diskTotalGB = v.diskTotalGB
            dto.slotsUsed = v.slotsUsed; dto.slotsTotal = v.slotsTotal
            dto.note = v.note
            if let free = v.diskFreeGB, free < 10 || v.diskTotalGB.map({ $0 > 0 && free / $0 < 0.05 }) == true { dto.warning = "disk_low" }
            return dto
        }
        return MachinesResponse(serverTime: LiveSessionService.iso(now), doneToday: try await doneCount(since: since ?? Self.utcMidnight(now)),
                                machines: machines)
    }

    private static func utcMidnight(_ now: Date) -> Date {
        Date(timeIntervalSince1970: (now.timeIntervalSince1970 / 86_400).rounded(.down) * 86_400)
    }

    private func doneCount(since: Date) async throws -> Int {
        var readable = Set(try await ProjectAccess(user: user, db: db).visibleProjects().map { try $0.requireID() })
        if let allowedProjects { readable.formIntersection(allowedProjects) }
        guard !readable.isEmpty else { return 0 }
        return try await TodoTask.query(on: db).filter(\.$projectID ~~ Array(readable))
            .filter(\.$status == "done").filter(\.$updatedAt >= since).count()
    }

    // MARK: Validation

    /// Strict: an unknown key or an unreadable value rejects the whole report, nothing is written.
    static func validate(_ raw: JSONValue) throws -> (entries: [(String, MachineValues)], removed: Set<String>) {
        guard case .object(let top) = raw, Set(top.keys).isSubset(of: ["machines", "remove"]) else { throw invalid }
        var seen = Set<String>()
        var entries: [(String, MachineValues)] = []
        switch top["machines"] {
        case nil, .null?: break
        case .array(let items)?:
            guard items.count <= maxMachines else { throw invalid }
            for item in items {
                guard case .object(let o) = item, Set(o.keys).isSubset(of: fields) else { throw invalid }
                let key = try machineKey(o["key"])
                guard seen.insert(key).inserted else { throw invalid }
                var v = MachineValues()
                v.name = try text(o["name"], max: 60)
                v.note = try text(o["note"], max: 80)
                switch o["kind"] {
                case nil, .null?: break
                case .string(let s)? where kinds.contains(s): v.kind = s
                default: throw invalid
                }
                v.cpuPercent = try number(o["cpuPercent"], max: 100)
                v.memoryUsedGB = try number(o["memoryUsedGB"])
                v.memoryTotalGB = try number(o["memoryTotalGB"])
                v.diskFreeGB = try number(o["diskFreeGB"])
                v.diskTotalGB = try number(o["diskTotalGB"])
                v.slotsUsed = try number(o["slotsUsed"], max: 10_000).map { Int($0) }
                v.slotsTotal = try number(o["slotsTotal"], max: 10_000).map { Int($0) }
                switch o["capabilities"] {
                case nil, .null?: break
                case .array(let list)?:
                    guard list.count <= maxCapabilities else { throw invalid }
                    v.capabilities = try list.compactMap { try text($0, max: 40) }
                default: throw invalid
                }
                entries.append((key, v))
            }
        default: throw invalid
        }
        var removed = Set<String>()
        switch top["remove"] {
        case nil, .null?: break
        case .array(let list)?:
            guard list.count <= maxMachines else { throw invalid }
            removed = Set(try list.map { try machineKey($0) })
        default: throw invalid
        }
        guard !entries.isEmpty || !removed.isEmpty, removed.isDisjoint(with: seen) else { throw invalid }
        return (entries, removed)
    }

    private static let fields: Set<String> = ["key", "name", "kind", "cpuPercent", "memoryUsedGB", "memoryTotalGB", "diskFreeGB", "diskTotalGB",
                                              "slotsUsed", "slotsTotal", "capabilities", "note"]

    static func machineKey(_ value: JSONValue?) throws -> String {
        guard case .string(let s)? = value, s.range(of: #"^[a-z0-9][a-z0-9-]{0,39}\z"#, options: .regularExpression) != nil else { throw invalid }
        return s
    }

    private static func text(_ value: JSONValue?, max: Int) throws -> String? {
        switch value {
        case nil, .null?: return nil
        case .string(let s)?:
            guard let cleaned = try LiveSessionService.clean(s, max: max, reason: "invalid_machines") else { return nil }
            return SecretFilter.redact(cleaned).text.shortened(max, singleLine: true)
        default: throw invalid
        }
    }

    private static func number(_ value: JSONValue?, max: Double = 1_000_000) throws -> Double? {
        switch value {
        case nil, .null?: return nil
        case .number(let n)? where n.isFinite && n >= 0 && n <= max: return n
        default: throw invalid
        }
    }
}

struct MachinesController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws { routes.get("v1", "machines", use: get) }

    /// Read only: devices write over MCP with their own connection (scope `machines:write`), never through a browser session.
    @Sendable func get(_ req: Request) async throws -> MachinesResponse {
        let since = req.query[String.self, at: "since"].flatMap(SystemStatusService.parseDate)
        return try await MachineService(user: try await req.requireUser(), db: req.db).read(since: since)
    }
}
