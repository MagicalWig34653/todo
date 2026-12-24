import Fluent
import Vapor

// MARK: - Scope

/// Projects an aggregate may look at: visible to the user, inside the OAuth grant (if any), optionally narrowed to
/// one project and its visible sub-projects.
struct CommandCenterScope: Sendable {
    let projects: [UUID: Project]
    var projectIDs: [UUID] { Array(projects.keys) }

    static func resolve(user: User, db: any Database, projectID: UUID?, includeSubprojects: Bool, allowed: Set<UUID>?) async throws -> CommandCenterScope {
        var visible = try await ProjectAccess(user: user, db: db).visibleProjects()
        if let allowed { visible = visible.filter { allowed.contains($0.id ?? UUID()) } }
        let byID = Dictionary(uniqueKeysWithValues: try visible.map { (try $0.requireID(), $0) })
        guard let projectID else { return CommandCenterScope(projects: byID) }
        guard let root = byID[projectID] else { throw Abort(.notFound) }
        guard includeSubprojects else { return CommandCenterScope(projects: [projectID: root]) }
        var included: Set<UUID> = [projectID]
        var changed = true
        while changed {
            changed = false
            for (id, project) in byID where !included.contains(id) {
                if let parent = project.parentID, included.contains(parent) { included.insert(id); changed = true }
            }
        }
        return CommandCenterScope(projects: byID.filter { included.contains($0.key) })
    }
}

// MARK: - DTOs

struct LaneInfo {
    static let order: [(key: String, title: String)] = [
        ("running", "Läuft"), ("question", "Frage offen"), ("review", "Review fällig"),
        ("ready", "Bereit"), ("blocked", "Blockiert"), ("done", "Erledigt kürzlich"),
    ]
    static let keys = Set(order.map(\.key))
}

struct QuestionBrief: Content {
    let id: UUID
    let prompt: String
    let options: [String]
    let blocking: Bool
    let askedByType: ActivityActorType
    let askedByLabel: String?
    let createdAt: Date?
    /// The person named on the question (ADR 0043); the name only while that account sees the project.
    let assigneeID: UUID?
    let assigneeName: String?
}

struct ReviewBrief: Content {
    let id: UUID
    let summary: String
    let requestedByType: ActivityActorType
    let requestedByLabel: String?
    let reviewerID: UUID?
    let agentJobID: UUID?
    let createdAt: Date?
    /// Offered variants of a review with a choice (absent otherwise).
    var variants: [ReviewVariantDTO]? = nil
    /// Attachments to look at (absent if none were named).
    var attachmentIDs: [UUID]? = nil
    /// Same person as `reviewerID`.
    var assigneeID: UUID? = nil
    var assigneeName: String? = nil
}

struct CardTask: Content {
    let id: UUID
    let title: String
    let status: String
    let version: Int
    let columnID: UUID?
    let columnName: String?
    let createdAt: Date?
    let updatedAt: Date?
    /// Channel the card was created through (ADR 0046), omitted when unknown.
    let createdVia: String?
    let createdViaName: String?
}

struct CardProject: Content {
    let id: UUID
    let name: String
    let color: String?
    let parentID: UUID?
}

struct CardAgent: Content {
    let claimedLabel: String?
    let claimedAt: Date?
    let jobID: UUID?
    let jobState: String?
    let jobProgress: String?
    let runID: UUID?
    let checkpointNextStep: String?
}

struct CardUpdate: Content {
    /// `note` | `checkpoint` | `job_progress`
    let kind: String
    let text: String
    let at: Date?
    let actorLabel: String?
}

struct SubtaskBrief: Content {
    let id: UUID
    let title: String
    let status: String
    let lane: String
    let progressPercent: Int
    var orphaned: Bool = false
}

struct CommandCard: Content {
    let task: CardTask
    let project: CardProject
    let kind: String
    let isFeature: Bool
    let parentTaskID: UUID?
    let lane: String
    let progress: ProgressDTO
    let agent: CardAgent?
    let openQuestionCount: Int
    let questions: [QuestionBrief]
    let pendingReview: ReviewBrief?
    let blockedReason: String?
    let blockedBy: [UUID]
    let latestUpdate: CardUpdate?
    let builds: [BuildArtifactDTO]
    let buildCount: Int
    let dueDate: Date?
    let nextDue: Date?
    let priority: Int
    let subtasks: [SubtaskBrief]
    /// Own or subtask claim in progress without a sign of life for more than 24 hours (flag only).
    var orphaned: Bool = false
    var lastSignOfLifeAt: Date? = nil
    /// True while the card (or one of its subtasks) has a plan that waits for approval in a project with an approval step that notifies; absent otherwise.
    var planWaiting: Bool? = nil
}

struct LaneDTO: Content {
    let key: String
    let title: String
    /// Total cards in the lane before `laneLimit` truncation.
    let count: Int
    let truncated: Bool
    let cards: [CommandCard]
}

