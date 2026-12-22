import Crypto
import XCTVapor
@testable import TodoKit

/// The shared parser and helpers of card 090F504D. The three rule sets (SMTP/S3, webhook, deploy) stay separate
/// (ADR 0025, 0045); the table pins what each of them decided before the parser was shared.
final class SharedHelperTests: XCTestCase {
    private struct Case {
        let input: String
        let bytes: [UInt8]?
        let standard: Bool, strict: Bool, webhook: Bool
        let deploy: DeployAddressClass
        let reason: String

        init(_ input: String, _ bytes: [UInt8]?, _ standard: Bool, _ strict: Bool, _ webhook: Bool, _ deploy: DeployAddressClass,
             _ reason: String = DeployRefusal.blocked) {
            self.input = input; self.bytes = bytes; self.standard = standard; self.strict = strict
            self.webhook = webhook; self.deploy = deploy; self.reason = reason
        }
    }

    private static func v6(_ head: [UInt8], _ tail: [UInt8]) -> [UInt8] {
        head + Array(repeating: 0, count: 16 - head.count - tail.count) + tail
    }

    private static let table: [Case] = {
        let pub6 = v6([0x26, 0x06, 0x47, 0x00, 0x47, 0x00], [0x11, 0x11])
        let one6 = v6([], [1])
        let link6 = v6([0xfe, 0x80], [1])
        var rows: [Case] = [
            // IPv4
            Case("8.8.8.8", [8, 8, 8, 8], false, false, false, .open),
            Case("10.0.0.1", [10, 0, 0, 1], false, true, true, .internalAddress),
            Case("127.0.0.1", [127, 0, 0, 1], false, true, true, .forbidden, DeployRefusal.loopback),
            Case("169.254.169.254", [169, 254, 169, 254], true, true, true, .forbidden, DeployRefusal.metadata),
            // IPv6
            Case("2606:4700:4700::1111", pub6, false, false, false, .open),
            Case("::1", one6, false, true, true, .forbidden, DeployRefusal.loopback),
            Case("fd12::1", v6([0xfd, 0x12], [1]), false, true, true, .internalAddress),
            Case("::ffff:10.0.0.1", v6([], [0xff, 0xff, 10, 0, 0, 1]), false, true, true, .forbidden),
            // Zone
            Case("fe80::1%en0", link6, true, true, true, .forbidden, DeployRefusal.linkLocal),
            Case("2606:4700:4700::1111%en0", pub6, false, false, false, .open),
            // Square brackets: SMTP/S3 and webhook read the address, deploy refuses the spelling.
            Case("[8.8.8.8]", [8, 8, 8, 8], false, false, false, .forbidden),
            Case("[10.0.0.1]", [10, 0, 0, 1], false, true, true, .forbidden),
            Case("[127.0.0.1]", [127, 0, 0, 1], false, true, true, .forbidden),
            Case("[::1]", one6, false, true, true, .forbidden),
            Case("[2606:4700:4700::1111]", pub6, false, false, false, .forbidden),
            Case("[fe80::1%en0]", link6, true, true, true, .forbidden),
        ]
        // Invalid: every rule set fails closed. Brackets are removed before the zone, so a zone after "]" stays invalid.
        for bad in ["", "example.org", "256.1.1.1", "1.2.3", "[]", "[8.8.8.8", "8.8.8.8]", "[8.8.8.8]%en0", "[[::1]]", " 8.8.8.8"] {
            rows.append(Case(bad, nil, true, true, true, .forbidden))
        }
        return rows
    }()

    func testSharedParserTable() {
        for c in Self.table { XCTAssertEqual(IPAddress.octets(c.input), c.bytes, "'\(c.input)'") }
    }

    func testOutboundGuardRulesOverTable() {
        for c in Self.table {
            XCTAssertEqual(OutboundGuard.isBlocked(c.input, .standard), c.standard, "standard '\(c.input)'")
            XCTAssertEqual(OutboundGuard.isBlocked(c.input, .strict), c.strict, "strict '\(c.input)'")
            XCTAssertFalse(OutboundGuard.isBlocked(c.input, .off), "off '\(c.input)'")
        }
    }

    func testWebhookRulesOverTable() {
        for c in Self.table { XCTAssertEqual(WebhookTarget.isBlocked(c.input), c.webhook, "'\(c.input)'") }
    }

    func testDeployRulesOverTable() {
        for c in Self.table {
            XCTAssertEqual(DeployNetworkPolicy.classify(c.input, own: []), c.deploy, "classify '\(c.input)'")
            if c.deploy == .forbidden { XCTAssertEqual(DeployNetworkPolicy.fixedReason(c.input), c.reason, "reason '\(c.input)'") }
        }
    }

