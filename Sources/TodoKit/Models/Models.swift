import Fluent
import Vapor

final class User: Model, @unchecked Sendable {
    static let schema = "users"
    @ID(key: .id) var id: UUID?
    @Field(key: "display_name") var displayName: String
    @OptionalField(key: "username") var username: String?
    @OptionalField(key: "password_hash") var passwordHash: String?
    @Field(key: "is_admin") var isAdmin: Bool
    /// Set to 1 only for the first user; the unique constraint makes bootstrap atomic across replicas.
    @OptionalField(key: "bootstrap_slot") var bootstrapSlot: Int?
    /// Account lock (disable and anonymize, never delete): see `AccountLock`.
    @OptionalField(key: "disabled_at") var disabledAt: Date?
    @OptionalField(key: "disabled_by") var disabledBy: UUID?
    @OptionalField(key: "anonymized_at") var anonymizedAt: Date?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    var isLocked: Bool { disabledAt != nil }
    init() {}
    var properties: [any AnyProperty] {
        [
            _id, _displayName, _username, _passwordHash, _isAdmin, _bootstrapSlot, _disabledAt, _disabledBy,
            _anonymizedAt, _createdAt
        ]
    }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _displayName.output(from: output); try _username.output(from: output);
        try _passwordHash.output(from: output); try _isAdmin.output(from: output);
        try _bootstrapSlot.output(from: output); try _disabledAt.output(from: output);
        try _disabledBy.output(from: output); try _anonymizedAt.output(from: output);
        try _createdAt.output(from: output);
    }
    init(displayName: String, isAdmin: Bool) {
        self.displayName = displayName
        self.isAdmin = isAdmin
    }
}

final class PasskeyCredential: Model, @unchecked Sendable {
    static let schema = "passkey_credentials"
    @ID(key: .id) var id: UUID?
    @Parent(key: "user_id") var user: User
    @Field(key: "credential_id") var credentialID: String
    @Field(key: "public_key") var publicKey: String // base64
    @Field(key: "sign_count") var signCount: Int
    @Field(key: "name") var name: String
    @OptionalField(key: "revoked_at") var revokedAt: Date?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    init(userID: UUID, credentialID: String, publicKey: String, signCount: Int, name: String) {
        self.$user.id = userID
        self.credentialID = credentialID
        self.publicKey = publicKey
        self.signCount = signCount
        self.name = name
    }
}

/// One-time WebAuthn challenge, shared between replicas through the database.
final class AuthChallenge: Model, @unchecked Sendable {
    static let schema = "auth_challenges"
    @ID(key: .id) var id: UUID?
    @Field(key: "kind") var kind: String // "registration" | "authentication"
    @Field(key: "challenge") var challenge: String // base64
    @OptionalField(key: "user_id") var userID: UUID?
    @OptionalField(key: "display_name") var displayName: String?
    @OptionalField(key: "invitation_id") var invitationID: UUID?
    @Field(key: "expires_at") var expiresAt: Date
    init() {}
    init(kind: String, challenge: String, userID: UUID?, displayName: String?, invitationID: UUID?, expiresAt: Date) {
        self.kind = kind
        self.challenge = challenge
        self.userID = userID
        self.displayName = displayName
        self.invitationID = invitationID
        self.expiresAt = expiresAt
    }
}

final class UserSession: Model, @unchecked Sendable {
    static let schema = "sessions"
    @ID(key: .id) var id: UUID?
    @Parent(key: "user_id") var user: User
    @Field(key: "token_hash") var tokenHash: String
    @Field(key: "expires_at") var expiresAt: Date
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    init(userID: UUID, tokenHash: String, expiresAt: Date) {
        self.$user.id = userID
        self.tokenHash = tokenHash
        self.expiresAt = expiresAt
    }
}

final class Invitation: Model, @unchecked Sendable {
    static let schema = "invitations"
    @ID(key: .id) var id: UUID?
    @Field(key: "token_hash") var tokenHash: String
    @Field(key: "created_by") var createdBy: UUID
    @Field(key: "expires_at") var expiresAt: Date
    @OptionalField(key: "used_at") var usedAt: Date?
    init() {}
    init(tokenHash: String, createdBy: UUID, expiresAt: Date) {
        self.tokenHash = tokenHash
        self.createdBy = createdBy
        self.expiresAt = expiresAt
    }
}

