import Fluent
import FluentSQL
import SQLKit
import Vapor

/// ADR 0037 (card BEF08998, part 3): a connection's grant and a brain mandate select projects by an explicit list and,
/// optionally, a rule: groups, "all owned except", exclusions. THIS FILE is the only place that turns a selection into
/// projects; every check works on its result. Without a rule row the selection is the explicit list (the form before).
struct SelectionRule: Equatable, Codable, Sendable {
    static let selected = "selected", allExcept = "all_except"
    var mode: String = SelectionRule.selected
    var groupIDs: [UUID] = []
    var excludedProjectIDs: [UUID] = []
    var excludedGroupIDs: [UUID] = []
    /// Card BBD9F607 (ADR 0056), connections only: explicitly chosen projects whose sub-projects belong to the selection, later
    /// ones included. Always a subset of the explicit list.
    var subtreeProjectIDs: [UUID] = []
    /// The person saved this choice in a form that asks about sub-projects. Until then the old meaning stays: no sub-projects,
    /// and "all mine" without managed team projects. The app suggests the new one the next time the choice is opened.
    var subtreesDecided = false
    /// Nothing beyond the explicit list: not stored.
    var isPlain: Bool {
        mode == Self.selected && groupIDs.isEmpty && excludedProjectIDs.isEmpty && excludedGroupIDs.isEmpty
            && subtreeProjectIDs.isEmpty && !subtreesDecided
    }
    /// The reach can grow without another edit of this selection.
    var canGrow: Bool { mode == Self.allExcept || !groupIDs.isEmpty || !subtreeProjectIDs.isEmpty }
    /// Whether the selection names anything at all (an empty group still counts: it may get members).
    static func namesSomething(_ explicit: [UUID], _ rule: SelectionRule?) -> Bool {
        !explicit.isEmpty || rule.map { $0.mode == allExcept || !$0.groupIDs.isEmpty } == true
    }
}

extension SelectionRule {
    /// Tolerant towards payloads written before the sub-project fields existed (`OAuthTakeover.Offer`).
    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        mode = try c.decode(String.self, forKey: .mode)
        groupIDs = try c.decode([UUID].self, forKey: .groupIDs)
        excludedProjectIDs = try c.decode([UUID].self, forKey: .excludedProjectIDs)
        excludedGroupIDs = try c.decode([UUID].self, forKey: .excludedGroupIDs)
        subtreeProjectIDs = try c.decodeIfPresent([UUID].self, forKey: .subtreeProjectIDs) ?? []
        subtreesDecided = try c.decodeIfPresent(Bool.self, forKey: .subtreesDecided) ?? false
    }
}

/// The `selection` object of a request; absent keys mean empty.
struct SelectionInput: Content {
    var mode: String?
    var groupIDs: [UUID]?
    var excludedProjectIDs: [UUID]?
    var excludedGroupIDs: [UUID]?
    /// Absent: the client does not know sub-projects; a stored choice about them stays.
    var subtreeProjectIDs: [UUID]?
}

/// The `selection` object of a response: the rule plus the explicitly chosen projects.
struct SelectionDTO: Content {
    let mode: String
    let projectIDs: [UUID]
    let groupIDs: [UUID]
    let excludedProjectIDs: [UUID]
    let excludedGroupIDs: [UUID]
    let subtreeProjectIDs: [UUID]
    let subtreesDecided: Bool
    init?(explicit: [UUID], rule: SelectionRule?) {
        guard let rule else { return nil }
        mode = rule.mode; projectIDs = explicit; groupIDs = rule.groupIDs
        excludedProjectIDs = rule.excludedProjectIDs; excludedGroupIDs = rule.excludedGroupIDs
        subtreeProjectIDs = rule.subtreeProjectIDs; subtreesDecided = rule.subtreesDecided
    }
}

enum SelectionLimits {
    static let maxGroups = 50
    static let maxMembers = 200
    /// A `var` only so tests can lower it (tests run serially); nothing else writes it.
    nonisolated(unsafe) static var maxExcluded = 500
}

// MARK: Models

/// A named set of projects, managed by the person only (REST with a session; agents can only read it).
final class ProjectGroup: Model, @unchecked Sendable {
    static let schema = "project_groups"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "name") var name: String
    /// Lowercased name; unique per person.
    @Field(key: "name_key") var nameKey: String
    @Field(key: "created_at") var createdAt: Date
    @Field(key: "updated_at") var updatedAt: Date
    init() {}
}