    func testDeployParserKeepsRefusingSquareBrackets() {
        for text in ["[8.8.8.8]", "[10.0.0.1]", "[::1]", "[fc00::1]"] {
            XCTAssertNil(DeployNetworkPolicy.octets(text), text)
            XCTAssertNil(DeployNetwork.parse(text), text)
        }
        XCTAssertEqual(DeployNetworkPolicy.octets("8.8.8.8"), [8, 8, 8, 8])
    }

    func testBoundedTextTrimsAndEnforcesLimitAndReason() throws {
        XCTAssertEqual(try boundedText("  a \n"), "a")
        XCTAssertEqual(try boundedText(String(repeating: "x", count: 200)).count, 200)
        XCTAssertEqual(try boundedText(" " + String(repeating: "x", count: 100) + " ", max: 100).count, 100)
        for (raw, max, reason) in [("   ", 200, "invalid_name"), (String(repeating: "x", count: 201), 200, "invalid_title"),
                                   (String(repeating: "x", count: 101), 100, "invalid_agent_name")] {
            XCTAssertThrowsError(try boundedText(raw, max: max, reason: reason)) {
                XCTAssertEqual(($0 as? Abort)?.reason, reason)
                XCTAssertEqual(($0 as? Abort)?.status, .badRequest)
            }
        }
    }

    func testOptionalStringFromJSON() throws {
        let object = JSONValue.object(["s": .string("v"), "n": .null, "i": .number(1)])
        XCTAssertEqual(try optionalString(object, "s"), "v")
        XCTAssertNil(try optionalString(object, "n"))
        XCTAssertNil(try optionalString(object, "missing"))
        XCTAssertThrowsError(try optionalString(object, "i")) { XCTAssertEqual(($0 as? Abort)?.reason, "invalid_i") }
    }

    func testChunked() {
        XCTAssertEqual([1, 2, 3, 4, 5].chunked(into: 2), [[1, 2], [3, 4], [5]])
        XCTAssertEqual([1, 2].chunked(into: 2), [[1, 2]])
        XCTAssertEqual([Int]().chunked(into: 2), [])
    }

    func testAPNsSenderOnlyWhenEnabled() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        XCTAssertNil(try APNsSender.configured(PushTests.config(enabled: false), client: t.app.client))
        XCTAssertNotNil(try APNsSender.configured(PushTests.config(), client: t.app.client))
        var broken = PushTests.config(); broken.keyPEM = nil
        XCTAssertThrowsError(try APNsSender.configured(broken, client: t.app.client))
    }

    /// One address check for Anthropic and GitHub (shared by `AnthropicConfig` and `GitHubAppConfig`).
    func testValidAPIBaseURL() {
        XCTAssertEqual(validAPIBaseURL("https://api.example.com"), "https://api.example.com")
        XCTAssertEqual(validAPIBaseURL("https://api.example.com//"), "https://api.example.com", "trailing slashes are dropped")
        XCTAssertEqual(validAPIBaseURL("http://127.0.0.1:8080"), "http://127.0.0.1:8080")
        XCTAssertEqual(validAPIBaseURL("http://localhost"), "http://localhost")
        for bad in ["http://api.example.com", "ftp://x.example.com", "https://", "https://u:p@x.example.com", "https://x.example.com?a=1",
                    "https://x.example.com#f", "x.example.com", ""] {
            XCTAssertNil(validAPIBaseURL(bad), bad)
        }
        XCTAssertEqual(AnthropicConfig.fromEnvironment(get: { ["ANTHROPIC_API_KEY": "k", "ANTHROPIC_BASE_URL": "http://evil.example.com"][$0] })?.baseURL, nil)
        XCTAssertEqual(AnthropicConfig.fromEnvironment(get: { ["ANTHROPIC_API_KEY": "k", "ANTHROPIC_BASE_URL": "http://localhost:9/"][$0] })?.baseURL, "http://localhost:9")
    }

    /// One walk through the project tree for the delete confirmation and the sharing checks.
    func testProjectSubtree() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let owner = User(displayName: "Anna", isAdmin: false)
        try await owner.save(on: t.app.db)
        let ownerID = try owner.requireID()
        let root = Project(ownerID: ownerID, parentID: nil, name: "Wurzel")
        try await root.save(on: t.app.db)
        let child = Project(ownerID: ownerID, parentID: try root.requireID(), name: "Kind")
        try await child.save(on: t.app.db)
        let grandchild = Project(ownerID: ownerID, parentID: try child.requireID(), name: "Enkel")
        try await grandchild.save(on: t.app.db)
        let other = Project(ownerID: ownerID, parentID: nil, name: "Anderes")
        try await other.save(on: t.app.db)
        let all = try await Project.subtree(of: root.requireID(), on: t.app.db)
        XCTAssertEqual(all, [try root.requireID(), try child.requireID(), try grandchild.requireID()])
        let leaf = try await Project.subtree(of: grandchild.requireID(), on: t.app.db)
        XCTAssertEqual(leaf, [try grandchild.requireID()])
    }
}
