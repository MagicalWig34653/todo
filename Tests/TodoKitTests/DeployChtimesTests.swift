import Foundation
import XCTest
@testable import TodoKit

/// Abnahme f-a5b894fb, Befund 1 (Lino 2.12. 21:50/22:00): a host that refuses to set the modification time (SFTP SETSTAT, "chtimes")
/// must not stop an upload, and "no write right" is the wrong message for it. The upload is tried as usual; when only the time is
/// refused it is repeated without setting the time. The time the server really has is read back afterwards.
/// A fake `rclone` simulates the server here (no network); `scripts/test-deploy-servers.sh` runs the same against a real SFTP
/// server whose sftp-server bans setstat (`DeployServerTests.testAnUploadWorksWhenTheServerRefusesTheModificationTime`).
final class DeployChtimesTests: XCTestCase {
    static let timeDenied = "2026/12/03 02:55:38 NOTICE: Failed to copy: Update SetModTime failed: SetModTime failed: permission denied"
    static let renameDenied = "2026/12/03 02:55:58 ERROR : a.txt.096a58d2.todolino.tmp: partial file rename failed: Move Rename failed: permission denied\n2026/12/03 02:55:58 NOTICE: Failed to copy: Move Rename failed: permission denied"
    static let folderDenied = #"2026/12/03 02:55:59 ERROR : neu/b.txt: Failed to copy: Put mkParentDir failed: mkdir "/site/neu" failed: permission denied"# + "\n"
        + "2026/12/03 02:55:59 ERROR : neu: Failed to update directory timestamp or metadata: SetModTime failed: file does not exist"
    static let createDenied = "2026/12/03 02:56:01 ERROR : a.txt: Failed to copy: Update Create failed: permission denied\n2026/12/03 02:56:01 NOTICE: Failed to copy with 2 errors: last error was: Update Create failed: permission denied"

    /// Abnahme f-6b118920, Befund 1: real text of atmoz/sftp with `internal-sftp -P remove` (`rclone delete`).
    static let createWithCleanup = "2026/12/03 13:40:00 ERROR : css/a.txt: Failed to copy: open /site/css/a.txt.partial: permission denied; remove /site/css/a.txt.partial: no such file or directory"
    static let deleteDenied = "2026/12/03 11:12:37 ERROR : probe.txt: Couldn't delete: remove /site/probe.txt: permission denied\n2026/12/03 11:12:37 ERROR : Attempt 3/3 failed with 2 errors and: failed to delete 1 files\n2026/12/03 11:12:37 NOTICE: Failed to delete with 2 errors: last error was: failed to delete 1 files"

    func testEachRefusedStepOfAWriteHasItsOwnCode() {
        XCTAssertEqual(RcloneDeployTransport.classify(Self.deleteDenied, writing: true), "deploy_delete_denied")
        // Abnahme f-6b118920, Befund 5: "remove /" alone (rclone cleaning up a partial file after a refused create) is no refused delete.
        XCTAssertEqual(RcloneDeployTransport.classify(Self.createWithCleanup, writing: true), "deploy_write_denied")
        XCTAssertEqual(RcloneDeployTransport.classify(Self.timeDenied, writing: true), "deploy_time_denied")
        XCTAssertEqual(RcloneDeployTransport.classify(Self.renameDenied, writing: true), "deploy_rename_denied")
        XCTAssertEqual(RcloneDeployTransport.classify(Self.folderDenied, writing: true), "deploy_folder_denied")
        XCTAssertEqual(RcloneDeployTransport.classify(Self.createDenied, writing: true), "deploy_write_denied")
        // Reading stays reading, whatever the text says.
        XCTAssertEqual(RcloneDeployTransport.classify(Self.createDenied), "deploy_read_denied")
        XCTAssertTrue(RcloneDeployTransport.isTimeRefusal(Self.timeDenied))
        for other in [Self.renameDenied, Self.folderDenied, Self.createDenied, Self.deleteDenied] { XCTAssertFalse(RcloneDeployTransport.isTimeRefusal(other), other) }
    }

    // MARK: Simulated server

