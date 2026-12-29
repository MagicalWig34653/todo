import Crypto
import Fluent
import Foundation
import SQLKit
import XCTVapor
@testable import TodoKit

/// Deploy targets, phase 1a (card 354ADE12, ADR 0039, contracts/deploy.yaml): targets with encrypted credentials, rules,
/// connection test and read-only compare over REST and MCP. The transport is a recording double here; the real SFTP/FTPS
/// servers are exercised in `DeployServerTests`.
final class DeployTargetTests: XCTestCase {
    typealias Obj = [String: Any]
    static let password = "PW-geheim-7f3a9c"
    static let privateKey = "-----BEGIN OPENSSH PRIVATE KEY-----\nKEY-geheim-b2e1\n-----END OPENSSH PRIVATE KEY-----"

    struct Fixture {
        let o: OAuthFixture
        let transport: FakeDeployTransport
        let capture: LogCapture
        var test: TestApp { o.test }
        var app: Application { o.test.app }
        var session: String { o.session }
        var projectID: String { o.project.id!.uuidString }

        func create(_ body: Obj = [:], session: String? = nil) async throws -> (status: HTTPStatus, body: Obj?) {
            var b: Obj = ["name": "Kubus Test", "stage": "test", "protocol": "sftp", "host": "test.example.com", "port": 22,
                          "basePath": "site", "username": "deploy", "password": DeployTargetTests.password]
            for (k, v) in body { b[k] = v }
            let r = try await test.json(.POST, "/v1/projects/\(projectID)/deploy-targets", b, token: session ?? self.session)
            return (r.status, r.body)
        }

        func created(_ body: Obj = [:], file: StaticString = #filePath, line: UInt = #line) async throws -> Obj {
            let r = try await create(body)
            XCTAssertEqual(r.status, .created, "\(r.body ?? [:])", file: file, line: line)
            return try XCTUnwrap(r.body, file: file, line: line)
        }

        func mcpToken() async throws -> String { try await o.tokens(scope: CommandCenterTests.scopes).access }

        func mcp(_ token: String, _ name: String, _ args: Obj) async throws -> (isError: Bool, text: String, json: Obj?) {
            let r = try await o.rpc("tools/call", ["name": name, "arguments": args], access: token)
            let result = try XCTUnwrap(r.body?["result"] as? Obj, "\(r.body ?? [:])")
            let text = try XCTUnwrap((result["content"] as? [Obj])?.first?["text"] as? String)
            return (result["isError"] as? Bool ?? false, text, (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? Obj)
        }

        /// Every column of every stored target, as text.
        func storedText() async throws -> String {
            let sql = try XCTUnwrap(app.db as? any SQLDatabase)
            let rows = try await sql.raw("SELECT * FROM deploy_targets").all()
            return rows.map { row in
                row.allColumns.map { c in (try? row.decode(column: c, as: String?.self)) .flatMap { $0 } ?? "" }.joined(separator: "|")
            }.joined(separator: "\n")
        }
    }

    func fixture(key: Bool = true, allowPrivate: Bool = true, _ run: (Fixture) async throws -> Void) async throws {
        let o = try await OAuthFixture.make()
        let transport = FakeDeployTransport(), capture = LogCapture()
        WebhookFixture.installRuntime(o.test.app, key: key)
        o.test.app.deployTransport = transport
        o.test.app.deployAllowPrivateHosts = allowPrivate
        o.test.app.deployResolver = DeployPrivateTargetTests.FixedDeployResolver([:], fallback: ["203.0.113.10"])
        o.test.app.deployOwnAddresses = { [] }
        o.test.app.logger = Logger(label: "deploy-test") { _ in CaptureLogHandler(capture: capture) }
        let f = Fixture(o: o, transport: transport, capture: capture)
        do { try await run(f) } catch { await o.test.shutdown(); throw error }
        await o.test.shutdown()
    }

    static func sha(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }
    static func entry(_ path: String, _ text: String) -> Obj { ["path": path, "size": text.utf8.count, "sha256": sha(Data(text.utf8))] }

    // MARK: Targets and credentials

    func testPersonCreatesTargetCredentialsAreEncryptedAndNeverReturned() async throws {
        try await fixture { f in
            let t = try await f.created(["rules": ["excludes": ["*.log"], "mappings": [["local": "public", "remote": ""]]]])
            XCTAssertEqual(t["name"] as? String, "Kubus Test")
            XCTAssertEqual(t["protocol"] as? String, "sftp")
            XCTAssertEqual(t["host"] as? String, "test.example.com")
            XCTAssertEqual(t["authMethod"] as? String, "password")
            XCTAssertEqual((t["hostKey"] as? Obj)?["confirmed"] as? Bool, false)
            let rules = try XCTUnwrap(t["rules"] as? Obj)
            XCTAssertEqual(rules["excludes"] as? [String], ["*.log"])
            XCTAssertEqual(rules["defaultExcludes"] as? Bool, true)
            XCTAssertTrue((t["effectiveExcludes"] as? [String] ?? []).contains("**/.git/**"))
            let id = try XCTUnwrap(t["id"] as? String)

            let list = try await f.test.json(.GET, "/v1/projects/\(f.projectID)/deploy-targets", token: f.session)
            XCTAssertEqual(list.status, .ok)
            XCTAssertEqual((list.body?["items"] as? [Obj])?.count, 1)
            let one = try await f.test.json(.GET, "/v1/deploy-targets/\(id)", token: f.session)
            XCTAssertEqual(one.status, .ok)

            let storedAll = try await f.storedText()
            for text in [String(describing: t), String(describing: list.body ?? [:]), String(describing: one.body ?? [:]), storedAll] {
                XCTAssertFalse(text.contains(Self.password), "password leaked: \(text)")
            }
            let stored = try await f.storedText()
            XCTAssertTrue(stored.contains("v1."), "ciphertext stored")

            let key = try await f.created(["name": "Key", "password": NSNull(), "privateKey": Self.privateKey])
            XCTAssertEqual(key["authMethod"] as? String, "key")
            let storedKey = try await f.storedText()
            XCTAssertFalse(storedKey.contains("KEY-geheim-b2e1"))
            XCTAssertFalse(f.capture.lines.joined(separator: "\n").contains(Self.password))
        }
    }