final class ProjectGroupMember: Model, @unchecked Sendable {
    static let schema = "project_group_members"
    @ID(key: .id) var id: UUID?
    @Field(key: "group_id") var groupID: UUID
    @Field(key: "project_id") var projectID: UUID
    init() {}
    init(groupID: UUID, projectID: UUID) { self.groupID = groupID; self.projectID = projectID }
}

/// The rule of one grant or mandate; `id` is the id of that grant or mandate.
final class ProjectSelectionRow: Model, @unchecked Sendable {
    static let schema = "project_selections"
    @ID(custom: .id, generatedBy: .user) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "mode") var mode: String
    @Field(key: "group_ids") var groupIDs: [UUID]
    @Field(key: "excluded_project_ids") var excludedProjectIDs: [UUID]
    @Field(key: "excluded_group_ids") var excludedGroupIDs: [UUID]
    /// nil in both: saved before card BBD9F607.
    @OptionalField(key: "subtree_project_ids") var subtreeProjectIDs: [UUID]?
    @OptionalField(key: "subtrees_decided") var subtreesDecided: Bool?
    init() {}
    var rule: SelectionRule {
        SelectionRule(mode: mode, groupIDs: groupIDs, excludedProjectIDs: excludedProjectIDs, excludedGroupIDs: excludedGroupIDs,
                      subtreeProjectIDs: subtreeProjectIDs ?? [], subtreesDecided: subtreesDecided ?? false)
    }
}

/// A project a connection created (MCP `create_project`). "All owned" never includes it: an agent must not widen another
/// connection's selection or a mandate by creating projects. The person includes it through a group or by choosing it.
final class AgentCreatedProject: Model, @unchecked Sendable {
    static let schema = "agent_created_projects"
    /// The project.
    @ID(custom: .id, generatedBy: .user) var id: UUID?
    @Field(key: "grant_id") var grantID: UUID
    init() {}
    init(projectID: UUID, grantID: UUID) { id = projectID; self.grantID = grantID }
}

/// Only new tables: existing grants and mandates stay byte for byte and keep their meaning (explicit list).
struct CreateProjectGroups: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ProjectGroup.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("name", .string, .required).field("name_key", .string, .required)
            .field("created_at", .datetime, .required).field("updated_at", .datetime, .required)
            .unique(on: "user_id", "name_key").create()
        try await db.schema(ProjectGroupMember.schema).id()
            .field("group_id", .uuid, .required, .references(ProjectGroup.schema, "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .unique(on: "group_id", "project_id").create()
        try await db.schema(ProjectSelectionRow.schema).field("id", .uuid, .identifier(auto: false))
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("mode", .string, .required).field("group_ids", .json, .required)
            .field("excluded_project_ids", .json, .required).field("excluded_group_ids", .json, .required).create()
        try await db.schema(AgentCreatedProject.schema)
            .field("id", .uuid, .identifier(auto: false), .references("projects", "id", onDelete: .cascade))
            .field("grant_id", .uuid, .required).create()
    }
    func revert(on db: any Database) async throws {
        for table in [AgentCreatedProject.schema, ProjectSelectionRow.schema, ProjectGroupMember.schema, ProjectGroup.schema] {
            try await db.schema(table).delete()
        }
    }
}

/// Card BBD9F607: additive; stored rules keep nil and so their meaning.
struct AddSelectionSubtrees: AsyncMigration {
    func prepare(on db: any Database) async throws {
        // One column per statement: SQLite takes no more.
        try await db.schema(ProjectSelectionRow.schema).field("subtree_project_ids", .json).update()
        try await db.schema(ProjectSelectionRow.schema).field("subtrees_decided", .bool).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(ProjectSelectionRow.schema).deleteField("subtrees_decided").update()
        try await db.schema(ProjectSelectionRow.schema).deleteField("subtree_project_ids").update()
    }
}

// MARK: Resolution

/// Rows with `column IN values`, read with `FOR UPDATE` (MariaDB). A plain read inside a transaction could still see an
/// older snapshot and miss a removal that was committed before the caller got its locks.
private func rows<M: Model>(_ type: M.Type, column: String, in values: [UUID], locking: Bool, on db: any Database) async throws -> [M] {
    guard !values.isEmpty else { return [] }
    guard let sql = db as? any SQLDatabase else { throw Abort(.internalServerError) }
    let lock = locking && sql.dialect.name != "sqlite" ? " FOR UPDATE" : ""
    let binds = values.sorted { $0.uuidString < $1.uuidString }
    return try await sql.raw("SELECT * FROM \(ident: M.schema) WHERE \(ident: column) IN (\(binds: binds)) ORDER BY \(ident: column)\(unsafeRaw: lock)")
        .all().map { try $0.decode(fluentModel: M.self) }
}

