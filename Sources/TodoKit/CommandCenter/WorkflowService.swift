import Crypto
import Fluent
import Vapor

/// Who performs a workflow action. REST = person, MCP = integration (OAuth grant), runner = run.
struct WorkflowActor: Sendable {
    let type: ActivityActorType
    let id: UUID
    let label: String?
    /// `rest` | `mcp` | `runner`
    let via: String
    static func person(_ user: User) throws -> WorkflowActor { WorkflowActor(type: .person, id: try user.requireID(), label: nil, via: "rest") }
    static func integration(grantID: UUID, label: String?) -> WorkflowActor {
        WorkflowActor(type: .integration, id: grantID, label: label, via: "mcp")
    }
}

/// Column roles recognised by name (ADR 0014). A project without a matching column simply skips the move.
enum ColumnRole: String, CaseIterable, Sendable {
    case backlog, ready, working, question, review, done

    static let aliases: [ColumnRole: [String]] = [
        .backlog: ["backlog"],
        .ready: ["bereit", "ready", "to do", "todo", "offen", "open"],
        .working: ["in arbeit", "in progress", "doing", "läuft", "laeuft", "wip"],
        .question: ["frage offen", "fragen", "question", "questions", "open question", "open questions", "rückfrage", "rückfragen"],
        .review: ["review", "in review", "in prüfung", "prüfung", "pruefung", "zur prüfung"],
    ]

    static func normalize(_ name: String) -> String {
        name.lowercased().split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }

    static func of(_ column: ProjectColumn) -> ColumnRole? {
        let name = normalize(column.name)
        for (role, names) in aliases where names.contains(name) { return role }
        return column.isDone ? .done : nil
    }

    /// The standard "agent_workflow" template (also the German UI names).
    static let template: [(name: String, role: ColumnRole)] = [
        ("Backlog", .backlog), ("Bereit", .ready), ("In Arbeit", .working),
        ("Frage offen", .question), ("Review", .review), ("Erledigt", .done),
    ]
}

enum WorkflowLimits {
    static let maxText = 4000
    static let maxBrief = 20_000
    static let inlineAttachmentBytes = 5 * 1024 * 1024
    /// A person may take back a review decision for this long (server-enforced, ADR 0020).
    static let reviewUndoWindow: TimeInterval = 5 * 60
    /// A person may take back an answer to a question for this long (card 0261A61C); the PWA banner counts the same 30 s.
    static let questionUndoWindow: TimeInterval = 30
    /// Batch decision (`POST /v1/reviews/decisions`): at most this many review IDs per request ...
    static let reviewBatchMaxItems = 50
    /// ... and at most this many batch requests per account in one rate-limit window.
    static let reviewBatchRequestsPerWindow = 20
    static let reviewBatchWindowSeconds = 600
    /// Review variants (card 1D9C8B0C): 2 to 4 entries, id `[a-z0-9-]{1,20}`, label up to 60, description up to 500 characters.
    static let reviewVariantsMin = 2
    static let reviewVariantsMax = 4
    static let reviewAttachmentsMax = 20
    static let reviewVariantIDMax = 20
    static let reviewVariantLabelMax = 60
    static let reviewVariantDescriptionMax = 500
}

/// Business rules for questions, progress, reviews, builds, briefs and claims. REST and MCP use the same
/// methods; `allowedProjects` narrows an OAuth grant to its project list (404 outside, like every MCP tool).
struct WorkflowService: Sendable {
    let user: User
    let db: any Database
    var allowedProjects: Set<UUID>? = nil
    var attachments: (@Sendable () throws -> AttachmentService)? = nil

    var access: ProjectAccess { ProjectAccess(user: user, db: db) }

    func checkScope(_ projectID: UUID) throws {
        if let allowedProjects, !allowedProjects.contains(projectID) { throw Abort(.notFound) }
    }

    /// Visible project, readable by the user and inside the grant.
    func project(_ id: UUID, role: ProjectRole = .read) async throws -> Project {
        try checkScope(id)
        return try await access.project(id, role: role)
    }

    func readableTask(_ id: UUID, role: ProjectRole = .read) async throws -> TodoTask {
        let task = try await access.task(id, role: role)
        try checkScope(task.projectID)
        return task
    }

    /// Lock order: sharing graph, referenced account and runner device when needed, then the task row.
    /// Rights are checked on the locked state.
    func mutate<T: Sendable>(_ taskID: UUID, role: ProjectRole, accountID: UUID? = nil, deviceID: UUID? = nil,
                             _ body: @escaping @Sendable (TodoTask, any Database) async throws -> T) async throws -> T {
        let user = self.user, allowed = allowedProjects
        return try await db.transaction { tx in
            try await lockSharingGraph(on: tx)
            if let accountID { try await lockReferencedUser(accountID, on: tx) }
            if let deviceID { try await lockRow(table: RunnerDevice.schema, id: deviceID, on: tx) }
            try await lockRow(table: TodoTask.schema, id: taskID, on: tx)
            let task = try await ProjectAccess(user: user, db: tx).task(taskID, role: role)
            if let allowed, !allowed.contains(task.projectID) { throw Abort(.notFound) }
            return try await body(task, tx)
        }
    }

    // MARK: Text helpers

    static func text(_ raw: String, max: Int = WorkflowLimits.maxText, reason: String) throws -> String {
        let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !value.isEmpty, value.count <= max else { throw Abort(.badRequest, reason: reason) }
        return value
    }

    static func optionalLabel(_ raw: String?, max: Int = 100, reason: String) throws -> String? {
        guard let raw else { return nil }
        let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if value.isEmpty { return nil }
        guard value.count <= max, !value.unicodeScalars.contains(where: { CharacterSet.controlCharacters.contains($0) }) else {
            throw Abort(.badRequest, reason: reason)
        }
        return value
    }

    /// Free text a person types (review note, verdict note): line breaks and tabs belong to it, other control characters
    /// do not. `optionalLabel` is for one-line values only; using it here refused every multi-line note (card DA09D11A).
    static func optionalNote(_ raw: String?, reason: String) throws -> String? {
        guard let raw else { return nil }
        let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if value.isEmpty { return nil }
        guard value.count <= WorkflowLimits.maxText, !value.unicodeScalars.contains(where: {
            $0.properties.generalCategory == .control && !"\n\r\t".unicodeScalars.contains($0)
        }) else { throw Abort(.badRequest, reason: reason) }
        return value
    }

    // MARK: Task state helpers (caller holds the sharing graph and task row locks)

    static func workflow(_ taskID: UUID, on db: any Database) async throws -> TaskWorkflow {
        try await TaskWorkflow.find(taskID, on: db) ?? TaskWorkflow(taskID: taskID)
    }

    /// Moves the task into the first column with `role`, if the project has one. Does not save the task.
    static func place(_ task: TodoTask, role: ColumnRole, on db: any Database) async throws {
        let columns = try await ProjectColumn.query(on: db).filter(\.$projectID == task.projectID).sort(\.$position).sort(\.$id).all()
        guard let target = columns.first(where: { ColumnRole.of($0) == role }), task.columnID != target.id else { return }
        let taskID = try task.requireID()
        task.columnID = target.id
        task.boardPosition = try await TodoTask.query(on: db).filter(\.$projectID == task.projectID)
            .filter(\.$columnID == target.requireID()).filter(\.$id != taskID).count()
    }

    /// Sets the status like PATCH does (column reconciliation, activity). Saving and recurrence happen in `commit`.
    static func applyStatus(_ task: TodoTask, _ status: String, actor: WorkflowActor, on db: any Database) async throws {
        guard task.status != status else { return }
        guard TaskStatus.all.contains(status) else { throw Abort(.badRequest, reason: "invalid_status") }
        task.status = status
        try await ColumnService.reconcile(task, on: db)
        try await appendActivity(taskID: task.requireID(), actorType: actor.type, actorID: actor.id,
            kind: "task.status_changed", subjectID: nil, on: db)
        if status == "done" {
            try await WorkflowMirror.withdrawOpenQuestions(taskID: task.requireID(), actorType: actor.type, actorID: actor.id, on: db)
        }
    }

    static func commit(_ task: TodoTask, owner: User, on db: any Database) async throws {
        task.version += 1
        try await task.save(on: db)
        if task.status == "done", let planning = try await TaskPlanning.find(task.requireID(), on: db) {
            try await PlanningService(user: owner, db: db).spawnNext(task, planning: planning)
        }
    }

    // MARK: Claim / release

