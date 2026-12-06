import Fluent
import XCTVapor
@testable import TodoKit

/// Card 54374037: one project binding of a device can be revoked on its own; the device and its other bindings keep working.
final class AgentBindingRevokeTests: XCTestCase {
    func testRevokingOneBindingCancelsItsJobsAndKeepsTheOtherBinding() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let other = try await f.app.json(.POST, "/v1/agents/bindings", ["projectID": f.projectID, "deviceID": f.deviceID,
            "repositoryKey": UUID().uuidString, "label": "Second checkout"], token: f.human)
        let otherID = try XCTUnwrap(other.body?["id"] as? String)
        let running = try await f.release()
        let run = try await f.claim(running)
        let queued = try await f.release()

        let revoked = try await f.app.json(.DELETE, "/v1/agents/bindings/\(f.bindingID)", token: f.human)
        XCTAssertEqual(revoked.status, .noContent)

        // Open jobs of the binding end; the running process is fenced and may only confirm its end.
        for job in [running, queued] {
            let saved = try await AgentJob.find(UUID(uuidString: job), on: f.app.app.db)
            XCTAssertEqual(saved?.state, "cancelled", job)
        }
        var status = try await f.command(run, "progress", ["generation": 2, "progress": "Late"])
        XCTAssertNotEqual(status, .ok)
        status = try await f.command(run, "reconcile", ["generation": 2, "observation": "stopped"])
        XCTAssertEqual(status, .ok)

        // The revoked binding gets no more work: not listed, no release, no queued job.
        let runnerBindings = try await f.app.json(.GET, "/v1/runner/bindings", token: f.runner)
        XCTAssertEqual(runnerBindings.list?.compactMap { $0["id"] as? String }, [otherID])
        let devices = try await f.app.json(.GET, "/v1/agents/devices", token: f.human)
        let listed = (devices.list?.first?["bindings"] as? [[String: Any]])?.compactMap { $0["id"] as? String }
        XCTAssertEqual(listed, [otherID])
        let refused = try await f.app.json(.POST, "/v1/agents/jobs", ["id": UUID().uuidString, "taskID": f.taskID, "bindingID": f.bindingID,
            "taskRevision": 1, "mode": "implement", "scope": "Again"], token: f.human)
        XCTAssertEqual(refused.status, .notFound)
        let pending = try await f.app.json(.GET, "/v1/runner/jobs", token: f.runner)
        XCTAssertEqual(pending.list?.count, 0)

        // The device and the other binding keep working.
        let next = try await f.release(binding: otherID)
        _ = try await f.claim(next)
        let again = try await f.app.json(.DELETE, "/v1/agents/bindings/\(f.bindingID)", token: f.human)
        XCTAssertEqual(again.status, .notFound)
    }

    func testBindingWithoutHistoryIsRemovedAndForeignCallerIsRejected() async throws {
        let f = try await AgentFixture.make()
        defer { Task { await f.app.shutdown() } }
        let stranger = User(displayName: "Stranger", isAdmin: false)
        try await stranger.save(on: f.app.app.db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: stranger.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.app.db)
        let foreign = try await f.app.json(.DELETE, "/v1/agents/bindings/\(f.bindingID)", token: token)
        XCTAssertEqual(foreign.status, .notFound)
        let unknown = try await f.app.json(.DELETE, "/v1/agents/bindings/\(UUID().uuidString)", token: f.human)
        XCTAssertEqual(unknown.status, .notFound)

        let revoked = try await f.app.json(.DELETE, "/v1/agents/bindings/\(f.bindingID)", token: f.human)
        XCTAssertEqual(revoked.status, .noContent)
        let row = try await ProjectRunnerBinding.find(UUID(uuidString: f.bindingID), on: f.app.app.db)
        XCTAssertNil(row)
    }
}
