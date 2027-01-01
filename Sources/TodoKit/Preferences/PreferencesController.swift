import Fluent
import Vapor

struct AppearancePreferences: Content, Equatable {
    var colorScheme: String
    var accent: String
    var accentCustomHex: String?
    var glow: String

    static let defaults = AppearancePreferences(colorScheme: "system", accent: "orange", accentCustomHex: nil, glow: "subtle")
    static let colorSchemes: Set<String> = ["system", "light", "cream", "dark"]
    static let glows: Set<String> = ["off", "subtle", "medium", "strong"]
    static let accents: Set<String> = [
        "blue", "teal", "violet", "green", "orange", "pink", "graphite", "indigo", "navy", "purple", "magenta",
        "crimson", "forest", "petrol", "bronze", "wine", "slate", "cocoa", "olive", "ocean", "ink", "custom",
    ]
}

/// One dashboard widget of the start page: its place in the list is its order, `visible` shows or hides it, `size` is how wide it is drawn.
struct DashboardWidget: Content, Equatable {
    var id: String
    var visible: Bool
    var size: String
}

/// Per-account dashboard layout (card 6D4BB1C9). Widgets missing from the list are appended by the client with their defaults,
/// so a new widget in a later release appears without migrating stored rows.
struct DashboardPreferences: Content, Equatable {
    var widgets: [DashboardWidget]

    static let widgetIDs = ["greeting", "openTasks", "projects", "forYou", "nextDone", "dueThisWeek", "activity", "utilization", "flow"]
    static let sizes: Set<String> = ["small", "medium", "large"]
    static let defaults = DashboardPreferences(widgets: widgetIDs.map { id in
        // Same order and sizes as the PWA's own defaults (web/src/lib/dashboard.ts).
        DashboardWidget(id: id, visible: true, size: ["greeting", "openTasks", "flow"].contains(id) ? "large" : id == "projects" ? "medium" : "small")
    })

    /// Strict validation: known unique ids, known sizes, exact keys, at most one entry per widget.
    static func validated(_ raw: Any) throws -> DashboardPreferences {
        guard let d = raw as? [String: Any], Set(d.keys) == ["widgets"], let list = d["widgets"] as? [[String: Any]], list.count <= widgetIDs.count else {
            throw Abort(.badRequest, reason: "invalid_preferences")
        }
        var seen = Set<String>()
        var widgets: [DashboardWidget] = []
        for item in list {
            guard Set(item.keys) == ["id", "visible", "size"], let id = item["id"] as? String, widgetIDs.contains(id), seen.insert(id).inserted,
                let visible = item["visible"] as? Bool, let size = item["size"] as? String, sizes.contains(size)
            else { throw Abort(.badRequest, reason: "invalid_preferences") }
            widgets.append(DashboardWidget(id: id, visible: visible, size: size))
        }
        return DashboardPreferences(widgets: widgets)
    }
}

/// What the gauge of the desktop device rail shows: today's done tasks, the agents' seats or their load (card A7041CE6).
struct RailPreferences: Content, Equatable {
    var gauge: String

    static let gauges: Set<String> = ["day", "agents", "load"]
    static let defaults = RailPreferences(gauge: "day")

    static func validated(_ raw: Any) throws -> RailPreferences {
        guard let d = raw as? [String: Any], Set(d.keys) == ["gauge"], let gauge = d["gauge"] as? String, gauges.contains(gauge) else {
            throw Abort(.badRequest, reason: "invalid_preferences")
        }
        return RailPreferences(gauge: gauge)
    }
}

/// How "Für dich" shows what waits: the decision stack (default) or the list (card 2D66CC0A).
struct ForYouPreferences: Content, Equatable {
    var decisionStack: Bool

    static let defaults = ForYouPreferences(decisionStack: true)

    static func validated(_ raw: Any) throws -> ForYouPreferences {
        guard let d = raw as? [String: Any], Set(d.keys) == ["decisionStack"], let flag = d["decisionStack"] as? Bool else {
            throw Abort(.badRequest, reason: "invalid_preferences")
        }
        return ForYouPreferences(decisionStack: flag)
    }
}

/// The stored document. Top-level sections are namespaced so later preference groups need no new endpoint.
struct PreferencesDocument: Content, Equatable {
    static let currentVersion = 2
    var version: Int
    var appearance: AppearancePreferences
    /// Absent in version 1 documents and in requests of older clients; an absent value keeps what is stored (see `put`).
    var dashboard: DashboardPreferences?
    /// Absent like `dashboard`: keeps what is stored.
    var rail: RailPreferences?
    /// Absent like `dashboard`: keeps what is stored.
    var forYou: ForYouPreferences?

    static let defaults = PreferencesDocument(version: currentVersion, appearance: .defaults, dashboard: nil, rail: nil, forYou: nil)

