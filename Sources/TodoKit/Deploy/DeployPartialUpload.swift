import Foundation
import Vapor

/// A section of a checked diff, addressed by the line ranges of the exact snapshots returned to the browser.
struct DeployPartialUpload: Decodable, Sendable {
    let path: String
    let repoSHA: String
    let serverSHA: String
    let repoStart: Int
    let repoCount: Int
    let serverStart: Int
    let serverCount: Int

    /// A section that no longer fits is an answer with `ok=false`, like the other refusals of a pull.
    static let codes: Set<String> = ["deploy_plan_stale", "deploy_selection_invalid"]

    func apply(repo: Data, server: Data) throws -> Data {
        guard repo.count <= DeployDiff.maxBytes, server.count <= DeployDiff.maxBytes,
              DeployService.sha256(repo) == repoSHA, DeployService.sha256(server) == serverSHA,
              let local = DeployDiff.text(repo), let remote = DeployDiff.text(server) else {
            throw Abort(.conflict, reason: "deploy_plan_stale")
        }

        guard let bytes = Self.splice(local, into: remote, [(repoStart, repoCount, serverStart, serverCount)]) else {
            throw Abort(.badRequest, reason: "deploy_selection_invalid")
        }
        return bytes
    }

    /// The other direction (card 491F9845 "Blöcke holen"): the chosen sections of the server file go into the repository file,
    /// everything else stays byte for byte as in the repository. All sections address the same two snapshots and must not overlap.
    static func pull(_ sections: [DeployPartialUpload], repo: Data, server: Data) throws -> Data {
        guard repo.count <= DeployDiff.maxBytes, server.count <= DeployDiff.maxBytes,
              let local = DeployDiff.text(repo), let remote = DeployDiff.text(server),
              sections.allSatisfy({ $0.repoSHA == DeployService.sha256(repo) && $0.serverSHA == DeployService.sha256(server) }) else {
            throw Abort(.conflict, reason: "deploy_plan_stale")
        }
        guard let bytes = splice(remote, into: local, sections.map { ($0.serverStart, $0.serverCount, $0.repoStart, $0.repoCount) }) else {
            throw Abort(.badRequest, reason: "deploy_selection_invalid")
        }
        return bytes
    }

    /// Replaces line ranges of `base` with line ranges of `donor`; nil for ranges outside a file, empty or overlapping ones.
    /// Keeps all untouched bytes, including CRLF and mixed line endings. Replacement lines use the line endings of `base`, so a
    /// section does not normalize the rest of the file.
    private static func splice(_ donor: String, into base: String,
                               _ sections: [(donorStart: Int, donorCount: Int, baseStart: Int, baseCount: Int)]) -> Data? {
        let donorLines = lines(donor)
        var result = lines(base)
        var donorEnd = 0, baseEnd = 0
        let sorted = sections.sorted { ($0.baseStart, $0.donorStart) < ($1.baseStart, $1.donorStart) }
        for s in sorted {
            guard s.donorStart >= donorEnd, s.donorStart <= donorLines.count, s.donorCount >= 0, s.donorCount <= donorLines.count - s.donorStart,
                  s.baseStart >= baseEnd, s.baseStart <= result.count, s.baseCount >= 0, s.baseCount <= result.count - s.baseStart,
                  s.donorCount > 0 || s.baseCount > 0 else { return nil }
            donorEnd = s.donorStart + s.donorCount
            baseEnd = s.baseStart + s.baseCount
        }
        let eol = DeployDiff.eol(base) == "crlf" ? "\r\n" : "\n"
        // From the end, so the line numbers of the sections before stay valid.
        for s in sorted.reversed() {
            let replacing = donorLines[s.donorStart..<(s.donorStart + s.donorCount)].map { line in
                line.utf8.last == 10 ? String(line.dropLast()) + eol : line
            }
            result.replaceSubrange(s.baseStart..<(s.baseStart + s.baseCount), with: replacing)
        }
        for i in result.indices.dropLast() where result[i].utf8.last != 10 { result[i] += eol }
        return Data(result.joined().utf8)
    }

    private static func lines(_ text: String) -> [String] {
        let data = Data(text.utf8)
        return data.split(separator: 10, omittingEmptySubsequences: false).compactMap { part in
            let last = part.endIndex == data.endIndex
            if last && part.isEmpty { return nil }
            let line = String(decoding: part, as: UTF8.self)
            return last ? line : line + "\n"
        }
    }
}
