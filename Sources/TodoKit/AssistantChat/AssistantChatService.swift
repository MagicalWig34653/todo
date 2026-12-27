import Fluent
import Vapor

struct AssistantStatusDTO: Content {
    let available: Bool
    let runner: String
    let requested: Bool
    let canAskLino: Bool
    /// Lino rejected the request of this account.
    let declined: Bool
    /// A runner answers this account at all: an own paired one or one an administrator released (ADR 0051).
    let paired: Bool
    /// A notification about the answer can actually reach this account (APNs on, a registered device, category on).
    let notify: Bool
    /// The stored choice of the account: `runner` | `api`.
    let route: String
    /// The API way for the project given with the request.
    let api: AssistantAPIStateDTO
}

struct AssistantContextDTO: Content {
    let kind: String
    let id: UUID?
    let label: String?
}

struct AssistantConversationSummary: Content {
    let id: UUID
    let title: String
    let createdAt: Date
    let updatedAt: Date
    let messageCount: Int
    let context: AssistantContextDTO
}

struct AssistantMessageDTO: Content {
    let id: UUID
    let conversationID: UUID
    let role: String
    let text: String
    let createdAt: Date
    /// Questions: sent | waiting | answering | answered | failed (cancelled only in the reply to a withdrawal); answers: answered.
    let state: String
    let waitReason: String?
    let retryAt: Date?
    let progress: String?
    let error: String?
    let sources: [AssistantSource]?
    var action: AssistantActionDTO? = nil
    /// The way the question takes or the answer came: `runner` | `api`.
    var route: String = AssistantRouteName.runner
}

struct AssistantConversationDetail: Content {
    let conversation: AssistantConversationSummary
    let messages: [AssistantMessageDTO]
}

struct AssistantAskBody: Content {
    struct Context: Content {
        var projectID: UUID?
        var taskID: UUID?
        var linkedTaskIDs: [UUID]?
    }
    var conversationID: UUID?
    var text: String
    var clientUUID: String
    var context: Context?
    /// Way the person saw when sending; absent = the stored choice.
    var route: String?
}

struct AssistantAskResponse: Content {
    let conversationID: UUID
    let message: AssistantMessageDTO
}

/// What a person does with the assistant: status, questions, conversations (contracts/assistant-chat.yaml).
/// Every query filters on the account; another account's conversation or question is a 404.
struct AssistantChatService: Sendable {
    let user: User
    let db: any Database

    static let ttl: TimeInterval = 86_400
    static let maxText = 4000
    static let maxLinked = 10
    static let maxOpenJobs = 10
    static let conversationLimit = 100

    private var userID: UUID { get throws { try user.requireID() } }

    // MARK: Access

    static func isAvailable(_ user: User, db: any Database) async throws -> Bool {
        try await AssistantAccess.query(on: db).filter(\.$userID == user.requireID()).count() > 0
    }

    func requireAvailable() async throws {
        guard try await Self.isAvailable(user, db: db) else { throw Abort(.forbidden, reason: "assistant_not_available") }
    }

    func status(pushEnabled: Bool, projectID: UUID? = nil, app: Application) async throws -> AssistantStatusDTO {
        let me = try userID
        let available = try await Self.isAvailable(user, db: db)
        let request = try await AssistantAccessRequest.query(on: db).filter(\.$userID == me).first()
        let online = try await AssistantQueue.reachable(owner: me, db: db)
        let paired = try await AssistantQueue.paired(owner: me, db: db)
        var notify = false
        if pushEnabled, try await PushDevice.query(on: db).filter(\.$userID == me).filter(\.$revokedAt == nil).count() > 0 {
            notify = try await PushService.prefs(of: me, on: db).categories[PushCategory.assistant.rawValue] == true
        }
        let api = available ? try await AssistantRoute.unavailableReason(userID: me, projectID: projectID, app: app, db: db) : "no_account_right"
        let route = try await AssistantRoute.preference(of: me, on: db)
        return AssistantStatusDTO(available: available, runner: online ? "online" : "offline",
                                  requested: !available && request != nil && request?.decidedAt == nil,
                                  canAskLino: !available && (request == nil || request?.approved == true),
                                  declined: !available && request?.approved == false, paired: paired, notify: notify,
                                  route: route, api: try await AssistantRoute.apiState(reason: api, app: app, db: db))
    }

