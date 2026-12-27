import Fluent
import XCTVapor
@testable import TodoKit

/// ADR 0054: deleting a card moves it to the trash; it can be restored for 30 days.
final class TrashTests: XCTestCase {
    private func withFixture(_ body: (OAuthFixture) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { try await body(f) } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func card(_ f: OAuthFixture, _ title: String = "Accidentally deleted") async throws -> (id: UUID, path: String) {
        let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: title, details: "keep me")
        try await task.save(on: f.test.app.db)
        let id = try task.requireID()
        return (id, "/v1/tasks/\(id.uuidString)")
    }

    private func attach(_ f: OAuthFixture, to taskID: UUID) async throws -> Attachment {
        let data = Data([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])
        let a = Attachment()
        a.id = UUID(); a.taskID = taskID; a.ownerID = try f.user.requireID(); a.filename = "proof.png"; a.role = "evidence"
        a.mediaType = "image/png"; a.size = data.count; a.checksum = AttachmentChecksum.sha256(data); a.status = "complete"
        a.objectKey = "attachments/\(try a.requireID().uuidString.lowercased())"
        try await a.save(on: f.test.app.db)
        try await DatabaseStore().put(key: a.objectKey, data: data, db: f.test.app.db)
        return a
    }

    /// A second account with the given role on the fixture project.
    private func member(_ f: OAuthFixture, _ role: ProjectRole) async throws -> String {
        let user = User(displayName: "Member \(role.rawValue)", isAdmin: false)
        try await user.save(on: f.test.app.db)
        try await ProjectGrant(projectID: f.project.requireID(), principalType: "person", principalID: user.requireID(), role: role).save(on: f.test.app.db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.test.app.db)
        return token
    }

    private func trashIDs(_ f: OAuthFixture, token: String) async throws -> [String] {
        let r = try await f.test.json(.GET, "/v1/trash", token: token)
        XCTAssertEqual(r.status, .ok)
        return try XCTUnwrap(r.list).compactMap { $0["id"] as? String }
    }

    func testEditRoleMovesCardToTrashAndRestoresIt() async throws {
        try await withFixture { f in
            let (id, path) = try await card(f)
            let attachment = try await attach(f, to: id)
            let commented = try await f.test.json(.POST, "\(path)/comments", ["body": "history"], token: f.session)
            XCTAssertEqual(commented.status, .created)
            let reader = try await member(f, .read), commenter = try await member(f, .comment), editor = try await member(f, .edit)
            for token in [reader, commenter] {
                let refused = try await f.test.json(.DELETE, path, token: token)
                XCTAssertEqual(refused.status, .forbidden)
            }
            let deleted = try await f.test.json(.DELETE, path, token: editor)
            XCTAssertEqual(deleted.status, .noContent)

            let gone = try await f.test.json(.GET, "\(path)/comments", token: f.session)
            XCTAssertEqual(gone.status, .notFound)
            let listed = try await f.test.json(.GET, "/v1/tasks", token: f.session)
            XCTAssertFalse(listed.list?.contains { $0["id"] as? String == id.uuidString } ?? true)
            let entries = try await f.test.json(.GET, "/v1/trash", token: editor)
            let entry = try XCTUnwrap(entries.list?.first)
            XCTAssertEqual(entry["id"] as? String, id.uuidString)
            XCTAssertEqual(entry["title"] as? String, "Accidentally deleted")
            XCTAssertEqual(entry["projectName"] as? String, "Allowed")
            XCTAssertNotNil(entry["deletedAt"])
            XCTAssertNotNil(entry["purgeAt"])
            let hidden = try await trashIDs(f, token: reader)
            XCTAssertEqual(hidden, [])

            // The attachment cleanup must not take the files of a card that can still be restored.
            try await AttachmentService().cleanup(db: f.test.app.db)
            let kept = try await Attachment.find(attachment.requireID(), on: f.test.app.db)
            XCTAssertNotNil(kept)

            for token in [reader, commenter] {
                let refused = try await f.test.json(.POST, "\(path)/restore", token: token)
                XCTAssertEqual(refused.status, .forbidden)
            }
            let restored = try await f.test.json(.POST, "\(path)/restore", token: editor)
            XCTAssertEqual(restored.status, .ok)
            XCTAssertEqual(restored.body?["title"] as? String, "Accidentally deleted")
            let comments = try await f.test.json(.GET, "\(path)/comments", token: f.session)
            XCTAssertEqual(comments.list?.count, 1)
            let files = try await f.test.json(.GET, "\(path)/attachments", token: f.session)
            XCTAssertEqual(files.list?.count, 1)
            let empty = try await trashIDs(f, token: f.session)
            XCTAssertEqual(empty, [])
        }
    }

