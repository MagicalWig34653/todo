import Fluent
import XCTVapor
@testable import TodoKit

/// Cross-language contract: server command -> device parser/heartbeat -> authenticated route -> stored report.
/// System calls are simulated; installing the program and enforcing host limits belong to the Linux VM tests.
final class DeviceNodeContractTests: XCTestCase {
    private var root: URL {
        URL(fileURLWithPath: #filePath).deletingLastPathComponent()
            .deletingLastPathComponent().deletingLastPathComponent()
    }

    func testHeartbeatContractDeclaresZeroDiskUsageMinimum() throws {
        let yaml = try String(contentsOf: root.appendingPathComponent("contracts/device-node.yaml"), encoding: .utf8)
        // A focused guard for the current inline schema; general YAML/OpenAPI validation is separate.
        let field = try XCTUnwrap(yaml.components(separatedBy: .newlines).first {
            $0.trimmingCharacters(in: .whitespaces).hasPrefix("diskUsedBytes:")
        })
        XCTAssertNotNil(field.range(of: #"\btype:\s*integer\b"#, options: .regularExpression))
        XCTAssertNotNil(field.range(of: #"\bminimum:\s*0\s*[,}]"#, options: .regularExpression),
                        "The heartbeat contract must declare the server's nonnegative disk usage boundary")
    }

    private func heartbeat(command: String) throws -> [String: Any] {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        process.arguments = ["python3", "-B", root.appendingPathComponent("linux-node/tests/contract_report.py").path, command]
        let output = Pipe()
        let errors = Pipe()
        process.standardOutput = output
        process.standardError = errors
        try process.run()
        let data = output.fileHandleForReading.readDataToEndOfFile()
        let diagnostics = errors.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        XCTAssertEqual(process.terminationStatus, 0, String(decoding: diagnostics, as: UTF8.self))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    func testEveryCommandWindowReachesTheStoredDeviceReport() async throws {
        let f = try await OAuthFixture.make()
        do {
            f.user.isAdmin = true
            try await f.user.save(on: f.test.app.db)
            for window in ["always", "night", "idle", "night-idle"] {
                // Different numbers expose swapped options or accidental defaults.
                let expected = DeviceLimits(cpu: 31, ram: 47, disk: 73, when: window)
                let limits: [String: Any] = ["cpu": expected.cpu, "ram": expected.ram, "disk": expected.disk, "when": window]
                let added = try await f.test.json(.POST, "/v1/devices", ["limits": limits], token: f.session)
                XCTAssertEqual(added.status, .ok)
                let id = try XCTUnwrap((added.body?["deviceID"] as? String).flatMap(UUID.init(uuidString:)))
                let command = try XCTUnwrap(added.body?["command"] as? String)
                let code = try XCTUnwrap(added.body?["code"] as? String)
                XCTAssertFalse(command.contains(code), "The code is entered separately on the device")
                let paired = try await f.test.json(.POST, "/v1/runner/pair", ["code": code])
                XCTAssertEqual(paired.status, .ok)
                let token = try XCTUnwrap(paired.body?["token"] as? String)
                let generated = try heartbeat(command: command)
                let decoded = try JSONDecoder().decode(DeviceReport.self, from: JSONSerialization.data(withJSONObject: generated))
                XCTAssertEqual(decoded.limits, expected, window)
                XCTAssertEqual(decoded.chosen, expected, window)
                XCTAssertEqual(decoded.diskUsedBytes, 0)

                for used in [0, 123_456_789] {
                    var body = generated
                    body["diskUsedBytes"] = used
                    let accepted = try await f.test.json(.POST, "/v1/node/heartbeat", body, token: token)
                    XCTAssertEqual(accepted.status, .ok, window)
                    let found = try await ComputeDevice.find(id, on: f.test.app.db)
                    let row = try XCTUnwrap(found)
                    let report = try XCTUnwrap(row.report)
                    let stored = try JSONDecoder().decode(DeviceReport.self, from: Data(report.utf8))
                    XCTAssertEqual(stored.limits, expected, window)
                    XCTAssertEqual(stored.chosen, expected, window)
                    XCTAssertEqual(stored.diskUsedBytes, used)
                    XCTAssertNotNil(row.lastSeenAt)

                    var invalid = body
                    invalid["diskUsedBytes"] = -1
                    let refused = try await f.test.json(.POST, "/v1/node/heartbeat", invalid, token: token)
                    XCTAssertEqual(refused.status, .badRequest)
                    let foundAgain = try await ComputeDevice.find(id, on: f.test.app.db)
                    let unchanged = try XCTUnwrap(foundAgain)
                    XCTAssertEqual(unchanged.report, report, "Rejected reports must not replace the last valid report")
                    XCTAssertEqual(unchanged.lastSeenAt, row.lastSeenAt)
                }
            }
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }
}
