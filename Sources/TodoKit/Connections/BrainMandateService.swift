import Fluent
import SQLKit
import Vapor

struct BrainMandateDTO: Content {
    let grantID: UUID
    let grantName: String?
    /// What the mandate covers now (ADR 0037: explicit projects plus the rule, cut with the read right).
    let projectIDs: [UUID]
    /// The explicitly chosen projects.
    let explicitProjectIDs: [UUID]
    /// The rule (groups, "all owned except"); absent = only the explicit projects.
    let selection: SelectionDTO?
    /// False when revoked or when the connection's grant itself was revoked (the mandate is then void).
    let active: Bool
    let createdAt: Date
    let updatedAt: Date
    let revokedAt: Date?
    let lastUsedAt: Date?
    /// ADR 0036: why the connection was revoked (`person`, `replay`, `superseded`, `account_locked`); absent otherwise.
    let grantRevokedReason: String?
    /// ADR 0036: set when this connection took the mandate over from an earlier one after a new sign-in.
    let takenOver: BrainTakeoverDTO?
    /// Card 23CF1A21: new projects of the person join this mandate by themselves (unless excluded). Set by the person only.
    let autoIncludeNewProjects: Bool
    /// Card 0843D13A: the connection may decide the deletion requests of the person's other connections. Set by the person only.
    let allowDeletionRequests: Bool
}

struct BrainTakeoverDTO: Content {
    let fromGrantID: UUID
    let fromName: String
    let at: Date
}

/// One entry per connection that holds (or held) a mandate, most recently changed first; `[]` without any.
struct BrainMandateResponse: Content {
    let mandates: [BrainMandateDTO]
}

struct BrainMandateRequest: Content {
    let grantID: UUID
    let projectIDs: [UUID]
    /// ADR 0037: optional rule; absent replaces an existing rule by the plain list (older clients).
    var selection: SelectionInput?
    /// Card 23CF1A21: absent keeps the stored switch (new mandates start switched off).
    var autoIncludeNewProjects: Bool?
    /// Card 0843D13A: absent keeps the stored switch (new mandates start switched off).
    var allowDeletionRequests: Bool?
}

struct BrainAuditDTO: Content {
    let id: UUID
    let kind: String
    /// nil for `connection.*` kinds (no card involved).
    let taskID: UUID?
    let projectID: UUID
    /// Review or question id; for `connection.*` kinds the id of the connection whose project list changed; for `pipeline.settings` the project.
    let subjectID: UUID
    /// The deciding or acting connection.
    let grantID: UUID
    let quote: String
    let note: String?
    let createdAt: Date?
    /// Card 5DE65616: name of the connection a `connection.*` row changed.
    var subjectName: String?
    /// Name of the project; sent as JSON null when the row names no project (revoked or created without one).
    var projectName: String?
    var noProject = false
    /// `connection.renewed` / `connection.created`: scopes the change added.
    var addedScopes: [String]?
    /// `connection.project_added`: the sub-projects of this project, later ones too, belong to the change (ADR 0055).
    var withSubprojects: Bool?
    var undoneAt: Date?
    var undoable = false
    /// Creation date of the changed connection; tells two connections with the same name apart.
    var subjectCreatedAt: Date?
    /// Last moment the person can undo the change (only while `undoable`).
    var undoUntil: Date?