    func testOnlyPersonsManageTargetsAndValidation() async throws {
        try await fixture(allowPrivate: false) { f in
            // An MCP connection (OAuth access token) is no person session.
            let token = try await f.mcpToken()
            let viaToken = try await f.create(session: token)
            XCTAssertEqual(viaToken.status, .unauthorized)
            // MCP offers no tool to create or change a target.
            let tools = try await f.o.rpc("tools/list", access: token)
            let names = ((tools.body?["result"] as? Obj)?["tools"] as? [Obj] ?? []).compactMap { $0["name"] as? String }
            XCTAssertTrue(names.contains("list_deploy_targets"))
            XCTAssertTrue(names.contains("compare_deploy_target"))
            // The default token may only read, so the connection test is not offered to it.
            XCTAssertFalse(names.contains("test_deploy_target"))
            XCTAssertFalse(names.contains { $0.contains("deploy") && ($0.hasPrefix("create") || $0.hasPrefix("update") || $0.hasPrefix("delete")) })

            func rejected(_ body: Obj, _ reason: String, line: UInt = #line) async throws {
                let r = try await f.create(body)
                XCTAssertEqual(r.status, .badRequest, "\(body)", line: line)
                XCTAssertEqual(r.body?["reason"] as? String, reason, line: line)
            }
            try await rejected(["basePath": "site/../../etc"], "deploy_base_path_invalid")
            try await rejected(["basePath": "site/./x"], "deploy_base_path_invalid")
            try await rejected(["rules": ["mappings": [["local": "public", "remote": "../www"]]]], "deploy_rules_invalid")
            try await rejected(["rules": ["mappings": [["local": "/abs", "remote": ""]]]], "deploy_rules_invalid")
            try await rejected(["protocol": "http"], "deploy_protocol_invalid")
            try await rejected(["port": 0], "deploy_port_invalid")
            try await rejected(["host": "bad host"], "deploy_host_invalid")
            try await rejected(["password": NSNull()], "deploy_credentials_required")
            try await rejected(["protocol": "ftps", "tlsCertificate": "not a pem"], "deploy_certificate_invalid")
            // Loopback is always refused; internal addresses are open to every account (DeployPrivateTargetTests).
            try await rejected(["host": "127.0.0.1"], "deploy_target_loopback")
            // Unknown project: 404 as everywhere.
            let unknown = try await f.test.json(.POST, "/v1/projects/\(UUID().uuidString)/deploy-targets",
                                                ["name": "x", "stage": "test", "protocol": "sftp", "host": "a.example.com", "basePath": "", "username": "u", "password": "p"],
                                                token: f.session)
            XCTAssertEqual(unknown.status, .notFound)
        }
    }

    func testNoEncryptionKeyRefusesToStoreCredentials() async throws {
        try await fixture(key: false) { f in
            let r = try await f.create()
            XCTAssertEqual(r.status, .conflict)
            XCTAssertEqual(r.body?["reason"] as? String, "encryption_key_missing")
        }
    }

