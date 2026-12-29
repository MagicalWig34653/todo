import Fluent
import XCTVapor
@testable import TodoKit

/// Compute devices (card 6C6FC1E0, contracts/devices.yaml and device-node.yaml): one-time code, project choice, jobs,
/// pause, emergency stop and removal. The device side is played with plain requests.
final class ComputeDeviceTests: XCTestCase {
    private static let commit = String(repeating: "a", count: 40)
    private static var limits: [String: Any] { ["cpu": 50, "ram": 50, "disk": 100, "when": "always"] }

    func testStoredDevicePolicyRequiresAnUnrestrictedSelection() {
        let project = UUID(), other = UUID(), group = UUID()
        let visible: Set<UUID> = [project, other]
        let restricted: [SelectionRule?] = [
            nil,
            SelectionRule(),
            SelectionRule(groupIDs: [group]),
            SelectionRule(mode: SelectionRule.allExcept, excludedProjectIDs: [UUID()]),
            SelectionRule(mode: SelectionRule.allExcept, excludedGroupIDs: [group]),
            SelectionRule(mode: "unknown"),
        ]
        for rule in restricted {
            XCTAssertFalse(MCPController.permitsWholeDeviceChanges(rule: rule, visible: visible, reachable: visible),
                           "A restricted selection stays restricted even when every current project is reachable: \(String(describing: rule))")
        }
        XCTAssertFalse(MCPController.permitsWholeDeviceChanges(rule: nil, visible: [], reachable: []))
        let all = SelectionRule(mode: SelectionRule.allExcept)
        XCTAssertTrue(MCPController.permitsWholeDeviceChanges(rule: all, visible: visible, reachable: visible))
        XCTAssertTrue(MCPController.permitsWholeDeviceChanges(rule: all, visible: [], reachable: []))
        XCTAssertFalse(MCPController.permitsWholeDeviceChanges(rule: all, visible: visible, reachable: [project]),
                       "The person's other visible projects still require coverage")
    }

    private struct Fixture {
        let f: OAuthFixture
        var test: TestApp { f.test }
        var projectID: String { f.project.id!.uuidString }
        func call(_ method: HTTPMethod, _ path: String, _ body: [String: Any]? = nil, status: HTTPStatus = .ok,
                  file: StaticString = #filePath, line: UInt = #line) async throws -> [String: Any] {
            let r = try await test.json(method, path, body, token: f.session)
            XCTAssertEqual(r.status, status, String(describing: r.body), file: file, line: line)
            return r.body ?? [:]
        }
        func node(_ path: String, _ body: [String: Any], _ token: String) async throws -> (status: HTTPStatus, body: [String: Any]) {
            let r = try await test.json(.POST, path, body, token: token)
            return (r.status, r.body ?? [:])
        }
        /// Adds a device and redeems its code, like the program on the device does.
        func device(projects: [[String: Any]] = []) async throws -> (id: String, token: String) {
            let added = try await call(.POST, "/v1/devices", ["limits": limits, "projects": projects])
            let code = try XCTUnwrap(added["code"] as? String)
            let paired = try await test.json(.POST, "/v1/runner/pair", ["code": code])
            XCTAssertEqual(paired.status, .ok, String(describing: paired.body))
            return (try XCTUnwrap(added["deviceID"] as? String), try XCTUnwrap(paired.body?["token"] as? String))
        }
        func beat(_ token: String, running: [String] = []) async throws -> (status: HTTPStatus, body: [String: Any]) {
            try await node("/v1/node/heartbeat", ["version": "0.1.0", "limits": limits, "chosen": limits, "recipes": ["python-unittest"],
                                                  "runningJobIDs": running, "diskUsedBytes": 1, "cores": 4, "memoryGB": 8], token)
        }
        func claim(_ token: String) async throws -> (status: HTTPStatus, body: [String: Any]) {
            try await node("/v1/node/jobs/claim", ["recipes": ["python-unittest"]], token)
        }
        /// Claims the self check and reports it as passed, so that later claims see real jobs.
        func passSelfCheck(_ token: String) async throws {
            let job = try await claim(token)
            XCTAssertEqual(job.body["kind"] as? String, "selfcheck", String(describing: job.body))
            let done = try await node("/v1/node/jobs/\(job.body["id"] as? String ?? "")/result", ["outcome": "passed", "output": "ok"], token)
            XCTAssertEqual(done.status, .noContent)
        }
        func queueTest() async throws -> [String: Any] {
            try await call(.POST, "/v1/devices/jobs", ["projectID": projectID, "recipe": "python-unittest", "commit": commit])
        }
        func deviceEntry(_ id: String) async throws -> [String: Any] {
            let list = try await call(.GET, "/v1/devices")
            return try XCTUnwrap((list["devices"] as? [[String: Any]])?.first { $0["id"] as? String == id }, "no device \(id)")
        }
    }

