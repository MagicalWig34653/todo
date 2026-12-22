import Crypto
import Fluent
import Foundation
import Vapor

// ADR 0041/0042 addendum, contracts/deploy.yaml 1.6.0 (card A291CAB7): the repo side of compare, pull, pull request and upload
// plan comes from GitHub when the caller sends no manifest. The same repositories and rights as for pull requests apply; the
// token for reading is limited to `contents: read`. Files are compared by their git blob id, so nothing is downloaded from
// GitHub unless its content is needed.

enum DeployGitLimits {
    /// Branches read for the choice in the clients and for the check of a commit given by id (GitHub's first page).
    static let branches = 100
    /// Branches that are asked one by one whether they hold such a commit.
    static let branchesSearched = 30
    static let maxRefName = 255
}

/// Which repository state a run used.
struct DeploySourceDTO: Content, Equatable {
    let repository: String
    /// What the caller chose (branch or commit id); the default branch when nothing was chosen.
    let ref: String
    let commit: String
    let defaultBranch: String
    /// Only such a commit can be the base of a pull request.
    let onDefaultBranch: Bool
    /// Committer date of the commit (ISO), when GitHub sent one; GitHub has no date per file.
    var committedAt: String? = nil
}

struct DeployGitHubInfo: Content {
    let ok: Bool
    var code: String?
    var repositories: [String]?
    var repository: String?
    var defaultBranch: String?
    var branches: [String]?
    /// There are more branches than listed; one of them can still be typed.
    var more: Bool?
}

/// A repository the project may use: allowed by the operator (old variables) or mapped by a person from their own installation.
struct DeployGitHubRoute: Sendable {
    let repository: String
    let mapping: GitHubProjectRepository?
    let connection: GitHubConnection?
}

/// A repository state, opened and resolved; `files` is the manifest (repo path -> file with its git blob id, no SHA-256).
struct DeployGitSource: Sendable {
    let info: DeploySourceDTO
    let files: [String: DeployManifestEntry]
    let client: GitHubRepoClient
    /// Committer date of the commit: a first upload takes older server files for the old state (card 2A06456E).
    var committedAt: Date? = nil
    var commitTitle: String? = nil
}

/// Branch names as git allows them; checked before they go into a URL.
enum GitRefName {
    static func isValid(_ s: String) -> Bool {
        guard !s.isEmpty, s.utf8.count <= DeployGitLimits.maxRefName, s != "@",
              !s.unicodeScalars.contains(where: { $0.value < 0x21 || $0.value == 0x7f || "\\~^:?*[".unicodeScalars.contains($0) }),
              s.utf8.first != UInt8(ascii: "-"), !s.contains(".."), !s.contains("@{"), s.utf8.last != UInt8(ascii: ".") else { return false }
        return DeployPath.segments(s, omittingEmptySubsequences: false).allSatisfy { !$0.isEmpty && !$0.hasPrefix(".") && !$0.hasSuffix(".lock") }
    }
    static func isHex(_ s: String) -> Bool { s.utf8.allSatisfy { (0x30...0x39).contains($0) || (0x61...0x66).contains($0) } }
}

extension DeployManifestEntry {
    /// These bytes are the repo file: by SHA-256 (manifest of the caller) or by git blob id (read from GitHub).
    func matches(_ data: Data) -> Bool {
        gitBlob.map { GitHubRepoClient.blobID(data) == $0 } ?? (DeployService.sha256(data) == sha256)
    }

    /// A file read from GitHub may be stored with LF or CRLF: server text equals it in either form. A caller's manifest names
    /// the bytes of the checkout, so only the server side is normalised there.
    func matchesIgnoringLineEndings(_ data: Data) -> Bool {
        if matches(data) { return true }
        guard let lf = DeployService.normalized(data) else { return false }
        return matches(lf) || (gitBlob != nil && matches(DeployEOL.toCRLF(lf)))
    }
}

