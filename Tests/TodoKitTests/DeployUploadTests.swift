import Fluent
import Foundation
import SQLKit
import XCTVapor
@testable import TodoKit

/// Deploy targets, phase 3 "upload to test" (card 354ADE12, ADR 0044, contracts/deploy.yaml 1.4.0): a plan, a request, the
/// approval by a person, the drift lock, the backup and the way back. The transport is the recording double; the real SFTP and
/// FTPS servers are exercised in `scripts/deploy-upload-e2e.sh`.
extension DeployTargetTests {
    static func upload(_ path: String, _ text: String) -> Obj {
        var e = entry(path, text); e["content"] = Data(text.utf8).base64EncodedString(); return e
    }

    fileprivate func target(_ f: Fixture, _ body: Obj = [:]) async throws -> String {
        var b: Obj = ["protocol": "ftps", "port": 21]
        for (k, v) in body { b[k] = v }
        let made = try await f.created(b)
        return try XCTUnwrap(made["id"] as? String)
    }

    fileprivate func call(_ f: Fixture, _ method: HTTPMethod, _ path: String, _ body: Obj? = nil, session: String? = nil) async throws
        -> (status: HTTPStatus, body: Obj, text: String) {
        let r = try await f.test.json(method, path, body, token: session ?? f.session)
        let out = r.body ?? [:]
        return (r.status, out, String(decoding: try JSONSerialization.data(withJSONObject: out), as: UTF8.self))
    }

    /// A plan that must succeed.
    fileprivate func plan(_ f: Fixture, _ target: String, _ files: [Obj], file: StaticString = #filePath, line: UInt = #line) async throws -> Obj {
        let r = try await call(f, .POST, "/v1/deploy-targets/\(target)/plans", ["files": files])
        XCTAssertEqual(r.body["ok"] as? Bool, true, r.text, file: file, line: line)
        return try XCTUnwrap(r.body["plan"] as? Obj, r.text, file: file, line: line)
    }

    fileprivate func id(_ plan: Obj) -> String { plan["id"] as? String ?? "?" }

    @discardableResult
    fileprivate func requestAndApprove(_ f: Fixture, _ plan: Obj, override: Bool = false, file: StaticString = #filePath, line: UInt = #line) async throws -> Obj {
        let requested = try await call(f, .POST, "/v1/deploy-plans/\(id(plan))/request", [:])
        XCTAssertEqual(requested.status, .ok, requested.text, file: file, line: line)
        let approved = try await call(f, .POST, "/v1/deploy-plans/\(id(plan))/approve", ["overrideDrift": override])
        XCTAssertEqual(approved.status, .ok, approved.text, file: file, line: line)
        return approved.body
    }

    fileprivate func reasons(_ plan: Obj, _ key: String = "files") -> [String: String] {
        Dictionary((plan[key] as? [Obj] ?? []).map { ($0["serverPath"] as? String ?? "?", $0["reason"] as? String ?? "?") }, uniquingKeysWith: { a, _ in a })
    }

    fileprivate func text(_ f: Fixture) -> [String: String] { f.transport.files.mapValues { String(decoding: $0, as: UTF8.self) } }

    /// A target whose server state Todolino knows: one approved upload of `files` onto an empty server.
    fileprivate func baseline(_ f: Fixture, _ files: [String: String]) async throws -> String {
        let t = try await target(f)
        f.transport.files = [:]
        let made = try await plan(f, t, files.sorted { $0.key < $1.key }.map { Self.upload($0.key, $0.value) })
        let done = try await requestAndApprove(f, made)
        XCTAssertEqual(done["state"] as? String, "succeeded", "\(done)")
        return t
    }

    func testUploadsPHPDependenciesBeforeConsumers() async throws {
        try await fixture { f in
            let t = try await target(f)
            let made = try await plan(f, t, [
                Self.upload("index.php", "<?php require_once __DIR__ . '/z/helper.php';"),
                Self.upload("z/helper.php", "<?php require_once dirname(__FILE__) . '/tail.php';"),
                Self.upload("z/tail.php", "<?php function ready() { return true; }")
            ])
            let done = try await requestAndApprove(f, made)
            XCTAssertEqual(done["state"] as? String, "succeeded", "\(done)")
            XCTAssertEqual(f.transport.writes, [["z/tail.php"], ["z/helper.php"], ["index.php"]])
        }
    }

    func testSeveralPHPConsumersWaitForTwoNewFiles() throws {
        let uploads = [
            ("api/mail.php", "<?php include_once dirname(__DIR__) . '/shared/mail.php';"),
            ("dialog/index.php", "<?php include dirname(__DIR__) . '/shared/layout.php';"),
            ("index.php", "<?php require_once __DIR__ . '/shared/layout.php';"),
            ("shared/layout.php", "<?php include __DIR__ . '/mail.php';"),
            ("shared/mail.php", "<?php return true;")
        ].map { DeployUploadFile(path: $0.0, data: Data($0.1.utf8)) }
        let waves = try DeployPHPDependencies.waves(uploads, existing: [])
        XCTAssertEqual(waves.map { $0.map(\.path) }, [["shared/mail.php"], ["api/mail.php", "shared/layout.php"], ["dialog/index.php", "index.php"]])
        XCTAssertThrowsError(try DeployPHPDependencies.waves(Array(uploads.dropLast()), existing: [])) {
            XCTAssertEqual(($0 as? DeployTransportError)?.path, "shared/mail.php")
        }
    }

    func testStaticPHPCheckIgnoresDynamicExpressionsAndText() {
        let contents = """
        <?php
        // require __DIR__ . '/comment.php';
        $example = "require __DIR__ . '/string.php'";
        require dirname('unresolved') . '/dynamic.php';
        $renderer->require('method.php');
        REQUIRE_ONCE (dirname(__FILE__) . '/../common/real.php');
        """
        let file = DeployUploadFile(path: "pages/index.php", data: Data(contents.utf8))
        XCTAssertEqual(DeployPHPDependencies.requiredPaths(in: file), [["common/real.php"]])
    }

    private func required(_ php: String, at path: String = "form/page.php") -> [[String]] {
        DeployPHPDependencies.requiredPaths(in: DeployUploadFile(path: path, data: Data(("<?php\n" + php).utf8)))
    }

    /// Card 3B419B1C: an include that only happens when the file is there (or that stays silent) is no prerequisite.
    func testGuardedAndSilencedIncludesAreNoPrerequisite() {
        let cases = [
            "$url = 'https://api.example.org/list';\nif (is_file(__DIR__ . '/source.local.php')) {\n    $url = (string)(include __DIR__ . '/source.local.php');\n}",
            "if (is_file(__DIR__ . '/settings.php')) { require_once __DIR__ . '/settings.php'; }",
            "if (file_exists(__DIR__ . '/settings.php')) include dirname(__FILE__) . '/settings.php';",
            "IF (\\Is_Readable('settings.php')) { include 'settings.php'; }",
            "if ($debug && is_file(__DIR__ . '/settings.php') && $ok) { if ($x) { include __DIR__ . '/settings.php'; } }",
            "if ($a) {} elseif (file_exists(__DIR__ . '/settings.php')) { include __DIR__ . '/settings.php'; }",
            "if (is_file(__DIR__ . '/settings.php')): include __DIR__ . '/settings.php'; endif;",
            "@include __DIR__ . '/settings.php';",
            "$s = @include_once('settings.php');"
        ]
        for php in cases { XCTAssertEqual(required(php), [], php) }
    }

    func testOnlyAGuardOnTheSamePathExcusesAnInclude() {
        let cases = [
            "if (is_file(__DIR__ . '/other.php')) { include __DIR__ . '/settings.php'; }",
            "if (is_dir(__DIR__ . '/settings.php')) { include __DIR__ . '/settings.php'; }",
            "if (!is_file(__DIR__ . '/settings.php')) { include __DIR__ . '/settings.php'; }",
            "if (is_file(__DIR__ . '/settings.php') || $force) { include __DIR__ . '/settings.php'; }",
            "if (is_file(__DIR__ . '/settings.php') === false) { include __DIR__ . '/settings.php'; }",
            "if (is_file(__DIR__ . '/settings.php')) { $found = true; }\ninclude __DIR__ . '/settings.php';",
            "if (is_file(__DIR__ . '/settings.php')) { $found = true; } else { include __DIR__ . '/settings.php'; }",
            "if (is_file(__DIR__ . '/settings.php')) $found = true; include __DIR__ . '/settings.php';",
            "@require __DIR__ . '/settings.php';"
        ]
        for php in cases { XCTAssertEqual(required(php), [["form/settings.php"]], php) }
    }

