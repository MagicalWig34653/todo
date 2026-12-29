import Crypto
import Foundation
import Vapor

// ADR 0039, 0044: the transport behind deploy targets. Only an approved run (phase 3) calls `upload` and `delete`.

/// A pinned or offered SSH host key: key type (`ssh-ed25519`, `ecdsa-sha2-nistp256`, `ssh-rsa`) and the base64 key blob.
struct DeployHostKey: Sendable, Equatable {
    let type: String
    let base64: String
    /// OpenSSH style: `SHA256:` + base64 of the SHA-256 of the key blob, without padding.
    var fingerprint: String {
        guard let blob = Data(base64Encoded: base64) else { return "SHA256:invalid" }
        return "SHA256:" + Data(SHA256.hash(data: blob)).base64EncodedString().replacingOccurrences(of: "=", with: "")
    }
}

/// Everything one transport run needs. Holds the decrypted secret only for the duration of the run; never logged or encoded.
struct DeployConnection: Sendable {
    let protocolName: String
    let host: String
    let port: Int
    let basePath: String
    let username: String
    let password: String?
    let privateKey: String?
    let passphrase: String?
    let hostKey: DeployHostKey?
    let tlsCertificate: String?
    /// FTP/FTPS: upper bound of connections open at the same time; `nil` = no bound.
    var maxConnections: Int? = nil
}

struct DeployRemoteFile: Sendable, Equatable {
    /// Relative to the base path, `/`-separated, never with `..`.
    let path: String
    let size: Int
    /// Last change on the server as the listing says it; nil when the server does not tell.
    var modified: Date? = nil
}

/// One file a run writes: path relative to the base path of the target and its exact bytes.
struct DeployUploadFile: Sendable, Equatable { let path: String; let data: Data }

/// What an upload tells besides "done". `timeKept == false`: the server refused to set the modification time (SFTP SETSTAT,
/// "chtimes"); the files are there with the upload time instead of the commit time.
struct DeployUploadResult: Sendable, Equatable { var timeKept = true }

/// A failed transport run as a fixed machine code (`deploy_auth_failed`, ...); never host or tool output. `path` is at most one of
/// the relative paths the caller asked to write (the one the server refused), never a name taken from the tool output.
struct DeployTransportError: Error, Sendable, Equatable {
    let code: String
    var path: String? = nil
}

/// Card A6B8A6E0: the step of a run or connection test that failed, so the person knows where to look:
/// `login`, `read`, `backup`, `write` or `verify`.
enum DeployStep {
    static let loginCodes: Set<String> = ["deploy_host_key_unconfirmed", "deploy_host_key_mismatch", "deploy_tls_untrusted", "deploy_auth_failed",
                                          "deploy_too_many_connections"]

    /// A refused login or key is always the login; anything else during the first connection is the login when the server was not
    /// reached, otherwise reading. Later on, the step that was running.
    static func of(_ code: String, during stage: String) -> String {
        if loginCodes.contains(code) { return "login" }
        if stage == "login" { return ["deploy_unreachable", "deploy_transport_unavailable"].contains(code) ? "login" : "read" }
        return stage
    }

    /// The folder of a relative path, `""` for the base path itself.
    static func folder(of path: String) -> String { path.split(separator: "/").dropLast().joined(separator: "/") }
}

protocol DeployTransport: Sendable {
    /// SFTP only: the host key the server offers now (first connection, confirmation by a person).
    func scanHostKey(host: String, port: Int) async throws -> DeployHostKey
    /// All regular files below the base path, recursively. Symlinks are neither listed nor followed.
    func list(_ connection: DeployConnection) async throws -> [DeployRemoteFile]
    /// The content of the given files (relative to the base path).
    func read(_ connection: DeployConnection, paths: [String]) async throws -> [String: Data]
    /// Those of `paths` that must not be written: a symlink on the way (or as the file), or a file where a directory is needed.
    func linkedPaths(_ connection: DeployConnection, paths: [String]) async throws -> Set<String>
    /// Writes the files, each under a temporary name first and then renamed, creating directories as needed.
    /// A server that refuses to set the modification time is no failure: the upload is repeated without it (`timeKept` false).
    func upload(_ connection: DeployConnection, files: [DeployUploadFile]) async throws -> DeployUploadResult
    /// Removes exactly these files.
    func delete(_ connection: DeployConnection, paths: [String]) async throws
    /// Removes those of `folders` (relative to the base path, deepest first) that are empty; the server keeps the others.
    func removeEmptyFolders(_ connection: DeployConnection, folders: [String]) async throws
    func healthCheck(_ url: URL, address: String) async throws -> Int
}

extension DeployTransport {
    func healthCheck(_ url: URL, address: String) async throws -> Int {
        try await DeployHealthCheck.status(url, address: address)
    }
}

/// All addresses of a host name (A and AAAA), unfiltered; `DeployNetworkPolicy` judges them.
protocol DeployHostResolver: Sendable { func addresses(host: String, port: Int) async throws -> [String] }

extension Application {
    private struct DeployTransportKey: StorageKey { typealias Value = any DeployTransport }
    private struct DeployPrivateKey: StorageKey { typealias Value = Bool }
    private struct DeployOwnServerKey: StorageKey { typealias Value = Bool }
    private struct DeployWorkKey: StorageKey { typealias Value = URL }

    var deployTransport: any DeployTransport {
        get { storage[DeployTransportKey.self] ?? RcloneDeployTransport(workDirectory: deployWorkDirectory) }
        set { storage[DeployTransportKey.self] = newValue }
    }

    /// Test switch `DEPLOY_ALLOW_PRIVATE_HOSTS=1` (local test servers on loopback): skips the address check. Ignored with
    /// `--env production`, which the container image uses; internal targets there are open anyway (ADR 0039).
    var deployAllowPrivateHosts: Bool {
        get { storage[DeployPrivateKey.self] ?? (environment != .production && Environment.get("DEPLOY_ALLOW_PRIVATE_HOSTS") == "1") }
        set { storage[DeployPrivateKey.self] = newValue }
    }

    /// Operator switch `DEPLOY_ALLOW_OWN_SERVER=true` (or `1`; abnahme f-6b118920, ADR 0039): the server's own addresses become ordinary
    /// targets, for sites on the same host as Todolino. Works in production. Loopback, link-local and metadata stay refused.
    var deployAllowOwnServer: Bool {
        get { storage[DeployOwnServerKey.self] ?? (["true", "1"].contains(Environment.get("DEPLOY_ALLOW_OWN_SERVER")?.lowercased() ?? "")) }
        set { storage[DeployOwnServerKey.self] = newValue }
    }

    /// Parent of the per-run temporary directories (rclone configuration, known_hosts, certificate, copies).
    var deployWorkDirectory: URL {
        get { storage[DeployWorkKey.self] ?? FileManager.default.temporaryDirectory }
        set { storage[DeployWorkKey.self] = newValue }
    }
}
