import Fluent
import XCTVapor
@testable import TodoKit

final class MCPPlanningToolsTests: XCTestCase {
    let names = ["get_task_planning", "update_task_planning", "list_planned_tasks", "list_schedule", "set_dependencies", "list_dependencies", "remove_dependency", "list_milestones", "create_milestone", "assign_milestone", "unassign_milestone", "delete_milestone", "update_milestone", "get_timeline"]

    func testToolsRegistered() {
        for name in names { XCTAssertTrue(MCPController.tools.contains { $0.name == name }, name) }
    }

    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], _ token: String) async throws -> (Bool, String, Any?) {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: token)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any])
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return (result["isError"] as? Bool ?? false, text, try? JSONSerialization.jsonObject(with: Data(text.utf8)))
    }

    func testPlanningPatchVersionAndValidation() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Plan", details: "")
            try await task.save(on: f.test.app.db)
            let id = try task.requireID().uuidString
            let updated = try await call(f, "update_task_planning", ["taskID": id, "version": 1, "dueDate": "2026-11-03", "dueTime": "12:30", "priority": 3], token)
            XCTAssertFalse(updated.0, updated.1)
            let read = try await call(f, "get_task_planning", ["taskID": id], token)
            XCTAssertEqual((read.2 as? [String: Any])?["priority"] as? Int, 3)
            let stale = try await call(f, "update_task_planning", ["taskID": id, "version": 1, "priority": 0], token)
            XCTAssertTrue(stale.0); XCTAssertEqual(stale.1, "version_conflict")
            for bad: [String: Any] in [["priority": 4], ["priority": 1.5], ["version": -1], ["dueDate": "2026-02-30"], ["dueTime": "25:00"], ["reminders": Array(repeating: "2026-11-03T12:00:00Z", count: 101)], ["recurrence": ["frequency": "bad", "interval": 1, "timeZone": "UTC"]]] {
                let r = try await call(f, "update_task_planning", bad.merging(["taskID": id]) { $1 }, token)
                XCTAssertTrue(r.0, r.1)
            }
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }
    func testStartOnIsWrittenOnlyWhenTheKeyIsSent() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Plan", details: "")
            try await task.save(on: f.test.app.db)
            let id = try task.requireID().uuidString
            let set = try await call(f, "update_task_planning", ["taskID": id, "startOn": "2027-03-02", "dueDate": "2027-03-10"], token)
            XCTAssertFalse(set.0, set.1)
            XCTAssertEqual((set.2 as? [String: Any])?["startOn"] as? String, "2027-03-02")
            let kept = try await call(f, "update_task_planning", ["taskID": id, "priority": 2], token)
            XCTAssertEqual((kept.2 as? [String: Any])?["startOn"] as? String, "2027-03-02")
            XCTAssertNil((kept.2 as? [String: Any])?["plannedAt"] as? String, "start_on never fills planned_at")
            let cleared = try await call(f, "update_task_planning", ["taskID": id, "startOn": NSNull()], token)
            XCTAssertFalse(cleared.0, cleared.1)
            XCTAssertNil((cleared.2 as? [String: Any])?["startOn"] as? String)
            for bad: Any in ["2027-02-30", "2027-03-02T00:00:00Z", 20270302] {
                let r = try await call(f, "update_task_planning", ["taskID": id, "startOn": bad], token)
                XCTAssertTrue(r.0, "\(bad)"); XCTAssertEqual(r.1, "invalid_start_on")
            }
            let tool = try XCTUnwrap(MCPController.tools.first { $0.name == "update_task_planning" })
            XCTAssertTrue(String(describing: tool).contains("startOn"))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testScheduleFieldsAndListScheduleRespectGrant() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            let owner = try f.user.requireID()
            let inside = TodoTask(ownerID: owner, projectID: try f.project.requireID(), title: "Inside", details: "")
            let outside = TodoTask(ownerID: owner, projectID: try f.other.requireID(), title: "Outside", details: "")
            try await inside.save(on: db); try await outside.save(on: db)
            let id = try inside.requireID().uuidString, oid = try outside.requireID().uuidString
            let start = "2027-01-15T09:00:00Z"
            let set = try await call(f, "update_task_planning", ["taskID": id, "plannedAt": start, "plannedMinutes": 45, "plannedAllDay": false], token)
            XCTAssertFalse(set.0, set.1)
            XCTAssertEqual((set.2 as? [String: Any])?["plannedMinutes"] as? Int, 45)
            let read = try await call(f, "get_task_planning", ["taskID": id], token)
            XCTAssertEqual((read.2 as? [String: Any])?["plannedMinutes"] as? Int, 45)
            // Same planning on a card outside the grant exists but must not show up.
            let p = TaskPlanning(taskID: try outside.requireID()); p.plannedAt = ISO8601DateFormatter().date(from: start)
            try await p.save(on: db)
            let window: [String: Any] = ["from": "2027-01-15T00:00:00Z", "to": "2027-01-16T00:00:00Z"]
            let list = try await call(f, "list_schedule", window, token)
            XCTAssertFalse(list.0, list.1)
            let items = try XCTUnwrap((list.2 as? [String: Any])?["items"] as? [[String: Any]])
            XCTAssertEqual(items.compactMap { $0["taskID"] as? String }, [id])
            let denied = try await call(f, "list_schedule", window.merging(["projectID": try f.other.requireID().uuidString]) { $1 }, token)
            XCTAssertTrue(denied.0); XCTAssertEqual(denied.1, notReleased)
            let wide = try await call(f, "list_schedule", ["from": "2027-01-01T00:00:00Z", "to": "2027-04-01T00:00:00Z"], token)
            XCTAssertTrue(wide.0); XCTAssertEqual(wide.1, "window_too_large")
            // Agents cannot grant the watcher permission; invalid durations fail like REST.
            for bad: [String: Any] in [["autoStart": true], ["plannedMinutes": 3], ["plannedMinutes": 2000], ["plannedAllDay": "yes"]] {
                let r = try await call(f, "update_task_planning", bad.merging(["taskID": id]) { $1 }, token)
                XCTAssertTrue(r.0, r.1)
            }
            let all = try await call(f, "update_task_planning", ["taskID": id, "plannedAllDay": true], token)
            XCTAssertFalse(all.0, all.1)
            let cleared = try await call(f, "update_task_planning", ["taskID": id, "plannedAt": NSNull()], token)
            XCTAssertFalse(cleared.0, cleared.1)
            XCTAssertEqual((cleared.2 as? [String: Any])?["plannedAllDay"] as? Bool, false)
            XCTAssertNil((cleared.2 as? [String: Any])?["plannedMinutes"])
            _ = oid
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testDependencyReplacementCycleRemovalAndGrant() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access
            let db = f.test.app.db
            let a = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "A", details: "")
            let b = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "B", details: "")
            let hidden = TodoTask(ownerID: try f.user.requireID(), projectID: try f.other.requireID(), title: "Hidden", details: "")
            try await a.save(on: db); try await b.save(on: db); try await hidden.save(on: db)
            let aid = try a.requireID().uuidString, bid = try b.requireID().uuidString, hid = try hidden.requireID().uuidString
            let set = try await call(f, "set_dependencies", ["taskID": aid, "blockedBy": [bid]], token)
            XCTAssertFalse(set.0, set.1)
            let list = try await call(f, "list_dependencies", ["taskID": aid], token)
            XCTAssertEqual((list.2 as? [[String: Any]])?.count, 1)
            let cycle = try await call(f, "set_dependencies", ["taskID": bid, "blockedBy": [aid]], token)
            XCTAssertTrue(cycle.0); XCTAssertEqual(cycle.1, "dependency_cycle")
            let hiddenSet = try await call(f, "set_dependencies", ["taskID": aid, "blockedBy": [hid]], token)
            XCTAssertTrue(hiddenSet.0); XCTAssertEqual(hiddenSet.1, "not_found")
            let preserved = try await call(f, "list_dependencies", ["taskID": aid], token)
            XCTAssertEqual((preserved.2 as? [[String: Any]])?.count, 1)
            let hiddenRemove = try await call(f, "remove_dependency", ["taskID": aid, "otherTaskID": hid], token)
            XCTAssertTrue(hiddenRemove.0); XCTAssertEqual(hiddenRemove.1, "not_found")
            let removed = try await call(f, "remove_dependency", ["taskID": aid, "otherTaskID": bid], token)
            XCTAssertFalse(removed.0, removed.1)
            let clear = try await call(f, "set_dependencies", ["taskID": aid, "blockedBy": []], token)
            XCTAssertFalse(clear.0, clear.1)
            let notes = try await ActivityEvent.query(on: db).filter(\.$taskID == a.requireID()).all()
            XCTAssertTrue(notes.contains { $0.kind == "task.dependency_added" })
            XCTAssertTrue(notes.contains { $0.kind == "task.dependency_removed" })
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testUpdateMilestoneKeepsAssignmentsAndRespectsGrant() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            let pid = try f.project.requireID().uuidString
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Task", details: "")
            try await task.save(on: db)
            let created = try await call(f, "create_milestone", ["projectID": pid, "title": "Beta", "dueDate": "2027-03-25"], token)
            let mid = try XCTUnwrap((created.2 as? [String: Any])?["id"] as? String)
            _ = try await call(f, "assign_milestone", ["taskID": try task.requireID().uuidString, "milestoneID": mid], token)
            let renamed = try await call(f, "update_milestone", ["milestoneID": mid, "title": "Release"], token)
            XCTAssertFalse(renamed.0, renamed.1)
            XCTAssertEqual((renamed.2 as? [String: Any])?["title"] as? String, "Release")
            XCTAssertEqual((renamed.2 as? [String: Any])?["dueAt"] as? String, "2027-03-25T00:00:00Z")
            let moved = try await call(f, "update_milestone", ["milestoneID": mid, "dueDate": "2027-04-02"], token)
            XCTAssertEqual((moved.2 as? [String: Any])?["dueAt"] as? String, "2027-04-02T00:00:00Z")
            XCTAssertEqual((moved.2 as? [String: Any])?["title"] as? String, "Release")
            let cleared = try await call(f, "update_milestone", ["milestoneID": mid, "dueDate": NSNull()], token)
            XCTAssertFalse(cleared.0, cleared.1)
            XCTAssertNil((cleared.2 as? [String: Any])?["dueAt"] as? String)
            // The members stay (no delete and re-create).
            let links = try await PlanningMilestoneTask.query(on: db).filter(\.$milestoneID == UUID(uuidString: mid)!).count()
            XCTAssertEqual(links, 1)
            for (args, code) in [(["milestoneID": mid] as [String: Any], "invalid_milestone_patch"), (["milestoneID": mid, "title": " "], "invalid_title"),
                                 (["milestoneID": mid, "dueDate": "2027-02-30"], "invalid_date")] {
                let r = try await call(f, "update_milestone", args, token)
                XCTAssertTrue(r.0, "\(args)"); XCTAssertEqual(r.1, code)
            }
            // A milestone of a project outside the grant does not exist for the connection.
            let foreign = PlanningMilestone(projectID: try f.other.requireID(), title: "Hidden", dueAt: nil)
            try await foreign.save(on: db)
            let denied = try await call(f, "update_milestone", ["milestoneID": try foreign.requireID().uuidString, "title": "X"], token)
            XCTAssertTrue(denied.0); XCTAssertEqual(denied.1, "not_found")
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testGetTimelineReadsLongWindowsAndUnscheduledCardsInsideTheGrant() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            let owner = try f.user.requireID()
            let inside = TodoTask(ownerID: owner, projectID: try f.project.requireID(), title: "Inside", details: "")
            let undated = TodoTask(ownerID: owner, projectID: try f.project.requireID(), title: "Undated", details: "")
            let outside = TodoTask(ownerID: owner, projectID: try f.other.requireID(), title: "Outside", details: "")
            let outsideUndated = TodoTask(ownerID: owner, projectID: try f.other.requireID(), title: "Outside undated", details: "")
            for t in [inside, undated, outside, outsideUndated] { try await t.save(on: db) }
            _ = try await call(f, "update_task_planning", ["taskID": try inside.requireID().uuidString, "startOn": "2027-02-01", "dueDate": "2027-06-30"], token)
            let p = TaskPlanning(taskID: try outside.requireID()); p.startOn = "2027-02-01"; try await p.save(on: db)
            // 200 days: longer than list_schedule allows.
            let window = try await call(f, "get_timeline", ["from": "2027-01-01", "to": "2027-07-20", "timeZone": "Europe/Berlin"], token)
            XCTAssertFalse(window.0, window.1)
            let body = try XCTUnwrap(window.2 as? [String: Any])
            XCTAssertEqual((body["rows"] as? [[String: Any]])?.compactMap { $0["title"] as? String }, ["Inside"])
            XCTAssertEqual((body["rows"] as? [[String: Any]])?.first?["start"] as? String, "2027-02-01")
            XCTAssertEqual(body["unscheduledCount"] as? Int, 1, "only cards inside the grant are counted")
            let list = try await call(f, "get_timeline", ["unscheduled": true], token)
            XCTAssertFalse(list.0, list.1)
            XCTAssertEqual(((list.2 as? [String: Any])?["items"] as? [[String: Any]])?.compactMap { $0["title"] as? String }, ["Undated"])
            let scoped = try await call(f, "get_timeline", ["from": "2027-01-01", "to": "2027-07-20", "projectID": try f.project.requireID().uuidString, "limit": 1], token)
            XCTAssertFalse(scoped.0, scoped.1)
            let denied = try await call(f, "get_timeline", ["from": "2027-01-01", "to": "2027-02-01", "projectID": try f.other.requireID().uuidString], token)
            XCTAssertTrue(denied.0); XCTAssertEqual(denied.1, notReleased)
            let missing = try await call(f, "get_timeline", ["from": "2027-01-01"], token)
            XCTAssertTrue(missing.0); XCTAssertEqual(missing.1, "invalid_window")
            let wide = try await call(f, "get_timeline", ["from": "2027-01-01", "to": "2028-03-01"], token)
            XCTAssertTrue(wide.0); XCTAssertEqual(wide.1, "window_too_large")
            // The real working time from the history reaches agents too (card 7DEEAC43).
            try await appendActivity(taskID: undated.requireID(), actorType: .person, actorID: owner, kind: "task.claimed", subjectID: nil, on: db)
            undated.status = "in_progress"; try await undated.save(on: db)
            let worked = try await call(f, "get_timeline", ["from": "2020-01-01", "to": "2021-01-01"], token)
            XCTAssertEqual(((worked.2 as? [String: Any])?["rows"] as? [[String: Any]])?.count, 0, "work of today is not in an old window")
            let today = CalendarDay(Date(), in: TimeZone(identifier: "UTC")!)
            let now = try await call(f, "get_timeline", ["from": today.adding(days: -7).text, "to": today.adding(days: 7).text], token)
            XCTAssertNotNil(((now.2 as? [String: Any])?["rows"] as? [[String: Any]])?.first { $0["title"] as? String == "Undated" }?["workStart"] as? String)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testMilestoneLifecycleRequiresConfirmation() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            let pid = try f.project.requireID().uuidString
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Task", details: "")
            try await task.save(on: db)
            let tid = try task.requireID().uuidString
            let created = try await call(f, "create_milestone", ["projectID": pid, "title": "Release", "dueDate": "2026-12-01"], token)
            XCTAssertFalse(created.0, created.1)
            let mid = try XCTUnwrap((created.2 as? [String: Any])?["id"] as? String)
            let args = ["taskID": tid, "milestoneID": mid]
            let assigned = try await call(f, "assign_milestone", args, token)
            XCTAssertFalse(assigned.0, assigned.1)
            let list = try await call(f, "list_milestones", ["projectID": pid], token)
            let milestone = try XCTUnwrap((list.2 as? [[String: Any]])?.first)
            XCTAssertEqual((milestone["tasks"] as? [[String: Any]])?.count, 1)
            let unassigned = try await call(f, "unassign_milestone", args, token)
            XCTAssertFalse(unassigned.0, unassigned.1)
            let deletion = try await call(f, "delete_milestone", ["milestoneID": mid], token)
            XCTAssertTrue(deletion.0)
            let pending = try XCTUnwrap(deletion.2 as? [String: Any])
            XCTAssertEqual(pending["error"] as? String, "confirmation_required")
            let stored = try await PlanningMilestone.find(UUID(uuidString: mid)!, on: db)
            XCTAssertNotNil(stored)
            let again = try await call(f, "delete_milestone", ["milestoneID": mid], token)
            XCTAssertEqual((again.2 as? [String: Any])?["actionRequestID"] as? String, pending["actionRequestID"] as? String)
            let requestID = try XCTUnwrap((pending["actionRequestID"] as? String).flatMap(UUID.init(uuidString:)))
            let confirmed = try await ActionRequestService(user: f.user, db: db).confirm(requestID)
            XCTAssertEqual(confirmed.state, "executed")
            let gone = try await PlanningMilestone.find(UUID(uuidString: mid)!, on: db)
            XCTAssertNil(gone)
            let remaining = try await TodoTask.find(task.requireID(), on: db)
            XCTAssertNotNil(remaining)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testEveryToolScopeGrantRoleAndInvalidArguments() async throws {
        let f = try await OAuthFixture.make()
        do {
            let db = f.test.app.db
            let writer = try await f.tokens().access
            let noScope = try await f.tokens(scope: "projects:read").access
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Task", details: "")
            let hidden = TodoTask(ownerID: try f.user.requireID(), projectID: try f.other.requireID(), title: "Hidden", details: "")
            try await task.save(on: db); try await hidden.save(on: db)
            let m = try await PlanningService(user: f.user, db: db).createMilestone(projectID: f.project.requireID(), title: "M", dueAt: nil)
            let hm = try await PlanningService(user: f.user, db: db).createMilestone(projectID: f.other.requireID(), title: "H", dueAt: nil)
            func args(_ name: String, hidden outside: Bool) throws -> [String: Any] {
                let tid = try (outside ? hidden : task).requireID().uuidString
                let pid = try (outside ? f.other : f.project).requireID().uuidString
                let mid = try (outside ? hm : m).requireID().uuidString
                switch name {
                case "list_planned_tasks": return ["view": "today", "projectID": pid]
                case "list_schedule": return ["from": "2027-01-01T00:00:00Z", "to": "2027-01-02T00:00:00Z", "projectID": pid]
                case "list_milestones": return ["projectID": pid]
                case "create_milestone": return ["projectID": pid, "title": "New"]
                case "delete_milestone": return ["milestoneID": mid]
                case "update_milestone": return ["milestoneID": mid, "title": "Renamed"]
                case "get_timeline": return ["from": "2027-01-01", "to": "2027-01-02", "projectID": pid]
                case "assign_milestone", "unassign_milestone": return ["taskID": tid, "milestoneID": mid]
                case "set_dependencies": return ["taskID": tid, "blockedBy": []]
                case "remove_dependency": return ["taskID": tid, "otherTaskID": tid]
                default: return ["taskID": tid]
                }
            }
            for name in names {
                let scope = try await call(f, name, args(name, hidden: false), noScope)
                XCTAssertTrue(scope.0, name); XCTAssertEqual(scope.1, "insufficient_scope", name)
                let grant = try await call(f, name, args(name, hidden: true), writer)
                XCTAssertTrue(grant.0, name); XCTAssertEqual(grant.1, name.hasSuffix("te_milestone") && name != "create_milestone" ? "not_found" : notReleased, name)
                let invalid = try await call(f, name, [:], writer)
                XCTAssertTrue(invalid.0, name)
            }
            // Remove current rights while retaining the OAuth connection and its project list.
            let owner = User(displayName: "New owner", isAdmin: false); try await owner.save(on: db)
            let sharing = try await ProjectSharing.query(on: db).filter(\.$projectID == f.project.requireID()).first() ?? ProjectSharing(project: f.project)
            sharing.ownerType = "person"; sharing.ownerID = try owner.requireID(); try await sharing.save(on: db)
            f.project.ownerID = try owner.requireID(); try await f.project.save(on: db)
            for name in names {
                let role = try await call(f, name, args(name, hidden: false), writer)
                XCTAssertTrue(role.0, name)
            }
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testPlannedViewsAndLimitsMatchRESTAndExcludeHiddenProjects() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(secondsFromGMT: 0)!
            let today = cal.startOfDay(for: Date()).addingTimeInterval(3600)
            for project in [f.project, f.other] {
                for offset in [0, 2] {
                    let task = TodoTask(ownerID: try f.user.requireID(), projectID: try project.requireID(), title: "Due", details: "")
                    try await task.save(on: db)
                    _ = try await db.transaction { tx in
                        try await PlanningService(user: f.user, db: tx).put(task.requireID(), data: PlanningData(dueAt: today.addingTimeInterval(Double(offset) * 86400), priority: 2, reminders: []))
                    }
                }
            }
            for (view, path) in [("today", "today"), ("upcoming", "upcoming"), ("up_next", "up-next")] {
                let result = try await call(f, "list_planned_tasks", ["view": view], token)
                XCTAssertFalse(result.0, result.1)
                let rows = try XCTUnwrap(result.2 as? [[String: Any]])
                XCTAssertEqual(rows.count, view == "up_next" ? 2 : 1)
                let rest = try await f.test.json(.GET, "/v1/planning/" + path, token: f.session)
                let visible = rest.list?.filter { ($0["task"] as? [String: Any])?["projectID"] as? String == (try? f.project.requireID().uuidString) }
                XCTAssertEqual(rows.map { ($0["task"] as? [String: Any])?["id"] as? String }, visible?.map { ($0["task"] as? [String: Any])?["id"] as? String })
                let limited = try await call(f, "list_planned_tasks", ["view": view, "limit": 1], token)
                XCTAssertEqual((limited.2 as? [[String: Any]])?.count, 1)
            }
            for limit in [0, -1, 201] {
                let invalid = try await call(f, "list_planned_tasks", ["view": "today", "limit": limit], token)
                XCTAssertTrue(invalid.0)
            }
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testPlanningPatchPreservesFieldsClearsAndWritesSync() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Recurring", details: "")
            try await task.save(on: db)
            let tid = try task.requireID().uuidString
            let before = try await SyncChange.query(on: db).filter(\.$entityID == task.requireID()).count()
            let first = try await call(f, "update_task_planning", ["taskID": tid, "version": 1, "dueAt": "2026-11-03T12:30:00Z", "plannedAt": "2026-11-02T08:00:00Z", "recurrence": ["frequency": "daily", "interval": 2, "timeZone": "Europe/Berlin"], "reminders": ["2026-11-03T12:00:00.123Z"]], token)
            XCTAssertFalse(first.0, first.1)
            let second = try await call(f, "update_task_planning", ["taskID": tid, "version": 2, "priority": 2], token)
            XCTAssertFalse(second.0, second.1)
            let value = try XCTUnwrap(second.2 as? [String: Any])
            XCTAssertEqual(value["dueAt"] as? String, "2026-11-03T12:30:00Z")
            XCTAssertEqual((value["reminders"] as? [String])?.count, 1)
            XCTAssertEqual((value["recurrence"] as? [String: Any])?["interval"] as? Int, 2)
            let clear = try await call(f, "update_task_planning", ["taskID": tid, "dueDate": NSNull(), "plannedAt": NSNull(), "recurrence": NSNull(), "reminders": []], token)
            XCTAssertFalse(clear.0, clear.1)
            let row = try await TaskPlanning.find(task.requireID(), on: db)
            XCTAssertNil(row?.dueAt); XCTAssertNil(row?.plannedAt); XCTAssertNil(row?.recurrence); XCTAssertEqual(row?.reminders.count, 0)
            let after = try await SyncChange.query(on: db).filter(\.$entityID == task.requireID()).count()
            XCTAssertEqual(after, before + 3)
            // Existing task tools still work.
            let get = try await call(f, "get_task", ["id": tid], token)
            XCTAssertFalse(get.0, get.1)
            let list = try await call(f, "list_tasks", ["projectID": try f.project.requireID().uuidString], token)
            XCTAssertFalse(list.0, list.1)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testConfirmationRechecksGrantAndKeepsMilestone() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            let m = try await PlanningService(user: f.user, db: db).createMilestone(projectID: f.project.requireID(), title: "M", dueAt: nil)
            let deletion = try await call(f, "delete_milestone", ["milestoneID": try m.requireID().uuidString], token)
            let rid = try XCTUnwrap((deletion.2 as? [String: Any])?["actionRequestID"] as? String)
            let request = try await ActionRequest.find(UUID(uuidString: rid)!, on: db)
            let grant = try await OAuthGrant.find(XCTUnwrap(request?.grantID), on: db)
            grant?.explicitProjects = []; try await grant?.save(on: db)
            let result = try await ActionRequestService(user: f.user, db: db).confirm(UUID(uuidString: rid)!)
            XCTAssertEqual(result.state, "failed"); XCTAssertEqual(result.result?.code, "not_found")
            let stillPresent = try await PlanningMilestone.find(m.requireID(), on: db)
            XCTAssertNotNil(stillPresent)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testReadOnlyRoleCannotWritePlanningDependenciesOrMilestones() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Task", details: "")
            try await task.save(on: db)
            let m = try await PlanningService(user: f.user, db: db).createMilestone(projectID: f.project.requireID(), title: "M", dueAt: nil)
            let owner = User(displayName: "Owner", isAdmin: false); try await owner.save(on: db)
            let policy = try await ProjectSharing.query(on: db).filter(\.$projectID == f.project.requireID()).first() ?? ProjectSharing(project: f.project)
            policy.ownerType = "person"; policy.ownerID = try owner.requireID(); try await policy.save(on: db)
            f.project.ownerID = try owner.requireID(); try await f.project.save(on: db)
            try await ProjectGrant(projectID: f.project.requireID(), principalType: "person", principalID: f.user.requireID(), role: .read).save(on: db)
            let tid = try task.requireID().uuidString, mid = try m.requireID().uuidString
            let cases: [(String, [String: Any])] = [
                ("update_task_planning", ["taskID": tid, "priority": 1]),
                ("set_dependencies", ["taskID": tid, "blockedBy": []]),
                ("remove_dependency", ["taskID": tid, "otherTaskID": tid]),
                ("create_milestone", ["projectID": try f.project.requireID().uuidString, "title": "New"]),
                ("assign_milestone", ["taskID": tid, "milestoneID": mid]),
                ("unassign_milestone", ["taskID": tid, "milestoneID": mid]),
                ("delete_milestone", ["milestoneID": mid])]
            for (name, args) in cases {
                let result = try await call(f, name, args, token)
                XCTAssertTrue(result.0, name)
            }
            let read = try await call(f, "get_task_planning", ["taskID": tid], token)
            XCTAssertFalse(read.0, read.1)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testMilestoneMembersOutsideGrantAreHiddenAndPreventDeletionRequest() async throws {
        let f = try await OAuthFixture.make()
        do {
            let token = try await f.tokens().access, db = f.test.app.db
            let child = Project(ownerID: try f.user.requireID(), parentID: try f.project.requireID(), name: "Unselected child")
            try await child.save(on: db)
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try child.requireID(), title: "Private member", details: "")
            try await task.save(on: db)
            let s = PlanningService(user: f.user, db: db)
            let m = try await s.createMilestone(projectID: f.project.requireID(), title: "Parent milestone", dueAt: nil)
            try await db.transaction { tx in try await PlanningService(user: f.user, db: tx).milestoneMembership(m.requireID(), taskID: task.requireID(), remove: false) }
            let mid = try m.requireID().uuidString
            let list = try await call(f, "list_milestones", ["projectID": try f.project.requireID().uuidString], token)
            XCTAssertFalse(list.0, list.1)
            XCTAssertFalse(list.1.contains("Private member"))
            XCTAssertEqual(((list.2 as? [[String: Any]])?.first?["tasks"] as? [[String: Any]])?.count, 0)
            for name in ["assign_milestone", "unassign_milestone"] {
                let result = try await call(f, name, ["taskID": try task.requireID().uuidString, "milestoneID": mid], token)
                XCTAssertTrue(result.0); XCTAssertEqual(result.1, notReleased, "the person can read the project, the connection was not given it")
            }
            let deletion = try await call(f, "delete_milestone", ["milestoneID": mid], token)
            XCTAssertTrue(deletion.0); XCTAssertEqual(deletion.1, "not_found")
            let requests = try await ActionRequest.query(on: db).count()
            XCTAssertEqual(requests, 0)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

}
