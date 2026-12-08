import Fluent
import Vapor

final class OAuthClient: Model, @unchecked Sendable {
    static let schema = "oauth_clients"
    @ID(key: .id) var id: UUID?
    @Field(key: "name") var name: String
    @Field(key: "redirects") var redirects: [String]
    /// Set on creation; rows from before the column existed are backfilled by the migration.
    @OptionalField(key: "created_at") var createdAt: Date?
    /// Name of a client that registered without `client_name`; it identifies nothing (ADR 0036, no takeover by this name).
    static let defaultName = "MCP Client"
    init() {}
    init(name: String, redirects: [String]) { self.name = name; self.redirects = redirects; createdAt = Date() }
}

final class OAuthGrant: Model, @unchecked Sendable {
    static let schema = "oauth_grants"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "client_id") var clientID: UUID
    @Field(key: "resource") var resource: String
    @Field(key: "scopes") var scopes: [String]
    /// The explicitly chosen projects (ADR 0037). What the connection reaches is `effectiveProjects`: these plus the rule in
    /// `project_selections` (groups, "all owned except"), cut with the person's read right.
    @Field(key: "projects") var explicitProjects: [UUID]
    @Field(key: "revoked") var revoked: Bool
    /// Name of the connection chosen by the person (default: the client name). Rows from before the column are backfilled.
    @OptionalField(key: "name") var name: String?
    /// Last MCP request with this connection; written at most every few minutes.
    @OptionalField(key: "last_used_at") var lastUsedAt: Date?
    /// `OAuthRevocation`; nil for live grants and for grants revoked before ADR 0036 (cause unknown).
    @OptionalField(key: "revoked_reason") var revokedReason: String?
    @OptionalField(key: "revoked_at") var revokedAt: Date?
    /// Connections this one took over, oldest first (ADR 0036); nil for a connection that took over nothing.
    @OptionalField(key: "predecessors") var predecessors: [UUID]?
    @OptionalField(key: "taken_over_at") var takenOverAt: Date?
    /// When the connection was created (card 5DE65616: tells two connections with the same name apart). Older rows are
    /// backfilled with the creation date of their client.
    @OptionalField(key: "created_at") var createdAt: Date?
    /// Set for the hidden connection of one runner run (`RunMCPToken`); such a grant is no connection of the person.
    @OptionalField(key: "run_id") var runID: UUID?
    init() {}
    init(userID: UUID, clientID: UUID, resource: String, scopes: [String], projects: [UUID], name: String? = nil) {
        self.userID = userID; self.clientID = clientID; self.resource = resource
        self.scopes = scopes; explicitProjects = projects; revoked = false; self.name = name; createdAt = Date()
    }
    /// Set by `resolveProjects(on:)` (ADR 0037); never stored.
    var resolvedProjects: [UUID]?
    /// What this connection reaches now. Every check reads this; it must have been resolved for the current request or
    /// transaction. An unresolved grant reaches nothing (fail closed), and debug builds stop right there.
    var effectiveProjects: [UUID] {
        guard let resolvedProjects else {
            assertionFailure("OAuthGrant.effectiveProjects read before resolveProjects(on:)")
            return []
        }
        return resolvedProjects
    }
    /// Every revocation names its cause (ADR 0036); the latest decision wins.
    func revoke(_ reason: OAuthRevocation, now: Date = Date()) {
        revoked = true; revokedReason = reason.rawValue; revokedAt = now
    }
}

/// Why a connection was revoked. Only `replay` leaves it open for a later takeover by the same person (ADR 0036).
enum OAuthRevocation: String {
    case person, replay, superseded
    /// Ended by a mandated connection (`revoke_connection`, card 5DE65616); the person can restore it from the protocol.
    case brain
    case accountLocked = "account_locked"
    /// The runner run this token belonged to ended (card C68A66E3).
    case run
}

/// Codes and refresh tokens remain as consumed tombstones for replay detection.
final class OAuthSecret: Model, @unchecked Sendable {
    static let schema = "oauth_secrets"
    @ID(key: .id) var id: UUID?
    @Field(key: "hash") var hash: String
    @Field(key: "kind") var kind: String
    @OptionalField(key: "grant_id") var grantID: UUID?
    @Field(key: "payload") var payload: String
    @Field(key: "expires_at") var expiresAt: Date
    @Field(key: "consumed") var consumed: Bool
    /// When a rotation used this secret; nil for unused secrets, for refresh tokens made useless by a sibling and for rows
    /// from before ADR 0036. Without it there is no reuse window.
    @OptionalField(key: "consumed_at") var consumedAt: Date?
    /// The refresh token this refresh token replaced.
    @OptionalField(key: "rotated_from") var rotatedFrom: UUID?
    init() {}
    init(raw: String, kind: String, grantID: UUID? = nil, payload: String = "", lifetime: Double) {
        hash = AuthSupport.hash(raw); self.kind = kind; self.grantID = grantID; self.payload = payload
        expiresAt = Date().addingTimeInterval(lifetime); consumed = false
    }
}
