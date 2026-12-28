import Fluent
import Vapor

/// Collects what waits for the person. Who sees what is the rule of "Für dich" (`FeedService`): questions from "comment",
/// reviews and plans from "edit", a named reviewer keeps their review to themselves.
struct DecisionStackService: Sendable {
    let user: User
    let db: any Database
    var allowedProjects: Set<UUID>? = nil

    static let maxItems = 100
    static let maxImages = 3

    private struct Pending {
        var item: DecisionStackItemDTO
        let taskID: UUID
        let source: Source
    }

    private enum Source {
        case question(TaskQuestion, TodoTask)
        case review(TaskReview, TodoTask)
        case plan(TaskPlan, TodoTask)
    }

    func stack(projectID: UUID?) async throws -> DecisionStackResponse {
        let scope = try await CommandCenterScope.resolve(user: user, db: db, projectID: projectID, includeSubprojects: true, allowed: allowedProjects)
        let now = Date()
        var pending = try await collect(scope)
        pending.sort { ($0.item.createdAt ?? now, $0.item.id) > ($1.item.createdAt ?? now, $1.item.id) }
        let total = pending.count
        // Who waits is counted over everything, before the cap.
        var waiting: [UUID: Set<UUID>] = [:]
        for entry in pending {
            let actor = entry.item.actor
            guard actor.type != .person, entry.item.kind == "review" || entry.item.blocking else { continue }
            waiting[entry.taskID, default: []].insert(actor.id)
        }
        let items = try await complete(Array(pending.prefix(Self.maxItems)), waiting: waiting.mapValues(\.count))
        var response = DecisionStackResponse(generatedAt: now, projectID: projectID, total: total, items: items)
        // `allowedProjects` means an agent connection: it never gets the account's requests (they are not its to read).
        if projectID != nil, allowedProjects == nil { try await addRequests(to: &response, scope: scope) }
        return response
    }

    /// The same requests "Für dich" shows (FeedService), narrowed to the projects of this view. Nobody sees more here.
    private func addRequests(to response: inout DecisionStackResponse, scope: CommandCenterScope) async throws {
        let ids = Set(scope.projectIDs)
        let parts = try await DeletionBundles.split(user: user, on: db)
        response.confirmationBundles = parts.bundles.filter { ids.contains($0.projectID) }
        var confirmations: [FeedConfirmationDTO] = []
        for request in parts.singles.prefix(20) {
            guard !(try await Self.projects(of: request, user: user, on: db)).isDisjoint(with: ids) else { continue }
            confirmations.append(try FeedService.confirmation(request))
        }
        response.confirmations = confirmations
        response.accessRequests = try await ConnectionService.openRequests(user: user, scopeProjects: scope.projects, db: db)
        response.roleAsks = try await ChatService(user: user, db: db).roleAsksForMe().filter { ids.contains($0.projectID) }
    }

    /// Which projects a confirmation request touches; empty when its target is gone or no longer the person's to delete.
    static func projects(of request: ActionRequest, user: User, on db: any Database) async throws -> Set<UUID> {
        var args = request.args
        args["version"] = nil  // A changed target is still shown; confirming it answers the conflict.
        do { return try await ConfirmableActions.all[request.tool]?.describe(args, user, db).projectIDs ?? [] }
        catch is AbortError { return [] }
    }