    func claim(_ taskID: UUID, agentName: String?, takeOver: Bool, actor: WorkflowActor) async throws -> TaskContextDTO {
        let label = try Self.optionalLabel(agentName, reason: "invalid_agent_name") ?? actor.label
        let owner = user
        try await mutate(taskID, role: .edit) { task, tx in
            guard task.status != "done" else { throw Abort(.conflict, reason: "task_done") }
            let id = try task.requireID()
            let wf = try await Self.workflow(id, on: tx)
            if let current = wf.claimedByID, !(current == actor.id && (wf.claimedLabel ?? "") == (label ?? "")), !takeOver {
                throw Abort(.conflict, reason: "already_claimed")
            }
            wf.claimedByType = actor.type.rawValue; wf.claimedByID = actor.id; wf.claimedLabel = label; wf.claimedAt = Date()
            try await wf.save(on: tx)
            try await Self.applyStatus(task, "in_progress", actor: actor, on: tx)
            try await Self.place(task, role: .working, on: tx)
            try await Self.commit(task, owner: owner, on: tx)
            try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id, kind: "task.claimed", subjectID: nil, on: tx)
        }
        return try await context(taskID)
    }

    func release(_ taskID: UUID, force: Bool, actor: WorkflowActor) async throws -> TaskContextDTO {
        let owner = user
        try await mutate(taskID, role: .edit) { task, tx in
            let id = try task.requireID()
            guard let wf = try await TaskWorkflow.find(id, on: tx), let current = wf.claimedByID else { return }
            if !(current == actor.id) && !force { throw Abort(.conflict, reason: "claimed_by_other") }
            wf.claimedByType = nil; wf.claimedByID = nil; wf.claimedLabel = nil; wf.claimedAt = nil
            try await wf.save(on: tx)
            if task.status == "in_progress" {
                try await Self.applyStatus(task, "open", actor: actor, on: tx)
                try await Self.place(task, role: .ready, on: tx)
                try await Self.commit(task, owner: owner, on: tx)
            }
            try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id, kind: "task.released", subjectID: nil, on: tx)
        }
        return try await context(taskID)
    }

    // MARK: Progress

    func postProgress(_ taskID: UUID, note: String, percent: Int?, label: String?, actor: WorkflowActor) async throws -> ProgressNoteDTO {
        let text = try Self.text(note, reason: "invalid_note")
        if let percent, !(0...100).contains(percent) { throw Abort(.badRequest, reason: "invalid_percent") }
        let label = try Self.optionalLabel(label, reason: "invalid_agent_name") ?? actor.label
        return try await mutate(taskID, role: .edit) { task, tx in
            let n = TaskProgressNote()
            n.taskID = try task.requireID(); n.actorType = actor.type; n.actorID = actor.id; n.actorLabel = label
            n.note = text; n.percent = percent
            try await n.save(on: tx)
            try await appendActivity(taskID: n.taskID, actorType: actor.type, actorID: actor.id, kind: "progress.posted", subjectID: n.id, on: tx)
            return try ProgressNoteDTO(n)
        }
    }

    // MARK: Structure (feature, subtasks, blocked)

    func setStructure(_ taskID: UUID, _ body: StructureRequest, actor: WorkflowActor) async throws -> WorkflowDTO {
        if let kind = body.kind, !["task", "feature"].contains(kind) { throw Abort(.badRequest, reason: "invalid_kind") }
        let blocked: String?? = try {
            guard let raw = body.blockedReason else { return nil }
            if let value = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !value.isEmpty {
                guard value.count <= 1000 else { throw Abort(.badRequest, reason: "invalid_blocked_reason") }
                return .some(value)
            }
            return .some(nil)
        }()
        return try await mutate(taskID, role: .edit) { task, tx in
            let id = try task.requireID()
            let wf = try await Self.workflow(id, on: tx)
            if let kind = body.kind { wf.kind = kind }
            if let parent = body.parentTaskID {
                if let parentID = parent {
                    guard parentID != id else { throw Abort(.unprocessableEntity, reason: "invalid_parent") }
                    guard let p = try await TodoTask.find(parentID, on: tx), p.projectID == task.projectID else {
                        throw Abort(.unprocessableEntity, reason: "parent_must_share_project")
                    }
                    if try await TaskWorkflow.find(parentID, on: tx)?.parentTaskID != nil { throw Abort(.unprocessableEntity, reason: "subtask_depth_exceeded") }
                    if try await TaskWorkflow.query(on: tx).filter(\.$parentTaskID == id).count() > 0 {
                        throw Abort(.unprocessableEntity, reason: "subtask_depth_exceeded")
                    }
                    wf.parentTaskID = parentID
                } else { wf.parentTaskID = nil }
            }
            if let blocked {
                let before = wf.blockedReason
                wf.blockedReason = blocked
                if before != blocked {
                    try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id,
                        kind: blocked == nil ? "task.unblocked" : "task.blocked", subjectID: nil, on: tx)
                }
            }
            try await wf.save(on: tx)
            return Self.dto(wf)
        }
    }

    static func dto(_ wf: TaskWorkflow, hasChildren: Bool = false, orphaned: Bool = false, lastSignOfLifeAt: Date? = nil) -> WorkflowDTO {
        WorkflowDTO(taskID: wf.id!, kind: wf.kind, isFeature: wf.kind == "feature" || hasChildren, parentTaskID: wf.parentTaskID,
            blockedReason: wf.blockedReason, claimedByType: wf.claimedByType, claimedByID: wf.claimedByID,
            claimedLabel: wf.claimedLabel, claimedAt: wf.claimedAt, orphaned: orphaned,
            lastSignOfLifeAt: lastSignOfLifeAt ?? (wf.claimedByID != nil ? wf.claimedAt : nil))
    }

    // MARK: Criteria

    func addCriterion(_ taskID: UUID, text raw: String, actor: WorkflowActor) async throws -> CriterionDTO {
        let value = try Self.text(raw, max: 2000, reason: "invalid_text")
        return try await mutate(taskID, role: .edit) { task, tx in
            let c = AcceptanceCriterion(taskID: try task.requireID(), text: value)
            try await c.save(on: tx)
            try await appendActivity(taskID: c.taskID, actorType: actor.type, actorID: actor.id, kind: "criterion.created", subjectID: c.id, on: tx)
            return try CriterionDTO(c)
        }
    }

    func setCriterion(_ id: UUID, completed: Bool, actor: WorkflowActor) async throws -> CriterionDTO {
        guard let existing = try await AcceptanceCriterion.find(id, on: db) else { throw Abort(.notFound) }
        return try await mutate(existing.taskID, role: .edit) { _, tx in
            guard let c = try await AcceptanceCriterion.find(id, on: tx) else { throw Abort(.notFound) }
            if c.completed != completed {
                c.completed = completed; c.version += 1
                try await c.save(on: tx)
                try await appendActivity(taskID: c.taskID, actorType: actor.type, actorID: actor.id, kind: "criterion.updated", subjectID: c.id, on: tx)
            }
            return try CriterionDTO(c)
        }
    }

    // MARK: Questions

    func ask(_ taskID: UUID, _ body: AskQuestionRequest, actor: WorkflowActor) async throws -> QuestionDTO {
        let prompt = try Self.text(body.prompt, reason: "invalid_prompt")
        let options = try (body.options ?? []).map { try Self.text($0, max: 500, reason: "invalid_option") }
        guard options.count <= 20, Set(options).count == options.count else { throw Abort(.badRequest, reason: "invalid_option") }
        let hash = try CommentService.keyHash(body.idempotencyKey)
        let blocking = body.blocking ?? true
        let label = try Self.optionalLabel(body.agentName, reason: "invalid_agent_name") ?? actor.label
        let owner = user
        return try await mutate(taskID, role: .edit) { task, tx in
            let id = try task.requireID()
            if let hash, let saved = try await TaskQuestion.query(on: tx).filter(\.$taskID == id).filter(\.$idempotencyKey == hash).first() {
                guard saved.prompt == prompt else { throw Abort(.conflict, reason: "idempotency_conflict") }
                return try QuestionDTO(saved)
            }
            if let assignee = body.assigneeID { try await Self.requireAssignable(assignee, to: .question, projectID: task.projectID, on: tx) }
            let q = TaskQuestion()
            q.assigneeID = body.assigneeID
            q.taskID = id; q.askedByType = actor.type; q.askedByID = actor.id; q.askedByLabel = label
            q.prompt = prompt; q.options = options; q.blocking = blocking; q.state = "open"; q.idempotencyKey = hash; q.version = 1
            try await q.save(on: tx)
            try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id, kind: "question.asked", subjectID: q.id, on: tx)
            if blocking, task.status != "done" {
                let before = task.columnID
                try await Self.place(task, role: .question, on: tx)
                if task.columnID != before { try await Self.commit(task, owner: owner, on: tx) }
            }
            return try QuestionDTO(q)
        }
    }

    /// Answer a question. Runner-backed questions delegate to `AgentService.answer` (same rules as the runner flow).
    func answer(_ questionID: UUID, value raw: String, quote: String? = nil, actor: WorkflowActor, freeText: Bool = false) async throws -> QuestionDTO {
        guard let initial = try await TaskQuestion.find(questionID, on: db) else { throw Abort(.notFound) }
        let readable = try await readableTask(initial.taskID, role: .comment)
        let value = try Self.text(raw, reason: "invalid_answer")
        if let agentQuestionID = initial.agentQuestionID {
            // One transaction: mandate check, job transition, audit row and comment commit or roll back together.
            let user = self.user
            return try await db.transaction { tx in
                try await lockSharingGraph(on: tx)
                try await lockRow(table: TodoTask.schema, id: initial.taskID, on: tx)
                let authority = try await brainAuthority(for: actor, projectID: readable.projectID, quote: quote, on: tx)
                _ = try await AgentService.answer(questionID: agentQuestionID, value: value, user: user, freeText: freeText, on: tx)
                guard let fresh = try await TaskQuestion.find(questionID, on: tx) else { throw Abort(.notFound) }
                if let authority {
                    try await recordBrainDecision(authority, kind: "question.answered", task: readable, subjectID: questionID, note: value, actor: actor, on: tx)
                }
                return try QuestionDTO(fresh)
            }
        }
        let owner = user, userID = try user.requireID()
        return try await mutate(initial.taskID, role: .comment) { task, tx in
            guard let q = try await TaskQuestion.find(questionID, on: tx) else { throw Abort(.notFound) }
            if actor.type == .integration, q.askedByType == .integration,
               try await OAuthGrant.isSameRequester(q.askedByID, as: actor.id, on: tx) {
                throw Abort(.forbidden, reason: "cannot_answer_own_question")
            }
            let authority = try await brainAuthority(for: actor, projectID: task.projectID, quote: quote, on: tx)
            if q.state == "answered" {
                guard q.answer == value, q.answeredBy == userID else { throw Abort(.conflict, reason: "question_already_answered") }
                return try QuestionDTO(q)
            }
            guard q.state == "open" else { throw Abort(.conflict, reason: "question_not_open") }
            if !freeText, !q.options.isEmpty, !q.options.contains(value) { throw Abort(.badRequest, reason: "invalid_answer_option") }
            q.state = "answered"; q.answer = value; q.answeredBy = userID; q.answeredVia = actor.via; q.answeredAt = Date(); q.version += 1
            try await q.save(on: tx)
            try await appendActivity(taskID: q.taskID, actorType: actor.type, actorID: actor.id, kind: "question.answered", subjectID: q.id, on: tx)
            if let authority {
                try await recordBrainDecision(authority, kind: "question.answered", task: task, subjectID: try q.requireID(), note: value, actor: actor, on: tx)
            }
            let stillOpen = try await TaskQuestion.query(on: tx).filter(\.$taskID == q.taskID).filter(\.$state == "open")
                .filter(\.$blocking == true).count()
            if stillOpen == 0, task.status == "in_progress" {
                let before = task.columnID
                try await Self.place(task, role: .working, on: tx)
                if task.columnID != before { try await Self.commit(task, owner: owner, on: tx) }
            }
            return try QuestionDTO(q)
        }
    }

    /// The answering person takes an answer back within `questionUndoWindow` (card 0261A61C): the question is open again, a
    /// blocking one returns its card to "Frage offen", and the waiting agent sees it (live hint, activity, chat note) instead
    /// of a silently stale answer. Refused once the agent acted on the card since the answer, for runner questions (they
    /// belong to their job) and for answers of the brain mandate (those have their own audit undo).
    func undoAnswer(_ questionID: UUID, actor: WorkflowActor) async throws -> QuestionDTO {
        guard let initial = try await TaskQuestion.find(questionID, on: db) else { throw Abort(.notFound) }
        let owner = user, userID = try user.requireID()
        return try await mutate(initial.taskID, role: .comment) { task, tx in
            let taskID = try task.requireID()
            guard let q = try await TaskQuestion.find(questionID, on: tx) else { throw Abort(.notFound) }
            guard q.state == "answered", let answeredAt = q.answeredAt else { throw Abort(.conflict, reason: "nothing_to_undo") }
            guard actor.type == .person, q.answeredBy == userID else { throw Abort(.forbidden, reason: "not_answerer") }
            guard q.agentQuestionID == nil, q.answeredVia == "rest" else { throw Abort(.conflict, reason: "not_undoable") }
            guard Date().timeIntervalSince(answeredAt) <= WorkflowLimits.questionUndoWindow else { throw Abort(.conflict, reason: "undo_window_expired") }
            let answerSequence = try await ActivityEvent.query(on: tx).filter(\.$taskID == taskID).filter(\.$subjectID == questionID)
                .filter(\.$kind == "question.answered").sort(\.$sequence, .descending).first()?.sequence ?? 0
            let agentActed = try await ActivityEvent.query(on: tx).filter(\.$taskID == taskID).filter(\.$actorType != .person)
                .filter(\.$sequence > answerSequence).count() > 0
            guard !agentActed else { throw Abort(.conflict, reason: "already_acted_on") }
            q.state = "open"; q.answer = nil; q.answeredBy = nil; q.answeredVia = nil; q.answeredAt = nil; q.version += 1
            try await q.save(on: tx)
            try await appendActivity(taskID: taskID, actorType: actor.type, actorID: actor.id, kind: "question.answer_undone", subjectID: q.id, on: tx)
            if q.blocking, task.status != "done" {
                let before = task.columnID
                try await Self.place(task, role: .question, on: tx)
                if task.columnID != before { try await Self.commit(task, owner: owner, on: tx) }
            }
            _ = try await CommentService.create(taskID: taskID, user: owner, body: "Antwort zurückgenommen. Die Frage ist wieder offen.",
                idempotencyKey: nil, actor: (actor.type, actor.id), target: .init(questionID: questionID), on: tx)
            return try QuestionDTO(q)
        }
    }

    /// The asker or the asked person takes an open question back (card 58CE233C): state `withdrawn`, the history stays,
    /// and a card whose last blocking question this was leaves "Frage offen". Repeating the call is harmless. Runner-backed
    /// questions belong to their job and are not withdrawn here.
    func withdraw(_ questionID: UUID, actor: WorkflowActor) async throws -> QuestionDTO {
        guard let initial = try await TaskQuestion.find(questionID, on: db) else { throw Abort(.notFound) }
        let owner = user, userID = try user.requireID()
        return try await mutate(initial.taskID, role: .comment) { task, tx in
            guard let q = try await TaskQuestion.find(questionID, on: tx) else { throw Abort(.notFound) }
            let isAsker = actor.type == .person && q.askedByType == .person && q.askedByID == userID
            guard isAsker || q.assigneeID == userID else { throw Abort(.forbidden, reason: "not_asker_or_assignee") }
            if q.state == "withdrawn" { return try QuestionDTO(q) }
            guard q.state == "open", q.agentQuestionID == nil else { throw Abort(.conflict, reason: "question_not_open") }
            q.state = "withdrawn"; q.version += 1
            try await q.save(on: tx)
            try await appendActivity(taskID: q.taskID, actorType: actor.type, actorID: actor.id, kind: "question.withdrawn", subjectID: q.id, on: tx)
            let stillOpen = try await TaskQuestion.query(on: tx).filter(\.$taskID == q.taskID).filter(\.$state == "open")
                .filter(\.$blocking == true).count()
            if stillOpen == 0, task.status == "in_progress" {
                let before = task.columnID
                try await Self.place(task, role: .working, on: tx)
                if task.columnID != before { try await Self.commit(task, owner: owner, on: tx) }
            }
            return try QuestionDTO(q)
        }
    }

    func question(_ id: UUID) async throws -> QuestionDTO {
        guard let q = try await TaskQuestion.find(id, on: db) else { throw Abort(.notFound) }
        let task = try await readableTask(q.taskID)
        var dto = try QuestionDTO(q)
        dto.taskTitle = task.title; dto.projectID = task.projectID
        return dto
    }

    /// Questions of the visible (and granted) projects, newest first.
    func questions(projectID: UUID?, taskID: UUID?, state: String, includeSubprojects: Bool = true, limit: Int = 100) async throws -> [QuestionDTO] {
        guard ["open", "answered", "all"].contains(state), (1...200).contains(limit) else { throw Abort(.badRequest, reason: "invalid_filter") }
        let scope = try await CommandCenterScope.resolve(user: user, db: db, projectID: projectID, includeSubprojects: includeSubprojects, allowed: allowedProjects)
        var tasks = TodoTask.query(on: db).filter(\.$projectID ~~ scope.projectIDs)
        if let taskID { tasks = tasks.filter(\.$id == taskID) }
        let taskRows = try await tasks.all()
        guard !taskRows.isEmpty else { return [] }
        let byTask = Dictionary(uniqueKeysWithValues: try taskRows.map { (try $0.requireID(), $0) })
        var q = TaskQuestion.query(on: db).filter(\.$taskID ~~ Array(byTask.keys))
        if state != "all" { q = q.filter(\.$state == state) }
        let rows = try await q.sort(\.$createdAt, .descending).sort(\.$id, .descending).limit(limit).all()
        let names = try await displayNames(rows.compactMap { $0.askedByType == .person ? $0.askedByID : nil }, on: db)
        return try rows.map { row in
            var dto = try QuestionDTO(row)
            let task = byTask[row.taskID]
            dto.taskTitle = task?.title; dto.projectID = task?.projectID
            dto.projectName = task.flatMap { scope.projects[$0.projectID]?.name }
            if row.askedByType == .person { dto.askedByName = names[row.askedByID] }
            return dto
        }
    }

    // MARK: Reviews

    func requestReview(_ taskID: UUID, _ body: RequestReviewRequest, actor: WorkflowActor) async throws -> ReviewDTO {
        let summary = try Self.text(body.summary, reason: "invalid_summary")
        let label = try Self.optionalLabel(body.agentName, reason: "invalid_agent_name") ?? actor.label
        if let a = body.assigneeID, let b = body.reviewerID, a != b { throw Abort(.badRequest, reason: "conflicting_assignee") }
        let reviewer = body.assigneeID ?? body.reviewerID
        let reviewerError = body.assigneeID != nil ? "invalid_assignee" : "invalid_reviewer"
        let owner = user
        return try await mutate(taskID, role: .edit) { task, tx in
            let id = try task.requireID()
            guard task.status != "done" else { throw Abort(.conflict, reason: "task_done") }
            let variants = try await Self.validatedVariants(body.variants, taskID: id, on: tx)
            let attachmentIDs = try await Self.validatedReviewAttachments(body.attachmentIDs, taskID: id, on: tx)
            try await Self.supersedeOlderResults(named: (attachmentIDs ?? []) + (variants ?? []).compactMap(\.attachmentID), taskID: id, on: tx)
            if let reviewer { try await Self.requireAssignable(reviewer, to: .review, projectID: task.projectID, reason: reviewerError, on: tx) }
            if let pending = try await TaskReview.query(on: tx).filter(\.$taskID == id).filter(\.$state == "pending").first() {
                guard pending.agentJobID == nil, pending.requestedByID == actor.id else { throw Abort(.conflict, reason: "review_already_pending") }
                // Asking again without a person keeps the named one; changing it follows `assignReview` (ADR 0043).
                if let reviewer, reviewer != pending.reviewerID {
                    try await Self.requireReviewHandover(pending.reviewerID, projectID: task.projectID, user: owner, on: tx)
                    pending.reviewerID = reviewer; pending.assignedAt = Date()
                }
                pending.summary = summary; pending.variants = variants; pending.attachmentIDs = attachmentIDs; pending.version += 1
                try await pending.save(on: tx)
                return try ReviewDTO(pending)
            }
            let r = TaskReview()
            r.taskID = id; r.state = "pending"; r.requestedByType = actor.type; r.requestedByID = actor.id
            r.requestedByLabel = label; r.reviewerID = reviewer; r.summary = summary; r.variants = variants; r.attachmentIDs = attachmentIDs; r.version = 1
            try await r.save(on: tx)
            try await Self.applyStatus(task, "in_review", actor: actor, on: tx)
            try await Self.place(task, role: .review, on: tx)
            try await Self.commit(task, owner: owner, on: tx)
            try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id, kind: "review.requested", subjectID: r.id, on: tx)
            return try ReviewDTO(r)
        }
    }

    func decideReview(_ taskID: UUID, decision: String, note rawNote: String?, variantID rawVariantID: String? = nil, quote: String? = nil, actor: WorkflowActor, expectedReviewID: UUID? = nil) async throws -> ReviewDTO {
        guard ["accept", "request_changes"].contains(decision) else { throw Abort(.badRequest, reason: "invalid_decision") }
        let note = try Self.optionalNote(rawNote, reason: "invalid_note")
        let readable = try await readableTask(taskID, role: .edit)
        let kind = decision == "accept" ? "review.accepted" : "review.changes_requested"
        let variantID = rawVariantID?.trimmingCharacters(in: .whitespacesAndNewlines).nilIfEmpty
        // Runner-backed review: the job transition (owner capability, job state) is authoritative.
        if let linked = try await TaskReview.query(on: db).filter(\.$taskID == taskID).filter(\.$state == "pending")
            .filter(\.$agentJobID != .null).first(), let jobID = linked.agentJobID {
            if let expectedReviewID, linked.id != expectedReviewID { throw Abort(.conflict, reason: "no_pending_review") }
            // One transaction: mandate check, job transition, note, audit row and comment commit or roll back together.
            let user = self.user, allowed = allowedProjects
            return try await db.transaction { tx in
                try await lockSharingGraph(on: tx)
                try await lockRow(table: TodoTask.schema, id: taskID, on: tx)
                let authority = try await brainAuthority(for: actor, projectID: readable.projectID, quote: quote, on: tx)
                // Runner-backed reviews never carry variants.
                if variantID != nil { throw Abort(.unprocessableEntity, reason: "unexpected_variant") }
                _ = try await AgentService.humanTransition(jobID: jobID, decision: decision, user: user, on: tx)
                if let note {
                    _ = try await CommentService.create(taskID: taskID, user: user, body: note, idempotencyKey: nil,
                        actor: (actor.type, actor.id), target: .init(reviewID: linked.id), agentLabel: actor.type == .person ? nil : actor.label, scope: { t in
                            if let allowed, !allowed.contains(t.projectID) { throw Abort(.notFound) }
                        }, on: tx)
                }
                guard let fresh = try await TaskReview.find(linked.requireID(), on: tx) else { throw Abort(.notFound) }
                if let authority {
                    try await recordBrainDecision(authority, kind: kind, task: readable, subjectID: try linked.requireID(), note: note, actor: actor, on: tx)
                }
                return try ReviewDTO(fresh)
            }
        }
        let owner = user, userID = try user.requireID()
        return try await mutate(taskID, role: .edit) { task, tx in
            let id = try task.requireID()
            guard let r = try await TaskReview.query(on: tx).filter(\.$taskID == id).filter(\.$state == "pending").first() else {
                throw Abort(.conflict, reason: "no_pending_review")
            }
            // The caller selected one specific review; a newer pending one must not be decided in its place.
            if let expectedReviewID, r.id != expectedReviewID { throw Abort(.conflict, reason: "no_pending_review") }
            if actor.type == .integration, r.requestedByType == .integration,
               try await OAuthGrant.isSameRequester(r.requestedByID, as: actor.id, on: tx) {
                throw Abort(.forbidden, reason: "cannot_decide_own_review")
            }
            let authority = try await brainAuthority(for: actor, projectID: task.projectID, quote: quote, on: tx)
            if let reviewer = r.reviewerID, reviewer != userID {
                do { _ = try await ProjectAccess(user: owner, db: tx).project(task.projectID, role: .manage) }
                catch { throw Abort(.forbidden, reason: "not_the_reviewer") }
            }
            // After every existing check, so the order of refusals stays as before (mandate, quote, reviewer, then the choice).
            let chosen = try Self.chosenVariant(of: r, decision: decision, variantID: variantID)
            let previousStatus = task.status, previousColumn = task.columnID
            r.state = decision == "accept" ? "accepted" : "changes_requested"
            r.decidedBy = userID; r.decidedAt = Date(); r.decisionNote = note; r.chosenVariantID = chosen?.id; r.version += 1
            try await r.save(on: tx)
            if decision == "accept" {
                try await Self.applyStatus(task, "done", actor: actor, on: tx)
            } else {
                try await Self.applyStatus(task, "in_progress", actor: actor, on: tx)
                try await Self.place(task, role: .working, on: tx)
            }
            try await Self.commit(task, owner: owner, on: tx)
            r.undoStatus = previousStatus; r.undoColumnID = previousColumn; r.undoTaskVersion = task.version
            try await r.save(on: tx)
            try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id,
                kind: kind, subjectID: r.id, on: tx)
            if let line = r.chosenVariantLine {
                // History of the card: the choice as a chat entry on the review (by the person, or by the connection deciding for them).
                let allowed = allowedProjects
                _ = try await CommentService.create(taskID: id, user: owner, body: line, idempotencyKey: nil,
                    actor: (actor.type, actor.id), target: .init(reviewID: r.id), agentLabel: actor.type == .person ? nil : actor.label,
                    scope: { t in if let allowed, !allowed.contains(t.projectID) { throw Abort(.notFound) } }, on: tx)
            }
            if let authority {
                try await recordBrainDecision(authority, kind: kind, task: task, subjectID: try r.requireID(), note: note, actor: actor, on: tx)
            }
            return try ReviewDTO(r)
        }
    }

    // MARK: Review attachments (card 4667F414)

    /// 1 to 20 finished attachments of this task, any media type; duplicates dropped, order kept. `nil` means none named.
    /// 422 `invalid_review_attachments` for everything else.
    static func validatedReviewAttachments(_ input: [String]?, taskID: UUID, on db: any Database) async throws -> [UUID]? {
        guard let input else { return nil }
        let invalid = Abort(.unprocessableEntity, reason: "invalid_review_attachments")
        guard (1...WorkflowLimits.reviewAttachmentsMax).contains(input.count) else { throw invalid }
        var result: [UUID] = []
        for raw in input {
            guard let id = UUID(uuidString: raw) else { throw invalid }
            if result.contains(id) { continue }
            guard let attachment = try await Attachment.find(id, on: db), attachment.taskID == taskID, attachment.status == "complete" else { throw invalid }
            result.append(id)
        }
        return result
    }

    /// A review names its files (`attachmentIDs` and the pictures/PDFs of its variants, card BE8064D1): those count as valid
    /// again, and older finished `result` files of the same card that it does not name are marked superseded (`supersededAt`, card 6E62CE6E's field). Files that are
    /// newer than the newest named one, other roles and anything unfinished stay as they are. No named file, no change.
    static func supersedeOlderResults(named: [UUID], taskID: UUID, on db: any Database) async throws {
        guard !named.isEmpty else { return }
        let all = try await Attachment.query(on: db).filter(\.$taskID == taskID).filter(\.$status == "complete").all()
        let keep = Set(named)
        let newest = all.filter { a in a.id.map(keep.contains) ?? false }.compactMap(\.createdAt).max()
        for a in all {
            guard let id = a.id else { continue }
            if keep.contains(id) {
                if a.supersededAt != nil { a.supersededAt = nil; try await a.update(on: db) }
            } else if a.role == "result", a.supersededAt == nil, let newest, (a.createdAt ?? .distantPast) < newest {
                a.supersededAt = Date()
                try await a.update(on: db)
            }
        }
    }

    // MARK: Review variants (card 1D9C8B0C)

    /// Checks 2-4 variants and normalises them. `nil` means a review without a choice. 422 `invalid_variants` for the
    /// shape, 422 `invalid_variant_attachment` for an attachment that is not a finished one of this task.
    static func validatedVariants(_ input: [ReviewVariantInput]?, taskID: UUID, on db: any Database) async throws -> [ReviewVariantDTO]? {
        guard let input else { return nil }
        let invalid = Abort(.unprocessableEntity, reason: "invalid_variants")
        guard (WorkflowLimits.reviewVariantsMin...WorkflowLimits.reviewVariantsMax).contains(input.count) else { throw invalid }
        var seen = Set<String>()
        var result: [ReviewVariantDTO] = []
        for item in input {
            let id = item.id
            guard (1...WorkflowLimits.reviewVariantIDMax).contains(id.count),
                  id.unicodeScalars.allSatisfy({ ("a"..."z").contains($0) || ("0"..."9").contains($0) || $0 == "-" }),
                  seen.insert(id).inserted else { throw invalid }
            let label = item.label.trimmingCharacters(in: .whitespacesAndNewlines)
            guard (1...WorkflowLimits.reviewVariantLabelMax).contains(label.count),
                  !label.unicodeScalars.contains(where: { CharacterSet.controlCharacters.contains($0) }) else { throw invalid }
            let description = item.description?.trimmingCharacters(in: .whitespacesAndNewlines).nilIfEmpty
            guard (description?.count ?? 0) <= WorkflowLimits.reviewVariantDescriptionMax else { throw invalid }
            var attachmentID: UUID?
            if let raw = item.attachmentID {
                guard let uuid = UUID(uuidString: raw),
                      let attachment = try await Attachment.find(uuid, on: db), attachment.taskID == taskID, attachment.status == "complete"
                else { throw Abort(.unprocessableEntity, reason: "invalid_variant_attachment") }
                attachmentID = try attachment.requireID()
            }
            result.append(ReviewVariantDTO(id: id, label: label, description: description, attachmentID: attachmentID))
        }
        return result
    }

    /// The variant an accepting decision picks. Accepting a review with variants needs a known one (`variant_required`,
    /// `unknown_variant`); every other combination with a variant is `unexpected_variant`. All 422.
    static func chosenVariant(of review: TaskReview, decision: String, variantID: String?) throws -> ReviewVariantDTO? {
        guard let offered = review.variants, decision == "accept" else {
            if variantID != nil { throw Abort(.unprocessableEntity, reason: "unexpected_variant") }
            return nil
        }
        guard let variantID else { throw Abort(.unprocessableEntity, reason: "variant_required") }
        guard let chosen = offered.first(where: { $0.id == variantID }) else { throw Abort(.unprocessableEntity, reason: "unknown_variant") }
        return chosen
    }

    /// Takes back the latest decision of a pending-less review within `reviewUndoWindow`. Only the deciding person,
    /// only for non-runner reviews, and only while nothing else happened: the task version is unchanged and no
    /// non-person actor (agent) wrote activity since the decision. The review returns to `pending`.
    func undoReviewDecision(_ taskID: UUID, actor: WorkflowActor) async throws -> ReviewDTO {
        let owner = user, userID = try user.requireID()
        return try await mutate(taskID, role: .edit) { task, tx in
            let id = try task.requireID()
            guard let r = try await TaskReview.query(on: tx).filter(\.$taskID == id)
                .sort(\.$createdAt, .descending).sort(\.$id, .descending).first(),
                  r.state == "accepted" || r.state == "changes_requested" else { throw Abort(.conflict, reason: "nothing_to_undo") }
            guard r.agentJobID == nil, r.decidedBy == userID, let decidedAt = r.decidedAt,
                  let status = r.undoStatus, let version = r.undoTaskVersion else { throw Abort(.conflict, reason: "not_undoable") }
            guard Date().timeIntervalSince(decidedAt) <= WorkflowLimits.reviewUndoWindow else { throw Abort(.conflict, reason: "undo_window_expired") }
            let decisionSequence = try await ActivityEvent.query(on: tx).filter(\.$taskID == id).filter(\.$subjectID == r.id)
                .filter(\.$kind ~~ ["review.accepted", "review.changes_requested"]).sort(\.$sequence, .descending).first()?.sequence ?? 0
            let agentActed = try await ActivityEvent.query(on: tx).filter(\.$taskID == id).filter(\.$actorType != .person)
                .filter(\.$sequence > decisionSequence).count() > 0
            guard task.version == version, !agentActed else { throw Abort(.conflict, reason: "already_acted_on") }
            let wasAccepted = r.state == "accepted"
            task.status = status
            if let column = r.undoColumnID, try await ProjectColumn.find(column, on: tx)?.projectID == task.projectID {
                task.columnID = column
                task.boardPosition = try await TodoTask.query(on: tx).filter(\.$projectID == task.projectID)
                    .filter(\.$columnID == column).filter(\.$id != id).count()
            } else { try await ColumnService.reconcile(task, on: tx) }
            task.version += 1
            try await task.save(on: tx)
            r.state = "pending"; r.decidedBy = nil; r.decidedAt = nil; r.decisionNote = nil; r.chosenVariantID = nil
            r.undoStatus = nil; r.undoColumnID = nil; r.undoTaskVersion = nil; r.version += 1
            try await r.save(on: tx)
            // The questions this acceptance withdrew (logged between its status change and the decision) are open again.
            if wasAccepted, let finished = try await ActivityEvent.query(on: tx).filter(\.$taskID == id).filter(\.$kind == "task.status_changed")
                .filter(\.$sequence < decisionSequence).sort(\.$sequence, .descending).first()?.sequence {
                let ids = try await ActivityEvent.query(on: tx).filter(\.$taskID == id).filter(\.$kind == "question.withdrawn")
                    .filter(\.$sequence > finished).filter(\.$sequence < decisionSequence).all().compactMap(\.subjectID)
                for q in try await TaskQuestion.query(on: tx).filter(\.$id ~~ ids).filter(\.$state == "withdrawn").all() {
                    q.state = "open"; q.version += 1
                    try await q.save(on: tx)
                }
            }
            try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id, kind: "task.status_changed", subjectID: nil, on: tx)
            try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id, kind: "review.undone", subjectID: r.id, on: tx)
            _ = try await CommentService.create(taskID: id, user: owner, body: wasAccepted ? "Freigabe zurückgenommen." : "Änderungswunsch zurückgenommen.",
                idempotencyKey: nil, actor: (actor.type, actor.id), target: .init(reviewID: r.id), on: tx)
            return try ReviewDTO(r)
        }
    }

    /// The requesting connection takes its own pending review back (MCP `withdraw_review`, card 6515CAFA). It is not a
    /// decision, so it needs no brain mandate; reviews of others (person, other connection, runner job) stay with them.
    /// A card waiting in review returns to work; any other card (for example a done one with a stale review) is not touched.
    func withdrawReview(_ taskID: UUID, note rawNote: String?, actor: WorkflowActor) async throws -> ReviewDTO {
        let note = try Self.optionalNote(rawNote, reason: "invalid_note")
        let owner = user
        return try await mutate(taskID, role: .edit) { task, tx in
            let id = try task.requireID()
            let pending = try await TaskReview.query(on: tx).filter(\.$taskID == id).filter(\.$state == "pending").all()
            guard !pending.isEmpty else { throw Abort(.conflict, reason: "no_pending_review") }
            guard let r = pending.first(where: { $0.isOwnRequest(of: actor.type, actor.id) }) else {
                throw Abort(.forbidden, reason: "not_review_requester")
            }
            r.state = "withdrawn"; r.decidedAt = Date()
            r.decisionNote = note ?? "Von der anfragenden Verbindung zurückgezogen"; r.version += 1
            try await r.save(on: tx)
            if task.status == "in_review" {
                try await Self.applyStatus(task, "in_progress", actor: actor, on: tx)
                try await Self.place(task, role: .working, on: tx)
                try await Self.commit(task, owner: owner, on: tx)
            }
            try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id, kind: "review.withdrawn", subjectID: r.id, on: tx)
            return try ReviewDTO(r)
        }
    }

    func reviews(projectID: UUID?, state: String, includeSubprojects: Bool = true, limit: Int = 100,
                 brainRecommended: Bool? = nil) async throws -> [ReviewDTO] {
        guard ["pending", "all"].contains(state) || ["accepted", "changes_requested", "withdrawn"].contains(state),
              (1...200).contains(limit) else { throw Abort(.badRequest, reason: "invalid_filter") }
        let scope = try await CommandCenterScope.resolve(user: user, db: db, projectID: projectID, includeSubprojects: includeSubprojects, allowed: allowedProjects)
        let tasks = try await TodoTask.query(on: db).filter(\.$projectID ~~ scope.projectIDs).all()
        guard !tasks.isEmpty else { return [] }
        let byTask = Dictionary(uniqueKeysWithValues: try tasks.map { (try $0.requireID(), $0) })
        var q = TaskReview.query(on: db).filter(\.$taskID ~~ Array(byTask.keys))
        if state != "all" { q = q.filter(\.$state == state) }
        // Derived flag (no column): see ReviewBrain. With the filter it must narrow the query before the limit applies.
        var brainIDs = Set<UUID>()
        if let brainRecommended {
            brainIDs = try await ReviewBrain.reviewIDs(taskIDs: Array(byTask.keys), userID: user.requireID(), on: db)
            q = brainRecommended ? q.filter(\.$id ~~ Array(brainIDs)) : (brainIDs.isEmpty ? q : q.filter(\.$id !~ Array(brainIDs)))
        }
        let rows = try await q.sort(\.$createdAt, .descending).sort(\.$id, .descending).limit(limit).all()
        if brainRecommended == nil {
            brainIDs = try await ReviewBrain.reviewIDs(taskIDs: Array(Set(rows.map(\.taskID))), userID: user.requireID(), on: db)
        }
        return try rows.map { row in
            var dto = try ReviewDTO(row)
            let task = byTask[row.taskID]
            dto.taskTitle = task?.title; dto.projectID = task?.projectID
            dto.projectName = task.flatMap { scope.projects[$0.projectID]?.name }
            dto.brainRecommended = brainIDs.contains(dto.id)
            return dto
        }
    }

    // MARK: Builds (screenshots) via the existing attachment service

    static func cleanBuild(buildID: String, label: String?, platform: String?) throws -> (String, String?, String?) {
        let id = try optionalLabel(buildID, max: 100, reason: "invalid_build_id")
        guard let id else { throw Abort(.badRequest, reason: "invalid_build_id") }
        return (id, try optionalLabel(label, max: 200, reason: "invalid_label"), try optionalLabel(platform, max: 50, reason: "invalid_platform"))
    }

    static let buildStatuses: Set<String> = ["building", "succeeded", "failed"]

    static func cleanBuildStatus(_ raw: String?) throws -> String? {
        guard let raw = try optionalLabel(raw, max: 20, reason: "invalid_status") else { return nil }
        guard buildStatuses.contains(raw) else { throw Abort(.badRequest, reason: "invalid_status") }
        return raw
    }

    /// 7-40 lowercase hex characters, else 400 invalid_commit.
    static func cleanCommit(_ raw: String?) throws -> String? {
        guard let raw = try optionalLabel(raw, max: 40, reason: "invalid_commit") else { return nil }
        guard raw.utf8.count >= 7, raw.utf8.allSatisfy({ ($0 >= 48 && $0 <= 57) || ($0 >= 97 && $0 <= 102) }) else { throw Abort(.badRequest, reason: "invalid_commit") }
        return raw
    }

    private func attachmentService() throws -> AttachmentService {
        guard let attachments else { throw Abort(.serviceUnavailable, reason: "attachments_unavailable") }
        return try attachments()
    }

    static func sha256(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    func beginBuild(taskID: UUID, filename: String, mediaType: String, size: Int, checksum: String,
                    buildID: String, label: String?, platform: String?, actor: WorkflowActor) async throws -> (UploadCapability, BuildArtifact) {
        let (build, label, platform) = try Self.cleanBuild(buildID: buildID, label: label, platform: platform)
        _ = try await readableTask(taskID, role: .edit)
        let capability = try await attachmentService().begin(
            BeginAttachment(taskID: taskID, filename: filename, role: "result", mediaType: mediaType, size: size, checksum: checksum),
            user: user, db: db)
        let artifact = BuildArtifact()
        artifact.attachmentID = capability.attachmentID; artifact.taskID = taskID; artifact.buildID = build
        artifact.label = label; artifact.platform = platform; artifact.createdByType = actor.type; artifact.createdByID = actor.id
        try await artifact.save(on: db)
        return (capability, artifact)
    }

    func completeBuild(attachmentID: UUID, actor: WorkflowActor) async throws -> BuildArtifactDTO {
        guard let artifact = try await BuildArtifact.query(on: db).filter(\.$attachmentID == attachmentID).first() else { throw Abort(.notFound) }
        _ = try await readableTask(artifact.taskID, role: .edit)
        let dto = try await attachmentService().complete(attachmentID, user: user, db: db)
        return try await announceBuild(artifact, attachment: dto, actor: actor)
    }

    /// Registers an already completed attachment as a build artifact (human uploads through the normal flow).
    func registerBuild(_ body: RegisterBuildRequest, actor: WorkflowActor) async throws -> BuildArtifactDTO {
        let (build, label, platform) = try Self.cleanBuild(buildID: body.buildID, label: body.label, platform: body.platform)
        let status = try Self.cleanBuildStatus(body.status), commit = try Self.cleanCommit(body.commit)
        guard let attachment = try await Attachment.find(body.attachmentID, on: db), attachment.status == "complete" else { throw Abort(.notFound) }
        _ = try await readableTask(attachment.taskID, role: .edit)
        if let existing = try await BuildArtifact.query(on: db).filter(\.$attachmentID == body.attachmentID).first() {
            return try await updateBuild(existing, status: status, commit: commit, attachment: try AttachmentDTO(attachment), actor: actor)
        }
        let artifact = BuildArtifact()
        artifact.status = status; artifact.commit = commit
        artifact.attachmentID = body.attachmentID; artifact.taskID = attachment.taskID; artifact.buildID = build
        artifact.label = label; artifact.platform = platform; artifact.createdByType = actor.type; artifact.createdByID = actor.id
        do { try await artifact.save(on: db) }
        catch let error as any DatabaseError where error.isConstraintFailure {
            guard let existing = try await BuildArtifact.query(on: db).filter(\.$attachmentID == body.attachmentID).first() else { throw Abort(.conflict, reason: "build_register_conflict") }
            return try await updateBuild(existing, status: status, commit: commit, attachment: try AttachmentDTO(attachment), actor: actor)
        }
        return try await announceBuild(artifact, attachment: try AttachmentDTO(attachment), actor: actor)
    }

    /// Idempotent re-registration: only fields that were sent change; a changed status is announced on the card.
    private func updateBuild(_ artifact: BuildArtifact, status: String?, commit: String?, attachment: AttachmentDTO, actor: WorkflowActor) async throws -> BuildArtifactDTO {
        let statusChanged = status != nil && status != artifact.status
        if statusChanged || (commit != nil && commit != artifact.commit) {
            if let status { artifact.status = status }
            if let commit { artifact.commit = commit }
            try await artifact.save(on: db)
        }
        if statusChanged {
            let artifactID = try artifact.requireID()
            try await mutate(artifact.taskID, role: .edit) { task, tx in
                try await appendActivity(taskID: try task.requireID(), actorType: actor.type, actorID: actor.id, kind: "build.status_changed", subjectID: artifactID, on: tx)
            }
        }
        return Self.buildDTO(artifact, attachment: attachment)
    }

    private func announceBuild(_ artifact: BuildArtifact, attachment: AttachmentDTO, actor: WorkflowActor) async throws -> BuildArtifactDTO {
        let artifactID = try artifact.requireID()
        try await mutate(artifact.taskID, role: .edit) { task, tx in
            let id = try task.requireID()
            let announced = try await ActivityEvent.query(on: tx).filter(\.$taskID == id).filter(\.$kind == "build.added")
                .filter(\.$subjectID == artifactID).count()
            if announced == 0 {
                try await appendActivity(taskID: id, actorType: actor.type, actorID: actor.id, kind: "build.added", subjectID: artifactID, on: tx)
            }
        }
        return Self.buildDTO(artifact, attachment: attachment)
    }

    static func buildDTO(_ a: BuildArtifact, attachment: AttachmentDTO) -> BuildArtifactDTO {
        BuildArtifactDTO(id: a.id!, attachmentID: a.attachmentID, taskID: a.taskID, buildID: a.buildID, label: a.label,
            platform: a.platform, filename: attachment.filename, mediaType: attachment.mediaType, size: attachment.size,
            previewURL: "/v1/attachments/\(a.attachmentID.uuidString)/preview", createdAt: a.createdAt,
            status: a.status, commit: a.commit ?? OverviewNowService.commit(from: a.buildID))
    }


    /// Inline upload for small screenshots: begin, upload, complete in one call.
    func addInline(taskID: UUID, filename: String, mediaType: String, base64: String, buildID: String,
                   label: String?, platform: String?, actor: WorkflowActor) async throws -> BuildArtifactDTO {
        guard let data = Data(base64Encoded: base64.trimmingCharacters(in: .whitespacesAndNewlines)), !data.isEmpty else {
            throw Abort(.badRequest, reason: "invalid_base64")
        }
        guard data.count <= WorkflowLimits.inlineAttachmentBytes else { throw Abort(.payloadTooLarge, reason: "inline_attachment_too_large") }
        let (capability, _) = try await beginBuild(taskID: taskID, filename: filename, mediaType: mediaType, size: data.count,
            checksum: Self.sha256(data), buildID: buildID, label: label, platform: platform, actor: actor)
        let service = try attachmentService()
        do {
            try await service.upload(capability.attachmentID, token: capability.token, data: data, db: db)
        } catch {
            try? await service.abort(capability.attachmentID, user: user, db: db)
            try? await BuildArtifact.query(on: db).filter(\.$attachmentID == capability.attachmentID).delete()
            throw error
        }
        return try await completeBuild(attachmentID: capability.attachmentID, actor: actor)
    }

    /// Completed build artifacts of the given tasks, newest first.
    static func builds(of taskIDs: [UUID], on db: any Database, limitPerTask: Int? = nil, chunkSize: Int = 500) async throws -> [UUID: [BuildArtifactDTO]] {
        guard !taskIDs.isEmpty else { return [:] }
        let size = max(1, chunkSize)
        var artifacts: [BuildArtifact] = []
        for chunk in taskIDs.chunked(into: size) { artifacts += try await BuildArtifact.query(on: db).filter(\.$taskID ~~ chunk).all() }
        guard !artifacts.isEmpty else { return [:] }
        artifacts.sort { ($0.createdAt ?? .distantPast, $0.id?.uuidString ?? "") > ($1.createdAt ?? .distantPast, $1.id?.uuidString ?? "") }
        var attachments: [UUID: Attachment] = [:]
        for chunk in artifacts.map(\.attachmentID).chunked(into: size) {
            for a in try await Attachment.query(on: db).filter(\.$id ~~ chunk).filter(\.$status == "complete").all() { attachments[try a.requireID()] = a }
        }
        var result: [UUID: [BuildArtifactDTO]] = [:]
        for artifact in artifacts {
            guard let attachment = attachments[artifact.attachmentID] else { continue }
            result[artifact.taskID, default: []].append(buildDTO(artifact, attachment: try AttachmentDTO(attachment)))
        }
        return result
    }

    func builds(taskID: UUID) async throws -> [BuildArtifactDTO] {
        _ = try await readableTask(taskID)
        return try await Self.builds(of: [taskID], on: db)[taskID] ?? []
    }

    // MARK: Agent brief

    func brief(_ projectID: UUID) async throws -> AgentBriefDTO {
        _ = try await project(projectID)
        return try await Self.briefDTO(projectID, on: db)
    }

    static func briefDTO(_ projectID: UUID, on db: any Database) async throws -> AgentBriefDTO {
        let row = try await ProjectAgentBrief.find(projectID, on: db)
        return AgentBriefDTO(projectID: projectID, text: row?.text ?? "", version: row?.version ?? 0, updatedAt: row?.updatedAt)
    }

    func putBrief(_ projectID: UUID, _ body: AgentBriefRequest) async throws -> AgentBriefDTO {
        let text = body.text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.count <= WorkflowLimits.maxBrief, body.version >= 0 else { throw Abort(.badRequest, reason: "invalid_brief") }
        let user = self.user, allowed = allowedProjects
        return try await db.transaction { tx in
            try await lockSharingGraph(on: tx)
            if let allowed, !allowed.contains(projectID) { throw Abort(.notFound) }
            _ = try await ProjectAccess(user: user, db: tx).project(projectID, role: .manage)
            let row = try await ProjectAgentBrief.find(projectID, on: tx) ?? ProjectAgentBrief(projectID: projectID)
            guard row.version == body.version else { throw Abort(.conflict, reason: "version_conflict") }
            row.text = text; row.version += 1; row.updatedBy = try user.requireID()
            try await row.save(on: tx)
            return AgentBriefDTO(projectID: projectID, text: row.text, version: row.version, updatedAt: row.updatedAt)
        }
    }

    // MARK: Progress rollup and context

    func context(_ taskID: UUID, now: Date = Date()) async throws -> TaskContextDTO {
        let task = try await readableTask(taskID)
        let id = try task.requireID()
        let wf = try await TaskWorkflow.find(id, on: db)
        let children = try await Self.children(of: [id], on: db)[id] ?? []
        let criteria = try await AcceptanceCriterion.query(on: db).filter(\.$taskID == id).sort(\.$id).all()
        let notes = try await TaskProgressNote.query(on: db).filter(\.$taskID == id).sort(\.$createdAt, .descending).sort(\.$id, .descending).limit(20).all()
        let progress = ProgressCalc.compute(task: task, children: children, criteria: criteria, latestPercent: notes.first(where: { $0.percent != nil })?.percent)
        let comments = try await TaskComment.query(on: db).filter(\.$taskID == id).sort(\.$createdAt).sort(\.$id).all()
        let names = try await displayNames(comments.map(\.authorID), on: db)
        let questions = try await TaskQuestion.query(on: db).filter(\.$taskID == id).sort(\.$createdAt).sort(\.$id).all()
        let review = try await TaskReview.query(on: db).filter(\.$taskID == id).sort(\.$createdAt, .descending).sort(\.$id, .descending).first()
        var lastSign: Date?
        if wf?.claimedByID != nil { lastSign = try await ClaimLiveness.lastSignOfLife(claims: [id: wf?.claimedAt], on: db)[id] }
        let wfDTO = Self.dto(wf ?? TaskWorkflow(taskID: id), hasChildren: !children.isEmpty,
            orphaned: ClaimLiveness.isOrphaned(status: task.status, hasClaim: wf?.claimedByID != nil, lastSignOfLife: lastSign, now: now),
            lastSignOfLifeAt: lastSign)
        return TaskContextDTO(task: try TaskDTO(task), projectID: task.projectID, workflow: wfDTO, progress: progress,
            progressNotes: try notes.map(ProgressNoteDTO.init), criteria: try criteria.map(CriterionDTO.init),
            subtasks: try children.map(TaskDTO.init),
            comments: try comments.map { var c = try CommentDTO($0); c.authorName = names[$0.authorID]; return c },
            questions: try questions.map(QuestionDTO.init), review: try review.map(ReviewDTO.init),
            builds: try await Self.builds(of: [id], on: db)[id] ?? [])
    }

    /// Children (subtasks) per parent id.
    static func children(of parents: [UUID], on db: any Database) async throws -> [UUID: [TodoTask]] {
        guard !parents.isEmpty else { return [:] }
        let links = try await TaskWorkflow.query(on: db).filter(\.$parentTaskID ~~ parents).all()
        guard !links.isEmpty else { return [:] }
        // A link is never trusted on its own: a child only counts when it lives in the same project as its parent,
        // so a child moved elsewhere (or a legacy cross-project link) cannot be read through the old parent.
        let parentProject = Dictionary(uniqueKeysWithValues: try await TodoTask.query(on: db).field(\.$id).field(\.$projectID)
            .filter(\.$id ~~ parents).all().map { ($0.id!, $0.projectID) })
        let tasks = try await TodoTask.query(on: db).filter(\.$id ~~ links.map { $0.id! }).sort(\.$createdAt).sort(\.$id).all()
        var result: [UUID: [TodoTask]] = [:]
        let parentOf = Dictionary(uniqueKeysWithValues: links.map { ($0.id!, $0.parentTaskID!) })
        for task in tasks {
            guard let p = parentOf[task.id!], parentProject[p] == task.projectID else { continue }
            result[p, default: []].append(task)
        }
        return result
    }
}

