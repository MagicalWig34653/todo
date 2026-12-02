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

    func apply(repo: Data, server: Data) throws -> Data {
        guard repo.count <= DeployDiff.maxBytes, server.count <= DeployDiff.maxBytes,
              DeployService.sha256(repo) == repoSHA, DeployService.sha256(server) == serverSHA,
              let local = DeployDiff.text(repo), let remote = DeployDiff.text(server) else {
            throw Abort(.conflict, reason: "deploy_plan_stale")
        }

        // Keep all untouched bytes, including CRLF and mixed line endings. On replacement lines use
        // the server's line endings so a partial upload does not normalize the rest of the file.
        let localLines = Self.lines(local)
        var remoteLines = Self.lines(remote)
        guard repoStart >= 0, repoStart <= localLines.count, repoCount >= 0, repoCount <= localLines.count - repoStart,
              serverStart >= 0, serverStart <= remoteLines.count, serverCount >= 0, serverCount <= remoteLines.count - serverStart,
              repoCount > 0 || serverCount > 0 else {
            throw Abort(.badRequest, reason: "deploy_selection_invalid")
        }
        let eol = DeployDiff.eol(remote) == "crlf" ? "\r\n" : "\n"
        let end = serverStart + serverCount
        let replacing = localLines[repoStart..<(repoStart + repoCount)].map { line in
            line.utf8.last == 10 ? String(line.dropLast()) + eol : line
        }
        remoteLines.replaceSubrange(serverStart..<end, with: replacing)
        for i in remoteLines.indices.dropLast() where remoteLines[i].utf8.last != 10 { remoteLines[i] += eol }
        return Data(remoteLines.joined().utf8)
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