final class Project: Model, @unchecked Sendable {
    static let schema = "projects"
    @ID(key: .id) var id: UUID?
    @Field(key: "owner_id") var ownerID: UUID
    @OptionalField(key: "parent_id") var parentID: UUID?
    @Field(key: "name") var name: String
    /// Optional free text (TEXT column, at most 10 000 characters); `nil` = none.
    @OptionalField(key: "description") var details: String?
    /// Optional `#RRGGBB` project colour; `nil` = derived by the client.
    @OptionalField(key: "color") var color: String?
    @Field(key: "version") var version: Int
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    @Timestamp(key: "updated_at", on: .update) var updatedAt: Date?
    init() {}
    var properties: [any AnyProperty] { [_id, _ownerID, _parentID, _name, _details, _color, _version, _createdAt, _updatedAt] }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _ownerID.output(from: output); try _parentID.output(from: output);
        try _name.output(from: output); try _details.output(from: output); try _color.output(from: output);
        try _version.output(from: output); try _createdAt.output(from: output); try _updatedAt.output(from: output);
    }
    init(ownerID: UUID, parentID: UUID?, name: String) {
        self.ownerID = ownerID
        self.parentID = parentID
        self.name = name
        self.version = 1
    }
}

final class TodoTask: Model, @unchecked Sendable {
    static let schema = "tasks"
    @ID(key: .id) var id: UUID?
    @Field(key: "owner_id") var ownerID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "title") var title: String
    @Field(key: "description") var details: String
    @Field(key: "status") var status: String // open | in_progress | in_review | done
    @Field(key: "version") var version: Int
    /// Board column of the task's own project (ADR 0011); nil = "Ohne Spalte" / status board.
    @OptionalField(key: "column_id") var columnID: UUID?
    /// 0-based position inside the column.
    @Field(key: "board_position") var boardPosition: Int
    /// The one person responsible for the card (ADR 0043); has no effect while that person has no access.
    @OptionalField(key: "assignee_id") var assigneeID: UUID?
    /// Agent connection (OAuth grant) the card is handed to (card D784060E), with its name at that moment; a person stays
    /// in charge of the decision. Has no effect once the connection is revoked or no longer reaches the project.
    @OptionalField(key: "assignee_connection_id") var assigneeConnectionID: UUID?
    @OptionalField(key: "assignee_connection_name") var assigneeConnectionName: String?
    /// Channel the card was created through (ADR 0046); never changes afterwards.
    @OptionalField(key: "created_via") var createdVia: String?
    @OptionalField(key: "created_via_connection_id") var createdViaConnectionID: UUID?
    @OptionalField(key: "created_via_name") var createdViaName: String?
    /// Card mode (card E0F78191): `fast` | `zerg`; nil = normal. The numbers belong to a Zerg card (`TaskModes/`).
    @OptionalField(key: "mode") var mode: String?
    @OptionalField(key: "zerg_agents") var zergAgents: Int?
    @OptionalField(key: "zerg_quota_percent") var zergQuotaPercent: Int?
    @OptionalField(key: "zerg_reported_at") var zergReportedAt: Date?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    @Timestamp(key: "updated_at", on: .update) var updatedAt: Date?
    /// Set while the card lies in the trash (ADR 0054). Fluent leaves such rows out of every query unless it asks
    /// `withDeleted()`, and `delete(on:)` only sets this; `delete(force: true, on:)` removes the row.
    @Timestamp(key: "deleted_at", on: .delete) var deletedAt: Date?
    init() {}
    var properties: [any AnyProperty] {
        [
            _id, _ownerID, _projectID, _title, _details, _status, _version, _columnID, _boardPosition,
            _assigneeID, _assigneeConnectionID, _assigneeConnectionName, _createdVia, _createdViaConnectionID,
            _createdViaName, _mode, _zergAgents, _zergQuotaPercent, _zergReportedAt, _createdAt, _updatedAt, _deletedAt
        ]
    }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _ownerID.output(from: output); try _projectID.output(from: output);
        try _title.output(from: output); try _details.output(from: output); try _status.output(from: output);
        try _version.output(from: output); try _columnID.output(from: output); try _boardPosition.output(from: output);
        try _assigneeID.output(from: output); try _assigneeConnectionID.output(from: output);
        try _assigneeConnectionName.output(from: output); try _createdVia.output(from: output);
        try _createdViaConnectionID.output(from: output); try _createdViaName.output(from: output);
        try _createdAt.output(from: output); try _updatedAt.output(from: output);
        try _deletedAt.output(from: output); try _mode.output(from: output); try _zergAgents.output(from: output);
        try _zergQuotaPercent.output(from: output); try _zergReportedAt.output(from: output);
    }
    init(ownerID: UUID, projectID: UUID, title: String, details: String = "", status: String = "open") {
        self.ownerID = ownerID
        self.projectID = projectID
        self.title = title
        self.details = details
        self.status = status
        self.version = 1
        self.boardPosition = 0
    }
}

/// Card 837D3736: cards are moved to the trash instead of being removed (ADR 0054).
struct AddTaskTrash: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TodoTask.schema).field("deleted_at", .datetime).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TodoTask.schema).deleteField("deleted_at").update()
    }
}
