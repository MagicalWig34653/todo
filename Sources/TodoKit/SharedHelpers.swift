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