    /// An optional file that is part of the upload still goes first; one that is nowhere does not stop the run.
    func testOptionalIncludesDoNotStopAnUploadButKeepTheOrder() async throws {
        try await fixture { f in
            let t = try await target(f)
            let page = "<?php if (is_file(__DIR__ . '/source.local.php')) { include __DIR__ . '/source.local.php'; }\n"
                + "if (is_file(__DIR__ . '/extra.php')) { include __DIR__ . '/extra.php'; }\n@include __DIR__ . '/nowhere.php';"
            let made = try await plan(f, t, [Self.upload("form/page.php", page), Self.upload("form/extra.php", "<?php return 1;")])
            let done = try await requestAndApprove(f, made)
            XCTAssertEqual(done["state"] as? String, "succeeded", "\(done)")
            XCTAssertEqual(f.transport.writes, [["form/extra.php"], ["form/page.php"]])
        }
    }

    /// What the target's rules exclude is kept on the server by hand: never "needed", also not for the run.
    func testExcludedPrerequisitesDoNotStopAnUpload() async throws {
        try await fixture { f in
            let t = try await target(f, ["rules": ["excludes": ["/form/secret-config.php"]]])
            let made = try await plan(f, t, [
                Self.upload("form/page.php", "<?php require __DIR__ . '/secret-config.php'; require 'source.local.php';")
            ])
            let done = try await requestAndApprove(f, made)
            XCTAssertEqual(done["state"] as? String, "succeeded", "\(done)")
        }
    }

    func testMissingPHPDependencyStopsBeforeWriting() async throws {
        try await fixture { f in
            let t = try await target(f)
            let old = "<?php echo 'old';"
            f.transport.files = ["index.php": Data(old.utf8)]
            let made = try await plan(f, t, [
                Self.upload("index.php", "<?php require_once __DIR__ . '/includes/missing.php';"),
                Self.upload("notes.txt", "a different file")
            ])
            let done = try await requestAndApprove(f, made, override: true)
            XCTAssertEqual(done["state"] as? String, "failed", "\(done)")
            XCTAssertEqual(done["code"] as? String, "deploy_dependency_missing")
            XCTAssertEqual(done["failedPath"] as? String, "includes/missing.php")
            XCTAssertEqual(done["failedFolder"] as? String, "includes")
            XCTAssertEqual(done["canRollback"] as? Bool, false)
            XCTAssertEqual(f.transport.writes, [])
            XCTAssertEqual(text(f), ["index.php": old])
        }
    }

    func testHealthCheckFailureKeepsRollbackAvailable() async throws {
        try await fixture { f in
            let t = try await baseline(f, ["index.php": "<?php echo 'ok';"])
            let settings = try await call(f, .PATCH, "/v1/deploy-targets/\(t)", ["healthURL": "https://test.example.com/index.php"])
            XCTAssertEqual(settings.body["healthURL"] as? String, "https://test.example.com/index.php")
            XCTAssertEqual(f.transport.healthAddresses, [], "a target without check addresses still accepts an authorized transfer")
            let addresses = ["https://test.example.com/index.php", "https://test.example.com/api/status.php"]
            let multiple = try await call(f, .PATCH, "/v1/deploy-targets/\(t)", ["healthURLs": addresses])
            XCTAssertEqual(multiple.body["healthURLs"] as? [String], addresses)
            f.transport.healthResponse = 500
            let made = try await plan(f, t, [Self.upload("index.php", "<?php http_response_code(500);")])
            let done = try await requestAndApprove(f, made)
            XCTAssertEqual(done["state"] as? String, "failed", "\(done)")
            XCTAssertEqual(done["code"] as? String, "deploy_health_status")
            XCTAssertEqual(done["healthStatus"] as? Int, 500)
            XCTAssertEqual(done["failedHealthURL"] as? String, addresses[0])
            XCTAssertEqual(f.transport.healthAddresses.map(\.absoluteString), addresses)
            XCTAssertEqual(done["written"] as? [String], ["index.php"])
            XCTAssertEqual(done["canRollback"] as? Bool, true)

            f.transport.healthResponse = 200
            let rollback = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            let recovery = try XCTUnwrap(rollback.body["plan"] as? Obj)
            let restored = try await requestAndApprove(f, recovery)
            XCTAssertEqual(restored["state"] as? String, "succeeded", "\(restored)")
            XCTAssertEqual(restored["healthStatus"] as? Int, 200)
            XCTAssertEqual(f.transport.healthAddresses.map(\.absoluteString), addresses + addresses)
            XCTAssertEqual(text(f), ["index.php": "<?php echo 'ok';"])
        }
    }

    func testPartialUploadPreservesUntouchedBytesAndRefusesAnOldDiff() throws {
        let repo = Data("before\nlocal\nnew last line".utf8)
        let server = Data("before\r\nremote\r\nlast line".utf8)
        let section = DeployPartialUpload(path: "style.css", repoSHA: DeployService.sha256(repo), serverSHA: DeployService.sha256(server),
                                          repoStart: 1, repoCount: 1, serverStart: 1, serverCount: 1)
        XCTAssertEqual(try section.apply(repo: repo, server: server), Data("before\r\nlocal\r\nlast line".utf8))
        XCTAssertThrowsError(try section.apply(repo: repo, server: Data("changed after comparison".utf8))) {
            XCTAssertEqual(($0 as? any AbortError)?.reason, "deploy_plan_stale")
        }
        let append = DeployPartialUpload(path: "style.css", repoSHA: DeployService.sha256(repo), serverSHA: DeployService.sha256(server),
                                         repoStart: 2, repoCount: 1, serverStart: 3, serverCount: 0)
        XCTAssertEqual(try append.apply(repo: repo, server: server), Data("before\r\nremote\r\nlast line\r\nnew last line".utf8))
    }

    func testHealthURLAcceptsOnlyAnUncredentialedHTTPSAddress() async throws {
        try await fixture { f in
            let t = try await target(f)
            for url in ["file:///etc/hosts", "http://example.org/", "https://user:pass@example.org/",
                        "https://example.org/?token=dev", "https://example.org/#test", "https://0x7f000001/"] {
                let rejected = try await call(f, .PATCH, "/v1/deploy-targets/\(t)", ["healthURL": url])
                XCTAssertEqual(rejected.status, .badRequest, rejected.text)
                XCTAssertEqual(rejected.body["reason"] as? String, "deploy_health_url_invalid")
            }
        }
    }

    func testPlanNamesMissingContentThenListsUploadsAndLocksOnUnknownServerState() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["index.php": Data("alt vom Server\n".utf8), "same.txt": Data("x\r\ny\r\n".utf8), "designer.html": Data("<p>Design</p>\n".utf8)]
            let manifest = [Self.entry("index.php", "neu\n"), Self.entry("same.txt", "x\ny\n"), Self.entry("neu/seite.txt", "frisch\n")]
            let first = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": manifest])
            XCTAssertEqual(first.status, .ok, first.text)
            XCTAssertEqual(first.body["ok"] as? Bool, false)
            XCTAssertEqual(first.body["code"] as? String, "deploy_plan_content_missing")
            XCTAssertEqual(first.body["missing"] as? [String], ["index.php", "neu/seite.txt"])