    func testChangingHostNeedsNewCredentialsAndResetsHostKey() async throws {
        try await fixture { f in
            let t = try await f.created()
            let id = try XCTUnwrap(t["id"] as? String)
            f.transport.hostKey = DeployHostKey(type: "ssh-ed25519", base64: Data(repeating: 1, count: 51).base64EncodedString())
            let fp = f.transport.hostKey!.fingerprint
            let confirm = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/host-key", ["fingerprint": fp], token: f.session)
            XCTAssertEqual(confirm.status, .ok, "\(confirm.body ?? [:])")
            XCTAssertEqual((confirm.body?["hostKey"] as? Obj)?["confirmed"] as? Bool, true)
            XCTAssertEqual((confirm.body?["hostKey"] as? Obj)?["fingerprint"] as? String, fp)

            let moved = try await f.test.json(.PATCH, "/v1/deploy-targets/\(id)", ["host": "other.example.com"], token: f.session)
            XCTAssertEqual(moved.status, .badRequest)
            XCTAssertEqual(moved.body?["reason"] as? String, "deploy_credentials_required")
            let port = try await f.test.json(.PATCH, "/v1/deploy-targets/\(id)", ["port": 2222], token: f.session)
            XCTAssertEqual(port.body?["reason"] as? String, "deploy_credentials_required")

            let renamed = try await f.test.json(.PATCH, "/v1/deploy-targets/\(id)", ["name": "Kubus Test neu", "rules": ["excludes": ["cache/**"]]], token: f.session)
            XCTAssertEqual(renamed.status, .ok, "\(renamed.body ?? [:])")
            XCTAssertEqual((renamed.body?["hostKey"] as? Obj)?["confirmed"] as? Bool, true)

            let ok = try await f.test.json(.PATCH, "/v1/deploy-targets/\(id)", ["host": "other.example.com", "password": "neu-geheim-123"], token: f.session)
            XCTAssertEqual(ok.status, .ok, "\(ok.body ?? [:])")
            XCTAssertEqual((ok.body?["hostKey"] as? Obj)?["confirmed"] as? Bool, false, "a new host needs a new confirmation")
            let storedNew = try await f.storedText()
            XCTAssertFalse(storedNew.contains("neu-geheim-123"))

            // The host key offered now differs from the fingerprint the person saw: refused.
            let stale = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/host-key", ["fingerprint": "SHA256:something-else"], token: f.session)
            XCTAssertEqual(stale.status, .conflict)
            XCTAssertEqual(stale.body?["reason"] as? String, "deploy_host_key_changed")

            let del = try await f.test.json(.DELETE, "/v1/deploy-targets/\(id)", token: f.session)
            XCTAssertEqual(del.status, .noContent)
            let gone = try await f.test.json(.GET, "/v1/deploy-targets/\(id)", token: f.session)
            XCTAssertEqual(gone.status, .notFound)
        }
    }

    // MARK: Connection test and compare

    func testConnectionTestNeedsConfirmedHostKeyAndPassesDecryptedCredentialsToTheTransport() async throws {
        try await fixture { f in
            let made = try await f.created()
            let id = try XCTUnwrap(made["id"] as? String)
            f.transport.hostKey = DeployHostKey(type: "ssh-ed25519", base64: Data(repeating: 2, count: 51).base64EncodedString())
            f.transport.files = ["index.php": Data("hi\n".utf8)]
            let first = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/test", token: f.session)
            XCTAssertEqual(first.status, .ok)
            XCTAssertEqual(first.body?["ok"] as? Bool, false)
            XCTAssertEqual(first.body?["code"] as? String, "deploy_host_key_unconfirmed")
            XCTAssertEqual((first.body?["offeredHostKey"] as? Obj)?["fingerprint"] as? String, f.transport.hostKey!.fingerprint)
            XCTAssertEqual(f.transport.connections.count, 0, "no login before the person confirmed the host key")

            _ = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/host-key", ["fingerprint": f.transport.hostKey!.fingerprint], token: f.session)
            let second = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/test", token: f.session)
            XCTAssertEqual(second.body?["ok"] as? Bool, true, "\(second.body ?? [:])")
            XCTAssertEqual(second.body?["files"] as? Int, 1)
            let used = try XCTUnwrap(f.transport.connections.last)
            XCTAssertEqual(used.password, Self.password)
            XCTAssertEqual(used.host, "test.example.com")
            XCTAssertEqual(used.basePath, "site")
            XCTAssertEqual(used.hostKey?.base64, f.transport.hostKey!.base64)

            f.transport.failure = "deploy_auth_failed"
            let failed = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/test", token: f.session)
            XCTAssertEqual(failed.body?["ok"] as? Bool, false)
            XCTAssertEqual(failed.body?["code"] as? String, "deploy_auth_failed")
        }
    }