    private func fixture(admin: Bool = true, _ run: (Fixture) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            f.user.isAdmin = admin
            try await f.user.save(on: f.test.app.db)
            try await ProjectRepositoryBinding(projectID: f.project.id!, ownerID: f.user.id!, repoKey: "github.com/example/public",
                                               staleAfterDays: 7).save(on: f.test.app.db)
            try await run(Fixture(f: f))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private var choice: (String) -> [[String: Any]] { { [["projectID": $0, "tests": true, "builds": false]] } }

    func testOnlyAdministratorsSeeAndAddDevices() async throws {
        try await fixture(admin: false) { x in
            _ = try await x.call(.GET, "/v1/devices", status: .forbidden)
            _ = try await x.call(.POST, "/v1/devices", ["limits": Self.limits], status: .forbidden)
        }
    }

    func testCodeWorksOnceForTenMinutesAndYieldsNoRunner() async throws {
        try await fixture { x in
            let added = try await x.call(.POST, "/v1/devices", ["limits": Self.limits, "name": "Build box"])
            let code = try XCTUnwrap(added["code"] as? String)
            XCTAssertEqual(added["command"] as? String,
                           "curl -fsS \(x.test.settings.relyingPartyOrigin)/node | sh -s -- --cpu 50 --ram 50 --disk 100 --when always")
            for when in ["night", "idle", "night-idle"] {
                let more = try await x.call(.POST, "/v1/devices", ["limits": ["cpu": 50, "ram": 50, "disk": 100, "when": when]])
                XCTAssertTrue((more["command"] as? String ?? "").hasSuffix("--when \(when)"), String(describing: more["command"]))
            }
            let paired = try await x.test.json(.POST, "/v1/runner/pair", ["code": code])
            XCTAssertEqual(paired.status, .ok)
            let token = try XCTUnwrap(paired.body?["token"] as? String)
            let again = try await x.test.json(.POST, "/v1/runner/pair", ["code": code])
            XCTAssertEqual(again.status, .unauthorized)
            // Not a runner: the Mac routes refuse this token, and it shows up in no account's runner list.
            let runner = try await x.test.json(.GET, "/v1/runner/bindings", token: token)
            XCTAssertEqual(runner.status, .unauthorized)
            let runners = try await x.test.json(.GET, "/v1/agents/devices", token: x.f.session)
            XCTAssertEqual(runners.list?.count, 0)

            let late = try await x.call(.POST, "/v1/devices", ["limits": Self.limits])
            for device in try await ComputeDevice.query(on: x.test.app.db).all() where device.tokenHash == nil {
                device.codeExpiresAt = Date().addingTimeInterval(-1)
                try await device.save(on: x.test.app.db)
            }
            let expired = try await x.test.json(.POST, "/v1/runner/pair", ["code": try XCTUnwrap(late["code"] as? String)])
            XCTAssertEqual(expired.status, .unauthorized)
        }
    }

    func testJobsRunOnlyForAllowedProjects() async throws {
        try await fixture { x in
            let d = try await x.device()
            _ = try await x.beat(d.token)
            try await x.passSelfCheck(d.token)
            _ = try await x.queueTest()
            let off = try await x.claim(d.token)
            XCTAssertEqual(off.status, .noContent, "new projects are off")
            _ = try await x.call(.PUT, "/v1/devices/\(d.id)/projects", ["projects": choice(x.projectID)])
            let job = try await x.claim(d.token)
            XCTAssertEqual(job.status, .ok)
            XCTAssertEqual(Set(job.body.keys), ["id", "kind", "recipe", "cloneURL", "commit", "directory"])
            XCTAssertEqual(job.body["cloneURL"] as? String, "https://github.com/example/public.git")
            let id = try XCTUnwrap(job.body["id"] as? String)
            // Taking the project away ends the running job with the next heartbeat.
            _ = try await x.call(.PUT, "/v1/devices/\(d.id)/projects", ["projects": [["projectID": x.projectID, "tests": false]]])
            let beat = try await x.beat(d.token, running: [id])
            XCTAssertEqual(beat.body["cancelJobIDs"] as? [String], [id])
        }
    }

    func testResultIsStoredOnceWithoutSecrets() async throws {
        try await fixture { x in
            let d = try await x.device(projects: choice(x.projectID))
            try await x.passSelfCheck(d.token)
            _ = try await x.queueTest()
            let job = try await x.claim(d.token)
            let path = "/v1/node/jobs/\(try XCTUnwrap(job.body["id"] as? String))/result"
            let secret = "ghp_" + String(repeating: "A1b2", count: 9)
            let body: [String: Any] = ["outcome": "failed", "output": String(repeating: "x", count: 70_000) + "\ntoken \(secret)\n", "exitCode": 1]
            let first = try await x.node(path, body, d.token)
            XCTAssertEqual(first.status, .noContent)
            let again = try await x.node(path, body, d.token)
            XCTAssertEqual(again.status, .noContent)
            let detail = try await x.call(.GET, "/v1/devices/\(d.id)")
            let stored = try XCTUnwrap((detail["jobs"] as? [[String: Any]])?.first { $0["kind"] as? String == "test" })
            let output = try XCTUnwrap(stored["output"] as? String)
            XCTAssertFalse(output.contains(secret))
            XCTAssertLessThanOrEqual(output.utf8.count, 66_000)
            XCTAssertEqual(stored["outcome"] as? String, "failed")
            let foreign = try await x.device()
            let other = try await x.node(path, body, foreign.token)
            XCTAssertEqual(other.status, .conflict)
        }
    }

    func testPauseStopAllAndRequeue() async throws {
        try await fixture { x in
            let d = try await x.device(projects: choice(x.projectID))
            try await x.passSelfCheck(d.token)
            _ = try await x.queueTest()
            _ = try await x.call(.PUT, "/v1/devices/\(d.id)", ["paused": true])
            let paused = try await x.claim(d.token)
            XCTAssertEqual(paused.status, .noContent)
            let beat = try await x.beat(d.token)
            XCTAssertEqual(beat.body["paused"] as? Bool, true)
            _ = try await x.call(.PUT, "/v1/devices/\(d.id)", ["paused": false])
            let job = try await x.claim(d.token)
            let id = try XCTUnwrap(job.body["id"] as? String)

            _ = try await x.call(.POST, "/v1/devices/stop", [:])
            let stop = try await x.beat(d.token, running: [id])
            XCTAssertEqual(stop.body["command"] as? String, "stopJobs")
            XCTAssertEqual(stop.body["paused"] as? Bool, true)
            let back = try await x.node("/v1/node/jobs/\(id)/result", ["outcome": "requeued", "output": ""], d.token)
            XCTAssertEqual(back.status, .noContent)
            _ = try await x.call(.PUT, "/v1/devices/\(d.id)", ["paused": false])
            let again = try await x.claim(d.token)
            XCTAssertEqual(again.body["id"] as? String, id)
        }
    }

    func testALostLeaseGoesToAnotherDevice() async throws {
        try await fixture { x in
            let first = try await x.device(projects: choice(x.projectID))
            try await x.passSelfCheck(first.token)
            _ = try await x.queueTest()
            let job = try await x.claim(first.token)
            let second = try await x.device(projects: choice(x.projectID))
            try await x.passSelfCheck(second.token)
            let busy = try await x.claim(second.token)
            XCTAssertEqual(busy.status, .noContent)
            for row in try await ComputeJob.query(on: x.test.app.db).filter(\.$state == "running").all() {
                row.leaseUntil = Date().addingTimeInterval(-1)
                try await row.save(on: x.test.app.db)
            }
            let taken = try await x.claim(second.token)
            XCTAssertEqual(taken.body["id"] as? String, job.body["id"] as? String)
        }
    }

    func testRemovalLetsTheJobFinishThenCounts() async throws {
        try await fixture { x in
            let d = try await x.device(projects: choice(x.projectID))
            _ = try await x.beat(d.token)
            try await x.passSelfCheck(d.token)
            _ = try await x.queueTest()
            let job = try await x.claim(d.token)
            let id = try XCTUnwrap(job.body["id"] as? String)
            _ = try await x.call(.DELETE, "/v1/devices/\(d.id)?running=finish")
            let waiting = try await x.beat(d.token, running: [id])
            XCTAssertNil(waiting.body["command"])
            XCTAssertEqual(waiting.body["paused"] as? Bool, true)
            _ = try await x.node("/v1/node/jobs/\(id)/result", ["outcome": "passed", "output": "ok"], d.token)
            let remove = try await x.beat(d.token)
            XCTAssertEqual(remove.body["command"] as? String, "remove")
            let removed = try await x.node("/v1/node/removed", ["counted": 7, "left": [String]()], d.token)
            XCTAssertEqual(removed.status, .noContent)
            let after = try await x.beat(d.token)
            XCTAssertEqual(after.status, .unauthorized)
            let entry = try await x.deviceEntry(d.id)
            XCTAssertEqual(entry["state"] as? String, "removed")
            XCTAssertEqual(entry["removedCounted"] as? Int, 7)
            let gone = try await x.call(.DELETE, "/v1/devices/\(d.id)")
            XCTAssertEqual((gone["devices"] as? [Any])?.count, 0)
        }
    }

    func testASilentDeviceLosesAccessAtOnce() async throws {
        try await fixture { x in
            let d = try await x.device(projects: choice(x.projectID))
            try await x.passSelfCheck(d.token)
            _ = try await x.queueTest()
            _ = try await x.claim(d.token)
            // Never sent a heartbeat: it counts as switched off.
            _ = try await x.call(.DELETE, "/v1/devices/\(d.id)?running=finish")
            let beat = try await x.beat(d.token)
            XCTAssertEqual(beat.status, .unauthorized)
            let entry = try await x.deviceEntry(d.id)
            XCTAssertEqual(entry["state"] as? String, "revoked")
            let jobs = try await ComputeJob.query(on: x.test.app.db).filter(\.$state == "queued").count()
            XCTAssertEqual(jobs, 1)
        }
    }

    func testNewProjectsAreOffUntilSwitchedOn() async throws {
        try await fixture { x in
            let d = try await x.device()
            func allowed() async throws -> [String] {
                let detail = try await x.call(.GET, "/v1/devices/\(d.id)")
                return (detail["projects"] as? [[String: Any]] ?? []).filter { $0["tests"] as? Bool == true }.compactMap { $0["name"] as? String }
            }
            let first = Project(ownerID: x.f.user.id!, parentID: nil, name: "First new")
            try await first.save(on: x.test.app.db)
            let none = try await allowed()
            XCTAssertEqual(none, [])
            _ = try await x.call(.PUT, "/v1/devices/\(d.id)/projects", ["newTests": true])
            try await Task.sleep(nanoseconds: 1_100_000_000)
            try await Project(ownerID: x.f.user.id!, parentID: nil, name: "Second new").save(on: x.test.app.db)
            let added = try await allowed()
            XCTAssertEqual(added, ["Second new"])
            _ = try await x.call(.PUT, "/v1/devices/\(d.id)/projects", ["newTests": false])
            let kept = try await allowed()
            XCTAssertEqual(kept, ["Second new"], "switching off keeps what was already allowed")
        }
    }

    func testInstallerCarriesTheServerAddress() async throws {
        try await fixture { x in
            let file = TestTemp.path("install-node.sh")
            try "run --server '__TODOLINO_SERVER__'\n".write(toFile: file, atomically: true, encoding: .utf8)
            var settings = x.test.app.settings
            settings.nodeInstallerFile = file
            x.test.app.settings = settings
            let reply = try await x.test.rawReply(.GET, "/node", body: Data())
            XCTAssertEqual(reply.status, .ok)
            XCTAssertEqual(reply.text, "run --server '\(settings.relyingPartyOrigin)'\n")
        }
    }

    /// Project assignment stays within the connection; whole-device changes also require the stored unrestricted rule.
    /// Stopping stays open to every administrator connection.
    func testARestrictedConnectionOnlyAssignsItsProjects() async throws {
        try await fixture { x in
            let d = try await x.device()
            _ = try await x.beat(d.token)
            let scope = "projects:read tasks:read devices:write"
            let narrow = try await x.f.tokens(scope: scope).access
            let wide = try await x.f.tokens(scope: scope, projects: [x.f.project, x.f.other]).access
            let grants = try await OAuthGrant.query(on: x.test.app.db).all()
            let grant = try XCTUnwrap(grants.first { $0.explicitProjects.count == 2 })
            try await ProjectSelectionResolver(userID: x.f.user.requireID(), db: x.test.app.db)
                .store(SelectionRule(mode: SelectionRule.allExcept), of: grant.requireID())
            func refused(_ name: String, _ args: [String: Any], _ access: String) async throws -> Bool {
                let r = try await x.f.rpc("tools/call", ["name": name, "arguments": args], access: access)
                let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
                return result["isError"] as? Bool ?? false
            }
            let wholeDevice: [(String, [String: Any])] = [
                ("add_compute_device", ["limits": Self.limits]),
                ("set_compute_device_projects", ["deviceID": d.id, "newTests": true]),
                ("set_compute_device_projects", ["deviceID": d.id, "newBuilds": false]),
                ("update_compute_device", ["deviceID": d.id, "name": "Renamed"]),
                ("update_compute_device", ["deviceID": d.id, "limits": Self.limits]),
                ("update_compute_device", ["deviceID": d.id, "paused": false]),
                ("update_compute_device", ["deviceID": d.id, "paused": true, "name": "Renamed"]),
                ("remove_compute_device", ["deviceID": d.id, "running": "revoke"]),
            ]
            for (name, args) in wholeDevice {
                let no = try await refused(name, args, narrow)
                XCTAssertTrue(no, "\(name) \(args)")
            }
            let untouched = try await x.deviceEntry(d.id)
            XCTAssertNotEqual(untouched["name"] as? String, "Renamed")
            let own = try await refused("set_compute_device_projects", ["deviceID": d.id, "projects": choice(x.projectID)], narrow)
            XCTAssertFalse(own)
            let foreign = try await refused("set_compute_device_projects", ["deviceID": d.id, "projects": choice(x.f.other.id!.uuidString)], narrow)
            XCTAssertTrue(foreign)
            let paused = try await refused("update_compute_device", ["deviceID": d.id, "paused": true], narrow)
            XCTAssertFalse(paused)
            let stopped = try await refused("stop_compute_devices", [:], narrow)
            XCTAssertFalse(stopped)
            for (name, args) in wholeDevice {
                let no = try await refused(name, args, wide)
                XCTAssertFalse(no, "\(name) \(args)")
            }
        }
    }

    func testExplicitCurrentProjectsKeepDeviceChangesRestrictedForFutureProjects() async throws {
        try await fixture { x in
            let d = try await x.device(projects: choice(x.projectID))
            _ = try await x.beat(d.token)
            let access = try await x.f.tokens(scope: "projects:read tasks:read devices:write",
                                              projects: [x.f.project, x.f.other]).access
            func tool(_ name: String, _ args: [String: Any], denied: Bool,
                      reason: String? = nil, file: StaticString = #filePath, line: UInt = #line) async throws {
                let reply = try await x.f.rpc("tools/call", ["name": name, "arguments": args], access: access)
                let result = try XCTUnwrap(reply.body?["result"] as? [String: Any], file: file, line: line)
                XCTAssertEqual(result["isError"] as? Bool, denied, name, file: file, line: line)
                if let reason {
                    let text = (result["content"] as? [[String: Any]])?.first?["text"] as? String
                    XCTAssertEqual(text, reason, name, file: file, line: line)
                }
            }
            let changes: [(String, [String: Any])] = [
                ("add_compute_device", ["limits": Self.limits]),
                ("set_compute_device_projects", ["deviceID": d.id, "newTests": true]),
                ("set_compute_device_projects", ["deviceID": d.id, "newBuilds": true]),
                ("set_compute_device_projects", ["deviceID": d.id, "newTests": false, "projects": choice(x.f.other.id!.uuidString)]),
                ("update_compute_device", ["deviceID": d.id, "name": "Changed"]),
                ("update_compute_device", ["deviceID": d.id, "limits": ["cpu": 30, "ram": 30, "disk": 50, "when": "night"]]),
                ("update_compute_device", ["deviceID": d.id, "paused": false]),
                ("update_compute_device", ["deviceID": d.id, "paused": true, "name": "Changed"]),
                ("remove_compute_device", ["deviceID": d.id, "running": "revoke"]),
            ]
            func snapshot() async throws -> Data {
                let detail = try await x.call(.GET, "/v1/devices/\(d.id)")
                return try JSONSerialization.data(withJSONObject: detail, options: [.sortedKeys])
            }
            let before = try await snapshot()
            for (name, args) in changes {
                try await tool(name, args, denied: true, reason: "connection_restricted")
            }
            let after = try await snapshot()
            XCTAssertEqual(after, before, "Rejected whole-device changes preserve settings and project allocation")
            let count = try await ComputeDevice.query(on: x.test.app.db).count()
            XCTAssertEqual(count, 1)

            let later = Project(ownerID: x.f.user.id!, parentID: nil, name: "Created later")
            try await later.save(on: x.test.app.db)
            let laterID = try later.requireID().uuidString
            let detail = try await x.call(.GET, "/v1/devices/\(d.id)")
            XCTAssertEqual(detail["newTests"] as? Bool, false)
            XCTAssertEqual(detail["newBuilds"] as? Bool, false)
            let projects = try XCTUnwrap(detail["projects"] as? [[String: Any]])
            let laterChoice = try XCTUnwrap(projects.first { $0["projectID"] as? String == laterID })
            XCTAssertEqual(laterChoice["tests"] as? Bool, false)
            XCTAssertEqual(laterChoice["builds"] as? Bool, false)
            let ownChoice = try XCTUnwrap(projects.first { $0["projectID"] as? String == x.projectID })
            XCTAssertEqual(ownChoice["tests"] as? Bool, true)
            for (name, args) in changes {
                try await tool(name, args, denied: true, reason: "connection_restricted")
            }
            let unchanged = try await x.call(.GET, "/v1/devices/\(d.id)")
            XCTAssertEqual(try JSONSerialization.data(withJSONObject: unchanged, options: [.sortedKeys]),
                           try JSONSerialization.data(withJSONObject: detail, options: [.sortedKeys]))
            try await tool("set_compute_device_projects", ["deviceID": d.id, "projects": choice(laterID)], denied: true)
            try await tool("queue_compute_job", ["projectID": laterID, "recipe": "python-unittest"], denied: true)
            let stillUnchanged = try await snapshot()
            XCTAssertEqual(stillUnchanged, try JSONSerialization.data(withJSONObject: detail, options: [.sortedKeys]))
            try await tool("set_compute_device_projects", ["deviceID": d.id, "projects": choice(x.f.other.id!.uuidString)], denied: false)
            try await tool("queue_compute_job", ["projectID": x.projectID, "recipe": "python-unittest"], denied: false)
            try await tool("update_compute_device", ["deviceID": d.id, "paused": true], denied: false)
            try await tool("stop_compute_devices", [:], denied: false)
        }
    }

    func testPauseAndStopSayWhetherTheDeviceHasThem() async throws {
        try await fixture { x in
            let d = try await x.device(projects: choice(x.projectID))
            _ = try await x.beat(d.token)
            try await x.passSelfCheck(d.token)
            func control() async throws -> String? { try await x.deviceEntry(d.id)["control"] as? String }
            func report(paused: Bool, running: [String] = []) async throws {
                _ = try await x.node("/v1/node/heartbeat", ["version": "1", "limits": Self.limits, "recipes": ["python-unittest"],
                                                            "runningJobIDs": running, "diskUsedBytes": 1, "paused": paused], d.token)
            }
            let free = try await control()
            XCTAssertNil(free)
            _ = try await x.queueTest()
            let job = try await x.claim(d.token)
            let id = try XCTUnwrap(job.body["id"] as? String)
            _ = try await x.call(.POST, "/v1/devices/stop", [:])
            let asked = try await control()
            XCTAssertEqual(asked, "requested")
            try await report(paused: true, running: [id])
            let working = try await control()
            XCTAssertEqual(working, "requested", "the job still runs")
            try await report(paused: true)
            let done = try await control()
            XCTAssertEqual(done, "confirmed")
            let row = try await ComputeDevice.query(on: x.test.app.db).first()
            row?.lastSeenAt = Date().addingTimeInterval(-600)
            try await row?.save(on: x.test.app.db)
            let gone = try await control()
            XCTAssertEqual(gone, "unreachable")
            _ = try await x.call(.PUT, "/v1/devices/\(d.id)", ["paused": false])
            let resumed = try await control()
            XCTAssertNil(resumed)
        }
    }

    func testQueuedWithoutACommitTheDeviceTakesTheNewestState() async throws {
        try await fixture { x in
            let d = try await x.device(projects: choice(x.projectID))
            _ = try await x.beat(d.token)
            try await x.passSelfCheck(d.token)
            let queued = try await x.call(.POST, "/v1/devices/jobs", ["projectID": x.projectID, "recipe": "python-unittest"])
            XCTAssertNil(queued["commit"] as? String)
            func jobs() async throws -> [[String: Any]] {
                let detail = try await x.call(.GET, "/v1/devices/\(d.id)")
                return (detail["jobs"] as? [[String: Any]] ?? []).filter { $0["kind"] as? String == "test" }
            }
            let waiting = try await jobs()
            XCTAssertEqual(waiting.map { $0["state"] as? String }, ["queued"], "what was started is visible before a device takes it")
            let job = try await x.claim(d.token)
            XCTAssertEqual(Set(job.body.keys), ["id", "kind", "recipe", "cloneURL", "directory"])
            let running = try await jobs()
            XCTAssertNotNil(running.first?["startedAt"] as? String, "a running job says since when")
        }
    }

    func testTheDeviceSaysWhichSystemItIsAndHowBusy() async throws {
        try await fixture { x in
            let d = try await x.device()
            var body: [String: Any] = ["version": "1", "limits": Self.limits, "recipes": [String](), "runningJobIDs": [String](),
                                       "diskUsedBytes": 1, "os": "Debian GNU/Linux 13", "cpuPercent": 31, "ramPercent": 24]
            let stored = try await x.node("/v1/node/heartbeat", body, d.token)
            XCTAssertEqual(stored.status, .ok)
            let entry = try await x.deviceEntry(d.id)
            XCTAssertEqual(entry["os"] as? String, "Debian GNU/Linux 13")
            XCTAssertEqual(entry["cpuPercent"] as? Int, 31)
            XCTAssertEqual(entry["ramPercent"] as? Int, 24)
            for (key, value) in [("os", String(repeating: "x", count: 101) as Any), ("cpuPercent", 101), ("ramPercent", -1)] {
                var bad = body
                bad[key] = value
                let r = try await x.node("/v1/node/heartbeat", bad, d.token)
                XCTAssertEqual(r.status, .badRequest, key)
            }
            body["os"] = nil
            let older = try await x.node("/v1/node/heartbeat", body, d.token)
            XCTAssertEqual(older.status, .ok)
        }
    }

    func testReportedValuesAndCountsHaveToBePlausible() async throws {
        try await fixture { x in
            let d = try await x.device()
            var bad: [[String: Any]] = [["limits": ["cpu": 500, "ram": 50, "disk": 100, "when": "always"]],
                                        ["chosen": ["cpu": 50, "ram": 50, "disk": 999_999, "when": "always"]]]
            bad += [["cores": 0], ["cores": 100_000], ["memoryGB": -1], ["diskUsedBytes": -1]]
            for change in bad {
                var body: [String: Any] = ["version": "1", "limits": Self.limits, "recipes": [String](), "runningJobIDs": [String](),
                                           "diskUsedBytes": 1]
                body.merge(change) { _, new in new }
                let r = try await x.node("/v1/node/heartbeat", body, d.token)
                XCTAssertEqual(r.status, .badRequest, String(describing: change))
            }
            let more = try await x.node("/v1/node/removed", ["counted": 1, "left": ["dir", "file"]], d.token)
            XCTAssertEqual(more.status, .badRequest)
            let still = try await x.beat(d.token)
            XCTAssertEqual(still.status, .ok, "an implausible report changes nothing")
        }
    }

    func testAgentsUseTheSameServiceWithTheirOwnScope() async throws {
        try await fixture { x in
            let access = try await x.f.tokens(scope: "projects:read tasks:read devices:write").access
            func tool(_ name: String, _ args: [String: Any]) async throws -> (isError: Bool, text: String) {
                let r = try await x.f.rpc("tools/call", ["name": name, "arguments": args], access: access)
                let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
                return (result["isError"] as? Bool ?? false, ((result["content"] as? [[String: Any]])?.first?["text"] as? String) ?? "")
            }
            let refusedAdd = try await tool("add_compute_device", ["limits": Self.limits, "name": "From MCP"])
            XCTAssertTrue(refusedAdd.isError, refusedAdd.text)
            _ = try await x.call(.POST, "/v1/devices", ["limits": Self.limits, "name": "From the web"])
            let list = try await tool("list_compute_devices", [:])
            XCTAssertTrue(list.text.contains("From the web"), list.text)
            // The connection reaches only the allowed project.
            XCTAssertFalse(list.text.contains("Excluded"), list.text)
            let foreign = try await tool("queue_compute_job", ["projectID": x.f.other.id!.uuidString, "recipe": "python-unittest", "commit": Self.commit])
            XCTAssertTrue(foreign.isError, foreign.text)
            XCTAssertFalse(RunMCPToken.scopes.contains("devices:write"))
            x.f.user.isAdmin = false
            try await x.f.user.save(on: x.test.app.db)
            let refused = try await tool("list_compute_devices", [:])
            XCTAssertTrue(refused.isError, refused.text)
        }
    }
}
