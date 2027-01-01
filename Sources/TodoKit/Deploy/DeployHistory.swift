import Foundation

/// A commit never changes, so the last change of a path in it is asked once.
actor DeployFileDates {
    static let shared = DeployFileDates()
    private var known: [String: Date] = [:]
    func date(_ key: String) -> Date? { known[key] }
    func keep(_ date: Date, for key: String) {
        if known.count >= 20_000 { known.removeAll() }
        known[key] = date
    }
}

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

    /// Card FCA347CA: per server path the date a server file is measured against, the last commit of its own repo file, never
    /// the head of the branch (a later merge made every newer server file look old). A server file newer than the head is newer
    /// than every commit in it and needs no question. Bounded; a file without an answer has no date and stays a conflict.
    static let datesPerRun = 500

    static func fileDates(_ files: [(serverPath: String, repoPath: String, modified: Date)], client: GitHubRepoClient,
                          commit: String, head: Date) async -> [String: Date] {
        var out: [String: Date] = [:]
        var open: [(serverPath: String, repoPath: String)] = []
        for file in files.sorted(by: { $0.serverPath < $1.serverPath }) {
            if file.modified > head { out[file.serverPath] = head }
            else if let known = await DeployFileDates.shared.date("\(commit) \(file.repoPath)") { out[file.serverPath] = known }
            else if open.count < datesPerRun { open.append((file.serverPath, file.repoPath)) }
        }
        for start in stride(from: 0, to: open.count, by: 8) {
            let dates = await withTaskGroup(of: (String, String, Date?).self) { group in
                for file in open[start..<min(start + 8, open.count)] {
                    group.addTask {
                        let text = try? await client.lastChange(of: file.repoPath, at: commit)
                        return (file.serverPath, file.repoPath, text.flatMap { ISO8601DateFormatter().date(from: $0) })
                    }
                }
                return await group.reduce(into: []) { $0.append($1) }
            }
            for (serverPath, repoPath, date) in dates {
                guard let date else { continue }
                out[serverPath] = date
                await DeployFileDates.shared.keep(date, for: "\(commit) \(repoPath)")
            }
        }
        return out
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
