import Fluent
import Vapor

/// Card 5DE65616 (Nachforderung f-97ce0d65): every change the brain makes to another connection can be undone by the person,
/// from the protocol (`POST /v1/settings/brain-mandate/audit/{id}/undo`) or at the connection in "Verbundene Apps".
/// One change is all rows with the same target, kind and time (a renewal writes one row per added project).
enum BrainConnectionUndo {
    /// How long a change stays undoable.
    static let window: TimeInterval = 30 * 86_400
    /// `detail` of the project rows of `set_connection_projects`, as JSON (ADR 0056); `connection.renewed` and `created` name scopes there.
    struct RowDetail: Codable {
        /// The change set or removed this project's tick for sub-projects.
        var ticked: Bool?
        /// The connection reached the project before; only the tick is new.
        var tickOnly: Bool?
        /// On one row of the change: everything it changed in the stored selection, so that undoing is exact.
        var delta: SelectionDelta?

        init(ticked: Bool, tickOnly: Bool, delta: SelectionDelta?) {
            self.ticked = ticked ? true : nil; self.tickOnly = tickOnly ? true : nil; self.delta = delta
        }
        init?(of row: BrainConnectionAudit) {
            guard row.kind == "connection.project_added" || row.kind == "connection.project_removed", let detail = row.detail,
                  let value = try? JSONDecoder().decode(Self.self, from: Data(detail.utf8)) else { return nil }
            self = value
        }
        func encoded() throws -> String? {
            guard ticked != nil || tickOnly != nil || delta != nil else { return nil }
            return String(decoding: try JSONEncoder().encode(self), as: UTF8.self)
        }
    }
    static func scopes(of rows: [BrainConnectionAudit]) -> Set<String> {
        Set(rows.filter { RowDetail(of: $0) == nil }.compactMap(\.detail).flatMap { $0.split(separator: " ").map(String.init) })
    }

    static func undoable(_ row: BrainConnectionAudit, target: OAuthGrant?, now: Date = Date()) -> Bool {
        guard row.undoneAt == nil, row.createdAt > now.addingTimeInterval(-window), let target else { return false }
        switch row.kind {
        case "connection.revoked": return target.revoked && target.revokedReason == OAuthRevocation.brain.rawValue
        case "connection.project_added", "connection.project_removed", "connection.renewed", "connection.created": return !target.revoked
        default: return false
        }
    }

    /// Rows that belong to the same change as `row`, not yet undone.
    private static func batch(of row: BrainConnectionAudit, on db: any Database) async throws -> [BrainConnectionAudit] {
        if row.kind == "connection.revoked" {
            // Restoring ends every open revocation of that connection by the brain.
            return try await BrainConnectionAudit.query(on: db).filter(\.$userID == row.userID).filter(\.$targetGrantID == row.targetGrantID)
                .filter(\.$kind == row.kind).filter(\.$undoneAt == .null).all()
        }
        // Rows of one change share the same `now`, but an exact date comparison is not reliable across databases
        // (SQLite on Linux stores it with other precision), so: a narrow window, and the row itself always belongs to it.
        let rows = try await BrainConnectionAudit.query(on: db).filter(\.$userID == row.userID).filter(\.$targetGrantID == row.targetGrantID)
            .filter(\.$kind == row.kind).filter(\.$createdAt >= row.createdAt.addingTimeInterval(-0.5))
            .filter(\.$createdAt <= row.createdAt.addingTimeInterval(0.5)).filter(\.$undoneAt == .null).all()
        let id = try row.requireID()
        return rows.contains { $0.id == id } ? rows : rows + [row]
    }

    /// Latest undoable change of the brain at this connection within the window, for the connection list.
    static func latestChange(of grant: OAuthGrant, on db: any Database, now: Date = Date()) async throws -> (row: BrainConnectionAudit, rows: [BrainConnectionAudit])? {
        let kinds = ["connection.renewed", "connection.created", "connection.project_added", "connection.project_removed"]
        guard let last = try await BrainConnectionAudit.query(on: db).filter(\.$targetGrantID == grant.requireID()).filter(\.$userID == grant.userID)
            .filter(\.$kind ~~ kinds).filter(\.$createdAt > now.addingTimeInterval(-7 * 86_400)).filter(\.$undoneAt == .null)
            .sort(\.$createdAt, .descending).first() else { return nil }
        return (last, try await batch(of: last, on: db))
    }

