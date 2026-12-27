import Fluent
import Vapor

// MARK: - Models (ADR 0014)

/// Per-task workflow metadata (one lazily created row per task; `id` = task id).
final class TaskWorkflow: Model, @unchecked Sendable {
    static let schema = "task_workflow"
    @ID(custom: "id", generatedBy: .user) var id: UUID?
    /// `task` | `feature`
    @Field(key: "kind") var kind: String
    @OptionalField(key: "parent_task_id") var parentTaskID: UUID?
    @OptionalField(key: "blocked_reason") var blockedReason: String?
    @OptionalField(key: "claimed_by_type") var claimedByType: String?
    @OptionalField(key: "claimed_by_id") var claimedByID: UUID?
    @OptionalField(key: "claimed_label") var claimedLabel: String?
    @OptionalField(key: "claimed_at") var claimedAt: Date?
    init() {}
    var properties: [any AnyProperty] { [_id, _kind, _parentTaskID, _blockedReason, _claimedByType, _claimedByID, _claimedLabel, _claimedAt] }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _kind.output(from: output); try _parentTaskID.output(from: output);
        try _blockedReason.output(from: output); try _claimedByType.output(from: output);
        try _claimedByID.output(from: output); try _claimedLabel.output(from: output);
        try _claimedAt.output(from: output);
    }
    init(taskID: UUID) { id = taskID; kind = "task" }
}

final class TaskQuestion: Model, @unchecked Sendable {
    static let schema = "task_questions"
    @ID(key: .id) var id: UUID?
    @Field(key: "task_id") var taskID: UUID
    @Field(key: "asked_by_type") var askedByType: ActivityActorType
    @Field(key: "asked_by_id") var askedByID: UUID
    @OptionalField(key: "asked_by_label") var askedByLabel: String?
    @Field(key: "prompt") var prompt: String
    @Field(key: "options") var options: [String]
    @Field(key: "blocking") var blocking: Bool
    /// `open` | `answered` | `withdrawn`
    @Field(key: "state") var state: String
    @OptionalField(key: "answer") var answer: String?
    @OptionalField(key: "answered_by") var answeredBy: UUID?
    /// `rest` | `mcp` | `runner`
    @OptionalField(key: "answered_via") var answeredVia: String?
    @OptionalField(key: "answered_at") var answeredAt: Date?
    @OptionalField(key: "agent_question_id") var agentQuestionID: UUID?
    @OptionalField(key: "idempotency_key") var idempotencyKey: String?
    @Field(key: "version") var version: Int
    /// The one person the question is for (ADR 0043).
    @OptionalField(key: "assignee_id") var assigneeID: UUID?
    /// Set when the question was handed to somebody after it was asked.
    @OptionalField(key: "assigned_at") var assignedAt: Date?
    /// The asking agent marked this as a security alarm (card 6B3F41C9); NULL = no.
    @OptionalField(key: "alarm") var alarm: Bool?
    /// The asking agent says nothing can go wrong with any answer (card 8D7100AF); only then may a swipe answer. NULL = no.
    @OptionalField(key: "harmless") var harmless: Bool?
    /// The option the asking agent recommends; NULL = it recommended none.
    @OptionalField(key: "recommendation") var recommendation: String?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    var properties: [any AnyProperty] {
        [
            _id, _taskID, _askedByType, _askedByID, _askedByLabel, _prompt, _options, _blocking, _state, _answer,
            _answeredBy, _answeredVia, _answeredAt, _agentQuestionID, _idempotencyKey, _version, _assigneeID,
            _assignedAt, _alarm, _harmless, _recommendation, _createdAt
        ]
    }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _taskID.output(from: output); try _askedByType.output(from: output);
        try _askedByID.output(from: output); try _askedByLabel.output(from: output); try _prompt.output(from: output);
        try _options.output(from: output); try _blocking.output(from: output); try _state.output(from: output);
        try _answer.output(from: output); try _answeredBy.output(from: output); try _answeredVia.output(from: output);
        try _answeredAt.output(from: output); try _agentQuestionID.output(from: output);
        try _idempotencyKey.output(from: output); try _version.output(from: output);
        try _assigneeID.output(from: output); try _assignedAt.output(from: output);
        try _alarm.output(from: output); try _harmless.output(from: output); try _recommendation.output(from: output); try _createdAt.output(from: output);
    }
}