extension GitHubRepoClient {
    /// Commits in the history of `commit` that changed `path`, newest first (card 6D52838B).
    func history(of path: String, at commit: String, limit: Int) async throws -> [String] {
        struct Entry: Decodable { let sha: String }
        var query = URLComponents()
        query.queryItems = [.init(name: "sha", value: commit), .init(name: "path", value: path), .init(name: "per_page", value: String(limit))]
        guard let encoded = query.percentEncodedQuery else { return [] }
        let entries = try await request(.GET, "/commits?\(encoded.replacingOccurrences(of: "+", with: "%2B"))", operation: "file-history", as: [Entry].self)
        return entries.map(\.sha).filter(Self.isObjectID)
    }

    /// The git blob id of `path` at `commit`; nil when it is no file there.
    func blobID(of path: String, at commit: String) async throws -> String? {
        struct Content: Decodable { let type: String; let sha: String }
        let allowed = CharacterSet.urlPathAllowed.subtracting(CharacterSet(charactersIn: "/?#;"))
        let escaped = path.split(separator: "/", omittingEmptySubsequences: false)
            .map { String($0).addingPercentEncoding(withAllowedCharacters: allowed) ?? "" }.joined(separator: "/")
        guard Self.isObjectID(commit) else { return nil }
        let c = try await request(.GET, "/contents/\(escaped)?ref=\(commit)", operation: "file-read", as: Content.self)
        return c.type == "file" && Self.isObjectID(c.sha) ? c.sha : nil
    }

    static func blobID(_ data: Data) -> String {
        Insecure.SHA1.hash(data: Data("blob \(data.count)\0".utf8) + data).map { String(format: "%02x", $0) }.joined()
    }

    /// Head commit of a branch; `nil` when there is no branch of that name.
    func head(ofBranch name: String) async throws -> String? {
        struct Object: Decodable { let sha: String }
        struct Ref: Decodable { let ref: String; let object: Object }
        guard GitRefName.isValid(name), let escaped = name.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) else { return nil }
        do {
            let ref = try await request(.GET, "/git/ref/heads/\(escaped)", operation: "ref-read", as: Ref.self)
            guard ref.ref == "refs/heads/\(name)", Self.isObjectID(ref.object.sha) else { return nil }
            return ref.object.sha
        } catch let e as GitHubError where e.status == 404 {
            return nil
        } catch let e as GitHubError where e.status == 200 {
            return nil   // an older GitHub answers a prefix of several branches with a list
        }
    }

    /// Full id of an abbreviated commit id; `nil` when GitHub knows none.
    func commit(abbreviated prefix: String) async throws -> String? {
        struct Commit: Decodable { let sha: String }
        do {
            let c = try await request(.GET, "/commits/\(prefix)", operation: "commit-find", as: Commit.self)
            return Self.isObjectID(c.sha) && c.sha.hasPrefix(prefix) ? c.sha : nil
        } catch let e as GitHubError where e.status == 404 || e.status == 422 { return nil }
    }

    func branches() async throws -> [(name: String, head: String)] {
        struct Commit: Decodable { let sha: String }
        struct Branch: Decodable { let name: String; let commit: Commit }
        return try await request(.GET, "/branches?per_page=\(DeployGitLimits.branches)", operation: "branches", as: [Branch].self)
            .filter { GitRefName.isValid($0.name) }.map { ($0.name, $0.commit.sha) }
    }

    /// Every ordinary file below a tree (symlinks and submodules are no files of the manifest).
    func files(ofTree sha: String) async throws -> [String: DeployManifestEntry] {
        struct Tree: Decodable { let tree: [GitHubTreeEntry]; let truncated: Bool? }
        let t = try await request(.GET, "/git/trees/\(sha)?recursive=1", operation: "tree-read", as: Tree.self)
        // A cut-off listing would show files as missing in the repository.
        guard t.truncated != true else { throw GitHubError(code: "deploy_github_repository_too_large", operation: "tree-read") }
        var out: [String: DeployManifestEntry] = [:]
        for e in t.tree where e.type == "blob" && (e.mode == "100644" || e.mode == "100755") {
            guard let size = e.size, size >= 0, Self.isObjectID(e.sha) else { throw GitHubError(code: "deploy_github_failed", operation: "tree-read") }
            guard DeployPath.isSafeRelative(e.path, allowEmpty: false) else { continue }
            out[e.path] = DeployManifestEntry(path: e.path, size: size, sha256: "", gitBlob: e.sha)
        }
        guard out.count <= DeployLimits.maxManifest else { throw GitHubError(code: "deploy_github_repository_too_large", operation: "tree-read") }
        return out
    }

    /// Content of a file, checked against its id.
    func blob(_ sha: String) async throws -> Data {
        struct Blob: Decodable { let content: String; let encoding: String }
        let b = try await request(.GET, "/git/blobs/\(sha)", operation: "blob-read", as: Blob.self)
        guard b.encoding == "base64", let data = Data(base64Encoded: b.content, options: .ignoreUnknownCharacters), Self.blobID(data) == sha else {
            throw GitHubError(code: "deploy_github_failed", operation: "blob-read")
        }
        return data
    }
}

