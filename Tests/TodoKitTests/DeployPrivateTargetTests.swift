import Fluent
import Foundation
import NIOCore
import XCTVapor
@testable import TodoKit

/// Internal deploy targets (card 209CC3F7, ADR 0039 addenda): since 3.12.2026 (Abnahme f-a5b894fb, Lino 2.12. 22:20) internal
/// addresses are open to every account. Loopback, link-local, cloud metadata and the server itself stay refused whatever
/// anybody says. The address is checked at save time and again before every connection. The old release list
/// `security.deployPrivateTargets` is still accepted (no operator's configuration breaks) but has no effect.
final class DeployPrivateTargetTests: XCTestCase {
    typealias Obj = [String: Any]
    static let key = "security.deployPrivateTargets"

    /// Name to all of its addresses; an unknown name does not resolve.
    final class FixedDeployResolver: DeployHostResolver, @unchecked Sendable {
        private let lock = NSLock()
        private var map: [String: [String]]
        private let fallback: [String]?
        init(_ map: [String: [String]], fallback: [String]? = nil) { self.map = map; self.fallback = fallback }
        func set(_ host: String, _ addresses: [String]) { lock.withLock { map[host] = addresses } }
        func addresses(host: String, port: Int) async throws -> [String] {
            guard let found = lock.withLock({ map[host] }) ?? fallback else { throw OutboundUnresolvable() }
            return found
        }
    }

    struct Fixture {
        let o: OAuthFixture
        let transport: FakeDeployTransport
        let resolver: FixedDeployResolver
        var test: TestApp { o.test }
        var app: Application { o.test.app }
        /// `o.user` is the administrator of this fixture.
        var admin: String { o.session }
        var projectID: String { o.project.id!.uuidString }

        func call(_ method: HTTPMethod, _ path: String, _ body: Obj? = nil, session: String? = nil) async throws
            -> (status: HTTPStatus, body: Obj) {
            let r: (status: HTTPStatus, body: [String: Any]?, list: [[String: Any]]?, cookie: String?)
            if let body { r = try await test.json(method, path, body, token: session ?? admin) }
            else { r = try await test.json(method, path, token: session ?? admin) }
            return (r.status, r.body ?? [:])
        }

        func create(_ host: String, proto: String = "sftp", session: String? = nil, project: String? = nil) async throws
            -> (status: HTTPStatus, body: Obj) {
            try await call(.POST, "/v1/projects/\(project ?? projectID)/deploy-targets",
                           ["name": "Intern", "stage": "test", "protocol": proto, "host": host, "basePath": "site",
                            "username": "deploy", "password": "PW-geheim-7f3a9c"], session: session)
        }

        func created(_ host: String, proto: String = "sftp", file: StaticString = #filePath, line: UInt = #line) async throws -> String {
            let r = try await create(host, proto: proto)
            XCTAssertEqual(r.status, .created, "\(host): \(r.body)", file: file, line: line)
            return try XCTUnwrap(r.body["id"] as? String, file: file, line: line)
        }

        func expect(_ host: String, _ reason: String, session: String? = nil, project: String? = nil, proto: String = "sftp",
                    file: StaticString = #filePath, line: UInt = #line) async throws {
            let r = try await create(host, proto: proto, session: session, project: project)
            XCTAssertEqual(r.status, .badRequest, "\(host): \(r.body)", file: file, line: line)
            XCTAssertEqual(r.body["reason"] as? String, reason, host, file: file, line: line)
        }

        /// Sets (or with nil resets) the allow list as the administrator.
        @discardableResult
        func release(_ list: String?, file: StaticString = #filePath, line: UInt = #line) async throws -> Obj {
            let path = "/v1/admin/settings/\(DeployPrivateTargetTests.key)"
            let current = try await call(.GET, "/v1/admin/settings")
            let entry = (current.body["settings"] as? [Obj] ?? []).first { $0["key"] as? String == DeployPrivateTargetTests.key }
            let version = entry?["version"] as? Int ?? 0
            let r = try await list == nil ? call(.DELETE, "\(path)?version=\(version)")
                : call(.PUT, path, ["value": list!, "version": version])
            XCTAssertEqual(r.status, .ok, "\(r.body)", file: file, line: line)
            return r.body
        }