/// Resolves selections of ONE person. Create a new one for every check; it caches the sharing graph for its lifetime.
struct ProjectSelectionResolver {
    let userID: UUID
    let db: any Database
    /// True inside a deciding or writing transaction that already holds the grant or mandate row lock.
    var locking = false
    private struct Graph {
        let snapshot: SharingSnapshot
        let agentCreated: Set<UUID>
        let children: [UUID: [UUID]]
    }
    private var graph: Graph?

    init(userID: UUID, db: any Database, locking: Bool = false) {
        self.userID = userID; self.db = db; self.locking = locking
    }

    func rule(of subjectID: UUID) async throws -> SelectionRule? {
        try await rows(ProjectSelectionRow.self, column: "id", in: [subjectID], locking: locking, on: db).first?.rule
    }

    private mutating func loadGraph() async throws -> Graph {
        if let graph { return graph }
        guard let user = try await User.find(userID, on: db) else { throw Abort(.notFound) }
        let (snapshot, _) = try await SharingAccess(user: user, db: db).snapshot()
        let created = try await AgentCreatedProject.query(on: db).filter(\.$id ~~ Array(snapshot.projects.keys)).all()
        var children: [UUID: [UUID]] = [:]
        for (id, project) in snapshot.projects { if let parent = project.parentID { children[parent, default: []].append(id) } }
        let loaded = Graph(snapshot: snapshot, agentCreated: Set(created.compactMap(\.id)), children: children)
        graph = loaded
        return loaded
    }

    private mutating func readable(_ id: UUID) async throws -> Bool {
        let snapshot = try await loadGraph().snapshot
        guard let project = snapshot.projects[id] else { return false }
        return try snapshot.visibility(project).role != nil
    }

    /// Projects of this person's groups among `groupIDs` (groups of other people and deleted ones have none).
    func members(of groupIDs: [UUID]) async throws -> Set<UUID> {
        let own = try await rows(ProjectGroup.self, column: "id", in: groupIDs, locking: locking, on: db).filter { $0.userID == userID }
        return Set(try await rows(ProjectGroupMember.self, column: "group_id", in: own.compactMap(\.id), locking: locking, on: db).map(\.projectID))
    }

    /// The sub-projects of `roots` at any depth. A deselected project and one the person cannot read end the branch: nothing below
    /// them arrives through a tick further up.
    mutating func descendants(of roots: Set<UUID>, without excluded: Set<UUID>) async throws -> Set<UUID> {
        let children = try await loadGraph().children
        var found = Set<UUID>(), visited = Set<UUID>(), open = Array(roots)
        while let id = open.popLast() {
            guard visited.insert(id).inserted, !excluded.contains(id), try await readable(id) else { continue }
            if !roots.contains(id) { found.insert(id) }
            open.append(contentsOf: children[id] ?? [])
        }
        return found
    }

    /// Projects the person owns, split into those "all" includes and those it leaves out: created by a connection, or created
    /// by someone else and handed over (`projects.owner_id` is the creator and never follows a transfer). Without consent
    /// another person must not widen the person's "all except" grants and mandate. `managedTeams` (card BBD9F607): projects of
    /// a team count too when the person manages them.
    private mutating func owned(managedTeams: Bool) async throws -> (auto: Set<UUID>, leftOut: Set<UUID>) {
        let graph = try await loadGraph()
        let snapshot = graph.snapshot, created = graph.agentCreated
        var mine = Set<UUID>(), handedOver = Set<UUID>()
        for (id, project) in snapshot.projects {
            let row = snapshot.sharing[id]
            if managedTeams, row?.ownerType == "team", try snapshot.visibility(project).role == .manage { mine.insert(id); continue }
            guard (row?.ownerType ?? "person") == "person", (row?.ownerID ?? project.ownerID) == userID else { continue }
            if project.ownerID == userID { mine.insert(id) } else { handedOver.insert(id) }
        }
        return (mine.subtracting(created), mine.intersection(created).union(handedOver))
    }

