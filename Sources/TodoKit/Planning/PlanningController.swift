import Fluent
import Vapor

struct ProjectDTO: Content {
    let id: UUID
    let parentID: UUID?
    let name: String
    let version: Int
    /// Optional free text; omitted when empty.
    let description: String?
    /// Optional `#RRGGBB`; omitted when unset (clients may derive a colour from the ID).
    let color: String?
    let createdAt: Date?
    /// Per-viewer sibling order (ADR 0012): `nil` = never positioned by this viewer; clients sort siblings by
    /// `(position ?? Int.max, createdAt, id)`. Only set where the viewer is known (`ProjectAccess.dto`).
    var position: Int? = nil
    /// Per-viewer favourite flag and its order among the viewer's favourites.
    var isFavorite: Bool = false
    var favoritePosition: Int? = nil
    /// Viewer-specific access summary (contracts/sharing.yaml): effective role, whether the viewer owns the project
    /// and who does. Only set where the viewer is known (`ProjectAccess.dto`).
    var role: ProjectRole? = nil
    var isOwner: Bool? = nil
    var ownerType: String? = nil
    var ownerID: UUID? = nil
    var ownerName: String? = nil

    init(_ p: Project) throws {
        id = try p.requireID()
        parentID = p.parentID
        name = p.name
        version = p.version
        description = p.details
        color = p.color
        createdAt = p.createdAt
    }
}

struct CreateProjectRequest: Content {
    let name: String
    let parentID: UUID?
    /// Optional description (<= 10 000 characters) and `#RRGGBB` colour.
    var description: String? = nil
    var color: String? = nil
}

/// `version` is the version the client last saw; a mismatch yields 409 instead of a silent overwrite.
struct UpdateProjectRequest: Content {
    let version: Int
    let name: String?
    let parentID: UUID??
    let moveToRoot: Bool?
    /// `nil` = unchanged, `""` = clear.
    var description: String? = nil
    /// `nil` = unchanged, `""` = clear, otherwise `#RRGGBB`.
    var color: String? = nil
}

struct TaskDTO: Content {
    let id: UUID
    let projectID: UUID
    let title: String
    let description: String
    let status: String
    let version: Int
    /// Board column of the project (`null` = no column); position inside it.
    let columnID: UUID?
    let boardPosition: Int
    /// Responsible person (ADR 0043); omitted when nobody is.
    let assigneeID: UUID?
    /// Display name of `assigneeID`, only in the answers of the views of responsibility (see `AssigneeNames`).
    var assigneeName: String? = nil
    /// Agent connection the card is handed to (card D784060E) and its name; omitted when none.
    let assigneeConnectionID: UUID?
    let assigneeConnectionName: String?
    /// Channel the card was created through (ADR 0046): `app` | `web` | `mcp`; omitted when unknown.
    let createdVia: String?
    let createdViaConnectionID: UUID?
    let createdViaName: String?
    /// Creation and last change of the task (the PWA and the app show them as "erstellt" / "zuletzt geändert").
    let createdAt: Date?
    let updatedAt: Date?
    /// Set by REST and MCP task lists; omitted from other responses.
    var planning: TaskPlanningSummary?
    /// Only set by the task list with `includeLabels=true`: names of the caller's own labels on the task.
    var labels: [String]?
    /// Only set by the task list with `orphaned=true|false`: claim in progress without a sign of life for over 24 hours.
    var orphaned: Bool?

    init(_ t: TodoTask) throws {
        id = try t.requireID()
        projectID = t.projectID
        title = t.title
        description = t.details
        status = t.status
        version = t.version
        createdVia = t.createdVia; createdViaConnectionID = t.createdViaConnectionID; createdViaName = t.createdViaName
        columnID = t.columnID
        boardPosition = t.boardPosition
        assigneeID = t.assigneeID
        assigneeConnectionID = t.assigneeConnectionID
        assigneeConnectionName = t.assigneeConnectionID == nil ? nil : t.assigneeConnectionName
        createdAt = t.createdAt
        updatedAt = t.updatedAt
    }
}

