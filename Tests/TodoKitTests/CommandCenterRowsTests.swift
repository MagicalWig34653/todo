import Fluent
import XCTest
@testable import TodoKit

/// The slim reads of the command center return what the Fluent models hold, and nothing of other projects.
final class CommandCenterRowsTests: XCTestCase {
    func testRowsMatchTheModelsAndStayInTheirProjects() async throws {
        let test = try await TestApp.make()
        let db = test.app.db
        let user = User(displayName: "Rows", isAdmin: false)
        try await user.save(on: db)
        let owner = try user.requireID()
        let mine = Project(ownerID: owner, parentID: nil, name: "Mine"), theirs = Project(ownerID: owner, parentID: nil, name: "Other")
        try await mine.save(on: db)
        try await theirs.save(on: db)
        let project = try mine.requireID(), other = try theirs.requireID()
        let card = TodoTask(ownerID: owner, projectID: project, title: "Card", details: "long text", status: "done")
        card.assigneeID = owner
        let foreign = TodoTask(ownerID: owner, projectID: other, title: "Foreign")
        try await card.save(on: db)
        try await foreign.save(on: db)
        let id = try card.requireID()

        let rows = CommandCenterRows(db: db, projectIDs: [project])
        let tasks = try await rows.cards().tasks
        XCTAssertEqual(tasks.map(\.id), [id])
        let stored = try await TodoTask.find(id, on: db)
        let model = try XCTUnwrap(stored)
        XCTAssertEqual(tasks.first?.title, model.title)
        XCTAssertEqual(tasks.first?.status, model.status)
        XCTAssertEqual(tasks.first?.version, model.version)
        XCTAssertEqual(tasks.first?.assigneeID, owner)
        XCTAssertNil(tasks.first?.columnID)
        XCTAssertEqual(tasks.first?.createdAt, model.createdAt)
        XCTAssertEqual(tasks.first?.updatedAt, model.updatedAt)

        let none = try await CommandCenterRows(db: db, projectIDs: []).cards().tasks
        XCTAssertTrue(none.isEmpty)
        await test.shutdown()
    }
}

