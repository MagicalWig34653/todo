import Fluent
import Vapor

// MARK: - Models (ADR 0018)

/// Legacy single-binding table (one row per project, `id` = project id). Only read by `AddProjectRepositoryBindings`;
/// `ProjectRepositoryBinding` is the live model. The table stays until a later cleanup migration.
/// Originally: binds a project to an external repository identifier. `owner_id` is the project owner; `repo_key` is unique per owner, so two
/// accounts can bind the same public repository to their own projects without learning about each other.
final class ProjectBinding: Model, @unchecked Sendable {
    static let schema = "project_bindings"
    @ID(custom: "id", generatedBy: .user) var id: UUID?
    @Field(key: "owner_id") var ownerID: UUID
    /// Normalised repository key, see `RepositoryKey`.
    @Field(key: "repo_key") var repoKey: String
    @Field(key: "stale_after_days") var staleAfterDays: Int
    @OptionalField(key: "last_synced_at") var lastSyncedAt: Date?
    /// `Integration` | `Person`
    @OptionalField(key: "last_synced_by_type") var lastSyncedByType: String?
    @OptionalField(key: "last_synced_by_label") var lastSyncedByLabel: String?
    /// Free hint about the repository state of the last sync (commit, branch), at most 200 characters.
    @OptionalField(key: "last_repo_ref") var lastRepoRef: String?
    @OptionalField(key: "last_summary") var lastSummary: String?
    @Field(key: "version") var version: Int
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    @Timestamp(key: "updated_at", on: .update) var updatedAt: Date?
    init() {}
    init(projectID: UUID, ownerID: UUID, repoKey: String, staleAfterDays: Int) {
        id = projectID; self.ownerID = ownerID; self.repoKey = repoKey; self.staleAfterDays = staleAfterDays; version = 1
    }
}

/// Binds a project to an external repository identifier and records when the project was last reconciled with it.
/// A project can have several bindings (at most `ProjectSyncService.maxBindings`), each with its own sync history.
/// `owner_id` is the project owner; `repo_key` is unique per owner, so two accounts can bind the same public
/// repository to their own projects without learning about each other.
final class ProjectRepositoryBinding: Model, @unchecked Sendable {
    static let schema = "project_repository_bindings"
    @ID(key: .id) var id: UUID?
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "owner_id") var ownerID: UUID
    /// Normalised repository key, see `RepositoryKey`.
    @Field(key: "repo_key") var repoKey: String
    @Field(key: "stale_after_days") var staleAfterDays: Int
    @OptionalField(key: "last_synced_at") var lastSyncedAt: Date?
    /// `Integration` | `Person`
    @OptionalField(key: "last_synced_by_type") var lastSyncedByType: String?
    @OptionalField(key: "last_synced_by_label") var lastSyncedByLabel: String?
    /// Free hint about the repository state of the last sync (commit, branch), at most 200 characters.
    @OptionalField(key: "last_repo_ref") var lastRepoRef: String?
    @OptionalField(key: "last_summary") var lastSummary: String?
    @Field(key: "version") var version: Int
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    @Timestamp(key: "updated_at", on: .update) var updatedAt: Date?
    init() {}
    var properties: [any AnyProperty] {
        [
            _id, _projectID, _ownerID, _repoKey, _staleAfterDays, _lastSyncedAt, _lastSyncedByType,
            _lastSyncedByLabel, _lastRepoRef, _lastSummary, _version, _createdAt, _updatedAt
        ]
    }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _projectID.output(from: output); try _ownerID.output(from: output);
        try _repoKey.output(from: output); try _staleAfterDays.output(from: output);
        try _lastSyncedAt.output(from: output); try _lastSyncedByType.output(from: output);
        try _lastSyncedByLabel.output(from: output); try _lastRepoRef.output(from: output);
        try _lastSummary.output(from: output); try _version.output(from: output); try _createdAt.output(from: output);
        try _updatedAt.output(from: output);
    }
    init(id: UUID? = nil, projectID: UUID, ownerID: UUID, repoKey: String, staleAfterDays: Int) {
        self.id = id; self.projectID = projectID; self.ownerID = ownerID; self.repoKey = repoKey
        self.staleAfterDays = staleAfterDays; version = 1
    }

    /// Default binding = oldest (`created_at`, then `id`).
    static func defaultBinding(of bindings: [ProjectRepositoryBinding]) -> ProjectRepositoryBinding? {
        bindings.min { a, b in
            let (x, y) = (a.createdAt ?? .distantPast, b.createdAt ?? .distantPast)
            return x != y ? x < y : (a.id?.uuidString ?? "") < (b.id?.uuidString ?? "")
        }
    }
}

/// Stable caller-chosen key of a task inside one project (idempotent plan import).
final class TaskExternalKey: Model, @unchecked Sendable {
    static let schema = "task_external_keys"
    @ID(key: .id) var id: UUID?
    @Field(key: "task_id") var taskID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "external_key") var externalKey: String
    init() {}
    init(taskID: UUID, projectID: UUID, externalKey: String) { self.taskID = taskID; self.projectID = projectID; self.externalKey = externalKey }
}