            let made = try await plan(f, t, [Self.upload("index.php", "neu\n"), Self.entry("same.txt", "x\ny\n"), Self.upload("neu/seite.txt", "frisch\n")])
            XCTAssertEqual(made["state"] as? String, "planned")
            XCTAssertEqual(made["kind"] as? String, "upload")
            XCTAssertEqual(reasons(made), ["index.php": "drift", "neu/seite.txt": "new"])
            XCTAssertEqual(reasons(made, "blockers"), ["index.php": "unknown_server_state"])
            XCTAssertEqual(made["blocked"] as? Bool, true)
            XCTAssertEqual(made["overridable"] as? Bool, true)
            let summary = try XCTUnwrap(made["summary"] as? Obj)
            XCTAssertEqual(summary["upload"] as? Int, 2)
            XCTAssertEqual(summary["unchanged"] as? Int, 1)
            XCTAssertEqual(summary["serverOnly"] as? Int, 1)
            XCTAssertEqual(summary["delete"] as? Int, 0)
            XCTAssertEqual(f.transport.writes, [], "a plan never writes")
            let shown = String(decoding: try JSONSerialization.data(withJSONObject: made), as: UTF8.self)
            for secret in [Self.password, "test.example.com", "\"username\"", "basePath"] { XCTAssertFalse(shown.contains(secret), secret) }
        }
    }

    func testOnlyARequestedPlanIsApprovedByAManagingPersonAndTheLockNeedsAnOverride() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["index.php": Data("alt\n".utf8)]
            let made = try await plan(f, t, [Self.upload("index.php", "neu\n")])
            let early = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": true])
            XCTAssertEqual(early.status, .conflict)
            XCTAssertEqual(early.body["reason"] as? String, "deploy_plan_not_requested")

            let requested = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", ["note": "bitte hochladen"])
            XCTAssertEqual(requested.body["state"] as? String, "requested", requested.text)
            XCTAssertEqual(requested.body["note"] as? String, "bitte hochladen")

            // An agent token is no person session.
            let token = try await f.mcpToken()
            let agent = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": true], session: token)
            XCTAssertEqual(agent.status, .unauthorized)
            // Below the deploy right (project role "edit") nobody writes to a server (Lino 2.12.: edit may deploy, comment may not).
            let person = User(displayName: "Commenter", isAdmin: false)
            try await person.save(on: f.app.db)
            let commenter = try person.requireID().uuidString, commenterSession = AuthSupport.randomToken()
            try await UserSession(userID: person.requireID(), tokenHash: AuthSupport.hash(commenterSession),
                                  expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.db)
            let grant = try await call(f, .PUT, "/v1/projects/\(f.projectID)/grants", ["principalType": "person", "principalID": commenter, "role": "comment"])
            XCTAssertEqual(grant.status, .ok, grant.text)
            let asCommenter = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": true], session: commenterSession)
            XCTAssertTrue([HTTPStatus.forbidden, .notFound].contains(asCommenter.status), asCommenter.text)

            let locked = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": false])
            XCTAssertEqual(locked.status, .conflict)
            XCTAssertEqual(locked.body["reason"] as? String, "deploy_plan_blocked")
            XCTAssertEqual(f.transport.writes, [])
            XCTAssertEqual(text(f), ["index.php": "alt\n"])

            let done = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": true])
            XCTAssertEqual(done.body["state"] as? String, "succeeded", done.text)
            XCTAssertEqual(done.body["overrideDrift"] as? Bool, true)
            XCTAssertEqual(done.body["written"] as? [String], ["index.php"])
            XCTAssertEqual(done.body["canRollback"] as? Bool, true)
            XCTAssertEqual(text(f), ["index.php": "neu\n"])

            let again = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": true])
            XCTAssertEqual(again.status, .conflict)
            XCTAssertEqual(f.transport.writes.count, 1)
        }
    }

    /// Abnahme f-a5b894fb, Befund 2: approving, uploading and the way back need the deploy right (project role "edit", e.g. Vaty),
    /// not "manage". Targets and their credentials stay with "manage".
    func testAPersonWithEditRightsApprovesUploadsAndRollsBackButCannotChangeTheTarget() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["index.php": Data("alt\n".utf8)]
            let person = User(displayName: "Vaty", isAdmin: false)
            try await person.save(on: f.app.db)
            let editor = try person.requireID().uuidString, session = AuthSupport.randomToken()
            try await UserSession(userID: person.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.db)
            let grant = try await call(f, .PUT, "/v1/projects/\(f.projectID)/grants", ["principalType": "person", "principalID": editor, "role": "edit"])
            XCTAssertEqual(grant.status, .ok, grant.text)

            let made = try await plan(f, t, [Self.upload("index.php", "neu\n")])
            let requested = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:], session: session)
            XCTAssertEqual(requested.body["state"] as? String, "requested", requested.text)
            let done = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": true], session: session)
            XCTAssertEqual(done.status, .ok, done.text)
            XCTAssertEqual(done.body["state"] as? String, "succeeded", done.text)
            XCTAssertEqual(text(f), ["index.php": "neu\n"])
            let back = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/rollback", [:], session: session)
            XCTAssertEqual(back.status, .ok, back.text)
            // Credentials and settings of the target stay with "manage".
            let changed = try await call(f, .PATCH, "/v1/deploy-targets/\(t)", ["name": "Anders"], session: session)
            XCTAssertTrue([HTTPStatus.forbidden, .notFound].contains(changed.status), changed.text)
        }
    }

    func testRejectedAndExpiredPlansNeverWrite() async throws {
        try await fixture { f in
            let t = try await target(f)
            let made = try await plan(f, t, [Self.upload("a.txt", "a\n")])
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:])
            let rejected = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/reject", [:])
            XCTAssertEqual(rejected.body["state"] as? String, "rejected", rejected.text)
            let approve = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": false])
            XCTAssertEqual(approve.status, .conflict)

            let old = try await plan(f, t, [Self.upload("b.txt", "b\n")])
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(old))/request", [:])
            let sql = try XCTUnwrap(f.app.db as? any SQLDatabase)
            try await sql.raw("UPDATE deploy_plans SET expires_at = \(bind: Date().addingTimeInterval(-10))").run()
            let late = try await call(f, .POST, "/v1/deploy-plans/\(id(old))/approve", ["overrideDrift": false])
            XCTAssertEqual(late.status, .gone, late.text)
            XCTAssertEqual(late.body["reason"] as? String, "deploy_plan_expired")
            XCTAssertEqual(f.transport.writes, [])
        }
    }

    func testChangesOnTheServerAfterAnUploadLockTheNextPlan() async throws {
        try await fixture { f in
            let t = try await baseline(f, ["index.php": "v1\n", "gone.txt": "bleibt\n", "dropped.txt": "weg aus dem Repo\n"])
            // Unchanged server: a new repo version is not locked.
            let clean = try await plan(f, t, [Self.upload("index.php", "v2\n"), Self.entry("gone.txt", "bleibt\n")])
            XCTAssertEqual(reasons(clean), ["index.php": "changed"])
            XCTAssertEqual(clean["blocked"] as? Bool, false)
            // Someone works on the server: edits, deletes, edits a file the repo no longer has.
            f.transport.files["index.php"] = Data("Designer\n".utf8)
            f.transport.files["gone.txt"] = nil
            f.transport.files["dropped.txt"] = Data("auch geändert\n".utf8)
            let locked = try await plan(f, t, [Self.upload("index.php", "v2\n"), Self.upload("gone.txt", "bleibt\n")])
            XCTAssertEqual(reasons(locked, "blockers"), ["index.php": "server_changed", "gone.txt": "server_deleted", "dropped.txt": "server_changed"])
            XCTAssertNil(reasons(locked)["dropped.txt"], "a file that is not in the repo is never written or deleted")
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(locked))/request", [:])
            let refused = try await call(f, .POST, "/v1/deploy-plans/\(id(locked))/approve", ["overrideDrift": false])
            XCTAssertEqual(refused.body["reason"] as? String, "deploy_plan_blocked", refused.text)
            XCTAssertEqual(text(f)["index.php"], "Designer\n")
            // Once the server change is part of the repo state, nothing is locked any more.
            let pulled = try await plan(f, t, [Self.entry("index.php", "Designer\n"), Self.upload("gone.txt", "bleibt\n"), Self.entry("dropped.txt", "auch geändert\n")])
            XCTAssertEqual(reasons(pulled, "blockers"), ["gone.txt": "server_deleted"])
        }
    }

    func testAChangeBetweenPlanAndApprovalStopsTheRunBeforeTheFirstWrite() async throws {
        try await fixture { f in
            let t = try await baseline(f, ["index.php": "v1\n", "other.txt": "o\n"])
            let writes = f.transport.writes.count
            let made = try await plan(f, t, [Self.upload("index.php", "v2\n"), Self.entry("other.txt", "o\n")])
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:])
            f.transport.files["index.php"] = Data("kam dazwischen\n".utf8)
            // Even with the override: the person approved what the plan showed, not what happened afterwards.
            let run = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": true])
            XCTAssertEqual(run.body["state"] as? String, "failed", run.text)
            XCTAssertEqual(run.body["code"] as? String, "deploy_plan_stale")
            XCTAssertEqual(f.transport.writes.count, writes)
            XCTAssertEqual(text(f)["index.php"], "kam dazwischen\n")

            // The target changed after the request: the plan is void.
            let second = try await plan(f, t, [Self.upload("index.php", "v3\n"), Self.entry("other.txt", "o\n")])
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(second))/request", [:])
            let moved = try await call(f, .PATCH, "/v1/deploy-targets/\(t)", ["basePath": "elsewhere"])
            XCTAssertEqual(moved.status, .ok, moved.text)
            let void = try await call(f, .POST, "/v1/deploy-plans/\(id(second))/approve", ["overrideDrift": true])
            XCTAssertEqual(void.status, .conflict)
            XCTAssertEqual(void.body["reason"] as? String, "deploy_plan_stale")
            XCTAssertEqual(f.transport.writes.count, writes)
            // And the knowledge about the old place does not carry over to the new one.
            f.transport.files = ["index.php": Data("fremd\n".utf8)]
            let fresh = try await plan(f, t, [Self.upload("index.php", "v3\n")])
            XCTAssertEqual(reasons(fresh, "blockers"), ["index.php": "unknown_server_state"])
        }
    }

    func testRollbackRestoresTheBackupAndRemovesOnlyFilesTheUploadCreated() async throws {
        try await fixture { f in
            let t = try await baseline(f, ["index.php": "v1\n"])
            f.transport.files["designer.html"] = Data("bleibt immer\n".utf8)
            let made = try await plan(f, t, [Self.upload("index.php", "v2\n"), Self.upload("neu.txt", "neu\n")])
            let done = try await requestAndApprove(f, made)
            XCTAssertEqual(text(f), ["index.php": "v2\n", "neu.txt": "neu\n", "designer.html": "bleibt immer\n"])

            let back = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            XCTAssertEqual(back.body["ok"] as? Bool, true, back.text)
            let rollback = try XCTUnwrap(back.body["plan"] as? Obj)
            XCTAssertEqual(rollback["kind"] as? String, "rollback")
            XCTAssertEqual(rollback["sourcePlanID"] as? String, id(done))
            XCTAssertEqual(reasons(rollback), ["index.php": "restore", "neu.txt": "remove"])
            XCTAssertEqual(rollback["blocked"] as? Bool, false)
            XCTAssertEqual(text(f)["index.php"], "v2\n", "the way back is a plan as well: nothing happens before the approval")
            let undone = try await requestAndApprove(f, rollback)
            XCTAssertEqual(undone["state"] as? String, "succeeded", "\(undone)")
            XCTAssertEqual(text(f), ["index.php": "v1\n", "designer.html": "bleibt immer\n"])
            // The restored state is the known state again: no lock.
            let next = try await plan(f, t, [Self.upload("index.php", "v3\n")])
            XCTAssertEqual(next["blocked"] as? Bool, false, "\(next)")

            let stale = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            XCTAssertEqual(stale.status, .conflict, "only the latest run can be undone")
            XCTAssertEqual(stale.body["reason"] as? String, "deploy_rollback_not_latest")
        }
    }

    func testRollbackIsLockedWhenTheServerChangedAfterTheUploadAndOverrideKeepsAnOverwrittenForeignFileRecoverable() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["index.php": Data("Arbeit des Designers\n".utf8)]
            let made = try await plan(f, t, [Self.upload("index.php", "v1\n")])
            let done = try await requestAndApprove(f, made, override: true)
            f.transport.files["index.php"] = Data("danach geändert\n".utf8)
            let back = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            let rollback = try XCTUnwrap(back.body["plan"] as? Obj, back.text)
            XCTAssertEqual(reasons(rollback, "blockers"), ["index.php": "server_changed"])
            let restored = try await requestAndApprove(f, rollback, override: true)
            XCTAssertEqual(restored["state"] as? String, "succeeded", "\(restored)")
            XCTAssertEqual(text(f)["index.php"], "Arbeit des Designers\n")
            // Todolino never wrote that state itself: the next upload is locked again.
            let next = try await plan(f, t, [Self.upload("index.php", "v2\n")])
            XCTAssertEqual(reasons(next, "blockers"), ["index.php": "unknown_server_state"])
        }
    }

    func testARunThatBreaksOffRecordsWhatWasWrittenAndCanBeUndone() async throws {
        try await fixture { f in
            let t = try await baseline(f, ["a.txt": "a1\n", "b.txt": "b1\n"])
            let made = try await plan(f, t, [Self.upload("a.txt", "a2\n"), Self.upload("b.txt", "b2\n")])
            f.transport.failAfterWrites = 1
            let run = try await requestAndApprove(f, made)
            XCTAssertEqual(run["state"] as? String, "failed", "\(run)")
            XCTAssertEqual(run["code"] as? String, "deploy_unreachable")
            XCTAssertEqual(run["written"] as? [String], ["a.txt"])
            XCTAssertEqual(text(f), ["a.txt": "a2\n", "b.txt": "b1\n"])
            f.transport.failAfterWrites = nil
            let back = try await call(f, .POST, "/v1/deploy-plans/\(id(run))/rollback", [:])
            let rollback = try XCTUnwrap(back.body["plan"] as? Obj, back.text)
            XCTAssertEqual(reasons(rollback), ["a.txt": "restore"])
            XCTAssertEqual(rollback["blocked"] as? Bool, false)
            try await requestAndApprove(f, rollback)
            XCTAssertEqual(text(f), ["a.txt": "a1\n", "b.txt": "b1\n"])
        }
    }

    /// Production (card 682BB5C2, concept 8.4/8.9): the same plan and request, but the approval of a person has to name that it
    /// goes to production; without that nothing is written. The way back needs it too.
    func testProdNeedsAPersonWhoConfirmsProduction() async throws {
        try await fixture { f in
            let t = try await target(f, ["name": "Prod", "stage": "prod"])
            f.transport.files = [:]
            let made = try await plan(f, t, [Self.upload("a.txt", "a\n")])
            XCTAssertEqual(made["stage"] as? String, "prod", "\(made)")
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:])
            for body in [["overrideDrift": false], ["overrideDrift": true], ["confirmProd": false]] {
                let plain = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", body)
                XCTAssertEqual(plain.status, .conflict, plain.text)
                XCTAssertEqual(plain.body["reason"] as? String, "deploy_prod_confirm_required", plain.text)
            }
            let token = try await f.mcpToken()
            let agent = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["confirmProd": true], session: token)
            XCTAssertEqual(agent.status, .unauthorized, agent.text)
            XCTAssertEqual(f.transport.writes, [])
            let still = try await call(f, .GET, "/v1/deploy-plans/\(id(made))")
            XCTAssertEqual(still.body["state"] as? String, "requested", "a refused approval decides nothing: \(still.text)")

            let done = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["confirmProd": true])
            XCTAssertEqual(done.body["state"] as? String, "succeeded", done.text)
            XCTAssertEqual(text(f), ["a.txt": "a\n"])

            let back = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/rollback", [:])
            let rollback = try XCTUnwrap(back.body["plan"] as? Obj, back.text)
            XCTAssertEqual(rollback["stage"] as? String, "prod")
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(rollback))/request", [:])
            let plain = try await call(f, .POST, "/v1/deploy-plans/\(id(rollback))/approve", ["overrideDrift": false])
            XCTAssertEqual(plain.body["reason"] as? String, "deploy_prod_confirm_required", plain.text)
            let undone = try await call(f, .POST, "/v1/deploy-plans/\(id(rollback))/approve", ["confirmProd": true])
            XCTAssertEqual(undone.body["state"] as? String, "succeeded", undone.text)
            XCTAssertEqual(text(f), [:])
        }
    }

    /// Production only encrypted: plain FTP would send the password and the files readable.
    func testProdOverPlainFTPIsRefused() async throws {
        try await fixture { f in
            let t = try await target(f, ["name": "Prod FTP", "stage": "prod", "protocol": "ftp"])
            let refused = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": [Self.upload("a.txt", "a\n")]])
            XCTAssertEqual(refused.status, .badRequest, refused.text)
            XCTAssertEqual(refused.body["reason"] as? String, "deploy_prod_unencrypted")

            // A plan made while the target still was a test target does not run after the switch.
            let was = try await target(f, ["name": "Wird Prod", "protocol": "ftp"])
            let made = try await plan(f, was, [Self.upload("a.txt", "a\n")])
            XCTAssertEqual(made["stage"] as? String, "test")
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:])
            _ = try await call(f, .PATCH, "/v1/deploy-targets/\(was)", ["stage": "prod"])
            let late = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["confirmProd": true])
            XCTAssertEqual(late.status, .conflict, late.text)
            XCTAssertEqual(f.transport.writes, [])
        }
    }

    func testSecretOrExcludedFilesNeverGoUp() async throws {
        try await fixture { f in
            let t = try await target(f, ["rules": ["excludes": ["*.log"]]])
            let made = try await plan(f, t, [Self.upload("a.txt", "a\n"), Self.upload("debug.log", "x\n"), Self.upload(".env", "PASSWORD=1\n"),
                                             Self.upload(".github/workflows/x.yml", "on: push\n"), Self.upload("keys/id_rsa", "k\n"),
                                             Self.upload("a.txt.1a2b3c4d.todolino.tmp", "t\n")])
            XCTAssertEqual(Array(reasons(made).keys), ["a.txt"], "\(made)")

            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:])
            _ = try await call(f, .PATCH, "/v1/deploy-targets/\(t)", ["stage": "prod"])
            let late = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": false])
            XCTAssertEqual(late.status, .conflict, late.text)
            XCTAssertEqual(f.transport.writes, [])
        }
    }

    func testContentIsCheckedStoredEncryptedAndDroppedAfterTheRun() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["index.php": Data("SERVER-INHALT-4711\n".utf8)]
            var wrong = Self.upload("index.php", "neu\n"); wrong["content"] = Data("etwas anderes\n".utf8).base64EncodedString()
            let invalid = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": [wrong]])
            XCTAssertEqual(invalid.status, .badRequest, invalid.text)
            XCTAssertEqual(invalid.body["reason"] as? String, "deploy_plan_content_invalid")

            let made = try await plan(f, t, [Self.upload("index.php", "REPO-INHALT-0815\n")])
            let sql = try XCTUnwrap(f.app.db as? any SQLDatabase)
            func stored(_ table: String) async throws -> String {
                try await sql.raw("SELECT * FROM \(unsafeRaw: table)").all().map { row in
                    row.allColumns.map { c in
                        if let d = try? row.decode(column: c, as: Data.self) { return String(decoding: d, as: UTF8.self) }
                        return (try? row.decode(column: c, as: String?.self)).flatMap { $0 } ?? ""
                    }.joined(separator: "|")
                }.joined(separator: "\n")
            }
            let planned = try await stored("deploy_blobs")
            XCTAssertFalse(planned.isEmpty)
            XCTAssertFalse(planned.contains("REPO-INHALT-0815"))
            try await requestAndApprove(f, made, override: true)
            let after = try await stored("deploy_blobs"), plans = try await stored("deploy_plans")
            for secret in ["REPO-INHALT-0815", "SERVER-INHALT-4711", Self.password] {
                XCTAssertFalse(after.contains(secret), secret)
                XCTAssertFalse(plans.contains(secret), secret)
                XCTAssertFalse(f.capture.lines.joined(separator: "\n").contains(secret), secret)
            }
            let roles = try await sql.raw("SELECT DISTINCT role FROM deploy_blobs").all().map { try $0.decode(column: "role", as: String.self) }
            XCTAssertEqual(roles, ["backup"], "the staged content is gone, the backup stays")
        }
    }

    func testALinkOnTheWayCannotBeOverridden() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.links = ["assets"]
            let made = try await plan(f, t, [Self.upload("assets/x.txt", "x\n"), Self.upload("ok.txt", "ok\n")])
            XCTAssertEqual(reasons(made, "blockers"), ["assets/x.txt": "symlink"])
            XCTAssertEqual(made["overridable"] as? Bool, false)
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:])
            let refused = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/approve", ["overrideDrift": true])
            XCTAssertEqual(refused.body["reason"] as? String, "deploy_plan_blocked", refused.text)
            // A link that appears after the plan stops the run as well.
            f.transport.links = []
            let second = try await plan(f, t, [Self.upload("assets/x.txt", "x\n")])
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(second))/request", [:])
            f.transport.links = ["assets"]
            let run = try await call(f, .POST, "/v1/deploy-plans/\(id(second))/approve", ["overrideDrift": false])
            XCTAssertEqual(run.body["code"] as? String, "deploy_symlink_in_path", run.text)
            XCTAssertEqual(f.transport.writes, [])
        }
    }

    func testOnlyOneRunPerTargetAtATime() async throws {
        try await fixture { f in
            let t = try await target(f)
            let a = try await plan(f, t, [Self.upload("a.txt", "a\n")])
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(a))/request", [:])
            // Planned after the request: a requested plan stays (card 378144D4).
            let b = try await plan(f, t, [Self.upload("b.txt", "b\n")])
            let gate = DeployGate()
            f.transport.beforeWrite = { await gate.arrive() }
            let app = f.test, session = f.session, firstPath = "/v1/deploy-plans/\(id(a))/approve"
            let first = Task { try await app.rawReply(.POST, firstPath, body: Data("{\"overrideDrift\":false}".utf8), token: session) }
            await gate.waitForArrival()
            // Requested while a runs: a running plan is no open proposal and is not superseded (card 6D52838B).
            let requested = try await call(f, .POST, "/v1/deploy-plans/\(id(b))/request", [:])
            XCTAssertNil(requested.body["replaced"], requested.text)
            let second = try await call(f, .POST, "/v1/deploy-plans/\(id(b))/approve", ["overrideDrift": false])
            XCTAssertEqual(second.status, .conflict, second.text)
            XCTAssertEqual(second.body["reason"] as? String, "deploy_target_busy")
            f.transport.beforeWrite = nil
            await gate.open()
            let done = try await first.value
            XCTAssertTrue(done.text.contains("\"state\":\"succeeded\""), done.text)
            XCTAssertEqual(f.transport.writes.count, 1)
        }
    }

    func testAgentsPlanAndRequestOverMCPAndHaveNoWayToUpload() async throws {
        try await fixture { f in
            let t = try await target(f)
            // Without projects:write the planning tools are not offered.
            let reading = try await f.o.rpc("tools/list", [:], access: try await f.mcpToken())
            let offered = ((reading.body?["result"] as? Obj)?["tools"] as? [Obj] ?? []).compactMap { $0["name"] as? String }
            XCTAssertTrue(offered.contains("get_deploy"))
            XCTAssertFalse(offered.contains("plan_deploy") || offered.contains("request_deploy"))
            let token = try await f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access
            let listed = try await f.o.rpc("tools/list", [:], access: token)
            let names = ((listed.body?["result"] as? Obj)?["tools"] as? [Obj] ?? []).compactMap { $0["name"] as? String }
            for tool in ["plan_deploy", "request_deploy", "get_deploy", "plan_deploy_rollback"] { XCTAssertTrue(names.contains(tool), tool) }
            XCTAssertFalse(names.contains { $0.contains("deploy") && ($0.contains("approve") || $0.contains("execute") || $0.contains("upload") && !$0.hasPrefix("plan")) })

            let planned = try await f.mcp(token, "plan_deploy", ["targetID": t, "ref": "abc123", "files": [Self.upload("a.txt", "a\n")]])
            XCTAssertFalse(planned.isError, planned.text)
            let plan = try XCTUnwrap(planned.json?["plan"] as? Obj, planned.text)
            let requested = try await f.mcp(token, "request_deploy", ["planID": id(plan), "note": "Karte fertig"])
            XCTAssertEqual(requested.json?["state"] as? String, "requested", requested.text)
            XCTAssertNotNil(requested.json?["requestedBy"])
            let got = try await f.mcp(token, "get_deploy", ["planID": id(plan)])
            XCTAssertEqual(got.json?["ref"] as? String, "abc123", got.text)
            for secret in [Self.password, "test.example.com"] { XCTAssertFalse((planned.text + requested.text + got.text).contains(secret), secret) }
            XCTAssertEqual(f.transport.writes, [], "asking is not uploading")
            // The person sees the request in the list of the target.
            let list = try await call(f, .GET, "/v1/deploy-targets/\(t)/plans")
            XCTAssertEqual((list.body["items"] as? [Obj] ?? []).map { $0["state"] as? String }, ["requested"], list.text)
            XCTAssertEqual((list.body["items"] as? [Obj])?.first?["ownProposal"] as? Bool, false)
            let own = try await self.plan(f, t, [Self.upload("b.txt", "b\n")])
            XCTAssertEqual(own["ownProposal"] as? Bool, true)
        }
    }
}

