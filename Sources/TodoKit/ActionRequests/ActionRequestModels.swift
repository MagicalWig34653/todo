import Fluent
import Vapor

/// ADR 0026: confirmation requests for large MCP actions. An agent never runs a class C action (delete a project,
/// transfer ownership, ...) directly; the MCP tool stores the intent here and the account holder decides in the app.
/// The row is also the audit trail ("agent X wanted ..., confirmed by ...").
final class ActionRequest: Model, @unchecked Sendable {
    static let schema = "action_requests"
    static let lifetime: TimeInterval = 7 * 86_400

    @ID(key: .id) var id: UUID?
    /// The account that decides (the one whose connection triggered the request).
    @Field(key: "user_id") var userID: UUID
    /// The OAuth grant (connection) that asked; its project list limits the execution.
    @OptionalField(key: "grant_id") var grantID: UUID?
    /// Name of the connecting client for display, e.g. "Claude Code".
    @OptionalField(key: "agent_label") var agentLabel: String?
    @Field(key: "tool") var tool: String
    @Field(key: "args") var args: [String: String]
    /// Hash of (grant, tool, args): the same call while a request is open returns the same request.
    @Field(key: "fingerprint") var fingerprint: String
    @Field(key: "summary") var summary: String
    @Field(key: "impact") var impact: ActionImpact
    /// `pending` | `confirmed` | `rejected` | `expired` | `executed` | `failed`
    @Field(key: "state") var state: String
    @OptionalField(key: "result") var result: ActionResult?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    @OptionalField(key: "decided_at") var decidedAt: Date?
    @OptionalField(key: "executed_at") var executedAt: Date?
    @Field(key: "expires_at") var expiresAt: Date

    init() {}
}

/// What would happen, in numbers the person can judge. Names only; no content.
struct ActionImpact: Codable, Equatable, Sendable {
    /// project | task
    var targetType: String
    var targetID: UUID
    var targetName: String
    var subprojects: Int = 0
    var tasks: Int = 0
    var newOwnerName: String? = nil
    /// Irreversible: the app asks for a second step (type the name or tick "understood").
    var destructive: Bool
    /// Card 5DE65616 V2: the projects a connection request adds; the person can strike some before the tap.
    var projects: [ImpactProject]? = nil
    /// What the asking connection may read instead of `summary`, when the summary tells the person more than the
    /// connection's own access covers. Stored only; never part of an answer.
    var agentSummary: String? = nil
    /// Card DD631E39: what a connection request reaches beyond the asking connection, one line each; the person is warned.
    /// Never part of an agent's answer.
    var excess: [String]? = nil
}

struct ImpactProject: Codable, Equatable, Sendable {
    var id: UUID
    var name: String
}

struct ActionResult: Codable, Equatable, Sendable {
    var ok: Bool
    /// Short machine code of the outcome: `deleted`, `owner_changed`, or the error reason (`forbidden`, `not_found`, ...).
    var code: String
    /// Card 5DE65616: a failed connection request names the projects the brain's mandate no longer covers.
    var projectNames: [String]? = nil
}

struct CreateActionRequests: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ActionRequest.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("grant_id", .uuid)
            .field("agent_label", .string)
            .field("tool", .string, .required)
            .field("args", .json, .required)
            .field("fingerprint", .string, .required)
            .field("summary", .sql(unsafeRaw: "TEXT"), .required)
            .field("impact", .json, .required)
            .field("state", .string, .required)
            .field("result", .json)
            .field("created_at", .datetime)
            .field("decided_at", .datetime)
            .field("executed_at", .datetime)
            .field("expires_at", .datetime, .required)
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(ActionRequest.schema).delete() }
}

/// Hint rows may reference an action request (MCP `wait_for_events`); still no entity data, only the id.
struct AddLiveEventRef: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema("live_events").field("ref_id", .uuid).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema("live_events").deleteField("ref_id").update()
    }
}

func configureActionRequests(_ app: Application) {
    app.migrations.add(CreateActionRequests())
    app.migrations.add(AddLiveEventRef())
}

// MARK: - DTO

struct ActionRequestDTO: Content {
    let id: UUID
    let tool: String
    let state: String
    var summary: String
    var impact: ActionImpact
    let agentLabel: String?
    let result: ActionResult?
    let createdAt: Date?
    let decidedAt: Date?
    let executedAt: Date?
    let expiresAt: Date

    init(_ r: ActionRequest, now: Date = Date()) throws {
        id = try r.requireID(); tool = r.tool; summary = r.summary; impact = r.impact; impact.agentSummary = nil; agentLabel = r.agentLabel
        // A pending request past its expiry is reported as expired even before the cleanup ran.
        state = r.state == "pending" && r.expiresAt <= now ? "expired" : r.state
        result = r.result; createdAt = r.createdAt; decidedAt = r.decidedAt; executedAt = r.executedAt; expiresAt = r.expiresAt
    }

    /// The answer for the connection that asked.
    static func forAgent(_ r: ActionRequest) throws -> ActionRequestDTO {
        var dto = try ActionRequestDTO(r)
        dto.summary = r.impact.agentSummary ?? r.summary
        dto.impact.excess = nil
        return dto
    }
}