        /// Another account that is no administrator.
        func guest() async throws -> (id: String, session: String, project: String) {
            let user = User(displayName: "Gast", isAdmin: false)
            try await user.save(on: app.db)
            let session = AuthSupport.randomToken()
            try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(session),
                                  expiresAt: Date().addingTimeInterval(3600)).save(on: app.db)
            let project = Project(ownerID: try user.requireID(), parentID: nil, name: "Gastprojekt")
            try await project.save(on: app.db)
            return (try user.requireID().uuidString, session, try project.requireID().uuidString)
        }
    }

    func fixture(_ names: [String: [String]] = [:], _ run: (Fixture) async throws -> Void) async throws {
        let o = try await OAuthFixture.make()
        o.user.isAdmin = true
        try await o.user.save(on: o.test.app.db)
        let transport = FakeDeployTransport(), resolver = FixedDeployResolver(names)
        WebhookFixture.installRuntime(o.test.app)
        o.test.app.deployTransport = transport
        o.test.app.deployAllowPrivateHosts = false
        o.test.app.deployResolver = resolver
        o.test.app.deployOwnAddresses = { ["10.45.0.9", "fd12::9"] }
        let f = Fixture(o: o, transport: transport, resolver: resolver)
        do { try await run(f) } catch { await o.test.shutdown(); throw error }
        await o.test.shutdown()
    }

    // MARK: The setting

    func testOnlyAdministratorsSetTheListAndItAcceptsOnlyPrivateHostsAndNetworks() async throws {
        try await fixture { f in
            let saved = try await f.release(" Intern.Example.org , 10.45.0.0/24,192.168.1.5, fd12:3456::/48 ")
            XCTAssertEqual(saved["value"] as? String, "intern.example.org,10.45.0.0/24,192.168.1.5,fd12:3456::/48", "\(saved)")

            let guest = try await f.guest()
            let refused = try await f.call(.PUT, "/v1/admin/settings/\(Self.key)", ["value": "10.0.0.0/8", "version": 1], session: guest.session)
            XCTAssertEqual(refused.status, .forbidden)

            for entry in ["127.0.0.1", "127.0.0.0/8", "::1", "169.254.169.254", "169.254.0.0/16", "fe80::/10", "0.0.0.0/0", "::/0",
                          "8.8.8.8", "10.0.0.0/7", "172.0.0.0/8", "10.1.2.3/33", "10.1", "localhost", "a.localhost",
                          "http://intern.example.org", "intern.example.org:22", "*.example.org", "-x.example.org"] {
                let r = try await f.call(.PUT, "/v1/admin/settings/\(Self.key)", ["value": "10.45.0.3, \(entry)", "version": 1])
                XCTAssertEqual(r.status, .unprocessableEntity, "\(entry): \(r.body)")
                XCTAssertEqual(r.body["key"] as? String, Self.key, entry)
                XCTAssertTrue((r.body["message"] as? String ?? "").contains(entry.lowercased()), "the message names the entry: \(r.body)")
            }
        }
    }

    // MARK: Saving

    /// Abnahme f-a5b894fb / Lino 2.12. 22:20: internal addresses count like public ones. No list, no administrator.
    func testEveryAccountSavesInternalTargetsWithoutAnyRelease() async throws {
        let names = ["intern.example.org": ["10.45.0.3"], "other.example.org": ["10.47.0.3"], "public.example.org": ["203.0.113.10"]]
        try await fixture(names) { f in
            for host in ["10.45.0.3", "intern.example.org", "other.example.org", "public.example.org", "192.168.0.1", "172.16.5.4", "100.64.1.1",
                         "fd12:3456::7", "10.46.0.200"] {
                _ = try await f.created(host)
            }
            let guest = try await f.guest()
            for host in ["10.45.0.3", "intern.example.org", "192.168.0.1", "fd12:3456::7"] {
                let r = try await f.create(host, session: guest.session, project: guest.project)
                XCTAssertEqual(r.status, .created, "\(host): \(r.body)")
            }
            // What nobody needs as a target stays refused, with the code that names the reason. A name that does not resolve is
            // no lock (abnahme f-6b118920, Runde 2): it has its own code, a typo is fixed by the person.
            try await f.expect("unknown.example.org", "deploy_target_unresolvable")
            try await f.expect("127.0.0.1", "deploy_target_loopback", session: guest.session, project: guest.project)
        }
    }

    /// The old release list is still accepted but opens nothing more and closes nothing: every internal address is open anyway.
    func testTheOldReleaseListHasNoEffectAnyMore() async throws {
        try await fixture(["intern.example.org": ["10.45.0.3"]]) { f in
            try await f.release("10.46.0.0/24")
            _ = try await f.created("intern.example.org")
            _ = try await f.created("10.46.0.5")
            _ = try await f.created("10.99.0.1")
            try await f.release(nil)
            _ = try await f.created("10.46.0.5")
        }
    }

    func testAnAccountWithTheDeployRightUsesInternalTargetsOfOthers() async throws {
        try await fixture(["intern.example.org": ["10.45.0.3"]]) { f in
            let guest = try await f.guest()
            let id = try await f.created("intern.example.org")
            let grant = try await f.call(.PUT, "/v1/projects/\(f.projectID)/grants",
                                         ["principalType": "person", "principalID": guest.id, "role": "edit"])
            XCTAssertEqual(grant.status, .ok, "\(grant.body)")
            f.transport.hostKey = DeployHostKey(type: "ssh-ed25519", base64: Data(repeating: 1, count: 51).base64EncodedString())
            // "edit" (the deploy right) tests and compares; the target is the administrator's, so settings stay closed.
            let test = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:], session: guest.session)
            XCTAssertNotEqual(test.body["code"] as? String, "deploy_target_not_allowed", "\(test.body)")
            XCTAssertNil(test.body["code"].flatMap { $0 as? String }.flatMap { $0.hasPrefix("deploy_target_") ? $0 : nil }, "\(test.body)")
            let compare = try await f.call(.POST, "/v1/deploy-targets/\(id)/compare", ["files": [Obj]()], session: guest.session)
            XCTAssertNotEqual(compare.body["code"] as? String, "deploy_target_not_allowed", "\(compare.body)")
            XCTAssertNil(compare.body["code"].flatMap { $0 as? String }.flatMap { $0.hasPrefix("deploy_target_") ? $0 : nil }, "\(compare.body)")
            let renamed = try await f.call(.PATCH, "/v1/deploy-targets/\(id)", ["basePath": "elsewhere"], session: guest.session)
            XCTAssertTrue([HTTPStatus.forbidden, .notFound].contains(renamed.status), "\(renamed.body)")
        }
    }

    // MARK: Always refused

    func testLoopbackLinkLocalAndTheServerItselfStayRefusedWhateverTheListSays() async throws {
        let bad: [String: [String]] = [
            "loop.example.org": ["127.0.0.1"], "loop6.example.org": ["::1"], "meta.example.org": ["169.254.169.254"],
            "link6.example.org": ["fe80::1"], "aws6.example.org": ["fd00:ec2::254"], "zero.example.org": ["0.0.0.0"],
            "mapped.example.org": ["::ffff:10.45.0.3"], "ali.example.org": ["100.100.100.200"], "gcp6.example.org": ["fd20:ce::254"],
            "self.example.org": ["10.45.0.9"], "self6.example.org": ["fd12::9"], "localhost": ["127.0.0.1", "::1"],
        ]
        try await fixture(bad) { f in
            // Every name is listed, and the widest networks the list accepts.
            try await f.release(bad.keys.filter { $0 != "localhost" }.sorted().joined(separator: ",")
                                + ",10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,100.64.0.0/10,fc00::/7")
            // The server itself has its own code (abnahme f-6b118920): its operator can open it, nobody can open the rest.
            // Abnahme f-6b118920, Runde 2: each fixed lock names its reason (loopback, metadata, link-local, reserved).
            let codes: [String: String] = [
                "self.example.org": "deploy_target_own_server", "self6.example.org": "deploy_target_own_server", "10.45.0.9": "deploy_target_own_server",
                "fd12::9": "deploy_target_own_server",
                "loop.example.org": "deploy_target_loopback", "loop6.example.org": "deploy_target_loopback", "localhost": "deploy_target_loopback",
                "zero.example.org": "deploy_target_loopback", "127.0.0.1": "deploy_target_loopback", "127.9.9.9": "deploy_target_loopback",
                "::1": "deploy_target_loopback", "0.0.0.0": "deploy_target_loopback", "::ffff:127.0.0.1": "deploy_target_loopback",
                "meta.example.org": "deploy_target_metadata", "aws6.example.org": "deploy_target_metadata", "ali.example.org": "deploy_target_metadata",
                "gcp6.example.org": "deploy_target_metadata", "169.254.169.254": "deploy_target_metadata", "fd00:ec2::254": "deploy_target_metadata",
                "fd20:ce::254": "deploy_target_metadata",
                "link6.example.org": "deploy_target_link_local", "169.254.1.1": "deploy_target_link_local", "fe80::1": "deploy_target_link_local",
                "mapped.example.org": "deploy_target_blocked", "224.0.0.1": "deploy_target_blocked", "2001:db8::1": "deploy_target_blocked",
            ]
            func code(_ host: String) -> String { codes[host] ?? "missing" }
            for host in bad.keys.sorted() { try await f.expect(host, code(host)) }
            let guest = try await f.guest()
            for literal in ["127.0.0.1", "127.9.9.9", "::1", "169.254.169.254", "169.254.1.1", "0.0.0.0", "10.45.0.9", "fd12::9",
                            "fd00:ec2::254", "fd20:ce::254", "::ffff:127.0.0.1", "fe80::1", "224.0.0.1", "2001:db8::1"] {
                try await f.expect(literal, code(literal))
                try await f.expect(literal, code(literal), session: guest.session, project: guest.project)
            }
        }
    }

    /// Without the injected double: the addresses of this machine's interfaces and of the server's public address.
    func testTheDefaultOwnAddressesCoverTheInterfacesAndThePublicName() async throws {
        try await fixture(["localhost": ["10.45.0.77"]]) { f in
            f.app.deployOwnAddresses = nil
            let own = try await f.app.deployServerAddresses()
            let interfaces = try System.enumerateDevices().compactMap { $0.address?.ipAddress }
            XCTAssertFalse(interfaces.isEmpty)
            for address in interfaces { XCTAssertTrue(own.contains(address), "\(address) missing in \(own)") }
            // RP_ORIGIN of the test app is on localhost: whatever that name resolves to counts as the server.
            XCTAssertTrue(own.contains("10.45.0.77"), "\(own)")
        }
    }

    func testEveryAddressSpellingOfTheServerIsRefused() async throws {
        try await fixture { f in
            try await f.release("fc00::/7")
            try await f.expect("fd12:0:0:0:0:0:0:9", "deploy_target_own_server")
        }
    }

    /// Abnahme f-6b118920, Befund 2: the message named the operator but gave no way. `DEPLOY_ALLOW_OWN_SERVER=true` (also in production)
    /// opens the server's own addresses, for sites on the same host as Todolino. Loopback, link-local and metadata stay refused.
    func testTheOperatorOpensTheServersOwnAddressesWithAnEnvironmentVariable() async throws {
        let names: [String: [String]] = ["self.example.org": ["10.45.0.9"], "loop.example.org": ["127.0.0.1"], "mixed.example.org": ["10.45.0.9", "127.0.0.1"]]
        try await fixture(names) { f in
            XCTAssertFalse(f.app.deployAllowOwnServer)
            try await f.expect("self.example.org", "deploy_target_own_server")
            // A name that also points at loopback stays refused by the rule nobody can open (FTPS: every address counts).
            try await f.expect("mixed.example.org", "deploy_target_loopback", proto: "ftps")

            setenv("DEPLOY_ALLOW_OWN_SERVER", "true", 1)
            defer { unsetenv("DEPLOY_ALLOW_OWN_SERVER") }
            f.app.environment = .production
            defer { f.app.environment = .testing }
            XCTAssertTrue(f.app.deployAllowOwnServer, "the operator's switch works in production")
            let guest = try await f.guest()
            for (host, proto) in [("self.example.org", "sftp"), ("10.45.0.9", "sftp"), ("fd12::9", "ftp")] {
                let r = try await f.create(host, proto: proto, session: guest.session, project: guest.project)
                XCTAssertEqual(r.status, .created, "\(host): \(r.body)")
            }
            for (host, code) in [("loop.example.org", "deploy_target_loopback"), ("127.0.0.1", "deploy_target_loopback"),
                                 ("169.254.169.254", "deploy_target_metadata"), ("fd00:ec2::254", "deploy_target_metadata")] { try await f.expect(host, code) }
            try await f.expect("mixed.example.org", "deploy_target_loopback", proto: "ftps")
            XCTAssertEqual(f.transport.scannedHosts, [])
        }
    }

    // MARK: Before every connection

    func testTheAddressIsCheckedAgainBeforeEveryConnection() async throws {
        try await fixture(["intern.example.org": ["10.45.0.3"]]) { f in
            let id = try await f.created("intern.example.org")
            f.transport.hostKey = DeployHostKey(type: "ssh-ed25519", base64: Data(repeating: 1, count: 51).base64EncodedString())
            let fingerprint = f.transport.hostKey!.fingerprint
            let confirm = try await f.call(.POST, "/v1/deploy-targets/\(id)/host-key", ["fingerprint": fingerprint])
            XCTAssertEqual(confirm.status, .ok, "\(confirm.body)")
            let ok = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:])
            XCTAssertEqual(ok.body["ok"] as? Bool, true, "\(ok.body)")
            XCTAssertEqual(f.transport.connections.map(\.host), ["10.45.0.3"], "SFTP connects to the checked address")

            func refused(_ code: String, line: UInt = #line) async throws {
                let scanned = f.transport.scannedHosts.count, used = f.transport.connections.count
                let test = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:])
                XCTAssertEqual(test.body["code"] as? String, code, "\(test.body)", line: line)
                let compare = try await f.call(.POST, "/v1/deploy-targets/\(id)/compare", ["files": [Obj]()])
                XCTAssertEqual(compare.body["code"] as? String, code, "\(compare.body)", line: line)
                let key = try await f.call(.POST, "/v1/deploy-targets/\(id)/host-key", ["fingerprint": fingerprint])
                XCTAssertEqual(key.body["reason"] as? String, code, "\(key.body)", line: line)
                XCTAssertEqual(f.transport.scannedHosts.count, scanned, "no connection", line: line)
                XCTAssertEqual(f.transport.connections.count, used, "no connection", line: line)
            }
            // DNS rebinding to something that is never allowed, for a target an administrator saved or not.
            f.resolver.set("intern.example.org", ["127.0.0.1"])
            try await refused("deploy_target_loopback")
            f.resolver.set("intern.example.org", ["169.254.169.254"])
            try await refused("deploy_target_metadata")
            // The name vanished from DNS: no lock, its own code.
            f.resolver.set("intern.example.org", [])
            try await refused("deploy_target_unresolvable")
            // Back to an internal address, and the account is no administrator (never needed): it connects again.
            f.resolver.set("intern.example.org", ["10.45.0.3"])
            let user = try await User.find(f.o.user.requireID(), on: f.app.db)
            user!.isAdmin = false
            try await user!.save(on: f.app.db)
            let again = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:])
            XCTAssertEqual(again.body["ok"] as? Bool, true, "\(again.body)")
        }
    }

    /// An invited account saves a public name and later points it at the server itself or at its metadata service.
    func testAPublicNameRebindingToTheServerIsRefusedForOtherAccounts() async throws {
        try await fixture(["evil.example.org": ["203.0.113.10"]]) { f in
            let guest = try await f.guest()
            let r = try await f.create("evil.example.org", session: guest.session, project: guest.project)
            XCTAssertEqual(r.status, .created, "\(r.body)")
            let id = try XCTUnwrap(r.body["id"] as? String)
            for (bad, code) in [("10.45.0.9", "deploy_target_own_server"), ("127.0.0.1", "deploy_target_loopback"), ("169.254.169.254", "deploy_target_metadata")] {
                f.resolver.set("evil.example.org", [bad])
                let test = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:], session: guest.session)
                XCTAssertEqual(test.body["code"] as? String, code, "\(bad): \(test.body)")
            }
            XCTAssertEqual(f.transport.scannedHosts, [])
        }
    }

    func testANameWithSeveralAddressesConnectsOnlyToAPermittedOne() async throws {
        let names = ["mixed.example.org": ["127.0.0.1", "10.47.0.1", "10.45.0.3"], "tls.example.org": ["10.45.0.3", "127.0.0.1"]]
        try await fixture(names) { f in
            let id = try await f.created("mixed.example.org", proto: "ftp")
            let ok = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:])
            XCTAssertEqual(ok.body["ok"] as? Bool, true, "\(ok.body)")
            XCTAssertEqual(f.transport.connections.map(\.host), ["10.47.0.1"], "the first permitted address, never loopback")
            // FTPS connects by name (certificate), so every address of the name must be permitted.
            try await f.expect("tls.example.org", "deploy_target_loopback", proto: "ftps")
            f.resolver.set("tls.example.org", ["10.45.0.3", "10.47.0.1"])
            let tls = try await f.created("tls.example.org", proto: "ftps")
            let good = try await f.call(.POST, "/v1/deploy-targets/\(tls)/test", [:])
            XCTAssertEqual(good.body["ok"] as? Bool, true, "\(good.body)")
            XCTAssertEqual(f.transport.connections.last?.host, "tls.example.org")
        }
    }

    // MARK: Boundaries

    /// The list is for deploy targets only; the outgoing webhook (ADR 0035) keeps its own block list.
    func testTheListDoesNotOpenTheWebhook() async throws {
        try await fixture { f in
            f.app.webhookResolver = FixedWebhookResolver(["intern.example.org": "10.45.0.3"], fallback: nil)
            try await f.release("intern.example.org,10.45.0.0/24")
            for url in ["https://intern.example.org/x", "https://10.45.0.3/x"] {
                let r = try await f.call(.PUT, "/v1/settings/webhook", ["url": url])
                XCTAssertEqual(r.body["reason"] as? String, "webhook_url_blocked", "\(url): \(r.body)")
            }
        }
    }

    func testTheTestSwitchHasNoEffectInProduction() async throws {
        setenv("DEPLOY_ALLOW_PRIVATE_HOSTS", "1", 1)
        defer { unsetenv("DEPLOY_ALLOW_PRIVATE_HOSTS") }
        let o = try await OAuthFixture.make()
        XCTAssertTrue(o.test.app.deployAllowPrivateHosts, "outside production the switch serves the test servers")
        let before = o.test.app.environment
        o.test.app.environment = .production
        XCTAssertFalse(o.test.app.deployAllowPrivateHosts)
        o.test.app.environment = before
        await o.test.shutdown()
    }
}