struct SummaryDTO: Content {
    let running: Int
    let question: Int
    let review: Int
    let ready: Int
    let blocked: Int
    let done: Int
    let backlog: Int
    let overdue: Int
    let openQuestions: Int
    let pendingReviews: Int
    let features: Int
    let activeAgents: Int
    /// Bound projects whose last repository sync is older than their threshold or missing (ADR 0018).
    let staleProjects: Int
    /// Numbers of the start page; only filled when the request asks for them (`dashboard=true`).
    var dashboard: DashboardSummary? = nil
    /// Pending confirmation requests of agents (ADR 0026); account scope of the signed-in user only, otherwise 0.
    var pendingConfirmations: Int = 0
    /// Open notices of connections that asked for a project outside their grant (ADR 0028); same scope rule as above.
    var pendingAccessRequests: Int = 0
    /// Open role requests of people in projects this account manages (card Chat 10a, R1); same scope rule as above.
    var pendingRoleRequests: Int = 0
    /// Open requests for the assistant (Chat 10b); only administrators decide them, 0 for everybody else.
    var pendingAssistantRequests: Int = 0
    /// Readable in-progress tasks (incl. subtasks) whose claim has had no sign of life for more than 24 hours.
    var orphanedClaims: Int = 0
    /// Plans waiting for approval in the scope (pipeline stage 2; same rule as `CommandCard.planWaiting`).
    var plansWaiting: Int = 0
    /// Of `openQuestions`, `pendingReviews` and `plansWaiting`: those that concern the account (named for it or for
    /// nobody), the same rule as the push badge.
    var concerningQuestions: Int = 0
    var concerningReviews: Int = 0
    var concerningPlans: Int = 0
    /// `concerningQuestions` and `concerningReviews` per project, `blocking` = blocking questions among them (card 24F7DABC,
    /// sidebar marks). Only for a person's own request (REST/PWA), absent for connections (MCP).
    var concerningByProject: [ProjectAttentionDTO]? = nil
    /// Card 6F74579B: deploy plans of the scope that wait for this person's approval (deploy right only). Same rule as
    /// `concerningByProject`: a person's own request, never a connection.
    var waitingDeploys: [WaitingDeployDTO]? = nil
}

struct ProjectAttentionDTO: Content, Equatable {
    let projectID: UUID
    var questions: Int = 0
    var reviews: Int = 0
    var blocking: Int = 0
}

struct UpdateItem: Content {
    let id: UUID
    let taskID: UUID
    let taskTitle: String
    let projectID: UUID
    let projectName: String
    let kind: String
    let actorType: ActivityActorType
    let actorID: UUID
    var actorName: String?
    let subjectID: UUID?
    /// Resolved note / question / answer / review summary / build label; absent for plain state changes.
    var text: String?
    let createdAt: Date?
}

struct BuildGroup: Content {
    let buildID: String
    let label: String?
    let platform: String?
    let taskIDs: [UUID]
    let createdAt: Date?
    let items: [BuildArtifactDTO]
}

struct CommandCenterResponse: Content {
    let generatedAt: Date
    let scope: String
    let projectID: UUID?
    let view: String
    let summary: SummaryDTO
    /// Kanban view only.
    let lanes: [LaneDTO]?
    /// List view only: flat, filtered, sorted, paged.
    let items: [CommandCard]?
    let total: Int?
    let updates: [UpdateItem]
    let builds: [BuildGroup]
    /// Repository sync state per project of the scope (ADR 0018).
    let projects: [ProjectSyncEntry]
}

struct CommandCenterQuery: Sendable {
    var projectID: UUID?
    var includeSubprojects = true
    var view = "kanban"
    var doneWithinDays = 7
    var laneLimit = 50
    var updatesLimit = 20
    var lanes: Set<String>? = nil
    var kind: String? = nil
    var hasQuestion: Bool? = nil
    var orphaned: Bool? = nil
    var includeSubtasks = false
    var sort = "attention"
    var limit = 50
    var offset = 0
    var dashboard = false
    var timeZone = TimeZone(identifier: "UTC")!

    init(projectID: UUID? = nil) { self.projectID = projectID }

    /// Parses query-string style values; `scope=project` requires a project.
    init(scope: String?, projectID: String?, raw: [String: String]) throws {
        let scope = scope ?? (projectID == nil ? "account" : "project")
        guard ["account", "project"].contains(scope) else { throw Abort(.badRequest, reason: "invalid_scope") }
        if let projectID {
            guard let id = UUID(uuidString: projectID) else { throw Abort(.badRequest, reason: "invalid_project") }
            self.projectID = id
        }
        if scope == "project", self.projectID == nil { throw Abort(.badRequest, reason: "project_required") }
        if scope == "account", self.projectID != nil { throw Abort(.badRequest, reason: "invalid_scope") }
        func bool(_ key: String) throws -> Bool? {
            guard let v = raw[key] else { return nil }
            guard v == "true" || v == "false" else { throw Abort(.badRequest, reason: "invalid_\(key)") }
            return v == "true"
        }
        func int(_ key: String, _ range: ClosedRange<Int>) throws -> Int? {
            guard let v = raw[key] else { return nil }
            guard let n = Int(v), range.contains(n) else { throw Abort(.badRequest, reason: "invalid_\(key)") }
            return n
        }
        includeSubprojects = try bool("includeSubprojects") ?? true
        if let view = raw["view"] { guard ["kanban", "list"].contains(view) else { throw Abort(.badRequest, reason: "invalid_view") }; self.view = view }
        doneWithinDays = try int("doneWithinDays", 1...365) ?? 7
        laneLimit = try int("laneLimit", 1...200) ?? 50
        updatesLimit = try int("updatesLimit", 0...50) ?? 20
        limit = try int("limit", 1...200) ?? 50
        offset = try int("offset", 0...1_000_000) ?? 0
        includeSubtasks = try bool("includeSubtasks") ?? false
        dashboard = try bool("dashboard") ?? false
        if let name = raw["timeZone"] {
            guard let zone = TimeZone(identifier: name) else { throw Abort(.badRequest, reason: "invalid_time_zone") }
            timeZone = zone
        }
        hasQuestion = try bool("hasQuestion")
        orphaned = try bool("orphaned")
        if let lane = raw["lane"] {
            let set = Set(lane.split(separator: ",").map(String.init))
            guard !set.isEmpty, set.isSubset(of: LaneInfo.keys) else { throw Abort(.badRequest, reason: "invalid_lane") }
            lanes = set
        }
        if let kind = raw["kind"] { guard ["task", "feature"].contains(kind) else { throw Abort(.badRequest, reason: "invalid_kind") }; self.kind = kind }
        if let sort = raw["sort"] { guard ["attention", "updated", "due", "progress", "title"].contains(sort) else { throw Abort(.badRequest, reason: "invalid_sort") }; self.sort = sort }
    }
}