    /// The resolution: (explicit + groups + "all owned" + ticked sub-projects) minus excluded projects and groups, cut with what the person can
    /// read now. Exclusion always wins. Explicit projects keep their order, the rest follows sorted.
    mutating func resolve(explicit: [UUID], rule: SelectionRule?) async throws -> [UUID] {
        var candidates = Set(explicit)
        var excluded = Set<UUID>()
        if let rule {
            // Locking reads (groups) before the first plain read (sharing graph): MariaDB snapshot isolation.
            candidates.formUnion(try await members(of: rule.groupIDs))
            excluded = Set(rule.excludedProjectIDs).union(try await members(of: rule.excludedGroupIDs))
            if rule.mode == SelectionRule.allExcept { candidates.formUnion(try await owned(managedTeams: rule.subtreesDecided).auto) }
            let roots = Set(rule.subtreeProjectIDs).intersection(explicit)
            if !roots.isEmpty { candidates.formUnion(try await descendants(of: roots, without: excluded)) }
        }
        candidates.subtract(excluded)
        var seen = Set<UUID>(), out: [UUID] = []
        for id in explicit + candidates.sorted(by: { $0.uuidString < $1.uuidString }) where candidates.contains(id) && seen.insert(id).inserted {
            if try await readable(id) { out.append(id) }
        }
        return out
    }

    /// Own projects an "all" selection leaves out (agent-created or handed over by someone else; for the preview).
    mutating func leftOutByAll(explicit: [UUID], rule: SelectionRule?) async throws -> [UUID] {
        guard let rule, rule.mode == SelectionRule.allExcept else { return [] }
        let included = Set(try await resolve(explicit: explicit, rule: rule))
        let excluded = Set(rule.excludedProjectIDs).union(try await members(of: rule.excludedGroupIDs))
        return try await owned(managedTeams: rule.subtreesDecided).leftOut.subtracting(included).subtracting(excluded).sorted { $0.uuidString < $1.uuidString }
    }

    mutating func projects(of grant: OAuthGrant) async throws -> [UUID] {
        try await resolve(explicit: grant.explicitProjects, rule: try await rule(of: grant.requireID()))
    }

    mutating func projects(of mandate: BrainMandate) async throws -> [UUID] {
        try await resolve(explicit: mandate.explicitProjects, rule: try await rule(of: mandate.requireID()))
    }

    /// Read-only description for MCP (`get_connection`): mode, chosen and excluded groups by name, excluded projects only as a
    /// count (their ids could name projects outside the connection's reach).
    func describe(_ rule: SelectionRule?) async throws -> [String: JSONValue] {
        let rule = rule ?? SelectionRule()
        let named = try await rows(ProjectGroup.self, column: "id", in: rule.groupIDs + rule.excludedGroupIDs, locking: false, on: db)
            .filter { $0.userID == userID }
        func groups(_ ids: [UUID]) -> JSONValue {
            .array(named.filter { $0.id.map(ids.contains) ?? false }.sorted { $0.nameKey < $1.nameKey }
                .map { .object(["id": .string($0.id?.uuidString ?? ""), "name": .string($0.name)]) })
        }
        return ["mode": .string(rule.mode), "groups": groups(rule.groupIDs), "excludedGroups": groups(rule.excludedGroupIDs),
                "excludedProjectCount": .number(Double(rule.excludedProjectIDs.count))]
    }

    /// Checks a requested rule: known mode, bounded, and every group is the person's own (404 otherwise).
    /// Single-project removals (`OAuthGrant.exclude`) may push the exclusions past `maxExcluded`; narrowing must
    /// never fail, so a rule may keep as many exclusions as the stored one (`previous`) has, it just may not grow past both.
    /// The preview passes `.max`: it stores nothing and can never widen a selection.
    /// `subtreesOf`: the explicit projects of a connection; nil (mandates) refuses ticks for sub-projects.
    /// `chosenBefore`: the explicit projects stored so far; what is missing in `explicit` was taken off the list by the person.
    func validate(_ input: SelectionInput?, previous: SelectionRule? = nil, excludedLimit: Int? = nil,
                  subtreesOf explicit: [UUID]? = nil, chosenBefore: Set<UUID> = []) async throws -> SelectionRule? {
        guard let input else { return withoutRule(previous, explicit: explicit, dropped: chosenBefore.subtracting(explicit ?? [])) }
        guard explicit != nil || input.subtreeProjectIDs == nil else { throw Abort(.badRequest, reason: "invalid_selection") }
        let subtrees = explicit == nil ? [] : Set(input.subtreeProjectIDs ?? previous?.subtreeProjectIDs ?? []).intersection(explicit ?? [])
        let decided = explicit != nil && (input.subtreeProjectIDs != nil || previous?.subtreesDecided == true)
        let mode = input.mode ?? SelectionRule.selected
        let groups = Set(input.groupIDs ?? []), excluded = Set(input.excludedProjectIDs ?? []), excludedGroups = Set(input.excludedGroupIDs ?? [])
        let maxExcluded = excludedLimit ?? max(SelectionLimits.maxExcluded, previous?.excludedProjectIDs.count ?? 0)
        guard [SelectionRule.selected, SelectionRule.allExcept].contains(mode), groups.count <= SelectionLimits.maxGroups,
              excludedGroups.count <= SelectionLimits.maxGroups, excluded.count <= maxExcluded else {
            throw Abort(.badRequest, reason: "invalid_selection")
        }
        let named = Array(groups.union(excludedGroups))
        let own = try await rows(ProjectGroup.self, column: "id", in: named, locking: locking, on: db).filter { $0.userID == userID }
        guard own.count == named.count else { throw Abort(.notFound) }
        let sorted: (Set<UUID>) -> [UUID] = { $0.sorted { $0.uuidString < $1.uuidString } }
        var rule = SelectionRule(mode: mode, groupIDs: sorted(groups), excludedProjectIDs: sorted(excluded), excludedGroupIDs: sorted(excludedGroups),
                                 subtreeProjectIDs: sorted(subtrees), subtreesDecided: decided)
        if input.subtreeProjectIDs == nil, let explicit, let previous, !subtrees.isEmpty {
            try await keepDeselected(in: &rule, previous: previous, explicit: Set(explicit), chosenBefore: chosenBefore)
        }
        return rule.isPlain ? nil : rule
    }

