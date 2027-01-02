import Fluent
import Vapor

/// The priority list of one account (docs/konzepte/projekt-prioliste.md): four groups and one order over all projects.
/// A top-level project always has a row. A sub-project counts like the nearest ancestor with a row, unless it got an
/// own place under its current parent.
enum PriorityGroup: String, Codable, CaseIterable, Sendable {
    case first, important, background, paused
    var order: Int { Self.allCases.firstIndex(of: self)! }
}

struct PriorityEntry: Equatable, Sendable {
    let group: PriorityGroup
    /// 1-based number over all groups; sub-projects that count like their parent share its number.
    let rank: Int
    let inherited: Bool
}

/// Pure calculation over the projects the account sees and its stored state.
struct PriorityList {
    struct Node {
        let id: UUID
        /// Parent as the viewer sees it (`nil` when hidden).
        let parentID: UUID?
        let createdAt: Date?
    }

    /// Projects with a row, in list order.
    let rows: [(id: UUID, group: PriorityGroup)]
    private let anchors: [UUID: UUID]

    init(nodes: [Node], states: [UUID: ProjectUserState]) {
        let byID = Dictionary(nodes.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        func ownGroup(_ node: Node) -> PriorityGroup? {
            let state = states[node.id]
            // A place given below another parent is stale once the project was moved.
            guard node.parentID == nil || state?.priorityParentID == node.parentID else { return nil }
            return state?.priorityGroup.flatMap(PriorityGroup.init(rawValue:))
        }
        var listed: [(node: Node, group: PriorityGroup, rank: Int)] = []
        for node in nodes {
            let group = ownGroup(node)
            guard group != nil || node.parentID == nil else { continue }
            listed.append((node, group ?? .background, group == nil ? Int.max : states[node.id]?.priorityRank ?? Int.max))
        }
        // Without a stored rank the previous sibling order decides, then age.
        listed.sort { a, b in
            if a.group != b.group { return a.group.order < b.group.order }
            if a.rank != b.rank { return a.rank < b.rank }
            let pa = states[a.node.id]?.orderPosition ?? Int.max, pb = states[b.node.id]?.orderPosition ?? Int.max
            if pa != pb { return pa < pb }
            if a.node.createdAt != b.node.createdAt { return (a.node.createdAt ?? .distantPast) < (b.node.createdAt ?? .distantPast) }
            return a.node.id.uuidString < b.node.id.uuidString
        }
        rows = listed.map { ($0.node.id, $0.group) }
        let rowIDs = Set(rows.map(\.id))
        var anchors: [UUID: UUID] = [:]
        for node in nodes {
            var current = node, seen: Set<UUID> = []
            while !rowIDs.contains(current.id), seen.insert(current.id).inserted,
                  let parent = current.parentID.flatMap({ byID[$0] }) { current = parent }
            anchors[node.id] = current.id
        }
        self.anchors = anchors
    }

    /// Places of the projects in `subset` (`nil` = all), numbered without gaps: a connection with restricted projects
    /// learns nothing about the ones in between.
    func entries(only subset: Set<UUID>? = nil) -> [UUID: PriorityEntry] {
        let wanted = anchors.filter { subset?.contains($0.key) ?? true }
        let used = Set(wanted.values)
        var numbers: [UUID: (PriorityGroup, Int)] = [:]
        for row in rows where used.contains(row.id) { numbers[row.id] = (row.group, numbers.count + 1) }
        var result: [UUID: PriorityEntry] = [:]
        for (id, anchor) in wanted {
            guard let (group, rank) = numbers[anchor] else { continue }
            result[id] = PriorityEntry(group: group, rank: rank, inherited: anchor != id)
        }
        return result
    }
}

final class ProjectPriorityChange: Model, @unchecked Sendable {
    static let schema = "project_priority_changes"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "from_group") var fromGroup: String
    @Field(key: "from_rank") var fromRank: Int
    @Field(key: "to_group") var toGroup: String
    @Field(key: "to_rank") var toRank: Int
    /// `person` | `connection`
    @Field(key: "actor_type") var actorType: String
    @OptionalField(key: "actor_name") var actorName: String?
    @Field(key: "created_at") var createdAt: Date
    init() {}
}

