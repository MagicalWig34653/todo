import _CryptoExtras
import Fluent
import Foundation
import XCTVapor
@testable import TodoKit

/// Deploy compare against GitHub (card A291CAB7, ADR 0041/0042 addendum, contracts/deploy.yaml 1.6.0): without a manifest from
/// the caller the server reads the repository through the GitHub App (read only) and compare, pull, pull request and upload plan
/// use that commit. GitHub is the in-memory double; the same flow against a real git repository is `scripts/deploy-e2e.sh`.
extension DeployTargetTests {
    private static let sourceKey = try! _RSA.Signing.PrivateKey(keySize: .bits2048)

    private func sourceSetup(_ projectID: String, repositories: [String] = ["acme/site"]) -> GitHubAppSetup {
        let env = ["GITHUB_APP_ID": "424242", "GITHUB_APP_INSTALLATION_ID": "777", "GITHUB_APP_PRIVATE_KEY": Self.sourceKey.pemRepresentation,
                   "GITHUB_APP_REPOSITORIES": repositories.map { "\(projectID)=\($0)" }.joined(separator: ",")]
        return GitHubAppSetup.fromEnvironment { env[$0] }
    }

    /// A configured server with an FTPS target (no host key step) and a repository whose `main` holds `repo`.
    func sourceFixture(_ repo: [String: FakeGitHub.File], rules: Obj = [:], _ run: (Fixture, FakeGitHub, String) async throws -> Void) async throws {
        try await fixture { f in
            let github = FakeGitHub(publicKey: Self.sourceKey.publicKey, files: repo)
            f.app.githubApp = sourceSetup(f.projectID)
            f.app.githubTransport = github
            let made = try await f.created(["protocol": "ftps", "port": 21, "rules": rules])
            try await run(f, github, try XCTUnwrap(made["id"] as? String))
        }
    }

    private func post(_ f: Fixture, _ path: String, _ body: Obj, token: String? = nil) async throws -> (status: HTTPStatus, body: Obj, text: String) {
        let r = try await f.test.json(.POST, path, body, token: token ?? f.session)
        let out = r.body ?? [:]
        return (r.status, out, String(decoding: try JSONSerialization.data(withJSONObject: out), as: UTF8.self))
    }

    private func compare(_ f: Fixture, _ target: String, _ body: Obj = [:]) async throws -> (status: HTTPStatus, body: Obj, text: String) {
        try await post(f, "/v1/deploy-targets/\(target)/compare", body)
    }

    private func statuses(_ body: Obj) -> [String: String] {
        Dictionary((body["files"] as? [Obj] ?? []).map { ($0["serverPath"] as? String ?? "?", $0["status"] as? String ?? "?") }, uniquingKeysWith: { a, _ in a })
    }

    // MARK: Compare

    func testCompareBuildsTheManifestFromGitHubWithTheTargetRules() async throws {
        let repo: [String: FakeGitHub.File] = [
            "public/index.html": .init("<p>a</p>\n<p>b</p>\n"), "public/changed.php": .init("neu\n"), "public/new.css": .init("x\n"),
            "public/win.bat": .init("a\r\nb\r\n"), "public/sub/deep.txt": .init("tief\n"), "public/app.log": .init("log\n"),
            "public/link": .init("index.html", mode: "120000"), "public/vendor": .init("sub", mode: "160000"), "notes.md": .init("intern\n"),
        ]
        let rules: Obj = ["excludes": ["*.log"], "mappings": [["local": "public", "remote": "htdocs"]]]
        try await sourceFixture(repo, rules: rules) { f, github, id in
            f.transport.files = [
                "htdocs/index.html": Data("<p>a</p>\r\n<p>b</p>\r\n".utf8), "htdocs/changed.php": Data("alt\n".utf8),
                "htdocs/win.bat": Data("a\nb\n".utf8), "htdocs/sub/deep.txt": Data("tief\n".utf8), "htdocs/extra.txt": Data("nur hier\n".utf8),
                "htdocs/app.log": Data("server log\n".utf8),
            ]
            let r = try await compare(f, id)
            XCTAssertEqual(r.status, .ok, r.text)
            XCTAssertEqual(r.body["ok"] as? Bool, true, r.text)
            XCTAssertEqual(statuses(r.body), ["htdocs/index.html": "same", "htdocs/win.bat": "same", "htdocs/sub/deep.txt": "same",
                                              "htdocs/changed.php": "changed", "htdocs/new.css": "new", "htdocs/extra.txt": "serverOnly"], r.text)
            let source = try XCTUnwrap(r.body["source"] as? Obj, r.text)
            XCTAssertEqual(source["repository"] as? String, "acme/site")
            XCTAssertEqual(source["ref"] as? String, "main")
            XCTAssertEqual(source["commit"] as? String, github.head("main"))
            XCTAssertEqual(source["defaultBranch"] as? String, "main")
            XCTAssertEqual(source["onDefaultBranch"] as? Bool, true)
            // The sync view names how old the repository state is (GitHub carries no date per file).
            XCTAssertEqual(source["committedAt"] as? String, ISO8601DateFormatter().string(from: github.date(github.head("main"))), r.text)

            // Read only: one token with `contents: read` for this repository, then nothing but GET; content only of differing files (secret check, FCA347CA).
            let token = try XCTUnwrap(github.requests.first)
            XCTAssertEqual(token.json["permissions"] as? [String: String], ["contents": "read"])
            XCTAssertEqual(token.json["repositories"] as? [String], ["site"])
            XCTAssertEqual(github.requests.filter { $0.method != "GET" }.count, 1, "only the token")
            XCTAssertEqual(Set(github.requests.filter { $0.url.contains("/git/blobs/") }.map { String($0.url.suffix(40)) }),
                           Set(["neu\n", "x\n"].map { FakeGitHub.blobSHA(Data($0.utf8)) }))
            XCTAssertEqual(f.transport.writes, [])
            for secret in [FakeGitHub.token, "PRIVATE KEY", Self.password] { XCTAssertFalse((r.text + f.capture.lines.joined()).contains(secret), secret) }
        }
    }