    func testTrashedCardDisappearsFromOverviewsAndSync() async throws {
        try await withFixture { f in
            let (id, path) = try await card(f, "Hidden marker")
            let asked = try await f.test.json(.POST, "\(path)/questions", ["prompt": "Marker question?", "options": ["a", "b"]], token: f.session)
            XCTAssertTrue(asked.status == .ok || asked.status == .created, "\(asked.body ?? [:])")
            func mentions(_ url: String) async throws -> Bool {
                var found = false
                try await f.test.app.test(.GET, url, beforeRequest: { $0.headers.bearerAuthorization = .init(token: f.session) }) { res async in
                    XCTAssertEqual(res.status, .ok, url)
                    found = res.body.string.contains("Hidden marker") || res.body.string.contains("Marker question")
                }
                return found
            }
            let surfaces = ["/v1/command-center", "/v1/questions", "/v1/tasks", "/v1/sync/changes"]
            for url in surfaces {
                let before = try await mentions(url)
                XCTAssertTrue(before, url)
            }
            let deleted = try await f.test.json(.DELETE, path, token: f.session)
            XCTAssertEqual(deleted.status, .noContent)
            for url in surfaces {
                let after = try await mentions(url)
                XCTAssertFalse(after, url)
            }
            let tombstones = try await SyncChange.query(on: f.test.app.db).filter(\.$entityID == id).filter(\.$kind == "delete").count()
            XCTAssertEqual(tombstones, 1)
            let restored = try await f.test.json(.POST, "\(path)/restore", token: f.session)
            XCTAssertEqual(restored.status, .ok)
            for url in surfaces {
                let again = try await mentions(url)
                XCTAssertTrue(again, url)
            }
        }
    }

    func testCleanupRemovesCardsAndAttachmentsAfterThirtyDays() async throws {
        try await withFixture { f in
            let (id, path) = try await card(f)
            let attachment = try await attach(f, to: id)
            let aid = try attachment.requireID()
            let (keptID, _) = try await card(f, "Still alive")
            _ = try await f.test.json(.DELETE, path, token: f.session)

            let early = try await ExpiredCleanup().run(on: f.test.app.db, now: Date().addingTimeInterval(29 * 86_400))
            XCTAssertEqual(early.trashedTasks, 0)
            let still = try await trashIDs(f, token: f.session)
            XCTAssertEqual(still, [id.uuidString])

            let late = try await ExpiredCleanup().run(on: f.test.app.db, now: Date().addingTimeInterval(31 * 86_400))
            XCTAssertEqual(late.trashedTasks, 1)
            let row = try await TodoTask.query(on: f.test.app.db).withDeleted().filter(\.$id == id).first()
            XCTAssertNil(row)
            let meta = try await Attachment.find(aid, on: f.test.app.db)
            XCTAssertNil(meta)
            let blobs = try await AttachmentBlob.query(on: f.test.app.db).filter(\.$attachmentID == aid).count()
            XCTAssertEqual(blobs, 0)
            let alive = try await TodoTask.find(keptID, on: f.test.app.db)
            XCTAssertNotNil(alive)
            let restored = try await f.test.json(.POST, "\(path)/restore", token: f.session)
            XCTAssertEqual(restored.status, .notFound)
        }
    }

