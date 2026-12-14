import Fluent
import Vapor

// Per-project notification choice of one account (card A2D9D40E, ADR 0053). One row per account and project; no row means
// "inherit from the parent project, else the account settings as before". The same rule runs when a trigger is queued and
// again when the row is sent (`PushTriggers`, `PushDelivery`).

/// The kinds of messages a project choice switches. `projectChat` is the project chat (the old `chat_prefs.notifyProjectChat`).
enum NotifyKey: String, CaseIterable, Codable, Sendable {
    case reminders, agentQuestions = "agent_questions", agentReviews = "agent_reviews", assignments, comments, mentions
    case projectChat = "project_chat"

    init(_ category: PushCategory) {
        switch category {
        case .reminders: self = .reminders
        case .agentQuestions: self = .agentQuestions
        case .agentReviews: self = .agentReviews
        case .assignments: self = .assignments
        case .mentions: self = .mentions
        default: self = .comments
        }
    }
}

enum NotifyMode: String, Codable, CaseIterable, Sendable {
    /// Every message of the project (also the project chat), whatever the account switches say.
    case all
    /// Only what is addressed to me: assigned to me, a question or review named for me, an @ mention, my own reminders.
    case mine
    /// Nothing from this project. Cards, "Für dich" and the badge stay complete.
    case muted
    /// Every kind on its own, plus a separate switch for comments written by agents.
    case custom
}

final class ProjectNotifyPref: Model, @unchecked Sendable {
    static let schema = "project_notify_prefs"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "mode") var mode: String
    /// Used by `custom` only; always the full set of `NotifyKey`s once written.
    @Field(key: "categories") var categories: [String: Bool]
    @Field(key: "agent_comments") var agentComments: Bool
    /// Last change of mode or project chat: switching the project chat on does not announce older messages.
    @Field(key: "changed_at") var changedAt: Date
    init() {}
}

struct CreateProjectNotifyPrefs: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ProjectNotifyPref.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("mode", .string, .required)
            .field("categories", .json, .required)
            .field("agent_comments", .bool, .required, .sql(.default(true)))
            .field("changed_at", .datetime, .required)
            .unique(on: "user_id", "project_id").create()
    }
    func revert(on db: any Database) async throws { try await db.schema(ProjectNotifyPref.schema).delete() }
}

/// The three project chat switches (`chat_prefs`) become a choice of this table; a row that deviated from the defaults
/// turns into `custom` with the account's values for everything else, so nothing changes for anybody. The old table goes.
struct FoldChatPrefsIntoProjectNotify: AsyncMigration {
    func prepare(on db: any Database) async throws {
        let rows = try await ChatPrefLegacy.query(on: db).all()
        var accounts: [UUID: [String: Bool]] = [:]
        var migrated: [ProjectNotifyPref] = []
        for old in rows where old.notifyProjectChat || !old.notifyMentions || !old.notifyReplies {
            var base = accounts[old.userID]
            if base == nil { base = try await PushService.prefs(of: old.userID, on: db).categories; accounts[old.userID] = base }
            var categories = NotifyChoice.accountValues(base ?? PushCategory.defaults)
            categories[NotifyKey.projectChat.rawValue] = old.notifyProjectChat && base?["comments"] != false
            if !old.notifyMentions { categories[NotifyKey.mentions.rawValue] = false }
            if !old.notifyReplies { categories[NotifyKey.comments.rawValue] = false }
            let row = ProjectNotifyPref()
            row.userID = old.userID; row.projectID = old.projectID; row.mode = NotifyMode.custom.rawValue
            row.categories = categories; row.agentComments = true; row.changedAt = old.changedAt
            try await row.save(on: db)
            migrated.append(row)
        }
        try await giveSubprojectsTheirOldDefaults(migrated, accounts: accounts, on: db)
        try await db.schema(ChatPrefLegacy.schema).delete()
    }
    /// The old switches counted for one project only; a choice now reaches its subprojects. A subproject without a row of its own
    /// therefore gets one that holds what it had before (project chat off, mentions on, the account's values otherwise).
    private func giveSubprojectsTheirOldDefaults(_ migrated: [ProjectNotifyPref], accounts: [UUID: [String: Bool]], on db: any Database) async throws {
        guard !migrated.isEmpty else { return }
        var children: [UUID: [UUID]] = [:]
        for project in try await Project.query(on: db).all() {
            if let parent = project.parentID, let id = project.id { children[parent, default: []].append(id) }
        }
        for (user, mine) in Dictionary(grouping: migrated, by: \.userID) {
            var has = Set(mine.map(\.projectID))
            var queue = Array(has)
            var visited = Set(queue)
            while let next = queue.popLast() {
                for child in children[next] ?? [] where visited.insert(child).inserted {
                    queue.append(child)
                    guard has.insert(child).inserted else { continue }
                    var categories = NotifyChoice.accountValues(accounts[user] ?? PushCategory.defaults)
                    categories[NotifyKey.projectChat.rawValue] = false
                    let row = ProjectNotifyPref()
                    row.userID = user; row.projectID = child; row.mode = NotifyMode.custom.rawValue
                    row.categories = categories; row.agentComments = true; row.changedAt = Date()
                    try await row.save(on: db)
                }
            }
        }
    }

