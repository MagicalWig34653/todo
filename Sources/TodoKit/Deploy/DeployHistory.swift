import Foundation

/// Card 6D52838B (Lino 5.12.): what the repository already knows is no change on the server. A server file whose content is a
/// version of its repo file in the git history of the uploaded commit (an older state, or server changes that were pulled and
/// merged) is replaced without a lock; only content found nowhere in that history locks. Compared by git blob id, which the
/// server computes from the bytes it read, so nothing is downloaded from GitHub. Bounded; whatever GitHub does not answer stays
/// unknown and keeps its lock.
enum DeployHistory {
    /// Versions of one file that are looked at, newest first.
    static let versionsPerFile = 10
    /// GitHub calls for one plan or compare.
    static let maxCalls = 60
    /// Compare: conflicting files read again for the check, and their bytes.
    static let compareFiles = 24
    static let compareBytes = 2 * 1024 * 1024
    /// Locks that a version from the history lifts. `server_deleted`, `symlink` and `unverified` stay.
    static let reasons: Set<String> = ["server_changed", "unknown_server_state", "server_newer"]

    /// The git blob ids the server bytes stand for: as they are, with LF and with CRLF line endings.
    static func blobIDs(_ data: Data) -> Set<String> {
        var ids: Set<String> = [GitHubRepoClient.blobID(data)]
        if let lf = DeployService.normalized(data) {
            ids.insert(GitHubRepoClient.blobID(lf))
            ids.insert(GitHubRepoClient.blobID(DeployEOL.toCRLF(lf)))
        }
        return ids
    }

    /// The locked files of a plan whose server content was read.
    static func candidates(_ blockers: [DeployBlocker], contents: [String: Data]) -> [(serverPath: String, repoPath: String, data: Data)] {
        blockers.filter { reasons.contains($0.reason) }.compactMap { b in contents[b.serverPath].map { (b.serverPath, b.path, $0) } }
    }

    /// Server paths whose content is a version of their repo file in the history of `commit`.
    static func known(_ files: [(serverPath: String, repoPath: String, data: Data)], client: GitHubRepoClient, commit: String) async -> Set<String> {
        var calls = 0
        var out = Set<String>()
        for file in files.sorted(by: { $0.serverPath < $1.serverPath }) where calls < maxCalls {
            calls += 1
            guard let commits = try? await client.history(of: file.repoPath, at: commit, limit: versionsPerFile) else { continue }
            let wanted = blobIDs(file.data)
            for c in commits where calls < maxCalls {
                calls += 1
                if let id = try? await client.blobID(of: file.repoPath, at: c), wanted.contains(id) {
                    out.insert(file.serverPath)
                    break
                }
            }
        }
        return out
    }
}