final class TaskReview: Model, @unchecked Sendable {
    static let schema = "task_reviews"
    @ID(key: .id) var id: UUID?
    @Field(key: "task_id") var taskID: UUID
    /// `pending` | `accepted` | `changes_requested` | `withdrawn`
    @Field(key: "state") var state: String
    @Field(key: "requested_by_type") var requestedByType: ActivityActorType
    @Field(key: "requested_by_id") var requestedByID: UUID
    @OptionalField(key: "requested_by_label") var requestedByLabel: String?
    /// The review's assignee (ADR 0043): while set (and able to decide), only this person or a manager decides.
    @OptionalField(key: "reviewer_id") var reviewerID: UUID?
    /// Set when the review was handed to somebody after it was requested.
    @OptionalField(key: "assigned_at") var assignedAt: Date?
    @Field(key: "summary") var summary: String
    @OptionalField(key: "decided_by") var decidedBy: UUID?
    @OptionalField(key: "decided_at") var decidedAt: Date?
    @OptionalField(key: "decision_note") var decisionNote: String?
    @OptionalField(key: "agent_job_id") var agentJobID: UUID?
    @Field(key: "version") var version: Int
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    /// Undo snapshot written when a person decides (nil for old rows and runner-backed reviews).
    @OptionalField(key: "undo_status") var undoStatus: String?
    @OptionalField(key: "undo_column_id") var undoColumnID: UUID?
    @OptionalField(key: "undo_task_version") var undoTaskVersion: Int?
    /// Offered variants as JSON text (`[ReviewVariantDTO]`, 2-4 entries); nil = a review without a choice.
    @OptionalField(key: "variants") var variantsJSON: String?
    /// Variant picked when the review was accepted; only set on `accepted` reviews with variants.
    @OptionalField(key: "chosen_variant_id") var chosenVariantID: String?
    /// Attachments to look at, as JSON text (`[UUID]`); nil = none named (card 4667F414).
    @OptionalField(key: "attachment_ids") var attachmentIDsJSON: String?
    /// As on a question: the requester says accepting can do no harm; only then may a swipe decide. NULL = no.
    @OptionalField(key: "harmless") var harmless: Bool?
    init() {}
    var properties: [any AnyProperty] {
        [
            _id, _taskID, _state, _requestedByType, _requestedByID, _requestedByLabel, _reviewerID, _assignedAt,
            _summary, _decidedBy, _decidedAt, _decisionNote, _agentJobID, _version, _createdAt, _undoStatus,
            _undoColumnID, _undoTaskVersion, _variantsJSON, _chosenVariantID, _attachmentIDsJSON, _harmless
        ]
    }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _taskID.output(from: output); try _state.output(from: output);
        try _requestedByType.output(from: output); try _requestedByID.output(from: output);
        try _requestedByLabel.output(from: output); try _reviewerID.output(from: output);
        try _assignedAt.output(from: output); try _summary.output(from: output); try _decidedBy.output(from: output);
        try _decidedAt.output(from: output); try _decisionNote.output(from: output);
        try _agentJobID.output(from: output); try _version.output(from: output); try _createdAt.output(from: output);
        try _undoStatus.output(from: output); try _undoColumnID.output(from: output);
        try _undoTaskVersion.output(from: output); try _variantsJSON.output(from: output);
        try _chosenVariantID.output(from: output); try _attachmentIDsJSON.output(from: output); try _harmless.output(from: output);
    }

    /// Asked for by this integration itself. Runner-backed reviews belong to their job and are nobody's "own".
    func isOwnRequest(of type: ActivityActorType, _ id: UUID) -> Bool {
        type == .integration && agentJobID == nil && requestedByType == .integration && requestedByID == id
    }
}

/// One option of a review with variants (card 1D9C8B0C). `attachmentID` points at an attachment (image) of the same task.
struct ReviewVariantDTO: Content, Equatable {
    let id: String
    let label: String
    let description: String?
    let attachmentID: UUID?
}

/// Request shape of a variant; `attachmentID` stays a string so that a malformed one is reported as
/// `invalid_variant_attachment` (422) instead of a generic decoding error.
struct ReviewVariantInput: Content {
    let id: String
    let label: String
    let description: String?
    let attachmentID: String?
}