    func revert(on db: any Database) async throws {
        try await db.schema(ChatPrefLegacy.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("notify_project_chat", .bool, .required, .sql(.default(false)))
            .field("changed_at", .datetime, .required)
            .field("notify_mentions", .bool, .required, .sql(.default(true)))
            .field("notify_replies", .bool, .required, .sql(.default(true)))
            .unique(on: "user_id", "project_id").create()
    }
}

/// Read-only view of the retired `chat_prefs` table, only for the migration above.
final class ChatPrefLegacy: Model, @unchecked Sendable {
    static let schema = "chat_prefs"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "notify_project_chat") var notifyProjectChat: Bool
    @Field(key: "notify_mentions") var notifyMentions: Bool
    @Field(key: "notify_replies") var notifyReplies: Bool
    @Field(key: "changed_at") var changedAt: Date
    init() {}
}

/// What applies to one account in one project (own row or the nearest ancestor's).
struct NotifyPolicy: Equatable, Sendable {
    var mode: NotifyMode
    var categories: [String: Bool]
    var agentComments: Bool
    var changedAt: Date
    /// The project the choice was made on.
    var sourceProjectID: UUID

    /// Whether a message of this kind is announced. `direct`: a question, review or plan is named for this person.
    /// `byAgent`: the card comment was written by an agent.
    func allows(_ key: NotifyKey, direct: Bool = true, byAgent: Bool = false) -> Bool {
        switch mode {
        case .muted: return false
        case .all: return true
        case .mine:
            switch key {
            case .reminders, .assignments, .mentions: return true
            case .agentQuestions, .agentReviews: return direct
            case .comments, .projectChat: return false
            }
        case .custom:
            guard categories[key.rawValue] ?? NotifyChoice.fallback(key) else { return false }
            return key == .comments && byAgent ? agentComments : true
        }
    }
}

struct NotifyChoice: Content, Equatable {
    var mode: NotifyMode
    var categories: [String: Bool]
    var agentComments: Bool

    /// The account switches of the kinds a project can set, plus the project chat (off, as it always was).
    static func accountValues(_ account: [String: Bool]) -> [String: Bool] {
        var result: [String: Bool] = [:]
        for key in NotifyKey.allCases { result[key.rawValue] = key == .projectChat ? false : account[key.rawValue] ?? PushCategory.defaults[key.rawValue] ?? false }
        return result
    }
    static func fallback(_ key: NotifyKey) -> Bool { key == .projectChat ? false : PushCategory.defaults[key.rawValue] ?? false }
}

struct NotifyChoicePatch: Content {
    var mode: NotifyMode
    var categories: [String: Bool]?
    var agentComments: Bool?
}

struct ProjectNotifyDTO: Content, Equatable {
    struct Source: Content, Equatable { var projectID: UUID; var name: String }
    var projectID: UUID
    var name: String
    var parentID: UUID?
    /// The own choice; nil = none.
    var own: NotifyChoice?
    /// What applies (own, else the nearest ancestor's); nil = the account settings as before.
    var effective: NotifyChoice?
    /// Set when `effective` comes from an ancestor.
    var inheritedFrom: Source?
}

struct ProjectNotifyList: Content { var projects: [ProjectNotifyDTO] }

/// Resolution of the choice, shared by queueing, sending and the API.
enum ProjectNotifyStore {
    /// The project and its ancestors, nearest first.
    static func chain(_ projectID: UUID, on db: any Database) async throws -> [UUID] {
        var result: [UUID] = [], next: UUID? = projectID
        while let id = next, !result.contains(id), result.count < 64 {
            result.append(id)
            next = try await Project.query(on: db).filter(\.$id == id).first()?.parentID
        }
        return result
    }

    static func policies(users: [UUID], project projectID: UUID, on db: any Database) async throws -> [UUID: NotifyPolicy] {
        guard !users.isEmpty else { return [:] }
        let order = try await chain(projectID, on: db)
        let rows = try await ProjectNotifyPref.query(on: db).filter(\.$userID ~~ users).filter(\.$projectID ~~ order).all()
        var result: [UUID: NotifyPolicy] = [:]
        for id in order {
            for row in rows where row.projectID == id && result[row.userID] == nil { result[row.userID] = policy(row) }
        }
        return result
    }