    func testCompareStatusesRulesMappingAndLineEndings() async throws {
        try await fixture { f in
            let made = try await f.created(["protocol": "ftps", "port": 21,
                "rules": ["excludes": ["*.log"], "mappings": [["local": "public", "remote": ""]]]])
            let id = try XCTUnwrap(made["id"] as? String)
            f.transport.files = [
                "index.php": Data("<?php echo 1;\n".utf8),           // same
                "css/app.css": Data("a{}\r\nb{}\r\n".utf8),          // same after CRLF -> LF
                "about.php": Data("old\n".utf8),                     // changed (same size? no: different content, same length)
                "big.js": Data("x\n".utf8),                          // changed (size differs)
                "designer.html": Data("<p>neu</p>\n".utf8),          // server only
                "error.log": Data("noise\n".utf8),                   // excluded by rule
                ".git/HEAD": Data("ref\n".utf8),                     // excluded by default
            ]
            let manifest: [Obj] = [
                Self.entry("public/index.php", "<?php echo 1;\n"),
                Self.entry("public/css/app.css", "a{}\nb{}\n"),
                Self.entry("public/about.php", "new\n"),
                Self.entry("public/big.js", "xxxxxxxx\n"),
                Self.entry("public/contact.php", "kontakt\n"),        // new
                Self.entry("README.md", "not mapped\n"),             // outside the mapping: not part of the target
                Self.entry("public/tests/a.php", "t\n"),             // excluded by default (tests/)
            ]
            let r = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/compare", ["files": manifest], token: f.session)
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            XCTAssertEqual(r.body?["ok"] as? Bool, true, "\(r.body ?? [:])")
            let files = try XCTUnwrap(r.body?["files"] as? [Obj])
            var status: [String: String] = [:]
            for file in files { status[file["path"] as? String ?? "?"] = file["status"] as? String }
            XCTAssertEqual(status, [
                "public/index.php": "same", "public/css/app.css": "same", "public/about.php": "changed", "public/big.js": "changed",
                "public/contact.php": "new", "public/designer.html": "serverOnly",
            ])
            let server = files.first { $0["path"] as? String == "public/index.php" }?["serverPath"] as? String
            XCTAssertEqual(server, "index.php")
            let only = files.first { $0["status"] as? String == "serverOnly" }
            XCTAssertEqual(only?["serverPath"] as? String, "designer.html")
            let summary = try XCTUnwrap(r.body?["summary"] as? Obj)
            XCTAssertEqual(summary["same"] as? Int, 2)
            XCTAssertEqual(summary["changed"] as? Int, 2)
            XCTAssertEqual(summary["new"] as? Int, 1)
            XCTAssertEqual(summary["serverOnly"] as? Int, 1)
            // Only files whose status depends on the content are downloaded, never the excluded or server-only ones.
            XCTAssertEqual(Set(f.transport.reads.flatMap { $0 }), ["index.php", "css/app.css", "about.php"])

            func bad(_ files: [Obj], line: UInt = #line) async throws {
                let r = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/compare", ["files": files], token: f.session)
                XCTAssertEqual(r.status, .badRequest, line: line)
                XCTAssertEqual(r.body?["reason"] as? String, "deploy_manifest_invalid", line: line)
            }
            try await bad([["path": "../etc/passwd", "size": 1, "sha256": String(repeating: "a", count: 64)]])
            try await bad([["path": "/abs", "size": 1, "sha256": String(repeating: "a", count: 64)]])
            try await bad([["path": "ok.txt", "size": 1, "sha256": "nothex"]])
        }
    }

    /// Phase 1b review finding: the PWA sends whole repo manifests (vendor/ folders), far above the default 256 kB body limit.
    /// The REST route must take a manifest up to the contract's 50 000 entries; one more is a readable 400, never a 413.
    func testCompareAcceptsTheFullManifestOverREST() async throws {
        try await fixture { f in
            // vendor/ is excluded by a rule: the request stays large, the answer small (the test client reads at most 1 MB).
            let made = try await f.created(["protocol": "ftps", "port": 21, "rules": ["excludes": ["vendor/**"]]])
            let id = try XCTUnwrap(made["id"] as? String)
            f.transport.files = ["index.php": Data("hi\n".utf8)]
            let sha = String(repeating: "a", count: 64)
            var files: [Obj] = (0..<49_999).map { ["path": "vendor/package-\($0 / 100)/src/Generated/File\($0).php", "size": 10, "sha256": sha] }
            files.append(Self.entry("index.php", "hi\n"))
            // A real server enforces the collect limit of the route (the in-process client bypasses it).
            func post(_ files: [Obj]) async throws -> (HTTPStatus, Obj?) {
                let data = try JSONSerialization.data(withJSONObject: ["files": files])
                var out: (HTTPStatus, Obj?) = (.internalServerError, nil)
                try await f.test.app.testable(method: .running(hostname: "127.0.0.1", port: 0)).test(.POST, "/v1/deploy-targets/\(id)/compare", beforeRequest: { req in
                    req.headers.bearerAuthorization = .init(token: f.session); req.headers.contentType = .json; req.body = ByteBuffer(data: data)
                }, afterResponse: { res async in
                    out = (res.status, (try? JSONSerialization.jsonObject(with: Data(buffer: res.body))) as? Obj)
                })
                return out
            }
            XCTAssertGreaterThan(try JSONSerialization.data(withJSONObject: ["files": files]).count, 4 * 1024 * 1024)
            let (status, body) = try await post(files)
            XCTAssertEqual(status, .ok, "\(body ?? [:])")
            let summary = try XCTUnwrap(body?["summary"] as? Obj)
            XCTAssertEqual(summary["new"] as? Int, 0)
            XCTAssertEqual(summary["same"] as? Int, 1)

            files.append(["path": "one-too-many.php", "size": 1, "sha256": sha])
            let (overStatus, overBody) = try await post(files)
            XCTAssertEqual(overStatus, .badRequest)
            XCTAssertEqual(overBody?["reason"] as? String, "deploy_manifest_invalid")

            // Pull (phase 2a) takes the same full manifest over a real server.
            files.removeLast()
            let data = try JSONSerialization.data(withJSONObject: ["files": files])
            var pulled: (HTTPStatus, Obj?) = (.internalServerError, nil)
            try await f.test.app.testable(method: .running(hostname: "127.0.0.1", port: 0)).test(.POST, "/v1/deploy-targets/\(id)/pull", beforeRequest: { req in
                req.headers.bearerAuthorization = .init(token: f.session); req.headers.contentType = .json; req.body = ByteBuffer(data: data)
            }, afterResponse: { res async in
                pulled = (res.status, (try? JSONSerialization.jsonObject(with: Data(buffer: res.body))) as? Obj)
            })
            XCTAssertEqual(pulled.0, .ok, "\(pulled.1 ?? [:])")
            XCTAssertEqual(pulled.1?["ok"] as? Bool, true, "\(pulled.1 ?? [:])")
        }
    }