extension TaskReview {
    var attachmentIDs: [UUID]? {
        get {
            guard let json = attachmentIDsJSON, let list = try? JSONDecoder().decode([UUID].self, from: Data(json.utf8)), !list.isEmpty else { return nil }
            return list
        }
        set {
            guard let newValue, !newValue.isEmpty, let data = try? JSONEncoder().encode(newValue) else { attachmentIDsJSON = nil; return }
            attachmentIDsJSON = String(decoding: data, as: UTF8.self)
        }
    }

    var variants: [ReviewVariantDTO]? {
        get {
            guard let json = variantsJSON, let list = try? JSONDecoder().decode([ReviewVariantDTO].self, from: Data(json.utf8)), !list.isEmpty else { return nil }
            return list
        }
        set {
            guard let newValue, !newValue.isEmpty, let data = try? JSONEncoder().encode(newValue) else { variantsJSON = nil; return }
            variantsJSON = String(decoding: data, as: UTF8.self)
        }
    }

    /// "Variante B gewählt: Label" for an accepted review with a choice; the one-letter id is shown upper case.
    var chosenVariantLine: String? {
        guard let chosenVariantID, let variant = variants?.first(where: { $0.id == chosenVariantID }) else { return nil }
        let name = chosenVariantID.count == 1 ? chosenVariantID.uppercased() : chosenVariantID
        return "Variante \(name) gewählt: \(variant.label)"
    }

    /// Text of the decision for activity views: the choice (if any) plus the note, else the note, else nil.
    var decisionText: String? {
        guard let line = chosenVariantLine else { return decisionNote }
        return decisionNote.map { "\(line) – \($0)" } ?? line
    }
}

/// Additive migration for the attachments of a review (card 4667F414): nullable, old rows name none.
struct AddReviewAttachments: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TaskReview.schema).field("attachment_ids", .sql(raw: "TEXT")).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskReview.schema).deleteField("attachment_ids").update()
    }
}

/// Additive: the harmless mark of questions and reviews and the recommended option (card 8D7100AF); old rows have neither.
struct AddDecisionMarks: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TaskQuestion.schema).field("harmless", .bool).update()
        try await db.schema(TaskQuestion.schema).field("recommendation", .sql(raw: "TEXT")).update()
        try await db.schema(TaskReview.schema).field("harmless", .bool).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskReview.schema).deleteField("harmless").update()
        try await db.schema(TaskQuestion.schema).deleteField("recommendation").update()
        try await db.schema(TaskQuestion.schema).deleteField("harmless").update()
    }
}

/// Additive migration for review variants (card 1D9C8B0C): both columns are nullable, old rows stay reviews without a choice.
/// Additive: the security alarm mark of a question.
struct AddQuestionAlarm: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TaskQuestion.schema).field("alarm", .bool).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskQuestion.schema).deleteField("alarm").update()
    }
}

struct AddReviewVariants: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TaskReview.schema).field("variants", .sql(raw: "TEXT")).update()
        try await db.schema(TaskReview.schema).field("chosen_variant_id", .string).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskReview.schema).deleteField("chosen_variant_id").update()
        try await db.schema(TaskReview.schema).deleteField("variants").update()
    }
}

/// Migration for the review undo window (ADR 0020): previous task state and the task version right after the decision.
struct AddReviewUndo: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TaskReview.schema).field("undo_status", .string).update()
        try await db.schema(TaskReview.schema).field("undo_column_id", .uuid).update()
        try await db.schema(TaskReview.schema).field("undo_task_version", .int).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskReview.schema).deleteField("undo_status").update()
        try await db.schema(TaskReview.schema).deleteField("undo_column_id").update()
        try await db.schema(TaskReview.schema).deleteField("undo_task_version").update()
    }
}

final class TaskProgressNote: Model, @unchecked Sendable {
    static let schema = "task_progress_notes"
    @ID(key: .id) var id: UUID?
    @Field(key: "task_id") var taskID: UUID
    @Field(key: "actor_type") var actorType: ActivityActorType
    @Field(key: "actor_id") var actorID: UUID
    @OptionalField(key: "actor_label") var actorLabel: String?
    @Field(key: "note") var note: String
    @OptionalField(key: "percent") var percent: Int?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    var properties: [any AnyProperty] { [_id, _taskID, _actorType, _actorID, _actorLabel, _note, _percent, _createdAt] }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _taskID.output(from: output); try _actorType.output(from: output);
        try _actorID.output(from: output); try _actorLabel.output(from: output); try _note.output(from: output);
        try _percent.output(from: output); try _createdAt.output(from: output);
    }
}

