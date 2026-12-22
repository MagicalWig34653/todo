import SQLKit
import Vapor

/// The lease of one periodic job, shared by the background workers and the cleanup scheduler (ADR 0019): the row
/// `jobName` in `maintenance_leases` decides which replica works. Acquiring is a single atomic `UPDATE`, so only one
/// replica wins, and an expired lease (crashed holder) is taken over automatically. Times use the database clock.
struct MaintenanceLease: Sendable {
    let jobName: String
    /// Minimum seconds between two runs across all replicas.
    let interval: TimeInterval
    /// Seconds a holder keeps the job without renewing.
    let duration: TimeInterval
    /// Identifies this replica's instance of the job.
    let holder = UUID().uuidString

    /// Takes the lease if it is free and the job is due. False if another holder has it or it is too early.
    func acquire(_ sql: any SQLDatabase) async throws -> Bool {
        // Only the very first run ever needs the insert; checking first avoids concurrent duplicate-key locking.
        if try await sql.raw("SELECT 1 AS x FROM maintenance_leases WHERE name = \(bind: jobName)").first() == nil {
            let verb = sql.dialect.name == "sqlite" ? "INSERT OR IGNORE" : "INSERT IGNORE"
            try await sql.raw("""
                \(unsafeRaw: verb) INTO maintenance_leases (id, name, holder, expires_at, last_run_at, last_status, last_message)
                VALUES (\(bind: UUID()), \(bind: jobName), '', 0, 0, 'never', '')
                """).run()
        }
        let now = try await databaseNow(sql)
        let due = now - Int64(interval)
        let until = now + Int64(duration)
        try await sql.raw("""
            UPDATE maintenance_leases SET holder = \(bind: holder), expires_at = \(bind: until)
            WHERE name = \(bind: jobName) AND expires_at < \(bind: now) AND last_run_at <= \(bind: due)
            """).run()
        return try await isHeld(sql)
    }

    /// Extends the lease while this holder still owns it. False once another replica took it over, in which case
    /// the run must stop before it touches any further row.
    func renew(_ sql: any SQLDatabase) async -> Bool {
        do {
            let until = try await databaseNow(sql) + Int64(duration)
            try await sql.raw("UPDATE maintenance_leases SET expires_at = \(bind: until) WHERE name = \(bind: jobName) AND holder = \(bind: holder)").run()
            return try await isHeld(sql)
        } catch { return false }
    }

    /// Records the run and releases the lease; does nothing if another holder took it over. With `retryAfter` the
    /// next run is due after that many seconds instead of a full interval.
    func finish(_ sql: any SQLDatabase, status: String, message: String, retryAfter: TimeInterval? = nil) async throws {
        let now = try await databaseNow(sql)
        let lastRun = retryAfter.map { now - max(0, Int64(interval) - Int64($0)) } ?? now
        try await sql.raw("""
            UPDATE maintenance_leases SET holder = '', expires_at = 0, last_run_at = \(bind: lastRun), last_status = \(bind: status),
            last_message = \(bind: message) WHERE name = \(bind: jobName) AND holder = \(bind: holder)
            """).run()
    }

    private func isHeld(_ sql: any SQLDatabase) async throws -> Bool {
        let row = try await sql.raw("SELECT holder FROM maintenance_leases WHERE name = \(bind: jobName)").first()
        return try row?.decode(column: "holder", as: String.self) == holder
    }

    private func databaseNow(_ sql: any SQLDatabase) async throws -> Int64 {
        let query = sql.dialect.name == "sqlite" ? "SELECT CAST(strftime('%s', 'now') AS INTEGER) AS t" : "SELECT UNIX_TIMESTAMP() AS t"
        guard let row = try await sql.raw(SQLQueryString(query)).first() else { throw Abort(.internalServerError) }
        return try row.decode(column: "t", as: Int64.self)
    }
}