    func testMCPAgentSeesTheTargetLikeItsPersonButNeverSecrets() async throws {
        try await fixture { f in
            let made = try await f.created()
            let id = try XCTUnwrap(made["id"] as? String)
            f.transport.hostKey = DeployHostKey(type: "ssh-ed25519", base64: Data(repeating: 3, count: 51).base64EncodedString())
            _ = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/host-key", ["fingerprint": f.transport.hostKey!.fingerprint], token: f.session)
            f.transport.files = ["index.php": Data("hi\n".utf8), "old.php": Data("x\n".utf8)]
            let token = try await f.mcpToken()

            let list = try await f.mcp(token, "list_deploy_targets", ["projectID": f.projectID])
            XCTAssertFalse(list.isError, list.text)
            let targets = try XCTUnwrap(list.json?["targets"] as? [Obj])
            XCTAssertEqual(targets.count, 1)
            XCTAssertEqual(Set(targets[0].keys), ["id", "name", "stage", "protocol", "host", "port", "basePath", "username", "hostKeyConfirmed", "healthCheckCount"])
            for key in ["host", "port", "basePath", "username"] { XCTAssertEqual(targets[0][key] as? AnyHashable, made[key] as? AnyHashable, key) }
            XCTAssertEqual(targets[0]["healthCheckCount"] as? Int, 0)

            let writing = try await f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access
            let test = try await f.mcp(writing, "test_deploy_target", ["targetID": id])
            XCTAssertFalse(test.isError, test.text)
            XCTAssertEqual(test.json?["ok"] as? Bool, true)

            let compare = try await f.mcp(token, "compare_deploy_target", ["targetID": id, "files": [Self.entry("index.php", "hi\n"), Self.entry("new.php", "n\n")]])
            XCTAssertFalse(compare.isError, compare.text)
            let summary = try XCTUnwrap(compare.json?["summary"] as? Obj)
            XCTAssertEqual(summary["same"] as? Int, 1)
            XCTAssertEqual(summary["new"] as? Int, 1)
            XCTAssertEqual(summary["serverOnly"] as? Int, 1)

            for text in [list.text, test.text, compare.text] {
                XCTAssertFalse(text.contains(Self.password))
            }
            // A target with a key: neither the key nor its passphrase, and not how it signs in.
            _ = try await f.created(["name": "Key", "password": NSNull(), "privateKey": Self.privateKey])
            let withKey = try await f.mcp(token, "list_deploy_targets", ["projectID": f.projectID])
            XCTAssertEqual((withKey.json?["targets"] as? [Obj])?.count, 2)
            for word in [Self.password, "KEY-geheim-b2e1", "PRIVATE KEY", "authMethod", "passphrase"] {
                XCTAssertFalse(withKey.text.contains(word), word)
            }

            // A target of a project outside the grant is invisible to the agent.
            let foreign = try await f.test.json(.POST, "/v1/projects/\(f.o.other.id!.uuidString)/deploy-targets",
                ["name": "Fremd", "stage": "prod", "protocol": "sftp", "host": "prod.example.com", "basePath": "", "username": "u", "password": "p"], token: f.session)
            XCTAssertEqual(foreign.status, .created)
            let foreignID = try XCTUnwrap(foreign.body?["id"] as? String)
            let hidden = try await f.mcp(writing, "test_deploy_target", ["targetID": foreignID])
            XCTAssertTrue(hidden.isError)
            let hiddenList = try await f.mcp(token, "list_deploy_targets", ["projectID": f.o.other.id!.uuidString])
            XCTAssertTrue(hiddenList.isError)
            XCTAssertFalse(f.capture.lines.joined(separator: "\n").contains(Self.password))
        }
    }

    /// Card D091535A: the connection test writes a probe file on the server, so an agent needs a write scope for it.
    /// Card CD765F30: the connection limit is optional, FTP only, kept by clients that do not know it, and settable over MCP.
    func testConnectionLimitIsOptionalKeptAndSettableOverMCP() async throws {
        try await fixture { f in
            let made = try await f.created(["protocol": "ftp", "port": 21])
            let id = try XCTUnwrap(made["id"] as? String)
            XCTAssertNil(made["maxConnections"])
            func patch(_ body: Obj) async throws -> (status: HTTPStatus, body: Obj?) {
                let r = try await f.test.json(.PATCH, "/v1/deploy-targets/\(id)", body, token: f.session)
                return (r.status, r.body)
            }
            let set = try await patch(["maxConnections": 2])
            XCTAssertEqual(set.body?["maxConnections"] as? Int, 2, "\(set.body ?? [:])")
            let older = try await patch(["name": "Renamed"])
            XCTAssertEqual(older.body?["maxConnections"] as? Int, 2)
            for invalid in [0, 33] {
                let refused = try await patch(["maxConnections": invalid])
                XCTAssertEqual(refused.body?["reason"] as? String, "deploy_max_connections_invalid")
            }
            let cleared = try await patch(["maxConnections": NSNull()])
            XCTAssertNil(cleared.body?["maxConnections"])

            let writing = try await f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access
            let byAgent = try await f.mcp(writing, "set_deploy_target_connections", ["targetID": id, "maxConnections": 3])
            XCTAssertFalse(byAgent.isError, byAgent.text)
            XCTAssertEqual(byAgent.json?["maxConnections"] as? Int, 3)
            let list = try await f.mcp(writing, "list_deploy_targets", ["projectID": f.projectID])
            XCTAssertEqual((list.json?["targets"] as? [Obj])?.first?["maxConnections"] as? Int, 3)
            let removed = try await f.mcp(writing, "set_deploy_target_connections", ["targetID": id])
            XCTAssertFalse(removed.isError, removed.text)
            XCTAssertNil(removed.json?["maxConnections"])

            let asSFTP = try await f.created(["name": "SFTP", "maxConnections": 4])
            XCTAssertNil(asSFTP["maxConnections"])
        }
    }

