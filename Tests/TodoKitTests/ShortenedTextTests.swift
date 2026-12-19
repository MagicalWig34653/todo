import XCTest
@testable import TodoKit

/// Card 05A931DF: shortening a text with "…" exists exactly once.
final class ShortenedTextTests: XCTestCase {
    func testResultNeverExceedsLimit() {
        XCTAssertEqual("abcde".shortened(5), "abcde")
        XCTAssertEqual("abcdef".shortened(5), "abcd…")
        XCTAssertEqual("".shortened(5), "")
        XCTAssertEqual("ab cdef".shortened(4), "ab…")
    }

    func testCountsUmlautsAndEmojiAsOneCharacter() {
        XCTAssertEqual("Ärger👨‍👩‍👧x".shortened(6), "Ärger…")
        XCTAssertEqual("Ärge👨‍👩‍👧xy".shortened(6), "Ärge👨‍👩‍👧…")
    }

    func testSingleLineCollapsesLineBreaksAndSpaces() {
        XCTAssertEqual(" a\n\n b \t c ".shortened(10, singleLine: true), "a b c")
        XCTAssertEqual("a\nb".shortened(10), "a\nb")
    }

    func testNoSecondImplementationInSources() throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
            .appendingPathComponent("../../Sources").standardizedFileURL
        let pattern = try NSRegularExpression(pattern: #"prefix\(.*(\+ *"…"|\\\(.*\)…)"#)
        let files = try XCTUnwrap(FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil))
        var scanned = 0, hits: [String] = []
        for case let file as URL in files where file.pathExtension == "swift" && file.lastPathComponent != "SharedHelpers.swift" {
            scanned += 1
            for (i, line) in try String(contentsOf: file, encoding: .utf8).components(separatedBy: "\n").enumerated()
            where pattern.firstMatch(in: line, range: NSRange(line.startIndex..., in: line)) != nil {
                hits.append("\(file.lastPathComponent):\(i + 1)")
            }
        }
        XCTAssertGreaterThan(scanned, 100)
        XCTAssertEqual(hits.sorted(), [], "use String.shortened(_:singleLine:)")
    }
}