struct TaskPlanningSummary: Content {
    let dueAt: Date?
    let plannedAt: Date?
    let priority: Int
    let position: Int
    let hasRecurrence: Bool
    let reminderCount: Int
    init(_ p: TaskPlanning?) {
        dueAt = p?.dueAt; plannedAt = p?.plannedAt; priority = p?.priority ?? 0; position = p?.position ?? 0
        hasRecurrence = p?.recurrence != nil; reminderCount = p?.reminders.count ?? 0
    }
}

struct CreateTaskRequest: Content {
    let projectID: UUID
    let title: String
    let description: String?
    /// Optional board column of `projectID` (a done column creates the task as done).
    var columnID: UUID? = nil
}

struct UpdateTaskRequest: Content {
    let version: Int
    let title: String?
    let description: String?
    let status: String?
    let projectID: UUID?
    /// Only with a project change: the card's subtasks move along and stay linked (otherwise they are released).
    var withSubtasks: Bool? = nil
}

enum TaskStatus {
    static let all: Set<String> = ["open", "in_progress", "in_review", "done"]
}

/// Central effective project rights for every planning route. Missing and hidden objects yield 404.
struct ProjectAccess {
    let user: User
    let db: any Database

    func project(_ id: UUID, role: ProjectRole = .read) async throws -> Project {
        guard let project = try await Project.find(id, on: db) else { throw Abort(.notFound) }
        _ = try await SharingAccess(user: user, db: db).require(project, role: role)
        return project
    }

    func task(_ id: UUID, role: ProjectRole = .read) async throws -> TodoTask {
        guard let task = try await TodoTask.find(id, on: db) else { throw Abort(.notFound) }
        _ = try await project(task.projectID, role: role)
        return task
    }

    func visibleProjects() async throws -> [Project] {
        let (snapshot, ordered) = try await SharingAccess(user: user, db: db).snapshot()
        return try ordered.filter { try snapshot.visibility($0).role != nil }
    }

    /// The project list as DTOs with a constant number of queries (the sharing graph, owner names and states are loaded once).
    func listDTOs(states: [UUID: ProjectUserState]) async throws -> [ProjectDTO] {
        let (snapshot, ordered) = try await SharingAccess(user: user, db: db).snapshot()
        let visible = try ordered.filter { try snapshot.visibility($0).role != nil }
        var ownerIDs = Set<UUID>(), teamOwnerIDs = Set<UUID>()
        for project in visible {
            let row = snapshot.sharing[try project.requireID()]
            if row?.ownerType == "team" { teamOwnerIDs.insert(row!.ownerID) } else { ownerIDs.insert(row?.ownerID ?? project.ownerID) }
        }
        let userNames = Dictionary(uniqueKeysWithValues: try await User.query(on: db).filter(\.$id ~~ ownerIDs).all().compactMap { u in u.id.map { ($0, u.displayName) } })
        let teamNames = Dictionary(uniqueKeysWithValues: try await Team.query(on: db).filter(\.$id ~~ teamOwnerIDs).all().compactMap { t in t.id.map { ($0, t.name) } })
        return try visible.map { project in
            var result: ProjectDTO
            if let parentID = project.parentID, let parent = snapshot.projects[parentID], try snapshot.visibility(parent).role == nil {
                let redacted = Project(ownerID: project.ownerID, parentID: nil, name: project.name)
                redacted.id = project.id; redacted.version = project.version
                redacted.details = project.details; redacted.color = project.color; redacted.createdAt = project.createdAt
                result = try ProjectDTO(redacted)
            } else {
                result = try ProjectDTO(project)
            }
            let id = try project.requireID()
            let state = states[id]
            result.position = state?.orderPosition
            result.isFavorite = state?.isFavorite ?? false
            result.favoritePosition = state?.isFavorite == true ? state?.favoritePosition : nil
            let visibility = try snapshot.visibility(project)
            let row = snapshot.sharing[id]
            let ownerType = row?.ownerType ?? "person"
            let ownerID = row?.ownerID ?? project.ownerID
            result.role = visibility.role
            result.isOwner = visibility.canTransferOwnership
            result.ownerType = ownerType
            result.ownerID = ownerID
            result.ownerName = ownerType == "team" ? teamNames[ownerID] : userNames[ownerID]
            return result
        }
    }

