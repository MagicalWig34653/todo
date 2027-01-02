import Fluent
import XCTVapor
@testable import TodoKit

/// The priority list of one account (docs/konzepte/projekt-prioliste.md): four groups, one order over all projects,
/// sub-projects count like their parent unless they got an own place.
final class ProjectPriorityTests: XCTestCase {
    private struct Account { let id: String; let token: String }

    private func account(_ t: TestApp, _ name: String) async throws -> Account {
        let user = User(displayName: name, isAdmin: false)
        try await user.save(on: t.app.db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token),
            expiresAt: Date().addingTimeInterval(3600)).save(on: t.app.db)
        return Account(id: try user.requireID().uuidString, token: token)
    }

    private func project(_ t: TestApp, _ a: Account, _ name: String, parent: String? = nil) async throws -> String {
        var body: [String: Any] = ["name": name]
        body["parentID"] = parent
        let r = try await t.json(.POST, "/v1/projects", body, token: a.token)
        XCTAssertEqual(r.status, .created, "\(r.body ?? [:])")
        return try XCTUnwrap(r.body?["id"] as? String)
    }

    private struct Place: Equatable, CustomStringConvertible {
        let group: String; let rank: Int; let inherited: Bool
        var description: String { "\(group)#\(rank)\(inherited ? " inherited" : "")" }
    }

    private func places(_ t: TestApp, _ a: Account) async throws -> [String: Place] {
        let r = try await t.json(.GET, "/v1/projects", token: a.token)
        XCTAssertEqual(r.status, .ok)
        var result: [String: Place] = [:]
        for row in r.list ?? [] {
            let name = try XCTUnwrap(row["name"] as? String)
            result[name] = Place(group: try XCTUnwrap(row["priorityGroup"] as? String), rank: try XCTUnwrap(row["priorityRank"] as? Int),
                                 inherited: try XCTUnwrap(row["priorityInherited"] as? Bool))
        }
        return result
    }

    /// The list as the app shows it: own rows only, in order, as "group:name".
    private func listed(_ t: TestApp, _ a: Account) async throws -> [String] {
        try await places(t, a).filter { !$0.value.inherited }.sorted { $0.value.rank < $1.value.rank }.map { "\($0.value.group):\($0.key)" }
    }

    @discardableResult private func move(_ t: TestApp, _ a: Account, _ id: String, _ group: String?, after: String? = nil,
                                         expect: HTTPStatus = .ok, line: UInt = #line) async throws -> [String: Any]? {
        let body: [String: Any] = ["group": group ?? NSNull(), "afterProjectID": after ?? NSNull()]
        let r = try await t.json(.PUT, "/v1/projects/\(id)/priority", body, token: a.token)
        XCTAssertEqual(r.status, expect, "\(r.body ?? [:])", line: line)
        return r.body
    }

    private func withApp(_ body: (TestApp) async throws -> Void) async throws {
        let t = try await TestApp.make()
        do { try await body(t) } catch { await t.shutdown(); throw error }
        await t.shutdown()
    }

    func testNewProjectsLandAtTheEndOfBackgroundAndMovesKeepOneContinuousOrder() async throws {
        try await withApp { t in
            let a = try await account(t, "Alex")
            let shop = try await project(t, a, "Shop")
            let mail = try await project(t, a, "Mail")
            let app = try await project(t, a, "App")
            var list = try await listed(t, a)
            XCTAssertEqual(list, ["background:Shop", "background:Mail", "background:App"])

            try await move(t, a, app, "first")
            try await move(t, a, mail, "important")
            list = try await listed(t, a)
            XCTAssertEqual(list, ["first:App", "important:Mail", "background:Shop"])
            let p = try await places(t, a)
            XCTAssertEqual([p["App"]?.rank, p["Mail"]?.rank, p["Shop"]?.rank], [1, 2, 3])

            // Behind another project of the target group.
            let response = try await move(t, a, shop, "first", after: app)
            list = try await listed(t, a)
            XCTAssertEqual(list, ["first:App", "first:Shop", "important:Mail"])
            let items = try XCTUnwrap(response?["items"] as? [[String: Any]])
            XCTAssertEqual(items.first { $0["projectID"] as? String == shop }?["priorityRank"] as? Int, 2)

            // A project created later goes to the end of "background".
            _ = try await project(t, a, "Later")
            list = try await listed(t, a)
            XCTAssertEqual(list, ["first:App", "first:Shop", "important:Mail", "background:Later"])

            // Giving the place back puts a top-level project at the end of "background" again.
            try await move(t, a, shop, nil)
            list = try await listed(t, a)
            XCTAssertEqual(list, ["first:App", "important:Mail", "background:Later", "background:Shop"])
        }
    }

    func testSubprojectsCountLikeTheirParentUntilTheyGetAnOwnPlace() async throws {
        try await withApp { t in
            let a = try await account(t, "Alex")
            let shop = try await project(t, a, "Shop")
            let checkout = try await project(t, a, "Checkout", parent: shop)
            _ = try await project(t, a, "Cart", parent: checkout)
            _ = try await project(t, a, "Mail")
            try await move(t, a, shop, "first")
            var p = try await places(t, a)
            XCTAssertEqual(p["Checkout"], Place(group: "first", rank: 1, inherited: true))
            XCTAssertEqual(p["Cart"], Place(group: "first", rank: 1, inherited: true))

            try await move(t, a, checkout, "paused")
            p = try await places(t, a)
            XCTAssertEqual(p["Checkout"], Place(group: "paused", rank: 3, inherited: false))
            XCTAssertEqual(p["Cart"], Place(group: "paused", rank: 3, inherited: true), "the nearest own place counts")

            try await move(t, a, checkout, nil)
            p = try await places(t, a)
            XCTAssertEqual(p["Checkout"], Place(group: "first", rank: 1, inherited: true))

            // A top-level project that is moved below another one counts like its new parent.
            let projects = try await t.json(.GET, "/v1/projects", token: a.token)
            let mail = try XCTUnwrap(projects.list?.first { $0["name"] as? String == "Mail" })
            let mailID = try XCTUnwrap(mail["id"] as? String)
            try await move(t, a, mailID, "important")
            let moved = try await t.json(.PATCH, "/v1/projects/\(mailID)", ["version": 1, "parentID": shop], token: a.token)
            XCTAssertEqual(moved.status, .ok, "\(moved.body ?? [:])")
            p = try await places(t, a)
            XCTAssertEqual(p["Mail"], Place(group: "first", rank: 1, inherited: true))
        }
    }

    func testEveryAccountHasItsOwnListAndForeignProjectsStayHidden() async throws {
        try await withApp { t in
            let alex = try await account(t, "Alex"), kim = try await account(t, "Kim")
            let shop = try await project(t, alex, "Shop")
            let secret = try await project(t, alex, "Secret")
            let own = try await project(t, kim, "Own")
            let grant = try await t.json(.PUT, "/v1/projects/\(shop)/grants", ["principalType": "person", "principalID": kim.id, "role": "read"], token: alex.token)
            XCTAssertEqual(grant.status, .ok, "\(grant.body ?? [:])")

            // Read access is enough to sort the own list; the other account's list does not change.
            try await move(t, kim, shop, "first")
            let kimList = try await listed(t, kim)
            XCTAssertEqual(kimList, ["first:Shop", "background:Own"])
            let alexList = try await listed(t, alex)
            XCTAssertEqual(alexList, ["background:Shop", "background:Secret"])

            // Foreign projects: as the moved one and as the predecessor.
            try await move(t, kim, secret, "first", expect: .notFound)
            try await move(t, kim, own, "first", after: secret, expect: .notFound)
            try await move(t, alex, own, "first", expect: .notFound)
            try await move(t, alex, UUID().uuidString, "first", expect: .notFound)
            let anonymous = try await t.json(.PUT, "/v1/projects/\(shop)/priority", ["group": "first", "afterProjectID": NSNull()])
            XCTAssertEqual(anonymous.status, .unauthorized)
            let anonymousHistory = try await t.json(.GET, "/v1/me/priority-changes")
            XCTAssertEqual(anonymousHistory.status, .unauthorized)
        }
    }

    func testStalePredecessorIsAConflictAndBadInputIsRejected() async throws {
        try await withApp { t in
            let a = try await account(t, "Alex")
            let shop = try await project(t, a, "Shop")
            let mail = try await project(t, a, "Mail")
            let app = try await project(t, a, "App")
            let sub = try await project(t, a, "Sub", parent: shop)
            // "behind Mail in Zuerst" while Mail is in Nebenbei.
            let conflict = try await move(t, a, shop, "first", after: mail, expect: .conflict)
            XCTAssertEqual(conflict?["reason"] as? String, "priority_conflict")
            // A sub-project without an own place is not in the list.
            try await move(t, a, app, "background", after: sub, expect: .conflict)
            try await move(t, a, app, "urgent", expect: .badRequest)
            try await move(t, a, app, "background", after: app, expect: .badRequest)
            try await move(t, a, app, nil, after: mail, expect: .badRequest)
            let missing = try await t.json(.PUT, "/v1/projects/\(app)/priority", ["group": "first"], token: a.token)
            XCTAssertEqual(missing.status, .badRequest, "afterProjectID must be named")
            let list = try await listed(t, a)
            XCTAssertEqual(list, ["background:Shop", "background:Mail", "background:App"], "nothing was written")
        }
    }

    func testHistoryNamesTheOwnChangesOnly() async throws {
        try await withApp { t in
            let alex = try await account(t, "Alex"), kim = try await account(t, "Kim")
            let shop = try await project(t, alex, "Shop")
            _ = try await project(t, alex, "Mail")
            let grant = try await t.json(.PUT, "/v1/projects/\(shop)/grants", ["principalType": "person", "principalID": kim.id, "role": "edit"], token: alex.token)
            XCTAssertEqual(grant.status, .ok)
            try await move(t, alex, shop, "first")
            try await move(t, alex, shop, "first") // no change, no entry
            let r = try await t.json(.GET, "/v1/me/priority-changes", token: alex.token)
            XCTAssertEqual(r.status, .ok)
            let items = try XCTUnwrap(r.body?["items"] as? [[String: Any]])
            XCTAssertEqual(items.count, 1)
            XCTAssertEqual(items.first?["projectName"] as? String, "Shop")
            XCTAssertEqual(items.first?["fromGroup"] as? String, "background")
            XCTAssertEqual(items.first?["fromRank"] as? Int, 1)
            XCTAssertEqual(items.first?["toGroup"] as? String, "first")
            XCTAssertEqual(items.first?["toRank"] as? Int, 1)
            XCTAssertEqual(items.first?["actorType"] as? String, "person")
            XCTAssertNotNil(items.first?["createdAt"] as? String)
            let other = try await t.json(.GET, "/v1/me/priority-changes", token: kim.token)
            XCTAssertEqual((other.body?["items"] as? [Any])?.count, 0)

            // Only the latest 20.
            for i in 0..<22 { try await move(t, alex, shop, i.isMultiple(of: 2) ? "paused" : "first") }
            let many = try await t.json(.GET, "/v1/me/priority-changes", token: alex.token)
            XCTAssertEqual((many.body?["items"] as? [Any])?.count, 20)
        }
    }

    func testSiblingOrderAndListAreOneOrder() async throws {
        try await withApp { t in
            let a = try await account(t, "Alex")
            let shop = try await project(t, a, "Shop")
            let mail = try await project(t, a, "Mail")
            let app = try await project(t, a, "App")
            func siblings() async throws -> [String] {
                let r = try await t.json(.GET, "/v1/projects", token: a.token)
                return (r.list ?? []).sorted { ($0["position"] as? Int ?? .max) < ($1["position"] as? Int ?? .max) }.compactMap { $0["name"] as? String }
            }
            // The list moves the sibling position with it, so clients that sort by `position` follow.
            try await move(t, a, app, "first")
            var order = try await siblings()
            XCTAssertEqual(order, ["App", "Shop", "Mail"])

            // The sibling position (Apple app) is translated into the list: Mail to the top moves it into "first".
            let up = try await t.json(.PUT, "/v1/projects/\(mail)/position", ["index": 0], token: a.token)
            XCTAssertEqual(up.status, .ok, "\(up.body ?? [:])")
            var list = try await listed(t, a)
            XCTAssertEqual(list, ["first:Mail", "first:App", "background:Shop"])
            // And behind the last one: it takes the group of its new predecessor.
            _ = try await t.json(.PUT, "/v1/projects/\(mail)/position", ["index": 2], token: a.token)
            list = try await listed(t, a)
            XCTAssertEqual(list, ["first:App", "background:Shop", "background:Mail"])
            order = try await siblings()
            XCTAssertEqual(order, ["App", "Shop", "Mail"])

            // The same place again changes nothing.
            try await move(t, a, shop, "important")
            _ = try await t.json(.PUT, "/v1/projects/\(shop)/position", ["index": 1], token: a.token)
            list = try await listed(t, a)
            XCTAssertEqual(list, ["first:App", "important:Shop", "background:Mail"])
        }
    }

    // MARK: MCP

    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], _ access: String) async throws -> (isError: Bool, text: String, value: Any?) {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any])
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return (result["isError"] as? Bool ?? false, text, try? JSONSerialization.jsonObject(with: Data(text.utf8)))
    }

    private func listProjects(_ f: OAuthFixture, _ access: String) async throws -> [String: Place] {
        let r = try await call(f, "list_projects", [:], access)
        var result: [String: Place] = [:]
        for row in try XCTUnwrap(r.value as? [[String: Any]], r.text) {
            result[try XCTUnwrap(row["name"] as? String)] = Place(group: try XCTUnwrap(row["priorityGroup"] as? String),
                rank: try XCTUnwrap(row["priorityRank"] as? Int), inherited: try XCTUnwrap(row["priorityInherited"] as? Bool))
        }
        return result
    }

    func testMCPNeedsItsOwnScopeAndSeesOnlyReleasedProjects() async throws {
        let f = try await OAuthFixture.make()
        do {
            let db = f.test.app.db
            let second = Project(ownerID: try f.user.requireID(), parentID: nil, name: "Second")
            try await second.save(on: db)
            let first = try f.project.requireID().uuidString, secondID = try second.requireID().uuidString
            let excluded = try f.other.requireID().uuidString

            let without = try await f.tokens(scope: "projects:read projects:write")
            let refused = try await call(f, "set_project_priority", ["projectID": first, "group": "first", "afterProjectID": NSNull()], without.access)
            XCTAssertEqual(refused.text, "insufficient_scope", "projects:write is not enough")

            let t = try await f.tokens(scope: "projects:read priorities:write")
            let grants = try await OAuthGrant.query(on: db).all()
            let secondUUID = try second.requireID()
            for grant in grants where !grant.explicitProjects.contains(secondUUID) {
                grant.explicitProjects.append(secondUUID)
                try await grant.save(on: db)
            }
            // The person has a hidden project on top; the connection sees continuous numbers without a gap.
            let put = try await f.test.json(.PUT, "/v1/projects/\(excluded)/priority", ["group": "first", "afterProjectID": NSNull()], token: f.session)
            XCTAssertEqual(put.status, .ok, "\(put.body ?? [:])")
            var seen = try await listProjects(f, t.access)
            XCTAssertEqual(seen["Allowed"], Place(group: "background", rank: 1, inherited: false))
            XCTAssertEqual(seen["Second"], Place(group: "background", rank: 2, inherited: false))

            let moved = try await call(f, "set_project_priority", ["projectID": secondID, "group": "important", "afterProjectID": NSNull()], t.access)
            XCTAssertFalse(moved.isError, moved.text)
            let answer = try XCTUnwrap(moved.value as? [String: Any])
            XCTAssertEqual(answer["priorityGroup"] as? String, "important")
            XCTAssertEqual(answer["priorityRank"] as? Int, 1)
            seen = try await listProjects(f, t.access)
            XCTAssertEqual(seen["Second"], Place(group: "important", rank: 1, inherited: false))

            let outside = try await call(f, "set_project_priority", ["projectID": excluded, "group": "paused", "afterProjectID": NSNull()], t.access)
            XCTAssertTrue(outside.isError)
            let behindOutside = try await call(f, "set_project_priority", ["projectID": first, "group": "first", "afterProjectID": excluded], t.access)
            XCTAssertTrue(behindOutside.isError)
            let stale = try await call(f, "set_project_priority", ["projectID": first, "group": "paused", "afterProjectID": secondID], t.access)
            XCTAssertEqual(stale.text, "priority_conflict")
            let badGroup = try await call(f, "set_project_priority", ["projectID": first, "group": 3, "afterProjectID": NSNull()], t.access)
            XCTAssertEqual(badGroup.text, "invalid_group")

            // The history names the connection.
            let history = try await f.test.json(.GET, "/v1/me/priority-changes", token: f.session)
            let items = try XCTUnwrap(history.body?["items"] as? [[String: Any]])
            XCTAssertEqual(items.first?["actorType"] as? String, "connection")
            XCTAssertEqual(items.first?["actorName"] as? String, "Test Client")

            let removed = MCPController.tools.first { $0.name == "set_project_position" }
            XCTAssertNil(removed, "set_project_priority replaces set_project_position")
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testTheNewScopeIsExplicitAndNotForRunnerJobs() {
        XCTAssertTrue(OAuthController.scopes.contains("priorities:write"))
        XCTAssertEqual(ConsentPage.catalog.first { $0.scope == "priorities:write" }?.critical, true)
        XCTAssertFalse(RunMCPToken.scopes.contains("priorities:write"))
        XCTAssertEqual(MCPController.tools.first { $0.name == "set_project_priority" }?.scope, "priorities:write")
    }
}
