import Fluent
import SQLKit
import XCTVapor
@testable import TodoKit

final class AgentMariaDBTests: XCTestCase {
    override func setUpWithError() throws {
        try XCTSkipUnless(TestApp.useMariaDB, "needs MariaDB (TODO_TEST_MARIADB=1)")
    }

    func testAssistantPollDuringAgentClaim() async throws {
        try await assertPollDuringAgentClaim("assistant")
    }

    func testVoicePollDuringAgentClaim() async throws {
        try await assertPollDuringAgentClaim("voice")
    }

    private func assertPollDuringAgentClaim(_ queue: String) async throws {
        let f = try await AgentFixture.make()
        let replica = try await f.app.replica()
        defer { Task { await f.app.shutdown(); await replica.shutdown() } }
        let job = try await f.release()
        let taskID = try XCTUnwrap(UUID(uuidString: f.taskID))
        let (claim, poll) = try await f.app.app.db.transaction { gate in
            // A regular claim waits for the task while holding the device lock. The poll then waits for
            // either the account or the device. Only once both are waiting may the claim issue its OAuth grant.
            try await lockRow(table: TodoTask.schema, id: taskID, on: gate)
            let claim = Task {
                try await f.app.rawReply(.POST, "/v1/runner/jobs/\(job)/claim", body: Data(), token: f.runner)
            }
            try await Self.expectLockWaits(1, on: gate)
            let poll = Task {
                try await replica.rawReply(.POST, "/v1/runner/\(queue)/claim", body: Data(), token: f.runner)
            }
            try await Self.expectLockWaits(2, on: gate)
            return (claim, poll)
        }
        let claimed = try await claim.value
        let polled = try await poll.value
        XCTAssertEqual(claimed.status, .ok, claimed.text)
        XCTAssertEqual(polled.status, .noContent, polled.text)
    }

    private static func expectLockWaits(_ count: Int, on db: any Database) async throws {
        let sql = try XCTUnwrap(db as? any SQLDatabase)
        for _ in 0..<40 {
            let waits = try await sql.raw("""
                SELECT waits.requesting_trx_id
                FROM information_schema.innodb_lock_waits AS waits
                JOIN information_schema.innodb_locks AS locks ON locks.lock_id = waits.requested_lock_id
                WHERE locks.lock_table LIKE CONCAT('`', DATABASE(), '`.`%')
                """).all()
            if waits.count >= count { return }
            // Reading the InnoDB lock tables more often keeps their cached snapshot from refreshing.
            try await Task.sleep(for: .milliseconds(125))
        }
        XCTFail("Expected \(count) simultaneous MariaDB lock waits")
    }

    func testConcurrentClaimsAcrossTwoReplicasHaveExactlyOneWinner() async throws {
        let f = try await AgentFixture.make()
        let replica = try await f.app.replica()
        defer { Task { await f.app.shutdown(); await replica.shutdown() } }
        let job = try await f.release()
        let statuses = try await withThrowingTaskGroup(of: HTTPStatus.self) { group in
            for i in 0..<8 {
                let app = i.isMultiple(of: 2) ? f.app : replica
                group.addTask {
                    try await app.rawStatus(.POST, "/v1/runner/jobs/\(job)/claim", body: Data("{}".utf8), token: f.runner)
                }
            }
            return try await group.reduce(into: [HTTPStatus]()) { $0.append($1) }
        }
        XCTAssertEqual(statuses.filter { $0 == .ok }.count, 1, "\(statuses)")
        XCTAssertEqual(statuses.filter { $0 == .conflict }.count, 7, "\(statuses)")
        let runs = try await AgentRun.query(on: f.app.app.db).filter(\.$jobID == UUID(uuidString: job)!).all()
        XCTAssertEqual(runs.count, 1)
        // A new replica sees the lease without any in-process state.
        let visible = try await replica.json(.GET, "/v1/runner/runs", token: f.runner)
        XCTAssertEqual(visible.list?.count, 1)
        let runID = try XCTUnwrap(visible.list?.first?["id"] as? String)
        let heartbeat = try await replica.json(.POST, "/v1/runner/runs/\(runID)/heartbeat", ["generation": 1], token: f.runner)
        XCTAssertEqual(heartbeat.status, .ok)
    }

    func testDifferentJobsOnAliasBindingsCannotClaimSameRepositoryConcurrently() async throws {
        let f = try await AgentFixture.make()
        let replica = try await f.app.replica()
        defer { Task { await f.app.shutdown(); await replica.shutdown() } }
        let alias = try await f.app.json(.POST, "/v1/agents/bindings", ["deviceID": f.deviceID, "projectID": f.projectID,
            "repositoryKey": f.repositoryKey, "label": "Alias"], token: f.human)
        let aliasID = try XCTUnwrap(alias.body?["id"] as? String)
        let first = try await f.release()
        let second = try await f.release(binding: aliasID)
        let statuses = try await withThrowingTaskGroup(of: HTTPStatus.self) { group in
            for (app, job) in [(f.app, first), (replica, second)] {
                group.addTask {
                    try await app.rawStatus(.POST, "/v1/runner/jobs/\(job)/claim", body: Data("{}".utf8), token: f.runner)
                }
            }
            return try await group.reduce(into: [HTTPStatus]()) { $0.append($1) }
        }
        XCTAssertEqual(statuses.filter { $0 == .ok }.count, 1, "\(statuses)")
        XCTAssertEqual(statuses.filter { $0 == .conflict }.count, 1, "\(statuses)")
        let runs = try await AgentRun.query(on: f.app.app.db).filter(\.$endedAt == nil).all()
        XCTAssertEqual(runs.count, 1)
    }
}
