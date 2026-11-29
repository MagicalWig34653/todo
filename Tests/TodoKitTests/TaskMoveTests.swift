import Fluent
import XCTVapor
@testable import TodoKit

/// Card B48A82D3: moving a card to another project over REST (rights, subtasks, column).
final class TaskMoveTests: XCTestCase {
    private struct World {
        let t: TestApp
        let owner: (id: UUID, token: String), guest: (id: UUID, token: String)
        let source: String, target: String
    }

    private func world() async throws -> World {
        let t = try await TestApp.make()
        let owner = try await PushTests.account(t, "Owner"), guest = try await PushTests.account(t, "Guest")
        var ids: [String] = []
        for name in ["Source", "Target"] {
            let r = try await t.json(.POST, "/v1/projects", ["name": name], token: owner.token)
            ids.append(try XCTUnwrap(r.body?["id"] as? String))
        }
        return World(t: t, owner: (owner.id, owner.token), guest: (guest.id, guest.token), source: ids[0], target: ids[1])
    }

    private func grant(_ w: World, _ project: String, _ role: String) async throws {
        let r = try await w.t.json(.PUT, "/v1/projects/\(project)/grants",
            ["principalType": "person", "principalID": w.guest.id.uuidString, "role": role], token: w.owner.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    private func card(_ w: World, _ title: String, parent: String? = nil) async throws -> String {
        let r = try await w.t.json(.POST, "/v1/tasks", ["projectID": w.source, "title": title], token: w.owner.token)
        let id = try XCTUnwrap(r.body?["id"] as? String, "\(r.body ?? [:])")
        if let parent {
            let s = try await w.t.json(.PUT, "/v1/tasks/\(id)/structure", ["parentTaskID": parent], token: w.owner.token)
            XCTAssertEqual(s.status, .ok, "\(s.body ?? [:])")
        }
        return id
    }

    private func row(_ w: World, _ id: String) async throws -> TodoTask {
        let found = try await TodoTask.find(UUID(uuidString: id), on: w.t.app.db)
        return try XCTUnwrap(found)
    }

    private func parent(_ w: World, _ id: String) async throws -> String? {
        try await TaskWorkflow.find(UUID(uuidString: id), on: w.t.app.db)?.parentTaskID?.uuidString
    }

    private func move(_ w: World, _ id: String, to project: String, subtasks: Bool? = nil, version: Int? = nil,
                      token: String? = nil) async throws -> (status: HTTPStatus, reason: String?) {
        let current = try await row(w, id).version
        var body: [String: Any] = ["version": version ?? current, "projectID": project]
        if let subtasks { body["withSubtasks"] = subtasks }
        let r = try await w.t.json(.PATCH, "/v1/tasks/\(id)", body, token: token ?? w.owner.token)
        return (r.status, r.body?["reason"] as? String)
    }

    func testMoveNeedsEditRightsOnSourceAndTarget() async throws {
        let w = try await world(); defer { Task { await w.t.shutdown() } }
        let id = try await card(w, "Card")
        var r = try await move(w, id, to: w.target, token: w.guest.token)
        XCTAssertEqual(r.status, .notFound, "no access at all")
        try await grant(w, w.source, "edit")
        r = try await move(w, id, to: w.target, token: w.guest.token)
        XCTAssertEqual(r.status, .notFound, "hidden target")
        try await grant(w, w.target, "comment")
        r = try await move(w, id, to: w.target, token: w.guest.token)
        XCTAssertEqual(r.status, .forbidden, "target without edit")
        try await grant(w, w.target, "edit")
        try await grant(w, w.source, "comment")
        r = try await move(w, id, to: w.target, token: w.guest.token)
        XCTAssertEqual(r.status, .forbidden, "source without edit")
        var stored = try await row(w, id).projectID.uuidString
        XCTAssertEqual(stored, w.source)
        try await grant(w, w.source, "edit")
        r = try await move(w, id, to: w.target, token: w.guest.token)
        XCTAssertEqual(r.status, .ok)
        stored = try await row(w, id).projectID.uuidString
        XCTAssertEqual(stored, w.target)
    }

    func testMoveWithSubtasksTakesChildrenAndKeepsTheirLinksAndInnerDependencies() async throws {
        let w = try await world(); defer { Task { await w.t.shutdown() } }
        let top = try await card(w, "Top"), a = try await card(w, "A", parent: top), b = try await card(w, "B", parent: top)
        let outside = try await card(w, "Outside")
        let topID = try XCTUnwrap(UUID(uuidString: top)), aID = try XCTUnwrap(UUID(uuidString: a))
        let bID = try XCTUnwrap(UUID(uuidString: b)), outsideID = try XCTUnwrap(UUID(uuidString: outside))
        try await PlanningDependency(bID, aID).save(on: w.t.app.db)
        try await PlanningDependency(aID, outsideID).save(on: w.t.app.db)
        try await PlanningDependency(outsideID, topID).save(on: w.t.app.db)
        try await TaskExternalKey(taskID: aID, projectID: try XCTUnwrap(UUID(uuidString: w.source)), externalKey: "p/a").save(on: w.t.app.db)
        let open = try await row(w, b).version
        let finish: [String: Any] = ["version": open, "status": "done"]
        let done = try await w.t.json(.PATCH, "/v1/tasks/\(b)", finish, token: w.owner.token)
        XCTAssertEqual(done.status, .ok)
        let before = try await row(w, a).version

        let r = try await move(w, top, to: w.target, subtasks: true)
        XCTAssertEqual(r.status, .ok, r.reason ?? "")
        for id in [top, a, b] {
            let moved = try await row(w, id)
            XCTAssertEqual(moved.projectID.uuidString, w.target)
            let column = try await ProjectColumn.find(moved.columnID, on: w.t.app.db)
            if let column { XCTAssertEqual(column.projectID.uuidString, w.target) }
        }
        let staying = try await row(w, outside).projectID.uuidString
        XCTAssertEqual(staying, w.source)
        let linkA = try await parent(w, a), linkB = try await parent(w, b)
        XCTAssertEqual(linkA, top); XCTAssertEqual(linkB, top)
        let doneStatus = try await row(w, b).status
        XCTAssertEqual(doneStatus, "done")
        let after = try await row(w, a).version
        XCTAssertEqual(after, before + 1, "a stale edit of a moved subtask must conflict")
        let edges = try await PlanningDependency.query(on: w.t.app.db).all()
        XCTAssertEqual(edges.map { [$0.taskID, $0.prerequisiteID] }, [[bID, aID]], "only links inside the moved cards survive")
        let key = try await TaskExternalKey.query(on: w.t.app.db).filter(\.$taskID == aID).first()
        XCTAssertEqual(key?.projectID.uuidString, w.target)
        let events = try await ActivityEvent.query(on: w.t.app.db).filter(\.$taskID == aID).all()
        XCTAssertTrue(events.contains { $0.kind == "task.moved" }, "\(events.map(\.kind))")
    }

    func testMoveWithoutTheFlagStillReleasesChildren() async throws {
        let w = try await world(); defer { Task { await w.t.shutdown() } }
        let top = try await card(w, "Top"), child = try await card(w, "Child", parent: top)
        let r = try await move(w, top, to: w.target)
        XCTAssertEqual(r.status, .ok)
        let stays = try await row(w, child).projectID.uuidString, link = try await parent(w, child)
        XCTAssertEqual(stays, w.source)
        XCTAssertNil(link)
    }

    func testMovingASubtaskReleasesItFromItsParent() async throws {
        let w = try await world(); defer { Task { await w.t.shutdown() } }
        let top = try await card(w, "Top"), child = try await card(w, "Child", parent: top)
        let r = try await move(w, child, to: w.target, subtasks: true)
        XCTAssertEqual(r.status, .ok)
        let stays = try await row(w, top).projectID.uuidString, link = try await parent(w, child)
        XCTAssertEqual(stays, w.source)
        XCTAssertNil(link)
    }

    func testStaleVersionMovesNothing() async throws {
        let w = try await world(); defer { Task { await w.t.shutdown() } }
        let top = try await card(w, "Top"), child = try await card(w, "Child", parent: top)
        let r = try await move(w, top, to: w.target, subtasks: true, version: 99)
        XCTAssertEqual(r.status, .conflict)
        XCTAssertEqual(r.reason, "version_conflict")
        for id in [top, child] {
            let stored = try await row(w, id).projectID.uuidString
            XCTAssertEqual(stored, w.source)
        }
    }
}
