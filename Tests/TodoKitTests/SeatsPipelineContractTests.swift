import Foundation
import XCTest

/// Pipeline stage 2 (card 76496935, contracts/seats.yaml 1.8.0): the orchestrator reads this contract to report the right half of
/// the pipeline in the SAME `report_seats` call. Additive: everything of 1.7.0 stays, nothing new is required.
final class SeatsPipelineContractTests: XCTestCase {
    private func contract() throws -> String {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        return try String(contentsOf: root.appendingPathComponent("contracts/seats.yaml"), encoding: .utf8)
    }

    /// The lines of one schema under `components.schemas`.
    private func schema(_ name: String, in yaml: String) -> String {
        let lines = yaml.components(separatedBy: "\n")
        guard let start = lines.firstIndex(of: "    \(name):") else { return "" }
        return lines[(start + 1)...].prefix { $0.hasPrefix("      ") || $0.isEmpty }.joined(separator: "\n")
    }

    private func assertProperties(_ names: [String], of schema: String, in yaml: String, line: UInt = #line) {
        let body = self.schema(schema, in: yaml)
        XCTAssertFalse(body.isEmpty, "schema \(schema) is missing", line: line)
        for name in names { XCTAssertTrue(body.contains("\n        \(name):"), "\(schema).\(name) is missing", line: line) }
    }

    func testDeclaresStationTimesVersionDeploymentAndJams() throws {
        let yaml = try contract()
        XCTAssertTrue(yaml.contains("\n  version: 1.10.0\n"))
        assertProperties(["releases", "deployments", "jams"], of: "SeatsReport", in: yaml)
        assertProperties(["releases", "deployments", "jams"], of: "SeatsSnapshot", in: yaml)
        assertProperties(["station", "trail", "rework", "stuck"], of: "QueueEntry", in: yaml)
        assertProperties(["trail", "rework"], of: "Seat", in: yaml)
        assertProperties(["id", "state", "since", "round", "reason"], of: "PipelineStation", in: yaml)
        assertProperties(["station", "at", "result"], of: "PipelineStep", in: yaml)
        assertProperties(["round", "from", "reason", "at"], of: "PipelineRework", in: yaml)
        assertProperties(["since", "reason"], of: "PipelineStuck", in: yaml)
        assertProperties(["station", "since", "reason", "project", "projectID"], of: "PipelineJam", in: yaml)
        assertProperties(["project", "projectID", "published", "pending", "stuck"], of: "PipelineRelease", in: yaml)
        assertProperties(["version", "state", "since", "cards", "moreCards"], of: "PipelineVersion", in: yaml)
        assertProperties(["card", "taskID", "mergedAt"], of: "PipelineCard", in: yaml)
        assertProperties(["project", "projectID", "target", "version", "since", "pendingVersion", "next", "stuck"], of: "PipelineDeployment", in: yaml)
    }

    /// Nothing of the existing report became mandatory.
    func testStaysAdditive() throws {
        let yaml = try contract()
        XCTAssertTrue(schema("SeatsReport", in: yaml).contains("      required: [seats]\n"))
        XCTAssertTrue(schema("Seat", in: yaml).contains("      required: [id, kind, state]\n"))
        XCTAssertTrue(schema("QueueEntry", in: yaml).contains("      required: [id, type]\n"))
    }
}
