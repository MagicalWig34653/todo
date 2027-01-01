import Foundation
import XCTest
@testable import TodoKit

/// Abnahme f-a5b894fb / Lino 2.12. 22:00: drift is measured against the server state Todolino stored after its own run (hash,
/// size and the modification time read back from the server), never against the commit date. A server that refuses to set
/// the modification time (chtimes) leaves the upload time on the file; that must not lock the next plan.
final class DeployStoredStateTests: XCTestCase {
    private let committed = Date(timeIntervalSince1970: 1_796_000_000)
    private let uploaded = Date(timeIntervalSince1970: 1_796_000_000 + 7 * 86_400)

    private func iso(_ d: Date) -> String { ISO8601DateFormatter().string(from: d) }
    private func sha(_ s: String) -> String { DeployService.sha256(Data(s.utf8)) }
    private func wanted(_ files: [String: String]) -> [String: (path: String, entry: DeployManifestEntry)] {
        Dictionary(uniqueKeysWithValues: files.map { path, text in (path, (path, DeployManifestEntry(path: path, size: text.utf8.count, sha256: sha(text)))) })
    }
    private func read(_ files: [String: String]) -> [String: DeployServerFileState] {
        files.mapValues { DeployServerFileState(sha256: sha($0), size: $0.utf8.count) }
    }

    /// A file too large to read is compared by the size and time stored after the last run: equal = still Todolino's state, so a
    /// plan with that file unchanged in the repo is not locked just because nobody can hash it.
    func testALargeFileThatMatchesTheStoredSizeAndTimeIsNoDrift() {
        let known = ["big.bin": DeployManifestState(path: "big.bin", sha256: sha("v1"), size: 50_000_000, modified: iso(uploaded))]
        let state = ["big.bin": DeployServerFileState(sha256: "?", size: 50_000_000)]
        let out = DeployPlanner.upload(wanted: wanted(["big.bin": "v1"]), last: known, states: state, modified: ["big.bin": uploaded], since: ["big.bin": committed, "a.php": committed])
        XCTAssertEqual(out.blockers, [], "same size, same stored time: nothing changed on the server")
        XCTAssertEqual(out.items, [])
        XCTAssertEqual(out.summary.unchanged, 1)
        XCTAssertEqual(out.manifest["big.bin"], known["big.bin"], "the stored state stays")
        XCTAssertEqual(out.observed["big.bin"], "?", "the run reads the file the same way as the plan did")
        // A known file the repo no longer holds is checked the same way.
        let gone = DeployPlanner.upload(wanted: [:], last: known, states: state, modified: ["big.bin": uploaded], since: ["big.bin": committed, "a.php": committed])
        XCTAssertEqual(gone.blockers, [])
    }

    func testALargeFileWhoseSizeOrTimeDeviatesFromTheStoredStateStaysLocked() {
        let known = ["big.bin": DeployManifestState(path: "big.bin", sha256: sha("v1"), size: 50_000_000, modified: iso(uploaded))]
        for (size, time) in [(50_000_001, uploaded), (50_000_000, uploaded.addingTimeInterval(60))] {
            let state = ["big.bin": DeployServerFileState(sha256: "?", size: size)]
            let out = DeployPlanner.upload(wanted: wanted(["big.bin": "v1"]), last: known, states: state, modified: ["big.bin": time], since: ["big.bin": committed, "a.php": committed])
            XCTAssertEqual(out.blockers.map(\.reason), ["unverified"], "\(size) \(time)")
        }
    }

    /// A file that cannot be read cannot be backed up either: when the repo changes it, the plan stays locked.
    func testALargeFileTheRepoChangesStaysLockedBecauseItCannotBeBackedUp() {
        let known = ["big.bin": DeployManifestState(path: "big.bin", sha256: sha("v1"), size: 50_000_000, modified: iso(uploaded))]
        let out = DeployPlanner.upload(wanted: wanted(["big.bin": "v2"]), last: known, states: ["big.bin": DeployServerFileState(sha256: "?", size: 50_000_000)],
                                       modified: ["big.bin": uploaded], since: ["big.bin": committed, "a.php": committed])
        XCTAssertEqual(out.blockers.map(\.reason), ["unverified"])
    }

    /// Without a stored time (runs of earlier versions, servers that do not tell) a file that cannot be read stays unverified.
    func testWithoutAStoredTimeALargeFileStaysUnverified() {
        let known = ["big.bin": DeployManifestState(path: "big.bin", sha256: sha("v1"))]
        let out = DeployPlanner.upload(wanted: wanted(["big.bin": "v1"]), last: known, states: ["big.bin": DeployServerFileState(sha256: "?", size: 9)],
                                       modified: ["big.bin": uploaded], since: ["big.bin": committed, "a.php": committed])
        XCTAssertEqual(out.blockers.map(\.reason), ["unverified"])
    }

    /// The upload time is newer than the commit (chtimes refused): the content decides, so no false server_newer or drift lock.
    func testTheUploadTimeAfterTheCommitIsNoDriftWhenTheContentIsStillTheStoredOne() {
        let known = ["a.php": DeployManifestState(path: "a.php", sha256: sha("v1"), size: 2, modified: iso(uploaded))]
        let out = DeployPlanner.upload(wanted: wanted(["a.php": "v2"]), last: known, states: read(["a.php": "v1"]),
                                       modified: ["a.php": uploaded.addingTimeInterval(3600)], since: ["big.bin": committed, "a.php": committed])
        XCTAssertEqual(out.blockers, [])
        XCTAssertEqual(out.items.map(\.reason), ["changed"])
        // The way round: an old date does not hide a change somebody made on the server.
        let edited = DeployPlanner.upload(wanted: wanted(["a.php": "v2"]), last: known, states: read(["a.php": "von Hand"]),
                                          modified: ["a.php": committed.addingTimeInterval(-86_400)], since: ["big.bin": committed, "a.php": committed])
        XCTAssertEqual(edited.blockers.map(\.reason), ["server_changed"])
    }
}