    /// Card FCA347CA: a file whose content looks like a secret never goes up, so the compare already says so (web and MCP).
    func testCompareHoldsBackFilesWhoseContentLooksLikeASecret() async throws {
        let repo: [String: FakeGitHub.File] = ["index.html": .init("<p>a</p>\n"), "config.php": .init("<?php $password = 'invented-secret-1234';\n"),
                                               "mail_settings.php": .init("<?php $smtp_password = 'invented-secret-5678';\n"),
                                               "same_config.php": .init("<?php $password = 'invented-secret-9012';\n")]
        try await sourceFixture(repo) { f, _, id in
            f.transport.files = ["mail_settings.php": Data("<?php // old\n".utf8), "same_config.php": Data("<?php $password = 'invented-secret-9012';\n".utf8)]
            let r = try await compare(f, id)
            XCTAssertEqual(r.status, .ok, r.text)
            func held(_ body: Obj) -> [String: String] {
                Dictionary((body["files"] as? [Obj] ?? []).compactMap { row in
                    (row["held"] as? String).map { (row["serverPath"] as? String ?? "?", $0) } }, uniquingKeysWith: { a, _ in a })
            }
            XCTAssertEqual(held(r.body), ["config.php": "secret_content", "mail_settings.php": "secret_content"], r.text)
            XCTAssertFalse(r.text.contains("invented-secret"))

            let token = try await f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access
            let agent = try await f.mcp(token, "compare_deploy_target", ["targetID": id])
            XCTAssertEqual(held(agent.json ?? [:]), held(r.body), agent.text)
        }
    }

    /// Card 3B419B1C: the Deploy tab locks the upload for every `requiredUploads` entry. Guarded and silenced includes and
    /// everything the target's rules (or `*.local.php`) keep out of an upload must never appear there.
    func testCompareNamesOnlyPrerequisitesAnUploadCanBring() async throws {
        let page = """
        <?php
        $url = 'https://api.example.org/list';
        if (is_file(__DIR__ . '/source.local.php')) {
            $url = (string)(include __DIR__ . '/source.local.php');
        }
        @include __DIR__ . '/banner.php';
        require __DIR__ . '/sdk/config.php';
        require __DIR__ . '/override.local.php';
        require __DIR__ . '/helper.php';
        """
        let repo: [String: FakeGitHub.File] = ["form/page.php": .init(page), "form/helper.php": .init("<?php return 1;\n")]
        try await sourceFixture(repo, rules: ["excludes": ["/form/sdk/config.php"]]) { f, _, id in
            f.transport.files = [:]
            let r = try await compare(f, id, ["inspectDependencies": true])
            XCTAssertEqual(r.status, .ok, r.text)
            let files = try XCTUnwrap(r.body["files"] as? [Obj], r.text)
            let row = try XCTUnwrap(files.first { $0["serverPath"] as? String == "form/page.php" }, r.text)
            XCTAssertEqual(row["requiredUploads"] as? [String], ["form/helper.php"], r.text)
        }
    }

