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

/// MariaDB (snapshot isolation) gives up a whole transaction when another one wrote in between and asks for it again
/// (error 1020 "Record has changed since last read", 1213 "Deadlock found"). Card DCF70AB8.
func isTransactionConflict(_ error: any Error) -> Bool {
    let text = String(reflecting: error)
    return text.contains("Record has changed since last read") || text.contains("Deadlock found")
}

/// Runs `work` (one whole transaction) again after such a conflict; nothing of the failed attempt is committed.
func restartingOnConflict<T: Sendable>(isolation: isolated (any Actor)? = #isolation, _ work: () async throws -> T) async throws -> T {
    for attempt in 1...4 {
        do { return try await work() }
        catch where isTransactionConflict(error) { try await Task.sleep(for: .milliseconds(50 * attempt)) }
    }
    return try await work()
}
