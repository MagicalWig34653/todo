import Fluent
import SQLKit
import Vapor

// Assistant in the sidebar over the runner (Chat 10b, ADR 0051). A question becomes a job that a Mac runner with the
// capability "assistent" claims (lease + generation, like voice jobs, ADR 0030). The server builds the whole prompt from what
// the person may read; the runner only runs `claude` without tools and returns text. Questions, answers and context are user
// data and never appear in logs.

/// The accounts that have the assistant (konzept §10.8: Lino and Vaty). No row = not available, administrator or not.
final class AssistantAccess: Model, @unchecked Sendable {
    static let schema = "assistant_access"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    init(userID: UUID) { self.userID = userID }
}

/// A runner an administrator released for the whole list (konzept §10.6: one runner serves both accounts).
/// No row = the runner answers only its owner.
final class AssistantSharedRunner: Model, @unchecked Sendable {
    static let schema = "assistant_shared_runners"
    @ID(key: .id) var id: UUID?
    @Field(key: "device_id") var deviceID: UUID
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    init(deviceID: UUID) { self.deviceID = deviceID }
}

/// "Bei Lino anfragen": at most one row per account. `decidedAt == nil` is open; a decided row keeps the result.
final class AssistantAccessRequest: Model, @unchecked Sendable {
    static let schema = "assistant_access_requests"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    @OptionalField(key: "decided_at") var decidedAt: Date?
    @OptionalField(key: "approved") var approved: Bool?
    init() {}
    init(userID: UUID) { self.userID = userID }
}

/// A conversation belongs to the account; nobody else can read it (another account's id is a 404).
final class AssistantConversation: Model, @unchecked Sendable {
    static let schema = "assistant_conversations"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "title") var title: String
    /// `project` | `task` | `none`; id and label are those of the project or card at the time it was asked.
    @Field(key: "context_kind") var contextKind: String
    @OptionalField(key: "context_id") var contextID: UUID?
    @OptionalField(key: "context_label") var contextLabel: String?
    @Field(key: "created_at") var createdAt: Date
    @Field(key: "updated_at") var updatedAt: Date
    init() {}
}

final class AssistantMessage: Model, @unchecked Sendable {
    static let schema = "assistant_messages"
    @ID(key: .id) var id: UUID?
    @Field(key: "conversation_id") var conversationID: UUID
    @Field(key: "user_id") var userID: UUID
    /// `user` | `assistant`
    @Field(key: "role") var role: String
    @Field(key: "text") var text: String
    /// Idempotency key of a question (unique per account); nil on answers.
    @OptionalField(key: "client_uuid") var clientUUID: String?
    /// JSON `[AssistantSource]` of an answer.
    @OptionalField(key: "sources") var sourcesJSON: String?
    /// JSON `AssistantAction` of an answer that proposes a comment or an order to the brain.
    @OptionalField(key: "action") var actionJSON: String?
    /// `runner` | `api`; nil on rows from before the choice existed (runner).
    @OptionalField(key: "route") var route: String?
    @Field(key: "created_at") var createdAt: Date
    init() {}
}

/// One question to be answered. The state of the question shown to the person is derived from it (`AssistantChatService`).
final class AssistantJob: Model, @unchecked Sendable {
    static let schema = "assistant_jobs"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "conversation_id") var conversationID: UUID
    /// The question (unique).
    @Field(key: "message_id") var messageID: UUID
    /// `queued` -> `claimed` -> `done` | `failed`; `cancelled` (withdrawn); `expired` (24 hours).
    @Field(key: "state") var state: String
    /// `runner` | `api`
    @Field(key: "route") var route: String
    /// Bumped on every claim; the runner repeats it on every call and a stale value is refused (fencing).
    @Field(key: "generation") var generation: Int
    @OptionalField(key: "device_id") var deviceID: UUID?
    @OptionalField(key: "lease_until") var leaseUntil: Date?
    /// A queued job is not handed out before this moment (usage limit: the runner's `retryAt`).
    @OptionalField(key: "not_before") var notBefore: Date?
    @OptionalField(key: "context_project_id") var contextProjectID: UUID?
    @OptionalField(key: "context_task_id") var contextTaskID: UUID?
    /// JSON `[UUID]` of cards the person linked to the question.
    @OptionalField(key: "linked_task_ids") var linkedTaskIDsJSON: String?
    /// JSON `[AssistantCandidate]`: the cards and projects the prompt of the current claim contains.
    @OptionalField(key: "candidates") var candidatesJSON: String?
    @OptionalField(key: "progress") var progress: String?
    /// `runner_failed` | `expired`
    @OptionalField(key: "error_code") var errorCode: String?
    @OptionalField(key: "result_hash") var resultHash: String?
    @Field(key: "created_at") var createdAt: Date
    @Field(key: "expires_at") var expiresAt: Date
    @OptionalField(key: "ended_at") var endedAt: Date?
    init() { route = AssistantRouteName.runner }

    var isEnded: Bool { ["done", "failed", "expired", "cancelled"].contains(state) }
}