    /// Idempotent: one open request per account. Someone who already has the assistant has nothing to ask for.
    func requestAccess() async throws {
        let me = try userID
        guard try await !Self.isAvailable(user, db: db) else { throw Abort(.conflict, reason: "assistant_already_available") }
        try await db.transaction { tx in
            try await lockRow(table: User.schema, id: me, on: tx)
            if try await AssistantAccessRequest.query(on: tx).filter(\.$userID == me).count() == 0 {
                try await AssistantAccessRequest(userID: me).save(on: tx)
            }
        }
    }

    // MARK: Conversations

    func conversations() async throws -> [AssistantConversationSummary] {
        let me = try userID
        try await requireAvailable()
        try await AssistantQueue.expireDue(owner: me, db: db)
        let rows = try await AssistantConversation.query(on: db).filter(\.$userID == me)
            .sort(\.$updatedAt, .descending).sort(\.$id).limit(Self.conversationLimit).all()
        let ids = try rows.map { try $0.requireID() }
        guard !ids.isEmpty else { return [] }
        let hidden = Set(try await AssistantJob.query(on: db).filter(\.$userID == me).filter(\.$state == "cancelled").all(\.$messageID))
        var counts: [UUID: Int] = [:]
        for m in try await AssistantMessage.query(on: db).filter(\.$conversationID ~~ ids).all() where !hidden.contains(m.id ?? UUID()) {
            counts[m.conversationID, default: 0] += 1
        }
        // A conversation whose only question was withdrawn has nothing to read and is not listed.
        return try rows.compactMap { row in
            guard let count = counts[try row.requireID()] else { return nil }
            return try Self.summary(row, count: count)
        }
    }

    func conversation(_ id: UUID) async throws -> AssistantConversationDetail {
        let me = try userID
        try await requireAvailable()
        try await AssistantQueue.expireDue(owner: me, db: db)
        let row = try await owned(id)
        let messages = try await visibleMessages(of: id)
        let reachable = try await AssistantQueue.reachable(owner: me, db: db)
        let jobs = try await jobsByMessage(messages.compactMap(\.id))
        let now = Date()
        var dtos: [AssistantMessageDTO] = []
        for m in messages {
            dtos.append(try await withRights(Self.dto(m, job: m.id.flatMap { jobs[$0] }, reachable: reachable, now: now), db: db))
        }
        return AssistantConversationDetail(conversation: try Self.summary(row, count: dtos.count), messages: dtos)
    }

    func deleteConversation(_ id: UUID) async throws {
        let me = try userID
        _ = try await owned(id)
        try await db.transaction { tx in
            try await lockRow(table: User.schema, id: me, on: tx)
            try await AssistantJob.query(on: tx).filter(\.$conversationID == id).filter(\.$userID == me).delete()
            try await AssistantMessage.query(on: tx).filter(\.$conversationID == id).filter(\.$userID == me).delete()
            try await AssistantConversation.query(on: tx).filter(\.$id == id).filter(\.$userID == me).delete()
        }
    }

    private func owned(_ id: UUID) async throws -> AssistantConversation {
        guard let row = try await AssistantConversation.find(id, on: db), row.userID == (try userID) else { throw Abort(.notFound) }
        return row
    }

    /// Withdrawn questions are gone from the conversation.
    private func visibleMessages(of conversation: UUID) async throws -> [AssistantMessage] {
        let all = try await AssistantMessage.query(on: db).filter(\.$conversationID == conversation).sort(\.$createdAt).sort(\.$id).all()
        let hidden = Set(try await AssistantJob.query(on: db).filter(\.$conversationID == conversation).filter(\.$state == "cancelled").all(\.$messageID))
        return all.filter { !hidden.contains($0.id ?? UUID()) }
    }