    private enum Keys: String, CodingKey {
        case id, kind, taskID, projectID, subjectID, grantID, quote, note, createdAt, subjectName, projectName, addedScopes, withSubprojects, undoneAt, undoable
        case subjectCreatedAt, undoUntil
    }
    func encode(to encoder: any Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(id, forKey: .id); try c.encode(kind, forKey: .kind); try c.encodeIfPresent(taskID, forKey: .taskID)
        try c.encode(projectID, forKey: .projectID); try c.encode(subjectID, forKey: .subjectID); try c.encode(grantID, forKey: .grantID)
        try c.encode(quote, forKey: .quote); try c.encodeIfPresent(note, forKey: .note); try c.encodeIfPresent(createdAt, forKey: .createdAt)
        try c.encodeIfPresent(subjectName, forKey: .subjectName)
        if noProject { try c.encodeNil(forKey: .projectName) } else { try c.encodeIfPresent(projectName, forKey: .projectName) }
        try c.encodeIfPresent(addedScopes, forKey: .addedScopes); try c.encodeIfPresent(withSubprojects, forKey: .withSubprojects)
        if let undoneAt { try c.encode(undoneAt, forKey: .undoneAt) } else { try c.encodeNil(forKey: .undoneAt) }
        try c.encode(undoable, forKey: .undoable)
        try c.encodeIfPresent(subjectCreatedAt, forKey: .subjectCreatedAt); try c.encodeIfPresent(undoUntil, forKey: .undoUntil)
    }
    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(UUID.self, forKey: .id); kind = try c.decode(String.self, forKey: .kind)
        taskID = try c.decodeIfPresent(UUID.self, forKey: .taskID); projectID = try c.decode(UUID.self, forKey: .projectID)
        subjectID = try c.decode(UUID.self, forKey: .subjectID); grantID = try c.decode(UUID.self, forKey: .grantID)
        quote = try c.decode(String.self, forKey: .quote); note = try c.decodeIfPresent(String.self, forKey: .note)
        createdAt = try c.decodeIfPresent(Date.self, forKey: .createdAt)
        subjectName = try c.decodeIfPresent(String.self, forKey: .subjectName); projectName = try c.decodeIfPresent(String.self, forKey: .projectName)
        addedScopes = try c.decodeIfPresent([String].self, forKey: .addedScopes); undoneAt = try c.decodeIfPresent(Date.self, forKey: .undoneAt)
        undoable = try c.decodeIfPresent(Bool.self, forKey: .undoable) ?? false; withSubprojects = try c.decodeIfPresent(Bool.self, forKey: .withSubprojects)
        subjectCreatedAt = try c.decodeIfPresent(Date.self, forKey: .subjectCreatedAt); undoUntil = try c.decodeIfPresent(Date.self, forKey: .undoUntil)
    }

    init(_ a: BrainDecisionAudit) throws {
        id = try a.requireID(); kind = a.kind; taskID = a.taskID; projectID = a.projectID; subjectID = a.subjectID
        grantID = a.grantID; quote = a.quote; note = a.note; createdAt = a.createdAt
    }
    init(_ a: BrainConnectionAudit) throws {
        // `pipeline.settings` (card B926E7D8) changes a project, not another connection: its subject is the project.
        id = try a.requireID(); kind = a.kind; taskID = nil; projectID = a.projectID
        subjectID = a.kind == "pipeline.settings" ? a.projectID : a.targetGrantID
        grantID = a.grantID; quote = a.quote; note = nil; createdAt = a.createdAt
        undoneAt = a.undoneAt
        if a.kind.hasPrefix("connection.") { noProject = a.projectID == a.targetGrantID }
        // Card 0843D13A: the switch of the mandate names no project (the row's project column holds the connection).
        if a.kind.hasPrefix("mandate.deletions_") { noProject = true }
        // A rejected request keeps the requested name in `detail`; every other kind keeps the added scopes there.
        if a.kind == "connection.request_rejected" { subjectName = a.detail }
        else if let detail = BrainConnectionUndo.RowDetail(of: a) { withSubprojects = detail.ticked }
        else if a.detail != nil { addedScopes = BrainConnectionUndo.scopes(of: [a]).sorted() }
    }
}

struct BrainAuditResponse: Content { let items: [BrainAuditDTO] }

enum BrainMandateLimits {
    static let maxProjects = 200
    static let maxQuote = 2000
    static let auditLimit = 200
}