// MARK: - Service

struct CommandCenterService: Sendable {
    let user: User
    let db: any Database
    var allowedProjects: Set<UUID>? = nil
    /// Injectable clock (tests).
    var clock: @Sendable () -> Date = { Date() }

    static let updateKinds = [
        "progress.posted", "question.asked", "question.answered", "question.withdrawn", "review.requested",
        "review.accepted", "review.changes_requested", "build.added", "build.status_changed", "task.claimed", "task.released", "task.blocked",
        "agent.released", "agent.claimed", "agent.question", "agent.answered", "agent.resume", "agent.submit",
        "agent.stop", "agent.fail", "agent.accept", "agent.request_changes", "plan.written", "plan.approved", "plan.changes_requested",
    ]

    private static let urgency = ["question": 0, "review": 1, "running": 2, "blocked": 3, "ready": 4]

    /// Runs `fetch` over id chunks (keeps IN lists below database limits). The chunk is large enough that the number
    /// of queries does not grow with the number of cards.
    private func batched<M>(_ ids: [UUID], _ fetch: ([UUID]) async throws -> [M]) async throws -> [M] {
        var result: [M] = []
        var index = 0
        while index < ids.count {
            let end = min(index + 5000, ids.count)
            result += try await fetch(Array(ids[index..<end]))
            index = end
        }
        return result
    }

    private struct TaskState {
        var lane: String
        var role: ColumnRole?
        var questions: [TaskQuestion] = []
        var review: TaskReview?
        var blockedBy: [UUID] = []
        var wf: TaskWorkflow?
        var latestNote: TaskProgressNote?
        var criteria: [AcceptanceCriterion] = []
    }

