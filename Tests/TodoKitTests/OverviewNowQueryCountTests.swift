import Fluent
import XCTVapor
@testable import TodoKit

/// `overview/now` asked the database three times per visible project for its builds and activity (about 75 of 100
/// statements with 25 projects). The number of statements must not grow with the number of projects.
final class OverviewNowQueryCountTests: XCTestCase {
    private static func addProject(_ name: String, owner: UUID, on db: any Database) async throws -> UUID {
        let project = Project(ownerID: owner, parentID: nil, name: name)
        try await project.save(on: db)
        return try project.requireID()
    }

    private static func addCard(_ title: String, project: UUID, owner: UUID, on db: any Database) async throws -> UUID {
        let card = TodoTask(ownerID: owner, projectID: project, title: title)
        try await card.save(on: db)
        return try card.requireID()
    }

    /// Saved twice: the first save stamps `created_at`, the second puts it `ago` seconds into the past.
    private static func addBuild(_ label: String, task: UUID, ago: TimeInterval, owner: UUID, on db: any Database) async throws -> UUID {
        let build = BuildArtifact()
        build.attachmentID = UUID(); build.taskID = task; build.buildID = label; build.label = label
        build.createdByType = .person; build.createdByID = owner
        try await build.save(on: db)
        build.createdAt = Date().addingTimeInterval(-ago); try await build.save(on: db)
        return try build.requireID()
    }

    private static func addEvent(_ kind: String, sequence: Int, task: UUID, ago: TimeInterval, subject: UUID? = nil, owner: UUID, on db: any Database) async throws {
        let event = ActivityEvent()
        event.taskID = task; event.sequence = sequence; event.actorType = .person; event.actorID = owner; event.kind = kind; event.subjectID = subject
        try await event.save(on: db)
        event.createdAt = Date().addingTimeInterval(-ago); try await event.save(on: db)
    }

    func testStatementsDoNotGrowWithProjectsAndEveryProjectKeepsItsNewestEntries() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let user = User(displayName: "Alice", isAdmin: false)
        try await user.save(on: t.app.db)
        let owner = try user.requireID()
        let history = QueryHistory()
        let counted = try XCTUnwrap(t.app.databases.database(logger: t.app.logger, on: t.app.eventLoopGroup.next(), history: history))

        /// Project number `index`: 7 builds (b0 newest) and 13 events (e0 newest), the newest event is about build b0.
        func fill(_ index: Int) async throws -> UUID {
            let project = try await Self.addProject("P\(index)", owner: owner, on: t.app.db)
            let card = try await Self.addCard("Card \(index)", project: project, owner: owner, on: t.app.db)
            var newest: UUID?
            for n in 0..<7 {
                let id = try await Self.addBuild("p\(index)-b\(n)", task: card, ago: Double(100 + n * 10 + index), owner: owner, on: t.app.db)
                if n == 0 { newest = id }
            }
            try await Self.addEvent("build.added", sequence: 13, task: card, ago: 1, subject: newest, owner: owner, on: t.app.db)
            for n in 1..<13 { try await Self.addEvent("e\(n)", sequence: 13 - n, task: card, ago: Double(1 + n * 10), owner: owner, on: t.app.db) }
            // A card in the trash shows neither its builds nor its activity.
            let trashed = try await Self.addCard("Trashed \(index)", project: project, owner: owner, on: t.app.db)
            _ = try await Self.addBuild("trashed", task: trashed, ago: 0, owner: owner, on: t.app.db)
            try await Self.addEvent("trashed", sequence: 1, task: trashed, ago: 0, owner: owner, on: t.app.db)
            try await TodoTask.query(on: t.app.db).filter(\.$id == trashed).delete()
            return project
        }

        var projects: [UUID] = []
        for index in 0..<2 { projects.append(try await fill(index)) }
        history.queries = []
        _ = try await OverviewNowService(user: user, db: counted).now()
        let few = history.queries.count

        for index in 2..<8 { projects.append(try await fill(index)) }
        history.queries = []
        let answer = try await OverviewNowService(user: user, db: counted).now()
        XCTAssertEqual(history.queries.count, few, "more projects must not mean more statements")

        let entries = try XCTUnwrap(answer.projects)
        XCTAssertEqual(entries.count, projects.count)
        for (index, project) in projects.enumerated() {
            let entry = try XCTUnwrap(entries.first { $0.projectID == project })
            XCTAssertEqual(entry.builds.map(\.buildID), (0..<5).map { "p\(index)-b\($0)" })
            XCTAssertEqual(entry.recentActivity.map(\.kind), ["build.added"] + (1..<10).map { "e\($0)" })
            XCTAssertEqual(entry.recentActivity.first?.label, "p\(index)-b0")
            XCTAssertEqual(Set(entry.recentActivity.map(\.taskTitle)), ["Card \(index)"])
        }
    }
}