    /// A rule from a client that does not know the ticks (the Apple app) while one stays: what the person took off the list below
    /// a ticked project is excluded, or the tick would bring it back. Such a client empties the exclusions when it switches the
    /// mode, and a repeated request no longer names what the first one took away. So the stored exclusions below a tick stay in
    /// both modes until the person chooses the project by name again.
    private func keepDeselected(in rule: inout SelectionRule, previous: SelectionRule, explicit: Set<UUID>, chosenBefore: Set<UUID>) async throws {
        var excluded = Set(rule.excludedProjectIDs)
        if rule.mode == SelectionRule.selected {
            // This mode has no field for exclusions there: they come back as stored, a project newly named is chosen again.
            excluded.subtract(explicit.subtracting(chosenBefore).intersection(previous.excludedProjectIDs))
        }
        let deselected = chosenBefore.union(previous.excludedProjectIDs).subtracting(explicit)
        excluded.formUnion(try await below(Set(rule.subtreeProjectIDs), among: deselected))
        rule.excludedProjectIDs = excluded.sorted { $0.uuidString < $1.uuidString }
        rule.excludedGroupIDs = Set(rule.excludedGroupIDs).union(previous.excludedGroupIDs).subtracting(rule.groupIDs)
            .sorted { $0.uuidString < $1.uuidString }
    }

    /// Whether the rule could bring back a project it does not reach at the moment: below a tick, or, once the person can read it
    /// again, through a chosen group or "all except".
    mutating func wouldReturn(_ id: UUID, rule: SelectionRule?) async throws -> Bool {
        guard let rule else { return false }
        if try await !below(Set(rule.subtreeProjectIDs), among: [id]).isEmpty { return true }
        guard try await !readable(id) else { return false }
        if try await members(of: rule.groupIDs).contains(id) { return true }
        guard rule.mode == SelectionRule.allExcept else { return false }
        return try await Project.find(id, on: db) != nil
    }

    /// Those of `ids` that lie below one of `ticked`, by the stored tree alone and whatever the person can read now: a later share
    /// must not bring back what was taken away.
    func below(_ ticked: Set<UUID>, among ids: Set<UUID>) async throws -> Set<UUID> {
        guard !ticked.isEmpty else { return [] }
        var parents: [UUID: UUID] = [:], seen = Set<UUID>(), level = ids
        while !level.isEmpty {
            seen.formUnion(level)
            for chunk in Array(level).chunked(into: 500) {
                for p in try await Project.query(on: db).filter(\.$id ~~ chunk).all() { parents[try p.requireID()] = p.parentID }
            }
            level = Set(level.compactMap { parents[$0] }).subtracting(seen)
        }
        return ids.filter { id in
            var up = parents[id], passed: Set<UUID> = [id]
            while let parent = up, passed.insert(parent).inserted {
                if ticked.contains(parent) { return true }
                up = parents[parent]
            }
            return false
        }
    }

