import _CryptoExtras
import Fluent
import Foundation
import XCTVapor
@testable import TodoKit

/// Card 6D52838B (Lino 5.12.): one proposal per target and no lock for what the repository already knows.
/// - A new plan supersedes the older planned ones of the same target (card 378144D4), a new request also the older
///   requested ones (`superseded`, `supersededBy`).
/// - A server file whose content is a version from the git history of the uploaded commit is no change on the server
///   (ancestor, or pulled and merged); only content found nowhere in that history locks.
extension DeployTargetTests {
    private static let historyKey = try! _RSA.Signing.PrivateKey(keySize: .bits2048)

    private func proposalCall(_ f: Fixture, _ method: HTTPMethod, _ path: String, _ body: Obj? = nil) async throws
        -> (status: HTTPStatus, body: Obj, text: String) {
        let r = try await f.test.json(method, path, body, token: f.session)
        let out = r.body ?? [:]
        return (r.status, out, String(decoding: try JSONSerialization.data(withJSONObject: out), as: UTF8.self))
    }

    private func proposal(_ f: Fixture, _ target: String, _ body: Obj, line: UInt = #line) async throws -> Obj {
        let r = try await proposalCall(f, .POST, "/v1/deploy-targets/\(target)/plans", body)
        XCTAssertEqual(r.body["ok"] as? Bool, true, r.text, line: line)
        return try XCTUnwrap(r.body["plan"] as? Obj, r.text, line: line)
    }

    private func states(_ f: Fixture, _ target: String) async throws -> [String: (state: String, by: String?)] {
        let list = try await proposalCall(f, .GET, "/v1/deploy-targets/\(target)/plans")
        return Dictionary(uniqueKeysWithValues: (list.body["items"] as? [Obj] ?? []).map {
            ($0["id"] as? String ?? "?", ($0["state"] as? String ?? "?", $0["supersededBy"] as? String))
        })
    }