    /// Strict validation of a client document: exact keys, known enum values, hex colour exactly for `custom`.
    static func validated(from data: Data) throws -> PreferencesDocument {
        guard let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw Abort(.badRequest, reason: "invalid_preferences")
        }
        guard Set(root.keys).isSubset(of: ["version", "appearance", "dashboard", "rail", "forYou"]) else { throw Abort(.badRequest, reason: "unknown_preferences_key") }
        guard let version = root["version"] as? Int, version >= 1, version <= currentVersion else {
            throw Abort(.badRequest, reason: "unsupported_preferences_version")
        }
        guard let a = root["appearance"] as? [String: Any],
            Set(a.keys).isSubset(of: ["colorScheme", "accent", "accentCustomHex", "glow"]),
            let scheme = a["colorScheme"] as? String, AppearancePreferences.colorSchemes.contains(scheme),
            let accent = a["accent"] as? String, AppearancePreferences.accents.contains(accent),
            let glow = a["glow"] as? String, AppearancePreferences.glows.contains(glow)
        else { throw Abort(.badRequest, reason: "invalid_preferences") }
        var hex: String?
        if let raw = a["accentCustomHex"], !(raw is NSNull) {
            guard let s = raw as? String, s.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil else {
                throw Abort(.badRequest, reason: "invalid_preferences")
            }
            hex = s.uppercased()
        }
        guard (accent == "custom") == (hex != nil) else { throw Abort(.badRequest, reason: "invalid_preferences") }
        var dashboard: DashboardPreferences?
        if let raw = root["dashboard"] { dashboard = try DashboardPreferences.validated(raw) }
        var rail: RailPreferences?
        if let raw = root["rail"] { rail = try RailPreferences.validated(raw) }
        var forYou: ForYouPreferences?
        if let raw = root["forYou"] { forYou = try ForYouPreferences.validated(raw) }
        return PreferencesDocument(version: currentVersion, appearance: .init(colorScheme: scheme, accent: accent, accentCustomHex: hex, glow: glow), dashboard: dashboard, rail: rail, forYou: forYou)
    }

    /// Upgrades a stored document of an older schema version: version 1 has no dashboard layout (defaults apply).
    static func migrated(version: Int, document: String) throws -> PreferencesDocument {
        guard let data = document.data(using: .utf8) else { throw Abort(.internalServerError) }
        switch version {
        case 1, 2: return try JSONDecoder().decode(PreferencesDocument.self, from: data)
        default: throw Abort(.internalServerError, reason: "unknown_stored_preferences_version")
        }
    }
}

struct PreferencesResponse: Content {
    var version: Int
    var appearance: AppearancePreferences
    var dashboard: DashboardPreferences
    var rail: RailPreferences
    var forYou: ForYouPreferences
    /// 0 while nothing was stored (defaults apply).
    var revision: Int
    var updatedAt: Date?
}

struct PreferencesController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        routes.get("v1", "me", "preferences", use: get)
        routes.put("v1", "me", "preferences", use: put)
    }

    static func response(_ row: UserPreferences?) throws -> PreferencesResponse {
        guard let row else {
            return PreferencesResponse(version: PreferencesDocument.currentVersion, appearance: .defaults, dashboard: .defaults, rail: .defaults, forYou: .defaults, revision: 0, updatedAt: nil)
        }
        let doc = try PreferencesDocument.migrated(version: row.version, document: row.document)
        return PreferencesResponse(version: doc.version, appearance: doc.appearance, dashboard: doc.dashboard ?? .defaults, rail: doc.rail ?? .defaults, forYou: doc.forYou ?? .defaults, revision: row.revision, updatedAt: row.updatedAt)
    }

    /// Shared by `PUT /v1/me/preferences` and the MCP tool `update_settings`. `expectedRevision` (MCP) makes a stale write fail with 409 `version_conflict`.
    static func save(_ doc: PreferencesDocument, userID: UUID, expectedRevision: Int?, on database: any Database) async throws -> UserPreferences {
        let text = String(decoding: try JSONEncoder().encode(doc), as: UTF8.self)
        return try await database.transaction { db -> UserPreferences in
            try await lockRow(table: User.schema, id: userID, on: db)
            let existing = try await UserPreferences.query(on: db).filter(\.$userID == userID).first()
            if let expectedRevision, expectedRevision != (existing?.revision ?? 0) { throw Abort(.conflict, reason: "version_conflict") }
            let row = existing ?? UserPreferences()
            row.userID = userID
            row.version = doc.version
            row.document = text
            row.revision = (existing?.revision ?? 0) + 1
            row.updatedAt = Date()
            try await row.save(on: db)
            return row
        }
    }

    @Sendable func get(_ req: Request) async throws -> PreferencesResponse {
        let userID = try await req.requireUser().requireID()
        return try Self.response(try await UserPreferences.query(on: req.db).filter(\.$userID == userID).first())
    }

    @Sendable func put(_ req: Request) async throws -> PreferencesResponse {
        let userID = try await req.requireUser().requireID()
        guard let buffer = req.body.data, buffer.readableBytes <= 4096 else { throw Abort(.badRequest, reason: "invalid_preferences") }
        var doc = try PreferencesDocument.validated(from: Data(buffer.readableBytesView))
        // Clients that send only their part (older ones, the appearance settings) must not wipe the other stored sections.
        if doc.dashboard == nil || doc.rail == nil || doc.forYou == nil, let stored = try await UserPreferences.query(on: req.db).filter(\.$userID == userID).first() {
            let kept = try PreferencesDocument.migrated(version: stored.version, document: stored.document)
            doc.dashboard = doc.dashboard ?? kept.dashboard
            doc.rail = doc.rail ?? kept.rail
            doc.forYou = doc.forYou ?? kept.forYou
        }
        let row = try await Self.save(doc, userID: userID, expectedRevision: nil, on: req.db)
        return try Self.response(row)
    }
}
