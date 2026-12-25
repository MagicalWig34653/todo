import Fluent
import XCTest
@testable import TodoKit

/// `allOffEventLoop()` has to return exactly what `all()` returns (card D2B38E1E).
final class BulkReadTests: XCTestCase {
    func testReadsTheSameRowsAndColumnsAsFluent() async throws {
        let test = try await TestApp.make()
        let app = test.app
        let user = User(displayName: "Bulk", isAdmin: false)
        try await user.save(on: app.db)
        let project = Project(ownerID: try user.requireID(), parentID: nil, name: "Bulk")
        try await project.save(on: app.db)
        for index in 0..<3 {
            let task = TodoTask(ownerID: try user.requireID(), projectID: try project.requireID(), title: "Card \(index)",
                                details: "text \(index)", status: index == 0 ? "done" : "open")
            try await task.save(on: app.db)
        }
        let query = TodoTask.query(on: app.db).filter(\.$status != "done").sort(\.$title)
        let expected = try await query.copy().all()
        let actual = try await query.copy().allOffEventLoop()
        XCTAssertEqual(try actual.map(encoded), try expected.map(encoded))
        XCTAssertEqual(actual.map(\.title), ["Card 1", "Card 2"])
        let partial = try await TodoTask.query(on: app.db).field(\.$id).field(\.$title).sort(\.$title).allOffEventLoop()
        XCTAssertEqual(partial.map(\.title), ["Card 0", "Card 1", "Card 2"])
        await test.shutdown()
    }

    private func encoded(_ task: TodoTask) throws -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        return String(decoding: try encoder.encode(task), as: UTF8.self)
    }
}