    private func jobsByMessage(_ ids: [UUID]) async throws -> [UUID: AssistantJob] {
        guard !ids.isEmpty else { return [:] }
        return Dictionary(try await AssistantJob.query(on: db).filter(\.$messageID ~~ ids).all().map { ($0.messageID, $0) }, uniquingKeysWith: { a, _ in a })
    }

    static func summary(_ c: AssistantConversation, count: Int) throws -> AssistantConversationSummary {
        AssistantConversationSummary(id: try c.requireID(), title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt, messageCount: count,
                                     context: AssistantContextDTO(kind: c.contextKind, id: c.contextID, label: c.contextLabel))
    }

    /// The question as the person sees it, derived from its job: sent (a runner is there), waiting (no runner, or the
    /// subscription is used up until `retryAt`), answering, answered, failed.
    static func dto(_ m: AssistantMessage, job: AssistantJob?, reachable: Bool, now: Date) throws -> AssistantMessageDTO {
        func make(_ state: String, wait: String? = nil, retry: Date? = nil, progress: String? = nil, error: String? = nil,
                  sources: [AssistantSource]? = nil) throws -> AssistantMessageDTO {
            var dto = AssistantMessageDTO(id: try m.requireID(), conversationID: m.conversationID, role: m.role, text: m.text, createdAt: m.createdAt,
                                          state: state, waitReason: wait, retryAt: retry, progress: progress, error: error, sources: sources)
            dto.route = m.route ?? job?.route ?? AssistantRouteName.runner
            return dto
        }
        if m.role == "assistant" {
            let sources = m.sourcesJSON.flatMap { $0.data(using: .utf8) }.flatMap { try? JSONDecoder().decode([AssistantSource].self, from: $0) }
            var answer = try make("answered", sources: sources)
            answer.action = m.action.map { AssistantActionDTO($0) }
            return answer
        }
        guard let job else { return try make("failed", error: "connection") }
        switch job.state {
        case "done": return try make("answered")
        case "cancelled": return try make("cancelled")
        case "failed": return try make("failed", error: job.route == AssistantRouteName.api ? (job.errorCode ?? "api_error") : "runner_failed")
        case "expired": return try make("failed", error: "connection")
        default:
            if job.state == "claimed", let lease = job.leaseUntil, lease > now { return try make("answering", progress: job.progress) }
            if let at = job.notBefore, at > now { return try make("waiting", wait: "limit", retry: at) }
            return reachable || job.route == AssistantRouteName.api ? try make("sent") : try make("waiting", wait: "runner_offline")
        }
    }

    // MARK: Ask

    private struct ResolvedContext {
        var kind = "none"
        var id: UUID?
        var label: String?
        var projectID: UUID?
        var taskID: UUID?
        var linked: [UUID] = []
    }

    /// Context ids go through the central project check: what the person cannot read is a 404, as if it did not exist.
    private func resolve(_ context: AssistantAskBody.Context?) async throws -> ResolvedContext {
        var r = ResolvedContext()
        guard let context else { return r }
        let access = ProjectAccess(user: user, db: db)
        if let taskID = context.taskID {
            let task = try await access.task(taskID)
            if let projectID = context.projectID, projectID != task.projectID { throw Abort(.badRequest, reason: "invalid_context") }
            r.kind = "task"; r.id = taskID; r.label = task.title; r.taskID = taskID; r.projectID = task.projectID
        } else if let projectID = context.projectID {
            let project = try await access.project(projectID)
            r.kind = "project"; r.id = projectID; r.label = project.name; r.projectID = projectID
        }
        let linked = context.linkedTaskIDs ?? []
        guard linked.count <= Self.maxLinked else { throw Abort(.badRequest, reason: "too_many_linked_tasks") }
        for id in linked { _ = try await access.task(id) }
        r.linked = linked
        return r
    }