    func testCompareTakesTheChosenBranchOrCommit() async throws {
        try await sourceFixture(["about.php": .init("main\n")]) { f, github, id in
            let first = github.head("main")
            let second = github.commit(on: "main", files: ["about.php": .init("main zwei\n")])
            let feature = github.commit(on: "feature/neue-seite", files: ["about.php": .init("zweig\n")])
            f.transport.files = ["about.php": Data("main\n".utf8)]

            func check(_ ref: String?, _ commit: String, _ status: String, onDefault: Bool, line: UInt = #line) async throws {
                let r = try await compare(f, id, ref.map { ["ref": $0] } ?? [:])
                XCTAssertEqual(r.body["ok"] as? Bool, true, r.text, line: line)
                XCTAssertEqual((r.body["source"] as? Obj)?["commit"] as? String, commit, r.text, line: line)
                XCTAssertEqual((r.body["source"] as? Obj)?["onDefaultBranch"] as? Bool, onDefault, r.text, line: line)
                XCTAssertEqual(statuses(r.body)["about.php"], status, r.text, line: line)
            }
            try await check(nil, second, "changed", onDefault: true)
            try await check("feature/neue-seite", feature, "changed", onDefault: false)
            try await check(first, first, "same", onDefault: true)
            try await check(first.uppercased(), first, "same", onDefault: true)
            try await check(String(first.prefix(10)), first, "same", onDefault: true)
            try await check(feature, feature, "changed", onDefault: false)
        }
    }

    func testCompareSaysWhyGitHubCannotBeRead() async throws {
        try await sourceFixture(["about.php": .init("alt\n")]) { f, github, id in
            f.transport.files = ["about.php": Data("alt\n".utf8)]
            func refused(_ body: Obj, _ code: String, line: UInt = #line) async throws {
                let r = try await compare(f, id, body)
                XCTAssertEqual(r.status, .ok, r.text, line: line)
                XCTAssertEqual(r.body["ok"] as? Bool, false, r.text, line: line)
                XCTAssertEqual(r.body["code"] as? String, code, r.text, line: line)
                XCTAssertNil(r.body["files"], r.text, line: line)
            }
            try await refused(["ref": "gibt-es-nicht"], "deploy_github_branch_missing")
            try await refused(["ref": String(repeating: "a", count: 40)], "deploy_github_commit_missing")
            // A commit GitHub knows (for example from a fork) that is on no branch of this repository.
            let foreign = github.orphan(files: ["about.php": .init("fremd\n")])
            try await refused(["ref": foreign], "deploy_github_commit_foreign")

            let before = github.requests.count
            for bad in ["../main", "a/./b", "a//b", "-x", "/main", "main/", "x.lock", "a b", "a\nb", "a\\b", "a~1", "a^", "a:b", "a?b", "a*", "a[0]",
                        ".hidden", "x@{1}", String(repeating: "a", count: 256)] {
                try await refused(["ref": bad], "deploy_github_ref_invalid")
            }
            XCTAssertEqual(github.requests.count, before, "an invalid name never reaches GitHub")

            try await refused(["repository": "acme/other"], "deploy_github_repository_not_allowed")
            f.app.githubApp = sourceSetup(f.projectID, repositories: ["acme/site", "acme/second"])
            try await refused([:], "deploy_github_repository_required")
            f.app.githubApp = sourceSetup(UUID().uuidString)
            try await refused([:], "deploy_github_repository_not_allowed")
            f.app.githubApp = GitHubAppSetup.fromEnvironment { _ in nil }
            try await refused([:], "deploy_github_not_configured")
            f.app.githubApp = GitHubAppSetup.fromEnvironment { ["GITHUB_APP_ID": "1"][$0] }
            try await refused([:], "deploy_github_config_invalid")
            f.app.githubApp = sourceSetup(f.projectID)
            github.truncatesTrees = true
            try await refused([:], "deploy_github_repository_too_large")
            XCTAssertTrue(f.transport.connections.isEmpty, "the server is not asked while the repository cannot be read")

            // Either a manifest or a GitHub state, never both.
            let both = try await compare(f, id, ["files": [], "ref": "main"])
            XCTAssertEqual(both.status, .badRequest, both.text)
            XCTAssertEqual(both.body["reason"] as? String, "deploy_source_ambiguous", both.text)
        }
    }