/// Holds a run inside its first write until the test has looked at the lock.

// MARK: - Findings of the security review of the write path (28.11.2026)

extension DeployTargetTests {
    /// H1: "/" merged into one grapheme with a neighbour must not hide a ".." segment.
    func testPathsThatHideSegmentsInsideGraphemesAreRefused() async throws {
        let escape = "p\u{600}/../../\u{301}q\u{600}/../escaped.txt"
        for bad in [escape, "a\u{600}/b.txt", "a/\u{301}b.txt", "a\\\u{301}b.txt", "/\u{301}x", "x\u{600}/.git/config"] {
            XCTAssertFalse(DeployPath.isSafeRelative(bad), String(reflecting: bad))
        }
        XCTAssertFalse(DeployPath.isSafeBase("/\u{301}x"))
        for good in ["u\u{308}ber/Ärger.txt", "über/ß straße.php", ".well-known/a", "a/..b/c.."] {
            XCTAssertTrue(DeployPath.isSafeRelative(good), good)
        }
        XCTAssertEqual(DeploySecretGuard.pathReason("x\u{600}/secrets.json"), "secret_name")
        XCTAssertEqual(DeploySecretGuard.pathReason("x\u{600}/.git/config"), "blocked_path")
        try await fixture { f in
            let t = try await target(f)
            let r = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": [Self.upload(escape, "x\n")]])
            XCTAssertEqual(r.status, .badRequest, r.text)
            XCTAssertEqual(r.body["reason"] as? String, "deploy_manifest_invalid", r.text)
        }
    }