struct CreateProjectSync: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ProjectBinding.schema)
            .field("id", .uuid, .identifier(auto: false), .references("projects", "id", onDelete: .cascade))
            .field("owner_id", .uuid, .required)
            .field("repo_key", .string, .required)
            .field("stale_after_days", .int, .required)
            .field("last_synced_at", .datetime)
            .field("last_synced_by_type", .string).field("last_synced_by_label", .string)
            .field("last_repo_ref", .string)
            .field("last_summary", .sql(raw: "TEXT"))
            .field("version", .int, .required)
            .field("created_at", .datetime).field("updated_at", .datetime)
            .unique(on: "owner_id", "repo_key")
            .create()
        try await db.schema(TaskExternalKey.schema).id()
            .field("task_id", .uuid, .required, .references("tasks", "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("external_key", .string, .required)
            .unique(on: "task_id")
            .unique(on: "project_id", "external_key")
            .create()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskExternalKey.schema).delete()
        try await db.schema(ProjectBinding.schema).delete()
    }
}

/// Additive and repeatable: creates `project_repository_bindings` if missing and copies legacy `project_bindings` rows
/// (new id = legacy project id) that are not copied yet. The legacy table is never modified; revert drops only the new one.
struct AddProjectRepositoryBindings: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ProjectRepositoryBinding.schema)
            .ignoreExisting()
            .id()
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("owner_id", .uuid, .required)
            .field("repo_key", .string, .required)
            .field("stale_after_days", .int, .required)
            .field("last_synced_at", .datetime)
            .field("last_synced_by_type", .string).field("last_synced_by_label", .string)
            .field("last_repo_ref", .string)
            .field("last_summary", .sql(raw: "TEXT"))
            .field("version", .int, .required)
            .field("created_at", .datetime).field("updated_at", .datetime)
            .unique(on: "owner_id", "repo_key")
            .unique(on: "project_id", "repo_key")
            .create()
        let pageSize = 400
        var lastID: UUID?
        while true {
            var query = ProjectBinding.query(on: db).sort(\.$id).limit(pageSize)
            if let lastID { query = query.filter(\.$id > lastID) }
            let page = try await query.all()
            guard let last = page.last?.id else { break }
            lastID = last
            let ids = page.compactMap(\.id)
            let copied = Set(try await ProjectRepositoryBinding.query(on: db).filter(\.$id ~~ ids).all().compactMap(\.id))
            for old in page where !copied.contains(old.id!) {
                let row = ProjectRepositoryBinding(id: old.id, projectID: old.id!, ownerID: old.ownerID, repoKey: old.repoKey,
                                                   staleAfterDays: old.staleAfterDays)
                row.lastSyncedAt = old.lastSyncedAt; row.lastSyncedByType = old.lastSyncedByType
                row.lastSyncedByLabel = old.lastSyncedByLabel; row.lastRepoRef = old.lastRepoRef
                row.lastSummary = old.lastSummary; row.version = old.version
                try await row.create(on: db)
                // `create` stamps both timestamps with "now"; restore the legacy history with a plain query (no touch).
                if let created = old.createdAt {
                    try await ProjectRepositoryBinding.query(on: db).filter(\.$id == old.id!).set(\.$createdAt, to: created).update()
                }
                if let updated = old.updatedAt {
                    try await ProjectRepositoryBinding.query(on: db).filter(\.$id == old.id!).set(\.$updatedAt, to: updated).update()
                }
            }
            if page.count < pageSize { break }
        }
    }
    func revert(on db: any Database) async throws {
        try await db.schema(ProjectRepositoryBinding.schema).delete()
    }
}

func configureProjectSync(_ app: Application) {
    app.migrations.add(CreateProjectSync())
    app.migrations.add(AddProjectRepositoryBindings())
}

// MARK: - Repository key

/// Normalises a git remote URL (https, ssh, scp-like) or a free key to `host/path`, lower case, without credentials,
/// scheme, port-less `.git` suffix and trailing slashes. Free keys (no host) are accepted as `[a-z0-9._-/]`.
enum RepositoryKey {
    static func normalize(_ raw: String) throws -> String {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !s.isEmpty, s.count <= 300, !s.unicodeScalars.contains(where: { CharacterSet.controlCharacters.contains($0) }) else {
            throw Abort(.badRequest, reason: "invalid_repository")
        }
        if let range = s.range(of: "://") { s = String(s[range.upperBound...]) }
        // Credentials (user:token@host) never enter the key.
        if let at = s.firstIndex(of: "@"), !s[..<at].contains("/") { s = String(s[s.index(after: at)...]) }
        // scp-like git@host:owner/repo and host:port/path -> host/path (a purely numeric first segment is a port).
        if let colon = s.firstIndex(of: ":"), !s[..<colon].contains("/") {
            let host = String(s[..<colon])
            var rest = String(s[s.index(after: colon)...])
            let first = rest.prefix(while: { $0 != "/" })
            if !first.isEmpty, first.allSatisfy(\.isNumber) { rest = String(rest.dropFirst(first.count)) }
            while rest.hasPrefix("/") { rest.removeFirst() }
            s = host + "/" + rest
        }
        while s.hasSuffix("/") { s.removeLast() }
        if s.hasSuffix(".git") { s.removeLast(4) }
        while s.hasPrefix("/") { s.removeFirst() }
        let allowed = Set("abcdefghijklmnopqrstuvwxyz0123456789._-/")
        guard !s.isEmpty, s.count <= 200, s.allSatisfy({ allowed.contains($0) }), !s.contains("//"), !s.contains("..") else {
            throw Abort(.badRequest, reason: "invalid_repository")
        }
        return s
    }
}