    func testGitHubInfoOfATargetListsRepositoriesAndBranches() async throws {
        try await sourceFixture(["about.php": .init("alt\n")]) { f, github, id in
            _ = github.commit(on: "feature/x", files: ["b.txt": .init("b\n")])
            let ok = try await f.test.json(.GET, "/v1/deploy-targets/\(id)/github", token: f.session)
            XCTAssertEqual(ok.status, .ok, "\(ok.body ?? [:])")
            XCTAssertEqual(ok.body?["ok"] as? Bool, true, "\(ok.body ?? [:])")
            XCTAssertEqual(ok.body?["repositories"] as? [String], ["acme/site"])
            XCTAssertEqual(ok.body?["repository"] as? String, "acme/site")
            XCTAssertEqual(ok.body?["defaultBranch"] as? String, "main")
            XCTAssertEqual(ok.body?["branches"] as? [String], ["main", "feature/x"], "the default branch comes first")
            XCTAssertEqual(github.requests.first?.json["permissions"] as? [String: String], ["contents": "read"])
            XCTAssertTrue(f.transport.connections.isEmpty)

            // Several repositories: all are named, the chosen one (default: the first) is read.
            f.app.githubApp = sourceSetup(f.projectID, repositories: ["acme/site", "acme/second"])
            let several = try await f.test.json(.GET, "/v1/deploy-targets/\(id)/github", token: f.session)
            XCTAssertEqual(several.body?["repositories"] as? [String], ["acme/site", "acme/second"], "\(several.body ?? [:])")
            XCTAssertEqual(several.body?["repository"] as? String, "acme/site")
            let foreign = try await f.test.json(.GET, "/v1/deploy-targets/\(id)/github?repository=acme/other", token: f.session)
            XCTAssertEqual(foreign.body?["code"] as? String, "deploy_github_repository_not_allowed", "\(foreign.body ?? [:])")

            f.app.githubApp = GitHubAppSetup.fromEnvironment { _ in nil }
            let off = try await f.test.json(.GET, "/v1/deploy-targets/\(id)/github", token: f.session)
            XCTAssertEqual(off.body?["ok"] as? Bool, false)
            XCTAssertEqual(off.body?["code"] as? String, "deploy_github_not_configured", "\(off.body ?? [:])")

            // Persons only, and nothing for somebody without rights on the project.
            let token = try await f.mcpToken()
            let agent = try await f.test.json(.GET, "/v1/deploy-targets/\(id)/github", token: token)
            XCTAssertEqual(agent.status, .unauthorized)
        }
    }

    func testMCPCompareWithoutFilesReadsGitHub() async throws {
        try await sourceFixture(["about.php": .init("alt\n")]) { f, github, id in
            f.transport.files = ["about.php": Data("neu\n".utf8)]
            let token = try await f.mcpToken()
            let r = try await f.mcp(token, "compare_deploy_target", ["targetID": id])
            XCTAssertFalse(r.isError, r.text)
            XCTAssertEqual((r.json?["source"] as? Obj)?["commit"] as? String, github.head("main"), r.text)
            XCTAssertEqual((r.json?["summary"] as? Obj)?["changed"] as? Int, 1, r.text)
            let branch = try await f.mcp(token, "compare_deploy_target", ["targetID": id, "ref": "weg"])
            XCTAssertEqual(branch.json?["code"] as? String, "deploy_github_branch_missing", branch.text)

            // The schema no longer asks for a manifest.
            let tools = try await f.o.rpc("tools/list", access: token)
            let list = (tools.body?["result"] as? Obj)?["tools"] as? [Obj] ?? []
            let schema = try XCTUnwrap(list.first { $0["name"] as? String == "compare_deploy_target" }?["inputSchema"] as? Obj)
            XCTAssertEqual(schema["required"] as? [String], ["targetID"])
            let properties = try XCTUnwrap(schema["properties"] as? Obj)
            for name in ["files", "ref", "repository"] { XCTAssertNotNil(properties[name], name) }
        }
    }

    // MARK: Pull, pull request and upload plan on the checked commit

    func testPullFromGitHubUsesTheCheckedCommit() async throws {
        try await sourceFixture(["about.php": .init("alt\n"), "win.bat": .init("a\r\nb\r\n"), "same.txt": .init("bleibt\n")]) { f, github, id in
            let checked = github.head("main")
            _ = github.commit(on: "main", files: ["same.txt": .init("inzwischen anders\n")])
            f.transport.files = ["about.php": Data("server\r\n".utf8), "win.bat": Data("a\nc\n".utf8), "same.txt": Data("bleibt\n".utf8)]
            let r = try await post(f, "/v1/deploy-targets/\(id)/pull", ["baseCommit": checked])
            XCTAssertEqual(r.body["ok"] as? Bool, true, r.text)
            XCTAssertEqual(r.body["baseCommit"] as? String, checked, r.text)
            XCTAssertEqual(r.body["repository"] as? String, "acme/site", r.text)
            let files = Dictionary((r.body["files"] as? [Obj] ?? []).map { ($0["path"] as? String ?? "?", $0["content"] as? String ?? "?") }, uniquingKeysWith: { a, _ in a })
            // `same.txt` equals the checked commit; a file with CRLF in the repository keeps CRLF.
            XCTAssertEqual(files, ["about.php": "server\n", "win.bat": "a\r\nc\r\n"], r.text)

            // Without a commit: the head of the default branch, and the answer names it.
            let head = try await post(f, "/v1/deploy-targets/\(id)/pull", [:])
            XCTAssertEqual(head.body["baseCommit"] as? String, github.head("main"), head.text)
            XCTAssertEqual((head.body["files"] as? [Obj] ?? []).compactMap { $0["path"] as? String }, ["about.php", "same.txt", "win.bat"], head.text)

            // MCP the same way.
            let token = try await f.mcpToken()
            let agent = try await f.mcp(token, "pull_server_changes", ["targetID": id, "baseCommit": checked])
            XCTAssertEqual(agent.json?["baseCommit"] as? String, checked, agent.text)
            XCTAssertTrue(github.requests.filter { $0.url.hasSuffix("/access_tokens") }.allSatisfy { $0.json["permissions"] as? [String: String] == ["contents": "read"] })
        }
    }