    /// M1: a run that lost its lease (closed as interrupted) must not start to write any more.
    func testARunWhoseLeaseRanOutBeforeTheFirstWriteWritesNothing() async throws {
        try await fixture { f in
            let t = try await baseline(f, ["a.txt": "a1\n"])
            let made = try await plan(f, t, [Self.upload("a.txt", "a2\n")])
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:])
            let writes = f.transport.writes.count
            let gate = DeployGate()
            f.transport.beforeLinkCheck = { await gate.arrive() }
            let app = f.test, session = f.session, path = "/v1/deploy-plans/\(id(made))/approve"
            let run = Task { try await app.rawReply(.POST, path, body: Data("{\"overrideDrift\":false}".utf8), token: session) }
            await gate.waitForArrival()
            f.transport.beforeLinkCheck = nil
            let found = try await DeployPlan.find(UUID(uuidString: id(made)), on: f.app.db)
            let row = try XCTUnwrap(found)
            row.lockUntil = Date().addingTimeInterval(-1)
            try await row.save(on: f.app.db)
            let seen = try await call(f, .GET, "/v1/deploy-plans/\(id(made))")
            XCTAssertEqual(seen.body["code"] as? String, "deploy_interrupted", seen.text)
            await gate.open()
            _ = try await run.value
            XCTAssertEqual(f.transport.writes.count, writes, "a closed run wrote to the server")
            let after = try await call(f, .GET, "/v1/deploy-plans/\(id(made))")
            XCTAssertEqual(after.body["state"] as? String, "failed", after.text)
            XCTAssertEqual(after.body["code"] as? String, "deploy_interrupted", after.text)
            let blobs = try await DeployBlob.query(on: f.app.db).filter(\.$planID == row.requireID()).count()
            XCTAssertEqual(blobs, 0, "an interrupted run that never wrote keeps no content and no backup")
        }
    }

    /// M1: while the process is alive the lease is renewed, however long the server takes.
    func testALongRunKeepsItsLease() async throws {
        try await fixture { f in
            f.app.deployLease = 0.6
            let t = try await target(f)
            let made = try await plan(f, t, [Self.upload("a.txt", "a\n")])
            _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/request", [:])
            let gate = DeployGate()
            f.transport.beforeWrite = { await gate.arrive() }
            let app = f.test, session = f.session, path = "/v1/deploy-plans/\(id(made))/approve"
            let run = Task { try await app.rawReply(.POST, path, body: Data("{\"overrideDrift\":false}".utf8), token: session) }
            await gate.waitForArrival()
            f.transport.beforeWrite = nil
            try await Task.sleep(nanoseconds: 1_600_000_000)
            let during = try await call(f, .GET, "/v1/deploy-plans/\(id(made))")
            XCTAssertEqual(during.body["state"] as? String, "running", during.text)
            await gate.open()
            let done = try await run.value
            XCTAssertTrue(done.text.contains("\"state\":\"succeeded\""), done.text)
        }
    }

    /// M2: content that looks like a secret is named and never uploaded.
    func testUploadNeverSendsContentThatLooksLikeASecret() async throws {
        try await fixture { f in
            let t = try await target(f)
            let made = try await plan(f, t, [Self.upload("ok.php", "<?php echo 1;\n"),
                                             Self.upload("inc/config.php", "<?php return ['password' => 'Geheim-4711'];\n"),
                                             Self.upload("notes.txt", "-----BEGIN RSA PRIVATE KEY-----\nabc\n")])
            XCTAssertEqual(Array(reasons(made).keys), ["ok.php"], "\(made)")
            XCTAssertEqual(reasons(made, "findings"), ["inc/config.php": "secret_content", "notes.txt": "secret_content"])
            try await requestAndApprove(f, made)
            XCTAssertEqual(f.transport.writes, [["ok.php"]])
        }
    }

    /// M3: the way back removes only files the run really created.
    func testRollbackNeverDeletesAFileTheRunDidNotCreate() async throws {
        for (foreign, blockers) in [("fremd\n", [String: String]()), ("neu\n", ["neu.txt": "unknown_server_state"])] {
            try await fixture { f in
                let t = try await target(f)
                let made = try await plan(f, t, [Self.upload("a.txt", "a\n"), Self.upload("neu.txt", "neu\n")])
                f.transport.failAfterWrites = 1
                let run = try await requestAndApprove(f, made)
                XCTAssertEqual(run["written"] as? [String], ["a.txt"], "\(run)")
                f.transport.failAfterWrites = nil
                f.transport.files["neu.txt"] = Data(foreign.utf8)   // somebody else puts a file there afterwards
                let back = try await call(f, .POST, "/v1/deploy-plans/\(id(run))/rollback", [:])
                let rollback = try XCTUnwrap(back.body["plan"] as? Obj, back.text)
                XCTAssertEqual(reasons(rollback, "blockers"), blockers, foreign)
                if blockers.isEmpty {
                    XCTAssertEqual(reasons(rollback), ["a.txt": "remove"])
                    try await requestAndApprove(f, rollback)
                    XCTAssertEqual(text(f), ["neu.txt": foreign])
                }
            }
        }
    }

    /// M4: only a few plans are read from servers at once, and parallel planning does not pile up open plans (card 378144D4).
    func testParallelPlanningLeavesOnePlannedPlanAndIsBounded() async throws {
        try await fixture { f in
            let t = try await target(f)
            _ = try await plan(f, t, [Self.upload("f.txt", "f\n")])
            let gate = DeployGate()
            f.transport.beforeLinkCheck = { await gate.arrive() }
            let app = f.test, session = f.session, path = "/v1/deploy-targets/\(t)/plans"
            let body = try JSONSerialization.data(withJSONObject: ["files": [Self.upload("x.txt", "x\n")]])
            let calls = (0..<2).map { _ in Task { try await app.rawReply(.POST, path, body: body, token: session) } }
            while await gate.count < 2 { try await Task.sleep(nanoseconds: 20_000_000) }
            f.transport.beforeLinkCheck = nil
            let third = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": [Self.upload("y.txt", "y\n")]])
            XCTAssertEqual(third.body["reason"] as? String, "deploy_planning_busy", third.text)
            await gate.open()
            for c in calls {
                let text = try await c.value.text
                XCTAssertTrue(text.contains("\"ok\":true"), text)
            }
            let all = try await DeployPlan.query(on: f.app.db).all()
            XCTAssertEqual(all.map(\.state).sorted(), ["planned", "superseded", "superseded"])
        }
    }

    /// M4: closed plans that never ran do not pile up.
    func testClosedPlansThatNeverRanArePruned() async throws {
        try await fixture { f in
            let t = try await target(f)
            for i in 0..<24 {
                let made = try await plan(f, t, [Self.upload("a.txt", "\(i)\n")])
                _ = try await call(f, .POST, "/v1/deploy-plans/\(id(made))/reject", [:])
            }
            let rows = try await DeployPlan.query(on: f.app.db).count()
            XCTAssertLessThanOrEqual(rows, 21)
        }
    }

    /// Card A6B8A6E0: the server reads but refuses to write. The run fails with its own code, names the step and the folder,
    /// wrote nothing and therefore offers no way back.
    func testWriteDeniedNamesStepAndFolderAndOffersNoWayBack() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = [:]
            let made = try await plan(f, t, [Self.upload("css/neu.css", "a{}\n")])
            f.transport.writeDenied = true
            let run = try await requestAndApprove(f, made)
            XCTAssertEqual(run["state"] as? String, "failed", "\(run)")
            XCTAssertEqual(run["code"] as? String, "deploy_write_denied")
            XCTAssertEqual(run["failedStep"] as? String, "write")
            XCTAssertEqual(run["failedFolder"] as? String, "css")
            XCTAssertEqual(run["written"] as? [String], [])
            XCTAssertEqual(run["canRollback"] as? Bool, false, "nothing was written, so there is nothing to take back")
            let back = try await call(f, .POST, "/v1/deploy-plans/\(id(run))/rollback", [:])
            XCTAssertEqual(back.status, .conflict, back.text)
            XCTAssertEqual(back.body["reason"] as? String, "deploy_rollback_nothing_written")
        }
    }

    /// Abnahme f-a5b894fb (Lino 2.12. 22:00): the server refuses chtimes. The run succeeds, says so, and stores what the server
    /// really holds (size and the time it reports); the next plan measures drift against that, not against the commit date.
    func testAnUploadWithoutChtimesSucceedsStoresTheServersTimeAndLocksNothingFalsely() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = [:]
            f.transport.timeRefused = true
            f.transport.stampsWrites = true
            let made = try await plan(f, t, [Self.upload("index.php", "v1\n")])
            let run = try await requestAndApprove(f, made)
            XCTAssertEqual(run["state"] as? String, "succeeded", "\(run)")
            XCTAssertEqual(run["written"] as? [String], ["index.php"])
            XCTAssertEqual(run["timeKept"] as? Bool, false, "the person is told that the server keeps no commit time")
            XCTAssertNil(run["code"] as? String)

            let row = try await DeployPlan.find(UUID(uuidString: id(run)), on: f.app.db)
            let stored = try XCTUnwrap(row?.manifest)
            let state = try XCTUnwrap(try JSONDecoder().decode(DeployStoredManifest.self, from: Data(stored.utf8)).files["index.php"])
            XCTAssertEqual(state.size, 3)
            XCTAssertNotNil(state.modified, "the time read back from the server is stored")

            // The file carries the upload time, which is later than any commit: the repo changes, nothing locks.
            let next = try await plan(f, t, [Self.upload("index.php", "v2\n")])
            XCTAssertEqual(next["blocked"] as? Bool, false, "\(next)")
            XCTAssertEqual((next["blockers"] as? [Obj])?.count, 0)
            // A person edits the file on the server: that is drift, found by the content that differs from the stored state.
            f.transport.files["index.php"] = Data("von Hand\n".utf8)
            let edited = try await plan(f, t, [Self.upload("index.php", "v2\n")])
            XCTAssertEqual(edited["blocked"] as? Bool, true)
            XCTAssertEqual((edited["blockers"] as? [Obj])?.first?["reason"] as? String, "server_changed")
        }
    }

    /// The connection test tells whether the server keeps the modification time; either way it passes.
    func testTheConnectionTestPassesWithoutChtimesAndSaysSo() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.timeRefused = true
            let refused = try await call(f, .POST, "/v1/deploy-targets/\(t)/test")
            XCTAssertEqual(refused.body["ok"] as? Bool, true, refused.text)
            XCTAssertEqual(refused.body["write"] as? Bool, true)
            XCTAssertEqual(refused.body["timeKept"] as? Bool, false)
            f.transport.timeRefused = false
            let kept = try await call(f, .POST, "/v1/deploy-targets/\(t)/test")
            XCTAssertEqual(kept.body["timeKept"] as? Bool, true, kept.text)
        }
    }

    /// Card A6B8A6E0: a login that fails names the step as well.
    func testALoginFailureInARunNamesTheStep() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = [:]
            let made = try await plan(f, t, [Self.upload("a.txt", "a\n")])
            f.transport.failure = "deploy_auth_failed"
            let run = try await requestAndApprove(f, made)
            XCTAssertEqual(run["code"] as? String, "deploy_auth_failed", "\(run)")
            XCTAssertEqual(run["failedStep"] as? String, "login")
            XCTAssertNil(run["failedFolder"])
            XCTAssertEqual(run["canRollback"] as? Bool, false)
        }
    }

    /// Card A6B8A6E0: "Verbindung testen" also writes (a temporary file, removed again) and reports reading and writing apart.
    func testConnectionTestProbesWritingAndReportsReadAndWriteApart() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["index.php": Data("hi\n".utf8)]
            let ok = try await call(f, .POST, "/v1/deploy-targets/\(t)/test")
            XCTAssertEqual(ok.body["ok"] as? Bool, true, ok.text)
            XCTAssertEqual(ok.body["read"] as? Bool, true)
            XCTAssertEqual(ok.body["write"] as? Bool, true)
            XCTAssertEqual(ok.body["files"] as? Int, 1)
            XCTAssertEqual(Array(f.transport.files.keys), ["index.php"], "the probe file is removed again")
            XCTAssertEqual(f.transport.writes.count, 2, "one upload and one delete of the probe")

            f.transport.writeDenied = true
            let denied = try await call(f, .POST, "/v1/deploy-targets/\(t)/test")
            XCTAssertEqual(denied.body["ok"] as? Bool, false, denied.text)
            XCTAssertEqual(denied.body["code"] as? String, "deploy_write_denied")
            XCTAssertEqual(denied.body["read"] as? Bool, true)
            XCTAssertEqual(denied.body["write"] as? Bool, false)
            XCTAssertEqual(denied.body["step"] as? String, "write")
            XCTAssertEqual(denied.body["failedFolder"] as? String, "")

            f.transport.writeDenied = false
            f.transport.failure = "deploy_auth_failed"
            let login = try await call(f, .POST, "/v1/deploy-targets/\(t)/test")
            XCTAssertEqual(login.body["code"] as? String, "deploy_auth_failed", login.text)
            XCTAssertEqual(login.body["read"] as? Bool, false)
            XCTAssertEqual(login.body["write"] as? Bool, false)
            XCTAssertEqual(login.body["step"] as? String, "login")
        }
    }

    /// Low: a broken upload leaves no half file with a temporary name in the web root.
    func testABrokenUploadRemovesItsTemporaryFiles() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["fremd.1a2b3c4d.todolino.tmp": Data("nicht von diesem Lauf\n".utf8)]
            let made = try await plan(f, t, [Self.upload("a.txt", "a\n")])
            f.transport.failAfterWrites = 0
            f.transport.leftoverSuffix = ".9f8e7d6c.todolino.tmp"
            let run = try await requestAndApprove(f, made)
            XCTAssertEqual(run["state"] as? String, "failed", "\(run)")
            XCTAssertEqual(Array(f.transport.files.keys), ["fremd.1a2b3c4d.todolino.tmp"])
        }
    }

    /// Re-check N4: rclone shortens a long name before it appends the temporary suffix.
    func testABrokenUploadRemovesTheTemporaryFileOfALongName() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = [:]
            let long = "ordner/" + String(repeating: "a", count: 130) + ".txt"
            let made = try await plan(f, t, [Self.upload(long, "x\n")])
            f.transport.failAfterWrites = 0
            f.transport.leftoverSuffix = ".9f8e7d6c.todolino.tmp"
            let run = try await requestAndApprove(f, made)
            XCTAssertEqual(run["state"] as? String, "failed", "\(run)")
            XCTAssertEqual(Array(f.transport.files.keys), [])
        }
    }

    /// Re-check N3: a way back has the same backup limit as an upload, and only one planned way back per run waits.
    func testAWayBackIsBoundedAndReplacesTheEarlierPlannedOne() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = [:]
            let paths = (0..<8).map { "f\($0).txt" }
            let made = try await plan(f, t, paths.map { Self.upload($0, "\($0)\n") })
            let done = try await requestAndApprove(f, made)
            let first = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            let second = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            XCTAssertEqual(second.body["ok"] as? Bool, true, second.text)
            let waiting = try await DeployPlan.query(on: f.app.db).filter(\.$state == "planned").all()
            XCTAssertEqual(waiting.map { $0.id?.uuidString }, [(second.body["plan"] as? Obj).map { id($0) }])
            XCTAssertNotEqual((first.body["plan"] as? Obj).map { id($0) }, (second.body["plan"] as? Obj).map { id($0) })
            // The files grew on the server far beyond what a run backs up.
            f.transport.files[paths[0]] = Data(count: DeployUploadLimits.maxBackup + 1)
            let big = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            XCTAssertEqual(big.status, .badRequest, String(big.text.prefix(300)))
            XCTAssertEqual(big.body["reason"] as? String, "deploy_plan_too_large")
        }
    }

    /// M5: a listing that is not in the Unix format cannot be checked for links, so nothing is written below it.
    func testAnFTPListingThatCannotBeCheckedIsRefusedForWriting() throws {
        let unix = "total 4\r\ndrwxr-xr-x 2 u g 4096 Nov 28 10:00 css\r\n-rw-r--r-- 1 u g 3 Nov 28 10:00 a.txt\r\n"
        XCTAssertEqual(try RcloneDeployTransport.symlinkNames(inList: unix, strict: true), [])
        let dos = "11-28-26  10:00AM       <DIR>          site\r\n"
        XCTAssertThrowsError(try RcloneDeployTransport.symlinkNames(inList: dos, strict: true))
        // Re-check N5: nothing at all is no answer either (a server that takes `-a` for a file name).
        XCTAssertThrowsError(try RcloneDeployTransport.symlinkNames(inList: "", strict: true))
        XCTAssertEqual(try RcloneDeployTransport.symlinkNames(inList: dos), [])
    }
}