    func testAgentConnectionTestNeedsAWriteScope() async throws {
        try await fixture { f in
            let made = try await f.created()
            let id = try XCTUnwrap(made["id"] as? String)
            let reading = try await f.o.tokens(scope: "projects:read tasks:read").access
            let refused = try await f.o.rpc("tools/call", ["name": "test_deploy_target", "arguments": ["targetID": id]], access: reading)
            XCTAssertEqual((refused.body?["result"] as? Obj)?["isError"] as? Bool ?? (refused.status == .forbidden), true, "\(refused.body ?? [:])")
            XCTAssertTrue("\(refused.body ?? [:])".contains("insufficient_scope"), "\(refused.body ?? [:])")
            XCTAssertTrue(f.transport.scannedHosts.isEmpty && f.transport.connections.isEmpty, "the server is not contacted")
            let listed = try await f.o.rpc("tools/list", access: reading)
            let names = ((listed.body?["result"] as? Obj)?["tools"] as? [Obj] ?? []).compactMap { $0["name"] as? String }
            XCTAssertFalse(names.contains("test_deploy_target"))
            XCTAssertTrue(names.contains("compare_deploy_target"), "reading tools stay")
        }
    }

    // MARK: Review findings (Gegenlesen)

    func testReviewFindingsCredentialsBindingResolvedAddressNullSecretsAndPaths() async throws {
        try await fixture(allowPrivate: false) { f in
            let made = try await f.created()
            let id = try XCTUnwrap(made["id"] as? String)
            f.transport.hostKey = DeployHostKey(type: "ssh-ed25519", base64: Data(repeating: 4, count: 51).base64EncodedString())
            _ = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/host-key", ["fingerprint": f.transport.hostKey!.fingerprint], token: f.session)

            // 1: SFTP connects to the address that passed the check, not to a second lookup of the name.
            let ok = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/test", token: f.session)
            XCTAssertEqual(ok.body?["ok"] as? Bool, true, "\(ok.body ?? [:])")
            XCTAssertEqual(f.transport.connections.last?.host, "203.0.113.10")
            XCTAssertEqual(f.transport.scannedHosts.last, "203.0.113.10")

            // 2: the secret is bound to protocol, host, port and user: an endpoint changed behind its back (race of two
            // PATCH requests) makes the secret unreadable instead of sending it to the new host.
            let found = try await DeployTarget.find(UUID(uuidString: id), on: f.app.db)
            let target = try XCTUnwrap(found)
            target.host = "evil.example.com"
            try await target.save(on: f.app.db)
            let raced = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/test", token: f.session)
            XCTAssertEqual(raced.body?["code"] as? String, "deploy_secret_unreadable", "\(raced.body ?? [:])")
            XCTAssertNotEqual(f.transport.connections.last?.host, "evil.example.com")

            // 5: null for the only credential is refused, a passphrase needs a key.
            let cleared = try await f.test.json(.PATCH, "/v1/deploy-targets/\(id)", ["password": NSNull()], token: f.session)
            XCTAssertEqual(cleared.status, .badRequest)
            XCTAssertEqual(cleared.body?["reason"] as? String, "deploy_credentials_required")
            let passphrase = try await f.test.json(.PATCH, "/v1/deploy-targets/\(id)", ["privateKeyPassphrase": "x"], token: f.session)
            XCTAssertEqual(passphrase.status, .badRequest)
            XCTAssertEqual(passphrase.body?["reason"] as? String, "deploy_private_key_invalid")
        }
        // 4: an absolute base path stays absolute, "/" is the root, not the login directory.
        XCTAssertEqual(RcloneDeployTransport.remote(basePath: "/"), "t:/")
        XCTAssertEqual(RcloneDeployTransport.remote(basePath: "/var/www/"), "t:/var/www")
        XCTAssertEqual(RcloneDeployTransport.remote(basePath: "site"), "t:site")
        XCTAssertEqual(RcloneDeployTransport.remote(basePath: ""), "t:")
        // 8: a lone CR in a key never reaches the configuration line.
        XCTAssertFalse(RcloneDeployTransport.keyPEMLine("-----BEGIN X PRIVATE KEY-----\rA\r\nB\n-----END X PRIVATE KEY-----").contains("\r"))
    }