    func testPublishFromGitHubUsesTheCheckedCommit() async throws {
        try await sourceFixture(["about.php": .init("alt\n"), "win.bat": .init("a\r\nb\r\n"), "same.txt": .init("bleibt\n")]) { f, github, id in
            let checked = github.head("main")
            let later = github.commit(on: "main", files: ["same.txt": .init("inzwischen anders\n")])
            f.transport.files = ["about.php": Data("server\n".utf8), "win.bat": Data("a\nc\n".utf8), "same.txt": Data("bleibt\n".utf8)]
            let r = try await post(f, "/v1/deploy-targets/\(id)/pull-request", ["baseCommit": checked])
            XCTAssertEqual(r.body["ok"] as? Bool, true, r.text)
            XCTAssertEqual(r.body["baseCommit"] as? String, checked)
            let commit = try XCTUnwrap(r.body["commit"] as? String)
            XCTAssertEqual(github.parents(commit), [checked])
            let branch = try XCTUnwrap(r.body["branch"] as? String)
            XCTAssertEqual(github.files(branch), ["about.php": .init("server\n"), "win.bat": .init("a\r\nc\r\n"), "same.txt": .init("bleibt\n")])
            XCTAssertEqual(github.head("main"), later)

            let head = try await post(f, "/v1/deploy-targets/\(id)/pull-request", [:])
            XCTAssertEqual(head.body["baseCommit"] as? String, later, head.text)

            // A pull request always goes to the default branch: a commit that only a feature branch holds is refused.
            let feature = github.commit(on: "feature/x", files: ["about.php": .init("zweig\n")])
            let refused = try await post(f, "/v1/deploy-targets/\(id)/pull-request", ["baseCommit": feature])
            XCTAssertEqual(refused.body["code"] as? String, "deploy_github_base_unknown", refused.text)

            let token = try await f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access
            // Card D784060E: this server state already lies in the open pull request #2; the agent is told so instead of a duplicate.
            let duplicate = try await f.mcp(token, "open_server_changes_pr", ["targetID": id, "baseCommit": checked])
            XCTAssertEqual(duplicate.json?["code"] as? String, "deploy_pull_already_open", duplicate.text)
            XCTAssertEqual((duplicate.json?["pullRequest"] as? [String: Any])?["number"] as? Int, 2, duplicate.text)
            github.close(1); github.close(2)
            let agent = try await f.mcp(token, "open_server_changes_pr", ["targetID": id, "baseCommit": checked])
            XCTAssertEqual(agent.json?["ok"] as? Bool, true, agent.text)
            XCTAssertEqual(agent.json?["baseCommit"] as? String, checked, agent.text)
        }
    }

    func testUploadPlanFromGitHubUsesTheCheckedCommitAndFetchesOnlyWhatItUploads() async throws {
        let repo: [String: FakeGitHub.File] = ["index.html": .init("<p>a</p>\n"), "neu.css": .init("body{}\n"), "same.txt": .init("bleibt\n"),
                                               ".env": .init("T=env-GEHEIM\n"), "config.php": .init("<?php $password = 'sehr-geheim-1234';\n")]
        try await sourceFixture(repo) { f, github, id in
            let checked = github.head("main")
            _ = github.commit(on: "main", files: ["neu.css": .init("body{color:red}\n")])
            f.transport.files = ["same.txt": Data("bleibt\r\n".utf8)]

            let r = try await post(f, "/v1/deploy-targets/\(id)/plans", ["ref": checked])
            XCTAssertEqual(r.body["ok"] as? Bool, true, r.text)
            let plan = try XCTUnwrap(r.body["plan"] as? Obj, r.text)
            XCTAssertEqual(plan["ref"] as? String, checked, r.text)
            XCTAssertEqual((plan["files"] as? [Obj] ?? []).compactMap { $0["serverPath"] as? String }, ["index.html", "neu.css"], r.text)
            XCTAssertEqual((plan["summary"] as? Obj)?["unchanged"] as? Int, 1, r.text)
            let reasons = Dictionary((plan["findings"] as? [Obj] ?? []).map { ($0["path"] as? String ?? "?", $0["reason"] as? String ?? "?") }, uniquingKeysWith: { a, _ in a })
            XCTAssertEqual(reasons[".env"], "secret_name", r.text)
            XCTAssertEqual(reasons["config.php"], "secret_content", r.text)
            // Content comes from GitHub only for files the plan may upload: never the unchanged one, never a secret name.
            let fetched = github.requests.filter { $0.url.contains("/git/blobs/") }.map { String($0.url.suffix(40)) }
            XCTAssertEqual(Set(fetched), Set(["<p>a</p>\n", "body{}\n", "<?php $password = 'sehr-geheim-1234';\n"].map { FakeGitHub.blobSHA(Data($0.utf8)) }))
            XCTAssertFalse(r.text.contains("sehr-geheim-1234"))

            // The approved run writes exactly the state of the checked commit.
            let planID = try XCTUnwrap(plan["id"] as? String)
            _ = try await post(f, "/v1/deploy-plans/\(planID)/request", [:])
            let done = try await post(f, "/v1/deploy-plans/\(planID)/approve", ["overrideDrift": false])
            XCTAssertEqual(done.body["state"] as? String, "succeeded", done.text)
            XCTAssertEqual(f.transport.files["neu.css"], Data("body{}\n".utf8))
            XCTAssertEqual(f.transport.files["index.html"], Data("<p>a</p>\n".utf8))
            XCTAssertNil(f.transport.files["config.php"])

            // MCP: a branch name; the plan carries the commit it resolved to.
            let token = try await f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access
            let agent = try await f.mcp(token, "plan_deploy", ["targetID": id, "ref": "main"])
            XCTAssertEqual((agent.json?["plan"] as? Obj)?["ref"] as? String, github.head("main"), agent.text)
            let missing = try await f.mcp(token, "plan_deploy", ["targetID": id, "ref": "weg"])
            XCTAssertEqual(missing.json?["code"] as? String, "deploy_github_branch_missing", missing.text)
        }
    }