    func testAgentStillNeedsConfirmationAndCanRestoreOverMCP() async throws {
        try await withFixture { f in
            let access = try await f.tokens(scope: "projects:read tasks:read tasks:write").access
            let (id, path) = try await card(f)
            func call(_ name: String, _ args: [String: Any], _ token: String) async throws -> (isError: Bool, text: String) {
                let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: token)
                let result = r.body?["result"] as? [String: Any]
                let text = (result?["content"] as? [[String: Any]])?.first?["text"] as? String
                return (result?["isError"] as? Bool ?? (result == nil), text ?? "\(r.body ?? [:])")
            }
            let first = try await call("delete_task", ["taskID": id.uuidString], access)
            XCTAssertTrue(first.isError)
            XCTAssertTrue(first.text.contains("confirmation_required"), first.text)
            let untouched = try await TodoTask.find(id, on: f.test.app.db)
            XCTAssertNotNil(untouched)
            let pending = try await ActionRequest.query(on: f.test.app.db).first()
            let request = try XCTUnwrap(pending)
            XCTAssertTrue(request.summary.contains("Papierkorb"), request.summary)
            let confirmed = try await f.test.json(.POST, "/v1/action-requests/\(try request.requireID())/confirm", token: f.session)
            XCTAssertEqual(confirmed.body?["state"] as? String, "executed", "\(confirmed.body ?? [:])")

            let listed = try await call("list_trash", [:], access)
            XCTAssertTrue(listed.text.contains(id.uuidString), listed.text)
            let restored = try await call("restore_task", ["taskID": id.uuidString], access)
            XCTAssertFalse(restored.isError, restored.text)
            let back = try await f.test.json(.GET, "\(path)/comments", token: f.session)
            XCTAssertEqual(back.status, .ok)
            _ = try await f.test.json(.DELETE, path, token: f.session)
            // A connection without the write scope cannot restore.
            let readOnly = try await f.tokens(scope: "projects:read tasks:read").access
            let refused = try await call("restore_task", ["taskID": id.uuidString], readOnly)
            XCTAssertTrue(refused.isError, refused.text)
            let stillTrashed = try await TodoTask.find(id, on: f.test.app.db)
            XCTAssertNil(stillTrashed)
        }
    }

    func testMCPTrashStaysInsideTheConnectionGrant() async throws {
        try await withFixture { f in
            let access = try await f.tokens(scope: "projects:read tasks:read tasks:write").access
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.other.requireID(), title: "Outside grant", details: "")
            try await task.save(on: f.test.app.db)
            let id = try task.requireID()
            _ = try await f.test.json(.DELETE, "/v1/tasks/\(id)", token: f.session)
            let listed = try await f.rpc("tools/call", ["name": "list_trash", "arguments": [String: Any]()], access: access)
            XCTAssertFalse("\(listed.body ?? [:])".contains(id.uuidString))
            let restored = try await f.rpc("tools/call", ["name": "restore_task", "arguments": ["taskID": id.uuidString]], access: access)
            XCTAssertEqual((restored.body?["result"] as? [String: Any])?["isError"] as? Bool, true, "\(restored.body ?? [:])")
            let still = try await TodoTask.find(id, on: f.test.app.db)
            XCTAssertNil(still)
        }
    }

    func testPlanImportWorksWhileACardIsInTheTrash() async throws {
        try await withFixture { f in
            let access = try await f.tokens(scope: "projects:read tasks:read tasks:write").access
            let (id, path) = try await card(f, "Planned")
            try await TaskExternalKey(taskID: id, projectID: try f.project.requireID(), externalKey: "plan#a").save(on: f.test.app.db)
            _ = try await f.test.json(.DELETE, path, token: f.session)
            let args: [String: Any] = ["projectID": try f.project.requireID().uuidString,
                "items": [["externalKey": "plan#a", "title": "Planned"]]]
            let r = try await f.rpc("tools/call", ["name": "import_plan", "arguments": args], access: access)
            XCTAssertEqual((r.body?["result"] as? [String: Any])?["isError"] as? Bool ?? false, false, "\(r.body ?? [:])")
            let cards = try await TodoTask.query(on: f.test.app.db).filter(\.$title == "Planned").count()
            XCTAssertEqual(cards, 1)
        }
    }

    func testCardWithOpenAgentJobCannotBeDeleted() async throws {
        try await withFixture { f in
            let (id, path) = try await card(f)
            let device = RunnerDevice()
            device.ownerID = try f.user.requireID(); device.label = "Mac"
            try await device.save(on: f.test.app.db)
            let binding = ProjectRunnerBinding(projectID: try f.project.requireID(), deviceID: try device.requireID(), repositoryKey: "repo", label: "repo")
            try await binding.save(on: f.test.app.db)
            let job = AgentJob(taskID: id, projectID: try f.project.requireID(), bindingID: try binding.requireID(),
                requestedBy: try f.user.requireID(), taskRevision: 1, mode: "implement", scope: "x", state: "queued", progress: "", result: nil)
            try await job.save(on: f.test.app.db)
            let refused = try await f.test.json(.DELETE, path, token: f.session)
            XCTAssertEqual(refused.status, .conflict)
            job.state = "failed"
            try await job.save(on: f.test.app.db)
            let deleted = try await f.test.json(.DELETE, path, token: f.session)
            XCTAssertEqual(deleted.status, .noContent)
            // A finished job must not stop the purge.
            let report = try await ExpiredCleanup().run(on: f.test.app.db, now: Date().addingTimeInterval(31 * 86_400))
            XCTAssertEqual(report.trashedTasks, 1)
            let jobs = try await AgentJob.query(on: f.test.app.db).count()
            XCTAssertEqual(jobs, 0)
        }
    }
}