    func build(_ q: CommandCenterQuery) async throws -> CommandCenterResponse {
        let now = clock()
        let scope = try await CommandCenterScope.resolve(user: user, db: db, projectID: q.projectID,
            includeSubprojects: q.includeSubprojects, allowed: allowedProjects)
        let projectIDs = scope.projectIDs
        let cutoff = now.addingTimeInterval(-Double(q.doneWithinDays) * 86_400)

        // Tasks: everything not done, plus recently finished ones.
        var loaded: [TodoTask] = projectIDs.isEmpty ? [] : try await TodoTask.query(on: db).filter(\.$projectID ~~ projectIDs)
            .group(.or) { or in
                or.filter(\.$status != "done")
                or.filter(\.$updatedAt >= cutoff)
            }.allOffEventLoop()
        var workflows: [UUID: TaskWorkflow] = [:]
        for wf in try await batched(loaded.map { $0.id! }, { try await TaskWorkflow.query(on: db).filter(\.$id ~~ $0).allOffEventLoop() }) {
            workflows[wf.id!] = wf
        }
        // Parents of loaded subtasks must be present even if they finished long ago.
        let missingParents = Set(workflows.values.compactMap(\.parentTaskID)).subtracting(loaded.map { $0.id! })
        if !missingParents.isEmpty {
            let parents = try await batched(Array(missingParents), { try await TodoTask.query(on: db).filter(\.$id ~~ $0).filter(\.$projectID ~~ projectIDs).allOffEventLoop() })
            loaded += parents
            for wf in try await batched(parents.map { $0.id! }, { try await TaskWorkflow.query(on: db).filter(\.$id ~~ $0).allOffEventLoop() }) { workflows[wf.id!] = wf }
        }
        let byID = Dictionary(uniqueKeysWithValues: loaded.map { ($0.id!, $0) })
        // All children of loaded features (including long finished ones) for progress.
        var childrenOf: [UUID: [TodoTask]] = [:]
        let linked = try await batched(Array(byID.keys), { try await TaskWorkflow.query(on: db).filter(\.$parentTaskID ~~ $0).allOffEventLoop() })
        let childIDs = linked.compactMap(\.id)
        let allChildTasks = try await batched(childIDs, { try await TodoTask.query(on: db).filter(\.$id ~~ $0).allOffEventLoop() })
        for wf in linked { workflows[wf.id!] = workflows[wf.id!] ?? wf }
        // The link alone is not trusted: a child only counts under a parent in the same project. Cross-project links
        // (legacy data) are dropped in memory, so such a child neither shows under the parent nor leaks its data.
        let taskProject = Dictionary((loaded + allChildTasks).map { ($0.id!, $0.projectID) }, uniquingKeysWith: { first, _ in first })
        for wf in workflows.values {
            if let parent = wf.parentTaskID, let own = taskProject[wf.id!], let parentProject = taskProject[parent], own != parentProject {
                wf.parentTaskID = nil
            }
        }
        let childTasks = allChildTasks.filter { workflows[$0.id!]?.parentTaskID != nil }
        for child in childTasks { if let parent = workflows[child.id!]?.parentTaskID { childrenOf[parent, default: []].append(child) } }
        for key in Array(childrenOf.keys) { childrenOf[key]?.sort { ($0.createdAt ?? .distantPast, $0.id!.uuidString) < ($1.createdAt ?? .distantPast, $1.id!.uuidString) } }
        let allTaskIDs = Array(Set(byID.keys).union(childTasks.compactMap(\.id)))

        // One counting rule with the lists (card 8250F06C): every open question and pending review of the scope, also on
        // cards finished before the done window. Those are counted but do not become cards again.
        let questions = projectIDs.isEmpty ? [] : try await TaskQuestion.query(on: db).join(TodoTask.self, on: \TaskQuestion.$taskID == \TodoTask.$id)
            .filter(TodoTask.self, \.$projectID ~~ projectIDs).filter(\.$state == "open").sort(\.$createdAt).all()
        let reviews = projectIDs.isEmpty ? [] : try await TaskReview.query(on: db).join(TodoTask.self, on: \TaskReview.$taskID == \TodoTask.$id)
            .filter(TodoTask.self, \.$projectID ~~ projectIDs).filter(\.$state == "pending").sort(\.$createdAt).all()
        let requestTasks = try questions.map { try $0.joined(TodoTask.self) } + reviews.map { try $0.joined(TodoTask.self) }
        let waitingPlans = try await PipelineSettingsStore.waitingPlans(taskIDs: allTaskIDs, projectOf: taskProject, on: db)
        let planWaitingIDs = Set(waitingPlans.map(\.taskID))
        let noteCutoff = now.addingTimeInterval(-30 * 86_400)
        // Only the newest note per task is shown, so only that row is read (agents post many notes; `perf_notes_task` serves the subquery).
        let notes = try await batched(allTaskIDs, { try await TaskProgressNote.query(on: db).filter(\.$taskID ~~ $0).filter(\.$createdAt >= noteCutoff)
            .filter(.sql(embed: "task_progress_notes.id = (SELECT n2.id FROM task_progress_notes n2 WHERE n2.task_id = task_progress_notes.task_id ORDER BY n2.created_at DESC, n2.id DESC LIMIT 1)"))
            .sort(\.$createdAt, .descending).sort(\.$id, .descending).allOffEventLoop() })
        let criteria = try await batched(Array(byID.keys), { try await AcceptanceCriterion.query(on: db).filter(\.$taskID ~~ $0).allOffEventLoop() })
        let planning = Dictionary(uniqueKeysWithValues: try await batched(allTaskIDs, { try await TaskPlanning.query(on: db).filter(\.$id ~~ $0).allOffEventLoop() }).map { ($0.id!, $0) })
        let deps = try await batched(Array(byID.keys), { try await PlanningDependency.query(on: db).filter(\.$taskID ~~ $0).allOffEventLoop() })
        let prerequisiteStatus = Dictionary(uniqueKeysWithValues: try await batched(Array(Set(deps.map(\.prerequisiteID))),
            { try await TodoTask.query(on: db).filter(\.$id ~~ $0).allOffEventLoop() }).map { ($0.id!, $0.status) })
        let columns = projectIDs.isEmpty ? [] : try await ProjectColumn.query(on: db).filter(\.$projectID ~~ projectIDs).allOffEventLoop()
        let columnByID = Dictionary(uniqueKeysWithValues: columns.map { ($0.id!, $0) })
        let builds = try await WorkflowService.builds(of: allTaskIDs, on: db)

        // Runner jobs: visible to the project owner only (like GET /v1/agents/jobs/:id).
        let ownedProjects = scope.projects.filter { $0.value.ownerID == user.id }.map(\.key)
        var activeJob: [UUID: AgentJob] = [:]
        var activeRun: [UUID: AgentRun] = [:]
        var checkpoint: [UUID: AgentCheckpoint] = [:]
        if !ownedProjects.isEmpty {
            let active = ["queued", "claimed", "running", "waiting_for_answer", "awaiting_review"]
            let jobs = try await batched(Array(byID.keys), { try await AgentJob.query(on: db).filter(\.$taskID ~~ $0).filter(\.$projectID ~~ ownedProjects).filter(\.$state ~~ active).all() })
            for job in jobs { activeJob[job.taskID] = job }
            let runs = try await batched(jobs.map { $0.id! }, { try await AgentRun.query(on: db).filter(\.$jobID ~~ $0).filter(\.$endedAt == .null).all() })
            for run in runs { activeRun[run.jobID] = run }
            for cp in try await batched(runs.map { $0.id! }, { try await AgentCheckpoint.query(on: db).filter(\.$runID ~~ $0).all() }) { checkpoint[cp.runID] = cp }
        }

        // Per-task state.
        var states: [UUID: TaskState] = [:]
        for task in loaded + childTasks.filter({ byID[$0.id!] == nil }) {
            let id = task.id!
            let role = task.columnID.flatMap { columnByID[$0] }.flatMap(ColumnRole.of)
            states[id] = TaskState(lane: "ready", role: role, wf: workflows[id])
        }
        // Orphaned claims: only in-progress tasks with a claim need the (batched) sign-of-life lookup.
        let claimed = (loaded + childTasks.filter { byID[$0.id!] == nil }).filter { $0.status == "in_progress" && workflows[$0.id!]?.claimedByID != nil }
        let signOfLife = try await ClaimLiveness.lastSignOfLife(claims: Dictionary(claimed.map { ($0.id!, workflows[$0.id!]?.claimedAt) }, uniquingKeysWith: { first, _ in first }), on: db)
        let orphanedIDs = Set(claimed.map { $0.id! }.filter { ClaimLiveness.isOrphaned(status: "in_progress", hasClaim: true, lastSignOfLife: signOfLife[$0], now: now) })
        for q in questions { states[q.taskID]?.questions.append(q) }
        for r in reviews where states[r.taskID]?.review == nil { states[r.taskID]?.review = r }
        for n in notes where states[n.taskID]?.latestNote == nil { states[n.taskID]?.latestNote = n }
        for c in criteria { states[c.taskID]?.criteria.append(c) }
        for dep in deps where (prerequisiteStatus[dep.prerequisiteID] ?? "done") != "done" { states[dep.taskID]?.blockedBy.append(dep.prerequisiteID) }
        func ownLane(_ task: TodoTask, _ s: TaskState) -> String {
            let id = task.id!
            if task.status == "done" { return "done" }
            if !s.questions.isEmpty { return "question" }
            if s.review != nil || task.status == "in_review" || s.role == .review { return "review" }
            if s.wf?.blockedReason != nil || !s.blockedBy.isEmpty { return "blocked" }
            if task.status == "in_progress" || s.wf?.claimedByID != nil || activeRun[activeJob[id]?.id ?? UUID()] != nil || s.role == .working { return "running" }
            if s.role == .backlog { return "backlog" }
            return "ready"
        }
        for task in loaded + childTasks.filter({ byID[$0.id!] == nil }) { if let st = states[task.id!] { states[task.id!]?.lane = ownLane(task, st) } }

        // Cards for top-level tasks (no parent); subtasks nested.
        var progressByTask: [UUID: ProgressDTO] = [:]
        func progress(_ task: TodoTask) -> ProgressDTO {
            let id = task.id!
            if let p = progressByTask[id] { return p }
            let s = states[id]
            let p = ProgressCalc.compute(task: task, children: childrenOf[id] ?? [], criteria: s?.criteria ?? [], latestPercent: s?.latestNote?.percent)
            progressByTask[id] = p; return p
        }
        func effectiveLane(_ task: TodoTask) -> String {
            let id = task.id!, own = states[id]?.lane ?? "ready"
            guard let kids = childrenOf[id], !kids.isEmpty, own != "done" else { return own }
            let candidates = ([own] + kids.filter { $0.status != "done" }.map { states[$0.id!]?.lane ?? "ready" }).filter { $0 != "backlog" && $0 != "done" }
            if let best = candidates.min(by: { (Self.urgency[$0] ?? 9) < (Self.urgency[$1] ?? 9) }) { return best }
            return own == "backlog" ? (kids.allSatisfy { $0.status == "done" } ? "ready" : "backlog") : own
        }
        // Responsibility (ADR 0043): one resolver for the whole answer, so each account and project is read once.
        let resolver = ResponsibilityResolver(db: db)
        let me = try user.requireID()
        let tasksByID = Dictionary((loaded + childTasks + requestTasks).map { ($0.id!, $0) }, uniquingKeysWith: { first, _ in first })
        let responsibleTaskIDs = questions.map(\.taskID) + reviews.map(\.taskID) + waitingPlans.map(\.taskID)
        try await resolver.load(projects: Set(responsibleTaskIDs.compactMap { tasksByID[$0]?.projectID }))
        var questionNames: [UUID: String] = [:]
        var reviewNames: [UUID: String] = [:]
        var concerningQuestions = 0, concerningReviews = 0
        var concerningPlanTasks = Set<UUID>()
        var attention: [UUID: ProjectAttentionDTO] = [:]
        for q in questions {
            guard let task = tasksByID[q.taskID] else { continue }
            questionNames[try q.requireID()] = try await resolver.visibleName(of: q.assigneeID, projectID: task.projectID)
            if try await resolver.concerns(resolver.audience(of: q, task: task), userID: me, projectID: task.projectID) {
                concerningQuestions += 1
                attention[task.projectID, default: ProjectAttentionDTO(projectID: task.projectID)].questions += 1
                if q.blocking { attention[task.projectID]?.blocking += 1 }
            }
        }
        for r in reviews {
            guard let task = tasksByID[r.taskID] else { continue }
            reviewNames[try r.requireID()] = try await resolver.visibleName(of: r.reviewerID, projectID: task.projectID)
            if try await resolver.concerns(resolver.audience(of: r, task: task), userID: me, projectID: task.projectID) {
                concerningReviews += 1
                attention[task.projectID, default: ProjectAttentionDTO(projectID: task.projectID)].reviews += 1
            }
        }
        for p in waitingPlans {
            guard let task = tasksByID[p.taskID] else { continue }
            if try await resolver.concerns(resolver.audience(of: p, task: task), userID: me, projectID: task.projectID) { concerningPlanTasks.insert(p.taskID) }
        }
        func card(_ task: TodoTask, lane: String) throws -> CommandCard? {
            let id = task.id!
            guard let s = states[id], let project = scope.projects[task.projectID] else { return nil }
            let kids = childrenOf[id] ?? []
            let kidStates = kids.compactMap { states[$0.id!] }
            let allQuestions = (s.questions + kidStates.flatMap(\.questions)).sorted { ($0.createdAt ?? .distantPast) < ($1.createdAt ?? .distantPast) }
            let review = s.review ?? kidStates.compactMap(\.review).first
            let ownBuilds = (builds[id] ?? []) + kids.flatMap { builds[$0.id!] ?? [] }
            let sortedBuilds = ownBuilds.sorted { ($0.createdAt ?? .distantPast) > ($1.createdAt ?? .distantPast) }
            var agent: CardAgent?
            let job = activeJob[id]
            let run = job.flatMap { activeRun[$0.id!] }
            if s.wf?.claimedByID != nil || job != nil {
                agent = CardAgent(claimedLabel: s.wf?.claimedLabel, claimedAt: s.wf?.claimedAt, jobID: job?.id, jobState: job?.state,
                    jobProgress: job.flatMap { $0.progress.isEmpty ? nil : $0.progress }, runID: run?.id,
                    checkpointNextStep: run.flatMap { checkpoint[$0.id!]?.nextStep })
            }
            var update: CardUpdate?
            if let step = agent?.checkpointNextStep { update = CardUpdate(kind: "checkpoint", text: step, at: nil, actorLabel: s.wf?.claimedLabel) }
            else if let p = agent?.jobProgress { update = CardUpdate(kind: "job_progress", text: p, at: nil, actorLabel: s.wf?.claimedLabel) }
            else if let n = s.latestNote ?? kidStates.compactMap(\.latestNote).max(by: { ($0.createdAt ?? .distantPast) < ($1.createdAt ?? .distantPast) }) {
                update = CardUpdate(kind: "note", text: n.note, at: n.createdAt, actorLabel: n.actorLabel)
            }
            let column = task.columnID.flatMap { columnByID[$0] }
            let due = planning[id]?.dueAt
            let family = [id] + kids.map { $0.id! }
            let orphanedFamily = family.filter { orphanedIDs.contains($0) }
            let claimDates = family.compactMap { signOfLife[$0] }
            let lastSign = orphanedFamily.isEmpty ? claimDates.max() : orphanedFamily.compactMap { signOfLife[$0] }.min()
            let kidDue = kids.filter { $0.status != "done" }.compactMap { planning[$0.id!]?.dueAt }
            let kind = (s.wf?.kind == "feature" || !kids.isEmpty) ? "feature" : "task"
            return CommandCard(
                task: CardTask(id: id, title: task.title, status: task.status, version: task.version, columnID: task.columnID,
                    columnName: column?.name, createdAt: task.createdAt, updatedAt: task.updatedAt,
                    createdVia: task.createdVia, createdViaName: task.createdViaName),
                project: CardProject(id: task.projectID, name: project.name, color: project.color, parentID: project.parentID),
                kind: kind, isFeature: kind == "feature", parentTaskID: s.wf?.parentTaskID, lane: lane, progress: progress(task), agent: agent,
                openQuestionCount: allQuestions.count,
                questions: try allQuestions.prefix(3).map { QuestionBrief(id: try $0.requireID(), prompt: $0.prompt, options: $0.options,
                    blocking: $0.blocking, askedByType: $0.askedByType, askedByLabel: $0.askedByLabel, createdAt: $0.createdAt,
                    assigneeID: $0.assigneeID, assigneeName: questionNames[try $0.requireID()]) },
                pendingReview: try review.map { ReviewBrief(id: try $0.requireID(), summary: $0.summary, requestedByType: $0.requestedByType,
                    requestedByLabel: $0.requestedByLabel, reviewerID: $0.reviewerID, agentJobID: $0.agentJobID, createdAt: $0.createdAt, variants: $0.variants, attachmentIDs: $0.attachmentIDs,
                    assigneeID: $0.reviewerID, assigneeName: reviewNames[try $0.requireID()]) },
                blockedReason: s.wf?.blockedReason, blockedBy: s.blockedBy, latestUpdate: update,
                builds: Array(sortedBuilds.prefix(3)), buildCount: sortedBuilds.count,
                dueDate: due, nextDue: ((task.status == "done" ? [] : [due].compactMap { $0 }) + kidDue).min(), priority: planning[id]?.priority ?? 0,
                subtasks: kids.map { SubtaskBrief(id: $0.id!, title: $0.title, status: $0.status, lane: states[$0.id!]?.lane ?? "ready", progressPercent: progress($0).percent, orphaned: orphanedIDs.contains($0.id!)) },
                orphaned: !orphanedFamily.isEmpty, lastSignOfLifeAt: lastSign, planWaiting: family.contains { planWaitingIDs.contains($0) } ? true : nil)
        }

        let tops = loaded.filter { task in
            guard let parent = workflows[task.id!]?.parentTaskID else { return true }
            return byID[parent] == nil
        }
        // Only tasks of the recent-done window may form done cards; a done parent with active children stays visible.
        var topCards: [CommandCard] = []
        var backlog = 0
        for task in tops {
            let lane = effectiveLane(task)
            if lane == "backlog" { backlog += 1; continue }
            if let c = try card(task, lane: lane) { topCards.append(c) }
        }
        var activeAgents = Set<String>()
        for c in topCards where c.lane == "running" {
            if let label = c.agent?.claimedLabel { activeAgents.insert(label) }
            else if let id = c.agent?.runID { activeAgents.insert(id.uuidString) }
        }
        func count(_ lane: String) -> Int { topCards.filter { $0.lane == lane }.count }
        let syncEntries = try await ProjectSyncService.entries(scope: scope, on: db, now: now, includeSummary: false)
        var summary = SummaryDTO(running: count("running"), question: count("question"), review: count("review"), ready: count("ready"),
            blocked: count("blocked"), done: count("done"), backlog: backlog,
            overdue: loaded.filter { $0.status != "done" && (planning[$0.id!]?.dueAt.map { $0 < now } ?? false) }.count,
            openQuestions: questions.count, pendingReviews: reviews.count, features: topCards.filter { $0.isFeature && $0.lane != "done" }.count,
            activeAgents: activeAgents.count, staleProjects: syncEntries.filter { $0.sync.bound && $0.sync.state != "fresh" }.count,
            pendingConfirmations: q.projectID == nil && allowedProjects == nil ? try await DeletionBundles.entryCount(user: user, on: db) : 0,
            pendingAccessRequests: q.projectID == nil && allowedProjects == nil ? try await ConnectionService.openRequests(user: user, scopeProjects: scope.projects, db: db).count : 0,
            pendingRoleRequests: q.projectID == nil && allowedProjects == nil ? try await ChatService(user: user, db: db).roleAsksForMe().count : 0,
            pendingAssistantRequests: q.projectID == nil && allowedProjects == nil && user.isAdmin
                ? try await AssistantAccessRequest.query(on: db).filter(\.$decidedAt == nil).count() : 0,
            orphanedClaims: orphanedIDs.count, plansWaiting: planWaitingIDs.count, concerningQuestions: concerningQuestions,
            concerningReviews: concerningReviews, concerningPlans: concerningPlanTasks.count,
            concerningByProject: allowedProjects == nil ? attention.values.sorted { $0.projectID.uuidString < $1.projectID.uuidString } : nil,
            waitingDeploys: allowedProjects == nil ? try await DeployUploadService.waiting(user: user, on: db, projects: scope.projects, now: now) : nil)
        if q.dashboard {
            summary.dashboard = try await DashboardSummary.build(scope: scope, staleProjectIDs: Set(syncEntries.filter { $0.sync.bound && $0.sync.state != "fresh" }.map(\.projectID)),
                timeZone: q.timeZone, now: now, on: db)
        }

        let updates = q.updatesLimit == 0 ? [] : try await self.updates(scope: scope, limit: q.updatesLimit)
        let buildGroups = Self.groups(builds, limit: 10)

        func sorted(_ cards: [CommandCard], by sort: String, lane: String?) -> [CommandCard] {
            func updated(_ c: CommandCard) -> Date { c.latestUpdate?.at ?? c.task.updatedAt ?? c.task.createdAt ?? .distantPast }
            switch sort {
            case "title": return cards.sorted { $0.task.title.localizedCaseInsensitiveCompare($1.task.title) == .orderedAscending }
            case "updated": return cards.sorted { updated($0) > updated($1) }
            case "progress": return cards.sorted { $0.progress.percent > $1.progress.percent }
            case "due": return cards.sorted { ($0.nextDue ?? .distantFuture) < ($1.nextDue ?? .distantFuture) }
            default:
                return cards.sorted { a, b in
                    switch lane ?? a.lane {
                    case "question": return (a.questions.first?.createdAt ?? .distantFuture) < (b.questions.first?.createdAt ?? .distantFuture)
                    case "review": return (a.pendingReview?.createdAt ?? .distantFuture) < (b.pendingReview?.createdAt ?? .distantFuture)
                    case "ready":
                        if (a.nextDue ?? .distantFuture) != (b.nextDue ?? .distantFuture) { return (a.nextDue ?? .distantFuture) < (b.nextDue ?? .distantFuture) }
                        if a.priority != b.priority { return a.priority > b.priority }
                        return (a.task.createdAt ?? .distantPast) < (b.task.createdAt ?? .distantPast)
                    default: return updated(a) > updated(b)
                    }
                }
            }
        }

        if q.view == "list" {
            var pool = topCards
            if q.includeSubtasks {
                for parent in tops {
                    for kid in childrenOf[parent.id!] ?? [] where (states[kid.id!]?.lane ?? "backlog") != "backlog" {
                        // Subtasks outside the done window are not listed as done cards.
                        if kid.status == "done", (kid.updatedAt ?? .distantPast) < cutoff { continue }
                        if let kidState = states[kid.id!], let c = try card(kid, lane: kidState.lane) { pool.append(c) }
                    }
                }
            }
            if let lanes = q.lanes { pool = pool.filter { lanes.contains($0.lane) } }
            if let kind = q.kind { pool = pool.filter { $0.kind == kind } }
            if let has = q.hasQuestion { pool = pool.filter { ($0.openQuestionCount > 0) == has } }
            if let orphaned = q.orphaned { pool = pool.filter { $0.orphaned == orphaned } }
            let ordered = sorted(pool, by: q.sort, lane: nil)
            let page = Array(ordered.dropFirst(q.offset).prefix(q.limit))
            return CommandCenterResponse(generatedAt: now, scope: q.projectID == nil ? "account" : "project", projectID: q.projectID,
                view: "list", summary: summary, lanes: nil, items: page, total: ordered.count, updates: updates, builds: buildGroups, projects: syncEntries)
        }

        var lanes: [LaneDTO] = []
        for (key, title) in LaneInfo.order where q.lanes?.contains(key) ?? true {
            var cards = topCards.filter { $0.lane == key }
            if let kind = q.kind { cards = cards.filter { $0.kind == kind } }
            if let has = q.hasQuestion { cards = cards.filter { ($0.openQuestionCount > 0) == has } }
            if let orphaned = q.orphaned { cards = cards.filter { $0.orphaned == orphaned } }
            let ordered = sorted(cards, by: q.sort, lane: key)
            lanes.append(LaneDTO(key: key, title: title, count: ordered.count, truncated: ordered.count > q.laneLimit,
                cards: Array(ordered.prefix(q.laneLimit))))
        }
        return CommandCenterResponse(generatedAt: now, scope: q.projectID == nil ? "account" : "project", projectID: q.projectID,
            view: "kanban", summary: summary, lanes: lanes, items: nil, total: nil, updates: updates, builds: buildGroups, projects: syncEntries)
    }