    private func collect(_ scope: CommandCenterScope) async throws -> [Pending] {
        let ids = scope.projectIDs
        guard !ids.isEmpty else { return [] }
        let (snapshot, _) = try await SharingAccess(user: user, db: db).snapshot()
        var roles: [UUID: ProjectRole] = [:]
        for (id, project) in scope.projects { if let role = try snapshot.visibility(project).role { roles[id] = role } }
        let userID = try user.requireID()
        func may(_ role: ProjectRole, in projectID: UUID) -> Bool { (roles[projectID]?.rank ?? -1) >= role.rank }
        func name(_ id: UUID) -> String { scope.projects[id]?.name ?? "" }
        var result: [Pending] = []

        for chunk in ids.chunked(into: 200) {
            let questions = try await TaskQuestion.query(on: db)
                .join(TodoTask.self, on: \TaskQuestion.$taskID == \TodoTask.$id)
                .filter(TodoTask.self, \.$projectID ~~ chunk).filter(TaskQuestion.self, \.$state == "open").all()
            for q in questions {
                let task = try q.joined(TodoTask.self)
                guard may(.comment, in: task.projectID) else { continue }
                let qid = try q.requireID(), tid = try task.requireID()
                result.append(Pending(item: DecisionStackItemDTO(
                    id: "question:\(qid)", kind: "question", projectID: task.projectID, projectName: name(task.projectID), taskID: tid,
                    taskTitle: task.title, title: q.prompt, detail: nil, recommendation: q.recommendation, options: q.options, blocking: q.blocking,
                    questionID: qid, reviewID: nil, planVersion: nil, variants: nil, attachmentIDs: nil, images: [],
                    actor: FeedActorDTO(type: q.askedByType, id: q.askedByID, name: q.askedByLabel), createdAt: q.createdAt, waitingAgents: 0,
                    tapOnly: TapOnlyRule.tapOnly(harmless: q.harmless, texts: [q.prompt] + q.options), alarm: q.alarm == true ? true : nil), taskID: tid, source: .question(q, task)))
            }
            let reviews = try await TaskReview.query(on: db)
                .join(TodoTask.self, on: \TaskReview.$taskID == \TodoTask.$id)
                .filter(TodoTask.self, \.$projectID ~~ chunk).filter(TaskReview.self, \.$state == "pending").all()
            for r in reviews {
                let task = try r.joined(TodoTask.self)
                guard may(.edit, in: task.projectID), r.reviewerID == nil || r.reviewerID == userID else { continue }
                let rid = try r.requireID(), tid = try task.requireID()
                let words = [task.title, r.summary] + (r.variants ?? []).flatMap { [$0.label, $0.description ?? ""] }
                result.append(Pending(item: DecisionStackItemDTO(
                    id: "review:\(rid)", kind: "review", projectID: task.projectID, projectName: name(task.projectID), taskID: tid,
                    taskTitle: task.title, title: r.summary, detail: nil, recommendation: nil, options: [], blocking: false,
                    questionID: nil, reviewID: rid, planVersion: nil, variants: r.variants, attachmentIDs: r.attachmentIDs, images: [],
                    actor: FeedActorDTO(type: r.requestedByType, id: r.requestedByID, name: r.requestedByLabel), createdAt: r.createdAt, waitingAgents: 0,
                    tapOnly: TapOnlyRule.tapOnly(harmless: r.harmless, texts: words)), taskID: tid, source: .review(r, task)))
            }
            let plans = try await TaskPlan.query(on: db)
                .join(TodoTask.self, on: \TaskPlan.$taskID == \TodoTask.$id)
                .filter(TodoTask.self, \.$projectID ~~ chunk).filter(TaskPlan.self, \.$state == PlanState.proposed).all()
            if !plans.isEmpty {
                let announce = try await PipelineSettingsStore.values(for: try plans.map { try $0.joined(TodoTask.self).projectID }, on: db)
                for p in plans {
                    let task = try p.joined(TodoTask.self)
                    guard may(.edit, in: task.projectID), announce[task.projectID]?.announcesWaitingPlans == true else { continue }
                    let tid = try task.requireID()
                    let first = p.body.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.first { !$0.isEmpty }
                    result.append(Pending(item: DecisionStackItemDTO(
                        id: "plan:\(tid):\(p.version)", kind: "plan", projectID: task.projectID, projectName: name(task.projectID), taskID: tid,
                        taskTitle: task.title, title: "\(task.title) – Plan v\(p.version) wartet auf Freigabe",
                        detail: first.map { $0.shortened(160, singleLine: true) }, recommendation: nil, options: [], blocking: false,
                        questionID: nil, reviewID: nil, planVersion: p.version, variants: nil, attachmentIDs: nil, images: [],
                        // Approving a plan starts agent work, which costs money.
                        actor: FeedActorDTO(type: p.authorType, id: p.authorID, name: p.authorLabel), createdAt: p.writtenAt, waitingAgents: 0,
                        tapOnly: true), taskID: tid, source: .plan(p, task)))
                }
            }
        }
        return result
    }