    /// Card 378144D4: a new plan replaces the older plans of the target that are only planned; a requested one stays.
    func testANewPlanSupersedesTheOlderPlannedOnesAndKeepsTheRequestedOne() async throws {
        try await fixture { f in
            let madeTarget = try await f.created(["protocol": "ftps", "port": 21])
            let madeOther = try await f.created(["protocol": "ftps", "port": 21, "name": "Zweites Ziel"])
            let t = try XCTUnwrap(madeTarget["id"] as? String)
            let other = try XCTUnwrap(madeOther["id"] as? String)
            let files: Obj = ["files": [Self.upload("index.php", "v1\n")]]
            let first = try await proposal(f, t, files)["id"] as! String
            let elsewhere = try await proposal(f, other, files)["id"] as! String
            let second = try await proposal(f, t, ["files": [Self.upload("index.php", "v2\n")]])["id"] as! String

            var now = try await states(f, t)
            XCTAssertEqual(now[first]?.state, "superseded")
            XCTAssertEqual(now[first]?.by, second)
            XCTAssertEqual(now[second]?.state, "planned")
            var otherStates = try await states(f, other)
            XCTAssertEqual(otherStates[elsewhere]?.state, "planned", "another target is untouched")

            // A superseded proposal is closed: no request or approval, its content is gone, rejecting changes nothing.
            for path in ["request", "approve"] {
                let refused = try await proposalCall(f, .POST, "/v1/deploy-plans/\(first)/\(path)", ["overrideDrift": false])
                XCTAssertEqual(refused.status, .conflict, refused.text)
                XCTAssertEqual(refused.body["reason"] as? String, "deploy_plan_superseded", refused.text)
            }
            let reject = try await proposalCall(f, .POST, "/v1/deploy-plans/\(first)/reject", [:])
            XCTAssertEqual(reject.body["state"] as? String, "superseded", reject.text)
            let blobs = try await DeployBlob.query(on: f.app.db).filter(\.$planID == UUID(uuidString: first)!).count()
            XCTAssertEqual(blobs, 0)

            // A waiting request is not displaced by planning, only by the next request.
            _ = try await proposalCall(f, .POST, "/v1/deploy-plans/\(second)/request", [:])
            let third = try await proposal(f, t, files)["id"] as! String
            let fourth = try await proposal(f, t, files)["id"] as! String
            now = try await states(f, t)
            XCTAssertEqual(now[second]?.state, "requested", "a probe plan leaves the waiting proposal alone")
            XCTAssertEqual(now[third]?.state, "superseded")
            XCTAssertEqual(now[third]?.by, fourth)
            XCTAssertEqual(now[fourth]?.state, "planned")
            let requested = try await proposalCall(f, .POST, "/v1/deploy-plans/\(fourth)/request", [:])
            XCTAssertEqual(requested.body["replaced"] as? [String], [second], requested.text)
            // Asking again for the same proposal replaces nothing more.
            let again = try await proposalCall(f, .POST, "/v1/deploy-plans/\(fourth)/request", [:])
            XCTAssertEqual(again.body["state"] as? String, "requested", again.text)
            XCTAssertNil(again.body["replaced"], again.text)
            XCTAssertEqual(f.transport.writes, [])

            // The same rule for agents: plan_deploy replaces the planned one, request_deploy the requested one.
            let token = try await f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access
            func agentPlan(_ content: String) async throws -> String {
                let made = try await f.mcp(token, "plan_deploy", ["targetID": t, "ref": "abc123", "files": [Self.upload("index.php", content)]])
                return try XCTUnwrap((made.json?["plan"] as? Obj)?["id"] as? String, made.text)
            }
            let early = try await agentPlan("v3\n")
            let late = try await agentPlan("v4\n")
            let gone = try await f.mcp(token, "get_deploy", ["planID": early])
            XCTAssertEqual(gone.json?["state"] as? String, "superseded", gone.text)
            XCTAssertEqual(gone.json?["supersededBy"] as? String, late, gone.text)
            now = try await states(f, t)
            XCTAssertEqual(now[fourth]?.state, "requested")
            let asked = try await f.mcp(token, "request_deploy", ["planID": late])
            XCTAssertEqual(asked.json?["replaced"] as? [String], [fourth], asked.text)
            let old = try await f.mcp(token, "get_deploy", ["planID": fourth])
            XCTAssertEqual(old.json?["supersededBy"] as? String, late, old.text)
            otherStates = try await states(f, other)
            XCTAssertEqual(otherStates[elsewhere]?.state, "planned")
            let tools = try await f.o.rpc("tools/list", [:], access: token)
            let offered = (tools.body?["result"] as? Obj)?["tools"] as? [Obj] ?? []
            for name in ["plan_deploy", "request_deploy"] {
                let tool = offered.first { $0["name"] as? String == name }
                XCTAssertTrue((tool?["description"] as? String ?? "").contains("superseded"), "\(name) tells the agent")
            }
        }
    }

    // MARK: Git history instead of the last upload

    private func historyFixture(_ files: [String: String], _ run: (Fixture, FakeGitHub, String) async throws -> Void) async throws {
        try await fixture { f in
            let github = FakeGitHub(publicKey: Self.historyKey.publicKey, files: files.mapValues { FakeGitHub.File($0) })
            let env = ["GITHUB_APP_ID": "424242", "GITHUB_APP_INSTALLATION_ID": "777", "GITHUB_APP_PRIVATE_KEY": Self.historyKey.pemRepresentation,
                       "GITHUB_APP_REPOSITORIES": "\(f.projectID)=acme/site"]
            f.app.githubApp = GitHubAppSetup.fromEnvironment { env[$0] }
            f.app.githubTransport = github
            let made = try await f.created(["protocol": "ftps", "port": 21])
            try await run(f, github, try XCTUnwrap(made["id"] as? String))
        }
    }

    private func blockers(_ plan: Obj) -> [String: String] {
        Dictionary((plan["blockers"] as? [Obj] ?? []).map { ($0["serverPath"] as? String ?? "?", $0["reason"] as? String ?? "?") }, uniquingKeysWith: { a, _ in a })
    }

    private func uploadStates(_ f: Fixture, _ target: String) async throws -> [String: String] {
        let r = try await proposalCall(f, .POST, "/v1/deploy-targets/\(target)/compare", [:])
        return Dictionary((r.body["files"] as? [Obj] ?? []).map { ($0["serverPath"] as? String ?? "?", $0["uploadState"] as? String ?? "-") }, uniquingKeysWith: { a, _ in a })
    }

