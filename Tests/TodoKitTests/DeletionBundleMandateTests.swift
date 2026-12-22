import Fluent
import MySQLNIO
import SQLKit
import XCTVapor
@testable import TodoKit

/// Card 0843D13A: a connection with the person's brain mandate may decide the bundled deletion requests of other connections.
final class DeletionBundleMandateTests: XCTestCase {
    private struct Env { let f: OAuthFixture; let agent: String; let brain: String; let brainGrant: UUID }
    private struct Called { let isError: Bool; let text: String; let json: [String: Any]? }
    private static let scopes = "projects:read tasks:read tasks:write comments:write attachments:read attachments:write"

    private func run(_ body: (Env) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            let a = try await f.tokens(scope: Self.scopes)
            let first = try await OAuthGrant.query(on: f.test.app.db).first()
            let agentGrant = try XCTUnwrap(first?.id)
            let b = try await f.tokens(scope: Self.scopes)
            let second = try await OAuthGrant.query(on: f.test.app.db).filter(\.$id != agentGrant).first()
            try await body(Env(f: f, agent: a.access, brain: b.access, brainGrant: try XCTUnwrap(second?.id)))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func call(_ e: Env, _ token: String, _ name: String, _ args: [String: Any]) async throws -> Called {
        let r = try await e.f.rpc("tools/call", ["name": name, "arguments": args], access: token)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], "\(r.body ?? [:])")
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return Called(isError: result["isError"] as? Bool ?? false, text: text, json: (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any])
    }

    /// `deletions`: the person's switch "Löschanträge" (default off); nil leaves the key out, like an older client.
    @discardableResult
    private func mandate(_ e: Env, projects: [Project]? = nil, deletions: Bool? = true) async throws -> [String: Any] {
        let ids = try (projects ?? [e.f.project]).map { try $0.requireID().uuidString }
        var body: [String: Any] = ["grantID": e.brainGrant.uuidString, "projectIDs": ids]
        if let deletions { body["allowDeletionRequests"] = deletions }
        let r = try await e.f.test.json(.PUT, "/v1/settings/brain-mandate", body, token: e.f.session)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return r.body ?? [:]
    }

    private func decide(_ e: Env, _ ids: [String], _ decision: String = "confirm") async throws -> Called {
        try await call(e, e.brain, "decide_deletion_requests", ["actionRequestIDs": ids, "decision": decision, "quote": "Lino: ja"])
    }

    private func switchRows(_ e: Env) async throws -> [(kind: String, quote: String, projectName: Any?)] {
        let r = try await e.f.test.json(.GET, "/v1/settings/brain-mandate/audit", token: e.f.session)
        return (r.body?["items"] as? [[String: Any]] ?? []).filter { ($0["kind"] as? String)?.hasPrefix("mandate.deletions_") == true }
            .map { ($0["kind"] as! String, $0["quote"] as? String ?? "", $0["projectName"]) }
    }

    /// The switch is off for every new mandate and for an older client that does not send the key; the server enforces it.
    func testSwitchOffByDefaultRefusesListAndDecisionAndChangesNothing() async throws {
        try await run { e in
            let made = try await requested(e, 2)
            let fresh = try await mandate(e, deletions: nil)
            XCTAssertEqual(fresh["allowDeletionRequests"] as? Bool, false)
            for tool in ["list_deletion_requests", "decide_deletion_requests"] {
                let args: [String: Any] = tool.hasPrefix("list") ? [:] : ["actionRequestIDs": made.requests, "decision": "confirm", "quote": "Lino: ja"]
                let r = try await call(e, e.brain, tool, args)
                XCTAssertTrue(r.isError, r.text)
                XCTAssertTrue(r.text.contains("deletion_requests_not_allowed"), r.text)
            }
            let still = try await states(e)
            XCTAssertEqual(still, ["pending", "pending"])
            let kept = try await attachmentStatus(e, made.attachments[0])
            XCTAssertEqual(kept, "complete")
            let audits = try await BrainDecisionAudit.query(on: e.f.test.app.db).count()
            XCTAssertEqual(audits, 0)
            // The person can still decide in the app: the switch only limits the connection.
            let own = try await e.f.test.json(.GET, "/v1/action-requests", token: e.f.session)
            XCTAssertEqual(own.status, .ok)
        }
    }

    /// Turning it on opens exactly the deletion way; a PUT without the key keeps it; turning it off closes it again at once.
    func testSwitchOnAllowsAndOffBlocksAgainAndAnOlderClientKeepsIt() async throws {
        try await run { e in
            let made = try await requested(e, 3)
            let on = try await mandate(e, deletions: true)
            XCTAssertEqual(on["allowDeletionRequests"] as? Bool, true)
            let listed = try await call(e, e.brain, "list_deletion_requests", [:])
            XCTAssertFalse(listed.isError, listed.text)
            let kept = try await mandate(e, deletions: nil)
            XCTAssertEqual(kept["allowDeletionRequests"] as? Bool, true, "a request without the key keeps the switch")
            let first = try await decide(e, [made.requests[0]])
            XCTAssertFalse(first.isError, first.text)
            let off = try await mandate(e, deletions: false)
            XCTAssertEqual(off["allowDeletionRequests"] as? Bool, false)
            let blocked = try await decide(e, [made.requests[1]], "reject")
            XCTAssertTrue(blocked.isError && blocked.text.contains("deletion_requests_not_allowed"), blocked.text)
            let now = try await states(e)
            XCTAssertEqual(now.sorted(), ["executed", "pending", "pending"])
        }
    }

    /// The protocol of the mandate shows who changed the switch and to what; a PUT that does not change it adds nothing.
    func testChangingTheSwitchIsInTheProtocolOnlyWhenItChanges() async throws {
        try await run { e in
            try await mandate(e, deletions: nil)
            let none = try await switchRows(e)
            XCTAssertTrue(none.isEmpty)
            try await mandate(e, deletions: true)
            try await mandate(e, deletions: true)
            try await mandate(e, deletions: false)
            let rows = try await switchRows(e)
            XCTAssertEqual(rows.map(\.kind).sorted(), ["mandate.deletions_allowed", "mandate.deletions_blocked"])
            let allowed = try XCTUnwrap(rows.first { $0.kind == "mandate.deletions_allowed" })
            XCTAssertTrue(allowed.quote.contains("Löschanträge"), allowed.quote)
            XCTAssertTrue(allowed.quote.contains("von dir"), allowed.quote)
            XCTAssertTrue(allowed.projectName is NSNull, "the row names no project")
        }
    }

    /// Only the person's own session can flip the switch: the brain connection's token gets no way to it.
    func testTheConnectionCannotTurnTheSwitchOnItself() async throws {
        try await run { e in
            try await mandate(e, deletions: false)
            let body: [String: Any] = ["grantID": e.brainGrant.uuidString, "projectIDs": [try e.f.project.requireID().uuidString], "allowDeletionRequests": true]
            let r = try await e.f.test.json(.PUT, "/v1/settings/brain-mandate", body, token: e.brain)
            XCTAssertTrue([.unauthorized, .forbidden].contains(r.status), "\(r.status)")
            let now = try await BrainMandate.query(on: e.f.test.app.db).first()
            XCTAssertEqual(now?.allowDeletionRequests, false)
        }
    }

    /// `count` attachments on a new card and the deletion requests `token` made for them.
    private func requested(_ e: Env, _ count: Int, by token: String? = nil) async throws -> (task: UUID, attachments: [UUID], requests: [String]) {
        let t = TodoTask(ownerID: try e.f.user.requireID(), projectID: try e.f.project.requireID(), title: "Startseite", details: "")
        try await t.save(on: e.f.test.app.db)
        var ids: [UUID] = []
        for n in 1...count {
            let a = Attachment()
            a.id = UUID(); a.taskID = try t.requireID(); a.ownerID = try e.f.user.requireID()
            a.filename = "bild-\(n).png"; a.role = "result"; a.mediaType = "image/png"; a.size = 12
            a.checksum = String(repeating: "a", count: 64); a.status = "complete"; a.objectKey = "k\(UUID().uuidString)"
            try await a.save(on: e.f.test.app.db)
            ids.append(try a.requireID())
        }
        let args: [String: Any] = ["attachmentIDs": ids.map(\.uuidString), "reason": "Ersetzt."]
        let r = try await call(e, token ?? e.agent, "delete_attachments", args)
        return (try t.requireID(), ids, try XCTUnwrap(r.json?["actionRequestIDs"] as? [String], r.text))
    }

    private func attachmentStatus(_ e: Env, _ id: UUID) async throws -> String? {
        try await Attachment.find(id, on: e.f.test.app.db)?.status
    }

    private func states(_ e: Env) async throws -> [String] {
        try await ActionRequest.query(on: e.f.test.app.db).all().map(\.state).sorted()
    }

    /// Card DCF70AB8: the note comes after the decisions; if it cannot be written, they still have to be reported.
    func testAFailingChatNoteStillReportsWhatWasDeleted() async throws {
        try await run { e in
            try await mandate(e)
            let made = try await requested(e, 2)
            let sql = try XCTUnwrap(e.f.test.app.db as? any SQLDatabase)
            if let mysql = e.f.test.app.db as? any MySQLDatabase {
                _ = try await mysql.simpleQuery("CREATE TRIGGER broken BEFORE INSERT ON comments FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'broken note'").get()
            } else {
                try await sql.raw("CREATE TRIGGER broken BEFORE INSERT ON comments BEGIN SELECT RAISE(ABORT, 'broken note'); END").run()
            }
            let args: [String: Any] = ["actionRequestIDs": made.requests, "decision": "confirm", "quote": "ja"]
            let r = try await call(e, e.brain, "decide_deletion_requests", args)
            XCTAssertFalse(r.isError, r.text)
            XCTAssertEqual((r.json?["results"] as? [[String: Any]])?.compactMap { $0["state"] as? String }, ["executed", "executed"], r.text)
        }
    }

    func testMandatedBrainSeesTheBundleAndConfirmsItWithAuditAndChatComment() async throws {
        try await run { e in
            try await mandate(e)
            let made = try await requested(e, 3)
            let list = try await call(e, e.brain, "list_deletion_requests", [:])
            XCTAssertFalse(list.isError, list.text)
            let bundle = try XCTUnwrap((list.json?["bundles"] as? [[String: Any]])?.first, list.text)
            XCTAssertEqual(bundle["count"] as? Int, 3)
            XCTAssertEqual((bundle["items"] as? [[String: Any]])?.count, 3)
            let args: [String: Any] = ["actionRequestIDs": made.requests, "decision": "confirm", "quote": "Lino: ja, lösch die"]
            let r = try await call(e, e.brain, "decide_deletion_requests", args)
            XCTAssertFalse(r.isError, r.text)
            let results = try XCTUnwrap(r.json?["results"] as? [[String: Any]], r.text)
            XCTAssertEqual(results.compactMap { $0["state"] as? String }, ["executed", "executed", "executed"])
            let gone = try await attachmentStatus(e, made.attachments[0])
            XCTAssertEqual(gone, "deleted")
            let audit = try await e.f.test.json(.GET, "/v1/settings/brain-mandate/audit", token: e.f.session)
            // The switch change of the setup is a line of the protocol too; this test is about the decisions.
            let rows = try XCTUnwrap(audit.body?["items"] as? [[String: Any]]).filter { ($0["kind"] as? String)?.hasPrefix("deletion.") == true }
            XCTAssertEqual(rows.compactMap { $0["kind"] as? String }, Array(repeating: "deletion.confirmed", count: 3))
            XCTAssertEqual(rows.first?["quote"] as? String, "Lino: ja, lösch die")
            XCTAssertEqual(Set(rows.compactMap { $0["subjectID"] as? String }), Set(made.requests))
            let comments = try await TaskComment.query(on: e.f.test.app.db).filter(\.$taskID == made.task).all()
            XCTAssertEqual(comments.count, 1, "one note per card, not one per file")
            XCTAssertEqual(comments.first?.authorLabel, "Brain im Auftrag von OAuth User")
            XCTAssertTrue(comments.first?.body.contains("Lino: ja, lösch die") == true)
        }
    }

    func testMandatedBrainRejectsAndNothingIsDeleted() async throws {
        try await run { e in
            try await mandate(e)
            let made = try await requested(e, 2)
            let args: [String: Any] = ["actionRequestIDs": made.requests, "decision": "reject", "quote": "Lino: behalten"]
            let r = try await call(e, e.brain, "decide_deletion_requests", args)
            XCTAssertFalse(r.isError, r.text)
            let now = try await states(e)
            XCTAssertEqual(now, ["rejected", "rejected"])
            let kept = try await attachmentStatus(e, made.attachments[0])
            XCTAssertEqual(kept, "complete")
            let rows = try await BrainDecisionAudit.query(on: e.f.test.app.db).all()
            XCTAssertEqual(rows.map(\.kind), ["deletion.rejected", "deletion.rejected"])
        }
    }

    /// Without mandate, outside it, without quote, on own requests and on other actions nothing at all happens.
    func testRefusalsLeaveEveryRequestPending() async throws {
        try await run { e in
            let made = try await requested(e, 2)
            func expect(_ code: String, _ ids: [String], quote: String? = "Lino: ja", by token: String? = nil, line: UInt = #line) async throws {
                var args: [String: Any] = ["actionRequestIDs": ids, "decision": "confirm"]
                if let quote { args["quote"] = quote }
                let r = try await call(e, token ?? e.brain, "decide_deletion_requests", args)
                XCTAssertTrue(r.isError, r.text, line: line)
                XCTAssertTrue(r.text.contains(code), r.text, line: line)
            }
            try await expect("brain_mandate_required", made.requests)
            let hidden = try await call(e, e.brain, "list_deletion_requests", [:])
            XCTAssertTrue(hidden.text.contains("brain_mandate_required"), hidden.text)
            try await mandate(e, projects: [e.f.other])
            try await expect("outside_brain_mandate", made.requests)
            try await mandate(e)
            try await expect("quote_required", made.requests, quote: nil)
            try await expect("not_found", made.requests + [UUID().uuidString])
            let own = try await requested(e, 2, by: e.brain)
            try await expect("cannot_decide_own_request", made.requests + own.requests)
            let cardArgs: [String: Any] = ["taskID": made.task.uuidString]
            let card = try await call(e, e.agent, "delete_task", cardArgs)
            try await expect("not_a_deletion", [try XCTUnwrap(card.json?["actionRequestID"] as? String, card.text)])
            let now = try await states(e)
            XCTAssertEqual(now, Array(repeating: "pending", count: 5))
            let audits = try await BrainDecisionAudit.query(on: e.f.test.app.db).count()
            XCTAssertEqual(audits, 0)
        }
    }
}