    static func policy(user: UUID, project: UUID, on db: any Database) async throws -> NotifyPolicy? {
        try await policies(users: [user], project: project, on: db)[user]
    }

    static func policy(_ row: ProjectNotifyPref) -> NotifyPolicy {
        NotifyPolicy(mode: NotifyMode(rawValue: row.mode) ?? .custom, categories: row.categories, agentComments: row.agentComments,
                     changedAt: row.changedAt, sourceProjectID: row.projectID)
    }

    static func choice(_ row: ProjectNotifyPref) -> NotifyChoice {
        NotifyChoice(mode: NotifyMode(rawValue: row.mode) ?? .custom, categories: row.categories, agentComments: row.agentComments)
    }
}

/// Reading and writing the own choices; every account only sees and changes its own.
struct ProjectNotifyService: Sendable {
    let user: User
    let db: any Database

    private func me() throws -> UUID { try user.requireID() }

    /// Choices of the listed projects. The chain only follows parents the person can see.
    private func dtos(_ projects: [Project], visible: [UUID: Project]) async throws -> [ProjectNotifyDTO] {
        let me = try me()
        let rows = try await ProjectNotifyPref.query(on: db).filter(\.$userID == me).all()
        let byProject = Dictionary(rows.map { ($0.projectID, $0) }, uniquingKeysWith: { a, _ in a })
        return try projects.map { project in
            let id = try project.requireID()
            var inherited: ProjectNotifyPref?, from: Project?
            var next = project.parentID, seen: Set<UUID> = [id]
            while inherited == nil, let pid = next, let parent = visible[pid], seen.insert(pid).inserted {
                if let row = byProject[pid] { inherited = row; from = parent }
                next = parent.parentID
            }
            let own = byProject[id]
            let eff = own ?? inherited
            var source: ProjectNotifyDTO.Source?
            if own == nil, let from, let fromID = from.id { source = .init(projectID: fromID, name: from.name) }
            return ProjectNotifyDTO(projectID: id, name: project.name, parentID: project.parentID.flatMap { visible[$0] == nil ? nil : $0 },
                                    own: own.map(ProjectNotifyStore.choice), effective: eff.map(ProjectNotifyStore.choice),
                                    inheritedFrom: source)
        }
    }

