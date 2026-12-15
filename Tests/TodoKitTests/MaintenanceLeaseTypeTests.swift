import SQLKit
import XCTVapor
@testable import TodoKit

/// `MaintenanceLease` itself: who holds it, who may extend or release it, and when a job is due.
final class MaintenanceLeaseTypeTests: XCTestCase {
    private func withSQL(_ body: (any SQLDatabase) async throws -> Void) async throws {
        let t = try await TestApp.make()
        do { try await body(try XCTUnwrap(t.app.db as? any SQLDatabase)) } catch { await t.shutdown(); throw error }
        await t.shutdown()
    }

    private static func lease(_ interval: TimeInterval = 0, duration: TimeInterval = 120) -> MaintenanceLease {
        MaintenanceLease(jobName: "test-job", interval: interval, duration: duration)
    }

    private static func column(_ sql: any SQLDatabase, _ name: String) async throws -> Int64 {
        let found = try await sql.raw("SELECT \(unsafeRaw: name) AS v FROM maintenance_leases WHERE name = 'test-job'").first()
        return try XCTUnwrap(found).decode(column: "v", as: Int64.self)
    }

    private static func now() -> Int64 { Int64(Date().timeIntervalSince1970) }

    func testOnlyOneOfTwoHoldersAcquires() async throws {
        try await withSQL { sql in
            let a = Self.lease(), b = Self.lease()
            XCTAssertNotEqual(a.holder, b.holder)
            let first = try await a.acquire(sql), second = try await b.acquire(sql)
            XCTAssertTrue(first)
            XCTAssertFalse(second)
        }
    }

    func testExpiredLeaseIsTakenOverAndTheOldHolderLosesIt() async throws {
        try await withSQL { sql in
            let a = Self.lease(), b = Self.lease()
            let held = try await a.acquire(sql)
            XCTAssertTrue(held)
            let extended = await a.renew(sql)
            XCTAssertTrue(extended)
            let other = await b.renew(sql)
            XCTAssertFalse(other, "only the holder extends the lease")

            try await sql.raw("UPDATE maintenance_leases SET expires_at = 1").run()
            let taken = try await b.acquire(sql)
            XCTAssertTrue(taken)
            let until = try await Self.column(sql, "expires_at")
            let late = await a.renew(sql)
            XCTAssertFalse(late, "renew after the takeover")
            // The late finish of the old holder must not release or overwrite the new one.
            try await a.finish(sql, status: "error", message: "late")
            let kept = try await Self.column(sql, "expires_at")
            XCTAssertEqual(kept, until)
            let still = await b.renew(sql)
            XCTAssertTrue(still)
        }
    }

    func testRenewExtendsByTheDuration() async throws {
        try await withSQL { sql in
            let lease = Self.lease(duration: 600)
            _ = try await lease.acquire(sql)
            try await sql.raw("UPDATE maintenance_leases SET expires_at = 1").run()
            let extended = await lease.renew(sql)
            XCTAssertTrue(extended)
            let until = try await Self.column(sql, "expires_at")
            XCTAssertEqual(Double(until - Self.now()), 600, accuracy: 60)
        }
    }

    func testNotDueBeforeTheInterval() async throws {
        try await withSQL { sql in
            let lease = Self.lease(3600)
            let first = try await lease.acquire(sql)
            XCTAssertTrue(first)
            try await lease.finish(sql, status: "ok", message: "done")
            let early = try await lease.acquire(sql)
            XCTAssertFalse(early)
            try await sql.raw("UPDATE maintenance_leases SET last_run_at = \(bind: Self.now() - 3540)").run()
            let stillEarly = try await lease.acquire(sql)
            XCTAssertFalse(stillEarly)
            try await sql.raw("UPDATE maintenance_leases SET last_run_at = \(bind: Self.now() - 3660)").run()
            let due = try await lease.acquire(sql)
            XCTAssertTrue(due)
        }
    }

    func testFailedRunIsDueAfterTheRetryDelay() async throws {
        try await withSQL { sql in
            let lease = Self.lease(3600)
            _ = try await lease.acquire(sql)
            try await lease.finish(sql, status: "error", message: "boom", retryAfter: 300)
            let lastRun = try await Self.column(sql, "last_run_at")
            XCTAssertEqual(Double(lastRun - Self.now()), -3300, accuracy: 60)
            let until = try await Self.column(sql, "expires_at")
            XCTAssertEqual(until, 0)
            let immediate = try await lease.acquire(sql)
            XCTAssertFalse(immediate)
        }
    }
}
