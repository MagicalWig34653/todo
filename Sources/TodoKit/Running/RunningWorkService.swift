import Fluent
import Vapor

// "Läuft gerade" (card 9584F344, contracts/running-work.yaml): what runs in the projects the reader may read, for people
// without a machine of their own. The answer has no field for a machine, an account or a claimant label.

struct RunningWork: Content {
    struct ProjectRef: Content { let id: UUID; let name: String }
    struct Item: Content {
        let taskID: UUID
        let projectID: UUID
        let title: String
        /// building | checking | needs_you
        let step: String
        /// Start of the claim, else the last change of the card.
        let since: String
    }
    let serverTime: String
    /// Cards set to done since `since` in the readable projects.
    let doneToday: Int
    /// Only projects that have a task in `tasks`.
    let projects: [ProjectRef]
    let tasks: [Item]
}

struct RunningWorkService: Sendable {
    static let limit = 200

    let user: User
    let db: any Database
    /// Over MCP: the projects the connection may reach.
    var allowedProjects: Set<UUID>? = nil

    func read(since: Date? = nil) async throws -> RunningWork {
        let clock = Date(), me = try user.requireID()
        var projects = try await ProjectAccess(user: user, db: db).visibleProjects()
        if let allowedProjects { projects = projects.filter { allowedProjects.contains($0.id ?? UUID()) } }
        let ids = try projects.map { try $0.requireID() }
        let day = since ?? Date(timeIntervalSince1970: (clock.timeIntervalSince1970 / 86_400).rounded(.down) * 86_400)
        guard !ids.isEmpty else { return RunningWork(serverTime: LiveSessionService.iso(clock), doneToday: 0, projects: [], tasks: []) }

        // Cards in work or in review, plus every unfinished card with an open question or pending review.
        let asked = try await TaskQuestion.query(on: db).join(TodoTask.self, on: \TaskQuestion.$taskID == \TodoTask.$id)
            .filter(TodoTask.self, \.$projectID ~~ ids).filter(\.$state == "open").all()
        let reviews = try await TaskReview.query(on: db).join(TodoTask.self, on: \TaskReview.$taskID == \TodoTask.$id)
            .filter(TodoTask.self, \.$projectID ~~ ids).filter(\.$state == "pending").all()
        let waitingIDs = Array(Set(asked.map(\.taskID) + reviews.map(\.taskID)))
        let cards = try await TodoTask.query(on: db).filter(\.$projectID ~~ ids).filter(\.$status != "done").group(.or) { any in
            any.filter(\.$status ~~ ["in_progress", "in_review"])
            if !waitingIDs.isEmpty { any.filter(\.$id ~~ waitingIDs) }
        }.sort(\.$updatedAt, .descending).limit(OverviewNowService.nowCardLimit).all()
        let cardIDs = try cards.map { try $0.requireID() }

        // Whom a question or review concerns, and whether that person may act on it: the same rule as everywhere else.
        let resolver = ResponsibilityResolver(db: db)
        try await resolver.load(projects: Set(cards.map(\.projectID)))
        let byID = Dictionary(uniqueKeysWithValues: try cards.map { (try $0.requireID(), $0) })
        var needsMe = Set<UUID>()
        for question in asked {
            guard let card = byID[question.taskID], !needsMe.contains(question.taskID),
                  try await resolver.isAssignable(me, to: .question, projectID: card.projectID) else { continue }
            if try await resolver.concerns(resolver.audience(of: question, task: card), userID: me, projectID: card.projectID) { needsMe.insert(question.taskID) }
        }
        for review in reviews {
            guard let card = byID[review.taskID], !needsMe.contains(review.taskID),
                  try await resolver.isAssignable(me, to: .review, projectID: card.projectID) else { continue }
            if try await resolver.concerns(resolver.audience(of: review, task: card), userID: me, projectID: card.projectID) { needsMe.insert(review.taskID) }
        }

        // "Wird gebaut" only with a sign of life, the same rule as "Läuft gerade" on the page "Jetzt".
        let workflows = Dictionary(uniqueKeysWithValues: try await TaskWorkflow.query(on: db).filter(\.$id ~~ cardIDs).all().compactMap { w in w.id.map { ($0, w) } })
        var claims: [UUID: Date?] = [:]
        for id in cardIDs { claims[id] = workflows[id]?.claimedAt }
        var signs = try await ClaimLiveness.lastSignOfLife(claims: claims, on: db)
        for live in try await TaskLiveSession.query(on: db).filter(\.$taskID ~~ cardIDs).all() where live.lastSeenAt > (signs[live.taskID] ?? .distantPast) {
            signs[live.taskID] = live.lastSeenAt
        }

        var items: [(Date, RunningWork.Item)] = []
        for card in cards {
            let id = try card.requireID()
            let start = workflows[id]?.claimedAt ?? card.updatedAt ?? clock
            let step: String
            if needsMe.contains(id) { step = "needs_you" }
            else if card.status == "in_review" { step = "checking" }
            else if card.status == "in_progress", let sign = signs[id], clock.timeIntervalSince(sign) <= OverviewNowService.runningWithin { step = "building" }
            else { continue }
            items.append((start, RunningWork.Item(taskID: id, projectID: card.projectID, title: card.title, step: step, since: LiveSessionService.iso(start))))
        }
        // Longest first, like the list on the page.
        let shown = items.sorted { ($0.0, $0.1.taskID.uuidString) < ($1.0, $1.1.taskID.uuidString) }.prefix(Self.limit).map(\.1)
        let used = Set(shown.map(\.projectID))
        let refs = try projects.filter { used.contains(try $0.requireID()) }.map { RunningWork.ProjectRef(id: try $0.requireID(), name: $0.name) }
            .sorted { ($0.name, $0.id.uuidString) < ($1.name, $1.id.uuidString) }
        let done = try await TodoTask.query(on: db).filter(\.$projectID ~~ ids).filter(\.$status == "done").filter(\.$updatedAt >= day).count()
        return RunningWork(serverTime: LiveSessionService.iso(clock), doneToday: done, projects: refs, tasks: shown)
    }
}

struct RunningWorkController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws { routes.get("v1", "running-work", use: get) }

    @Sendable func get(_ req: Request) async throws -> RunningWork {
        let since = req.query[String.self, at: "since"].flatMap(SystemStatusService.parseDate)
        return try await RunningWorkService(user: try await req.requireUser(), db: req.db).read(since: since)
    }
}