    func ask(_ body: AssistantAskBody, app: Application) async throws -> AssistantAskResponse {
        let me = try userID
        try await requireAvailable()
        let text = body.text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, text.count <= Self.maxText else { throw Abort(.badRequest, reason: "invalid_text") }
        guard let key = UUID(uuidString: body.clientUUID)?.uuidString.lowercased() else { throw Abort(.badRequest, reason: "invalid_client_uuid") }
        try await AssistantQueue.expireDue(owner: me, db: db)
        let reachable = try await AssistantQueue.reachable(owner: me, db: db)

        func replay() async throws -> AssistantAskResponse? {
            guard let existing = try await AssistantMessage.query(on: db).filter(\.$userID == me).filter(\.$clientUUID == key).first() else { return nil }
            let job = try await jobsByMessage([existing.requireID()])[existing.requireID()]
            return AssistantAskResponse(conversationID: existing.conversationID,
                                        message: try Self.dto(existing, job: job, reachable: reachable, now: Date()))
        }
        if let again = try await replay() { return again }

        var context = try await resolve(body.context)
        if let conversationID = body.conversationID {
            let row = try await owned(conversationID)
            // A follow-up without a context keeps the one of the conversation.
            if context.kind == "none" {
                context.kind = row.contextKind; context.id = row.contextID; context.label = row.contextLabel
                if row.contextKind == "task" { context.taskID = row.contextID }
                if row.contextKind == "project" { context.projectID = row.contextID }
            }
        }
        let open = try await AssistantJob.query(on: db).filter(\.$userID == me).filter(\.$state ~~ ["queued", "claimed"]).count()
        guard open < Self.maxOpenJobs else { throw Abort(.tooManyRequests, reason: "too_many_open_assistant_jobs") }

        let route: String
        if let wanted = body.route { route = try AssistantRouteName.valid(wanted) } else { route = try await AssistantRoute.preference(of: me, on: db) }
        // Never a silent switch: an unusable API way is refused with its reason.
        if route == AssistantRouteName.api { try await requireAPI(projectID: context.projectID, taskID: context.taskID, app: app) }

        let now = Date()
        let resolved = context
        let created: (conversation: UUID, message: AssistantMessage, job: AssistantJob)? = try await db.transaction { tx in
            try await lockRow(table: User.schema, id: me, on: tx)
            if try await AssistantMessage.query(on: tx).filter(\.$userID == me).filter(\.$clientUUID == key).count() > 0 { return nil }
            let conversation: AssistantConversation
            if let id = body.conversationID {
                guard let row = try await AssistantConversation.find(id, on: tx), row.userID == me else { throw Abort(.notFound) }
                conversation = row
            } else {
                conversation = AssistantConversation()
                conversation.userID = me
                conversation.title = Self.title(text)
                conversation.contextKind = "none"
                conversation.createdAt = now
            }
            if resolved.kind != "none" {
                conversation.contextKind = resolved.kind; conversation.contextID = resolved.id; conversation.contextLabel = resolved.label.map { String($0.prefix(200)) }
            }
            conversation.updatedAt = now
            try await conversation.save(on: tx)
            let message = AssistantMessage()
            message.conversationID = try conversation.requireID(); message.userID = me; message.role = "user"; message.text = text
            message.clientUUID = key; message.createdAt = now; message.route = route
            try await message.save(on: tx)
            let job = AssistantJob()
            job.userID = me; job.conversationID = try conversation.requireID(); job.messageID = try message.requireID()
            job.state = "queued"; job.route = route; job.generation = 0; job.createdAt = now; job.expiresAt = now.addingTimeInterval(Self.ttl)
            job.contextProjectID = resolved.projectID; job.contextTaskID = resolved.taskID
            if !resolved.linked.isEmpty { job.linkedTaskIDsJSON = (try? JSONEncoder().encode(resolved.linked)).flatMap { String(data: $0, encoding: .utf8) } }
            try await job.save(on: tx)
            return (try conversation.requireID(), message, job)
        }
        guard let created else {
            // The same clientUUID won a race in between: answer with that question.
            if let again = try await replay() { return again }
            throw Abort(.conflict)
        }
        if route == AssistantRouteName.api { AssistantRoute.schedule(jobID: try created.job.requireID(), app: app) }
        return AssistantAskResponse(conversationID: created.conversation,
                                    message: try Self.dto(created.message, job: created.job, reachable: reachable, now: now))
    }

