import Foundation
import XCTVapor
@testable import TodoKit

/// Card E5A5DEC2: a server pull request starts at the last uploaded state, never at a newer `main`. Changes in `main` that were
/// never uploaded must survive the merge.
extension DeployTargetTests {
    private static let uploaded: [String: FakeGitHub.File] = ["about.php": .init("eins\nzwei\ndrei\n"), "kontakt.php": .init("kontakt\n")]

    /// Uploads `main` from GitHub as the project owner and returns the uploaded commit.
    private func uploadMain(_ f: Fixture, _ github: FakeGitHub, _ id: String) async throws -> String {
        let commit = github.head("main")
        let made = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/plans", ["ref": "main"], token: f.session)
        let plan = try XCTUnwrap(made.body?["plan"] as? Obj, String(describing: made.body))
        let planID = try XCTUnwrap(plan["id"] as? String)
        _ = try await f.test.json(.POST, "/v1/deploy-plans/\(planID)/request", [:], token: f.session)
        let done = try await f.test.json(.POST, "/v1/deploy-plans/\(planID)/approve", ["overrideDrift": false], token: f.session)
        XCTAssertEqual(done.body?["state"] as? String, "succeeded", String(describing: done.body))
        return commit
    }

    /// A person who may edit the project ("Bearbeiten"), not manage it.
    private func editor(_ f: Fixture) async throws -> String {
        let person = User(displayName: "Vaty", isAdmin: false)
        try await person.save(on: f.app.db)
        let session = AuthSupport.randomToken()
        try await UserSession(userID: person.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.db)
        try await ProjectGrant(projectID: try f.o.project.requireID(), principalType: "person", principalID: person.requireID(), role: .edit).save(on: f.app.db)
        return session
    }

    func testEditorPullRequestStartsAtTheUploadedStateAndKeepsNewerMainChanges() async throws {
        try await publishFixture(Self.uploaded) { f, github, id in
            let uploaded = try await uploadMain(f, github, id)
            // Work in main that nobody uploaded, and a change made on the server.
            let newer = github.commit(on: "main", files: ["about.php": .init("EINS\nzwei\ndrei\n"), "kontakt.php": .init("kontakt neu\n")])
            f.transport.files["about.php"] = Data("eins\nzwei\ndrei vom Designer\n".utf8)

            let r = try await publish(f, id, ["paths": ["about.php", "kontakt.php"]], token: try await editor(f))
            XCTAssertEqual(r.body["ok"] as? Bool, true, r.text)
            XCTAssertEqual(r.body["baseCommit"] as? String, uploaded, r.text)
            let commit = try XCTUnwrap(r.body["commit"] as? String)
            XCTAssertEqual(github.parents(commit), [uploaded])
            XCTAssertEqual(github.head("main"), newer)
            // Only the server change; kontakt.php stayed as uploaded on the server and is not set back.
            XCTAssertEqual((r.body["files"] as? [Obj] ?? []).compactMap { $0["path"] as? String }, ["about.php"], r.text)
        }
    }

    /// The commit a caller compared with (the current `main`) supplies the content, not the start of the branch.
    func testAComparedNewerCommitDoesNotMoveTheStartOfThePullRequest() async throws {
        try await publishFixture(Self.uploaded) { f, github, id in
            let uploaded = try await uploadMain(f, github, id)
            let newer = github.commit(on: "main", files: ["kontakt.php": .init("kontakt neu\n")])
            f.transport.files["about.php"] = Data("eins\nzwei\ndrei vom Designer\n".utf8)

            let r = try await publish(f, id, ["baseCommit": newer])
            XCTAssertEqual(r.body["ok"] as? Bool, true, r.text)
            XCTAssertEqual(github.parents(r.body["commit"] as? String ?? ""), [uploaded], r.text)
            XCTAssertEqual((r.body["files"] as? [Obj] ?? []).compactMap { $0["path"] as? String }, ["about.php"], r.text)
        }
    }
}

/// Card C9EAE63B: the pull without the GitHub App write path names the uploaded commits; whoever makes the branch starts there.
extension DeployTargetTests {
    func testPullServerChangesNamesTheUploadedCommitAsStartOfTheBranch() async throws {
        try await publishFixture(["about.php": .init("eins\n"), "kontakt.php": .init("kontakt\n")]) { f, github, id in
            let before = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/pull", [:], token: f.session)
            XCTAssertEqual(before.body?["startCommits"] as? [String], [], String(describing: before.body))

            let uploaded = github.head("main")
            let made = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/plans", ["ref": "main"], token: f.session)
            let plan = try XCTUnwrap(made.body?["plan"] as? Obj, String(describing: made.body))
            let planID = try XCTUnwrap(plan["id"] as? String)
            _ = try await f.test.json(.POST, "/v1/deploy-plans/\(planID)/request", [:], token: f.session)
            let done = try await f.test.json(.POST, "/v1/deploy-plans/\(planID)/approve", ["overrideDrift": false], token: f.session)
            XCTAssertEqual(done.body?["state"] as? String, "succeeded", String(describing: done.body))
            _ = github.commit(on: "main", files: ["kontakt.php": .init("kontakt neu\n")])
            f.transport.files["about.php"] = Data("eins vom Designer\n".utf8)

            let token = try await f.mcpToken()
            let r = try await f.mcp(token, "pull_server_changes", ["targetID": id])
            let body = try XCTUnwrap(r.json, r.text)
            XCTAssertEqual(body["startCommits"] as? [String], [uploaded], r.text)
        }
    }
}
