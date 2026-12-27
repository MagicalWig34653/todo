import Fluent
import XCTVapor
@testable import TodoKit

/// UX step 7: calendar start date `start_on`, the timeline window, editable milestones (konzept.md §6).
final class TimelineTests: XCTestCase {
    struct Fixture {
        let t: TestApp
        let alice: String
        let bob: String
        let project: String
        let child: String
        let other: String
        let foreign: String
    }

    private func fixture() async throws -> Fixture {
        let t = try await TestApp.make()
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let invitation = try await t.json(.POST, "/v1/invitations", token: a.session)
        let b = try await t.register(token: invitation.body!["token"] as! String, name: "Bob")
        let p = try await t.json(.POST, "/v1/projects", ["name": "Root"], token: a.session)
        let pid = try XCTUnwrap(p.body?["id"] as? String)
        let c = try await t.json(.POST, "/v1/projects", ["name": "Child", "parentID": pid], token: a.session)
        let o = try await t.json(.POST, "/v1/projects", ["name": "Other"], token: a.session)
        let foreign = try await t.json(.POST, "/v1/projects", ["name": "Private"], token: b.session)
        return Fixture(t: t, alice: a.session, bob: b.session, project: pid, child: try XCTUnwrap(c.body?["id"] as? String),
                       other: try XCTUnwrap(o.body?["id"] as? String), foreign: try XCTUnwrap(foreign.body?["id"] as? String))
    }

    private func task(_ f: Fixture, _ title: String, project: String? = nil, token: String? = nil) async throws -> String {
        let r = try await f.t.json(.POST, "/v1/tasks", ["projectID": project ?? f.project, "title": title], token: token ?? f.alice)
        return try XCTUnwrap(r.body?["id"] as? String)
    }

