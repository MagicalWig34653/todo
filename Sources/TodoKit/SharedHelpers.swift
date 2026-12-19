import Fluent
import Vapor

/// Trims a name or title; empty or longer than `max` characters is refused with `reason` (400).
func boundedText(_ raw: String, max: Int = 200, reason: String = "invalid_name") throws -> String {
    let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !value.isEmpty, value.count <= max else { throw Abort(.badRequest, reason: reason) }
    return value
}

extension Array {
    /// Consecutive pieces of at most `size` elements, for bounded `IN` queries.
    func chunked(into size: Int) -> [[Element]] {
        stride(from: 0, to: count, by: size).map { Array(self[$0..<Swift.min($0 + size, count)]) }
    }
}

/// An outbound API base URL: HTTPS only (credentials go there); plain HTTP just to the own machine (test doubles, E2E).
/// Trailing slashes are dropped. nil = not usable. The one check for the Anthropic and GitHub API addresses.
func validAPIBaseURL(_ s: String) -> String? {
    guard let c = URLComponents(string: s), let scheme = c.scheme, let host = c.host, !host.isEmpty,
          c.user == nil, c.password == nil, c.query == nil, c.fragment == nil,
          scheme == "https" || (scheme == "http" && ["127.0.0.1", "localhost"].contains(host)) else { return nil }
    var out = s
    while out.hasSuffix("/") { out.removeLast() }
    return out
}

extension Project {
    /// The project plus all its descendants (a grant on a project is inherited by its sub-projects).
    static func subtree(of root: UUID, on db: any Database) async throws -> Set<UUID> {
        var children: [UUID: [UUID]] = [:]
        for p in try await Project.query(on: db).all() {
            if let parent = p.parentID, let pid = p.id { children[parent, default: []].append(pid) }
        }
        var result: Set<UUID> = [root]
        var queue = [root]
        while let next = queue.popLast() {
            for child in children[next] ?? [] where result.insert(child).inserted { queue.append(child) }
        }
        return result
    }
}

extension String {
    /// At most `limit` characters; longer text ends with "…" (counted). The only place that shortens text this way.
    /// `singleLine` first turns every run of whitespace and line breaks into one space and trims the ends.
    func shortened(_ limit: Int, singleLine: Bool = false) -> String {
        let text = singleLine ? split(whereSeparator: \.isWhitespace).joined(separator: " ") : self
        guard text.count > limit else { return text }
        var head = text.prefix(limit - 1)
        while head.last?.isWhitespace == true { head.removeLast() }
        return head + "…"
    }
}