    /// Pictures, recommendation of reviews and responsibility, only for the items that are sent.
    private func complete(_ entries: [Pending], waiting: [UUID: Int]) async throws -> [DecisionStackItemDTO] {
        guard !entries.isEmpty else { return [] }
        let userID = try user.requireID()
        let taskIDs = Array(Set(entries.map(\.taskID)))
        let brain = try await ReviewBrain.recommendations(taskIDs: Array(Set(entries.filter { $0.item.kind == "review" }.map(\.taskID))), userID: userID, on: db)

        let builds = try await BuildArtifact.query(on: db).filter(\.$taskID ~~ taskIDs).sort(\.$createdAt, .descending).all()
        let named = entries.flatMap { ($0.item.attachmentIDs ?? []) + ($0.item.variants ?? []).compactMap(\.attachmentID) }
        let files = try await Attachment.query(on: db).filter(\.$id ~~ (builds.map(\.attachmentID) + named)).all()
        let pictures = Dictionary(uniqueKeysWithValues: files.compactMap { a -> (UUID, Attachment)? in
            guard let id = a.id, a.mediaType.hasPrefix("image/"), a.status == "complete" else { return nil }
            return (id, a)
        })
        func image(_ a: Attachment, _ build: BuildArtifact?) throws -> FeedImageDTO {
            let id = try a.requireID()
            return FeedImageDTO(attachmentID: id, buildArtifactID: build?.id, filename: a.filename, mediaType: a.mediaType,
                previewURL: "/v1/attachments/\(id.uuidString)/preview", buildID: build?.buildID, label: build?.label, platform: build?.platform)
        }

        let resolver = ResponsibilityResolver(db: db)
        try await resolver.load(projects: Set(entries.map(\.item.projectID)))
        var result: [DecisionStackItemDTO] = []
        for entry in entries {
            let i = entry.item
            let own = builds.filter { $0.taskID == entry.taskID }
            // A file of another task is never shown, whatever the review names.
            var images = try (i.attachmentIDs ?? []).compactMap { pictures[$0] }.filter { $0.taskID == entry.taskID }
                .prefix(Self.maxImages).map { try image($0, nil) }
            if images.isEmpty {
                images = try own.compactMap { build in try pictures[build.attachmentID].map { try image($0, build) } }
                    .prefix(Self.maxImages).map { $0 }
            }
            var item = DecisionStackItemDTO(
                id: i.id, kind: i.kind, projectID: i.projectID, projectName: i.projectName, taskID: i.taskID, taskTitle: i.taskTitle,
                title: i.title, detail: i.detail, recommendation: i.reviewID.flatMap { brain[$0] } ?? i.recommendation, options: i.options,
                blocking: i.blocking, questionID: i.questionID, reviewID: i.reviewID, planVersion: i.planVersion, variants: i.variants,
                attachmentIDs: i.attachmentIDs, images: Array(images), actor: i.actor, createdAt: i.createdAt,
                waitingAgents: waiting[entry.taskID] ?? 0, tapOnly: i.tapOnly, alarm: i.alarm)
            let audience: Audience
            switch entry.source {
            case .question(let q, let task):
                audience = try await resolver.audience(of: q, task: task)
                item.assigneeID = q.assigneeID
            case .review(let r, let task):
                audience = try await resolver.audience(of: r, task: task)
                item.assigneeID = r.reviewerID
            case .plan(let p, let task):
                audience = try await resolver.audience(of: p, task: task)
            }
            item.concernsMe = try await resolver.concerns(audience, userID: userID, projectID: item.projectID)
            item.assigneeName = try await resolver.visibleName(of: item.assigneeID, projectID: item.projectID)
            result.append(item)
        }
        return result
    }
}
