import Fluent
import Vapor

// Which way answers the sidebar assistant (card 152C59C9): `runner` (own Mac, subscription) or `api` (the server's Claude API
// connection, ADR 0049). The person chooses, the choice is stored per account, and nothing ever switches it silently.
// For the API only the project release `assistant.projects` decides what is sent; the monthly limit is shared with the card chat.

enum AssistantRouteName {
    static let runner = "runner"
    static let api = "api"
    static func valid(_ value: String) throws -> String {
        guard value == runner || value == api else { throw Abort(.badRequest, reason: "invalid_route") }
        return value
    }
}

/// The stored choice of an account; no row = runner.
final class AssistantPreference: Model, @unchecked Sendable {
    static let schema = "assistant_preferences"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "route") var route: String
    init() {}
    init(userID: UUID, route: String) { self.userID = userID; self.route = route }
}

/// Accounts that may use the API way (Verwaltung > Claude-API). No row = not allowed, administrator or not.
final class AssistantAPIAccess: Model, @unchecked Sendable {
    static let schema = "assistant_api_access"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    init() {}
    init(userID: UUID) { self.userID = userID }
}

struct AssistantRouteBody: Content { let route: String }

struct AssistantAPIStateDTO: Content {
    /// nil = usable; otherwise no_account_right | no_key | limit_reached | project_not_released.
    let reason: String?
    /// What the API has cost this month (card chat and sidebar) and the limit; only for accounts that may use it with a key set.
    var spentUSD: Double? = nil
    var limitUSD: Int? = nil
}

struct AssistantAPIAccounts: Content { let userIDs: [UUID] }

struct AddAssistantRoute: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(AssistantJob.schema).field("route", .string, .required, .sql(.default(AssistantRouteName.runner))).update()
        try await db.schema(AssistantMessage.schema).field("route", .string).update()
        try await db.schema(AssistantPreference.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("route", .string, .required)
            .unique(on: "user_id")
            .create()
        try await db.schema(AssistantAPIAccess.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .unique(on: "user_id")
            .create()
        // Approved mockup, question 3a: at the start only the oldest administrator.
        if let first = try await User.query(on: db).filter(\.$isAdmin == true).sort(\.$createdAt).sort(\.$id).first() {
            try await AssistantAPIAccess(userID: try first.requireID()).save(on: db)
        }
    }
    func revert(on db: any Database) async throws {
        try await db.schema(AssistantAPIAccess.schema).delete()
        try await db.schema(AssistantPreference.schema).delete()
        try await db.schema(AssistantMessage.schema).deleteField("route").update()
        try await db.schema(AssistantJob.schema).deleteField("route").update()
    }
}

enum AssistantRoute {
    static let lease: TimeInterval = 120

    static func preference(of userID: UUID, on db: any Database) async throws -> String {
        try await AssistantPreference.query(on: db).filter(\.$userID == userID).first()?.route ?? AssistantRouteName.runner
    }

    static func store(_ route: String, of userID: UUID, on db: any Database) async throws {
        try await db.transaction { tx in
            try await lockRow(table: User.schema, id: userID, on: tx)
            let row = try await AssistantPreference.query(on: tx).filter(\.$userID == userID).first() ?? AssistantPreference(userID: userID, route: route)
            row.route = route
            try await row.save(on: tx)
        }
    }

    /// Why this account cannot use the API right now, for a question about `projectID` (nil = across projects).
    static func unavailableReason(userID: UUID, projectID: UUID?, app: Application, db: any Database) async throws -> String? {
        guard try await AssistantAPIAccess.query(on: db).filter(\.$userID == userID).count() > 0 else { return "no_account_right" }
        guard app.anthropic != nil else { return "no_key" }
        if try await ChatAssistant.monthCostMicroUSD(db: db) >= Int64(app.settings.assistantMonthlyLimitUSD) * 1_000_000 { return "limit_reached" }
        let released = app.settings.assistantProjects
        if let projectID { return released.contains(projectID) ? nil : "project_not_released" }
        return released.isEmpty ? "project_not_released" : nil
    }

    static func apiState(reason: String?, app: Application, db: any Database) async throws -> AssistantAPIStateDTO {
        if reason == "no_account_right" || reason == "no_key" { return AssistantAPIStateDTO(reason: reason) }
        return AssistantAPIStateDTO(reason: reason, spentUSD: Double(try await ChatAssistant.monthCostMicroUSD(db: db)) / 1_000_000,
                                    limitUSD: app.settings.assistantMonthlyLimitUSD)
    }

    // MARK: Answering over the API

    static func schedule(jobID: UUID, app: Application) {
        Task.detached {
            do { try await answer(jobID: jobID, app: app) }
            catch { app.logger.warning("assistant api answer failed", metadata: ["job": .string(jobID.uuidString), "error": .string(String(describing: type(of: error)))]) }
        }
    }

    /// Jobs left behind by a restart: still queued, or claimed with a lapsed lease.
    static func resume(userID: UUID, app: Application) async throws {
        let now = Date()
        for job in try await AssistantJob.query(on: app.db).filter(\.$userID == userID).filter(\.$route == AssistantRouteName.api)
            .filter(\.$state ~~ ["queued", "claimed"]).all() where job.state == "queued" || (job.leaseUntil ?? .distantPast) <= now {
            schedule(jobID: try job.requireID(), app: app)
        }
    }

