import Foundation
import Vapor

// Card EABB035C, contracts/deploy.yaml 1.9.0: the diff of one file in the sync view (like PhpStorm's "Diff Between"), repo state
// from GitHub against the server. Read only; secrets, excluded files and paths outside the target are never shown.

struct DeployDiffRequest: Content {
    let serverPath: String
    var repository: String?
    var ref: String?
}

struct DeployDiffResult: Content {
    let ok: Bool
    var code: String?
    var path: String?
    var serverPath: String?
    /// nil: the file is not on that side (or is binary).
    var repoText: String?
    var serverText: String?
    /// `lf` | `crlf` | `mixed` | `none`
    var repoEol: String?
    var serverEol: String?
    var binary: Bool?
    var repoSHA: String?
    var serverSHA: String?
    var source: DeploySourceDTO?
}

enum DeployDiff {
    static let maxBytes = 512 * 1024

    static func eol(_ text: String) -> String {
        let crlf = text.components(separatedBy: "\r\n").count - 1
        let lf = text.filter { $0 == "\n" }.count   // "\r\n" is one Character in Swift and does not count here
        switch (crlf, lf) {
        case (0, 0): return "none"
        case (_, 0): return "crlf"
        case (0, _): return "lf"
        default: return "mixed"
        }
    }

    /// Text when the bytes are UTF-8 without NUL; nil for anything else.
    static func text(_ data: Data) -> String? {
        guard !data.contains(0) else { return nil }
        return String(data: data, encoding: .utf8)
    }
}

extension DeployService {
    func diff(_ id: UUID, _ r: DeployDiffRequest) async throws -> DeployDiffResult {
        let t = try await target(id, role: .edit)
        func refused(_ code: String) -> DeployDiffResult { DeployDiffResult(ok: false, code: code) }
        let rules = try DeployRulesDTO.decode(t.rules).rules()
        guard DeployPath.isSafeRelative(r.serverPath, allowEmpty: false), !DeployPlanner.isTemporary(r.serverPath),
              let repoPath = rules.repoPath(forServer: r.serverPath), rules.serverPath(forRepo: repoPath) == r.serverPath,
              !rules.isExcluded(repoPath), DeploySecretGuard.pathReason(r.serverPath) == nil, DeploySecretGuard.pathReason(repoPath) == nil
        else { return refused("deploy_diff_unavailable") }
        guard t.protocolName != DeployProtocol.sftp.rawValue || t.hostKey != nil else { return refused("deploy_host_key_unconfirmed") }
        do {
            let source = try await githubSource(t, repository: r.repository, ref: r.ref)
            let conn = try connection(t, address: try await connectAddress(t))
            var repo: Data?, server: Data?
            if let entry = source.files[repoPath], let blob = entry.gitBlob {
                guard entry.size <= DeployDiff.maxBytes else { return refused("deploy_diff_too_large") }
                repo = try await source.client.blob(blob)
            }
            if let listed = try await app.deployTransport.list(conn).first(where: { $0.path == r.serverPath }) {
                guard listed.size <= DeployDiff.maxBytes else { return refused("deploy_diff_too_large") }
                // Not delivered: a link (FTP) or gone since the listing.
                guard let data = try await app.deployTransport.read(conn, paths: [r.serverPath])[r.serverPath] else { return refused("deploy_diff_unavailable") }
                server = data
            }
            guard repo != nil || server != nil else { return refused("deploy_diff_unavailable") }
            for data in [repo, server].compactMap({ $0 })
            where DeploySecretGuard.containsSecret(path: repoPath, data: data) || DeploySecretGuard.containsSecret(path: r.serverPath, data: data) {
                return refused("deploy_diff_secret")
            }
            let repoText = repo.flatMap(DeployDiff.text), serverText = server.flatMap(DeployDiff.text)
            let binary = (repo != nil && repoText == nil) || (server != nil && serverText == nil)
            return DeployDiffResult(ok: true, path: repoPath, serverPath: r.serverPath, repoText: binary ? nil : repoText,
                                    serverText: binary ? nil : serverText, repoEol: binary ? nil : repoText.map(DeployDiff.eol),
                                    serverEol: binary ? nil : serverText.map(DeployDiff.eol), binary: binary, repoSHA: binary ? nil : repo.map(Self.sha256),
                                    serverSHA: binary ? nil : server.map(Self.sha256), source: source.info)
        } catch let e as GitHubError {
            logGitHub(t, e)
            return refused(e.code)
        } catch let e as DeployTransportError {
            return refused(failure(t, e.code, "diff"))
        } catch let e as any AbortError where DeployRefusal.codes.contains(e.reason) {
            return refused(failure(t, e.reason, "diff"))
        }
    }
}

extension DeployController {
    @Sendable func diff(_ req: Request) async throws -> DeployDiffResult {
        let s = DeployService(app: req.application, user: try await req.requireUser())
        guard let id = req.parameters.get("targetID", as: UUID.self) else { throw Abort(.notFound) }
        let body: DeployDiffRequest
        do { body = try req.content.decode(DeployDiffRequest.self) } catch { throw Abort(.badRequest, reason: "deploy_diff_unavailable") }
        return try await s.diff(id, body)
    }
}