actor DeployGate {
    private var arrived = false, opened = false
    private(set) var count = 0
    private var arrivals: [CheckedContinuation<Void, Never>] = [], holds: [CheckedContinuation<Void, Never>] = []
    func arrive() async {
        arrived = true; count += 1; arrivals.forEach { $0.resume() }; arrivals = []
        if !opened { await withCheckedContinuation { holds.append($0) } }
    }
    func waitForArrival() async { if !arrived { await withCheckedContinuation { arrivals.append($0) } } }
    func open() { opened = true; holds.forEach { $0.resume() }; holds = [] }
}

/// Card EABB035C (sync view, like PhpStorm's "Diff Between"): a plan uploads only the files the person chose and deletes on the
/// server only the files the person chose, each a line of its own; nothing else on the server is touched.
extension DeployTargetTests {
    func testAPlanUploadsOnlyTheChosenFilesAndDeletesOnlyTheChosenServerFiles() async throws {
        try await fixture { f in
            let t = try await baseline(f, ["index.php": "v1\n"])
            f.transport.files.merge(["alt.css": Data("alt{}\n".utf8), "terminanfrage.css": Data("bleibt{}\n".utf8),
                                     "bewerbung-dialog.css": Data("bleibt{}\n".utf8)]) { a, _ in a }
            let files = [Self.upload("index.php", "v2\n"), Self.upload("neu.txt", "neu\n")]
            let r = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": files, "only": ["index.php"], "deletes": ["alt.css"]])
            XCTAssertEqual(r.body["ok"] as? Bool, true, r.text)
            let made = try XCTUnwrap(r.body["plan"] as? Obj, r.text)
            XCTAssertEqual(reasons(made), ["index.php": "changed", "alt.css": "remove"])
            XCTAssertEqual((made["files"] as? [Obj])?.first { $0["serverPath"] as? String == "alt.css" }?["action"] as? String, "delete")
            XCTAssertEqual((made["summary"] as? Obj)?["delete"] as? Int, 1, r.text)
            XCTAssertEqual((made["summary"] as? Obj)?["serverOnly"] as? Int, 2, "the other server files stay and are only counted")
            XCTAssertEqual(made["blocked"] as? Bool, false, r.text)

            let done = try await requestAndApprove(f, made)
            XCTAssertEqual(done["state"] as? String, "succeeded", "\(done)")
            XCTAssertEqual(text(f), ["index.php": "v2\n", "terminanfrage.css": "bleibt{}\n", "bewerbung-dialog.css": "bleibt{}\n"])

            // The way back brings the deleted file back from the backup.
            let back = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            let rollback = try XCTUnwrap(back.body["plan"] as? Obj, back.text)
            XCTAssertEqual(reasons(rollback), ["index.php": "restore", "alt.css": "restore"])
            _ = try await requestAndApprove(f, rollback)
            XCTAssertEqual(text(f)["alt.css"], "alt{}\n")
        }
    }