struct CreateProjectPriorities: AsyncMigration {
    func prepare(on db: any Database) async throws {
        // One ALTER per column: SQLite cannot add several columns in one statement.
        try await db.schema(ProjectUserState.schema).field("priority_group", .string).update()
        try await db.schema(ProjectUserState.schema).field("priority_rank", .int).update()
        try await db.schema(ProjectUserState.schema).field("priority_parent_id", .uuid).update()
        try await db.schema(ProjectPriorityChange.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("from_group", .string, .required)
            .field("from_rank", .int, .required)
            .field("to_group", .string, .required)
            .field("to_rank", .int, .required)
            .field("actor_type", .string, .required)
            .field("actor_name", .string)
            .field("created_at", .datetime, .required)
            .create()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(ProjectPriorityChange.schema).delete()
        for column in ["priority_parent_id", "priority_rank", "priority_group"] {
            try await db.schema(ProjectUserState.schema).deleteField(.string(column)).update()
        }
    }
}

// MARK: - REST shapes

/// Body of `PUT /v1/projects/{id}/priority`. Both keys are required; `group: null` gives the own place back.
struct ProjectPriorityRequest: Decodable {
    let group: PriorityGroup?
    let afterProjectID: UUID?

    private enum Keys: String, CodingKey { case group, afterProjectID }

    init(group: PriorityGroup?, afterProjectID: UUID?) { self.group = group; self.afterProjectID = afterProjectID }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        guard c.contains(.group), c.contains(.afterProjectID) else { throw Abort(.badRequest, reason: "invalid_priority") }
        if try c.decodeNil(forKey: .group) { group = nil } else {
            guard let value = try? c.decode(PriorityGroup.self, forKey: .group) else { throw Abort(.badRequest, reason: "invalid_group") }
            group = value
        }
        if try c.decodeNil(forKey: .afterProjectID) { afterProjectID = nil } else {
            guard let value = try? c.decode(UUID.self, forKey: .afterProjectID) else { throw Abort(.badRequest, reason: "invalid_afterProjectID") }
            afterProjectID = value
        }
    }
}

struct ProjectPriorityDTO: Content {
    let projectID: UUID
    let priorityGroup: String
    let priorityRank: Int
    let priorityInherited: Bool
}

struct ProjectPriorityResponse: Content {
    let items: [ProjectPriorityDTO]
}

struct ProjectPriorityChangeDTO: Content {
    let projectID: UUID
    let projectName: String
    let fromGroup: String
    let fromRank: Int
    let toGroup: String
    let toRank: Int
    let actorType: String
    let actorName: String?
    let createdAt: Date
}

struct ProjectPriorityChangeList: Content {
    let items: [ProjectPriorityChangeDTO]
}

// MARK: - Service

/// Who moved a project, as the history shows it.
enum PriorityActor: Sendable {
    case person
    case connection(String)
}

/// Reads and writes of the own list. Writes take the sharing-graph lock first, like the sibling order.
struct ProjectPriorityService: Sendable {
    static let historyLimit = 20

    let user: User
    let db: any Database

    private struct Snapshot {
        let projects: [UUID: Project]
        let nodes: [PriorityList.Node]
        let states: [UUID: ProjectUserState]
        var list: PriorityList { PriorityList(nodes: nodes, states: states) }
    }

    static func nodes(_ visible: [Project]) -> [PriorityList.Node] {
        let ids = Set(visible.compactMap(\.id))
        return visible.map { p in
            PriorityList.Node(id: p.id!, parentID: p.parentID.flatMap { ids.contains($0) ? $0 : nil }, createdAt: p.createdAt)
        }
    }