    static func latestRevocation(of grant: OAuthGrant, on db: any Database) async throws -> BrainConnectionAudit? {
        try await BrainConnectionAudit.query(on: db).filter(\.$targetGrantID == grant.requireID()).filter(\.$userID == grant.userID)
            .filter(\.$kind == "connection.revoked").filter(\.$undoneAt == .null).sort(\.$createdAt, .descending).first()
    }

    /// Returns the number of rows marked undone. 404 for unknown or foreign rows, 409 `already_undone`, 409 `not_undoable`
    /// (too old, or the connection was revoked meanwhile by the person), 403 when a project to put back is no longer readable.
    static func undo(auditID: UUID, user: User, db: any Database) async throws -> Int {
        let userID = try user.requireID()
        guard let first = try await BrainConnectionAudit.find(auditID, on: db), first.userID == userID, first.kind.hasPrefix("connection.") else {
            throw Abort(.notFound)
        }
        return try await db.transaction { tx in
            // Same order as other connection changes (ADR 0037): sharing graph, then the connection.
            try await lockSharingGraph(on: tx)
            try await lockRow(table: OAuthGrant.schema, id: first.targetGrantID, on: tx)
            guard let row = try await BrainConnectionAudit.find(auditID, on: tx) else { throw Abort(.notFound) }
            guard row.undoneAt == nil else { throw Abort(.conflict, reason: "already_undone") }
            guard let target = try await OAuthGrant.find(row.targetGrantID, on: tx), target.userID == userID else { throw Abort(.notFound) }
            guard undoable(row, target: target) else { throw Abort(.conflict, reason: target.revoked ? "grant_revoked" : "not_undoable") }
            let rows = try await batch(of: row, on: tx)
            let access = ProjectAccess(user: user, db: tx)
            switch row.kind {
            case "connection.revoked":
                target.revoked = false; target.revokedReason = nil; target.revokedAt = nil
                try await target.save(on: tx)
            case "connection.created":
                target.revoke(.person); try await target.save(on: tx)
            case "connection.project_added", "connection.project_removed":
                let removal = row.kind == "connection.project_removed"
                if removal { for r in rows { _ = try await access.project(r.projectID) } }
                let deltas = rows.sorted { $0.createdAt > $1.createdAt }.compactMap { RowDetail(of: $0)?.delta }
                let reached = Set(try await target.resolveProjects(on: tx, locking: true))
                for delta in deltas { try await target.revert(delta, on: tx) }
                // Undoing an addition never adds: an exclusion it takes back may have become needed by a later tick further up.
                // One the person cannot read right now stays excluded, a later share must not bring it in.
                if !removal {
                    var stay = Set(target.effectiveProjects).subtracting(reached)
                    for id in deltas.reduce(into: Set<UUID>(), { $0.formUnion($1.gained.excluded) }) where (try? await access.project(id)) == nil { stay.insert(id) }
                    try await target.leaveOut(stay, limit: .max, on: tx)
                }
                // Rows from before ADR 0056 carry no delta: project by project, as before.
                if deltas.isEmpty {
                    for r in rows {
                        if removal { _ = try await target.include(r.projectID, on: tx) } else { _ = try await target.exclude(r.projectID, on: tx) }
                    }
                }
            case "connection.renewed":
                let scopes = Self.scopes(of: rows)
                if !scopes.isEmpty { target.scopes = target.scopes.filter { !scopes.contains($0) }; try await target.save(on: tx) }
                for r in rows where r.projectID != r.targetGrantID { _ = try await target.exclude(r.projectID, on: tx) }
            default: throw Abort(.notFound)
            }
            let now = Date()
            for r in rows { r.undoneAt = now; try await r.save(on: tx) }
            return rows.count
        }
    }
}
