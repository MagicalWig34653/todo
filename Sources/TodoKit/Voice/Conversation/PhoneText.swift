import Foundation

/// Card texts on their way to a voice: no IDs, card codes, commit hashes or markup are ever read out.
enum PhoneText {
    private static let patterns: [(String, String)] = [
        (#"```[\s\S]*?```"#, " "),
        (#"!?\[([^\]]*)\]\([^)]*\)"#, "$1"),
        (#"https?://\S+"#, " "),
        (#"\b[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\b"#, " "),
        (#"\bf-[0-9a-f]{6,}\b"#, " "),
        // Short card IDs and commit hashes: hex with at least one digit, and a letter or all eight characters of a card code.
        (#"\b(?=[0-9a-fA-F]*[0-9])(?=[0-9a-fA-F]*[a-fA-F])[0-9a-fA-F]{6,40}\b"#, " "),
        (#"\b[0-9]{8}\b"#, " "),
        (#"(?:\b(?:PR|Commit|SHA)\s*)?(?:[\w-]+)?#[0-9]+\b"#, " "),
        (#"\b(?:PR|Commit|SHA)\b(?=\s*[,.;:)]|\s*$)"#, " "),
        (#"(?m)^\s*(?:#{1,6}|[-*>]|[0-9]+\.)\s+"#, ""),
        (#"[*_`|]+"#, ""),
        (#"\(\s*[,;]?\s*\)"#, " "),
        (#"\s*,(?=\s*[,.])"#, ""),
    ]

    static func spoken(_ text: String, limit: Int = 300) -> String {
        var out = text
        for (pattern, replacement) in patterns {
            out = out.replacingOccurrences(of: pattern, with: replacement, options: .regularExpression)
        }
        out = out.split(whereSeparator: \.isWhitespace).joined(separator: " ")
            .replacingOccurrences(of: " .", with: ".").replacingOccurrences(of: " ,", with: ",")
        return out.shortened(limit)
    }

    /// Every string of a tool result.
    static func spoken(_ value: Any) -> Any {
        if let s = value as? String { return spoken(s, limit: 1000) }
        if let a = value as? [Any] { return a.map { spoken($0) } }
        if let o = value as? [String: Any] { return o.mapValues { spoken($0) } }
        return value
    }
}