    func list() async throws -> ProjectNotifyList {
        let all = try await ProjectAccess(user: user, db: db).visibleProjects()
        let visible = Dictionary(all.compactMap { p in p.id.map { ($0, p) } }, uniquingKeysWith: { a, _ in a })
        return ProjectNotifyList(projects: try await dtos(all, visible: visible).sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending })
    }

    func get(_ projectID: UUID) async throws -> ProjectNotifyDTO {
        _ = try await ProjectAccess(user: user, db: db).project(projectID)
        let all = try await ProjectAccess(user: user, db: db).visibleProjects()
        let visible = Dictionary(all.compactMap { p in p.id.map { ($0, p) } }, uniquingKeysWith: { a, _ in a })
        guard let project = visible[projectID] else { throw Abort(.notFound) }
        return try await dtos([project], visible: visible)[0]
    }

    func set(_ projectID: UUID, _ patch: NotifyChoicePatch, seed: [String: Bool]? = nil) async throws -> ProjectNotifyDTO {
        _ = try await ProjectAccess(user: user, db: db).project(projectID)
        let me = try me()
        if let given = patch.categories, given.keys.contains(where: { NotifyKey(rawValue: $0) == nil }) { throw Abort(.badRequest, reason: "invalid_notify_category") }
        let existing = try await ProjectNotifyPref.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID).first()
        // `custom` starts from what applies now (own, inherited or the account), so switching to it changes nothing at first.
        // A row in mode `all` keeps no meaningful categories (everything counts), so only a seed describes it.
        var start = existing.flatMap { $0.mode == NotifyMode.all.rawValue ? seed : ProjectNotifyStore.policy($0).categories } ?? seed
        var startAgent = existing?.agentComments
        if start == nil {
            if let now = try await ProjectNotifyStore.policy(user: me, project: projectID, on: db), now.mode == .custom {
                start = now.categories; startAgent = now.agentComments
            } else {
                start = NotifyChoice.accountValues(try await PushService.prefs(of: me, on: db).categories)
            }
        }
        var categories = NotifyChoice.accountValues([:]).merging(start ?? [:]) { _, new in new }
        for (key, on) in patch.categories ?? [:] { categories[key] = on }
        let row = existing ?? ProjectNotifyPref()
        let chatBefore = existing.map { ProjectNotifyStore.policy($0).allows(.projectChat) } ?? false
        row.userID = me; row.projectID = projectID; row.mode = patch.mode.rawValue
        row.categories = categories; row.agentComments = patch.agentComments ?? startAgent ?? true
        if existing == nil || existing?.mode != patch.mode.rawValue || ProjectNotifyStore.policy(row).allows(.projectChat) != chatBefore { row.changedAt = Date() }
        do { try await row.save(on: db) } catch {
            // Lost a race on the unique key: the other writer's row is changed instead.
            guard existing == nil, let winner = try await ProjectNotifyPref.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID).first() else { throw error }
            winner.mode = row.mode; winner.categories = row.categories; winner.agentComments = row.agentComments; winner.changedAt = row.changedAt
            try await winner.save(on: db)
        }
        return try await get(projectID)
    }

    func reset(_ projectID: UUID) async throws -> ProjectNotifyDTO {
        _ = try await ProjectAccess(user: user, db: db).project(projectID)
        let me = try me()
        try await ProjectNotifyPref.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID).delete()
        return try await get(projectID)
    }

    /// The three switches of the old chat settings as a view of the choice (the Apple app still reads and writes them).
    func chatView(_ projectID: UUID) async throws -> ChatPrefsDTO {
        let me = try me()
        let policy = try await ProjectNotifyStore.policy(user: me, project: projectID, on: db)
        guard let policy else { return ChatPrefsDTO(notifyProjectChat: false, notifyMentions: true, notifyReplies: true) }
        return ChatPrefsDTO(notifyProjectChat: policy.allows(.projectChat), notifyMentions: policy.allows(.mentions), notifyReplies: policy.allows(.comments))
    }

    /// A write of the old chat switches (the Apple app). It never lifts a choice the person made on purpose: "Nur was mich
    /// betrifft" and "Stumm" stay as they are (the app shows the unchanged state again), "Alles" becomes "Angepasst" with
    /// everything on except what was switched off, and no choice or "Angepasst" changes the switches as before.
    func setChatView(_ projectID: UUID, _ patch: ChatPrefsPatch) async throws -> ChatPrefsDTO {
        var changes: [String: Bool] = [:]
        if let on = patch.notifyProjectChat { changes[NotifyKey.projectChat.rawValue] = on }
        if let on = patch.notifyMentions { changes[NotifyKey.mentions.rawValue] = on }
        if let on = patch.notifyReplies { changes[NotifyKey.comments.rawValue] = on }
        let now = try await ProjectNotifyStore.policy(user: me(), project: projectID, on: db)
        switch now?.mode {
        case .muted?, .mine?: break
        case .all?:
            if changes.values.contains(false) {
                let everything = Dictionary(uniqueKeysWithValues: NotifyKey.allCases.map { ($0.rawValue, true) })
                _ = try await set(projectID, NotifyChoicePatch(mode: .custom, categories: changes, agentComments: true), seed: everything)
            }
        case .custom?, nil:
            _ = try await set(projectID, NotifyChoicePatch(mode: .custom, categories: changes, agentComments: nil))
        }
        return try await chatView(projectID)
    }
}

struct ProjectNotifyController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        v1.get("me", "project-notifications", use: list)
        v1.get("projects", ":id", "notifications", use: get)
        v1.put("projects", ":id", "notifications", use: set)
        v1.delete("projects", ":id", "notifications", use: reset)
    }

    private func service(_ req: Request) async throws -> ProjectNotifyService { ProjectNotifyService(user: try await req.requireUser(), db: req.db) }
    private func param(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        return id
    }

    @Sendable func list(_ req: Request) async throws -> ProjectNotifyList { try await service(req).list() }
    @Sendable func get(_ req: Request) async throws -> ProjectNotifyDTO { try await service(req).get(param(req)) }
    @Sendable func set(_ req: Request) async throws -> ProjectNotifyDTO {
        let body: NotifyChoicePatch
        do { body = try req.content.decode(NotifyChoicePatch.self) } catch { throw Abort(.badRequest, reason: "invalid_notify_choice") }
        return try await service(req).set(param(req), body)
    }
    @Sendable func reset(_ req: Request) async throws -> ProjectNotifyDTO { try await service(req).reset(param(req)) }
}

func configureProjectNotify(_ app: Application) {
    app.migrations.add(CreateProjectNotifyPrefs())
    app.migrations.add(FoldChatPrefsIntoProjectNotify())
}