    private func snapshot() async throws -> Snapshot {
        let visible = try await ProjectAccess(user: user, db: db).visibleProjects()
        return Snapshot(projects: Dictionary(visible.map { ($0.id!, $0) }, uniquingKeysWith: { a, _ in a }),
                        nodes: Self.nodes(visible), states: try await ProjectUserState.states(of: user, on: db))
    }

    /// Places of everything the account sees, or of `subset` numbered on its own.
    func entries(only subset: Set<UUID>? = nil) async throws -> [UUID: PriorityEntry] { try await snapshot().list.entries(only: subset) }

    /// "Project X into group Y behind project Z" (`after == nil` = top of the group). `group == nil` gives the own
    /// place back. Returns the places of all visible projects.
    @discardableResult
    func move(_ projectID: UUID, group: PriorityGroup?, after: UUID?, actor: PriorityActor) async throws -> [UUID: PriorityEntry] {
        try await lockSharingGraph(on: db)
        let groupless = group == nil
        guard after != projectID, !groupless || after == nil else { throw Abort(.badRequest, reason: "invalid_after_project") }
        var before = try await snapshot()
        guard before.projects[projectID] != nil else { throw Abort(.notFound) }
        if let after, before.projects[after] == nil { throw Abort(.notFound) }
        let old = before.list.entries()

        var states = before.states
        let target = try await row(projectID, in: &states)
        // A top-level project always has a row: giving its place back puts it at the end of "background".
        let isTopLevel = before.nodes.first { $0.id == projectID }?.parentID == nil
        if let group = group ?? (isTopLevel ? .background : nil) {
            var rows = before.list.rows.filter { $0.id != projectID }
            let index: Int
            if isTopLevel, groupless {
                index = rows.firstIndex { $0.group.order > group.order } ?? rows.count
            } else if let after {
                guard let i = rows.firstIndex(where: { $0.id == after && $0.group == group }) else {
                    throw Abort(.conflict, reason: "priority_conflict")
                }
                index = i + 1
            } else {
                index = rows.firstIndex { $0.group.order >= group.order } ?? rows.count
            }
            rows.insert((projectID, group), at: index)
            try await store(rows, states: &states, nodes: before.nodes)
        } else {
            target.priorityGroup = nil; target.priorityRank = nil; target.priorityParentID = nil
            try await target.save(on: db)
        }
        before = Snapshot(projects: before.projects, nodes: before.nodes, states: states)
        try await alignSiblingOrder(before.list.entries(), states: &states, nodes: before.nodes)

        let new = Snapshot(projects: before.projects, nodes: before.nodes, states: states).list.entries()
        for (id, entry) in new where old[id] != entry {
            try await SyncRecorder.recordUpsert(type: "project", id: id, projectID: id, on: db)
        }
        if let from = old[projectID], let to = new[projectID], from != to {
            try await record(projectID, from: from, to: to, actor: actor)
        }
        return new
    }

    /// Translates a changed sibling position (`PUT /v1/projects/{id}/position`) into the list: the project goes behind
    /// its new predecessor, or before its new successor. `previous` are the places before the position was written.
    func follow(_ projectID: UUID, previousSibling: UUID?, nextSibling: UUID?, previous: [UUID: PriorityEntry],
                actor: PriorityActor) async throws {
        guard let mine = previous[projectID], !mine.inherited else { return }
        let before = previousSibling.flatMap { previous[$0] }.flatMap { $0.inherited ? nil : $0 }
        let after = nextSibling.flatMap { previous[$0] }.flatMap { $0.inherited ? nil : $0 }
        // Already between its new neighbours: nothing to translate.
        if (before.map { $0.rank < mine.rank } ?? true) && (after.map { mine.rank < $0.rank } ?? true) { return }
        if let previousSibling, let before {
            try await move(projectID, group: before.group, after: previousSibling, actor: actor)
        } else if let nextSibling, let after {
            let rows = try await snapshot().list.rows.filter { $0.id != projectID }
            guard let i = rows.firstIndex(where: { $0.id == nextSibling }) else { return }
            let predecessor = i > 0 && rows[i - 1].group == after.group ? rows[i - 1].id : nil
            try await move(projectID, group: after.group, after: predecessor, actor: actor)
        }
    }