    func testOverlappingMappingsCompareDeterministically() async throws {
        // 7: repo files a/f and b/f both map to server b/f; only the file the server path maps back to counts.
        let rules = try DeployRules(includes: [], excludes: [], mappings: [.init(local: "a", remote: "b"), .init(local: "", remote: "")], defaultExcludes: false)
        let repo = try DeployService.validManifest([
            DeployManifestEntry(path: "a/f", size: 2, sha256: Self.sha(Data("a\n".utf8))),
            DeployManifestEntry(path: "b/f", size: 2, sha256: Self.sha(Data("b\n".utf8))),
        ])
        for _ in 0..<20 {
            let r = try await DeployService.compare(repo: repo, server: [DeployRemoteFile(path: "b/f", size: 2)], rules: rules) { _ in ["b/f": Data("a\n".utf8)] }
            XCTAssertEqual(r.files?.map(\.path), ["a/f"])
            XCTAssertEqual(r.files?.first?.status, "same")
        }
    }

    // MARK: Rules (pure)

    func testGlobRulesAndDefaultExcludes() throws {
        let rules = try DeployRules(includes: [], excludes: ["*.log", "cache/**"], mappings: [], defaultExcludes: true)
        XCTAssertTrue(rules.isExcluded("error.log"))
        XCTAssertTrue(rules.isExcluded("a/b/error.log"))
        XCTAssertTrue(rules.isExcluded("cache/x/y.php"))
        XCTAssertFalse(rules.isExcluded("src/cache/y.php"))
        XCTAssertTrue(rules.isExcluded(".git/config"))
        XCTAssertTrue(rules.isExcluded("node_modules/a/index.js"))
        XCTAssertTrue(rules.isExcluded(".env"))
        XCTAssertTrue(rules.isExcluded("config/server.pem"))
        XCTAssertFalse(rules.isExcluded("index.php"))
        let only = try DeployRules(includes: ["*.php", "css/**"], excludes: [], mappings: [], defaultExcludes: false)
        XCTAssertFalse(only.isExcluded("index.php"))
        XCTAssertFalse(only.isExcluded("css/a/b.css"))
        XCTAssertTrue(only.isExcluded("img/logo.png"))
        let mapped = try DeployRules(includes: [], excludes: [], mappings: [.init(local: "public", remote: ""), .init(local: "public/assets", remote: "static")], defaultExcludes: false)
        XCTAssertEqual(mapped.serverPath(forRepo: "public/index.php"), "index.php")
        XCTAssertEqual(mapped.serverPath(forRepo: "public/assets/a.css"), "static/a.css")
        XCTAssertNil(mapped.serverPath(forRepo: "README.md"))
        XCTAssertEqual(mapped.repoPath(forServer: "static/a.css"), "public/assets/a.css")
        XCTAssertEqual(mapped.repoPath(forServer: "index.php"), "public/index.php")
        XCTAssertThrowsError(try DeployRules(includes: [], excludes: [], mappings: [.init(local: "a/../b", remote: "")], defaultExcludes: true))
    }
}

/// Recording transport double: serves `files` from memory, records every connection and every read.
final class FakeDeployTransport: DeployTransport, @unchecked Sendable {
    private let lock = NSLock()
    private var _files: [String: Data] = [:], _hostKey: DeployHostKey?, _failure: String?
    private var _connections: [DeployConnection] = [], _reads: [[String]] = [], _scanned: [String] = []
    private var _unreadable: Set<String> = []
    private var _modified: [String: Date] = [:]
    /// Modification times the listing reports (none by default, like a server that does not say).
    var modified: [String: Date] { get { lock.withLock { _modified } } set { lock.withLock { _modified = newValue } } }
    /// Listed but not delivered by `read` (a symlink on FTP, or a file that vanished between list and read).
    var unreadable: Set<String> { get { lock.withLock { _unreadable } } set { lock.withLock { _unreadable = newValue } } }
    var scannedHosts: [String] { lock.withLock { _scanned } }
    var files: [String: Data] { get { lock.withLock { _files } } set { lock.withLock { _files = newValue } } }
    var hostKey: DeployHostKey? { get { lock.withLock { _hostKey } } set { lock.withLock { _hostKey = newValue } } }
    var failure: String? { get { lock.withLock { _failure } } set { lock.withLock { _failure = newValue } } }
    var connections: [DeployConnection] { lock.withLock { _connections } }
    var reads: [[String]] { lock.withLock { _reads } }
    // Phase 3: writing. `writes` holds one entry per upload or delete run, `links` the directories or files that are symlinks.
    private var _writes: [[String]] = [], _links: Set<String> = [], _failAfter: Int?
    private var _beforeWrite: (@Sendable () async -> Void)?
    var writes: [[String]] { lock.withLock { _writes } }
    var links: Set<String> { get { lock.withLock { _links } } set { lock.withLock { _links = newValue } } }
    /// The upload breaks off with `deploy_unreachable` after this many files.
    var failAfterWrites: Int? { get { lock.withLock { _failAfter } } set { lock.withLock { _failAfter = newValue } } }
    private var _writeDenied = false
    /// Card A6B8A6E0: the login reads, but every write (upload, mkdir, rename, delete) is refused.
    var writeDenied: Bool { get { lock.withLock { _writeDenied } } set { lock.withLock { _writeDenied = newValue } } }
    var beforeWrite: (@Sendable () async -> Void)? { get { lock.withLock { _beforeWrite } } set { lock.withLock { _beforeWrite = newValue } } }
    private var _beforeLinkCheck: (@Sendable () async -> Void)?, _leftover: String?
    var beforeLinkCheck: (@Sendable () async -> Void)? { get { lock.withLock { _beforeLinkCheck } } set { lock.withLock { _beforeLinkCheck = newValue } } }
    /// An upload that breaks off leaves this suffix behind, like an interrupted rclone transfer.
    var leftoverSuffix: String? { get { lock.withLock { _leftover } } set { lock.withLock { _leftover = newValue } } }