enum ProgressCalc {
    static func compute(task: TodoTask, children: [TodoTask], criteria: [AcceptanceCriterion], latestPercent: Int?) -> ProgressDTO {
        let subDone = children.filter { $0.status == "done" }.count
        let critDone = criteria.filter(\.completed).count
        func dto(_ percent: Int, _ source: String) -> ProgressDTO {
            ProgressDTO(percent: max(0, min(100, percent)), source: source, subtasksDone: subDone, subtasksTotal: children.count,
                criteriaDone: critDone, criteriaTotal: criteria.count)
        }
        if task.status == "done" { return dto(100, "status") }
        if !children.isEmpty { return dto(Int((Double(subDone) / Double(children.count) * 100).rounded()), "subtasks") }
        if !criteria.isEmpty { return dto(Int((Double(critDone) / Double(criteria.count) * 100).rounded()), "criteria") }
        if let latestPercent { return dto(latestPercent, "agent") }
        return dto(0, "none")
    }
}

// MARK: - Mirrors for the runner flow (called inside AgentService transactions; caller holds its locks)

enum WorkflowMirror {
    static func runnerAsked(_ question: AgentQuestion, runID: UUID, on db: any Database) async throws {
        let q = TaskQuestion()
        q.taskID = question.taskID; q.askedByType = .run; q.askedByID = runID; q.askedByLabel = "Runner"
        q.prompt = question.prompt; q.options = question.options; q.blocking = true; q.state = "open"
        q.agentQuestionID = try question.requireID(); q.version = 1
        try await q.save(on: db)
    }