    /// Card 2A06456E: the first upload over a server PhpStorm filled. A differing file older than the commit is the old state and
    /// goes up without a lock; one changed after the commit locks with its date, and one click overwrites it.
    func testFirstUploadFromGitHubLocksOnlyWhatTheServerChangedAfterTheCommit() async throws {
        let repo: [String: FakeGitHub.File] = ["index.php": .init("<?php echo 'neu';\n"), "kontakt.php": .init("<?php echo 'neu';\n")]
        try await sourceFixture(repo) { f, github, id in
            let committed = github.date(github.head("main"))
            f.transport.files = ["index.php": Data("<?php echo 'alt';\n".utf8), "kontakt.php": Data("<?php echo 'auf dem Server';\n".utf8)]
            // Without dates from the server every unknown differing file locks as before.
            let undated = try await post(f, "/v1/deploy-targets/\(id)/plans", [:])
            XCTAssertEqual(((undated.body["plan"] as? Obj)?["blockers"] as? [Obj])?.compactMap { $0["reason"] as? String },
                           ["unknown_server_state", "unknown_server_state"], undated.text)

            f.transport.modified = ["index.php": committed.addingTimeInterval(-86_400), "kontakt.php": committed.addingTimeInterval(120)]
            let r = try await post(f, "/v1/deploy-targets/\(id)/plans", [:])
            let plan = try XCTUnwrap(r.body["plan"] as? Obj, r.text)
            let reasons = Dictionary(uniqueKeysWithValues: (plan["files"] as? [Obj] ?? []).map { ($0["serverPath"] as? String ?? "?", $0["reason"] as? String ?? "?") })
            XCTAssertEqual(reasons, ["index.php": "older", "kontakt.php": "drift"], r.text)
            let blockers = plan["blockers"] as? [Obj] ?? []
            XCTAssertEqual(blockers.map { $0["serverPath"] as? String }, ["kontakt.php"], r.text)
            XCTAssertEqual(blockers.first?["reason"] as? String, "server_newer", r.text)
            XCTAssertEqual(blockers.first?["serverModified"] as? String, ISO8601DateFormatter().string(from: committed.addingTimeInterval(120)), r.text)

            // "Ist mein alter Stand, überschreiben": the same override as for any change on the server.
            let planID = try XCTUnwrap(plan["id"] as? String)
            _ = try await post(f, "/v1/deploy-plans/\(planID)/request", [:])
            let done = try await post(f, "/v1/deploy-plans/\(planID)/approve", ["overrideDrift": true])
            XCTAssertEqual(done.body["state"] as? String, "succeeded", done.text)
            XCTAssertEqual(f.transport.files["kontakt.php"], Data("<?php echo 'neu';\n".utf8))

        }
    }