struct AssistantSource: Content, Equatable {
    var kind: String
    var id: UUID
    var title: String
    var projectID: UUID?
    var date: String?
}

/// What the prompt of a claim contains; the answer's `#<short id>` mentions are matched against it.
struct AssistantCandidate: Codable, Equatable {
    var kind: String
    var id: UUID
    var title: String
    var projectID: UUID?
    var short: String { AssistantCandidate.shortID(id) }
    static func shortID(_ id: UUID) -> String { String(id.uuidString.prefix(8)).lowercased() }
    private enum CodingKeys: String, CodingKey { case kind, id, title, projectID }
}

extension VoiceCapabilities {
    /// Reported on the voice heartbeat like "sprache"; the owner can switch it off per device.
    static let assistant = "assistent"
}

struct CreateAssistantChat: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(AssistantAccess.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("created_at", .datetime)
            .unique(on: "user_id")
            .create()
        try await db.schema(AssistantAccessRequest.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("created_at", .datetime)
            .field("decided_at", .datetime)
            .field("approved", .bool)
            .unique(on: "user_id")
            .create()
        try await db.schema(AssistantSharedRunner.schema).id()
            .field("device_id", .uuid, .required, .references(RunnerDevice.schema, "id", onDelete: .cascade))
            .field("created_at", .datetime)
            .unique(on: "device_id")
            .create()
        try await db.schema(AssistantConversation.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("title", .string, .required)
            .field("context_kind", .string, .required, .sql(.default("none")))
            .field("context_id", .uuid)
            .field("context_label", .string)
            .field("created_at", .datetime, .required)
            .field("updated_at", .datetime, .required)
            .create()
        try await db.schema(AssistantMessage.schema).id()
            .field("conversation_id", .uuid, .required, .references(AssistantConversation.schema, "id", onDelete: .cascade))
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("role", .string, .required)
            .field("text", .sql(unsafeRaw: "TEXT"), .required)
            .field("client_uuid", .string)
            .field("sources", .sql(unsafeRaw: "TEXT"))
            .field("created_at", .datetime, .required)
            .unique(on: "user_id", "client_uuid")
            .create()
        try await db.schema(AssistantJob.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("conversation_id", .uuid, .required, .references(AssistantConversation.schema, "id", onDelete: .cascade))
            .field("message_id", .uuid, .required, .references(AssistantMessage.schema, "id", onDelete: .cascade))
            .field("state", .string, .required)
            .field("generation", .int, .required)
            .field("device_id", .uuid)
            .field("lease_until", .datetime)
            .field("not_before", .datetime)
            .field("context_project_id", .uuid)
            .field("context_task_id", .uuid)
            .field("linked_task_ids", .sql(unsafeRaw: "TEXT"))
            .field("candidates", .sql(unsafeRaw: "TEXT"))
            .field("progress", .string)
            .field("error_code", .string)
            .field("result_hash", .string)
            .field("created_at", .datetime, .required)
            .field("expires_at", .datetime, .required)
            .field("ended_at", .datetime)
            .unique(on: "message_id")
            .create()
        if let sql = db as? any SQLDatabase {
            try await sql.raw("CREATE INDEX assistant_job_user_state ON assistant_jobs (user_id, state)").run()
            try await sql.raw("CREATE INDEX assistant_message_conversation ON assistant_messages (conversation_id, created_at)").run()
            try await sql.raw("CREATE INDEX assistant_conversation_user ON assistant_conversations (user_id, updated_at)").run()
        }
        // The list starts with the oldest administrator (Lino); everybody else, Vaty too, is added in Verwaltung › Assistent.
        if let first = try await User.query(on: db).filter(\.$isAdmin == true).sort(\.$createdAt).sort(\.$id).first() {
            try await AssistantAccess(userID: try first.requireID()).save(on: db)
        }
    }
    func revert(on db: any Database) async throws {
        for table in [AssistantJob.schema, AssistantMessage.schema, AssistantConversation.schema,
                      AssistantSharedRunner.schema, AssistantAccessRequest.schema, AssistantAccess.schema] { try await db.schema(table).delete() }
    }
}

func configureAssistantChat(_ app: Application) {
    app.migrations.add(CreateAssistantChat())
    app.migrations.add(AddAssistantMessageAction())
    app.migrations.add(AddAssistantRoute())
}