extension DeployService {
    func githubConfig() throws -> GitHubAppConfig {
        switch app.githubApp {
        case .disabled: throw GitHubError(code: "deploy_github_not_configured", operation: "config")
        case .invalid: throw GitHubError(code: "deploy_github_config_invalid", operation: "config")
        case .enabled(let config): return config
        }
    }

    /// Only repositories that were allowed for exactly this project: by the operator (old variables) or by a person who connected
    /// their own installation and mapped it here. The installation may reach more.
    func githubRoutes(_ projectID: UUID, config: GitHubAppConfig) async throws -> [DeployGitHubRoute] {
        var allowed = config.installationID == nil ? [] : (config.repositories[projectID] ?? []).map {
            DeployGitHubRoute(repository: $0, mapping: nil, connection: nil) }
        for mapping in try await GitHubProjectRepository.query(on: db).filter(\.$projectID == projectID).sort(\.$createdAt).sort(\.$id).all() {
            // One repository is one entry; the operator's entry for the same one keeps working as before.
            guard !allowed.contains(where: { $0.repository.lowercased() == mapping.repository.lowercased() }),
                  let connection = try await GitHubConnection.find(mapping.connectionID, on: db) else { continue }
            allowed.append(DeployGitHubRoute(repository: mapping.repository, mapping: mapping, connection: connection))
        }
        return allowed
    }

    func githubRoute(_ routes: [DeployGitHubRoute], wanted: String?) throws -> DeployGitHubRoute {
        func refused(_ code: String) -> GitHubError { GitHubError(code: code, operation: "repository") }
        if let wanted {
            guard let match = routes.first(where: { $0.repository.lowercased() == wanted.lowercased() }) else { throw refused("deploy_github_repository_not_allowed") }
            return match
        }
        guard let first = routes.first else { throw refused("deploy_github_repository_not_allowed") }
        guard routes.count == 1 else { throw refused("deploy_github_repository_required") }
        return first
    }

    func githubOpen(_ route: DeployGitHubRoute, config: GitHubAppConfig, projectID: UUID, readOnly: Bool, pulls: Bool = false) async throws
        -> (client: GitHubRepoClient, info: (defaultBranch: String, isPrivate: Bool, id: Int?, fullName: String?)) {
        if let mapping = route.mapping, let connection = route.connection {
            // A person's own installation: GitHub and Todolino are asked again, every time (installation, repository, GitHub rights, project rights).
            return try await GitHubAccess.open(config: config, connection: connection, repository: route.repository, expectedRepositoryID: mapping.repositoryID,
                                               project: projectID, assignedBy: mapping.assignedBy, app: app, readOnly: readOnly, pulls: pulls)
        }
        let client = try await GitHubRepoClient.open(config: config, repository: route.repository, transport: app.githubTransport, readOnly: readOnly, pulls: pulls)
        return (client, try await client.info())
    }

