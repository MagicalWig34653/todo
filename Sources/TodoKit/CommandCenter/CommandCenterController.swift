import Fluent
import Vapor

struct CommandCenterController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        v1.get("manual", use: manual)
        v1.get("command-center", use: commandCenter)
        v1.get("daily-brief", use: dailyBrief)
        v1.get("projects", ":id", "structure", use: structure)
        v1.get("projects", ":id", "agent-brief", use: getBrief)
        v1.put("projects", ":id", "agent-brief", use: putBrief)
        v1.get("questions", use: listQuestions)
        v1.get("questions", ":id", use: getQuestion)
        v1.post("questions", ":id", "answer", use: answerQuestion)
        v1.post("questions", ":id", "withdraw", use: withdrawQuestion)
        v1.post("questions", ":id", "undo", use: undoQuestionAnswer)
        v1.get("reviews", use: listReviews)
        v1.post("reviews", "decisions", use: decideBatch)
        v1.get("tasks", ":id", "context", use: context)
        v1.post("tasks", ":id", "claim", use: claim)
        v1.delete("tasks", ":id", "claim", use: release)
        v1.get("tasks", ":id", "progress-notes", use: listNotes)
        v1.post("tasks", ":id", "progress-notes", use: postNote)
        v1.get("tasks", ":id", "questions", use: taskQuestions)
        v1.post("tasks", ":id", "questions", use: ask)
        v1.post("tasks", ":id", "review", use: requestReview)
        v1.post("tasks", ":id", "review", "decision", use: decide)
        v1.post("tasks", ":id", "review", "undo", use: undoDecision)
        v1.put("tasks", ":id", "structure", use: setStructure)
        v1.get("tasks", ":id", "builds", use: builds)
        v1.post("builds", use: registerBuild)
        v1.get("tasks", ":id", "decisions", use: taskDecisions)
        v1.post("tasks", ":id", "decisions", use: recordDecision)
        v1.get("decisions", use: listDecisions)
        v1.post("decisions", ":id", "review", use: reviewDecision)
    }

    private func id(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        return id
    }
    private func service(_ req: Request) async throws -> WorkflowService {
        WorkflowService(user: try await req.requireUser(), db: req.db, attachments: { [settings = req.application.settings] in CommandCenterAttachments.service(settings: settings) })
    }
    private func actor(_ req: Request) async throws -> WorkflowActor { try .person(try await req.requireUser()) }
    /// Display names of the responsible people for the answers a person's client reads (card E9300901).
    private func names(_ req: Request) -> AssigneeNames { AssigneeNames(db: req.db) }
    private func uuidQuery(_ req: Request, _ name: String) throws -> UUID? {
        guard let raw = req.query[String.self, at: name] else { return nil }
        guard let id = UUID(uuidString: raw) else { throw Abort(.badRequest, reason: "invalid_\(name)") }
        return id
    }

    /// Public: the manual contains no user data.
    @Sendable func manual(_ req: Request) async throws -> ManualResponse {
        try AgentManual.response(section: req.query[String.self, at: "section"])
    }

    @Sendable func commandCenter(_ req: Request) async throws -> CommandCenterResponse {
        let user = try await req.requireUser()
        var raw: [String: String] = [:]
        for item in req.url.query?.split(separator: "&") ?? [] {
            let parts = item.split(separator: "=", maxSplits: 1).map { String($0).removingPercentEncoding ?? String($0) }
            if parts.count == 2 { raw[parts[0]] = parts[1] }
        }
        let query = try CommandCenterQuery(scope: raw["scope"], projectID: raw["projectID"], raw: raw)
        return try await CommandCenterService(user: user, db: req.db).build(query)
    }

    @Sendable func dailyBrief(_ req: Request) async throws -> DailyBriefResponse {
        let user = try await req.requireUser()
        return try await DailyBriefService(user: user, db: req.db).build(projectID: uuidQuery(req, "projectID"),
            since: DailyBriefService.parseSince(req.query[String.self, at: "since"]),
            format: DailyBriefService.parseFormat(req.query[String.self, at: "format"]))
    }

    @Sendable func taskDecisions(_ req: Request) async throws -> [DecisionDTO] {
        try await service(req).decisions(projectID: nil, taskID: id(req), since: nil, state: "all", query: nil, limit: 200)
    }
    @Sendable func recordDecision(_ req: Request) async throws -> Response {
        let dto = try await service(req).recordDecision(id(req), req.content.decode(RecordDecisionRequest.self), actor: actor(req))
        return try await dto.encodeResponse(status: .created, for: req)
    }
    @Sendable func listDecisions(_ req: Request) async throws -> [DecisionDTO] {
        var limit = 50
        if let raw = req.query[String.self, at: "limit"] { guard let v = Int(raw) else { throw Abort(.badRequest, reason: "invalid_filter") }; limit = v }
        return try await service(req).decisions(projectID: uuidQuery(req, "projectID"), taskID: nil,
            since: DailyBriefService.parseSince(req.query[String.self, at: "since"]),
            state: req.query[String.self, at: "state"] ?? "all", query: req.query[String.self, at: "q"], limit: limit)
    }
    @Sendable func reviewDecision(_ req: Request) async throws -> DecisionDTO {
        try await service(req).reviewDecision(id(req), req.content.decode(DecisionVerdictRequest.self), actor: actor(req))
    }

    @Sendable func structure(_ req: Request) async throws -> ProjectStructureDTO {
        try await service(req).structure(id(req))
    }
    @Sendable func getBrief(_ req: Request) async throws -> AgentBriefDTO { try await service(req).brief(id(req)) }
    @Sendable func putBrief(_ req: Request) async throws -> AgentBriefDTO {
        try await service(req).putBrief(id(req), req.content.decode(AgentBriefRequest.self))
    }

    /// Explicit `true`/`false` only; an absent parameter is nil (Vapor's `query[Bool.self, at:]` yields false for an
    /// absent key, which silently turned the `?? true` defaults into false).
    private func boolQuery(_ req: Request, _ key: String) throws -> Bool? {
        guard let v = req.query[String.self, at: key] else { return nil }
        guard v == "true" || v == "false" else { throw Abort(.badRequest, reason: "invalid_\(key)") }
        return v == "true"
    }

    @Sendable func listQuestions(_ req: Request) async throws -> [QuestionDTO] {
        let limit = req.query[Int.self, at: "limit"] ?? 100
        let rows = try await service(req).questions(projectID: uuidQuery(req, "projectID"), taskID: uuidQuery(req, "taskID"),
            state: req.query[String.self, at: "state"] ?? "open",
            includeSubprojects: try boolQuery(req, "includeSubprojects") ?? true, limit: limit)
        return try await names(req).fill(rows)
    }
    @Sendable func getQuestion(_ req: Request) async throws -> QuestionDTO {
        let question = try await service(req).question(id(req))
        return try await names(req).fill(question)
    }
    @Sendable func answerQuestion(_ req: Request) async throws -> QuestionDTO {
        let body = try req.content.decode(AnswerQuestionRequest.self)
        let question = try await service(req).answer(id(req), value: body.answer, actor: actor(req), freeText: body.freeText ?? false)
        return try await names(req).fill(question)
    }
    @Sendable func undoQuestionAnswer(_ req: Request) async throws -> QuestionDTO {
        let question = try await service(req).undoAnswer(id(req), actor: actor(req))
        return try await names(req).fill(question)
    }
    @Sendable func withdrawQuestion(_ req: Request) async throws -> QuestionDTO {
        let question = try await service(req).withdraw(id(req), actor: actor(req))
        return try await names(req).fill(question)
    }
    @Sendable func listReviews(_ req: Request) async throws -> [ReviewDTO] {
        let rows = try await service(req).reviews(projectID: uuidQuery(req, "projectID"), state: req.query[String.self, at: "state"] ?? "pending",
            includeSubprojects: try boolQuery(req, "includeSubprojects") ?? true, limit: req.query[Int.self, at: "limit"] ?? 100,
            brainRecommended: try boolQuery(req, "brainRecommended"))
        return try await names(req).fill(rows)
    }
    @Sendable func decideBatch(_ req: Request) async throws -> ReviewBatchResponse {
        let user = try await req.requireUser()
        // Counts every attempt, also rejected ones; the ceiling per request is checked by the service.
        guard try await IdentityRateLimit.take(scope: "review-batch", subject: "user:\(user.requireID())",
            limit: WorkflowLimits.reviewBatchRequestsPerWindow, window: WorkflowLimits.reviewBatchWindowSeconds, on: req.db) else {
            var headers = HTTPHeaders()
            headers.add(name: "Retry-After", value: String(WorkflowLimits.reviewBatchWindowSeconds))
            throw Abort(.tooManyRequests, headers: headers, reason: "review_batch_rate_limited")
        }
        let body = try req.content.decode(ReviewBatchRequest.self)
        var response = try await service(req).decideReviews(body.decisions.map(\.reviewID), decision: body.decision, note: body.note, actor: actor(req))
        let names = names(req)
        for index in response.results.indices {
            if let review = response.results[index].review { response.results[index].review = try await names.fill(review) }
        }
        return response
    }
    @Sendable func context(_ req: Request) async throws -> TaskContextDTO {
        let context = try await service(req).context(id(req))
        return try await names(req).fill(context)
    }
    @Sendable func claim(_ req: Request) async throws -> TaskContextDTO {
        let body = try? req.content.decode(ClaimTaskRequest.self)
        let context = try await service(req).claim(id(req), agentName: body?.agentName, takeOver: body?.takeOver ?? false, actor: actor(req))
        return try await names(req).fill(context)
    }
    @Sendable func release(_ req: Request) async throws -> TaskContextDTO {
        let context = try await service(req).release(id(req), force: try boolQuery(req, "force") ?? false, actor: actor(req))
        return try await names(req).fill(context)
    }
    @Sendable func listNotes(_ req: Request) async throws -> [ProgressNoteDTO] {
        let taskID = try id(req)
        _ = try await service(req).readableTask(taskID)
        return try await TaskProgressNote.query(on: req.db).filter(\.$taskID == taskID)
            .sort(\.$createdAt, .descending).sort(\.$id, .descending).limit(100).all().map(ProgressNoteDTO.init)
    }
    @Sendable func postNote(_ req: Request) async throws -> Response {
        let body = try req.content.decode(ProgressRequest.self)
        let dto = try await service(req).postProgress(id(req), note: body.note, percent: body.percent, label: nil, actor: actor(req))
        return try await dto.encodeResponse(status: .created, for: req)
    }
    @Sendable func taskQuestions(_ req: Request) async throws -> [QuestionDTO] {
        let rows = try await service(req).questions(projectID: nil, taskID: id(req), state: req.query[String.self, at: "state"] ?? "all")
        return try await names(req).fill(rows)
    }
    @Sendable func ask(_ req: Request) async throws -> Response {
        let dto = try await service(req).ask(id(req), req.content.decode(AskQuestionRequest.self), actor: actor(req))
        return try await names(req).fill(dto).encodeResponse(status: .created, for: req)
    }
    @Sendable func requestReview(_ req: Request) async throws -> ReviewDTO {
        let review = try await service(req).requestReview(id(req), req.content.decode(RequestReviewRequest.self), actor: actor(req))
        return try await names(req).fill(review)
    }
    @Sendable func decide(_ req: Request) async throws -> ReviewDTO {
        let body = try req.content.decode(ReviewDecisionRequest.self)
        let review = try await service(req).decideReview(id(req), decision: body.decision, note: body.note, variantID: body.variantID, actor: actor(req))
        return try await names(req).fill(review)
    }
    @Sendable func undoDecision(_ req: Request) async throws -> ReviewDTO {
        let review = try await service(req).undoReviewDecision(id(req), actor: actor(req))
        return try await names(req).fill(review)
    }
    @Sendable func setStructure(_ req: Request) async throws -> WorkflowDTO {
        try await service(req).setStructure(id(req), req.content.decode(StructureRequest.self), actor: actor(req))
    }
    @Sendable func builds(_ req: Request) async throws -> [BuildArtifactDTO] { try await service(req).builds(taskID: id(req)) }
    @Sendable func registerBuild(_ req: Request) async throws -> Response {
        let dto = try await service(req).registerBuild(req.content.decode(RegisterBuildRequest.self), actor: actor(req))
        return try await dto.encodeResponse(status: .created, for: req)
    }
}

func configureCommandCenter(_ app: Application) {
    app.migrations.add(CreateCommandCenter())
    app.migrations.add(ClearCrossProjectSubtaskLinks())
    app.migrations.add(AddReviewUndo())
    app.migrations.add(AddReviewVariants())
    app.migrations.add(AddReviewAttachments())
    app.migrations.add(CreateTaskDecisions())
    app.migrations.add(AddQuestionAndReviewAssignment())
}