/// ADR 0032 and addendum 23.11.2026: one mandate per connection (grant). The mandate is managed by the person only (REST with a
/// session); agents may only read it.
enum BrainMandateService {
    private static func dto(_ m: BrainMandate, resolver: inout ProjectSelectionResolver, db: any Database) async throws -> BrainMandateDTO {
        let grant = try await OAuthGrant.find(m.grantID, on: db)
        var client: String?
        if let grant { client = try await OAuthClient.find(grant.clientID, on: db)?.name }
        var takenOver: BrainTakeoverDTO?
        if let grant, let from = grant.predecessors?.last, let at = grant.takenOverAt, let old = try await OAuthGrant.find(from, on: db) {
            let oldClient = try await OAuthClient.find(old.clientID, on: db)?.name
            takenOver = BrainTakeoverDTO(fromGrantID: from, fromName: ConnectionNames.display(old, clientName: oldClient), at: at)
        }
        let rule = try await resolver.rule(of: m.requireID())
        return BrainMandateDTO(grantID: m.grantID, grantName: grant.map { ConnectionNames.display($0, clientName: client) },
            projectIDs: try await resolver.resolve(explicit: m.explicitProjects, rule: rule), explicitProjectIDs: m.explicitProjects,
            selection: SelectionDTO(explicit: m.explicitProjects, rule: rule), active: m.revokedAt == nil && grant?.revoked == false,
            createdAt: m.createdAt, updatedAt: m.updatedAt, revokedAt: m.revokedAt, lastUsedAt: grant?.lastUsedAt,
            grantRevokedReason: grant?.revoked == true ? grant?.revokedReason : nil, takenOver: takenOver,
            autoIncludeNewProjects: m.autoIncludeNewProjects, allowDeletionRequests: m.allowDeletionRequests)
    }

    static func list(userID: UUID, db: any Database) async throws -> [BrainMandateDTO] {
        let rows = try await BrainMandate.query(on: db).filter(\.$userID == userID).sort(\.$updatedAt, .descending).sort(\.$id, .descending).all()
        var out: [BrainMandateDTO] = []
        var resolver = ProjectSelectionResolver(userID: userID, db: db)
        for m in rows { out.append(try await dto(m, resolver: &resolver, db: db)) }
        return out
    }

