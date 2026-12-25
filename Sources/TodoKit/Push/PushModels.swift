import Fluent
import Vapor

// MARK: - Models (ADR 0021)

/// A registered APNs device token. The token itself is a credential for sending to the device: it is never logged
/// and never returned by the API (`PushDeviceDTO` has no token field). `token_hash` makes registration idempotent.
final class PushDevice: Model, @unchecked Sendable {
    static let schema = "push_devices"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    /// `ios` | `macos`
    @Field(key: "platform") var platform: String
    @Field(key: "token") var token: String
    @Field(key: "token_hash") var tokenHash: String
    /// `sandbox` | `production`
    @Field(key: "environment") var environment: String
    /// apns-topic (bundle ID) the token was issued for.
    @Field(key: "bundle_id") var bundleID: String
    @OptionalField(key: "app_version") var appVersion: String?
    @OptionalField(key: "locale") var locale: String?
    /// The person switched critical alerts on in this app and iOS allowed them; NULL = no.
    @OptionalField(key: "critical_alerts") var criticalAlerts: Bool?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    @Field(key: "last_seen_at") var lastSeenAt: Date
    @OptionalField(key: "revoked_at") var revokedAt: Date?
    init() {}
}

/// Per-account push settings (one row, created on first write). Missing categories fall back to the defaults.
final class PushPrefs: Model, @unchecked Sendable {
    static let schema = "push_prefs"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "categories") var categories: [String: Bool]
    /// Include task titles and short texts in the notification (default off, see ADR 0021).
    @Field(key: "show_content") var showContent: Bool
    @Field(key: "badge") var badge: Bool
    /// Hour (UTC, 0...23) from which the daily brief is pushed; nil = default 8. Added later, hence optional.
    @OptionalField(key: "daily_brief_hour") var dailyBriefHour: Int?
    @Timestamp(key: "updated_at", on: .update) var updatedAt: Date?
    init() {}
}

/// Durable work queue; the unique `(user_id, dedupe_key)` makes every trigger fire at most once per account.
/// `payload` holds only identifiers (`PushEvent`), never task text: content is resolved when sending, after the
/// rights check.
final class PushOutbox: Model, @unchecked Sendable {
    static let schema = "push_outbox"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "category") var category: String
    @Field(key: "payload") var payload: String
    @Field(key: "dedupe_key") var dedupeKey: String
    @Field(key: "due_at") var dueAt: Date
    /// `pending` | `sent` | `skipped` | `failed`
    @Field(key: "state") var state: String
    @Field(key: "attempts") var attempts: Int
    @Field(key: "next_attempt_at") var nextAttemptAt: Date
    /// Short machine reason of the last problem; never contains tokens.
    @OptionalField(key: "last_error") var lastError: String?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
}

struct PushEvent: Codable, Equatable, Sendable {
    /// `reminder` | `question` | `review` | `comment` | `plan`
    var kind: String
    var taskID: UUID
    var projectID: UUID
    var subjectID: UUID?
    /// Reminder time (unix seconds) for `reminder` events.
    var at: Int?
    /// Plan version for `plan` events (the plan row is `subjectID`).
    var version: Int? = nil
}

/// Outbox payload of category `assistant` (Chat 10b, §10.7/§10.10): ids only, never a question or an answer.
struct PushAssistantEvent: Codable, Equatable, Sendable {
    var kind = "assistant"
    /// `answer` (subject: job) | `request` | `decision` (subject: access request)
    var event: String
    var subjectID: UUID
}

/// Outbox payload of category `daily_brief`: only the day (UTC, yyyy-MM-dd); the line is computed when sending.
struct PushDailyBriefEvent: Codable, Equatable, Sendable {
    var day: String

    private static var utc: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(secondsFromGMT: 0)!; return c }
    static func startOfDay(_ date: Date) -> Date { utc.startOfDay(for: date) }
    static func day(of date: Date) -> String {
        let p = utc.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", p.year!, p.month!, p.day!)
    }
}

/// Outbox payload of category `confirmations` (ADR 0026): only the request id.
struct PushConfirmationEvent: Codable, Equatable, Sendable { var subjectID: UUID }

/// Outbox payload for a message in the project chat (no card, so not a `PushEvent`). `subjectID` is the project comment;
/// `mention` says whether the recipient was named (category `mentions`) or opted in for the project (category `comments`).
struct PushChatEvent: Codable, Equatable, Sendable {
    var kind: String = "chat"
    var projectID: UUID
    var subjectID: UUID
    var mention: Bool
}

/// Outbox payload for a requested deploy (`deploy`, category `agent_reviews`) and its reminder (`deploy_reminder`):
/// `subjectID` is the deploy plan.
struct PushDeployEvent: Codable, Equatable, Sendable {
    var kind: String
    var projectID: UUID
    var subjectID: UUID
}

/// Outbox payload for a role request from the project chat (category `confirmations`). `subjectID` is the request row;
/// `role` is the role asked for, so a request that changed in between is not announced with the old one.
struct PushRoleEvent: Codable, Equatable, Sendable {
    var kind: String = "role_request"
    var projectID: UUID
    var subjectID: UUID
    var role: String
}

