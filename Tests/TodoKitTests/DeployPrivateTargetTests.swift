import Fluent
import Foundation
import NIOCore
import XCTVapor
@testable import TodoKit

/// Internal deploy targets (card 209CC3F7, ADR 0039 addendum): an administrator releases hosts and networks in
/// `security.deployPrivateTargets`, only administrators reach them, and loopback, link-local and the server itself stay
/// refused whatever the list says. The list is checked at save time and again before every connection.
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

    func testAnAdministratorSavesListedInternalTargetsAndNothingElse() async throws {
        let names = ["intern.example.org": ["10.45.0.3"], "other.example.org": ["10.47.0.3"], "net.example.org": ["10.46.0.8"],
                     "public.example.org": ["203.0.113.10"]]
        try await fixture(names) { f in
            // Without a list every internal target is refused, for the administrator too.
            try await f.expect("10.45.0.3", "deploy_target_not_allowed")
            try await f.expect("intern.example.org", "deploy_target_not_allowed")
            _ = try await f.created("public.example.org")

            try await f.release("intern.example.org,10.46.0.0/24,fd12:3456::/48")
            _ = try await f.created("intern.example.org")
            _ = try await f.created("net.example.org")
            _ = try await f.created("10.46.0.200")
            _ = try await f.created("fd12:3456::7")
            // A listed name releases that name, not its address under another spelling.
            try await f.expect("10.45.0.3", "deploy_target_not_allowed")
            try await f.expect("10.46.1.1", "deploy_target_not_allowed")
            try await f.expect("other.example.org", "deploy_target_not_allowed")
            try await f.expect("192.168.0.1", "deploy_target_not_allowed")
            try await f.expect("unknown.example.org", "deploy_target_blocked")
        }
    }

    func testOtherAccountsStayLockedOutOfListedTargets() async throws {
        try await fixture(["intern.example.org": ["10.45.0.3"]]) { f in
            try await f.release("intern.example.org,10.45.0.0/24")
            let guest = try await f.guest()
            // In the guest's own project, where they hold every project right.
            try await f.expect("intern.example.org", "deploy_target_not_allowed", session: guest.session, project: guest.project)
            try await f.expect("10.45.0.3", "deploy_target_not_allowed", session: guest.session, project: guest.project)

            // On the administrator's target with manage rights: neither change nor use it.
            let id = try await f.created("intern.example.org")
            let grant = try await f.call(.PUT, "/v1/projects/\(f.projectID)/grants",
                                         ["principalType": "person", "principalID": guest.id, "role": "manage"])
            XCTAssertEqual(grant.status, .ok, "\(grant.body)")
            let renamed = try await f.call(.PATCH, "/v1/deploy-targets/\(id)", ["basePath": "elsewhere"], session: guest.session)
            XCTAssertEqual(renamed.body["reason"] as? String, "deploy_target_not_allowed", "\(renamed.body)")
            let test = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:], session: guest.session)
            XCTAssertEqual(test.body["code"] as? String, "deploy_target_not_allowed", "\(test.body)")
            let compare = try await f.call(.POST, "/v1/deploy-targets/\(id)/compare", ["files": [Obj]()], session: guest.session)
            XCTAssertTrue(["deploy_target_not_allowed", "deploy_host_key_unconfirmed"].contains(compare.body["code"] as? String ?? ""), "\(compare.body)")
            XCTAssertEqual(f.transport.scannedHosts, [], "no connection for the guest")
            XCTAssertEqual(f.transport.connections.count, 0)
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
            for host in bad.keys.sorted() { try await f.expect(host, "deploy_target_blocked") }
            for literal in ["127.0.0.1", "127.9.9.9", "::1", "169.254.169.254", "169.254.1.1", "0.0.0.0", "10.45.0.9", "fd12::9",
                            "fd00:ec2::254", "fd20:ce::254"] {
                try await f.expect(literal, "deploy_target_blocked")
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
            try await f.expect("fd12:0:0:0:0:0:0:9", "deploy_target_blocked")
        }
    }

    // MARK: Before every connection

    func testTheListIsCheckedAgainBeforeEveryConnection() async throws {
        try await fixture(["intern.example.org": ["10.45.0.3"]]) { f in
            try await f.release("intern.example.org")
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
            // DNS rebinding to something that is never allowed.
            f.resolver.set("intern.example.org", ["127.0.0.1"])
            try await refused("deploy_target_blocked")
            f.resolver.set("intern.example.org", ["10.45.0.3"])
            // The release is withdrawn.
            try await f.release(nil)
            try await refused("deploy_target_not_allowed")
            // Released again, but the account lost its administrator right.
            try await f.release("intern.example.org")
            let user = try await User.find(f.o.user.requireID(), on: f.app.db)
            user!.isAdmin = false
            try await user!.save(on: f.app.db)
            let test = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:])
            XCTAssertEqual(test.body["code"] as? String, "deploy_target_not_allowed", "\(test.body)")
        }
    }

    /// An invited account saves a public name and later points it into the internal network.
    func testAPublicNameRebindingIntoTheListIsRefusedForOtherAccounts() async throws {
        try await fixture(["evil.example.org": ["203.0.113.10"]]) { f in
            try await f.release("10.45.0.0/24")
            let guest = try await f.guest()
            let r = try await f.create("evil.example.org", session: guest.session, project: guest.project)
            XCTAssertEqual(r.status, .created, "\(r.body)")
            let id = try XCTUnwrap(r.body["id"] as? String)
            f.resolver.set("evil.example.org", ["10.45.0.3"])
            let test = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:], session: guest.session)
            XCTAssertEqual(test.body["code"] as? String, "deploy_target_not_allowed", "\(test.body)")
            XCTAssertEqual(f.transport.scannedHosts, [])
        }
    }

    func testANameWithSeveralAddressesConnectsOnlyToAPermittedOne() async throws {
        let names = ["mixed.example.org": ["127.0.0.1", "10.47.0.1", "10.45.0.3"], "tls.example.org": ["10.45.0.3", "127.0.0.1"]]
        try await fixture(names) { f in
            try await f.release("10.45.0.0/24")
            let id = try await f.created("mixed.example.org", proto: "ftp")
            let ok = try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:])
            XCTAssertEqual(ok.body["ok"] as? Bool, true, "\(ok.body)")
            XCTAssertEqual(f.transport.connections.map(\.host), ["10.45.0.3"])
            // FTPS connects by name (certificate), so every address of the name must be permitted.
            try await f.expect("tls.example.org", "deploy_target_blocked", proto: "ftps")
            f.resolver.set("tls.example.org", ["10.45.0.3", "10.47.0.1"])
            try await f.expect("tls.example.org", "deploy_target_not_allowed", proto: "ftps")
            f.resolver.set("tls.example.org", ["10.45.0.3", "203.0.113.10"])
            let tls = try await f.created("tls.example.org", proto: "ftps")
            let good = try await f.call(.POST, "/v1/deploy-targets/\(tls)/test", [:])
            XCTAssertEqual(good.body["ok"] as? Bool, true, "\(good.body)")
            XCTAssertEqual(f.transport.connections.last?.host, "tls.example.org")
        }
    }

    // MARK: Whose configuration it is

    /// A manager who is no administrator sets up a target (their credentials, their name) and waits for an administrator to use
    /// it: an internal address needs a configuration that an administrator saved.
    func testAnAdministratorDoesNotConnectInternallyForAnotherAccountsConfiguration() async throws {
        try await fixture(["evil.example.org": ["10.45.0.3", "203.0.113.10"]]) { f in
            try await f.release("10.45.0.0/24")
            let guest = try await f.guest()
            let grant = try await f.call(.PUT, "/v1/projects/\(f.projectID)/grants",
                                         ["principalType": "person", "principalID": guest.id, "role": "manage"])
            XCTAssertEqual(grant.status, .ok, "\(grant.body)")
            let r = try await f.create("evil.example.org", proto: "ftp", session: guest.session)
            XCTAssertEqual(r.status, .created, "\(r.body)")
            let id = try XCTUnwrap(r.body["id"] as? String)
            func adminTest() async throws -> Obj { try await f.call(.POST, "/v1/deploy-targets/\(id)/test", [:]).body }

            // A public and an internal address under one name: only the public one is used.
            _ = try await adminTest()
            XCTAssertEqual(f.transport.connections.map(\.host), ["203.0.113.10"])
            // Later the name points into the released network only.
            f.resolver.set("evil.example.org", ["10.45.0.3"])
            let refused = try await adminTest()
            XCTAssertEqual(refused["code"] as? String, "deploy_target_not_allowed", "\(refused)")
            XCTAssertEqual(f.transport.connections.count, 1, "no connection")
            // An administrator who saves the target takes it over.
            let saved = try await f.call(.PATCH, "/v1/deploy-targets/\(id)", ["name": "Geprüft"])
            XCTAssertEqual(saved.status, .ok, "\(saved.body)")
            let ok = try await adminTest()
            XCTAssertEqual(ok["ok"] as? Bool, true, "\(ok)")
            XCTAssertEqual(f.transport.connections.last?.host, "10.45.0.3")
            // The other account changes it again while the name looks public.
            f.resolver.set("evil.example.org", ["203.0.113.10"])
            let changed = try await f.call(.PATCH, "/v1/deploy-targets/\(id)", ["basePath": "elsewhere"], session: guest.session)
            XCTAssertEqual(changed.status, .ok, "\(changed.body)")
            f.resolver.set("evil.example.org", ["10.45.0.3"])
            let again = try await adminTest()
            XCTAssertEqual(again["code"] as? String, "deploy_target_not_allowed", "\(again)")
            XCTAssertEqual(f.transport.connections.count, 2, "no connection")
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