    static func runnerAnswered(agentQuestionID: UUID, value: String, userID: UUID, on db: any Database) async throws {
        guard let q = try await TaskQuestion.query(on: db).filter(\.$agentQuestionID == agentQuestionID).first(), q.state == "open" else { return }
        q.state = "answered"; q.answer = value; q.answeredBy = userID; q.answeredVia = "runner"; q.answeredAt = Date(); q.version += 1
        try await q.save(on: db)
    }

    /// A task set to done by any route (update_task, REST, column move) no longer needs its open reviews: they become
    /// `withdrawn` with a note. Runner-backed reviews stay; their job transition is authoritative.
    static func withdrawPendingReviews(taskID: UUID, actorType: ActivityActorType, actorID: UUID, on db: any Database) async throws {
        for r in try await TaskReview.query(on: db).filter(\.$taskID == taskID).filter(\.$state == "pending").filter(\.$agentJobID == .null).all() {
            r.state = "withdrawn"; r.decidedAt = Date(); r.decisionNote = "Karte auf erledigt gesetzt"; r.version += 1
            try await r.save(on: db)
            try await appendActivity(taskID: taskID, actorType: actorType, actorID: actorID, kind: "review.withdrawn", subjectID: r.id, on: db)
        }
    }

    /// Finishing a card leaves no open question behind (card 8250F06C): state `withdrawn`, the history stays.
    /// Runner-backed questions stay, like runner-backed reviews. Call after the `task.status_changed` entry: the review
    /// undo finds the questions its acceptance withdrew by that order.
    static func withdrawOpenQuestions(taskID: UUID, actorType: ActivityActorType, actorID: UUID, on db: any Database) async throws {
        for q in try await TaskQuestion.query(on: db).filter(\.$taskID == taskID).filter(\.$state == "open").filter(\.$agentQuestionID == .null).all() {
            q.state = "withdrawn"; q.version += 1
            try await q.save(on: db)
            try await appendActivity(taskID: taskID, actorType: actorType, actorID: actorID, kind: "question.withdrawn", subjectID: q.id, on: db)
        }
    }

