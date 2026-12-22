import Fluent
import Vapor

// Night's rest for calls per account (card A9A5A6F2, contracts/calls.yaml). Kept in its own table behind a session-only
// route: the preferences document is writable through MCP `update_settings`, and a caller must not move its own limit.

/// One row per account; without a row the server default (`QuietHours`) applies.
final class CallSettings: Model, @unchecked Sendable {
    static let schema = "call_settings"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    /// Minutes after midnight, Berlin wall clock.
    @Field(key: "quiet_start") var quietStart: Int
    @Field(key: "quiet_end") var quietEnd: Int
    @Field(key: "updated_at") var updatedAt: Date
    init() {}

    static func find(userID: UUID, on db: any Database) async throws -> CallSettings? {
        try await CallSettings.query(on: db).filter(\.$userID == userID).first()
    }

    /// `base` (clock, time zone, default window) with the stored window of the account that would ring.
    static func quietHours(userID: UUID, base: QuietHours, on db: any Database) async throws -> QuietHours {
        var hours = base
        if let row = try await find(userID: userID, on: db) {
            hours.startMinute = row.quietStart
            hours.endMinute = row.quietEnd
        }
        return hours
    }
}

struct CreateCallSettings: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(CallSettings.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .unique(on: "user_id")
            .field("quiet_start", .int, .required)
            .field("quiet_end", .int, .required)
            .field("updated_at", .datetime, .required).create()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(CallSettings.schema).delete()
    }
}

struct CallSettingsDTO: Content, Equatable {
    let quietStart: String
    let quietEnd: String
    let timeZone: String
    /// nil while nothing is stored.
    let updatedAt: Date?

    init(_ row: CallSettings?, defaults: QuietHours) {
        quietStart = Self.text(row?.quietStart ?? defaults.startMinute)
        quietEnd = Self.text(row?.quietEnd ?? defaults.endMinute)
        timeZone = defaults.timeZone.identifier
        updatedAt = row?.updatedAt
    }

    /// The contract keeps `updatedAt` present as null, which the synthesized encoding would omit.
    func encode(to encoder: any Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(quietStart, forKey: .quietStart)
        try container.encode(quietEnd, forKey: .quietEnd)
        try container.encode(timeZone, forKey: .timeZone)
        try container.encode(updatedAt, forKey: .updatedAt)
    }

    private static func text(_ minute: Int) -> String { String(format: "%02d:%02d", minute / 60, minute % 60) }
}

struct PutCallSettingsRequest: Content {
    var quietStart: String
    var quietEnd: String

    /// Minutes after midnight of both ends; `HH:MM` from 00:00 to 23:59, and the two must differ.
    func minutes() throws -> (start: Int, end: Int) {
        guard let start = Self.minute(quietStart), let end = Self.minute(quietEnd), start != end else {
            throw Abort(.badRequest, reason: "invalid_quiet_hours")
        }
        return (start, end)
    }

    private static func minute(_ text: String) -> Int? {
        guard text.range(of: #"\A([01][0-9]|2[0-3]):[0-5][0-9]\z"#, options: .regularExpression) != nil,
              let hour = Int(text.prefix(2)), let minute = Int(text.suffix(2)) else { return nil }
        return hour * 60 + minute
    }
}

/// Person session only: OAuth/MCP and runner tokens get 403 `session_required`. There is deliberately no MCP tool.
struct CallSettingsController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        routes.get("v1", "me", "call-settings", use: get)
        routes.put("v1", "me", "call-settings", use: put)
    }

    @Sendable func get(_ req: Request) async throws -> CallSettingsDTO {
        let userID = try await req.requirePersonSession().requireID()
        return CallSettingsDTO(try await CallSettings.find(userID: userID, on: req.db), defaults: req.application.callQuietHours)
    }

    @Sendable func put(_ req: Request) async throws -> CallSettingsDTO {
        let userID = try await req.requirePersonSession().requireID()
        guard let body = try? req.content.decode(PutCallSettingsRequest.self) else {
            throw Abort(.badRequest, reason: "invalid_quiet_hours")
        }
        let window = try body.minutes()
        let row = try await req.db.transaction { db -> CallSettings in
            try await lockRow(table: User.schema, id: userID, on: db)
            let row = try await CallSettings.find(userID: userID, on: db) ?? CallSettings()
            row.userID = userID
            row.quietStart = window.start
            row.quietEnd = window.end
            row.updatedAt = Date()
            try await row.save(on: db)
            return row
        }
        return CallSettingsDTO(row, defaults: req.application.callQuietHours)
    }
}