    /// A request without a `selection` (the Apple app sends a plain list that way): the list replaces groups and "all except", but the
    /// client does not know the ticks, so they stay for projects still chosen. While one stays, so does what was deselected, and
    /// what the person takes off the list (`dropped`) joins it, or the tick would bring it back. A project the list names is
    /// chosen again with its branch, the same as ticking it in the app; an excluded group stays excluded.
    private func withoutRule(_ previous: SelectionRule?, explicit: [UUID]?, dropped: Set<UUID>) -> SelectionRule? {
        guard let explicit, let previous else { return nil }
        var rule = SelectionRule()
        rule.subtreesDecided = previous.subtreesDecided
        rule.subtreeProjectIDs = previous.subtreeProjectIDs.filter(explicit.contains)
        if !rule.subtreeProjectIDs.isEmpty {
            rule.excludedProjectIDs = Set(previous.excludedProjectIDs).union(dropped).subtracting(explicit).sorted { $0.uuidString < $1.uuidString }
            rule.excludedGroupIDs = previous.excludedGroupIDs
        }
        return rule.isPlain ? nil : rule
    }

    /// Stores or removes the rule of a grant or mandate. The caller holds its row lock.
    func store(_ rule: SelectionRule?, of subjectID: UUID) async throws {
        let row = try await rows(ProjectSelectionRow.self, column: "id", in: [subjectID], locking: locking, on: db).first
        guard let rule, !rule.isPlain else { try await row?.delete(on: db); return }
        let target = row ?? ProjectSelectionRow()
        if row == nil { target.id = subjectID; target.userID = userID }
        target.mode = rule.mode; target.groupIDs = rule.groupIDs
        target.excludedProjectIDs = rule.excludedProjectIDs; target.excludedGroupIDs = rule.excludedGroupIDs
        target.subtreeProjectIDs = rule.subtreeProjectIDs; target.subtreesDecided = rule.subtreesDecided
        try await target.save(on: db)
    }
}

/// What one change did to the stored choice of a connection.
struct SelectionDelta: Codable {
    struct Lists: Codable {
        var explicit: Set<UUID>, subtrees: Set<UUID>, excluded: Set<UUID>
        func subtracting(_ other: Lists) -> Lists {
            .init(explicit: explicit.subtracting(other.explicit), subtrees: subtrees.subtracting(other.subtrees), excluded: excluded.subtracting(other.excluded))
        }
    }
    let gained: Lists, lost: Lists
    init(from before: Lists, to after: Lists) { gained = after.subtracting(before); lost = before.subtracting(after) }
}

/// Security review of card BBD9F607: moving a project below a ticked one brings it, and what is created below it later, into that
/// connection. The person may do that, an agent may not: it would hand itself or another connection projects nobody released.
enum SubtreeReach {
    struct Reach {
        /// What the connection reaches now.
        var projects: Set<UUID>
        /// The projects whose later sub-projects it will reach: the ticked ones and everything below them.
        var growing: Set<UUID>
    }

    /// Every connection with ticks, those of other people sharing the tree included, and ended ones, which a new sign-in could
    /// bring back. The caller holds the sharing graph lock.
    static func snapshot(on db: any Database) async throws -> [UUID: Reach] {
        let stored = try await ProjectSelectionRow.query(on: db).filter(\.$subtreeProjectIDs != .null).all()
        var rules: [UUID: SelectionRule] = [:]
        for row in stored where !row.rule.subtreeProjectIDs.isEmpty { rules[try row.requireID()] = row.rule }
        guard !rules.isEmpty else { return [:] }
        let grants = try await OAuthGrant.query(on: db).filter(\.$id ~~ Array(rules.keys)).all()
        var out: [UUID: Reach] = [:]
        for (userID, own) in Dictionary(grouping: grants, by: \.userID) {
            // One per person: it keeps that person's sharing graph.
            var resolver = ProjectSelectionResolver(userID: userID, db: db)
            for grant in own {
                let id = try grant.requireID()
                guard let rule = rules[id] else { continue }
                let projects = Set(try await resolver.resolve(explicit: grant.explicitProjects, rule: rule))
                let ticked = Set(rule.subtreeProjectIDs)
                let excluded = Set(rule.excludedProjectIDs).union(try await resolver.members(of: rule.excludedGroupIDs))
                let below = try await resolver.descendants(of: ticked, without: excluded)
                out[id] = Reach(projects: projects, growing: ticked.union(below).intersection(projects))
            }
        }
        return out
    }