    /// Card FCA347CA: a later commit (a merge) does not make a newer server file old. "older" only when the content is in the
    /// file's history or the server file is older than the last commit of that very file; otherwise it is a conflict.
    func testAServerFileChangedAfterItsOwnLastCommitStaysAConflictAfterLaterCommits() async throws {
        let repo: [String: FakeGitHub.File] = ["newer.php": .init("repo\n"), "old.php": .init("repo\n"), "history.php": .init("first\n")]
        try await sourceFixture(repo) { f, github, id in
            let first = github.date(github.head("main"))
            _ = github.commit(on: "main", files: ["history.php": .init("second\n")])
            f.transport.files = ["newer.php": Data("edited on the server\n".utf8), "old.php": Data("left over\n".utf8),
                                 "history.php": Data("first\n".utf8)]
            f.transport.modified = ["newer.php": first.addingTimeInterval(600), "old.php": first.addingTimeInterval(-600),
                                    "history.php": first.addingTimeInterval(7_200)]
            let expected = ["newer.php": "conflict", "old.php": "older", "history.php": "older"]
            func states(_ body: Obj) -> [String: String] {
                Dictionary((body["files"] as? [Obj] ?? []).map { ($0["serverPath"] as? String ?? "?", $0["uploadState"] as? String ?? "?") },
                           uniquingKeysWith: { a, _ in a })
            }
            let r = try await compare(f, id)
            XCTAssertEqual(states(r.body), expected, r.text)
            let token = try await f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access
            let agent = try await f.mcp(token, "compare_deploy_target", ["targetID": id])
            XCTAssertEqual(states(agent.json ?? [:]), expected, agent.text)

            let planned = try await post(f, "/v1/deploy-targets/\(id)/plans", [:])
            let plan = try XCTUnwrap(planned.body["plan"] as? Obj, planned.text)
            XCTAssertEqual((plan["blockers"] as? [Obj] ?? []).map { "\($0["serverPath"] as? String ?? "?") \($0["reason"] as? String ?? "?")" },
                           ["newer.php server_newer"], planned.text)
        }
    }

    /// Card EABB035C: the diff of one file in the sync view, repo (GitHub) against server, with the line endings of each side.
    func testDiffShowsRepoAndServerTextOfOneFile() async throws {
        let repo: [String: FakeGitHub.File] = ["index.php": .init("a\nb\nc\n"), "neu.txt": .init("neu\n"), "bild.png": .init(data: Data([0x89, 0x50, 0x00, 0x01])),
                                               "config.php": .init("<?php $password = 'sehr-geheim-1234';\n")]
        try await sourceFixture(repo, rules: ["excludes": ["/intern"]]) { f, _, id in
            f.transport.files = ["index.php": Data("a\r\nB\r\nc\r\n".utf8), "nur-server.txt": Data("x\n".utf8), "bild.png": Data([0x89, 0x50, 0x00, 0x02]),
                                 "intern/notiz.txt": Data("n\n".utf8)]
            let d = try await post(f, "/v1/deploy-targets/\(id)/diff", ["serverPath": "index.php"])
            XCTAssertEqual(d.body["ok"] as? Bool, true, d.text)
            XCTAssertEqual(d.body["repoText"] as? String, "a\nb\nc\n")
            XCTAssertEqual(d.body["serverText"] as? String, "a\r\nB\r\nc\r\n")
            XCTAssertEqual(d.body["repoEol"] as? String, "lf")
            XCTAssertEqual(d.body["serverEol"] as? String, "crlf")
            XCTAssertEqual((d.body["source"] as? Obj)?["ref"] as? String, "main", d.text)

            let onlyServer = try await post(f, "/v1/deploy-targets/\(id)/diff", ["serverPath": "nur-server.txt"])
            XCTAssertEqual(onlyServer.body["serverText"] as? String, "x\n", onlyServer.text)
            XCTAssertNil(onlyServer.body["repoText"])
            let onlyRepo = try await post(f, "/v1/deploy-targets/\(id)/diff", ["serverPath": "neu.txt"])
            XCTAssertEqual(onlyRepo.body["repoText"] as? String, "neu\n", onlyRepo.text)
            XCTAssertNil(onlyRepo.body["serverText"])
            let binary = try await post(f, "/v1/deploy-targets/\(id)/diff", ["serverPath": "bild.png"])
            XCTAssertEqual(binary.body["binary"] as? Bool, true, binary.text)
            XCTAssertNil(binary.body["repoText"])

            // Never shown: secrets (by name or content), excluded files, and paths outside the target.
            for path in ["config.php", "intern/notiz.txt", "../x", "fehlt.txt"] {
                let r = try await post(f, "/v1/deploy-targets/\(id)/diff", ["serverPath": path])
                XCTAssertEqual(r.body["ok"] as? Bool, false, "\(path): \(r.text)")
                XCTAssertFalse(r.text.contains("sehr-geheim"), r.text)
            }
        }
    }

    func testUploadPlanFromGitHubChecksTheLimitsBeforeFetching() async throws {
        let big = FakeGitHub.File(data: Data(repeating: 0x61, count: 9 * 1024 * 1024))
        try await sourceFixture(["gross.bin": big, "klein.txt": .init("k\n")]) { f, github, id in
            f.transport.files = [:]
            let r = try await post(f, "/v1/deploy-targets/\(id)/plans", [:])
            XCTAssertEqual(r.body["reason"] as? String ?? r.body["code"] as? String, "deploy_plan_too_large", r.text)
            XCTAssertFalse(github.requests.contains { $0.url.contains("/git/blobs/") }, "nothing is fetched for a plan that cannot fit")
        }
    }

    // MARK: Review findings

