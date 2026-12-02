import Foundation

/// Extracts static paths from PHP include and require statements. Dynamic references, absolute paths and PHP's custom include_path
/// are outside this check. The HTTP probe exercises runtime dependencies when a target has a check URL.
enum DeployPHPDependencies {
    private static let tokens = try! NSRegularExpression(
        pattern: #"(?is)<\?php\b|<\?=|\?>|/\*.*?\*/|(?://|#)[^\r\n]*|<<<[ \t]*['"]?(\w+)['"]?[^\r\n]*\R.*?^\h*\1\b(?-s:[^\r\n]*)|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[a-z_][a-z_0-9]*|->|::|[^\s]"#,
        options: [.anchorsMatchLines]
    )

    static func requiredPaths(in file: DeployUploadFile) -> [[String]] {
        guard file.path.lowercased().hasSuffix(".php"), let text = String(data: file.data, encoding: .utf8) else { return [] }
        var php = false
        let parts = tokens.matches(in: text, range: NSRange(text.startIndex..., in: text)).compactMap { match -> String? in
            guard let range = Range(match.range, in: text) else { return nil }
            let token = String(text[range])
            switch token.lowercased() {
            case "<?php", "<?=": php = true; return nil
            case "?>": php = false; return nil
            default:
                if !php || token.hasPrefix("//") || token.hasPrefix("/*") || token.hasPrefix("#") { return nil }
                return token
            }
        }
        let folder = file.path.split(separator: "/").dropLast().map(String.init)
        return parts.indices.compactMap { index in
            guard ["require", "require_once", "include", "include_once"].contains(parts[index].lowercased()),
                  index == 0 || !["->", "::", "$"].contains(parts[index - 1]) else { return nil }
            var i = index + 1
            func take(_ expected: String) -> Bool {
                guard i < parts.count, parts[i].lowercased() == expected else { return false }
                i += 1
                return true
            }
            let parenthesized = take("(")
            let expressionStart = i
            var root: [String]? = nil
            if take("__dir__") {
                root = folder
            } else if take("dirname") && take("(") {
                if take("__file__") && take(")") {
                    root = folder
                } else if take("__dir__") && take(")"), !folder.isEmpty {
                    root = Array(folder.dropLast())
                }
            }
            if root != nil && !take(".") { return nil }
            if root == nil { i = expressionStart }
            guard i < parts.count else { return nil }
            let literal = parts[i]
            guard literal.count >= 3, let quote = literal.first, quote == "'" || quote == "\"", literal.last == quote else { return nil }
            let path = String(literal.dropFirst().dropLast())
            guard !path.contains("\\"), !path.contains(":"), !(quote == "\"" && path.contains("$")) else { return nil }
            i += 1
            if parenthesized && !take(")") { return nil }
            guard i == parts.count || [";", ")", ",", "}"].contains(parts[i]) else { return nil }
            if let root {
                guard path.hasPrefix("/") else { return nil }
                return normalize(root, String(path.dropFirst())).map { [$0] }
            }
            guard !path.hasPrefix("/") else { return nil }
            let roots = path.hasPrefix("./") || path.hasPrefix("../") ? [folder] : [folder, []]
            let candidates = roots.compactMap { normalize($0, path) }
            return candidates.isEmpty ? nil : candidates
        }
    }

    private static func normalize(_ folder: [String], _ path: String) -> String? {
        var parts = folder
        for part in path.split(separator: "/") {
            if part == "." { continue }
            if part == ".." {
                guard !parts.isEmpty else { return nil }
                parts.removeLast()
            } else {
                parts.append(String(part))
            }
        }
        let result = parts.joined(separator: "/")
        return DeployPath.isSafeRelative(result, allowEmpty: false) ? result : nil
    }

    /// Each wave is independent. A transport may upload in any order within a wave.
    static func waves(_ uploads: [DeployUploadFile], existing: Set<String>) throws -> [[DeployUploadFile]] {
        let uploading = Set(uploads.map(\.path))
        var unresolved: [String: Set<String>] = [:]
        for file in uploads {
            var dependencies = Set<String>()
            for candidates in requiredPaths(in: file) {
                guard let path = candidates.first(where: { uploading.contains($0) || existing.contains($0) }) else {
                    throw DeployTransportError(code: "deploy_dependency_missing", path: candidates[0])
                }
                if path != file.path && uploading.contains(path) { dependencies.insert(path) }
            }
            unresolved[file.path] = dependencies
        }

        var waves: [[DeployUploadFile]] = []
        var remaining = uploads
        var sent = Set<String>()
        while !remaining.isEmpty {
            let wave = remaining.filter { unresolved[$0.path]?.isSubset(of: sent) == true }
            guard !wave.isEmpty else { throw DeployTransportError(code: "deploy_dependency_cycle", path: remaining.first?.path) }
            waves.append(wave)
            sent.formUnion(wave.map(\.path))
            remaining.removeAll { sent.contains($0.path) }
        }
        return waves
    }
}