final class ProjectAgentBrief: Model, @unchecked Sendable {
    static let schema = "project_agent_briefs"
    @ID(custom: "id", generatedBy: .user) var id: UUID?
    @Field(key: "text") var text: String
    @Field(key: "version") var version: Int
    @OptionalField(key: "updated_by") var updatedBy: UUID?
    @Timestamp(key: "updated_at", on: .update) var updatedAt: Date?
    init() {}
    init(projectID: UUID) { id = projectID; text = ""; version = 0 }
}

final class BuildArtifact: Model, @unchecked Sendable {
    static let schema = "build_artifacts"
    @ID(key: .id) var id: UUID?
    @Field(key: "attachment_id") var attachmentID: UUID
    @Field(key: "task_id") var taskID: UUID
    @Field(key: "build_id") var buildID: String
    @OptionalField(key: "label") var label: String?
    @OptionalField(key: "platform") var platform: String?
    @Field(key: "created_by_type") var createdByType: ActivityActorType
    @Field(key: "created_by_id") var createdByID: UUID
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    /// building | succeeded | failed; nil = never reported.
    @OptionalField(key: "status") var status: String?
    /// Explicit commit hash (7-40 lowercase hex); nil = derive from buildID where it looks like one.
    @OptionalField(key: "commit") var commit: String?
    init() {}
    var properties: [any AnyProperty] {
        [
            _id, _attachmentID, _taskID, _buildID, _label, _platform, _createdByType, _createdByID, _createdAt,
            _status, _commit
        ]
    }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _attachmentID.output(from: output); try _taskID.output(from: output);
        try _buildID.output(from: output); try _label.output(from: output); try _platform.output(from: output);
        try _createdByType.output(from: output); try _createdByID.output(from: output);
        try _createdAt.output(from: output); try _status.output(from: output); try _commit.output(from: output);
    }
}

/// Additive: optional build status and commit. One ALTER per column (SQLite cannot add several at once).
struct AddBuildStatusCommit: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(BuildArtifact.schema).field("status", .string).update()
        try await db.schema(BuildArtifact.schema).field("commit", .string).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(BuildArtifact.schema).deleteField("commit").update()
        try await db.schema(BuildArtifact.schema).deleteField("status").update()
    }
}

/// Removes subtask links that cross a project boundary (children moved to another project before moves unlinked them).
/// Reads additionally ignore such links, so this only cleans up stored data.
struct ClearCrossProjectSubtaskLinks: AsyncMigration {
    func prepare(on db: any Database) async throws {
        let links = try await TaskWorkflow.query(on: db).filter(\.$parentTaskID != nil).all()
        guard !links.isEmpty else { return }
        var projectOf: [UUID: UUID] = [:]
        let ids = Array(Set(links.compactMap(\.id) + links.compactMap(\.parentTaskID)))
        var index = 0
        while index < ids.count {
            let chunk = Array(ids[index..<min(index + 400, ids.count)]); index += 400
            for task in try await TodoTask.query(on: db).field(\.$id).field(\.$projectID).filter(\.$id ~~ chunk).all() { projectOf[task.id!] = task.projectID }
        }
        for link in links {
            guard let id = link.id, let parent = link.parentTaskID else { continue }
            if projectOf[id] == nil || projectOf[id] != projectOf[parent] { link.parentTaskID = nil; try await link.save(on: db) }
        }
    }
    func revert(on db: any Database) async throws {}
}

/// Cards kept the words of a runner unmasked before ADR 0055; the originals stay with the run. Repeating it changes nothing.
/// Named fields only: columns of later migrations do not exist yet when a new database is set up. No save: the live
/// middleware reads fields that are not loaded here.
struct MaskRunnerTextsOnCards: AsyncMigration {
    func prepare(on db: any Database) async throws {
        for q in try await TaskQuestion.query(on: db).field(\.$id).field(\.$prompt).field(\.$options).field(\.$answer)
            .filter(\.$agentQuestionID != .null).all() {
            try await TaskQuestion.query(on: db).filter(\.$id == q.requireID())
                .set(\.$prompt, to: SecretFilter.redactLong(q.prompt)).set(\.$options, to: SecretFilter.redactOptions(q.options))
                .set(\.$answer, to: q.answer.map { SecretFilter.shown($0, in: q.options) }).update()
        }
        for r in try await TaskReview.query(on: db).field(\.$id).field(\.$summary).filter(\.$agentJobID != .null).all() {
            try await TaskReview.query(on: db).filter(\.$id == r.requireID()).set(\.$summary, to: SecretFilter.redactLong(r.summary)).update()
        }
    }
    func revert(on db: any Database) async throws {}
}