    func testOnlyFilesThatLiveOnlyOnTheServerCanBeDeleted() async throws {
        try await fixture { f in
            let t = try await target(f, ["rules": ["excludes": ["/geschuetzt"]]])
            f.transport.files = ["index.php": Data("alt\n".utf8), "geschuetzt/x.txt": Data("x\n".utf8), ".env": Data("A=1\n".utf8),
                                 "weg.txt": Data("weg\n".utf8)]
            let files = [Self.upload("index.php", "neu\n")]
            for (deletes, why) in [(["index.php"], "in the repository: an upload, no delete"), (["geschuetzt/x.txt"], "excluded"),
                                   ([".env"], "looks like a secret"), (["fehlt.txt"], "not on the server"), (["../x"], "unsafe path"),
                                   (["weg.txt", "weg.txt"], "twice")] {
                let r = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": files, "deletes": deletes])
                XCTAssertEqual(r.status, .badRequest, "\(why): \(r.text)")
                XCTAssertEqual(r.body["reason"] as? String, "deploy_selection_invalid", why)
            }
            let unknown = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": files, "only": ["nicht-im-repo.php"]])
            XCTAssertEqual(unknown.body["reason"] as? String, "deploy_selection_invalid", unknown.text)
            // Nothing chosen at all is no plan.
            let empty = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": files, "only": [String](), "deletes": [String]()])
            XCTAssertEqual(empty.body["reason"] as? String, "deploy_selection_invalid", empty.text)
            let ok = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": files, "only": [String](), "deletes": ["weg.txt"]])
            XCTAssertEqual(reasons(try XCTUnwrap(ok.body["plan"] as? Obj, ok.text)), ["weg.txt": "remove"])
        }
    }