    /// A `rclone` that behaves like a server refusing SETSTAT: `copy` fails with the real error text unless the configuration says
    /// `set_modtime = false`. Every `copy` run is counted in `copies.log` next to the script.
    private func fakeRclone(in dir: URL, failing text: String, always: Bool = false) throws -> URL {
        let script = dir.appendingPathComponent("rclone-sim")
        let body = text.replacingOccurrences(of: "'", with: "'\\''")
        try Data("""
            #!/bin/sh
            case "$*" in *obscure*) cat > /dev/null; echo obscured; exit 0 ;; esac
            conf=""; prev=""
            for a in "$@"; do [ "$prev" = "--config" ] && conf="$a"; prev="$a"; done
            case "$*" in
              *" copy "*)
                if grep -q "set_modtime = false" "$conf"; then echo "nomod" >> "\(dir.path)/copies.log"; \(always ? "printf '%s\\n' '\(body)' >&2; exit 1" : "exit 0"); fi
                echo "default" >> "\(dir.path)/copies.log"
                printf '%s\\n' '\(body)' >&2; exit 1 ;;
            esac
            exit 0

            """.utf8).write(to: script)
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: script.path)
        return script
    }

    private func connection() -> DeployConnection {
        DeployConnection(protocolName: "sftp", host: "203.0.113.10", port: 22, basePath: "site", username: "deploy", password: "x", privateKey: nil,
                         passphrase: nil, hostKey: DeployHostKey(type: "ssh-ed25519", base64: Data(repeating: 1, count: 51).base64EncodedString()),
                         tlsCertificate: nil)
    }

    private func scratch() throws -> URL {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("chtimes-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func copies(_ dir: URL) -> [String] {
        ((try? String(contentsOf: dir.appendingPathComponent("copies.log"), encoding: .utf8)) ?? "").split(separator: "\n").map(String.init)
    }

    func testAnUploadGoesThroughWhenTheServerRefusesToSetTheModificationTime() async throws {
        let dir = try scratch()
        defer { try? FileManager.default.removeItem(at: dir) }
        setenv("DEPLOY_RCLONE_PATH", try fakeRclone(in: dir, failing: Self.timeDenied).path, 1)
        defer { unsetenv("DEPLOY_RCLONE_PATH") }
        let transport = RcloneDeployTransport(workDirectory: dir)
        let result = try await transport.upload(connection(), files: [DeployUploadFile(path: "a.txt", data: Data("x".utf8))])
        XCTAssertFalse(result.timeKept, "the caller learns that the server keeps no commit time")
        XCTAssertEqual(copies(dir), ["default", "nomod"], "tried as usual first, then without setting the time")
    }

    func testAServerThatKeepsTheTimeIsNotAskedTwice() async throws {
        let dir = try scratch()
        defer { try? FileManager.default.removeItem(at: dir) }
        // Never fails: the script only fails without `set_modtime = false`; here the failing text is empty and the first run must pass.
        let script = dir.appendingPathComponent("rclone-ok")
        try Data("#!/bin/sh\ncase \"$*\" in *obscure*) cat > /dev/null; echo obscured; exit 0 ;; esac\ncase \"$*\" in *\" copy \"*) echo default >> \"\(dir.path)/copies.log\" ;; esac\nexit 0\n".utf8).write(to: script)
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: script.path)
        setenv("DEPLOY_RCLONE_PATH", script.path, 1)
        defer { unsetenv("DEPLOY_RCLONE_PATH") }
        let result = try await RcloneDeployTransport(workDirectory: dir).upload(connection(), files: [DeployUploadFile(path: "a.txt", data: Data("x".utf8))])
        XCTAssertTrue(result.timeKept)
        XCTAssertEqual(copies(dir), ["default"])
    }

    /// Only the time is forgiven. A refused create, folder or rename is a real write problem and says which step it was.
    func testOtherRefusalsAreNotRetriedAndNameTheirStep() async throws {
        for (text, code) in [(Self.createDenied, "deploy_write_denied"), (Self.renameDenied, "deploy_rename_denied"), (Self.folderDenied, "deploy_folder_denied")] {
            let dir = try scratch()
            defer { try? FileManager.default.removeItem(at: dir) }
            setenv("DEPLOY_RCLONE_PATH", try fakeRclone(in: dir, failing: text).path, 1)
            defer { unsetenv("DEPLOY_RCLONE_PATH") }
            do {
                _ = try await RcloneDeployTransport(workDirectory: dir).upload(connection(), files: [DeployUploadFile(path: "a.txt", data: Data("x".utf8))])
                XCTFail("\(code) was not raised")
            } catch let e as DeployTransportError { XCTAssertEqual(e.code, code) }
            XCTAssertEqual(copies(dir), ["default"], "\(code): no second try")
        }
    }

    /// A server that refuses the time and then something else too: the second error counts, not the time.
    func testARefusedTimeThatFailsAgainWithoutTheTimeKeepsTheRealError() async throws {
        let dir = try scratch()
        defer { try? FileManager.default.removeItem(at: dir) }
        setenv("DEPLOY_RCLONE_PATH", try fakeRclone(in: dir, failing: Self.timeDenied, always: true).path, 1)
        defer { unsetenv("DEPLOY_RCLONE_PATH") }
        do {
            _ = try await RcloneDeployTransport(workDirectory: dir).upload(connection(), files: [DeployUploadFile(path: "a.txt", data: Data("x".utf8))])
            XCTFail("expected an error")
        } catch let e as DeployTransportError { XCTAssertEqual(e.code, "deploy_time_denied") }
        XCTAssertEqual(copies(dir), ["default", "nomod"])
    }

    /// Abnahme f-6b118920, Befund 1: a server that lets the login write but not delete said "Dateien anlegen ist nicht erlaubt". A
    /// refused delete has its own code, also when the server's text names no step (plain FTP: "550 …: Permission denied").
    func testARefusedDeleteSaysDeleteNotCreate() async throws {
        for text in [Self.deleteDenied.replacingOccurrences(of: "probe.txt", with: "css/a.txt"),
                     "2026/12/03 11:20:00 ERROR : css/a.txt: Couldn't delete: 550 css/a.txt: Permission denied"] {
            let dir = try scratch()
            defer { try? FileManager.default.removeItem(at: dir) }
            let script = dir.appendingPathComponent("rclone-nodelete")
            let body = text.replacingOccurrences(of: "'", with: "'\\''")
            try Data("#!/bin/sh\ncase \"$*\" in *obscure*) cat > /dev/null; echo obscured; exit 0 ;; esac\ncase \"$*\" in *\" delete \"*) printf '%s\\n' '\(body)' >&2; exit 1 ;; esac\nexit 0\n".utf8).write(to: script)
            try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: script.path)
            setenv("DEPLOY_RCLONE_PATH", script.path, 1)
            defer { unsetenv("DEPLOY_RCLONE_PATH") }
            do {
                try await RcloneDeployTransport(workDirectory: dir).delete(connection(), paths: ["css/a.txt"])
                XCTFail("expected an error")
            } catch let e as DeployTransportError {
                XCTAssertEqual(e.code, "deploy_delete_denied", text)
                XCTAssertEqual(e.path, "css/a.txt", "the refused file names its folder")
            }
        }
    }
}