    /// 403 `move_widens_access` when a connection reaches more than before, now or through later sub-projects.
    static func requireNotWidened(since before: [UUID: Reach], on db: any Database) async throws {
        guard !before.isEmpty else { return }
        for (id, reach) in try await snapshot(on: db) {
            guard let old = before[id], reach.projects.isSubset(of: old.projects), reach.growing.isSubset(of: old.growing) else {
                throw Abort(.forbidden, reason: "move_widens_access")
            }
        }
    }

    /// Projects that move up because an account is deleted (`AccountDeletion.liftSurvivors`) may leave a deselected branch and land
    /// right below a ticked project. Nobody released them: whatever a connection gained that way is deselected in it, now or for
    /// later sub-projects. Reads the rule under the row lock, so a removal by the person at the same moment is kept.
    static func excludeGained(since before: [UUID: Reach], on db: any Database) async throws {
        guard !before.isEmpty else { return }
        // Always in the same order: these rows get locked.
        for (id, reach) in try await snapshot(on: db).sorted(by: { $0.key.uuidString < $1.key.uuidString }) {
            guard let old = before[id] else { continue }
            let gained = reach.projects.subtracting(old.projects).union(reach.growing.subtracting(old.growing))
            guard !gained.isEmpty, let grant = try await OAuthGrant.find(id, on: db) else { continue }
            try await lockRow(table: OAuthGrant.schema, id: id, on: db)
            let resolver = ProjectSelectionResolver(userID: grant.userID, db: db, locking: true)
            guard var rule = try await resolver.rule(of: id) else { continue }
            rule.excludedProjectIDs = Set(rule.excludedProjectIDs).union(gained).sorted { $0.uuidString < $1.uuidString }
            try await resolver.store(rule, of: id)
        }
    }
}

extension OAuthGrant {
    /// Resolves what this connection reaches now and keeps it for `effectiveProjects`.
    @discardableResult
    func resolveProjects(on db: any Database, locking: Bool = false) async throws -> [UUID] {
        var resolver = ProjectSelectionResolver(userID: userID, db: db, locking: locking)
        let ids = try await resolver.projects(of: self)
        resolvedProjects = ids
        return ids
    }

    /// Single-project edits (share dialog, access notice, `set_connection_projects`). The caller holds the grant row lock.
    /// Adding lifts an exclusion of this very project; an excluded group is the person's rule and refuses (409). Removing a
    /// project that a group or "all" still brings in excludes it. Returns whether the reach changed; the grant is saved.
    /// `subprojects` (card BBD9F607): also ticks the project's sub-projects, later ones included; the person's exclusions stay.
    @discardableResult
    func include(_ projectID: UUID, subprojects: Bool = false, on db: any Database) async throws -> Bool {
        var resolver = ProjectSelectionResolver(userID: userID, db: db, locking: true)
        let id = try requireID()
        var rule = try await resolver.rule(of: id)
        if subprojects, rule?.subtreeProjectIDs.contains(projectID) != true {
            // First the project itself (lifts its exclusion or refuses), then the tick.
            try await include(projectID, on: db)
            var ticked = try await resolver.rule(of: id) ?? SelectionRule()
            ticked.subtreeProjectIDs.append(projectID)
            if !explicitProjects.contains(projectID) { explicitProjects.append(projectID) }
            try await resolver.store(ticked, of: id)
            try await save(on: db)
            try await resolveProjects(on: db, locking: true)
            return true
        }
        if try await resolver.resolve(explicit: explicitProjects, rule: rule).contains(projectID) { return false }
        if let excludedGroups = rule?.excludedGroupIDs, try await resolver.members(of: excludedGroups).contains(projectID) {
            throw Abort(.conflict, reason: "excluded_by_group")
        }
        if rule?.excludedProjectIDs.contains(projectID) == true {
            rule?.excludedProjectIDs.removeAll { $0 == projectID }
            try await resolver.store(rule, of: id)
        }
        if try await !resolver.resolve(explicit: explicitProjects, rule: rule).contains(projectID), !explicitProjects.contains(projectID) {
            explicitProjects.append(projectID)
        }
        try await save(on: db)
        try await resolveProjects(on: db, locking: true)
        return true
    }