    /// Card 95F4A4B2: a whole folder is one plan, however many files it holds; the run writes it in passes and the way back is one.
    private func seedOldSite(_ f: Fixture, images: Int) -> [String] {
        var paths = (0..<images).map { "old-site/images/photo-\($0).jpg" }
        paths += ["old-site/index.html", "old-site/js/slider.js"]
        for path in paths { f.transport.files[path] = Data(path.utf8) }
        f.transport.files["old-site/access.env"] = Data("A=1\n".utf8)
        return paths
    }

    func testAFolderWithMoreThan500FilesIsDeletedAndRestoredInOnePlanEach() async throws {
        try await fixture { f in
            let t = try await baseline(f, ["index.php": "v1\n"])
            f.transport.files["index.php"] = Data("changed on the server\n".utf8)
            let doomed = seedOldSite(f, images: 600)
            let before = text(f)
            let r = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans",
                                   ["files": [Self.upload("index.php", "v2\n")], "only": [String](), "deletes": doomed])
            XCTAssertEqual(r.body["ok"] as? Bool, true, String(r.text.prefix(400)))
            let made = try XCTUnwrap(r.body["plan"] as? Obj)
            XCTAssertEqual((made["summary"] as? Obj)?["delete"] as? Int, 602)
            let writesBefore = f.transport.writes.count

            let done = try await requestAndApprove(f, made)
            XCTAssertEqual(done["state"] as? String, "succeeded", "\(done["code"] ?? "")")
            XCTAssertEqual((done["written"] as? [String])?.count, 602)
            let passes = f.transport.writes.dropFirst(writesBefore).map(\.count)
            XCTAssertEqual(passes, [500, 102])
            XCTAssertEqual(text(f), ["index.php": "changed on the server\n", "old-site/access.env": "A=1\n"])
            XCTAssertEqual(f.transport.removedFolders, ["old-site/images", "old-site/js"], "the folder with the protected file stays")

            let back = try await call(f, .POST, "/v1/deploy-plans/\(id(done))/rollback", [:])
            let rollback = try XCTUnwrap(back.body["plan"] as? Obj, String(back.text.prefix(400)))
            let undone = try await requestAndApprove(f, rollback)
            XCTAssertEqual(undone["state"] as? String, "succeeded", "\(undone["code"] ?? "")")
            XCTAssertEqual(text(f), before)
        }
    }

    func testARunOverSeveralPassesThatBreaksOffKeepsWhatIsDone() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = [:]
            let doomed = seedOldSite(f, images: 600)
            let r = try await call(f, .POST, "/v1/deploy-targets/\(t)/plans", ["files": [Self.upload("index.php", "v1\n")], "only": [String](), "deletes": doomed])
            let made = try XCTUnwrap(r.body["plan"] as? Obj, String(r.text.prefix(400)))
            f.transport.failDeleteAfterRuns = 1
            let run = try await requestAndApprove(f, made)
            XCTAssertEqual(run["state"] as? String, "failed")
            XCTAssertEqual((run["written"] as? [String])?.count, 500)
            XCTAssertEqual(run["canRollback"] as? Bool, true)
        }
    }

    func testPassesAreBoundedByFileCountAndByBackupSize() {
        let mb = 1024 * 1024
        XCTAssertEqual(DeployPasses.split((0..<1001).map { "\($0)" }, size: { _ in 1 }).map(\.count), [500, 500, 1])
        XCTAssertEqual(DeployPasses.split(["a", "b", "c", "d"], size: { _ in 30 * mb }), [["a", "b"], ["c", "d"]])
        XCTAssertEqual(DeployPasses.folders(of: ["a/b/c.txt", "a/d.txt", "e.txt"]), ["a/b", "a"])
    }

    /// The sync view shows when a server file changed (PhpStorm shows dates next to sizes).
    func testCompareNamesWhenAServerFileChanged() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["index.php": Data("alt\n".utf8), "nur-server.txt": Data("x\n".utf8)]
            f.transport.modified = ["index.php": Date(timeIntervalSince1970: 1_796_000_000)]
            let r = try await call(f, .POST, "/v1/deploy-targets/\(t)/compare", ["files": [Self.entry("index.php", "neu\n")]])
            let files = Dictionary(uniqueKeysWithValues: (r.body["files"] as? [Obj] ?? []).map { ($0["serverPath"] as? String ?? "?", $0) })
            XCTAssertEqual(files["index.php"]?["serverModified"] as? String, "2026-11-30T00:53:20Z", r.text)
            XCTAssertNil(files["nur-server.txt"]?["serverModified"])
        }
    }

    /// Files an upload never takes (names like secrets) are marked, so the sync view never proposes an action for them.
    func testCompareMarksFilesThatAreNeverUploadedOrDeleted() async throws {
        try await fixture { f in
            let t = try await target(f)
            f.transport.files = ["index.php": Data("alt\n".utf8), "secrets.yml": Data("x\n".utf8)]
            let r = try await call(f, .POST, "/v1/deploy-targets/\(t)/compare",
                                   ["files": [Self.entry("index.php", "neu\n"), Self.entry("config/secrets.json", "{}\n")]])
            let files = Dictionary(uniqueKeysWithValues: (r.body["files"] as? [Obj] ?? []).map { ($0["serverPath"] as? String ?? "?", $0) })
            XCTAssertEqual(files["config/secrets.json"]?["held"] as? String, "secret_name", r.text)
            XCTAssertEqual(files["secrets.yml"]?["held"] as? String, "secret_name", r.text)
            XCTAssertNil(files["index.php"]?["held"])
        }
    }
}