    /// Viewer-specific DTO: redacts a hidden parent and adds the viewer's order/favourite state. Pass `states`
    /// (keyed by project ID, see `ProjectUserState.states`) to avoid one query per project in lists.
    func dto(_ project: Project, states: [UUID: ProjectUserState]? = nil) async throws -> ProjectDTO {
        var result: ProjectDTO
        if let parentID = project.parentID, let parent = try await Project.find(parentID, on: db),
            try await SharingAccess(user: user, db: db).visibility(parent).role == nil {
            let redacted = Project(ownerID: project.ownerID, parentID: nil, name: project.name)
            redacted.id = project.id; redacted.version = project.version
            redacted.details = project.details; redacted.color = project.color; redacted.createdAt = project.createdAt
            result = try ProjectDTO(redacted)
        } else {
            result = try ProjectDTO(project)
        }
        let id = try project.requireID()
        let state: ProjectUserState?
        if let states { state = states[id] } else {
            state = try await ProjectUserState.query(on: db).filter(\.$userID == user.requireID()).filter(\.$projectID == id).first()
        }
        result.position = state?.orderPosition
        result.isFavorite = state?.isFavorite ?? false
        result.favoritePosition = state?.isFavorite == true ? state?.favoritePosition : nil
        let access = SharingAccess(user: user, db: db)
        let visibility = try await access.visibility(project)
        let ownerRow = try await ProjectSharing.query(on: db).filter(\.$projectID == id).first()
        let ownerType = ownerRow?.ownerType ?? "person"
        let ownerID = ownerRow?.ownerID ?? project.ownerID
        result.role = visibility.role
        result.isOwner = visibility.canTransferOwnership
        result.ownerType = ownerType
        result.ownerID = ownerID
        result.ownerName = ownerType == "team" ? try await Team.find(ownerID, on: db)?.name : try await User.find(ownerID, on: db)?.displayName
        return result
    }

    func requireDeletion(_ project: Project) async throws {
        guard try await SharingAccess(user: user, db: db).visibility(project).canDelete else { throw Abort(.forbidden) }
        // Cascading deletion must not destroy another owner's or a hidden descendant's content.
        for candidate in try await Project.query(on: db).all() {
            if try await isSelfOrDescendant(candidate.requireID(), of: project.requireID()),
                try await SharingAccess(user: user, db: db).visibility(candidate).canDelete == false {
                throw Abort(.conflict, reason: "subtree_ownership_required")
            }
        }
    }

    /// True if `candidate` is `project` itself or one of its descendants.
    func isSelfOrDescendant(_ candidate: UUID, of project: UUID) async throws -> Bool {
        var current: UUID? = candidate
        var seen = Set<UUID>()
        while let id = current, seen.insert(id).inserted {
            if id == project { return true }
            current = try await Project.find(id, on: db)?.parentID
        }
        return false
    }
}

/// Shared write operations for projects and tasks. Callers (REST routes and the sync mutation endpoint) run them
/// inside a transaction after `lockSharingGraph`; all permission checks live here so neither path can bypass them.
enum PlanningOperations {
    static func cleanName(_ raw: String, reason: String) throws -> String {
        let name = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty, name.count <= 200 else { throw Abort(.badRequest, reason: reason) }
        return name
    }