    /// Claims the job (at most one holder), asks the model once and stores answer and usage. Question, context and answer are
    /// user data and never logged.
    static func answer(jobID: UUID, app: Application) async throws {
        let db = app.db
        let claimed: AssistantJob? = try await db.transaction { tx in
            try await lockRow(table: AssistantJob.schema, id: jobID, on: tx)
            let now = Date()
            guard let job = try await AssistantJob.find(jobID, on: tx), job.route == AssistantRouteName.api, job.expiresAt > now,
                  job.state == "queued" || (job.state == "claimed" && (job.leaseUntil ?? .distantPast) <= now) else { return nil }
            job.state = "claimed"; job.generation += 1; job.leaseUntil = now.addingTimeInterval(lease)
            try await job.save(on: tx)
            return job
        }
        guard let job = claimed else { return }
        guard let user = try await User.find(job.userID, on: db), !user.isLocked,
              try await AssistantChatService.isAvailable(user, db: db),
              let question = try await AssistantMessage.find(job.messageID, on: db) else {
            return try await fail(job, "api_unavailable", on: db)
        }
        var projectID = job.contextProjectID
        if projectID == nil, let taskID = job.contextTaskID { projectID = try await TodoTask.find(taskID, on: db)?.projectID }
        // Checked again here: the release, the right or the limit may have changed since the question was asked.
        if let reason = try await unavailableReason(userID: job.userID, projectID: projectID, app: app, db: db) {
            return try await fail(job, reason == "limit_reached" ? "api_limit" : "api_unavailable", on: db)
        }
        guard let config = app.anthropic else { return try await fail(job, "api_unavailable", on: db) }
        let built = try await AssistantPrompt.build(user: user, job: job, question: question,
                                                    allowedProjects: Set(app.settings.assistantProjects), db: db)
        job.progress = built.progress
        try await job.save(on: db)

        let model = ChatAssistant.hardModel
        let reply: (text: String?, usage: [String: Any]?)
        do {
            let response = try await app.anthropicTransport.messages(try requestBody(model: model, input: built.input), config: config)
            reply = parse(response)
        } catch { reply = (nil, nil) }
        if let usage = reply.usage {
            try await record(usage, model: model, messageID: job.messageID, taskID: job.contextTaskID, projectID: projectID, on: db)
        }
        guard let text = reply.text else { return try await fail(job, "api_error", on: db) }
        try await db.transaction { tx in
            try await lockRow(table: AssistantJob.schema, id: jobID, on: tx)
            // Withdrawn, deleted or taken over in the meantime: the answer is dropped.
            guard let current = try await AssistantJob.find(jobID, on: tx), current.state == "claimed", current.generation == job.generation else { return }
            try await AssistantQueue.store(answer: String(text.prefix(AssistantChatService.maxText)), of: current,
                                           candidates: built.candidates, route: AssistantRouteName.api, on: tx)
            current.state = "done"; current.leaseUntil = nil; current.endedAt = Date()
            try await current.save(on: tx)
        }
    }

    private static func fail(_ job: AssistantJob, _ code: String, on db: any Database) async throws {
        let id = try job.requireID(), generation = job.generation
        try await db.transaction { tx in
            try await lockRow(table: AssistantJob.schema, id: id, on: tx)
            guard let current = try await AssistantJob.find(id, on: tx), current.state == "claimed", current.generation == generation else { return }
            current.state = "failed"; current.errorCode = code; current.leaseUntil = nil; current.endedAt = Date()
            try await current.save(on: tx)
        }
    }

    static func requestBody(model: String, input: String) throws -> Data {
        let rules = AssistantPrompt.rules + "\nDu siehst nur die Projekte, die für die API freigegeben sind. Fragt die Person über mehrere Projekte, sag das in einem Satz dazu."
        let system: [[String: Any]] = [["type": "text", "text": rules, "cache_control": ["type": "ephemeral"]]]
        let body: [String: Any] = ["model": model, "max_tokens": 4096, "system": system,
                                   "messages": [["role": "user", "content": input]], "output_config": ["effort": "low"]]
        return try JSONSerialization.data(withJSONObject: body, options: [.sortedKeys])
    }

    private static func parse(_ response: AnthropicHTTPResponse) -> (text: String?, usage: [String: Any]?) {
        guard response.status == 200, let object = (try? JSONSerialization.jsonObject(with: response.body)) as? [String: Any] else { return (nil, nil) }
        let usage = object["usage"] as? [String: Any]
        guard object["stop_reason"] as? String == "end_turn" else { return (nil, usage) }
        let blocks = object["content"] as? [[String: Any]] ?? []
        let text = blocks.filter { $0["type"] as? String == "text" }.compactMap { $0["text"] as? String }.joined()
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return (text.isEmpty ? nil : text, usage)
    }

    /// Same ledger as the card chat, so both count against one monthly limit. Outcome `sidebar` keeps it out of the hand-over list.
    private static func record(_ usage: [String: Any], model: String, messageID: UUID, taskID: UUID?, projectID: UUID?,
                               on db: any Database) async throws {
        let none = UUID(uuidString: "00000000-0000-0000-0000-000000000000")!
        let row = try await AssistantRun.query(on: db).filter(\.$commentID == messageID).first() ?? AssistantRun()
        row.commentID = messageID; row.taskID = taskID ?? none; row.projectID = projectID ?? none; row.outcome = "sidebar"
        row.models = row.models.isEmpty ? model : row.models + "," + model
        ChatAssistant.count(usage, model: model, into: row)
        try await row.save(on: db)
    }
}
