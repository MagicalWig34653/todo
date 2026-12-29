import Foundation
import XCTest
@testable import TodoKit

/// Card 2A06456E (Lino 30.11.): a first upload over a server that PhpStorm filled before. Todolino has no knowledge of those files,
/// so the server state is the starting point: a differing file that is older than the commit is the old state and is simply
/// replaced; only one changed on the server after the commit locks (one click "Ist mein alter Stand, überschreiben").
final class DeployFirstUploadTests: XCTestCase {
    private let committed = Date(timeIntervalSince1970: 1_796_000_000)

    private func wanted(_ files: [String: String]) -> [String: (path: String, entry: DeployManifestEntry)] {
        Dictionary(uniqueKeysWithValues: files.map { path, text in
            (path, (path, DeployManifestEntry(path: path, size: text.utf8.count, sha256: DeployService.sha256(Data(text.utf8)))))
        })
    }

    private func dates(_ files: [String: (path: String, entry: DeployManifestEntry)]) -> [String: Date] { files.mapValues { _ in committed } }

    private func states(_ files: [String: String]) -> [String: DeployServerFileState] {
        files.mapValues { DeployServerFileState(sha256: DeployService.sha256(Data($0.utf8)), size: $0.utf8.count) }
    }

    func testAnOlderServerFileIsTheOldStateAndANewerOneLocks() {
        let repo = wanted(["alt.php": "neu\n", "gleich.php": "neu\n", "server.php": "neu\n", "ohne-datum.php": "neu\n", "fehlt.php": "neu\n"])
        let server = states(["alt.php": "alt\n", "gleich.php": "alt\n", "server.php": "auf dem Server\n", "ohne-datum.php": "alt\n"])
        let modified = ["alt.php": committed.addingTimeInterval(-86_400), "gleich.php": committed, "server.php": committed.addingTimeInterval(60)]

        let out = DeployPlanner.upload(wanted: repo, last: [:], states: server, modified: modified, since: dates(repo))
        let reasons = Dictionary(uniqueKeysWithValues: out.items.map { ($0.serverPath, $0.reason) })
        XCTAssertEqual(reasons, ["alt.php": "older", "gleich.php": "older", "server.php": "drift", "ohne-datum.php": "drift", "fehlt.php": "new"])
        XCTAssertEqual(Dictionary(uniqueKeysWithValues: out.blockers.map { ($0.serverPath, $0.reason) }),
                       ["server.php": "server_newer", "ohne-datum.php": "unknown_server_state"])
        let newer = out.blockers.first { $0.serverPath == "server.php" }
        XCTAssertEqual(newer?.serverModified, "2026-11-30T00:54:20Z")
        XCTAssertEqual(newer?.overridable, true)
        XCTAssertEqual(out.summary.upload, 5)
    }

    /// What Todolino wrote itself stays the measure: a change on the server since its last run locks whatever the date says.
    func testKnowledgeOfAnEarlierRunWinsOverTheDate() {
        let repo = wanted(["a.php": "neu\n"])
        let server = states(["a.php": "auf dem Server\n"])
        let last = ["a.php": DeployManifestState(path: "a.php", sha256: DeployService.sha256(Data("von Todolino\n".utf8)))]
        let out = DeployPlanner.upload(wanted: repo, last: last, states: server, modified: ["a.php": committed.addingTimeInterval(-86_400)], since: ["a.php": committed])
        XCTAssertEqual(out.blockers.map(\.reason), ["server_changed"])
    }

    /// A plan from a caller's manifest has no file dates: every unknown differing file locks as before.
    func testWithoutACommitDateEveryUnknownFileLocks() {
        let out = DeployPlanner.upload(wanted: wanted(["a.php": "neu\n"]), last: [:], states: states(["a.php": "alt\n"]),
                                       modified: ["a.php": committed.addingTimeInterval(-86_400)])
        XCTAssertEqual(out.blockers.map(\.reason), ["unknown_server_state"])
        XCTAssertNil(out.blockers.first?.serverModified)
    }

    /// rclone's listing with modification times: fractions and offsets are read, a missing or broken time is no date (and no error).
    func testTheListingCarriesTheModificationTime() throws {
        let json = #"""
        [{"Path":"index.php","Name":"index.php","Size":12,"ModTime":"2026-11-30T10:15:42.123456789+01:00","IsDir":false},
         {"Path":"css","Name":"css","Size":-1,"ModTime":"2026-11-30T09:00:00Z","IsDir":true},
         {"Path":"css/alt.css","Name":"alt.css","Size":3,"ModTime":"2001-02-03T04:05:06Z","IsDir":false},
         {"Path":"ohne.txt","Name":"ohne.txt","Size":1,"IsDir":false},
         {"Path":"kaputt.txt","Name":"kaputt.txt","Size":1,"ModTime":"gestern","IsDir":false},
         {"Path":"../weg.txt","Name":"weg.txt","Size":1,"ModTime":"2026-11-30T10:00:00Z","IsDir":false}]
        """#
        let files = try XCTUnwrap(RcloneDeployTransport.remoteFiles(Data(json.utf8)))
        XCTAssertEqual(files.map(\.path), ["index.php", "css/alt.css", "ohne.txt", "kaputt.txt"])
        let iso = ISO8601DateFormatter()
        XCTAssertEqual(files[0].modified, iso.date(from: "2026-11-30T09:15:42Z"))
        XCTAssertEqual(files[1].modified, iso.date(from: "2001-02-03T04:05:06Z"))
        XCTAssertNil(files[2].modified)
        XCTAssertNil(files[3].modified)
        XCTAssertNil(RcloneDeployTransport.remoteFiles(Data("kein json".utf8)))
    }
}
