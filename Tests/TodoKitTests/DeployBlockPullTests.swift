import Foundation
import XCTVapor
@testable import TodoKit

/// Card 491F9845 "Blöcke holen": single sections of a server file go into the pull request, the rest of the repository file stays.
/// A section is addressed like a partial upload (DeployPartialUpload): line ranges of the exact snapshots of `POST .../diff`.
extension DeployTargetTests {
    private static let blockRepo = "a\r\nb\r\nc\r\nd\r\ne\r\n"
    private static let blockServer = "A\nb\nc\nd\nE1\nE2\n"
    private static let first = (repo: 0..<1, server: 0..<1)
    private static let last = (repo: 4..<5, server: 4..<6)

    private func block(_ section: (repo: Range<Int>, server: Range<Int>), repo: String = blockRepo, server: String = blockServer,
                       path: String = "about.php") -> Obj {
        ["path": path, "repoSHA": Self.sha(Data(repo.utf8)), "serverSHA": Self.sha(Data(server.utf8)),
         "repoStart": section.repo.lowerBound, "repoCount": section.repo.count,
         "serverStart": section.server.lowerBound, "serverCount": section.server.count]
    }

    func testBlockPullTakesOnlyTheChosenSectionsIntoThePullRequest() async throws {
        try await publishFixture(["about.php": .init(Self.blockRepo), "style.css": .init("x\n")]) { f, github, id in
            f.transport.files = ["about.php": Data(Self.blockServer.utf8), "style.css": Data("y\n".utf8)]

            // One section; the other change and the other file stay as in the repository, CRLF is kept.
            let one = try await publish(f, id, ["blocks": [block(Self.first)]])
            XCTAssertEqual(one.body["ok"] as? Bool, true, one.text)
            let branch = try XCTUnwrap(one.body["branch"] as? String)
            XCTAssertEqual(github.files(branch), ["about.php": .init("A\r\nb\r\nc\r\nd\r\ne\r\n"), "style.css": .init("x\n")])
            XCTAssertTrue(github.message(github.head(branch)).contains("about.php (einzelne Abschnitte)"), github.message(github.head(branch)))

            // The same section again while the pull request is open: refused; another section is a new state.
            let same = try await publish(f, id, ["blocks": [block(Self.first)]])
            XCTAssertEqual(same.body["code"] as? String, "deploy_pull_already_open", same.text)

            // Two sections of one file (any order) together with a whole file.
            let both = try await publish(f, id, ["blocks": [block(Self.last), block(Self.first)], "paths": ["about.php", "style.css"]])
            XCTAssertEqual(both.body["ok"] as? Bool, true, both.text)
            XCTAssertEqual(github.files(try XCTUnwrap(both.body["branch"] as? String)),
                           ["about.php": .init("A\r\nb\r\nc\r\nd\r\nE1\r\nE2\r\n"), "style.css": .init("y\n")])
        }
    }

    func testBlockPullRefusesStaleAndInvalidSelections() async throws {
        try await publishFixture(["about.php": .init(Self.blockRepo)]) { f, github, id in
            f.transport.files = ["about.php": Data(Self.blockServer.utf8)]
            for stale in [block(Self.first, server: "other\n"), block(Self.first, repo: "other\n")] {
                let r = try await publish(f, id, ["blocks": [stale]])
                XCTAssertEqual(r.body["code"] as? String, "deploy_plan_stale", r.text)
            }
            let beyond = try await publish(f, id, ["blocks": [block((repo: 4..<9, server: 4..<6))]])
            XCTAssertEqual(beyond.body["code"] as? String, "deploy_selection_invalid", beyond.text)
            let overlapping = try await publish(f, id, ["blocks": [block((repo: 0..<2, server: 0..<2)), block((repo: 1..<2, server: 1..<2))]])
            XCTAssertEqual(overlapping.body["code"] as? String, "deploy_selection_invalid", overlapping.text)
            // Sections need the repository bytes from GitHub, and every section file must be part of `paths`.
            for body: Obj in [["blocks": [block(Self.first)], "files": [], "baseCommit": github.head("main")],
                              ["blocks": [block(Self.first)], "paths": ["other.css"]],
                              ["blocks": [Obj]()]] {
                let r = try await publish(f, id, body)
                XCTAssertEqual(r.status, .badRequest, r.text)
            }
            // A file that is not on both sides cannot be taken in sections.
            f.transport.files["neu.txt"] = Data("n\n".utf8)
            let new = try await publish(f, id, ["blocks": [block(Self.first, path: "neu.txt")]])
            XCTAssertEqual(new.body["code"] as? String, "deploy_selection_invalid", new.text)
            XCTAssertEqual(github.refNames, ["main"])
        }
    }

    func testPullServerChangesDeliversOnlyTheChosenSections() async throws {
        try await publishFixture(["about.php": .init(Self.blockRepo)]) { f, _, id in
            f.transport.files = ["about.php": Data(Self.blockServer.utf8)]
            let token = try await f.mcpToken()
            let r = try await f.mcp(token, "pull_server_changes", ["targetID": id, "blocks": [block(Self.last)]])
            XCTAssertFalse(r.isError, r.text)
            let body = try XCTUnwrap(r.json, r.text)
            let files = try XCTUnwrap(body["files"] as? [Obj], r.text)
            XCTAssertEqual(files.map { $0["content"] as? String }, ["a\r\nb\r\nc\r\nd\r\nE1\r\nE2\r\n"], r.text)
            XCTAssertTrue((body["commitMessage"] as? String ?? "").contains("about.php (einzelne Abschnitte)"), r.text)
        }
    }
}