    /// Gives (or overwrites) the mandate of one connection; the person's other mandates stay as they are. The grant must be the
    /// person's own and not revoked; every project must be readable by the person now.
    static func grant(_ request: BrainMandateRequest, user: User, db: any Database) async throws -> BrainMandateDTO {
        let userID = try user.requireID()
        let projects = Array(Set(request.projectIDs))
        guard projects.count <= BrainMandateLimits.maxProjects else { throw Abort(.badRequest, reason: "invalid_projects") }
        let saved: BrainMandate = try await db.transaction { tx in
            try await lockSharingGraph(on: tx)
            try await lockRow(table: User.schema, id: userID, on: tx)
            // Same order as the decision check: mandate row first, then the grant row. The mandate is read with FOR UPDATE, not
            // with a plain read plus lock: a plain read opens the MariaDB snapshot, and the connection's grant row (touched by
            // every call of that connection, `lastUsedAt`) would then fail the locking read below with error 1020.
            let existing = try await lockedMandate(userID: userID, grantID: request.grantID, on: tx)
            try await lockRow(table: OAuthGrant.schema, id: request.grantID, on: tx)
            guard let g = try await OAuthGrant.find(request.grantID, on: tx), g.userID == userID else { throw Abort(.notFound) }
            guard !g.revoked else { throw Abort(.conflict, reason: "grant_revoked") }
            let access = ProjectAccess(user: user, db: tx)
            for id in projects { _ = try await access.project(id) }
            // ADR 0037: an optional rule (own groups only); a mandate must name something (projects, a group or "all").
            let resolver = ProjectSelectionResolver(userID: userID, db: tx, locking: true)
            let rule = try await resolver.validate(request.selection, previous: try await existing?.id.asyncFlatMap { try await resolver.rule(of: $0) })
            guard SelectionRule.namesSomething(projects, rule) else { throw Abort(.badRequest, reason: "invalid_projects") }
            let now = Date()
            let sorted = projects.sorted { $0.uuidString < $1.uuidString }
            let m = existing ?? BrainMandate(userID: userID, grantID: request.grantID, projects: sorted, now: now)
            m.explicitProjects = sorted; m.revokedAt = nil; m.updatedAt = now
            if let auto = request.autoIncludeNewProjects { m.autoIncludeNewProjects = auto }
            let hadDeletions = m.allowDeletionRequests
            if let allow = request.allowDeletionRequests { m.allowDeletionRequests = allow }
            try await m.save(on: tx)
            // Card 0843D13A: a change of the switch is a line of the mandate's protocol (nothing when the value stays).
            if m.allowDeletionRequests != hadDeletions {
                let row = BrainConnectionAudit()
                row.mandateID = try m.requireID(); row.userID = userID; row.grantID = request.grantID; row.targetGrantID = request.grantID
                row.kind = m.allowDeletionRequests ? "mandate.deletions_allowed" : "mandate.deletions_blocked"
                row.projectID = request.grantID; row.createdAt = now
                row.quote = m.allowDeletionRequests
                    ? "Erlaubt von dir in der App: Diese Vollmacht darf Löschanträge anderer Verbindungen bestätigen oder ablehnen."
                    : "Gesperrt von dir in der App: Diese Vollmacht darf keine Löschanträge mehr bestätigen oder ablehnen."
                try await row.save(on: tx)
            }
            try await resolver.store(rule, of: m.requireID())
            return m
        }
        var resolver = ProjectSelectionResolver(userID: userID, db: db)
        return try await dto(saved, resolver: &resolver, db: db)
    }

    /// Revokes the mandate of one connection; idempotent, nothing leaks about foreign or unknown grants. Takes effect for the
    /// next decision (decisions re-read the mandate under lock).
    static func revoke(grantID: UUID, user: User, db: any Database) async throws {
        let userID = try user.requireID()
        try await db.transaction { tx in
            // Same order as group changes (ADR 0037), so the two cannot deadlock.
            try await lockSharingGraph(on: tx)
            try await lockRow(table: User.schema, id: userID, on: tx)
            guard let m = try await BrainMandate.query(on: tx).filter(\.$userID == userID).filter(\.$grantID == grantID).first(), m.revokedAt == nil else { return }
            m.revokedAt = Date(); m.updatedAt = m.revokedAt!
            try await m.save(on: tx)
        }
    }

    /// Revokes every active mandate of the person at once.
    static func revokeAll(user: User, db: any Database) async throws {
        let userID = try user.requireID()
        try await db.transaction { tx in
            try await lockSharingGraph(on: tx)
            try await lockRow(table: User.schema, id: userID, on: tx)
            let now = Date()
            for m in try await BrainMandate.query(on: tx).filter(\.$userID == userID).filter(\.$revokedAt == .null).all() {
                m.revokedAt = now; m.updatedAt = now
                try await m.save(on: tx)
            }
        }
    }