    static func groups(_ builds: [UUID: [BuildArtifactDTO]], limit: Int) -> [BuildGroup] {
        var grouped: [String: [BuildArtifactDTO]] = [:]
        for item in builds.values.flatMap({ $0 }) { grouped[item.buildID, default: []].append(item) }
        let groups = grouped.map { (id, items) -> BuildGroup in
            let sorted = items.sorted { ($0.createdAt ?? .distantPast) > ($1.createdAt ?? .distantPast) }
            return BuildGroup(buildID: id, label: sorted.compactMap(\.label).first, platform: sorted.compactMap(\.platform).first,
                taskIDs: Array(Set(sorted.map(\.taskID))).sorted { $0.uuidString < $1.uuidString },
                createdAt: sorted.first?.createdAt, items: Array(sorted.prefix(6)))
        }
        return Array(groups.sorted { ($0.createdAt ?? .distantPast) > ($1.createdAt ?? .distantPast) }.prefix(limit))
    }

    /// Latest agent/workflow events of the scope with resolved text.
    func updates(scope: CommandCenterScope, limit: Int) async throws -> [UpdateItem] {
        let ids = scope.projectIDs
        guard !ids.isEmpty else { return [] }
        let events = try await ActivityEvent.query(on: db)
            .join(TodoTask.self, on: \ActivityEvent.$taskID == \TodoTask.$id)
            .filter(TodoTask.self, \.$projectID ~~ ids)
            .filter(ActivityEvent.self, \.$kind ~~ Self.updateKinds)
            .sort(ActivityEvent.self, \.$createdAt, .descending).sort(ActivityEvent.self, \.$id, .descending)
            .limit(limit).all()
        var subjects: [String: Set<UUID>] = [:]
        for e in events { if let s = e.subjectID { subjects[String(e.kind.split(separator: ".").first ?? ""), default: []].insert(s) } }
        let noteText = Dictionary(uniqueKeysWithValues: try await TaskProgressNote.query(on: db)
            .filter(\.$id ~~ Array(subjects["progress"] ?? [])).all().map { ($0.id!, $0.note) })
        let questionIDs = Array((subjects["question"] ?? []).union(subjects["agent"] ?? []))
        let questions = try await TaskQuestion.query(on: db).group(.or) { or in
            or.filter(\.$id ~~ questionIDs); or.filter(\.$agentQuestionID ~~ questionIDs)
        }.all()
        var questionByKey: [UUID: TaskQuestion] = [:]
        for q in questions { questionByKey[q.id!] = q; if let a = q.agentQuestionID { questionByKey[a] = q } }
        let reviews = Dictionary(uniqueKeysWithValues: try await TaskReview.query(on: db)
            .filter(\.$id ~~ Array(subjects["review"] ?? [])).all().map { ($0.id!, $0) })
        let artifacts = Dictionary(uniqueKeysWithValues: try await BuildArtifact.query(on: db)
            .filter(\.$id ~~ Array(subjects["build"] ?? [])).all().map { ($0.id!, $0) })
        let plans = try await PipelinePlanActivity.load(Array(subjects["plan"] ?? []), on: db)
        let names = try await displayNames(events.filter { $0.actorType == .person }.map(\.actorID), on: db)
        return try events.map { e in
            let task = try e.joined(TodoTask.self)
            var text: String?
            if let s = e.subjectID {
                switch e.kind {
                case "progress.posted": text = noteText[s]
                case "question.asked", "question.withdrawn": text = questionByKey[s]?.prompt
                case "question.answered", "agent.answered": text = questionByKey[s]?.answer
                case "review.requested": text = reviews[s]?.summary
                case "review.accepted", "review.changes_requested": text = reviews[s]?.decisionText ?? reviews[s]?.summary
                case "build.added", "build.status_changed": text = artifacts[s].map { $0.label ?? $0.buildID }
                case "plan.written": text = plans.describe(s).map { "Plan v\($0.version)" }
                case "plan.approved", "plan.changes_requested": text = plans.describe(s).map { $0.comment ?? "Plan v\($0.version)" }
                default: break
                }
            }
            return UpdateItem(id: try e.requireID(), taskID: task.id!, taskTitle: task.title, projectID: task.projectID,
                projectName: scope.projects[task.projectID]?.name ?? "", kind: e.kind, actorType: e.actorType, actorID: e.actorID,
                actorName: e.actorType == .person ? names[e.actorID] : nil, subjectID: e.subjectID, text: text, createdAt: e.createdAt)
        }
    }
}