    /// Job ended without an answer: open mirrors become withdrawn.
    static func runnerWithdrawn(jobID: UUID, on db: any Database) async throws {
        let ids = try await AgentQuestion.query(on: db).filter(\.$jobID == jobID).all().map { try $0.requireID() }
        guard !ids.isEmpty else { return }
        for q in try await TaskQuestion.query(on: db).filter(\.$agentQuestionID ~~ ids).filter(\.$state == "open").all() {
            q.state = "withdrawn"; q.version += 1
            try await q.save(on: db)
            try await appendLockedActivity(taskID: q.taskID, actorType: .run, actorID: q.askedByID, kind: "question.withdrawn", subjectID: q.id, on: db)
        }
        for r in try await TaskReview.query(on: db).filter(\.$agentJobID == jobID).filter(\.$state == "pending").all() {
            r.state = "withdrawn"; r.version += 1
            try await r.save(on: db)
        }
    }

    static func runnerSubmitted(job: AgentJob, runID: UUID, summary: String, on db: any Database) async throws {
        let r = TaskReview()
        r.taskID = job.taskID; r.state = "pending"; r.requestedByType = .run; r.requestedByID = runID; r.requestedByLabel = "Runner"
        r.summary = summary; r.agentJobID = try job.requireID(); r.version = 1
        try await r.save(on: db)
    }

    /// Human decision on a runner job. Like the runner flow itself it leaves the task status to the person.
    static func runnerDecided(job: AgentJob, accepted: Bool, user: User, on db: any Database) async throws {
        let jobID = try job.requireID()
        for r in try await TaskReview.query(on: db).filter(\.$agentJobID == jobID).filter(\.$state == "pending").all() {
            r.state = accepted ? "accepted" : "changes_requested"; r.decidedBy = user.id; r.decidedAt = Date(); r.version += 1
            try await r.save(on: db)
        }
    }
}

private extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}