    static func audit(userID: UUID, db: any Database) async throws -> BrainAuditResponse {
        let decisions = try await BrainDecisionAudit.query(on: db).filter(\.$userID == userID)
            .sort(\.$createdAt, .descending).sort(\.$id, .descending).limit(BrainMandateLimits.auditLimit).all()
        let changes = try await BrainConnectionAudit.query(on: db).filter(\.$userID == userID)
            .sort(\.$createdAt, .descending).sort(\.$id, .descending).limit(BrainMandateLimits.auditLimit).all()
        // Card 5DE65616: names of connections and projects instead of raw ids, and whether the person can undo a change.
        var changeDTOs: [BrainAuditDTO] = []
        let grants = try await OAuthGrant.query(on: db).filter(\.$userID == userID).all()
        let byID = Dictionary(uniqueKeysWithValues: grants.compactMap { g in g.id.map { ($0, g) } })
        let clients = try await ConnectionService.clientNames(grants, on: db)
        let projectIDs = Set(changes.map(\.projectID) + decisions.map(\.projectID))
        let names = Dictionary(uniqueKeysWithValues: try await Project.query(on: db).filter(\.$id ~~ projectIDs).all().compactMap { p in p.id.map { ($0, p.name) } })
        for a in changes {
            var dto = try BrainAuditDTO(a)
            let target = byID[a.targetGrantID]
            if a.kind.hasPrefix("connection."), a.kind != "connection.request_rejected" {
                dto.subjectName = target.map { ConnectionNames.display($0, clientName: clients[$0.clientID]) }
                dto.subjectCreatedAt = target.flatMap(\.createdAt)
            }
            if !dto.noProject { dto.projectName = names[a.projectID] }
            dto.undoable = BrainConnectionUndo.undoable(a, target: target)
            if dto.undoable { dto.undoUntil = a.createdAt.addingTimeInterval(BrainConnectionUndo.window) }
            changeDTOs.append(dto)
        }
        var decisionDTOs: [BrainAuditDTO] = []
        for a in decisions { var dto = try BrainAuditDTO(a); dto.projectName = names[a.projectID]; decisionDTOs.append(dto) }
        // Both tables are cut at the limit first, so the merged newest entries are complete.
        let items = (decisionDTOs + changeDTOs)
            .sorted { ($0.createdAt ?? .distantPast, $0.id.uuidString) > ($1.createdAt ?? .distantPast, $1.id.uuidString) }
        return BrainAuditResponse(items: Array(items.prefix(BrainMandateLimits.auditLimit)))
    }
}

struct BrainMandateController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let m = routes.grouped("v1", "settings", "brain-mandate")
        m.get(use: get)
        m.put(use: put)
        m.delete(use: removeAll)
        m.delete(":grantID", use: remove)
        m.get("audit", use: audit)
        m.post("audit", ":auditID", "undo", use: undo)
    }
    /// Card 5DE65616: the person undoes one change of the brain (restore a revoked connection, put a project back, take back
    /// what a renewal added, end a created connection).
    @Sendable func undo(_ req: Request) async throws -> JSONValue {
        let user = try await req.requireUser()
        guard let id = req.parameters.get("auditID", as: UUID.self) else { throw Abort(.notFound) }
        let n = try await BrainConnectionUndo.undo(auditID: id, user: user, db: req.db)
        return .object(["undone": .number(Double(n))])
    }
    @Sendable func get(_ req: Request) async throws -> BrainMandateResponse {
        BrainMandateResponse(mandates: try await BrainMandateService.list(userID: req.requireUser().requireID(), db: req.db))
    }
    @Sendable func put(_ req: Request) async throws -> BrainMandateDTO {
        let user = try await req.requireUser()
        return try await BrainMandateService.grant(req.content.decode(BrainMandateRequest.self), user: user, db: req.db)
    }
    /// Without an ID: revoke every mandate. With the grant ID: only that connection's.
    @Sendable func removeAll(_ req: Request) async throws -> HTTPStatus {
        try await BrainMandateService.revokeAll(user: req.requireUser(), db: req.db)
        return .noContent
    }
    @Sendable func remove(_ req: Request) async throws -> HTTPStatus {
        let user = try await req.requireUser()
        guard let id = req.parameters.get("grantID", as: UUID.self) else { throw Abort(.badRequest, reason: "invalid_grant") }
        try await BrainMandateService.revoke(grantID: id, user: user, db: req.db)
        return .noContent
    }
    @Sendable func audit(_ req: Request) async throws -> BrainAuditResponse {
        try await BrainMandateService.audit(userID: req.requireUser().requireID(), db: req.db)
    }
}

// MARK: Card 23CF1A21: new projects join the mandate