struct CreateCommandCenter: AsyncMigration {
    func prepare(on db: any Database) async throws {
        let text = DatabaseSchema.DataType.sql(raw: "TEXT")
        try await db.schema(TaskWorkflow.schema)
            .field("id", .uuid, .identifier(auto: false), .references("tasks", "id", onDelete: .cascade))
            .field("kind", .string, .required)
            .field("parent_task_id", .uuid, .references("tasks", "id", onDelete: .setNull))
            .field("blocked_reason", text)
            .field("claimed_by_type", .string).field("claimed_by_id", .uuid)
            .field("claimed_label", .string).field("claimed_at", .datetime)
            .create()
        try await db.schema(TaskQuestion.schema).id()
            .field("task_id", .uuid, .required, .references("tasks", "id", onDelete: .cascade))
            .field("asked_by_type", .string, .required).field("asked_by_id", .uuid, .required)
            .field("asked_by_label", .string)
            .field("prompt", text, .required).field("options", .json, .required)
            .field("blocking", .bool, .required).field("state", .string, .required)
            .field("answer", text).field("answered_by", .uuid).field("answered_via", .string)
            .field("answered_at", .datetime).field("agent_question_id", .uuid)
            .field("idempotency_key", .string).field("version", .int, .required)
            .field("created_at", .datetime)
            .unique(on: "task_id", "idempotency_key")
            .create()
        try await db.schema(TaskReview.schema).id()
            .field("task_id", .uuid, .required, .references("tasks", "id", onDelete: .cascade))
            .field("state", .string, .required)
            .field("requested_by_type", .string, .required).field("requested_by_id", .uuid, .required)
            .field("requested_by_label", .string).field("reviewer_id", .uuid)
            .field("summary", text, .required)
            .field("decided_by", .uuid).field("decided_at", .datetime).field("decision_note", text)
            .field("agent_job_id", .uuid).field("version", .int, .required).field("created_at", .datetime)
            .create()
        try await db.schema(TaskProgressNote.schema).id()
            .field("task_id", .uuid, .required, .references("tasks", "id", onDelete: .cascade))
            .field("actor_type", .string, .required).field("actor_id", .uuid, .required)
            .field("actor_label", .string).field("note", text, .required).field("percent", .int)
            .field("created_at", .datetime)
            .create()
        try await db.schema(ProjectAgentBrief.schema)
            .field("id", .uuid, .identifier(auto: false), .references("projects", "id", onDelete: .cascade))
            .field("text", .sql(raw: "MEDIUMTEXT"), .required).field("version", .int, .required)
            .field("updated_by", .uuid).field("updated_at", .datetime)
            .create()
        try await db.schema(BuildArtifact.schema).id()
            .field("attachment_id", .uuid, .required).field("task_id", .uuid, .required, .references("tasks", "id", onDelete: .cascade))
            .field("build_id", .string, .required).field("label", .string).field("platform", .string)
            .field("created_by_type", .string, .required).field("created_by_id", .uuid, .required)
            .field("created_at", .datetime)
            .unique(on: "attachment_id")
            .create()
    }
    func revert(on db: any Database) async throws {
        for table in [BuildArtifact.schema, ProjectAgentBrief.schema, TaskProgressNote.schema, TaskReview.schema, TaskQuestion.schema, TaskWorkflow.schema] {
            try await db.schema(table).delete()
        }
    }
}

// MARK: - DTOs

struct QuestionDTO: Content {
    let id: UUID
    let taskID: UUID
    var taskTitle: String?
    var projectID: UUID?
    var projectName: String?
    let askedByType: ActivityActorType
    let askedByID: UUID
    let askedByLabel: String?
    var askedByName: String?
    let prompt: String
    let options: [String]
    let blocking: Bool
    let state: String
    let answer: String?
    let answeredBy: UUID?
    let answeredVia: String?
    let answeredAt: Date?
    let createdAt: Date?
    /// Set when the question belongs to a runner job (mirror of `agent_questions`).
    let agentQuestionID: UUID?
    let version: Int
    /// The person the question is for (ADR 0043); omitted when nobody is named.
    let assigneeID: UUID?
    /// Display name of `assigneeID` while that account sees the project; set for the REST answers (see `AssigneeNames`).
    var assigneeName: String? = nil
    /// Security alarm (card 6B3F41C9).
    let alarm: Bool
    init(_ q: TaskQuestion) throws {
        alarm = q.alarm ?? false
        assigneeID = q.assigneeID
        id = try q.requireID(); taskID = q.taskID; askedByType = q.askedByType; askedByID = q.askedByID
        askedByLabel = q.askedByLabel; prompt = q.prompt; options = q.options; blocking = q.blocking; state = q.state
        answer = q.answer; answeredBy = q.answeredBy; answeredVia = q.answeredVia; answeredAt = q.answeredAt
        createdAt = q.createdAt; agentQuestionID = q.agentQuestionID; version = q.version
    }
}