    /// Project description: empty (after trimming) = none, at most 10 000 characters.
    static func cleanDescription(_ raw: String?) throws -> String? {
        guard let raw else { return nil }
        let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard value.count <= 10_000 else { throw Abort(.badRequest, reason: "invalid_description") }
        return value.isEmpty ? nil : value
    }

    static func createProject(user: User, db: any Database, id: UUID? = nil, body: CreateProjectRequest) async throws -> Project {
        let access = ProjectAccess(user: user, db: db)
        if let parent = body.parentID { _ = try await access.project(parent, role: .manage) }
        let project = Project(
            ownerID: try user.requireID(), parentID: body.parentID, name: try cleanName(body.name, reason: "invalid_name"))
        project.details = try cleanDescription(body.description)
        project.color = try body.color.flatMap(ColumnService.cleanColor)
        project.id = id
        try await project.save(on: db)
        return project
    }

    static func updateProject(user: User, db: any Database, id projectID: UUID, body: UpdateProjectRequest) async throws -> ProjectDTO {
        let access = ProjectAccess(user: user, db: db)
        try await lockRow(table: Project.schema, id: projectID, on: db)
        let project = try await access.project(projectID, role: .manage)
        guard project.version == body.version else { throw Abort(.conflict, reason: "version_conflict") }
        if let name = body.name { project.name = try cleanName(name, reason: "invalid_name") }
        if let description = body.description { project.details = try cleanDescription(description) }
        if let color = body.color { project.color = try ColumnService.cleanColor(color) }
        if body.moveToRoot == true {
            project.parentID = nil
        } else if let newParent = body.parentID ?? nil {
            _ = try await access.project(newParent, role: .manage)
            if try await access.isSelfOrDescendant(newParent, of: projectID) {
                throw Abort(.unprocessableEntity, reason: "project_cycle")
            }
            project.parentID = newParent
        }
        project.version += 1
        try await project.save(on: db)
        return try await access.dto(project)
    }

    static func deleteProject(user: User, db: any Database, id projectID: UUID, expectedVersion: Int? = nil) async throws {
        let access = ProjectAccess(user: user, db: db)
        let project = try await access.project(projectID)
        if let expectedVersion, project.version != expectedVersion { throw Abort(.conflict, reason: "version_conflict") }
        try await access.requireDeletion(project)
        try await project.delete(on: db)
    }

    static func createTask(user: User, db: any Database, id: UUID? = nil, body: CreateTaskRequest) async throws -> TodoTask {
        _ = try await ProjectAccess(user: user, db: db).project(body.projectID, role: .edit)
        let task = TodoTask(
            ownerID: try user.requireID(), projectID: body.projectID,
            title: try cleanName(body.title, reason: "invalid_title"), details: body.description ?? "")
        task.id = id
        if let columnID = body.columnID {
            try await ColumnService(user: user, db: db).initialPlacement(for: task, columnID: columnID)
        }
        try await task.save(on: db)
        try await appendActivity(taskID: task.requireID(), actorType: .person, actorID: user.requireID(), kind: "task.created", subjectID: nil, on: db)
        return task
    }

    static func deleteTask(user: User, db: any Database, id taskID: UUID, expectedVersion: Int? = nil) async throws {
        let access = ProjectAccess(user: user, db: db)
        let task = try await access.task(taskID, role: .edit)
        if let expectedVersion, task.version != expectedVersion { throw Abort(.conflict, reason: "version_conflict") }
        let project = try await access.project(task.projectID)
        guard try await SharingAccess(user: user, db: db).visibility(project).canDelete else {
            throw Abort(.forbidden)
        }
        try await task.delete(on: db)
    }
}