enum PushCategory: String, CaseIterable, Sendable {
    case reminders, agentQuestions = "agent_questions", agentReviews = "agent_reviews", assignments, comments, confirmations, mentions, assistant
    case dailyBrief = "daily_brief"
    /// The second notice about a deploy that still waits (card 44C2DC50); the first one counts as `agent_reviews`.
    case deployReminder = "deploy_reminder"
    static let defaults: [String: Bool] = [
        "reminders": true, "agent_questions": true, "agent_reviews": true, "assignments": false, "comments": true, "confirmations": true,
        "daily_brief": false, "mentions": true, "assistant": true, "deploy_reminder": true,
    ]
    static let defaultDailyBriefHour = 8
}

struct CreatePushSchema: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(PushDevice.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("platform", .string, .required).field("token", .string, .required).field("token_hash", .string, .required)
            .field("environment", .string, .required).field("bundle_id", .string, .required)
            .field("app_version", .string).field("locale", .string)
            .field("created_at", .datetime).field("last_seen_at", .datetime, .required).field("revoked_at", .datetime)
            .unique(on: "token_hash").create()
        try await db.schema(PushPrefs.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("categories", .json, .required).field("show_content", .bool, .required).field("badge", .bool, .required)
            .field("updated_at", .datetime)
            .unique(on: "user_id").create()
        try await db.schema(PushOutbox.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("category", .string, .required).field("payload", .sql(raw: "TEXT"), .required)
            .field("dedupe_key", .string, .required).field("due_at", .datetime, .required)
            .field("state", .string, .required).field("attempts", .int, .required)
            .field("next_attempt_at", .datetime, .required).field("last_error", .string)
            .field("created_at", .datetime)
            .unique(on: "user_id", "dedupe_key").create()
    }
    func revert(on db: any Database) async throws {
        for table in [PushOutbox.schema, PushPrefs.schema, PushDevice.schema] { try await db.schema(table).delete() }
    }
}

/// Additive: hour of the optional daily brief push (nullable; nil = default). The `daily_brief` category itself lives in
/// the existing `categories` JSON and needs no column.
struct AddPushDailyBriefHour: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(PushPrefs.schema).field("daily_brief_hour", .int).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(PushPrefs.schema).deleteField("daily_brief_hour").update()
    }
}

/// Additive: whether a device may be rung with critical alerts (nullable; nil = no).
struct AddPushCriticalAlerts: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(PushDevice.schema).field("critical_alerts", .bool).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(PushDevice.schema).deleteField("critical_alerts").update()
    }
}

func configurePush(_ app: Application) {
    app.migrations.add(CreatePushSchema())
    app.migrations.add(AddPushDailyBriefHour())
    app.migrations.add(AddPushCriticalAlerts())
    app.migrations.add(CreateCallSchema())
    app.migrations.add(CreateCallSettings())
    app.asyncCommands.use(PushTestCommand(), as: "push-test")
}

// MARK: - DTOs

struct PushDeviceDTO: Content, Equatable {
    let id: UUID
    let platform: String
    let environment: String
    let bundleId: String
    let appVersion: String?
    let locale: String?
    let createdAt: Date?
    let lastSeenAt: Date
    let criticalAlerts: Bool
    init(_ d: PushDevice) throws {
        criticalAlerts = d.criticalAlerts ?? false
        id = try d.requireID(); platform = d.platform; environment = d.environment; bundleId = d.bundleID
        appVersion = d.appVersion; locale = d.locale; createdAt = d.createdAt; lastSeenAt = d.lastSeenAt
    }
}

struct RegisterPushDeviceRequest: Content {
    var token: String
    var platform: String
    var environment: String?
    var bundleId: String
    var appVersion: String?
    var locale: String?
    var criticalAlerts: Bool?
}

struct PushPrefsDTO: Content, Equatable {
    var categories: [String: Bool]
    var showContent: Bool
    var badge: Bool
    /// UTC hour 0...23 of the daily brief push (only relevant while category `daily_brief` is on); default 8.
    var dailyBriefHour: Int = PushCategory.defaultDailyBriefHour
}

struct UpdatePushPrefsRequest: Content {
    var categories: [String: Bool]?
    var showContent: Bool?
    var badge: Bool?
    var dailyBriefHour: Int?
}

struct PushServerStatus: Content, Equatable { var enabled: Bool }

/// Informational block in `GET /v1/admin/health` (administrators only); never influences readiness.
struct PushStatus: Content, Equatable {
    var enabled: Bool
    var environment: String
}

struct PushTestDeviceResult: Content, Equatable {
    var id: UUID
    var platform: String
    var environment: String
    /// `sent` | `failed` | `revoked` (the token was rejected and the device was revoked)
    var result: String
    /// Short APNs reason code (for example `BadDeviceToken`) or a failure class; never a token.
    var detail: String?
}

struct PushTestResponse: Content, Equatable {
    var devices: [PushTestDeviceResult]
    var sent: Int
}
