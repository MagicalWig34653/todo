import Foundation

/// Extracts static paths from PHP include and require statements. Dynamic references, absolute paths and PHP's custom include_path
/// are outside this check. The HTTP probe exercises runtime dependencies when a target has a check URL.
enum DeployPHPDependencies {
    private static let tokens = try! NSRegularExpression(
        pattern: #"(?is)<\?php\b|<\?=|\?>|/\*.*?\*/|(?://|#)[^\r\n]*|<<<[ \t]*['"]?(\w+)['"]?[^\r\n]*\R.*?^\h*\1\b(?-s:[^\r\n]*)|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[a-z_][a-z_0-9]*|->|::|[^\s]"#,
        options: [.anchorsMatchLines]
    )

    /// One include or require: the server paths PHP would try and whether the code copes without the file.
    struct Reference {
        let candidates: [String]
        let optional: Bool
    }

    static func requiredPaths(in file: DeployUploadFile) -> [[String]] {
        references(in: file).filter { !$0.optional }.map(\.candidates)
    }

    static func references(in file: DeployUploadFile) -> [Reference] {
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
        let guards = guardedBlocks(parts, folder)
        return parts.indices.compactMap { index in
            let verb = parts[index].lowercased()
            guard ["require", "require_once", "include", "include_once"].contains(verb),
                  index == 0 || !["->", "::", "$"].contains(parts[index - 1]) else { return nil }
            var i = index + 1
            let parenthesized = i < parts.count && parts[i] == "("
            if parenthesized { i += 1 }
            guard let candidates = staticPath(parts, &i, folder) else { return nil }
            if parenthesized {
                guard i < parts.count, parts[i] == ")" else { return nil }
                i += 1
            }
            guard i == parts.count || [";", ")", ",", "}"].contains(parts[i]) else { return nil }
            // `@include` stays silent when the file is not there; `@require` still stops the page.
            let silenced = index > 0 && parts[index - 1] == "@" && verb.hasPrefix("include")
            return Reference(candidates: candidates, optional: silenced || guards.contains { $0.body.contains(index) && $0.paths.contains(candidates) })
        }
    }

    /// A literal path, optionally after `__DIR__`, `dirname(__FILE__)` or `dirname(__DIR__)`, starting at `i`.
    private static func staticPath(_ parts: [String], _ i: inout Int, _ folder: [String]) -> [String]? {
        func take(_ expected: String) -> Bool {
            guard i < parts.count, parts[i].lowercased() == expected else { return false }
            i += 1
            return true
        }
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
        if let root {
            guard path.hasPrefix("/") else { return nil }
            return normalize(root, String(path.dropFirst())).map { [$0] }
        }
        guard !path.hasPrefix("/") else { return nil }
        let roots = path.hasPrefix("./") || path.hasPrefix("../") ? [folder] : [folder, []]
        let candidates = roots.compactMap { normalize($0, path) }
        return candidates.isEmpty ? nil : candidates
    }

    /// The bodies of every `if (is_file|file_exists|is_readable(<path>) [&& …])` with the paths they check. A condition that can
    /// hold without the file (`!`, `||`, a comparison around the call) guards nothing.
    private static func guardedBlocks(_ parts: [String], _ folder: [String]) -> [(body: Range<Int>, paths: [[String]])] {
        /// Index of the bracket that closes the one at `open`.
        func closing(_ open: Int) -> Int {
            var depth = 0
            for i in open..<parts.count {
                if ["(", "{"].contains(parts[i]) { depth += 1 }
                if [")", "}"].contains(parts[i]) { depth -= 1 }
                if depth == 0 { return i }
            }
            return parts.count
        }
        return parts.indices.compactMap { index in
            guard ["if", "elseif"].contains(parts[index].lowercased()), index + 1 < parts.count, parts[index + 1] == "(" else { return nil }
            let end = closing(index + 1)
            guard end + 1 < parts.count else { return nil }

            var conjuncts: [[String]] = [[]]
            var depth = 0
            for part in parts[(index + 2)..<end] {
                if part == "(" { depth += 1 }
                if part == ")" { depth -= 1 }
                if depth == 0 && ["|", "or", "xor", "?"].contains(part.lowercased()) { return nil }
                if depth == 0 && ["&", "and"].contains(part.lowercased()) { conjuncts.append([]) } else { conjuncts[conjuncts.count - 1].append(part) }
            }
            let paths = conjuncts.compactMap { conjunct -> [String]? in
                let call = Array(conjunct.first == "\\" ? conjunct.dropFirst() : conjunct[...])
                guard call.count > 3, ["is_file", "file_exists", "is_readable"].contains(call[0].lowercased()), call[1] == "(" else { return nil }
                var i = 2
                guard let path = staticPath(call, &i, folder), i == call.count - 1, call[i] == ")" else { return nil }
                return path
            }
            guard !paths.isEmpty else { return nil }

            let start = end + 1
            var stop = start
            if parts[start] == "{" {
                stop = closing(start)
            } else if parts[start] == ":" {
                // A nested `if … :` ends the block early, which only makes the check stricter.
                while stop < parts.count && !["else", "elseif", "endif"].contains(parts[stop].lowercased()) { stop += 1 }
            } else {
                var depth = 0
                while stop < parts.count {
                    if ["(", "{"].contains(parts[stop]) { depth += 1 }
                    if [")", "}"].contains(parts[stop]) { depth -= 1 }
                    if depth == 0 && [";", "}"].contains(parts[stop]) { break }
                    stop += 1
                }
            }
            return (start..<min(stop + 1, parts.count), paths)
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
    /// A missing file stops the run only when the code cannot do without it and an upload could bring it (`DeployRules.keepsOut`).
    static func waves(_ uploads: [DeployUploadFile], existing: Set<String>,
                      keptOut: ([String]) -> Bool = { _ in false }) throws -> [[DeployUploadFile]] {
        let uploading = Set(uploads.map(\.path))
        var unresolved: [String: Set<String>] = [:]
        for file in uploads {
            var dependencies = Set<String>()
            for reference in references(in: file) {
                guard let path = reference.candidates.first(where: { uploading.contains($0) || existing.contains($0) }) else {
                    if reference.optional || keptOut(reference.candidates) { continue }
                    throw DeployTransportError(code: "deploy_dependency_missing", path: reference.candidates[0])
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