struct ReviewDTO: Content {
    let id: UUID
    let taskID: UUID
    var taskTitle: String?
    var projectID: UUID?
    var projectName: String?
    let state: String
    let requestedByType: ActivityActorType
    let requestedByID: UUID
    let requestedByLabel: String?
    let reviewerID: UUID?
    /// Same person as `reviewerID`, under the name all assignable objects share (ADR 0043).
    let assigneeID: UUID?
    var assigneeName: String? = nil
    let summary: String
    let decidedBy: UUID?
    let decidedAt: Date?
    let decisionNote: String?
    let agentJobID: UUID?
    let createdAt: Date?
    let version: Int
    /// End of the undo window for a fresh person decision; nil when not undoable by time or kind.
    let undoUntil: Date?
    /// Derived, only set by review lists: a comment of the mandated brain connection hangs on this review (see `ReviewBrain`, ADR 0032).
    var brainRecommended: Bool? = nil
    /// Offered variants (2-4); absent for a review without a choice.
    let variants: [ReviewVariantDTO]?
    /// Variant picked on acceptance; absent otherwise.
    let chosenVariantID: String?
    /// Attachments the person is asked to look at; absent if none were named.
    let attachmentIDs: [UUID]?
    init(_ r: TaskReview) throws {
        attachmentIDs = r.attachmentIDs
        variants = r.variants; chosenVariantID = r.chosenVariantID
        id = try r.requireID(); taskID = r.taskID; state = r.state; requestedByType = r.requestedByType
        requestedByID = r.requestedByID; requestedByLabel = r.requestedByLabel; reviewerID = r.reviewerID; assigneeID = r.reviewerID
        summary = r.summary; decidedBy = r.decidedBy; decidedAt = r.decidedAt; decisionNote = r.decisionNote
        agentJobID = r.agentJobID; createdAt = r.createdAt; version = r.version
        if r.state != "pending", r.agentJobID == nil, r.undoStatus != nil || r.undoTaskVersion != nil, let at = r.decidedAt {
            let until = at.addingTimeInterval(WorkflowLimits.reviewUndoWindow)
            undoUntil = until > Date() ? until : nil
        } else { undoUntil = nil }
    }
}

struct ProgressNoteDTO: Content {
    let id: UUID
    let taskID: UUID
    let actorType: ActivityActorType
    let actorID: UUID
    let actorLabel: String?
    let note: String
    let percent: Int?
    let createdAt: Date?
    init(_ n: TaskProgressNote) throws {
        id = try n.requireID(); taskID = n.taskID; actorType = n.actorType; actorID = n.actorID
        actorLabel = n.actorLabel; note = n.note; percent = n.percent; createdAt = n.createdAt
    }
}

struct BuildArtifactDTO: Content {
    let id: UUID
    let attachmentID: UUID
    let taskID: UUID
    let buildID: String
    let label: String?
    let platform: String?
    let filename: String
    let mediaType: String
    let size: Int
    /// Authenticated image endpoint (session cookie / bearer), valid for images only.
    let previewURL: String
    let createdAt: Date?
    /// building | succeeded | failed; absent when never reported.
    let status: String?
    /// Explicit commit, else the buildID when it looks like a commit hash; absent otherwise.
    let commit: String?
}

struct AgentBriefDTO: Content {
    let projectID: UUID
    let text: String
    /// 0 = never written.
    let version: Int
    let updatedAt: Date?
}

struct ProgressDTO: Content {
    /// 0...100
    let percent: Int
    /// `status` | `subtasks` | `criteria` | `agent` | `none`
    let source: String
    let subtasksDone: Int
    let subtasksTotal: Int
    let criteriaDone: Int
    let criteriaTotal: Int
}