    private func plan(_ f: Fixture, _ id: String, _ body: [String: Any], token: String? = nil) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        var full: [String: Any] = ["priority": 0, "reminders": [String]()]
        full.merge(body) { $1 }
        let r = try await f.t.json(.PUT, "/v1/planning/tasks/\(id)", full, token: token ?? f.alice)
        return (r.status, r.body)
    }

    private func timeline(_ f: Fixture, _ query: String, token: String? = nil) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        let r = try await f.t.json(.GET, "/v1/planning/timeline?\(query)", token: token ?? f.alice)
        return (r.status, r.body)
    }

    private func rows(_ body: [String: Any]?) -> [String: [String: Any]] {
        var result: [String: [String: Any]] = [:]
        for row in body?["rows"] as? [[String: Any]] ?? [] { result[row["taskID"] as! String] = row }
        return result
    }

    // MARK: start_on

    func testStartOnIsWrittenOnlyWhenTheKeyIsSent() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let id = try await task(f, "A")
        let set = try await plan(f, id, ["startOn": "2027-03-02", "dueAt": "2027-03-10T00:00:00Z"])
        XCTAssertEqual(set.status, .ok)
        XCTAssertEqual(set.body?["startOn"] as? String, "2027-03-02")
        // Older clients do not know the key: it stays.
        let kept = try await plan(f, id, ["dueAt": "2027-03-12T00:00:00Z"])
        XCTAssertEqual(kept.body?["startOn"] as? String, "2027-03-02")
        // planned_at is a different field and is not touched by start_on.
        XCTAssertNil(kept.body?["plannedAt"] as? String)
        let cleared = try await plan(f, id, ["startOn": NSNull()])
        XCTAssertEqual(cleared.status, .ok)
        XCTAssertNil(cleared.body?["startOn"] as? String)
        for bad in ["2027-02-30", "2027-3-02", "2027-03-02T00:00:00Z", "gestern"] {
            let r = try await plan(f, id, ["startOn": bad])
            XCTAssertEqual(r.status, .badRequest, bad)
        }
    }

    func testSchedulePatchCarriesStartOnWithoutTouchingAutoStartFields() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let id = try await task(f, "A")
        let r = try await f.t.json(.PATCH, "/v1/tasks/\(id)/schedule", ["version": 1, "startOn": "2027-04-01"], token: f.alice)
        XCTAssertEqual(r.status, .ok)
        XCTAssertEqual(r.body?["startOn"] as? String, "2027-04-01")
        XCTAssertNil(r.body?["plannedAt"] as? String)
        let bad = try await f.t.json(.PATCH, "/v1/tasks/\(id)/schedule", ["version": 2, "startOn": "01.04.2027"], token: f.alice)
        XCTAssertEqual(bad.status, .badRequest)
    }

    func testRecurrenceMovesStartOnWithTheDueDate() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let id = try await task(f, "Weekly")
        let set = try await plan(f, id, ["startOn": "2027-03-01", "dueAt": "2027-03-03T09:00:00Z",
                                         "recurrence": ["frequency": "weekly", "interval": 1, "timeZone": "Europe/Berlin"]])
        XCTAssertEqual(set.status, .ok)
        let done = try await f.t.json(.PATCH, "/v1/tasks/\(id)", ["version": 1, "status": "done"], token: f.alice)
        XCTAssertEqual(done.status, .ok)
        let next = try await PlanningOccurrence.find(UUID(uuidString: id)!, on: f.t.app.db)
        let nextID = try XCTUnwrap(next?.nextTaskID)
        let p = try await TaskPlanning.find(nextID, on: f.t.app.db)
        XCTAssertEqual(p?.startOn, "2027-03-08")
    }

    // MARK: Timeline

    func testTimelineRowsCarryStartDueProgressMilestonesAndTimeZoneDays() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let a = try await task(f, "Range"), b = try await task(f, "Due only", project: f.child)
        let c = try await task(f, "Start only"), d = try await task(f, "Planned only"), e = try await task(f, "No date")
        let outside = try await task(f, "Other project", project: f.other)
        _ = try await plan(f, a, ["startOn": "2027-03-02", "dueAt": "2027-03-10T23:30:00Z"])
        _ = try await plan(f, b, ["dueAt": "2027-03-20T08:00:00Z"])
        _ = try await plan(f, c, ["startOn": "2027-03-05"])
        _ = try await plan(f, d, ["plannedAt": "2027-03-07T10:00:00Z", "plannedMinutes": 60])
        _ = try await plan(f, outside, ["dueAt": "2027-03-15T00:00:00Z"])
        _ = e
        let note = TaskProgressNote()
        note.taskID = UUID(uuidString: a)!; note.actorType = .person; note.actorID = UUID(); note.note = "half"; note.percent = 40
        try await note.save(on: f.t.app.db)
        let m = try await f.t.json(.POST, "/v1/planning/milestones", ["projectID": f.project, "title": "Beta", "dueAt": "2027-03-25T00:00:00Z"], token: f.alice)
        let mid = try XCTUnwrap(m.body?["id"] as? String)
        _ = try await f.t.json(.PUT, "/v1/planning/milestones/\(mid)/tasks/\(a)", token: f.alice)

        let r = try await timeline(f, "from=2027-03-01&to=2027-04-01&projectID=\(f.project)&timeZone=Europe/Berlin")
        XCTAssertEqual(r.status, .ok)
        XCTAssertEqual(r.body?["from"] as? String, "2027-03-01")
        XCTAssertEqual(r.body?["timeZone"] as? String, "Europe/Berlin")
        let byID = rows(r.body)
        XCTAssertEqual(Set(byID.keys), [a, b, c, d], "sub-projects belong to the project, other projects and undated cards do not")
        // 23:30 UTC is already the 11th in Berlin.
        XCTAssertEqual(byID[a]?["start"] as? String, "2027-03-02")
        XCTAssertEqual(byID[a]?["end"] as? String, "2027-03-11")
        XCTAssertEqual(byID[a]?["startOn"] as? String, "2027-03-02")
        XCTAssertEqual((byID[a]?["progress"] as? [String: Any])?["percent"] as? Int, 40)
        XCTAssertEqual((byID[a]?["progress"] as? [String: Any])?["source"] as? String, "agent")
        XCTAssertEqual(byID[a]?["milestoneIDs"] as? [String], [mid])
        XCTAssertNil(byID[b]?["start"] as? String)
        XCTAssertEqual(byID[b]?["end"] as? String, "2027-03-20")
        XCTAssertEqual(byID[c]?["start"] as? String, "2027-03-05")
        XCTAssertNil(byID[c]?["end"] as? String)
        // Fallback: planned_at gives the start day when there is no start_on.
        XCTAssertEqual(byID[d]?["start"] as? String, "2027-03-07")
        // plannedAt alone is no open bar: its end is the day the planned slot ends.
        XCTAssertEqual(byID[d]?["end"] as? String, "2027-03-07")
        XCTAssertEqual((byID[d]?["progress"] as? [String: Any])?["source"] as? String, "none")
        XCTAssertEqual(r.body?["unscheduledCount"] as? Int, 1)
        let milestones = try XCTUnwrap(r.body?["milestones"] as? [[String: Any]])
        XCTAssertEqual(milestones.count, 1)
        XCTAssertEqual(milestones.first?["title"] as? String, "Beta")
        XCTAssertEqual(milestones.first?["taskIDs"] as? [String], [a])
        XCTAssertEqual(milestones.first?["canEdit"] as? Bool, true)

        // Window: closed bars outside are not returned; an open bar (start only, card not done) runs on into every
        // later window, so a started card without due date never disappears.
        let april = try await timeline(f, "from=2027-04-01&to=2027-05-01&projectID=\(f.project)")
        XCTAssertEqual(Set(rows(april.body).keys), [c], "the planned-only card ends with its slot and stays in March")
        XCTAssertNil(rows(april.body)[c]?["end"] as? String)
        // Not before its start, and a done card's open bar ends on its start day.
        let february = try await timeline(f, "from=2027-02-01&to=2027-03-01&projectID=\(f.project)")
        XCTAssertNil(rows(february.body)[c])
        do { let status = try await f.t.json(.PATCH, "/v1/tasks/\(c)", ["version": 1, "status": "done"], token: f.alice).status; XCTAssertEqual(status, .ok) }
        let aprilDone = try await timeline(f, "from=2027-04-01&to=2027-05-01&projectID=\(f.project)")
        XCTAssertEqual(rows(aprilDone.body).count, 0)
    }

    func testUnscheduledListHoldsExactlyTheCountedCardsForTheSameSelection() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let none1 = try await task(f, "No date 1"), none2 = try await task(f, "No date 2", project: f.child)
        let started = try await task(f, "Start only"), due = try await task(f, "Due only"), planned = try await task(f, "Planned only")
        let done = try await task(f, "Done without date"), otherNone = try await task(f, "Other without date", project: f.other)
        _ = try await plan(f, started, ["startOn": "2027-03-05"])
        _ = try await plan(f, due, ["dueAt": "2027-03-10T00:00:00Z", "priority": 2])
        _ = try await plan(f, planned, ["plannedAt": "2027-03-07T10:00:00Z"])
        _ = try await plan(f, none2, ["priority": 3])
        do { let status = try await f.t.json(.PATCH, "/v1/tasks/\(done)", ["version": 1, "status": "done"], token: f.alice).status; XCTAssertEqual(status, .ok) }

        let count = try await timeline(f, "from=2027-03-01&to=2027-04-01&projectID=\(f.project)")
        XCTAssertEqual(count.body?["unscheduledCount"] as? Int, 2)
        let list = try await f.t.json(.GET, "/v1/planning/timeline/unscheduled?projectID=\(f.project)", token: f.alice)
        XCTAssertEqual(list.status, .ok)
        let items = try XCTUnwrap(list.body?["items"] as? [[String: Any]])
        // Priority first, then id; same rule as the count (open, neither start nor end).
        XCTAssertEqual(items.compactMap { $0["taskID"] as? String }, [none2, none1])
        XCTAssertEqual(items.first?["priority"] as? Int, 3)
        XCTAssertEqual(items.first?["canEdit"] as? Bool, true)
        XCTAssertEqual(items.first?["title"] as? String, "No date 2")
        XCTAssertNotNil(items.first?["version"] as? Int)
        XCTAssertEqual(list.body?["total"] as? Int, 2)

        let paged = try await f.t.json(.GET, "/v1/planning/timeline/unscheduled?projectID=\(f.project)&limit=1", token: f.alice)
        XCTAssertEqual((paged.body?["items"] as? [[String: Any]])?.count, 1)
        let cursor = try XCTUnwrap(paged.body?["nextCursor"] as? String)
        let next = try await f.t.json(.GET, "/v1/planning/timeline/unscheduled?projectID=\(f.project)&limit=1&cursor=\(cursor)", token: f.alice)
        XCTAssertEqual((next.body?["items"] as? [[String: Any]])?.compactMap { $0["taskID"] as? String }, [none1])
        XCTAssertNil(next.body?["nextCursor"] as? String)

        let g = try await f.t.json(.POST, "/v1/project-groups", ["name": "Only other", "projectIDs": [f.other]], token: f.alice)
        let gid = try XCTUnwrap((g.body?["group"] as? [String: Any])?["id"] as? String)
        let grouped = try await f.t.json(.GET, "/v1/planning/timeline/unscheduled?groupID=\(gid)", token: f.alice)
        XCTAssertEqual((grouped.body?["items"] as? [[String: Any]])?.compactMap { $0["taskID"] as? String }, [otherNone])
        let groupCount = try await timeline(f, "from=2027-03-01&to=2027-04-01&groupID=\(gid)")
        XCTAssertEqual(groupCount.body?["unscheduledCount"] as? Int, 1)
        let all = try await f.t.json(.GET, "/v1/planning/timeline/unscheduled", token: f.alice)
        XCTAssertEqual(all.body?["total"] as? Int, 3)

        for (query, status) in [("projectID=\(f.foreign)", HTTPStatus.notFound), ("groupID=\(UUID())", .notFound),
                                ("projectID=\(f.project)&groupID=\(gid)", .badRequest), ("limit=0", .badRequest), ("cursor=-1", .badRequest)] {
            let r = try await f.t.json(.GET, "/v1/planning/timeline/unscheduled?\(query)", token: f.alice)
            XCTAssertEqual(r.status, status, query)
        }
        let bob = try await f.t.json(.GET, "/v1/planning/timeline/unscheduled", token: f.bob)
        XCTAssertEqual(bob.body?["total"] as? Int, 0)
    }

    func testTimelineConflictsOnStartOnWithLateDaysAndOnlyEdgesOfSelectedCards() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let pre = try await task(f, "Prerequisite"), next = try await task(f, "Successor"), late = try await task(f, "Starts after due")
        let hidden = try await task(f, "Hidden", project: f.foreign, token: f.bob)
        let far = try await task(f, "Far away"), point = try await task(f, "Due only after prerequisite")
        _ = try await plan(f, pre, ["startOn": "2027-03-01", "dueAt": "2027-03-08T12:00:00Z"])
        _ = try await plan(f, next, ["startOn": "2027-03-05", "dueAt": "2027-03-20T12:00:00Z"])
        _ = try await plan(f, late, ["startOn": "2027-03-15", "dueAt": "2027-03-12T12:00:00Z"])
        _ = try await plan(f, far, ["startOn": "2027-09-01"])
        // No due date: the bar ends with the planned slot (5th), the start lies after it (10th).
        let slot = try await task(f, "Starts after its planned slot")
        _ = try await plan(f, slot, ["startOn": "2027-03-10", "plannedAt": "2027-03-05T10:00:00Z"])
        _ = try await plan(f, point, ["dueAt": "2027-03-06T12:00:00Z"])
        do { let status = try await f.t.json(.PUT, "/v1/planning/tasks/\(point)/dependencies", ["prerequisiteID": pre], token: f.alice).status; XCTAssertEqual(status, .noContent) }
        do { let status = try await f.t.json(.PUT, "/v1/planning/tasks/\(next)/dependencies", ["prerequisiteID": pre], token: f.alice).status; XCTAssertEqual(status, .noContent) }
        do { let status = try await f.t.json(.PUT, "/v1/planning/tasks/\(far)/dependencies", ["prerequisiteID": pre], token: f.alice).status; XCTAssertEqual(status, .noContent) }
        // A prerequisite Alice cannot see: blocks, but never shows up.
        let row = PlanningDependency(UUID(uuidString: late)!, UUID(uuidString: hidden)!)
        try await row.save(on: f.t.app.db)

        let r = try await timeline(f, "from=2027-03-01&to=2027-04-01&projectID=\(f.project)")
        XCTAssertEqual(r.status, .ok)
        let byID = rows(r.body)
        let conflicts = (byID[next]?["conflicts"] as? [[String: Any]]) ?? []
        // Prerequisite ends on the 8th, successor starts on the 5th: it would have to start 4 days later.
        let later = conflicts.first { $0["kind"] as? String == "prerequisite_later" }
        XCTAssertEqual(later?["lateDays"] as? Int, 4)
        XCTAssertEqual(later?["prerequisiteID"] as? String, pre)
        XCTAssertTrue(conflicts.contains { $0["kind"] as? String == "prerequisite_open" && $0["prerequisiteID"] as? String == pre })
        let afterDue = ((byID[late]?["conflicts"] as? [[String: Any]]) ?? []).first { $0["kind"] as? String == "after_due" }
        XCTAssertEqual(afterDue?["lateDays"] as? Int, 3)
        // One rule for every start after its end: the end is the due day, else the day the planned slot ends.
        XCTAssertEqual(byID[slot]?["start"] as? String, "2027-03-10")
        XCTAssertEqual(byID[slot]?["end"] as? String, "2027-03-05")
        let afterSlot = ((byID[slot]?["conflicts"] as? [[String: Any]]) ?? []).first { $0["kind"] as? String == "after_due" }
        XCTAssertEqual(afterSlot?["lateDays"] as? Int, 5, "start after the end of the planned slot is after_due as well")
        XCTAssertEqual(byID[late]?["blocked"] as? Bool, true)
        let edges = try XCTUnwrap(r.body?["edges"] as? [[String: Any]])
        XCTAssertEqual(Set(edges.compactMap { $0["taskID"] as? String }), [next, point], "only edges of the selected cards; hidden prerequisites never leak")
        XCTAssertTrue(edges.allSatisfy { $0["prerequisiteID"] as? String == pre })
        // A point (due only) counts from its due day: the prerequisite ends on the 8th, the card is due on the 6th.
        let pointLate = ((byID[point]?["conflicts"] as? [[String: Any]]) ?? []).first { $0["kind"] as? String == "prerequisite_later" }
        XCTAssertEqual(pointLate?["lateDays"] as? Int, 3)
        XCTAssertFalse(String(data: try JSONSerialization.data(withJSONObject: r.body ?? [:]), encoding: .utf8)!.contains(hidden))
        XCTAssertEqual(byID[pre]?["canEdit"] as? Bool, true)
    }

    func testTimelineWindowScopesAndPaging() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        var ids: [String] = []
        for i in 0..<5 {
            let id = try await task(f, "T\(i)")
            _ = try await plan(f, id, ["startOn": "2027-03-0\(i + 1)"])
            ids.append(id)
        }
        let first = try await timeline(f, "from=2027-03-01&to=2027-04-01&projectID=\(f.project)&limit=2")
        XCTAssertEqual((first.body?["rows"] as? [[String: Any]])?.compactMap { $0["taskID"] as? String }, Array(ids[0..<2]))
        let cursor = try XCTUnwrap(first.body?["nextCursor"] as? String)
        let second = try await timeline(f, "from=2027-03-01&to=2027-04-01&projectID=\(f.project)&limit=2&cursor=\(cursor)")
        XCTAssertEqual((second.body?["rows"] as? [[String: Any]])?.compactMap { $0["taskID"] as? String }, Array(ids[2..<4]))
        let third = try await timeline(f, "from=2027-03-01&to=2027-04-01&projectID=\(f.project)&limit=2&cursor=\(try XCTUnwrap(second.body?["nextCursor"] as? String))")
        XCTAssertEqual((third.body?["rows"] as? [[String: Any]])?.count, 1)
        XCTAssertNil(third.body?["nextCursor"] as? String)

        // Window rules: about 400 days at most, from before to, calendar dates only.
        for (query, status) in [("from=2027-01-01&to=2028-02-06", HTTPStatus.badRequest), ("from=2027-03-01&to=2027-03-01", .badRequest),
                                ("from=2027-03-01T00:00:00Z&to=2027-04-01", .badRequest), ("from=2027-01-01&to=2028-02-05", .ok),
                                ("from=2027-03-01&to=2027-04-01&timeZone=Mars/Base", .badRequest),
                                ("from=2027-03-01&to=2027-04-01&projectID=\(f.project)&groupID=\(UUID())", .badRequest),
                                ("from=2027-03-01&to=2027-04-01&limit=501", .badRequest), ("from=2027-03-01&to=2027-04-01&cursor=x", .badRequest)] {
            let r = try await timeline(f, query)
            XCTAssertEqual(r.status, status, query)
        }
        // Foreign projects and groups are 404, Bob sees none of Alice's cards.
        do { let status = try await timeline(f, "from=2027-03-01&to=2027-04-01&projectID=\(f.foreign)").status; XCTAssertEqual(status, .notFound) }
        do { let status = try await timeline(f, "from=2027-03-01&to=2027-04-01&groupID=\(UUID())").status; XCTAssertEqual(status, .notFound) }
        let bobAll = try await timeline(f, "from=2027-03-01&to=2027-04-01", token: f.bob)
        XCTAssertEqual(bobAll.status, .ok)
        XCTAssertEqual(rows(bobAll.body).count, 0)
        // Without a scope: every readable project.
        let otherTask = try await task(f, "Other", project: f.other)
        _ = try await plan(f, otherTask, ["startOn": "2027-03-10"])
        do { let body = try await timeline(f, "from=2027-03-01&to=2027-04-01").body; XCTAssertEqual(rows(body).count, 6) }
        // Group scope: exactly the member projects.
        let g = try await f.t.json(.POST, "/v1/project-groups", ["name": "Only other", "projectIDs": [f.other]], token: f.alice)
        let gid = try XCTUnwrap((g.body?["group"] as? [String: Any])?["id"] as? String ?? g.body?["id"] as? String)
        let grouped = try await timeline(f, "from=2027-03-01&to=2027-04-01&groupID=\(gid)")
        XCTAssertEqual(grouped.status, .ok)
        XCTAssertEqual(Set(rows(grouped.body).keys), [otherTask])
        do { let status = try await timeline(f, "from=2027-03-01&to=2027-04-01&groupID=\(gid)", token: f.bob).status; XCTAssertEqual(status, .notFound) }
    }

    // MARK: Milestone PATCH

    func testMilestonePatchChangesTitleAndDateOnlyWhenSent() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let m = try await f.t.json(.POST, "/v1/planning/milestones", ["projectID": f.project, "title": "Beta", "dueAt": "2027-03-25T00:00:00Z"], token: f.alice)
        let mid = try XCTUnwrap(m.body?["id"] as? String)
        let renamed = try await f.t.json(.PATCH, "/v1/planning/milestones/\(mid)", ["title": "  Release  "], token: f.alice)
        XCTAssertEqual(renamed.status, .ok)
        XCTAssertEqual(renamed.body?["title"] as? String, "Release")
        XCTAssertEqual(renamed.body?["dueAt"] as? String, "2027-03-25T00:00:00Z")
        let moved = try await f.t.json(.PATCH, "/v1/planning/milestones/\(mid)", ["dueAt": "2027-04-02T00:00:00Z"], token: f.alice)
        XCTAssertEqual(moved.body?["title"] as? String, "Release")
        XCTAssertEqual(moved.body?["dueAt"] as? String, "2027-04-02T00:00:00Z")
        let cleared = try await f.t.json(.PATCH, "/v1/planning/milestones/\(mid)", ["dueAt": NSNull()], token: f.alice)
        XCTAssertEqual(cleared.status, .ok)
        XCTAssertNil(cleared.body?["dueAt"] as? String)
        do { let status = try await f.t.json(.PATCH, "/v1/planning/milestones/\(mid)", ["title": " "], token: f.alice).status; XCTAssertEqual(status, .badRequest) }
        do { let status = try await f.t.json(.PATCH, "/v1/planning/milestones/\(mid)", [String: Any](), token: f.alice).status; XCTAssertEqual(status, .badRequest) }
        do { let status = try await f.t.json(.PATCH, "/v1/planning/milestones/\(mid)", ["title": "Steal"], token: f.bob).status; XCTAssertEqual(status, .notFound) }
        do { let status = try await f.t.json(.PATCH, "/v1/planning/milestones/\(UUID())", ["title": "X"], token: f.alice).status; XCTAssertEqual(status, .notFound) }
        let stored = try await PlanningMilestone.find(UUID(uuidString: mid)!, on: f.t.app.db)
        XCTAssertEqual(stored?.title, "Release")
    }

    // MARK: Migration

    func testStartOnMigrationAddsNullableColumnAndRoundTrips() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let db = t.app.db
        let user = User(displayName: "Lino", isAdmin: false); try await user.save(on: db)
        let project = Project(ownerID: try user.requireID(), parentID: nil, name: "P"); try await project.save(on: db)
        let task = TodoTask(ownerID: try user.requireID(), projectID: try project.requireID(), title: "T", details: "")
        try await task.save(on: db)
        let id = try task.requireID()
        // Rows written before the column existed read back without a start date.
        let p = TaskPlanning(taskID: id); try await p.save(on: db)
        let found = try await TaskPlanning.find(id, on: db)
        XCTAssertNil(found?.startOn)
        found?.startOn = "2027-12-31"; try await found?.save(on: db)
        let reread = try await TaskPlanning.find(id, on: db)
        XCTAssertEqual(reread?.startOn, "2027-12-31")
        // Window queries filter on the stored text, which sorts like the date.
        let inMarch = try await TaskPlanning.query(on: db).filter(\.$startOn >= "2027-12-01").filter(\.$startOn < "2028-01-01").count()
        XCTAssertEqual(inMarch, 1)
        reread?.priority = 2; reread?.dueAt = Date(timeIntervalSince1970: 1_800_000_000); try await reread?.save(on: db)
        // Upgrade path: back to the table without the column, with an existing row, then the migration adds it again.
        try await AddStartOnToTaskPlanning().revert(on: db)
        try await AddStartOnToTaskPlanning().prepare(on: db)
        let afterRoundTrip = try await TaskPlanning.find(id, on: db)
        XCTAssertNil(afterRoundTrip?.startOn)
        XCTAssertEqual(afterRoundTrip?.priority, 2, "existing rows keep their values")
        XCTAssertEqual(afterRoundTrip?.dueAt, Date(timeIntervalSince1970: 1_800_000_000))
    }

    // MARK: Bars from the history (card 7DEEAC43)

    /// Moves the history events of a card into the past: the n-th event of `kind` gets the n-th instant.
    private func backdate(_ f: Fixture, _ id: String, _ kind: String, _ instants: [String]) async throws {
        let events = try await ActivityEvent.query(on: f.t.app.db).filter(\.$taskID == UUID(uuidString: id)!)
            .filter(\.$kind == kind).sort(\.$sequence).all()
        XCTAssertEqual(events.count, instants.count, kind)
        for (event, instant) in zip(events, instants) {
            event.createdAt = ISO8601DateFormatter().date(from: instant)
            try await event.save(on: f.t.app.db)
        }
    }

    private func claim(_ f: Fixture, _ id: String) async throws {
        let r = try await f.t.json(.POST, "/v1/tasks/\(id)/claim", [String: Any](), token: f.alice)
        XCTAssertEqual(r.status, .ok)
    }

    private func setStatus(_ f: Fixture, _ id: String, _ status: String) async throws {
        let current = try await TodoTask.find(UUID(uuidString: id)!, on: f.t.app.db)
        let version = try XCTUnwrap(current).version
        let r = try await f.t.json(.PATCH, "/v1/tasks/\(id)", ["version": version, "status": status], token: f.alice)
        XCTAssertEqual(r.status, .ok)
    }

    func testFinishedAndRunningCardsWithoutAnyDateBecomeBarsFromTheirHistory() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let done = try await task(f, "Done"), running = try await task(f, "Running"), inReview = try await task(f, "In review")
        let byHand = try await task(f, "Started by hand"), neverStarted = try await task(f, "Finished without work")
        let released = try await task(f, "Released"), untouched = try await task(f, "Untouched")

        try await claim(f, done)
        try await setStatus(f, done, "done")
        try await backdate(f, done, "task.claimed", ["2025-03-02T23:30:00Z"])
        try await backdate(f, done, "task.status_changed", ["2025-03-02T23:30:00Z", "2025-03-06T10:00:00Z"])
        try await claim(f, running)
        try await backdate(f, running, "task.claimed", ["2025-03-04T09:00:00Z"])
        try await claim(f, inReview)
        try await setStatus(f, inReview, "in_review")
        try await backdate(f, inReview, "task.claimed", ["2025-03-05T09:00:00Z"])
        try await backdate(f, inReview, "task.status_changed", ["2025-03-05T09:00:00Z", "2025-03-07T09:00:00Z"])
        // Set to "in progress" by hand, never claimed: it runs since that change.
        try await setStatus(f, byHand, "in_progress")
        try await backdate(f, byHand, "task.status_changed", ["2025-03-08T09:00:00Z"])
        // Ticked off without ever being worked on: no bar is invented.
        try await setStatus(f, neverStarted, "done")
        try await claim(f, released)
        let r0 = try await f.t.json(.DELETE, "/v1/tasks/\(released)/claim", token: f.alice)
        XCTAssertEqual(r0.status, .ok)

        let r = try await timeline(f, "from=2025-03-01&to=2025-04-01&projectID=\(f.project)&timeZone=Europe/Berlin")
        XCTAssertEqual(r.status, .ok)
        let byID = rows(r.body)
        XCTAssertEqual(Set(byID.keys), [done, running, inReview, byHand])
        // 23:30 UTC is already the 3rd in Berlin.
        XCTAssertEqual(byID[done]?["workStart"] as? String, "2025-03-03")
        XCTAssertEqual(byID[done]?["workEnd"] as? String, "2025-03-06")
        XCTAssertEqual(byID[running]?["workStart"] as? String, "2025-03-04")
        XCTAssertNil(byID[running]?["workEnd"] as? String, "a running card is open until today")
        XCTAssertEqual(byID[inReview]?["workEnd"] as? String, "2025-03-07")
        XCTAssertEqual(byID[byHand]?["workStart"] as? String, "2025-03-08")
        XCTAssertNil(byID[done]?["start"] as? String, "start/end stay the plan")
        XCTAssertEqual(r.body?["unscheduledCount"] as? Int, 2, "released and untouched; a card with a bar is not undated")
        let undated = try await f.t.json(.GET, "/v1/planning/timeline/unscheduled?projectID=\(f.project)", token: f.alice)
        XCTAssertEqual(Set((undated.body?["items"] as? [[String: Any]] ?? []).compactMap { $0["taskID"] as? String }), [released, untouched])

        // A finished bar ends where it ended; a running one reaches today but not beyond.
        let later = try await timeline(f, "from=2025-04-01&to=2025-05-01&projectID=\(f.project)")
        XCTAssertEqual(Set(rows(later.body).keys), [running, byHand])
        let future = try await timeline(f, "from=2090-01-01&to=2090-02-01&projectID=\(f.project)")
        XCTAssertEqual(Set(rows(future.body).keys), [])
    }

    func testRunningCardWithAFutureDueDateStaysInTheWindowOfThatDate() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let id = try await task(f, "Running with due date")
        _ = try await plan(f, id, ["dueAt": "2090-01-10T10:00:00Z"])
        try await claim(f, id)
        let r = try await timeline(f, "from=2090-01-01&to=2090-02-01&projectID=\(f.project)")
        XCTAssertEqual(rows(r.body)[id]?["end"] as? String, "2090-01-10")
    }
}