struct PlanningController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        v1.get("projects", use: listProjects)
        v1.post("projects", use: createProject)
        v1.patch("projects", ":id", use: updateProject)
        v1.delete("projects", ":id", use: deleteProject)
        v1.get("tasks", use: listTasks)
        v1.post("tasks", use: createTask)
        v1.patch("tasks", ":id", use: updateTask)
        v1.delete("tasks", ":id", use: deleteTask)
    }

    private func id(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        return id
    }

    // MARK: Projects

    @Sendable func listProjects(_ req: Request) async throws -> [ProjectDTO] {
        let user = try await req.requireUser()
        let access = ProjectAccess(user: user, db: req.db)
        let states = try await ProjectUserState.states(of: user, on: req.db)
        return try await access.listDTOs(states: states)
    }

    @Sendable func createProject(_ req: Request) async throws -> Response {
        let user = try await req.requireUser()
        let body = try req.content.decode(CreateProjectRequest.self)
        let project = try await req.db.transaction { db in
            try await lockSharingGraph(on: db)
            return try await PlanningOperations.createProject(user: user, db: db, body: body)
        }
        return try await ProjectDTO(project).encodeResponse(status: .created, for: req)
    }

    @Sendable func updateProject(_ req: Request) async throws -> ProjectDTO {
        let user = try await req.requireUser()
        let body = try req.content.decode(UpdateProjectRequest.self)
        let projectID = try id(req)
        return try await req.db.transaction { db in
            try await lockSharingGraph(on: db)
            return try await PlanningOperations.updateProject(user: user, db: db, id: projectID, body: body)
        }
    }

    @Sendable func deleteProject(_ req: Request) async throws -> HTTPStatus {
        let user = try await req.requireUser()
        let projectID = try id(req)
        return try await req.db.transaction { db in
            try await lockSharingGraph(on: db)
            try await PlanningOperations.deleteProject(user: user, db: db, id: projectID)
            return .noContent
        }
    }

    // MARK: Tasks

    @Sendable func listTasks(_ req: Request) async throws -> [TaskDTO] {
        let user = try await req.requireUser()
        let tasks = try await Self.taskList(user: user, db: req.db,
            projectID: req.query[UUID.self, at: "projectID"], overdue: req.query[Bool.self, at: "overdue"] == true,
            orphaned: try Self.optionalBool(req, "orphaned"))
        // Optional (`includeLabels=true`): the caller's own label names per task in one pass, instead of one search per label.
        var labelNames: [UUID: [String]]? = nil
        if req.query[Bool.self, at: "includeLabels"] == true {
            labelNames = try await Self.labelNames(of: tasks.map(\.id), owner: user.requireID(), on: req.db)
        }
        return tasks.map { task in
            var dto = task
            if let labelNames { dto.labels = labelNames[dto.id] ?? [] }
            return dto
        }
    }

    /// Shared REST/MCP list: resolve visibility once, then load planning in bounded batches.
    static func taskList(user: User, db: any Database, projectID: UUID?, overdue: Bool, orphaned: Bool? = nil, now: Date = Date()) async throws -> [TaskDTO] {
        let (snapshot, ordered) = try await SharingAccess(user: user, db: db).snapshot()
        var visibleIDs = try ordered.filter { try snapshot.visibility($0).role != nil }.map { try $0.requireID() }
        if let projectID {
            guard visibleIDs.contains(projectID) else { throw Abort(.notFound) }
            visibleIDs = [projectID]
        }
        guard !visibleIDs.isEmpty else { return [] }
        var query = TodoTask.query(on: db).filter(\.$projectID ~~ visibleIDs)
        if overdue {
            query = query.join(TaskPlanning.self, on: \TodoTask.$id == \TaskPlanning.$id)
                .filter(\.$status != "done").filter(TaskPlanning.self, \.$dueAt < now)
        }
        if orphaned == true { query = query.filter(\.$status == "in_progress") }
        var tasks = try await query.sort(\.$createdAt).sort(\.$id).all()
        var orphanedIDs: Set<UUID>?
        if let wanted = orphaned {
            // Claims of the readable tasks only; sign-of-life lookups are batched (ClaimLiveness).
            var claims: [UUID: Date?] = [:]
            let candidateIDs = try tasks.filter { $0.status == "in_progress" }.map { try $0.requireID() }
            for start in stride(from: 0, to: candidateIDs.count, by: 400) {
                let chunk = Array(candidateIDs[start..<min(start + 400, candidateIDs.count)])
                for wf in try await TaskWorkflow.query(on: db).filter(\.$id ~~ chunk).filter(\.$claimedByID != nil).all() { claims[try wf.requireID()] = wf.claimedAt }
            }
            let signs = try await ClaimLiveness.lastSignOfLife(claims: claims, on: db)
            orphanedIDs = Set(claims.keys.filter { ClaimLiveness.isOrphaned(status: "in_progress", hasClaim: true, lastSignOfLife: signs[$0], now: now) })
            tasks = try tasks.filter { try (orphanedIDs?.contains($0.requireID()) ?? false) == wanted }
        }
        let ids = try tasks.map { try $0.requireID() }
        var planning: [UUID: TaskPlanning] = [:]
        for start in stride(from: 0, to: ids.count, by: 400) {
            let chunk = Array(ids[start..<min(start + 400, ids.count)])
            for row in try await TaskPlanning.query(on: db).filter(\.$id ~~ chunk).all() { planning[try row.requireID()] = row }
        }
        return try tasks.map {
            var dto = try TaskDTO($0)
            dto.planning = TaskPlanningSummary(planning[dto.id])
            if let orphanedIDs { dto.orphaned = orphanedIDs.contains(dto.id) }
            return dto
        }
    }

    private static func optionalBool(_ req: Request, _ key: String) throws -> Bool? {
        guard let raw = req.query[String.self, at: key] else { return nil }
        guard raw == "true" || raw == "false" else { throw Abort(.badRequest, reason: "invalid_\(key)") }
        return raw == "true"
    }

    /// Label names (sorted) of `owner`'s labels per task; assignments are private to their owner.
    static func labelNames(of taskIDs: [UUID], owner: UUID, on db: any Database) async throws -> [UUID: [String]] {
        var labels: [UUID: String] = [:]
        for label in try await DiscoveryLabel.query(on: db).filter(\.$ownerID == owner).all() { if let id = label.id { labels[id] = label.name } }
        guard !labels.isEmpty else { return [:] }
        var result: [UUID: [String]] = [:]
        var index = 0
        while index < taskIDs.count {
            let chunk = Array(taskIDs[index..<min(index + 400, taskIDs.count)])
            index += 400
            for link in try await DiscoveryTaskLabel.query(on: db).filter(\.$taskID ~~ chunk).filter(\.$labelID ~~ Array(labels.keys)).all() {
                if let name = labels[link.labelID] { result[link.taskID, default: []].append(name) }
            }
        }
        return result.mapValues { $0.sorted() }
    }

    @Sendable func createTask(_ req: Request) async throws -> Response {
        let user = try await req.requireUser()
        let body = try req.content.decode(CreateTaskRequest.self)
        let task = try await req.db.transaction { db in
            try await lockSharingGraph(on: db)
            return try await PlanningOperations.createTask(user: user, db: db, body: body)
        }
        return try await TaskDTO(task).encodeResponse(status: .created, for: req)
    }

    @Sendable func updateTask(_ req: Request) async throws -> TaskDTO {
        let user = try await req.requireUser()
        let body = try req.content.decode(UpdateTaskRequest.self)
        let taskID = try id(req)
        // Single implementation shared with PlanningCompletionMiddleware (which intercepts this route first).
        return try await req.db.transaction { db in
            try await PlanningService(user: user, db: db).update(taskID, body: body)
        }
    }

    @Sendable func deleteTask(_ req: Request) async throws -> HTTPStatus {
        let user = try await req.requireUser()
        let taskID = try id(req)
        return try await req.db.transaction { db in
            try await lockSharingGraph(on: db)
            try await PlanningOperations.deleteTask(user: user, db: db, id: taskID)
            return .noContent
        }
    }
}