struct WorkflowDTO: Content {
    let taskID: UUID
    let kind: String
    let isFeature: Bool
    let parentTaskID: UUID?
    let blockedReason: String?
    let claimedByType: String?
    let claimedByID: UUID?
    let claimedLabel: String?
    let claimedAt: Date?
    /// True for an in-progress claim without a sign of life for more than 24 hours (flag only, never released automatically).
    var orphaned: Bool = false
    /// Newest sign of life (progress, comment, activity, runner event, claim time); only set while the task is claimed.
    var lastSignOfLifeAt: Date? = nil
}

struct TaskContextDTO: Content {
    var task: TaskDTO
    let projectID: UUID
    let workflow: WorkflowDTO
    let progress: ProgressDTO
    let progressNotes: [ProgressNoteDTO]
    let criteria: [CriterionDTO]
    var subtasks: [TaskDTO]
    let comments: [CommentDTO]
    var questions: [QuestionDTO]
    var review: ReviewDTO?
    let builds: [BuildArtifactDTO]
}

// MARK: - Requests

struct ClaimTaskRequest: Content { let agentName: String?; let takeOver: Bool? }
struct ProgressRequest: Content { let note: String; let percent: Int? }
struct AskQuestionRequest: Content {
    let prompt: String
    let options: [String]?
    let blocking: Bool?
    let agentName: String?
    let idempotencyKey: String?
    /// The one person the question is for; must be able to answer in the project.
    var assigneeID: UUID? = nil
    /// Security alarm: marked in the app; time-sensitive on the phone only from the recipient's own connection.
    var alarm: Bool? = nil
    /// Nothing can go wrong with any answer: the person may answer with a swipe. Omitted = tap only.
    var harmless: Bool? = nil
    /// The recommended option, one of `options`.
    var recommendation: String? = nil
}
/// `freeText: true` answers a question that has options with the person's own text (additive; omitted = one of the options).
struct AnswerQuestionRequest: Content { let answer: String; let freeText: Bool? }
struct RequestReviewRequest: Content {
    let summary: String
    let reviewerID: UUID?
    let agentName: String?
    /// Optional 2-4 variants to choose from (card 1D9C8B0C).
    var variants: [ReviewVariantInput]? = nil
    /// Optional attachments of this task that the person is to look at (card 4667F414); strings, so a malformed one gets its own code.
    var attachmentIDs: [String]? = nil
    /// The one person who is to decide; same field as `reviewerID` (ADR 0043).
    var assigneeID: UUID? = nil
    /// Accepting can do no harm: the person may decide with a swipe. Omitted = tap only; asking again must say it again.
    var harmless: Bool? = nil
}
struct ReviewDecisionRequest: Content {
    let decision: String
    let note: String?
    /// Required when accepting a review with variants; refused otherwise.
    var variantID: String? = nil
}
struct ReviewBatchRequest: Content {
    struct Item: Content { let reviewID: String }
    let decisions: [Item]
    let decision: String
    let note: String?
}
struct StructureRequest: Content {
    let kind: String?
    /// `null` removes the parent; absent leaves it unchanged.
    let parentTaskID: UUID??
    /// `null`/empty clears; absent leaves unchanged.
    let blockedReason: String??
    init(kind: String?, parentTaskID: UUID??, blockedReason: String??) {
        self.kind = kind; self.parentTaskID = parentTaskID; self.blockedReason = blockedReason
    }
    private enum CodingKeys: String, CodingKey { case kind, parentTaskID, blockedReason }
    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        kind = try c.decodeIfPresent(String.self, forKey: .kind)
        parentTaskID = c.contains(.parentTaskID) ? .some(try c.decodeIfPresent(UUID.self, forKey: .parentTaskID)) : nil
        blockedReason = c.contains(.blockedReason) ? .some(try c.decodeIfPresent(String.self, forKey: .blockedReason)) : nil
    }
}
struct AgentBriefRequest: Content { let text: String; let version: Int }
struct RegisterBuildRequest: Content {
    let attachmentID: UUID
    let buildID: String
    let label: String?
    let platform: String?
    let status: String?
    let commit: String?
    init(attachmentID: UUID, buildID: String, label: String? = nil, platform: String? = nil, status: String? = nil, commit: String? = nil) {
        self.attachmentID = attachmentID; self.buildID = buildID; self.label = label; self.platform = platform
        self.status = status; self.commit = commit
    }
}