    func history() async throws -> [ProjectPriorityChangeDTO] {
        let visible = try await ProjectAccess(user: user, db: db).visibleProjects()
        let names = Dictionary(visible.map { ($0.id!, $0.name) }, uniquingKeysWith: { a, _ in a })
        let rows = try await ProjectPriorityChange.query(on: db)
            .filter(\.$userID == user.requireID())
            .filter(\.$projectID ~~ Array(names.keys))
            .sort(\.$createdAt, .descending)
            .limit(Self.historyLimit)
            .all()
        return rows.map {
            ProjectPriorityChangeDTO(projectID: $0.projectID, projectName: names[$0.projectID] ?? "",
                fromGroup: $0.fromGroup, fromRank: $0.fromRank, toGroup: $0.toGroup, toRank: $0.toRank,
                actorType: $0.actorType, actorName: $0.actorName, createdAt: $0.createdAt)
        }
    }

    // MARK: Helpers

    private func row(_ projectID: UUID, in states: inout [UUID: ProjectUserState]) async throws -> ProjectUserState {
        if let existing = states[projectID] { return existing }
        let row = ProjectUserState(userID: try user.requireID(), projectID: projectID)
        try await row.save(on: db)
        states[projectID] = row
        return row
    }

    /// Writes group and rank of every row, so that the order no longer depends on defaults.
    private func store(_ rows: [(id: UUID, group: PriorityGroup)], states: inout [UUID: ProjectUserState],
                       nodes: [PriorityList.Node]) async throws {
        let parents = Dictionary(nodes.map { ($0.id, $0.parentID) }, uniquingKeysWith: { a, _ in a })
        for (rank, entry) in rows.enumerated() {
            let state = try await row(entry.id, in: &states)
            let parent = parents[entry.id] ?? nil
            guard state.priorityGroup != entry.group.rawValue || state.priorityRank != rank || state.priorityParentID != parent else { continue }
            state.priorityGroup = entry.group.rawValue; state.priorityRank = rank; state.priorityParentID = parent
            try await state.save(on: db)
        }
    }

    /// One order: the sibling position (what the Apple app and `GET /v1/projects` clients sort by) follows the list.
    private func alignSiblingOrder(_ entries: [UUID: PriorityEntry], states: inout [UUID: ProjectUserState],
                                   nodes: [PriorityList.Node]) async throws {
        for (_, siblings) in Dictionary(grouping: nodes, by: \.parentID) where siblings.count > 1 {
            let sorted = siblings.sorted { a, b in
                let ra = entries[a.id]?.rank ?? Int.max, rb = entries[b.id]?.rank ?? Int.max
                if ra != rb { return ra < rb }
                let pa = states[a.id]?.orderPosition ?? Int.max, pb = states[b.id]?.orderPosition ?? Int.max
                if pa != pb { return pa < pb }
                if a.createdAt != b.createdAt { return (a.createdAt ?? .distantPast) < (b.createdAt ?? .distantPast) }
                return a.id.uuidString < b.id.uuidString
            }
            for (position, node) in sorted.enumerated() {
                let state = try await row(node.id, in: &states)
                guard state.orderPosition != position else { continue }
                state.orderPosition = position
                try await state.save(on: db)
                try await SyncRecorder.recordUpsert(type: "project", id: node.id, projectID: node.id, on: db)
            }
        }
    }

    private func record(_ projectID: UUID, from: PriorityEntry, to: PriorityEntry, actor: PriorityActor) async throws {
        let change = ProjectPriorityChange()
        change.userID = try user.requireID(); change.projectID = projectID
        change.fromGroup = from.group.rawValue; change.fromRank = from.rank
        change.toGroup = to.group.rawValue; change.toRank = to.rank
        switch actor {
        case .person: change.actorType = "person"; change.actorName = nil
        case .connection(let name): change.actorType = "connection"; change.actorName = name
        }
        change.createdAt = Date()
        try await change.save(on: db)
    }
}
