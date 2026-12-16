import Crypto
import Fluent
import SQLKit
import XCTVapor
@testable import TodoKit

/// The lease of the four background workers (ADR 0019), seen through the workers themselves.
final class MaintenanceLeaseTests: XCTestCase {
    /// One `runIfDue` of a worker on the given app: true if it ran, false if it skipped.
    private struct Job: Sendable {
        let name: String
        let interval: TimeInterval
        let make: @Sendable (Application) throws -> (@Sendable () async throws -> Bool)
    }

    private static let jobs: [Job] = [
        Job(name: CleanupScheduler.jobName, interval: 3600) { app in
            let worker = CleanupScheduler(app: app, interval: 3600, retention: nil)
            return { try ran(await worker.runIfDue()) }
        },
        Job(name: MailWorker.jobName, interval: 3600) { app in
            app.settings.mail = MailTests.mailConfig()
            let worker = MailWorker(app: app, interval: 3600)
            return { try ran(await worker.runIfDue()) }
        },
        Job(name: PushWorker.jobName, interval: 3600) { app in
            let config = PushTests.config()
            app.settings.apns = config
            let worker = PushWorker(app: app, sender: try APNsSender(config: config, transport: MockAPNs()), interval: 3600)
            return { try ran(await worker.runIfDue()) }
        },
        Job(name: WebhookWorker.jobName, interval: 3600) { app in
            let worker = WebhookWorker(app: app, interval: 3600)
            return { try ran(await worker.runIfDue()) }
        },
    ]

    private struct Failed: Error { let text: String }

    private static func ran(_ outcome: CleanupScheduler.Outcome) throws -> Bool {
        if case .failed(let text) = outcome { throw Failed(text: text) }
        return outcome != .skipped
    }
    private static func ran(_ outcome: MailWorker.Outcome) throws -> Bool {
        if case .failed(let text) = outcome { throw Failed(text: text) }
        return outcome != .skipped
    }
    private static func ran(_ outcome: PushWorker.Outcome) throws -> Bool {
        if case .failed(let text) = outcome { throw Failed(text: text) }
        return outcome != .skipped
    }
    private static func ran(_ outcome: WebhookWorker.Outcome) throws -> Bool {
        if case .failed(let text) = outcome { throw Failed(text: text) }
        return outcome != .skipped
    }

    private struct Row { let holder: String; let expiresAt: Int64; let lastRunAt: Int64; let status: String }

    private static func row(_ sql: any SQLDatabase, _ name: String) async throws -> Row {
        let found = try await sql.raw("SELECT holder, expires_at, last_run_at, last_status FROM maintenance_leases WHERE name = \(bind: name)").first()
        let row = try XCTUnwrap(found)
        return Row(holder: try row.decode(column: "holder", as: String.self), expiresAt: try row.decode(column: "expires_at", as: Int64.self),
                   lastRunAt: try row.decode(column: "last_run_at", as: Int64.self), status: try row.decode(column: "last_status", as: String.self))
    }

    private static func set(_ sql: any SQLDatabase, _ name: String, holder: String, expiresAt: Int64, lastRunAt: Int64) async throws {
        try await sql.raw("""
            UPDATE maintenance_leases SET holder = \(bind: holder), expires_at = \(bind: expiresAt), last_run_at = \(bind: lastRunAt)
            WHERE name = \(bind: name)
            """).run()
    }

    func testEveryWorkerSharesOneLeaseAcrossTwoReplicas() async throws {
        for job in Self.jobs {
            let t = try await TestApp.make()
            let replica = try await t.replica()
            do {
                let sql = try XCTUnwrap(t.app.db as? any SQLDatabase)
                let first = try job.make(t.app), second = try job.make(replica.app)

                async let a = first(), b = second()
                let together = try await [a, b]
                XCTAssertEqual(together.filter { $0 }.count, 1, "\(job.name): exactly one replica works")
                let done = try await Self.row(sql, job.name)
                XCTAssertEqual(done.holder, "", job.name)
                XCTAssertEqual(done.expiresAt, 0, job.name)
                XCTAssertEqual(done.status, "ok", job.name)

                let again = try await [first(), second()]
                XCTAssertEqual(again, [false, false], "\(job.name): not due within the interval")

                // Held by somebody else and not expired: blocked even though the job is due.
                let now = Int64(Date().timeIntervalSince1970)
                try await Self.set(sql, job.name, holder: "other", expiresAt: now + 600, lastRunAt: 0)
                let blocked = try await second()
                XCTAssertFalse(blocked, job.name)
                let kept = try await Self.row(sql, job.name)
                XCTAssertEqual(kept.holder, "other", job.name)

                // Expired: taken over, then released again.
                try await Self.set(sql, job.name, holder: "crashed", expiresAt: 1, lastRunAt: 0)
                let taken = try await second()
                XCTAssertTrue(taken, "\(job.name): an expired lease is taken over")
                let released = try await Self.row(sql, job.name)
                XCTAssertEqual(released.holder, "", job.name)

                // Due again once the last run is older than the interval.
                try await Self.set(sql, job.name, holder: "", expiresAt: 0, lastRunAt: now - Int64(job.interval) - 60)
                let due = try await first()
                XCTAssertTrue(due, "\(job.name): due after the interval")
            } catch {
                XCTFail("\(job.name): \(error)")
            }
            await replica.shutdown()
            await t.shutdown()
        }
    }
}