extension BrainMandateService {
    /// The person's active mandates that take new projects, read `FOR UPDATE` (MariaDB). Lock order: after the sharing graph and
    /// the person, before any grant row (decisions lock mandate, then grant), so callers lock this before they lock a grant.
    static func lockedAutoMandates(userID: UUID, on db: any Database) async throws -> [BrainMandate] {
        guard let sql = db as? any SQLDatabase else { throw Abort(.internalServerError) }
        let lock = sql.dialect.name == "sqlite" ? "" : " FOR UPDATE"
        return try await sql.raw("SELECT * FROM \(ident: BrainMandate.schema) WHERE user_id = \(bind: userID) AND revoked_at IS NULL AND auto_include = \(bind: true)\(unsafeRaw: lock)")
            .all().map { try $0.decode(fluentModel: BrainMandate.self) }
    }

    /// Called in the transaction that creates `project` (REST and MCP alike, `PlanningOperations.createProject`; the caller holds
    /// the sharing graph). Every active mandate of the owner with the switch on takes the project as an explicit entry and writes a
    /// `mandate.project_auto_added` row with the reason. Never taken: a project below one the mandate does not cover or excludes
    /// (so nothing under "Privat", "FISI" or a customer's org gets in), and nothing beyond the mandate limit.
    /// `via` names the way it was created ("per MCP", "in der App", "per Sync"); the protocol names who did it (the person or an
    /// agent), never the connection holding the mandate: that connection did nothing here (Abnahme f-dfa0a4ec, Befund 5).
    static func autoInclude(_ project: Project, via: String, on tx: any Database) async throws {
        let userID = project.ownerID
        let projectID = try project.requireID()
        let mandates = try await lockedAutoMandates(userID: userID, on: tx)
        guard !mandates.isEmpty else { return }
        for m in mandates {
            guard let grant = try await OAuthGrant.find(m.grantID, on: tx), !grant.revoked else { continue }
            var resolver = ProjectSelectionResolver(userID: userID, db: tx, locking: true)
            let covered = Set(try await resolver.projects(of: m))
            // Every ancestor must be covered (explicit, group or "all", minus exclusions); a root project has none.
            var parent = project.parentID, depth = 0, allowed = true
            while let id = parent {
                guard depth < 64, covered.contains(id), let up = try await Project.find(id, on: tx) else { allowed = false; break }
                parent = up.parentID; depth += 1
            }
            guard allowed else { continue }
            let by = via == "per MCP" ? "von einem Agenten per MCP angelegt" : via == "per Sync" ? "von dir per Sync angelegt" : "von dir in der App angelegt"
            let full = m.explicitProjects.count >= BrainMandateLimits.maxProjects
            if !full, !m.explicitProjects.contains(projectID) {
                m.explicitProjects.append(projectID)
                m.updatedAt = Date()
                try await m.save(on: tx)
            }
            // A full mandate logs the refusal once a day, so an agent creating projects in a loop cannot flood the protocol.
            if full, try await BrainConnectionAudit.query(on: tx).filter(\.$mandateID == m.requireID()).filter(\.$kind == "mandate.project_auto_skipped")
                .filter(\.$createdAt > Date().addingTimeInterval(-86_400)).first() != nil { continue }
            let row = BrainConnectionAudit()
            row.mandateID = try m.requireID(); row.userID = userID; row.grantID = m.grantID; row.targetGrantID = m.grantID
            row.kind = full ? "mandate.project_auto_skipped" : "mandate.project_auto_added"; row.projectID = projectID; row.createdAt = Date()
            row.quote = full
                ? "Nicht aufgenommen: Die Vollmacht nennt schon \(BrainMandateLimits.maxProjects) Projekte (neues Projekt, \(by))."
                : "Automatisch aufgenommen: neues Projekt, \(by); die Aufnahme neuer Projekte ist für diese Vollmacht eingeschaltet."
            try await row.save(on: tx)
        }
    }
}