// MARK: - DTOs

struct ProjectSyncDTO: Content {
    /// False when the project has no repository binding yet (state is then `never`).
    let bound: Bool
    let repository: String?
    /// `fresh` | `stale` | `never`
    let state: String
    let lastSyncedAt: Date?
    let lastSyncedBy: String?
    /// Whole days since the last sync; null if never synced.
    let daysSince: Int?
    let staleAfterDays: Int
    let repoRef: String?
    let lastSummary: String?
    /// All bindings of the project in default order (oldest first). Only set on project-level responses; the flat
    /// fields above then describe the stalest binding (when `repository` selects one binding this stays nil).
    var bindings: [ProjectSyncDTO]? = nil

    static let defaultStaleAfterDays = 3

    /// Every binding as its own DTO in default order (oldest first, then id).
    static func list(_ bindings: [ProjectRepositoryBinding], now: Date = Date(), includeSummary: Bool = true) -> [ProjectSyncDTO] {
        bindings.sorted { a, b in
            let (x, y) = (a.createdAt ?? .distantPast, b.createdAt ?? .distantPast)
            return x != y ? x < y : (a.id?.uuidString ?? "") < (b.id?.uuidString ?? "")
        }.map { make($0, now: now, includeSummary: includeSummary) }
    }

    /// Flat stalest state plus the `bindings` list.
    static func overview(_ bindings: [ProjectRepositoryBinding], now: Date = Date(), includeSummary: Bool = true) -> ProjectSyncDTO {
        var dto = make(stalest: bindings, now: now, includeSummary: includeSummary)
        dto.bindings = list(bindings, now: now, includeSummary: includeSummary)
        return dto
    }

    static func make(_ binding: ProjectRepositoryBinding?, now: Date = Date(), includeSummary: Bool = true) -> ProjectSyncDTO {
        guard let binding else {
            return ProjectSyncDTO(bound: false, repository: nil, state: "never", lastSyncedAt: nil, lastSyncedBy: nil, daysSince: nil,
                                  staleAfterDays: defaultStaleAfterDays, repoRef: nil, lastSummary: nil)
        }
        var state = "never", days: Int?
        if let last = binding.lastSyncedAt {
            let elapsed = max(0, now.timeIntervalSince(last))
            days = Int(elapsed / 86_400)
            state = elapsed < Double(binding.staleAfterDays) * 86_400 ? "fresh" : "stale"
        }
        return ProjectSyncDTO(bound: true, repository: binding.repoKey, state: state, lastSyncedAt: binding.lastSyncedAt,
            lastSyncedBy: binding.lastSyncedByLabel, daysSince: days, staleAfterDays: binding.staleAfterDays,
            repoRef: binding.lastRepoRef, lastSummary: includeSummary ? binding.lastSummary : nil)
    }

    /// Flat state of a project with several bindings: the stalest one (never before stale before fresh, then the larger
    /// `daysSince`, then the default binding order). Zero bindings = unbound; one binding = that binding.
    static func make(stalest bindings: [ProjectRepositoryBinding], now: Date = Date(), includeSummary: Bool = true) -> ProjectSyncDTO {
        let dtos = list(bindings, now: now, includeSummary: includeSummary)
        func rank(_ d: ProjectSyncDTO) -> Int { d.state == "never" ? 2 : d.state == "stale" ? 1 : 0 }
        var best: ProjectSyncDTO?
        for d in dtos {
            guard let current = best else { best = d; continue }
            if rank(d) > rank(current) || (rank(d) == rank(current) && (d.daysSince ?? 0) > (current.daysSince ?? 0)) { best = d }
        }
        return best ?? make(nil)
    }
}

/// Per-project sync entry of the command center.
struct ProjectSyncEntry: Content {
    let projectID: UUID
    let name: String
    let sync: ProjectSyncDTO
    /// get_stale_projects only: the bindings that are not fresh.
    var staleBindings: [ProjectSyncDTO]? = nil
}

struct RepositoryMatch: Content {
    let projectID: UUID
    let name: String
    let sync: ProjectSyncDTO
}

struct RepositoryLookupDTO: Content {
    let repository: String
    let found: Bool
    /// Visible, granted projects bound to this repository. More than one = ambiguous; ask the user.
    let matches: [RepositoryMatch]
    /// Projects bound to this repository that exist for the user but are not part of this connection's grant.
    let outsideGrant: Int
    let hint: String
}