    /// A branch name or a commit id (full or at least seven characters) as the commit of this repository.
    private static func resolve(_ ref: String, defaultBranch: String, client: GitHubRepoClient) async throws
        -> (ref: String, commit: String, onDefaultBranch: Bool) {
        func refused(_ code: String) -> GitHubError { GitHubError(code: code, operation: "ref-read") }
        let lower = ref.lowercased()
        var commit: String
        if GitHubRepoClient.isObjectID(lower) {
            commit = lower
        } else {
            guard GitRefName.isValid(ref) else { throw refused("deploy_github_ref_invalid") }
            if let head = try await client.head(ofBranch: ref) {
                if ref == defaultBranch { return (ref, head, true) }
                return (ref, head, try await client.branch(defaultBranch, contains: head))
            }
            guard (7..<40).contains(lower.utf8.count), GitRefName.isHex(lower) else { throw refused("deploy_github_branch_missing") }
            guard let full = try await client.commit(abbreviated: lower) else { throw refused("deploy_github_commit_missing") }
            commit = full
        }
        do { _ = try await client.tree(ofCommit: commit) }
        catch let e as GitHubError where e.status == 404 || e.status == 422 { throw refused("deploy_github_commit_missing") }
        if try await client.branch(defaultBranch, contains: commit) { return (commit, commit, true) }
        // GitHub also answers for commits that only a fork holds: such a commit is not a state of this repository.
        let branches = try await client.branches()
        if branches.contains(where: { $0.head == commit }) { return (commit, commit, false) }
        for branch in branches.filter({ $0.name != defaultBranch }).prefix(DeployGitLimits.branchesSearched)
        where try await client.branch(branch.name, contains: commit) { return (commit, commit, false) }
        throw refused("deploy_github_commit_foreign")
    }

    /// The manifest of a repository state of the target's project. Every refusal is a `GitHubError` with a fixed code.
    func githubSource(_ t: DeployTarget, repository: String?, ref: String?) async throws -> DeployGitSource {
        // Refused before GitHub is asked.
        if let ref, !GitHubRepoClient.isObjectID(ref.lowercased()), !GitRefName.isValid(ref) {
            throw GitHubError(code: "deploy_github_ref_invalid", operation: "ref-read")
        }
        let config = try githubConfig()
        let route = try githubRoute(try await githubRoutes(t.projectID, config: config), wanted: repository)
        let (client, remote) = try await githubOpen(route, config: config, projectID: t.projectID, readOnly: true)
        let resolved = try await Self.resolve(ref ?? remote.defaultBranch, defaultBranch: remote.defaultBranch, client: client)
        let commit = try await client.read(commit: resolved.commit)
        let files = try await client.files(ofTree: commit.tree)
        return DeployGitSource(info: DeploySourceDTO(repository: route.repository, ref: resolved.ref, commit: resolved.commit,
                                                     defaultBranch: remote.defaultBranch, onDefaultBranch: resolved.onDefaultBranch,
                                                     committedAt: commit.date.map { ISO8601DateFormatter().string(from: $0) }),
                               files: files, client: client, committedAt: commit.date, commitTitle: commit.title)
    }

    /// For the choice in the clients: the repositories of the target's project and the branches of one of them.
    func githubInfo(_ id: UUID, repository: String?) async throws -> DeployGitHubInfo {
        let t = try await target(id, role: .edit)
        var names: [String] = []
        do {
            let config = try githubConfig()
            let routes = try await githubRoutes(t.projectID, config: config)
            names = routes.map(\.repository)
            let route = try githubRoute(routes, wanted: repository ?? names.first)
            let (client, remote) = try await githubOpen(route, config: config, projectID: t.projectID, readOnly: true)
            let all = try await client.branches()
            let others = all.map(\.name).filter { $0 != remote.defaultBranch }.sorted()
            return DeployGitHubInfo(ok: true, repositories: names, repository: route.repository, defaultBranch: remote.defaultBranch,
                                    branches: [remote.defaultBranch] + others, more: all.count >= DeployGitLimits.branches)
        } catch let e as GitHubError {
            logGitHub(t, e)
            return DeployGitHubInfo(ok: false, code: e.code, repositories: names.isEmpty ? nil : names)
        }
    }

    func logGitHub(_ t: DeployTarget, _ e: GitHubError) {
        app.logger.warning("deploy github call failed", metadata: ["target": .string(t.id?.uuidString ?? "-"), "operation": .string(e.operation),
                                                                   "status": .stringConvertible(e.status), "code": .string(e.code)])
    }
}

extension DeployController {
    @Sendable func github(_ req: Request) async throws -> DeployGitHubInfo {
        let s = DeployService(app: req.application, user: try await req.requireUser())
        guard let id = req.parameters.get("targetID", as: UUID.self) else { throw Abort(.notFound) }
        return try await s.githubInfo(id, repository: req.query[String.self, at: "repository"])
    }
}
