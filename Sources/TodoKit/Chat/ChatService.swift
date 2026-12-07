import Fluent
import Vapor

struct ChatMessagePreview: Content {
    var authorName: String?
    var authorKind: String?
    var body: String
    var createdAt: Date
}

struct ChatThread: Content {
    var key: String
    var kind: String
    var taskID: UUID?
    var title: String
    var lastMessage: ChatMessagePreview?
    var unread: Int
    var openQuestions: Int
    var openQuestionForMe: Bool
    var canWrite: Bool
}

struct ChatThreads: Content {
    var projectID: UUID
    var role: ProjectRole
    var canWriteProjectChat: Bool
    var canWriteCards: Bool
    var unreadTotal: Int
    var notifyProjectChat: Bool
    var notifyMentions: Bool
    var notifyReplies: Bool
    /// The role the person asked for and nobody granted yet (`comment` or `edit`); nil without an open request.
    var roleRequest: String?
    /// Everybody who can read this project (they all read the project chat): "Alle n Personen mit Zugriff lesen mit".
    var readerCount: Int
    var threads: [ChatThread]
}

struct ChatPrefsDTO: Content { var notifyProjectChat: Bool; var notifyMentions: Bool; var notifyReplies: Bool }
/// Partial update: only the sent switches change.
struct ChatPrefsPatch: Content { var notifyProjectChat: Bool?; var notifyMentions: Bool?; var notifyReplies: Bool? }
struct RoleRequestDTO: Content { var role: String? }
struct RoleRequestBody: Content { var role: String }

struct RoleAskDTO: Content {
    var projectID: UUID
    var projectName: String
    var userID: UUID
    var userName: String
    var role: String
    var createdAt: Date?
}

struct ChatUnread: Content {
    struct PerProject: Content { var projectID: UUID; var unread: Int }
    struct ForYou: Content {
        var projectID: UUID
        var projectName: String
        var key: String
        var taskID: UUID?
        var title: String
        var unread: Int
        var reason: String
        var lastMessage: ChatMessagePreview?
    }
    var total: Int
    var projects: [PerProject]
    var forYou: [ForYou]
}

/// Chat tab: conversation list, read markers, unread counters and prefs (contracts/chat.yaml, ADR 0050).
/// Messages themselves stay in `project_comments` and `comments`; rights always go through `ProjectAccess`.
struct ChatService: Sendable {
    let user: User
    let db: any Database

    static let threadLimit = 200
    /// Newest card messages read per project for the list; bounds the work on very old, chatty projects.
    static let scanLimit = 2000
    static let unreadScanLimit = 5000
    static let previewLength = 200

    private var access: ProjectAccess { ProjectAccess(user: user, db: db) }

    enum Key: Equatable { case project, card(UUID) }

    static func parse(_ raw: String) throws -> Key {
        if raw == "project" { return .project }
        if raw.hasPrefix("task:"), let id = UUID(uuidString: String(raw.dropFirst(5))) { return .card(id) }
        throw Abort(.notFound)
    }

    private func baseline() async throws -> Date {
        try await ChatBaseline.query(on: db).first()?.at ?? .distantPast
    }

    /// Without a marker only messages since the roll-out count; with one, those after it.
    private static func isUnread(_ created: Date, mark: Date?, baseline: Date) -> Bool {
        guard created >= baseline else { return false }
        return mark.map { created > $0 } ?? true
    }

    private static func preview(_ body: String, name: String?, kind: String?, at: Date) -> ChatMessagePreview {
        ChatMessagePreview(authorName: name, authorKind: kind, body: PushContent.clip(body, previewLength), createdAt: at)
    }

    // MARK: Thread list

    func threads(_ projectID: UUID, unreadOnly: Bool) async throws -> ChatThreads {
        guard let project = try await Project.find(projectID, on: db) else { throw Abort(.notFound) }
        let visibility = try await SharingAccess(user: user, db: db).require(project, role: .read)
        let role = visibility.role ?? .read
        let me = try user.requireID()
        let base = try await baseline()
        let marks = Dictionary(try await ChatRead.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID).all()
            .map { ($0.threadKey, $0.lastReadAt) }, uniquingKeysWith: { a, _ in a })