    func testHugeSizesInAManifestAreRefused() async throws {
        try await sourceFixture(["a.txt": .init("a\n")]) { f, _, id in
            f.transport.files = ["a.txt": Data("server\n".utf8)]
            let files: [Obj] = [["path": "a.txt", "size": Int.max, "sha256": String(repeating: "0", count: 64)]]
            for path in ["compare", "pull", "plans"] {
                let r = try await post(f, "/v1/deploy-targets/\(id)/\(path)", ["files": files])
                XCTAssertEqual(r.status, .badRequest, "\(path) \(r.text)")
                XCTAssertEqual(r.body["reason"] as? String, "deploy_manifest_invalid", "\(path) \(r.text)")
            }
        }
    }

    func testPullFromGitHubAsksForABoundedNumberOfFiles() async throws {
        let names = (0..<501).map { String(format: "f%03d.txt", $0) }
        let repo = Dictionary(uniqueKeysWithValues: names.map { ($0, FakeGitHub.File("repo \($0)\n")) })
        try await sourceFixture(repo) { f, github, id in
            f.transport.files = Dictionary(uniqueKeysWithValues: names.map { ($0, Data("x\n".utf8)) })
            let r = try await post(f, "/v1/deploy-targets/\(id)/pull", [:])
            XCTAssertEqual((r.body["files"] as? [Obj])?.count, 500, String(r.text.prefix(500)))
            XCTAssertEqual(r.body["remaining"] as? [String], ["f500.txt"])
            XCTAssertEqual(github.requests.filter { $0.url.contains("/git/blobs/") }.count, 500)
        }
    }

    func testPullFromGitHubDownloadsABoundedAmountOfTheRepository() async throws {
        let names = (0..<10).map { "gross\($0).txt" }
        let repo = Dictionary(uniqueKeysWithValues: names.enumerated().map { i, n in
            (n, FakeGitHub.File(data: Data(repeating: 0x61 + UInt8(i), count: 7 * 1024 * 1024))) })
        try await sourceFixture(repo) { f, github, id in
            f.transport.files = Dictionary(uniqueKeysWithValues: names.map { ($0, Data("klein\n".utf8)) })
            let r = try await post(f, "/v1/deploy-targets/\(id)/pull", [:])
            XCTAssertEqual((r.body["files"] as? [Obj])?.count, 9, String(r.text.prefix(500)))
            XCTAssertEqual(r.body["remaining"] as? [String], ["gross9.txt"])
            XCTAssertEqual(github.requests.filter { $0.url.contains("/git/blobs/") }.count, 9)
        }
    }

    /// The person who approves sees where the files come from; a state named by the caller is not passed off as one from GitHub.
    func testAPlanSaysWhereItsStateComesFrom() async throws {
        try await sourceFixture(["index.html": .init("<p>a</p>\n")]) { f, github, id in
            f.transport.files = [:]
            let feature = github.commit(on: "feature/x", files: ["index.html": .init("<p>zweig</p>\n")])
            let made = try await post(f, "/v1/deploy-targets/\(id)/plans", ["ref": "feature/x"])
            let plan = try XCTUnwrap(made.body["plan"] as? Obj, made.text)
            func check(_ source: Obj?, _ text: String) {
                XCTAssertEqual(source?["repository"] as? String, "acme/site", text)
                XCTAssertEqual(source?["ref"] as? String, "feature/x", text)
                XCTAssertEqual(source?["commit"] as? String, feature, text)
                XCTAssertEqual(source?["defaultBranch"] as? String, "main", text)
                XCTAssertEqual(source?["onDefaultBranch"] as? Bool, false, text)
            }
            check(plan["source"] as? Obj, made.text)
            let again = try await f.test.json(.GET, "/v1/deploy-plans/\(try XCTUnwrap(plan["id"] as? String))", token: f.session)
            check(again.body?["source"] as? Obj, "\(again.body ?? [:])")

            let content = Data("<p>anders</p>\n".utf8)
            let files: [Obj] = [["path": "index.html", "size": content.count, "sha256": DeployService.sha256(content),
                                 "content": content.base64EncodedString()]]
            let own = try await post(f, "/v1/deploy-targets/\(id)/plans", ["files": files, "ref": github.head("main")])
            let ownPlan = try XCTUnwrap(own.body["plan"] as? Obj, own.text)
            XCTAssertEqual(ownPlan["ref"] as? String, github.head("main"), own.text)
            XCTAssertNil(ownPlan["source"], own.text)
        }
    }

    func testAChangedBlobFromGitHubIsRefused() async throws {
        try await sourceFixture(["index.html": .init("<p>a</p>\n")]) { f, github, id in
            f.transport.files = [:]
            github.corruptsBlobs = true
            let r = try await post(f, "/v1/deploy-targets/\(id)/plans", [:])
            XCTAssertEqual(r.body["code"] as? String, "deploy_github_failed", r.text)
            XCTAssertEqual(f.transport.writes, [])
        }
    }
}