    /// Uploads main and approves it: Todolino then knows the server state.
    private func uploadMain(_ f: Fixture, _ target: String, override: Bool = false) async throws {
        let plan = try await proposal(f, target, [:])
        let id = try XCTUnwrap(plan["id"] as? String)
        _ = try await proposalCall(f, .POST, "/v1/deploy-plans/\(id)/request", [:])
        let done = try await proposalCall(f, .POST, "/v1/deploy-plans/\(id)/approve", ["overrideDrift": override])
        XCTAssertEqual(done.body["state"] as? String, "succeeded", done.text)
    }

    /// (a) The server holds an older version from the history of main: after a known upload (once `server_changed`) and on a
    /// first upload (once `unknown_server_state`). Neither locks; the plan replaces the old state.
    func testServerContentThatIsAnAncestorInTheHistoryDoesNotLock() async throws {
        try await historyFixture(["index.php": "v1\n", "kontakt.php": "k1\n"]) { f, github, t in
            _ = github.commit(on: "main", files: ["index.php": .init("v2\n")])
            f.transport.files = [:]
            try await uploadMain(f, t)
            _ = github.commit(on: "main", files: ["index.php": .init("v3\n"), "kontakt.php": .init("k2\n")])
            // Somebody puts the version of the first commit back on the server (PhpStorm with an old checkout).
            f.transport.files["index.php"] = Data("v1\n".utf8)
            let plan = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(plan), [:], "\(plan)")
            XCTAssertEqual((plan["files"] as? [Obj] ?? []).first { $0["serverPath"] as? String == "index.php" }?["reason"] as? String, "older")
            let compared = try await uploadStates(f, t)
            XCTAssertEqual(compared["index.php"], "older")

            // A CRLF copy of a version in the history is that version too.
            f.transport.files["index.php"] = Data("v1\r\n".utf8)
            let crlf = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(crlf), [:])
        }
        try await historyFixture(["index.php": "v1\n"]) { f, github, t in
            _ = github.commit(on: "main", files: ["index.php": .init("v2\n")])
            f.transport.files = ["index.php": Data("v1\n".utf8)]   // first upload, the server holds the first commit
            let first = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(first), [:])
        }
    }

    /// (b) Content found nowhere in the history still locks, as before.
    func testForeignServerContentStillLocks() async throws {
        try await historyFixture(["index.php": "v1\n"]) { f, github, t in
            f.transport.files = [:]
            try await uploadMain(f, t)
            _ = github.commit(on: "main", files: ["index.php": .init("v2\n")])
            f.transport.files["index.php"] = Data("Designer\n".utf8)
            let locked = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(locked), ["index.php": "server_changed"])
            let compared = try await uploadStates(f, t)
            XCTAssertEqual(compared["index.php"], "conflict")
        }
    }

    /// (d) Abnahme R2 (B1): a lock whose server change already sits in an open pull request names that pull request on the blocker,
    /// so nobody is offered to pull the same state again; a newer server change is not covered by it.
    func testALockedProposalNamesThePullRequestHoldingTheServerChange() async throws {
        try await historyFixture(["index.php": "v1\n"]) { f, github, t in
            f.transport.files = [:]
            try await uploadMain(f, t)
            _ = github.commit(on: "main", files: ["index.php": .init("v2\n")])
            f.transport.files["index.php"] = Data("Designer\n".utf8)
            let locked = try await proposal(f, t, [:])
            let id = try XCTUnwrap(locked["id"] as? String)
            XCTAssertNil((locked["blockers"] as? [Obj])?.first?["pullRequest"], "nothing pulled yet")

            let pulled = try await proposalCall(f, .POST, "/v1/deploy-targets/\(t)/pull-request",
                                                ["files": [Self.entry("index.php", "v2\n")], "baseCommit": github.head("main")])
            XCTAssertEqual(pulled.body["ok"] as? Bool, true, pulled.text)
            let list = try await proposalCall(f, .GET, "/v1/deploy-targets/\(t)/plans")
            let listed = (list.body["items"] as? [Obj] ?? []).first { $0["id"] as? String == id }
            let ref = (listed?["blockers"] as? [Obj])?.first?["pullRequest"] as? Obj
            XCTAssertEqual(ref?["number"] as? Int, 1, list.text)
            XCTAssertEqual(ref?["url"] as? String, "https://github.example/acme/site/pull/1")
            let again = try await proposal(f, t, [:])
            XCTAssertEqual(((again["blockers"] as? [Obj])?.first?["pullRequest"] as? Obj)?["number"] as? Int, 1, "a new proposal for the same state too")

            f.transport.files["index.php"] = Data("Designer, zweiter Stand\n".utf8)
            let newer = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(newer), ["index.php": "server_changed"])
            XCTAssertNil((newer["blockers"] as? [Obj])?.first?["pullRequest"], "a newer server state is not in the pull request")
        }
    }

    /// (e) Abnahme f-84961703 (N1): once the pull request is merged into main (or closed), the lock no longer shows it as waiting.
    func testAMergedPullRequestIsNoLongerShownAsWaiting() async throws {
        try await historyFixture(["index.php": "v1\n"]) { f, github, t in
            f.transport.files = [:]
            try await uploadMain(f, t)
            _ = github.commit(on: "main", files: ["index.php": .init("v2\n")])
            f.transport.files["index.php"] = Data("Designer\n".utf8)
            let locked = try await proposal(f, t, [:])
            let id = try XCTUnwrap(locked["id"] as? String)
            // Requested, so that the later plan leaves it open and its lock is still read (card 378144D4).
            _ = try await proposalCall(f, .POST, "/v1/deploy-plans/\(id)/request", [:])
            let pulled = try await proposalCall(f, .POST, "/v1/deploy-targets/\(t)/pull-request",
                                                ["files": [Self.entry("index.php", "v2\n")], "baseCommit": github.head("main")])
            XCTAssertEqual(pulled.body["ok"] as? Bool, true, pulled.text)
            func reference() async throws -> Obj? {
                let list = try await proposalCall(f, .GET, "/v1/deploy-targets/\(t)/plans")
                let listed = (list.body["items"] as? [Obj] ?? []).first { $0["id"] as? String == id }
                return (listed?["blockers"] as? [Obj])?.first?["pullRequest"] as? Obj
            }
            let open = try await reference()
            XCTAssertEqual(open?["number"] as? Int, 1, "open: named")
            github.merge(1)
            XCTAssertEqual(github.files("main")["index.php"]?.data, Data("Designer\n".utf8), "merged into main for real")
            let merged = try await reference()
            XCTAssertNil(merged, "merged: not waiting any more")
            let again = try await proposal(f, t, [:])
            XCTAssertNil((again["blockers"] as? [Obj])?.first?["pullRequest"], "nor on a new proposal")
            let old = try await proposalCall(f, .GET, "/v1/deploy-plans/\(id)")
            XCTAssertNil((old.body["blockers"] as? [Obj])?.first?["closedPullRequest"], "merged is not closed without takeover: \(old.text)")
        }
    }

    // MARK: Closed or merged server pull requests (card DE32C0E7)

    /// Server (CRLF) holds a designer line that was pulled into pull request #1; main moved on meanwhile.
    private func pulledServerChange(_ f: Fixture, _ github: FakeGitHub, _ t: String) async throws {
        f.transport.files = [:]
        try await uploadMain(f, t)
        _ = github.commit(on: "main", files: ["index.php": .init("a\nb\nneu\n")])
        f.transport.files["index.php"] = Data("a\r\nDesigner\r\nb\r\n".utf8)
        let pulled = try await proposalCall(f, .POST, "/v1/deploy-targets/\(t)/pull-request",
                                            ["files": [Self.entry("index.php", "a\nb\nneu\n")], "baseCommit": github.head("main")])
        XCTAssertEqual(pulled.body["ok"] as? Bool, true, pulled.text)
    }

    private func file(_ plan: Obj) -> Obj? { (plan["files"] as? [Obj] ?? []).first { $0["serverPath"] as? String == "index.php" } }

    /// Closed, but its change reached main through #2: nothing locks, the upload is proposed and says where it went.
    func testAClosedPullRequestTakenOverElsewhereNoLongerLocks() async throws {
        try await historyFixture(["index.php": "a\nb\n"]) { f, github, t in
            try await pulledServerChange(f, github, t)
            github.close(1)
            _ = github.commit(on: "main", files: ["index.php": .init("a\nDesigner\nb\nneu\n")], message: "Serverstand uebernommen (#2)")
            _ = github.commit(on: "main", files: ["index.php": .init("a\nDesigner\nb\nneu\nspaeter\n")], message: "Spaeteres (#3)")
            let plan = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(plan), [:], "\(plan)")
            XCTAssertEqual(file(plan)?["takenOverIn"] as? Int, 2, "\(plan)")

            // The compare, where "Hochladen" is chosen, says the same.
            let compared = try await proposalCall(f, .POST, "/v1/deploy-targets/\(t)/compare", [:])
            let row = (compared.body["files"] as? [Obj] ?? []).first { $0["serverPath"] as? String == "index.php" }
            XCTAssertEqual(row?["uploadState"] as? String, "older", compared.text)
            XCTAssertEqual(row?["takenOverIn"] as? Int, 2, compared.text)
            XCTAssertNil(row?["pullRequest"], compared.text)
        }
    }

    /// Closed and nowhere taken over: it stays locked and says so instead of naming a request nobody can merge any more.
    func testAClosedPullRequestWithoutTakeoverSaysSo() async throws {
        try await historyFixture(["index.php": "a\nb\n"]) { f, github, t in
            try await pulledServerChange(f, github, t)
            let before = try await proposal(f, t, [:])
            // Requested, so that the next plan leaves it open (card 378144D4).
            _ = try await proposalCall(f, .POST, "/v1/deploy-plans/\(before["id"] as! String)/request", [:])
            github.close(1)
            for plan in [try await proposal(f, t, [:]), before] {
                let id = try XCTUnwrap(plan["id"] as? String)
                let now = try await proposalCall(f, .GET, "/v1/deploy-plans/\(id)")
                XCTAssertEqual(blockers(now.body), ["index.php": "server_changed"], now.text)
                let blocker = (now.body["blockers"] as? [Obj])?.first
                XCTAssertNil(blocker?["pullRequest"], now.text)
                XCTAssertEqual((blocker?["closedPullRequest"] as? Obj)?["number"] as? Int, 1, now.text)
            }
        }
    }

    /// Open: still locked and named, also when the server has CRLF and the pull wrote LF.
    func testAnOpenPullRequestStillLocksACRLFServerFile() async throws {
        try await historyFixture(["index.php": "a\nb\n"]) { f, github, t in
            try await pulledServerChange(f, github, t)
            let plan = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(plan), ["index.php": "server_changed"], "\(plan)")
            let blocker = (plan["blockers"] as? [Obj])?.first
            XCTAssertEqual((blocker?["pullRequest"] as? Obj)?["number"] as? Int, 1, "\(plan)")
            XCTAssertNil(blocker?["closedPullRequest"])
        }
    }

    /// (c) Pulled into a branch it still locks (main does not hold it yet); once merged into main and worked on further, the
    /// server state is known and the next upload goes through without a lock.
    func testPulledAndMergedServerChangesNoLongerLock() async throws {
        try await historyFixture(["index.php": "v1\n"]) { f, github, t in
            f.transport.files = [:]
            try await uploadMain(f, t)
            f.transport.files["index.php"] = Data("Designer\n".utf8)
            _ = github.commit(on: "server-aenderungen", files: ["index.php": .init("Designer\n")])
            _ = github.commit(on: "main", files: ["index.php": .init("v2\n")])
            let branchOnly = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(branchOnly), ["index.php": "server_changed"], "only in a branch, not in main")

            _ = github.commit(on: "main", files: ["index.php": .init("Designer\n")])     // the pull request is merged
            _ = github.commit(on: "main", files: ["index.php": .init("Designer und v3\n")])
            let plan = try await proposal(f, t, [:])
            XCTAssertEqual(blockers(plan), [:], "\(plan)")
            let compared = try await uploadStates(f, t)
            XCTAssertEqual(compared["index.php"], "older")
            let id = try XCTUnwrap(plan["id"] as? String)
            _ = try await proposalCall(f, .POST, "/v1/deploy-plans/\(id)/request", [:])
            let done = try await proposalCall(f, .POST, "/v1/deploy-plans/\(id)/approve", ["overrideDrift": false])
            XCTAssertEqual(done.body["state"] as? String, "succeeded", done.text)
            XCTAssertEqual(f.transport.files["index.php"], Data("Designer und v3\n".utf8))
        }
    }
}