    private var _healthResponse = 200
    private var _healthAddresses: [URL] = []
    var healthResponse: Int { get { lock.withLock { _healthResponse } } set { lock.withLock { _healthResponse = newValue } } }
    var healthAddresses: [URL] { lock.withLock { _healthAddresses } }

    func healthCheck(_ url: URL, address: String) async throws -> Int {
        lock.withLock {
            _healthAddresses.append(url)
            return _healthResponse
        }
    }

    func linkedPaths(_ connection: DeployConnection, paths: [String]) async throws -> Set<String> {
        if let beforeLinkCheck { await beforeLinkCheck() }
        let links = self.links
        return Set(paths.filter { p in
            let parts = p.split(separator: "/")
            return parts.indices.contains { links.contains(parts[...$0].joined(separator: "/")) }
        })
    }
    private var _timeRefused = false, _stamps = false
    /// Abnahme f-a5b894fb: the server refuses to set the modification time (chtimes). Uploads work, `timeKept` is false.
    var timeRefused: Bool { get { lock.withLock { _timeRefused } } set { lock.withLock { _timeRefused = newValue } } }
    /// Every written file gets the time of the write in the listing, like a real server does.
    var stampsWrites: Bool { get { lock.withLock { _stamps } } set { lock.withLock { _stamps = newValue } } }

    @discardableResult
    func upload(_ connection: DeployConnection, files: [DeployUploadFile]) async throws -> DeployUploadResult {
        if let beforeWrite { await beforeWrite() }
        if let failure { throw DeployTransportError(code: failure) }
        if writeDenied { throw DeployTransportError(code: "deploy_write_denied", path: files.first?.path) }
        lock.withLock { _writes.append(files.map(\.path)) }
        for (index, file) in files.enumerated() {
            if let failAfterWrites, index >= failAfterWrites {
                if let leftoverSuffix {
                    // Like rclone: a name longer than 100 bytes loses its end to the suffix instead of growing.
                    let leaf = file.path.split(separator: "/").last.map(String.init) ?? file.path
                    let name = leaf.utf8.count > 100 ? String(file.path.dropLast(leftoverSuffix.count)) + leftoverSuffix : file.path + leftoverSuffix
                    lock.withLock { _files[name] = file.data }
                }
                throw DeployTransportError(code: "deploy_unreachable")
            }
            lock.withLock { _files[file.path] = file.data; if _stamps { _modified[file.path] = Date() } }
        }
        return DeployUploadResult(timeKept: !timeRefused)
    }
    func delete(_ connection: DeployConnection, paths: [String]) async throws {
        if let beforeWrite { await beforeWrite() }
        if let failure { throw DeployTransportError(code: failure) }
        if writeDenied { throw DeployTransportError(code: "deploy_write_denied", path: paths.first) }
        if let failDeleteAfterRuns, lock.withLock({ _deleteRuns }) >= failDeleteAfterRuns { throw DeployTransportError(code: "deploy_unreachable") }
        lock.withLock { _deleteRuns += 1; _writes.append(paths); for p in paths { _files[p] = nil } }
    }

    private var _removedFolders: [String] = [], _deleteRuns = 0, _failDeleteAfterRuns: Int?
    /// Folders the run removed because nothing was left in them.
    var removedFolders: [String] { lock.withLock { _removedFolders } }
    /// Delete runs beyond this number break off with `deploy_unreachable`.
    var failDeleteAfterRuns: Int? { get { lock.withLock { _failDeleteAfterRuns } } set { lock.withLock { _failDeleteAfterRuns = newValue } } }
    func removeEmptyFolders(_ connection: DeployConnection, folders: [String]) async throws {
        lock.withLock {
            for folder in folders where !_files.keys.contains(where: { $0.hasPrefix(folder + "/") }) { _removedFolders.append(folder) }
        }
    }

    func scanHostKey(host: String, port: Int) async throws -> DeployHostKey {
        lock.withLock { _scanned.append(host) }
        guard let hostKey else { throw DeployTransportError(code: "deploy_unreachable") }
        return hostKey
    }
    func list(_ connection: DeployConnection) async throws -> [DeployRemoteFile] {
        lock.withLock { _connections.append(connection) }
        if let failure { throw DeployTransportError(code: failure) }
        let modified = self.modified
        return files.map { DeployRemoteFile(path: $0.key, size: $0.value.count, modified: modified[$0.key]) }
    }
    func read(_ connection: DeployConnection, paths: [String]) async throws -> [String: Data] {
        lock.withLock { _reads.append(paths) }
        if let failure { throw DeployTransportError(code: failure) }
        let files = self.files, unreadable = self.unreadable
        return Dictionary(uniqueKeysWithValues: paths.filter { !unreadable.contains($0) }.compactMap { p in files[p].map { (p, $0) } })
    }
}
