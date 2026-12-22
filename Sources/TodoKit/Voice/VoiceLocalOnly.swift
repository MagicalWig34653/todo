import Fluent
import Vapor

// Projects an administrator keeps away from the cloud voice (card 1645237C). The stored value is the server setting
// `voice.localOnlyProjects` (ADR 0025); this file is the picker of the PWA and the write path of the MCP tools.

struct VoiceLocalOnlyProject: Content, Equatable {
    let id: UUID
    /// nil = chosen id whose project no longer exists.
    let name: String?
    let path: String?
    let owner: String?
    let parentID: UUID?
    /// Chosen itself (not only through a parent project).
    let selected: Bool
    /// "Kubus" in its own name or a parent's: local only whatever is chosen.
    let always: Bool
}

struct VoiceLocalOnlyOverview: Content {
    /// The environment variable is set: the choice cannot be changed here.
    let locked: Bool
    let projects: [VoiceLocalOnlyProject]
}

enum VoiceLocalOnly {
    static let settingKey = "voice.localOnlyProjects"

    static func isLocked(_ runtime: SettingsRuntime) -> Bool {
        SettingsResolver.lockedKeys(env: runtime.env).contains(settingKey)
    }

    /// Read from the database (not from this replica's applied settings), so a save is visible at once everywhere.
    static func overview(_ runtime: SettingsRuntime, on db: any Database) async throws -> VoiceLocalOnlyOverview {
        let chosen = Set(try runtime.resolve(try await runtime.load(on: db)).voiceLocalOnlyProjects())
        let index = try await AdminProjectIndex.load(on: db)
        var projects = index.projects.compactMap { p -> VoiceLocalOnlyProject? in
            guard let id = p.id else { return nil }
            return VoiceLocalOnlyProject(id: id, name: p.name, path: index.path(p), owner: index.owner(p), parentID: p.parentID,
                                         selected: chosen.contains(id), always: index.lineage(p).contains { VoicePrivacy.isBlockedName($0.name) })
        }
        projects += chosen.filter { index.byID[$0] == nil }.map {
            VoiceLocalOnlyProject(id: $0, name: nil, path: nil, owner: nil, parentID: nil, selected: true, always: false)
        }
        projects.sort { ($0.path ?? "").lowercased() < ($1.path ?? "").lowercased() }
        return VoiceLocalOnlyOverview(locked: isLocked(runtime), projects: projects)
    }

    /// Adds or removes one project in the stored list, with the version check and audit of every setting change.
    static func store(_ projectID: UUID, localOnly: Bool, admin: User, on db: any Database) async throws {
        guard let definition = SettingsRegistry.byKey[settingKey] else { throw Abort(.internalServerError) }
        let row = try await ServerSetting.query(on: db).filter(\.$settingKey == settingKey).first()
        var ids = (row?.value ?? "").split(separator: ",").compactMap { UUID(uuidString: String($0)) }
        guard ids.contains(projectID) != localOnly else { return }
        if localOnly { ids.append(projectID) } else { ids.removeAll { $0 == projectID } }
        let value = ids.isEmpty ? nil : try definition.normalize(.string(ids.map(\.uuidString).joined(separator: ",")))
        try await SettingsController.write(definition, value: value, sealed: nil, expectedVersion: row?.version ?? 0, admin: admin, on: db)
    }
}

/// Every project with its parent names and owner: for the administrator's pickers (chat assistant and local-only voice).
struct AdminProjectIndex {
    let projects: [Project]
    let byID: [UUID: Project]
    private let owners: [UUID: String]

    static func load(on db: any Database) async throws -> AdminProjectIndex {
        let all = try await Project.query(on: db).all()
        let byID = Dictionary(all.compactMap { p in p.id.map { ($0, p) } }, uniquingKeysWith: { a, _ in a })
        let owners = Dictionary(try await User.query(on: db).filter(\.$id ~~ Set(all.map(\.ownerID))).all().compactMap { u in u.id.map { ($0, u.displayName) } },
                                uniquingKeysWith: { a, _ in a })
        return AdminProjectIndex(projects: all, byID: byID, owners: owners)
    }

    /// The project and its parents, topmost first.
    func lineage(_ p: Project) -> [Project] {
        var chain = [p], seen: Set<UUID> = [], parent = p.parentID
        while let id = parent, !seen.contains(id), let up = byID[id] { chain.insert(up, at: 0); seen.insert(id); parent = up.parentID }
        return chain
    }

    func path(_ p: Project) -> String { lineage(p).map(\.name).joined(separator: " › ") }
    func owner(_ p: Project) -> String? { owners[p.ownerID] }
}

struct VoiceLocalOnlyController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        routes.grouped("v1", "admin", "voice").grouped(SettingsProblemMiddleware()).get("local-only-projects", use: list)
    }

    @Sendable func list(_ req: Request) async throws -> VoiceLocalOnlyOverview {
        _ = try await req.requireAdmin()
        return try await VoiceLocalOnly.overview(try req.application.requireSettingsRuntime(), on: req.db)
    }
}