    static func title(_ text: String) -> String {
        let line = text.split(whereSeparator: \.isNewline).first.map(String.init) ?? text
        return line.shortened(60)
    }

    // MARK: Withdraw and retry

    private func ownQuestion(_ id: UUID, on db: any Database) async throws -> (AssistantMessage, AssistantJob) {
        guard let message = try await AssistantMessage.find(id, on: db), message.userID == (try userID), message.role == "user",
              let job = try await AssistantJob.query(on: db).filter(\.$messageID == id).first() else { throw Abort(.notFound) }
        return (message, job)
    }

    /// Ends a question that is still waiting or being answered; the runner sees `cancelled` in its next job heartbeat.
    func withdraw(_ id: UUID) async throws -> AssistantMessageDTO {
        _ = try await ownQuestion(id, on: db)
        try await AssistantQueue.expireDue(owner: try userID, db: db)
        return try await db.transaction { tx in
            let (message, probe) = try await ownQuestion(id, on: tx)
            try await lockRow(table: AssistantJob.schema, id: try probe.requireID(), on: tx)
            guard let job = try await AssistantJob.find(try probe.requireID(), on: tx), ["queued", "claimed"].contains(job.state) else {
                throw Abort(.conflict, reason: "question_not_open")
            }
            job.state = "cancelled"; job.leaseUntil = nil; job.endedAt = Date()
            try await job.save(on: tx)
            return try Self.dto(message, job: job, reachable: false, now: Date())
        }
    }

    /// "Noch einmal senden": a failed question goes back into the queue with a fresh 24 hours.
    func retry(_ id: UUID, app: Application) async throws -> AssistantMessageDTO {
        let me = try userID
        try await requireAvailable()
        try await AssistantQueue.expireDue(owner: me, db: db)
        let reachable = try await AssistantQueue.reachable(owner: me, db: db)
        let (_, asked) = try await ownQuestion(id, on: db)
        if asked.route == AssistantRouteName.api { try await requireAPI(projectID: asked.contextProjectID, taskID: asked.contextTaskID, app: app) }
        let result = try await db.transaction { tx in
            let (message, probe) = try await ownQuestion(id, on: tx)
            try await lockRow(table: AssistantJob.schema, id: try probe.requireID(), on: tx)
            guard let job = try await AssistantJob.find(try probe.requireID(), on: tx), ["failed", "expired"].contains(job.state) else {
                throw Abort(.conflict, reason: "question_not_failed")
            }
            let now = Date()
            job.state = "queued"; job.leaseUntil = nil; job.notBefore = nil; job.errorCode = nil; job.resultHash = nil
            job.endedAt = nil; job.progress = nil; job.expiresAt = now.addingTimeInterval(Self.ttl)
            try await job.save(on: tx)
            return try Self.dto(message, job: job, reachable: reachable, now: now)
        }
        if asked.route == AssistantRouteName.api { AssistantRoute.schedule(jobID: try asked.requireID(), app: app) }
        return result
    }

    private func requireAPI(projectID: UUID?, taskID: UUID?, app: Application) async throws {
        var project = projectID
        if project == nil, let taskID { project = try await TodoTask.find(taskID, on: db)?.projectID }
        if let reason = try await AssistantRoute.unavailableReason(userID: try userID, projectID: project, app: app, db: db) {
            throw Abort(.conflict, reason: "api_\(reason)")
        }
    }
}