        // Project chat.
        let lastProject = try await ProjectComment.query(on: db).filter(\.$projectID == projectID)
            .sort(\.$createdAt, .descending).first()
        var unreadQuery = ProjectComment.query(on: db).filter(\.$projectID == projectID).filter(\.$authorID != me).filter(\.$createdAt >= base)
        if let mark = marks["project"] { unreadQuery = unreadQuery.filter(\.$createdAt > mark) }
        let projectUnread = try await unreadQuery.count()

        // Card conversations: newest messages of the project's cards, plus open questions.
        let comments = try await TaskComment.query(on: db)
            .join(TodoTask.self, on: \TaskComment.$taskID == \TodoTask.$id)
            .filter(TodoTask.self, \.$projectID == projectID)
            .sort(\.$createdAt, .descending).limit(Self.scanLimit).all()
        let questions = try await TaskQuestion.query(on: db)
            .join(TodoTask.self, on: \TaskQuestion.$taskID == \TodoTask.$id)
            .filter(TodoTask.self, \.$projectID == projectID).filter(\.$state == "open").all()

        struct Card { var last: TaskComment?; var unread = 0; var questions = 0; var forMe = false; var activity = Date.distantPast }
        var cards: [UUID: Card] = [:]
        for c in comments {
            var card = cards[c.taskID] ?? Card()
            if card.last == nil { card.last = c; card.activity = c.createdAt ?? .distantPast }
            if c.authorID != me, Self.isUnread(c.createdAt ?? .distantPast, mark: marks["task:\(c.taskID)"], baseline: base) { card.unread += 1 }
            cards[c.taskID] = card
        }
        for q in questions {
            var card = cards[q.taskID] ?? Card()
            card.questions += 1
            if q.assigneeID == nil || q.assigneeID == me { card.forMe = true }
            if card.last == nil { card.activity = max(card.activity, q.createdAt ?? .distantPast) }
            cards[q.taskID] = card
        }
        let unreadTotal = projectUnread + cards.values.reduce(0) { $0 + $1.unread }
        let listed = cards.filter { !unreadOnly || $0.value.unread > 0 }
            .sorted { ($0.value.activity, $0.key.uuidString) > ($1.value.activity, $1.key.uuidString) }.prefix(Self.threadLimit)
        let tasks = Dictionary(uniqueKeysWithValues: try await TodoTask.query(on: db).filter(\.$id ~~ listed.map(\.key)).all()
            .compactMap { t in t.id.map { ($0, t) } })
        let names = try await displayNames(listed.compactMap { $0.value.last?.authorID } + [lastProject?.authorID].compactMap { $0 }, on: db)

