import Foundation
import XCTest
@testable import TodoKit

/// Card A6B8A6E0: a server that lets Todolino read but not write. rclone says "permission denied" both for a refused login key
/// and for a folder without write permission; only the second is what happened on the WH26 test target.
final class DeployWriteDeniedTests: XCTestCase {
    static let sftpCopy = #"2026/11/30 12:00:00 ERROR : css/app.css: Failed to copy: sftp: "Permission denied" (SSH_FX_PERMISSION_DENIED)"#
    static let sftpMkdir = #"2026/11/30 12:00:00 ERROR : neu/a.txt: Failed to copy: mkdir "/home/deploy/site/neu" failed: sftp: "Permission denied" (SSH_FX_PERMISSION_DENIED)"#
    static let ftpStore = "2026/11/30 12:00:00 ERROR : index.php: Failed to copy: update stor: 553 Can't open that file: Permission denied"
    static let sshLogin = "Failed to create file system: NewFs: couldn't connect SSH: ssh: handshake failed: ssh: unable to authenticate, attempted methods [none password], no supported methods remain"
    static let ftpLogin = "Failed to create file system: NewFs: 530 Login authentication failed"

    /// Card CD765F30: a full server is not a wrong password.
    func testAFullServerIsToldApartFromARefusedLogin() {
        for text in ["NewFs: failed to make FTP connection to \"host:21\": 421 Too many connections (1) from this IP",
                     "couldn't connect: 530 Sorry, the maximum number of clients (5) from your host are already connected.",
                     "< 530 Too many users, try again later", "421 1 users (the maximum) are already logged in"] {
            XCTAssertEqual(RcloneDeployTransport.classify(text), "deploy_too_many_connections", text)
        }
        XCTAssertEqual(RcloneDeployTransport.classify("NewFs: 530 Login authentication failed"), "deploy_auth_failed")
        XCTAssertEqual(RcloneDeployTransport.classify("NewFs: 530 Login incorrect."), "deploy_auth_failed")
    }

    func testPermissionDeniedWhileWritingIsItsOwnCodeAndNoLoginFailure() {
        for text in [Self.sftpCopy, Self.ftpStore] {
            XCTAssertEqual(RcloneDeployTransport.classify(text, writing: true), "deploy_write_denied", text)
            XCTAssertEqual(RcloneDeployTransport.classify(text), "deploy_read_denied", text)
        }
        // A refused folder is its own step since 3.12.2026 (DeployChtimesTests): the message says "Ordner anlegen".
        XCTAssertEqual(RcloneDeployTransport.classify(Self.sftpMkdir, writing: true), "deploy_folder_denied")
        XCTAssertEqual(RcloneDeployTransport.classify(Self.sftpMkdir), "deploy_read_denied")
        for text in [Self.sshLogin, Self.ftpLogin] {
            XCTAssertEqual(RcloneDeployTransport.classify(text, writing: true), "deploy_auth_failed", text)
            XCTAssertEqual(RcloneDeployTransport.classify(text), "deploy_auth_failed", text)
        }
    }

    /// The refused path comes only from the paths Todolino itself wanted to write, never from the tool output as such.
    func testTheRefusedPathIsOneOfTheWrittenPaths() {
        XCTAssertEqual(RcloneDeployTransport.refusedPath(Self.sftpCopy, among: ["index.php", "css/app.css"]), "css/app.css")
        XCTAssertEqual(RcloneDeployTransport.refusedPath(Self.sftpMkdir, among: ["neu/a.txt"]), "neu/a.txt")
        XCTAssertEqual(RcloneDeployTransport.writeError(Self.sftpMkdir, paths: ["neu/a.txt"]), DeployTransportError(code: "deploy_folder_denied", path: "neu/a.txt"))
        XCTAssertNil(RcloneDeployTransport.refusedPath(Self.sftpCopy, among: ["index.php"]))
        XCTAssertEqual(DeployStep.folder(of: "css/app.css"), "css")
        XCTAssertEqual(DeployStep.folder(of: "index.php"), "")
    }
}