    @discardableResult
    func exclude(_ projectID: UUID, on db: any Database) async throws -> Bool {
        var resolver = ProjectSelectionResolver(userID: userID, db: db, locking: true)
        let id = try requireID()
        var rule = try await resolver.rule(of: id)
        let reached = try await resolver.resolve(explicit: explicitProjects, rule: rule).contains(projectID)
        let named = explicitProjects.contains(projectID)
        explicitProjects.removeAll { $0 == projectID }
        if rule?.subtreeProjectIDs.contains(projectID) == true {
            rule?.subtreeProjectIDs.removeAll { $0 == projectID }
            try await resolver.store(rule, of: id)
        }
        let stillReached = try await resolver.resolve(explicit: explicitProjects, rule: rule).contains(projectID)
        let returning = stillReached ? true : try await resolver.wouldReturn(projectID, rule: rule)
        if rule != nil, returning, rule?.excludedProjectIDs.contains(projectID) != true {
            // Deleted projects never come back (ids are not reused): drop them so the list stays bounded by real projects.
            // Unreadable ones stay excluded, a later share must not bring them back.
            let listed = rule?.excludedProjectIDs ?? []
            let existing = listed.isEmpty ? Set<UUID>() : Set(try await Project.query(on: db).filter(\.$id ~~ listed).all(\.$id))
            rule?.excludedProjectIDs = listed.filter(existing.contains) + [projectID]
            try await resolver.store(rule, of: id)
        }
        // Neither reached nor named: at most the exclusion above was noted, for a project the person cannot read right now.
        guard reached || named else { return false }
        guard SelectionRule.namesSomething(explicitProjects, rule) || scopes.contains("projects:write") else {
            throw Abort(.badRequest, reason: "projects_required")
        }
        try await save(on: db)
        try await resolveProjects(on: db, locking: true)
        return true
    }

    /// The stored choice: explicit projects, ticks, excluded projects. The caller holds the grant row lock.
    func selectionState(on db: any Database) async throws -> SelectionDelta.Lists {
        let rule = try await ProjectSelectionResolver(userID: userID, db: db, locking: true).rule(of: requireID())
        return .init(explicit: Set(explicitProjects), subtrees: Set(rule?.subtreeProjectIDs ?? []), excluded: Set(rule?.excludedProjectIDs ?? []))
    }

    /// Takes exactly this change back; what the person changed in other projects since then stays.
    func revert(_ delta: SelectionDelta, on db: any Database) async throws {
        let resolver = ProjectSelectionResolver(userID: userID, db: db, locking: true)
        let id = try requireID()
        var rule = try await resolver.rule(of: id) ?? SelectionRule()
        func back(_ now: [UUID], _ list: KeyPath<SelectionDelta.Lists, Set<UUID>>) -> [UUID] {
            let kept = now.filter { !delta.gained[keyPath: list].contains($0) }
            return kept + delta.lost[keyPath: list].subtracting(kept).sorted { $0.uuidString < $1.uuidString }
        }
        explicitProjects = back(explicitProjects, \.explicit)
        rule.excludedProjectIDs = back(rule.excludedProjectIDs, \.excluded)
        let named = Set(explicitProjects)
        rule.subtreeProjectIDs = back(rule.subtreeProjectIDs, \.subtrees).filter { named.contains($0) }
        guard SelectionRule.namesSomething(explicitProjects, rule) || scopes.contains("projects:write") else {
            throw Abort(.badRequest, reason: "projects_required")
        }
        try await resolver.store(rule, of: id)
        try await save(on: db)
        try await resolveProjects(on: db, locking: true)
    }

    /// Excludes several projects at once that a tick just brought in (present sub-projects outside the brain's mandate).
    /// Undoing passes no limit: narrowing must never fail.
    func leaveOut(_ projects: Set<UUID>, limit: Int = SelectionLimits.maxExcluded, on db: any Database) async throws {
        guard !projects.isEmpty else { return }
        let resolver = ProjectSelectionResolver(userID: userID, db: db, locking: true)
        let id = try requireID()
        var rule = try await resolver.rule(of: id) ?? SelectionRule()
        let excluded = Set(rule.excludedProjectIDs).union(projects)
        guard excluded.count <= max(limit, rule.excludedProjectIDs.count) else { throw Abort(.badRequest, reason: "too_many_subprojects") }
        rule.excludedProjectIDs = excluded.sorted { $0.uuidString < $1.uuidString }
        try await resolver.store(rule, of: id)
        try await resolveProjects(on: db, locking: true)
    }

    /// Whether the person's rule excludes the project (then no access notice is raised for it).
    func excludes(_ projectID: UUID, on db: any Database) async throws -> Bool {
        let resolver = ProjectSelectionResolver(userID: userID, db: db)
        guard let rule = try await resolver.rule(of: requireID()) else { return false }
        if rule.excludedProjectIDs.contains(projectID) { return true }
        return try await resolver.members(of: rule.excludedGroupIDs).contains(projectID)
    }
}