        let canWriteChat = role.rank >= ProjectRole.edit.rank, canWriteCards = role.rank >= ProjectRole.comment.rank
        var result = [ChatThread(key: "project", kind: "project", taskID: nil, title: project.name,
            lastMessage: lastProject.map { Self.preview($0.body, name: names[$0.authorID], kind: "person", at: $0.createdAt ?? .distantPast) },
            unread: projectUnread, openQuestions: 0, openQuestionForMe: false, canWrite: canWriteChat)]
        for (id, card) in listed {
            guard let task = tasks[id] else { continue }
            let last = card.last.map { c in
                Self.preview(c.body, name: c.authorKind == "agent" ? (c.authorLabel ?? names[c.authorID]) : names[c.authorID],
                             kind: c.authorKind ?? "person", at: c.createdAt ?? .distantPast)
            }
            result.append(ChatThread(key: "task:\(id)", kind: "card", taskID: id, title: task.title, lastMessage: last, unread: card.unread,
                openQuestions: card.questions, openQuestionForMe: card.forMe, canWrite: canWriteCards))
        }
        let pref = try await prefsDTO(projectID)
        return ChatThreads(projectID: projectID, role: role, canWriteProjectChat: canWriteChat, canWriteCards: canWriteCards,
                           unreadTotal: unreadTotal, notifyProjectChat: pref.notifyProjectChat, notifyMentions: pref.notifyMentions,
                           notifyReplies: pref.notifyReplies, roleRequest: try await openRoleRequest(projectID, current: role),
                           readerCount: try await SyncRecorder.readers(of: project, on: db).count, threads: result)
    }

    // MARK: Read marker

    func markRead(_ projectID: UUID, key raw: String) async throws {
        _ = try await access.project(projectID)
        let key = try Self.parse(raw)
        if case .card(let taskID) = key {
            guard let task = try await TodoTask.find(taskID, on: db), task.projectID == projectID else { throw Abort(.notFound) }
        }
        let me = try user.requireID(), now = Date()
        func update() async throws -> Bool {
            guard let row = try await ChatRead.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID)
                .filter(\.$threadKey == raw).first() else { return false }
            row.lastReadAt = now
            try await row.save(on: db)
            return true
        }
        if try await update() { return }
        do { try await ChatRead(userID: me, projectID: projectID, threadKey: raw, lastReadAt: now).save(on: db) }
        catch {
            // Lost a race on the unique key: the other writer's row is updated instead.
            guard try await update() else { throw error }
        }
    }

    // MARK: Prefs

    private func prefsDTO(_ projectID: UUID) async throws -> ChatPrefsDTO {
        let me = try user.requireID()
        let row = try await ChatPref.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID).first()
        return ChatPrefsDTO(notifyProjectChat: row?.notifyProjectChat ?? false, notifyMentions: row?.notifyMentions ?? true, notifyReplies: row?.notifyReplies ?? true)
    }

    func prefs(_ projectID: UUID) async throws -> ChatPrefsDTO {
        _ = try await access.project(projectID)
        return try await prefsDTO(projectID)
    }

    func setPrefs(_ projectID: UUID, _ patch: ChatPrefsPatch) async throws -> ChatPrefsDTO {
        guard patch.notifyProjectChat != nil || patch.notifyMentions != nil || patch.notifyReplies != nil else { throw Abort(.badRequest, reason: "invalid_chat_prefs") }
        _ = try await access.project(projectID)
        let me = try user.requireID()
        func apply(_ row: ChatPref) {
            if let on = patch.notifyProjectChat, on != row.notifyProjectChat { row.notifyProjectChat = on; row.changedAt = Date() }
            if let on = patch.notifyMentions { row.notifyMentions = on }
            if let on = patch.notifyReplies { row.notifyReplies = on }
        }
        func update() async throws -> Bool {
            guard let row = try await ChatPref.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID).first() else { return false }
            apply(row)
            try await row.save(on: db)
            return true
        }
        if try await !update() {
            let row = ChatPref(userID: me, projectID: projectID)
            apply(row)
            if patch.notifyProjectChat != nil { row.changedAt = Date() }
            do { try await row.save(on: db) }
            catch { guard try await update() else { throw error } }
        }
        return try await prefsDTO(projectID)
    }

    // MARK: Role request

    /// The open request: only while the person still has a lower role than asked for.
    private func openRoleRequest(_ projectID: UUID, current: ProjectRole) async throws -> String? {
        let me = try user.requireID()
        guard let row = try await RoleRequest.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID).first(),
              let asked = ProjectRole(rawValue: row.role), asked.rank > current.rank else { return nil }
        return row.role
    }

    private func currentRole(_ projectID: UUID) async throws -> ProjectRole {
        guard let project = try await Project.find(projectID, on: db) else { throw Abort(.notFound) }
        return try await SharingAccess(user: user, db: db).require(project, role: .read).role ?? .read
    }

    func roleRequest(_ projectID: UUID) async throws -> RoleRequestDTO {
        RoleRequestDTO(role: try await openRoleRequest(projectID, current: try await currentRole(projectID)))
    }

    /// Asking for "Kommentieren" or "Bearbeiten": one open request per person, a new ask replaces the old one. The project
    /// activity says who asked, so whoever manages the project sees it and grants the role in the sharing dialog.
    func requestRole(_ projectID: UUID, role raw: String) async throws -> RoleRequestDTO {
        guard let asked = ProjectRole(rawValue: raw), asked == .comment || asked == .edit else { throw Abort(.badRequest, reason: "invalid_role_request") }
        let me = try user.requireID()
        guard try await currentRole(projectID).rank < asked.rank else { throw Abort(.conflict, reason: "role_already_granted") }
        try await db.transaction { db in
            try await lockRow(table: Project.schema, id: projectID, on: db)
            if let row = try await RoleRequest.query(on: db).filter(\.$userID == me).filter(\.$projectID == projectID).first() {
                guard row.role != asked.rawValue else { return }
                row.role = asked.rawValue
                try await row.save(on: db)
            } else {
                try await RoleRequest(userID: me, projectID: projectID, role: asked).save(on: db)
            }
            try await appendProjectActivity(projectID: projectID, actorType: .person, actorID: me, kind: "role.requested", subjectID: nil, on: db)
        }
        return RoleRequestDTO(role: asked.rawValue)
    }

    /// Open role requests the caller may answer (manage role): what "Für dich › Braucht dich" lists. A request is open only
    /// while the asking person still holds a lower role than asked for.
    func roleAsksForMe() async throws -> [RoleAskDTO] {
        let projects = try await access.visibleProjects()
        let byID = Dictionary(uniqueKeysWithValues: try projects.map { (try $0.requireID(), $0) })
        guard !byID.isEmpty else { return [] }
        let rows = try await RoleRequest.query(on: db).filter(\.$projectID ~~ Array(byID.keys)).sort(\.$createdAt, .ascending).all()
        var manages: [UUID: Bool] = [:]
        var result: [RoleAskDTO] = []
        for row in rows {
            guard let project = byID[row.projectID], let asked = ProjectRole(rawValue: row.role) else { continue }
            if manages[row.projectID] == nil { manages[row.projectID] = try await Self.manages(user, project, on: db) }
            guard manages[row.projectID] == true, try await Self.isUnanswered(userID: row.userID, asked: asked, project, on: db) else { continue }
            let name = try await displayNames([row.userID], on: db)[row.userID] ?? "?"
            result.append(RoleAskDTO(projectID: row.projectID, projectName: project.name, userID: row.userID, userName: name,
                                     role: row.role, createdAt: row.createdAt))
        }
        return result
    }

    /// Who decides role requests of a project: "Für dich" and the push notification ask the same question.
    static func manages(_ user: User, _ project: Project, on db: any Database) async throws -> Bool {
        try await SharingAccess(user: user, db: db).visibility(project).role == .manage
    }

    /// A request is open only while the asking account exists and holds a lower role than asked for.
    static func isUnanswered(userID: UUID, asked: ProjectRole, _ project: Project, on db: any Database) async throws -> Bool {
        guard let asker = try await User.find(userID, on: db) else { return false }
        return (try await SharingAccess(user: asker, db: db).visibility(project).role?.rank ?? -1) < asked.rank
    }

    /// "Ablehnen": drops the open request (the person can ask again).
    func declineRoleAsk(_ projectID: UUID, userID: UUID) async throws {
        guard let project = try await Project.find(projectID, on: db) else { throw Abort(.notFound) }
        _ = try await SharingAccess(user: user, db: db).require(project, role: .manage)
        try await RoleRequest.query(on: db).filter(\.$projectID == projectID).filter(\.$userID == userID).delete()
    }

    // MARK: Unread overview

    func unread() async throws -> ChatUnread {
        let me = try user.requireID()
        let projects = try await access.visibleProjects()
        let ids = try projects.map { try $0.requireID() }
        guard !ids.isEmpty else { return ChatUnread(total: 0, projects: [], forYou: []) }
        let names = Dictionary(uniqueKeysWithValues: try projects.map { (try $0.requireID(), $0.name) })
        let base = try await baseline()
        var marks: [UUID: [String: Date]] = [:]
        for r in try await ChatRead.query(on: db).filter(\.$userID == me).all() { marks[r.projectID, default: [:]][r.threadKey] = r.lastReadAt }

        struct Bucket { var unread = 0; var mention = false; var last: (body: String, at: Date, author: UUID, kind: String?, label: String?)? }
        var project: [UUID: Bucket] = [:]
        var cards: [String: (projectID: UUID, taskID: UUID, bucket: Bucket)] = [:]

        func note(_ b: inout Bucket, body: String, at: Date, author: UUID, kind: String?, label: String?) {
            b.unread += 1
            if ChatMentions.userIDs(in: body).contains(me) { b.mention = true }
            if b.last == nil || at > b.last!.at { b.last = (body, at, author, kind, label) }
        }

        for chunk in ids.chunked(into: 500) {
            let rows = try await ProjectComment.query(on: db).filter(\.$projectID ~~ chunk).filter(\.$authorID != me)
                .filter(\.$createdAt >= base).sort(\.$createdAt, .descending).limit(Self.unreadScanLimit).all()
            for c in rows {
                let at = c.createdAt ?? .distantPast
                guard Self.isUnread(at, mark: marks[c.projectID]?["project"], baseline: base) else { continue }
                note(&project[c.projectID, default: Bucket()], body: c.body, at: at, author: c.authorID, kind: "person", label: nil)
            }
            let taskRows = try await TaskComment.query(on: db)
                .join(TodoTask.self, on: \TaskComment.$taskID == \TodoTask.$id)
                .filter(TodoTask.self, \.$projectID ~~ chunk).filter(\.$authorID != me).filter(\.$createdAt >= base)
                .sort(\.$createdAt, .descending).limit(Self.unreadScanLimit).all()
            for c in taskRows {
                let pid = try c.joined(TodoTask.self).projectID
                let key = "task:\(c.taskID)", at = c.createdAt ?? .distantPast
                guard Self.isUnread(at, mark: marks[pid]?[key], baseline: base) else { continue }
                var entry = cards[key] ?? (pid, c.taskID, Bucket())
                note(&entry.bucket, body: c.body, at: at, author: c.authorID, kind: c.authorKind, label: c.authorLabel)
                cards[key] = entry
            }
        }

        // Cards that concern me: I wrote in them, or I am responsible.
        let cardTaskIDs = cards.values.map(\.taskID)
        var tasks: [UUID: TodoTask] = [:], joined = Set<UUID>()
        for chunk in cardTaskIDs.chunked(into: 500) {
            for t in try await TodoTask.query(on: db).filter(\.$id ~~ chunk).all() { if let id = t.id { tasks[id] = t } }
            joined.formUnion(try await TaskComment.query(on: db).filter(\.$authorID == me).filter(\.$taskID ~~ chunk).all(\.$taskID))
        }
        let authors = try await displayNames(Array(project.values.compactMap { $0.last?.author }) + cards.values.compactMap { $0.bucket.last?.author }, on: db)
        func preview(_ b: Bucket) -> ChatMessagePreview? {
            b.last.map { Self.preview($0.body, name: $0.kind == "agent" ? ($0.label ?? authors[$0.author]) : authors[$0.author], kind: $0.kind ?? "person", at: $0.at) }
        }

        var perProject: [UUID: Int] = [:], forYou: [(at: Date, item: ChatUnread.ForYou)] = []
        for (pid, b) in project {
            perProject[pid, default: 0] += b.unread
            if b.mention, let last = b.last {
                forYou.append((last.at, .init(projectID: pid, projectName: names[pid] ?? "", key: "project", taskID: nil, title: names[pid] ?? "",
                                              unread: b.unread, reason: "mention", lastMessage: preview(b))))
            }
        }
        for (key, entry) in cards {
            perProject[entry.projectID, default: 0] += entry.bucket.unread
            guard let task = tasks[entry.taskID], let last = entry.bucket.last else { continue }
            let involved = joined.contains(entry.taskID) || task.assigneeID == me
            guard entry.bucket.mention || involved else { continue }
            forYou.append((last.at, .init(projectID: entry.projectID, projectName: names[entry.projectID] ?? "", key: key, taskID: entry.taskID,
                                          title: task.title, unread: entry.bucket.unread, reason: entry.bucket.mention ? "mention" : "reply",
                                          lastMessage: preview(entry.bucket))))
        }
        let sorted = perProject.sorted { $0.key.uuidString < $1.key.uuidString }.filter { $0.value > 0 }
        return ChatUnread(total: perProject.values.reduce(0, +), projects: sorted.map { .init(projectID: $0.key, unread: $0.value) },
                          forYou: Array(forYou.sorted { $0.at > $1.at }.prefix(50).map(\.item)))
    }
}
