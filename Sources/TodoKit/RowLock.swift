import Foundation
import Fluent
import FluentSQL
import SQLKit

/// Pessimistic row lock (`SELECT … FOR UPDATE`) for read-modify-write inside a transaction.
/// MariaDB only; SQLite (tests) serialises writers anyway and has no row locks.
func lockRow(table: String, id: UUID, on db: any Database) async throws {
    guard let sql = db as? any SQLDatabase, sql.dialect.name != "sqlite" else { return }
    _ = try await sql.raw("SELECT id FROM \(unsafeRaw: table) WHERE id = \(bind: id) FOR UPDATE").all()
}

/// Take the shared lock that a user foreign key would need before locking a runner device or its work rows.
/// Queue claims and account revocation may already need an exclusive user lock before those rows.
func lockReferencedUser(_ id: UUID, on db: any Database) async throws {
    guard let sql = db as? any SQLDatabase, sql.dialect.name != "sqlite" else { return }
    _ = try await sql.raw("SELECT id FROM \(ident: User.schema) WHERE id = \(bind: id) LOCK IN SHARE MODE").all()
}

/// Locks the subtask cards of `parentID` (and their links) with locking reads only, so the transaction's snapshot is not
/// established early. No-op on SQLite.
func lockSubtaskRows(of parentID: UUID, on db: any Database) async throws {
    guard let sql = db as? any SQLDatabase, sql.dialect.name != "sqlite" else { return }
    _ = try await sql.raw("""
        SELECT t.id FROM \(unsafeRaw: TaskWorkflow.schema) w JOIN \(unsafeRaw: TodoTask.schema) t ON t.id = w.id
        WHERE w.parent_task_id = \(bind: parentID) ORDER BY t.id FOR UPDATE
        """).all()
}
