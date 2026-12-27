import Fluent
import XCTVapor
@testable import TodoKit

/// Card BBD9F607 (ADR 0056): a connection's selection includes sub-projects per chosen project, later ones without any further
/// step. Everything runs through the real REST and MCP interfaces.
final class ConnectionSubprojectsTests: XCTestCase {
    struct Env {
        let f: OAuthFixture
        let token: String
        let grant: UUID
        /// The chosen project and an unrelated one of the same person.
        let root: UUID, unrelated: UUID
        var db: any Database { f.test.app.db }
    }
    private static let scopes = "projects:read projects:write tasks:read tasks:write"

    private func run(_ body: (Env) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            let tokens = try await f.tokens(scope: Self.scopes)
            let stored = try await OAuthGrant.query(on: f.test.app.db).first()
            let grant = try XCTUnwrap(stored).requireID()
            try await body(Env(f: f, token: tokens.access, grant: grant, root: f.project.requireID(), unrelated: f.other.requireID()))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func rest(_ e: Env, _ method: HTTPMethod, _ path: String, _ body: [String: Any]? = nil) async throws -> (status: HTTPStatus, body: [String: Any]?, list: [[String: Any]]?, cookie: String?) {
        try await e.f.test.json(method, path, body, token: e.f.session)
    }
    private func call(_ e: Env, _ name: String, _ args: [String: Any] = [:], token: String? = nil) async throws -> (isError: Bool, text: String, json: [String: Any]?) {
        let r = try await e.f.rpc("tools/call", ["name": name, "arguments": args], access: token ?? e.token)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], "\(r.body ?? [:])")
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return (result["isError"] as? Bool ?? false, text, (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any])
    }
    private func ids(_ value: Any?) -> Set<UUID> { Set((value as? [String] ?? []).compactMap(UUID.init(uuidString:))) }

    /// Created the way a person does it.
    private func project(_ e: Env, _ name: String, under parent: UUID? = nil) async throws -> UUID {
        var body: [String: Any] = ["name": name]
        if let parent { body["parentID"] = parent.uuidString }
        let r = try await rest(e, .POST, "/v1/projects", body)
        XCTAssertTrue(r.status == .ok || r.status == .created, "\(r.status) \(r.body ?? [:])")
        return try XCTUnwrap((r.body?["id"] as? String).flatMap(UUID.init(uuidString:)))
    }
    @discardableResult
    private func choose(_ e: Env, _ projects: [UUID], subtrees: [UUID]?, excluded: [UUID] = [], mode: String = "selected", expect: HTTPStatus = .ok) async throws -> [String: Any] {
        var selection: [String: Any] = ["mode": mode, "excludedProjectIDs": excluded.map(\.uuidString)]
        if let subtrees { selection["subtreeProjectIDs"] = subtrees.map(\.uuidString) }
        let r = try await rest(e, .PUT, "/oauth/grants/\(e.grant)/projects", ["project_ids": projects.map(\.uuidString), "selection": selection])
        XCTAssertEqual(r.status, expect, "\(r.body ?? [:])")
        return r.body ?? [:]
    }
    private func reach(_ e: Env, token: String? = nil) async throws -> Set<UUID> {
        let r = try await call(e, "get_connection", token: token)
        return Set((r.json?["projects"] as? [[String: Any]] ?? []).compactMap { ($0["id"] as? String).flatMap(UUID.init(uuidString:)) })
    }

    // MARK: Sub-projects

    func testNewSubprojectIsReachedWithoutAnyFurtherStep() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root)
            try await choose(e, [e.root], subtrees: [e.root])
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, child])
            // Created later, two levels deep: nobody touches the connection.
            let later = try await project(e, "Later", under: e.root)
            let deep = try await project(e, "Deep", under: later)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, child, later, deep])
            let tasks = try await call(e, "create_task", ["projectID": deep.uuidString, "title": "Works at once"])
            XCTAssertFalse(tasks.isError, tasks.text)
            XCTAssertFalse(now.contains(e.unrelated))
        }
    }

    func testWithoutTheTickOnlyTheProjectItselfCounts() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root)
            let saved = try await choose(e, [e.root], subtrees: [])
            XCTAssertEqual(ids(saved["project_ids"]), [e.root])
            let selection = try XCTUnwrap(saved["selection"] as? [String: Any])
            XCTAssertEqual(selection["subtreesDecided"] as? Bool, true, "the person said no; it is not suggested again")
            let now = try await reach(e)
            XCTAssertFalse(now.contains(child))
        }
    }

    func testDeselectedSubprojectNeverComesBack() async throws {
        try await run { e in
            let kept = try await project(e, "Kept", under: e.root)
            let secret = try await project(e, "Secret", under: e.root)
            try await choose(e, [e.root], subtrees: [e.root], excluded: [secret])
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, kept])
            // Nothing below a deselected project arrives through the parent's tick either.
            let below = try await project(e, "Below secret", under: secret)
            let other = try await project(e, "Other", under: e.root)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, kept, other])
            XCTAssertFalse(now.contains(below))
        }
    }

    func testRemovingASubprojectInTheShareDialogExcludesItAndRemovingTheRootTakesAll() async throws {
        try await run { e in
            let a = try await project(e, "A", under: e.root), b = try await project(e, "B", under: e.root)
            try await choose(e, [e.root, e.unrelated], subtrees: [e.root])
            let gone = try await rest(e, .DELETE, "/v1/projects/\(a)/connections/\(e.grant)")
            XCTAssertEqual(gone.status, .noContent)
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, b, e.unrelated])
            let root = try await rest(e, .DELETE, "/v1/projects/\(e.root)/connections/\(e.grant)")
            XCTAssertEqual(root.status, .noContent)
            now = try await reach(e)
            XCTAssertEqual(now, [e.unrelated])
        }
    }

    func testMovingAProjectOutEndsTheAccess() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root)
            try await choose(e, [e.root], subtrees: [e.root])
            let moved = try await rest(e, .PATCH, "/v1/projects/\(child)", ["version": 1, "moveToRoot": true])
            XCTAssertEqual(moved.status, .ok, "\(moved.body ?? [:])")
            let now = try await reach(e)
            XCTAssertEqual(now, [e.root])
        }
    }

    func testForeignProjectsStayInvisible() async throws {
        try await run { e in
            let stranger = User(displayName: "Stranger", isAdmin: false); try await stranger.save(on: e.db)
            let strangerID = try stranger.requireID()
            // Below the person's project, but cut off from its rights: the person cannot read it.
            let hidden = Project(ownerID: strangerID, parentID: e.root, name: "Hidden"); try await hidden.save(on: e.db)
            let cut = try ProjectSharing(project: hidden); cut.inherits = false; try await cut.save(on: e.db)
            // A readable project below the hidden one: the tick must not reach through a project the person cannot see.
            let behind = Project(ownerID: try e.f.user.requireID(), parentID: try hidden.requireID(), name: "Behind"); try await behind.save(on: e.db)
            try await choose(e, [e.root], subtrees: [e.root])
            let now = try await reach(e)
            XCTAssertEqual(now, [e.root])
            let hiddenID = try hidden.requireID()
            let r = try await call(e, "list_tasks", ["projectID": hiddenID.uuidString])
            XCTAssertTrue(r.isError)
            XCTAssertEqual(r.text, "not_found")
            let missing = try await call(e, "list_tasks", ["projectID": UUID().uuidString])
            XCTAssertEqual(missing.text, r.text, "unreadable and missing look the same")
            // Choosing it is refused like a missing one.
            try await choose(e, [hiddenID], subtrees: [hiddenID], expect: .notFound)
        }
    }

    func testLosingTheRightToReadEndsTheAccess() async throws {
        try await run { e in
            let owner = User(displayName: "Owner", isAdmin: false); try await owner.save(on: e.db)
            let shared = Project(ownerID: try owner.requireID(), parentID: nil, name: "Shared"); try await shared.save(on: e.db)
            let sharedID = try shared.requireID()
            let child = Project(ownerID: try owner.requireID(), parentID: sharedID, name: "Shared child"); try await child.save(on: e.db)
            let share = ProjectGrant(projectID: sharedID, principalType: "person", principalID: try e.f.user.requireID(), role: .read)
            try await share.save(on: e.db)
            try await choose(e, [e.root, sharedID], subtrees: [sharedID])
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, sharedID, try child.requireID()])
            try await share.delete(on: e.db)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root])
        }
    }

    // MARK: Consent, existing connections, older clients

    func testConsentTakesTheTicksAndExistingConnectionsAreSuggestedOnce() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root)
            // The fixture's connection comes from before: nobody was asked yet and nothing widened by itself.
            var list = try await rest(e, .GET, "/oauth/grants")
            var row = try XCTUnwrap(list.list?.first)
            XCTAssertEqual(ids(row["project_ids"]), [e.root])
            XCTAssertNotEqual((row["selection"] as? [String: Any])?["subtreesDecided"] as? Bool, true)

            let auth = try await e.f.authorization(scope: Self.scopes)
            let consentToken = try XCTUnwrap(auth.body?["consent_token"] as? String)
            let consent = try await rest(e, .POST, "/oauth/consent", ["consent_token": consentToken, "approve": true,
                "project_ids": [e.root.uuidString], "selection": ["subtreeProjectIDs": [e.root.uuidString]]])
            XCTAssertEqual(consent.status, .ok, "\(consent.body ?? [:])")
            list = try await rest(e, .GET, "/oauth/grants")
            row = try XCTUnwrap(list.list?.first { ($0["id"] as? String).flatMap(UUID.init(uuidString:)) != e.grant })
            XCTAssertEqual(ids(row["project_ids"]), [e.root, child])
            let selection = try XCTUnwrap(row["selection"] as? [String: Any])
            XCTAssertEqual(ids(selection["subtreeProjectIDs"]), [e.root])
            XCTAssertEqual(selection["subtreesDecided"] as? Bool, true)
        }
    }

    func testAClientThatDoesNotKnowTheTickKeepsIt() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root)
            try await choose(e, [e.root], subtrees: [e.root])
            try await choose(e, [e.root, e.unrelated], subtrees: nil)
            let now = try await reach(e)
            XCTAssertEqual(now, [e.root, child, e.unrelated])
            // Ticks only count for projects that are chosen themselves.
            try await choose(e, [e.unrelated], subtrees: [e.root])
            let after = try await reach(e)
            XCTAssertEqual(after, [e.unrelated])
        }
    }

    /// The Apple app of before this card: a list without groups and exclusions is sent without any `selection`.
    func testARequestWithoutASelectionKeepsTheTickAndWhatIsDeselected() async throws {
        try await run { e in
            func save(_ projects: [UUID]) async throws {
                let r = try await rest(e, .PUT, "/oauth/grants/\(e.grant)/projects", ["project_ids": projects.map(\.uuidString)])
                XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            }
            let child = try await project(e, "Child", under: e.root)
            let out = try await project(e, "Deselected", under: e.root)
            let grouped = try await project(e, "Deselected by group", under: e.root)
            let group = ProjectGroup(); group.userID = try e.f.user.requireID(); group.name = "Private"; group.nameKey = "private"
            group.createdAt = Date(); group.updatedAt = Date(); try await group.save(on: e.db)
            let groupID = try group.requireID()
            try await ProjectGroupMember(groupID: groupID, projectID: grouped).save(on: e.db)
            var rule = SelectionRule(); rule.subtreeProjectIDs = [e.root]; rule.subtreesDecided = true
            rule.excludedProjectIDs = [out]; rule.excludedGroupIDs = [groupID]
            try await choose(e, [e.root], subtrees: [e.root])
            try await ProjectSelectionResolver(userID: e.f.user.requireID(), db: e.db).store(rule, of: e.grant)

            try await save([e.root])
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, child])
            let later = try await project(e, "Later", under: e.root)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, child, later])

            // What the person now chooses by name counts; an excluded group stays excluded as a whole, later members too.
            try await save([e.root, out, child])
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, child, later, out])
            try await ProjectGroupMember(groupID: groupID, projectID: later).save(on: e.db)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, child, out])

            // Taken off the list by the person: the tick further up does not bring it back.
            try await save([e.root, out])
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, out])

            // The ticked project is gone from the list: its sub-projects go with it.
            try await save([e.unrelated])
            now = try await reach(e)
            XCTAssertEqual(now, [e.unrelated])
        }
    }

    /// An older client with a rule of its own (exclusion, group, "all except") does not know the tick either.
    private func saveAsOlderClient(_ e: Env, _ projects: [UUID], mode: String = "selected", groups: [UUID] = [], excluded: [UUID] = []) async throws {
        let selection: [String: Any] = ["mode": mode, "groupIDs": groups.map(\.uuidString), "excludedProjectIDs": excluded.map(\.uuidString), "excludedGroupIDs": [String]()]
        let r = try await rest(e, .PUT, "/oauth/grants/\(e.grant)/projects", ["project_ids": projects.map(\.uuidString), "selection": selection])
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    func testAnOlderClientWithARuleTakesDeselectedProjectsAway() async throws {
        for rule in ["exclusion", "group", "all_except"] {
            try await run { e in
                let kept = try await project(e, "Kept", under: e.root), out = try await project(e, "Out", under: e.root)
                let chosen = try await project(e, "Chosen by name", under: e.root)
                let deep = try await project(e, "Deep", under: chosen)
                try await choose(e, [e.root], subtrees: [e.root])
                let made = try await call(e, "create_project", ["name": "By the agent", "parentID": e.root.uuidString])
                let own = try XCTUnwrap(((made.json?["project"] as? [String: Any])?["id"] as? String).flatMap(UUID.init(uuidString:)), made.text)
                try await choose(e, [e.root, chosen, own], subtrees: [e.root, own])
                var now = try await reach(e)
                XCTAssertEqual(now, [e.root, kept, out, chosen, deep, own], rule)

                let grouped = try await rest(e, .POST, "/v1/project-groups", ["name": "Group", "projectIDs": [e.unrelated.uuidString]])
                let group = try XCTUnwrap(((grouped.body?["group"] as? [String: Any])?["id"] as? String).flatMap(UUID.init(uuidString:)))
                // Twice: a repeated request (answer lost) gives the same result.
                for _ in 1...2 {
                    switch rule {
                    case "exclusion": try await saveAsOlderClient(e, [e.root], excluded: [out])
                    case "group": try await saveAsOlderClient(e, [e.root], groups: [group], excluded: [out])
                    default: try await saveAsOlderClient(e, [e.root], mode: "all_except", excluded: [out, chosen, own])
                    }
                    now = try await reach(e)
                    XCTAssertFalse(now.contains(chosen), rule)
                    XCTAssertFalse(now.contains(own), "\(rule): created by the connection itself")
                    XCTAssertFalse(now.contains(out), rule)
                    XCTAssertTrue(now.isSuperset(of: [e.root, kept]), rule)
                }
                let refused = try await call(e, "list_tasks", ["projectID": own.uuidString])
                XCTAssertTrue(refused.isError, rule)
            }
        }
    }

    /// "All except" without naming what was taken off the list: the tick and "all" would both bring it back.
    func testAnOlderClientSwitchingToAllExceptTakesDeselectedProjectsAway() async throws {
        try await run { e in
            let chosen = try await project(e, "Chosen by name", under: e.root), kept = try await project(e, "Kept", under: e.root)
            try await choose(e, [e.root, chosen], subtrees: [e.root])
            // Twice: the answer got lost and the same form is saved again.
            for _ in 1...2 {
                try await saveAsOlderClient(e, [e.root], mode: "all_except")
                let now = try await reach(e)
                XCTAssertEqual(now, [e.root, kept, e.unrelated])
            }
        }
    }

    /// Such a client empties the exclusions when it switches the mode, and never showed them before.
    func testAnOlderClientSwitchingToAllExceptKeepsStoredExclusions() async throws {
        try await run { e in
            let out = try await project(e, "Out", under: e.root), grouped = try await project(e, "Out by group", under: e.root)
            let made = try await rest(e, .POST, "/v1/project-groups", ["name": "Private", "projectIDs": [grouped.uuidString]])
            let group = try XCTUnwrap(((made.body?["group"] as? [String: Any])?["id"] as? String).flatMap(UUID.init(uuidString:)))
            var rule = SelectionRule(); rule.subtreeProjectIDs = [e.root]; rule.subtreesDecided = true
            rule.excludedProjectIDs = [out]; rule.excludedGroupIDs = [group]
            try await choose(e, [e.root], subtrees: [e.root])
            try await ProjectSelectionResolver(userID: e.f.user.requireID(), db: e.db).store(rule, of: e.grant)
            try await saveAsOlderClient(e, [e.root], mode: "all_except")
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, e.unrelated])
            // The way back: choosing it by name.
            try await saveAsOlderClient(e, [e.root, out], excluded: [out])
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, out])
        }
    }

    /// Removed while the person cannot read it: a later share must not bring it back through the tick.
    func testRemovingAnUnreadableProjectBelowATickKeepsItOut() async throws {
        // Chosen by name, and reached through the tick alone.
        for byName in [true, false] { try await run { e in
            let owner = User(displayName: "Owner", isAdmin: false); try await owner.save(on: e.db)
            let shared = Project(ownerID: try owner.requireID(), parentID: e.root, name: "Shared"); try await shared.save(on: e.db)
            let sharedID = try shared.requireID(), person = try e.f.user.requireID()
            let sharing = try ProjectSharing(project: shared); sharing.inherits = false; try await sharing.save(on: e.db)
            let first = ProjectGrant(projectID: sharedID, principalType: "person", principalID: person, role: .read); try await first.save(on: e.db)
            try await choose(e, byName ? [e.root, sharedID] : [e.root], subtrees: [e.root])
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, sharedID])
            try await first.delete(on: e.db)
            let stored = try await OAuthGrant.find(e.grant, on: e.db)
            let grant = try XCTUnwrap(stored)
            try await grant.exclude(sharedID, on: e.db)
            try await ProjectGrant(projectID: sharedID, principalType: "person", principalID: person, role: .read).save(on: e.db)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root], "by name: \(byName)")
        } }
    }

    /// The same for a project that a group or "all except" would bring back, also when only the right to manage was gone for a while.
    func testRemovingAProjectARuleWouldBringBackKeepsItOut() async throws {
        for mode in ["selected", "all_except"] { for byName in [true, false] { for losesAccess in [true, false] { try await run { e in
            let person = try e.f.user.requireID()
            let team = Team(name: "Team", founderID: person); try await team.save(on: e.db)
            let member = TeamMembership(teamID: try team.requireID(), userID: person); member.isAdmin = true; member.accepted = true
            try await member.save(on: e.db)
            let owner = User(displayName: "Owner", isAdmin: false); try await owner.save(on: e.db)
            let shared = Project(ownerID: try owner.requireID(), parentID: nil, name: "Shared"); try await shared.save(on: e.db)
            let sharedID = try shared.requireID()
            let sharing = try ProjectSharing(project: shared); sharing.ownerType = "team"; sharing.ownerID = try team.requireID()
            try await sharing.save(on: e.db)
            var rule = SelectionRule(); rule.mode = mode; rule.subtreesDecided = true
            if mode == "selected" {
                let made = try await rest(e, .POST, "/v1/project-groups", ["name": "Group", "projectIDs": [sharedID.uuidString]])
                rule.groupIDs = [try XCTUnwrap(((made.body?["group"] as? [String: Any])?["id"] as? String).flatMap(UUID.init(uuidString:)))]
            }
            try await choose(e, byName ? [e.root, sharedID] : [e.root], subtrees: [])
            try await ProjectSelectionResolver(userID: person, db: e.db).store(rule, of: e.grant)
            var now = try await reach(e)
            XCTAssertTrue(now.contains(sharedID), "\(mode), by name: \(byName), no access: \(losesAccess)")
            if losesAccess { member.accepted = false } else { member.isAdmin = false }
            try await member.save(on: e.db)
            let stored = try await OAuthGrant.find(e.grant, on: e.db)
            let grant = try XCTUnwrap(stored)
            try await grant.exclude(sharedID, on: e.db)
            // A made-up id leaves nothing behind.
            let unknown = try await grant.exclude(UUID(), on: e.db)
            XCTAssertFalse(unknown)
            let kept = try await ProjectSelectionResolver(userID: person, db: e.db).rule(of: e.grant)
            XCTAssertEqual(kept?.excludedProjectIDs, [sharedID], "\(mode), by name: \(byName), no access: \(losesAccess)")
            member.accepted = true; member.isAdmin = true; try await member.save(on: e.db)
            now = try await reach(e)
            XCTAssertFalse(now.contains(sharedID), "\(mode), by name: \(byName), no access: \(losesAccess)")
            XCTAssertTrue(now.contains(e.root))
        } } } }
    }

    func testAnOlderClientCanChooseADeselectedProjectAgain() async throws {
        try await run { e in
            let chosen = try await project(e, "Chosen by name", under: e.root), out = try await project(e, "Out", under: e.root)
            try await choose(e, [e.root, chosen], subtrees: [e.root], excluded: [out])
            try await saveAsOlderClient(e, [e.root], excluded: [out])
            // Its form has no field for exclusions here, it sends them back as it got them.
            try await saveAsOlderClient(e, [e.root, chosen], excluded: [out, chosen])
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, chosen])
            // Switching the mode empties its exclusions; what was deselected below the tick stays away.
            try await choose(e, [e.root], subtrees: [e.root], excluded: [out], mode: "all_except")
            try await saveAsOlderClient(e, [e.root])
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, chosen])
        }
    }

    /// Only what lies below a tick is affected: a project taken off the list may still come through a group the person chose.
    func testAnOlderClientMayReplaceAProjectByItsGroup() async throws {
        try await run { e in
            let grouped = try await rest(e, .POST, "/v1/project-groups", ["name": "Group", "projectIDs": [e.unrelated.uuidString]])
            let group = try XCTUnwrap(((grouped.body?["group"] as? [String: Any])?["id"] as? String).flatMap(UUID.init(uuidString:)))
            try await choose(e, [e.root, e.unrelated], subtrees: [e.root])
            try await saveAsOlderClient(e, [e.root], groups: [group])
            let now = try await reach(e)
            XCTAssertEqual(now, [e.root, e.unrelated])
        }
    }

    /// For a client that sends the tick, the preview names exactly what the save then reaches.
    func testThePreviewMatchesTheSave() async throws {
        try await run { e in
            let kept = try await project(e, "Kept", under: e.root), out = try await project(e, "Out", under: e.root)
            try await choose(e, [e.root, out], subtrees: [e.root])
            for mode in ["selected", "all_except"] {
                let selection: [String: Any] = ["mode": mode, "excludedProjectIDs": [out.uuidString], "subtreeProjectIDs": [e.root.uuidString]]
                let preview = try await rest(e, .POST, "/v1/project-selection/preview", ["projectIDs": [e.root.uuidString], "selection": selection])
                let saved = try await choose(e, [e.root], subtrees: [e.root], excluded: [out], mode: mode)
                XCTAssertEqual(ids(preview.body?["projectIDs"]), ids(saved["project_ids"]), mode)
                XCTAssertTrue(ids(saved["project_ids"]).isSuperset(of: [e.root, kept]), mode)
                XCTAssertFalse(ids(saved["project_ids"]).contains(out), mode)
            }
        }
    }

    /// A tick set through the assistant, before the person was ever asked in the form, stays as well.
    func testARequestWithoutASelectionKeepsATickSetByTheAssistant() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root)
            var rule = SelectionRule(); rule.subtreeProjectIDs = [e.root]
            let person = try e.f.user.requireID()
            try await choose(e, [e.root], subtrees: [])
            try await ProjectSelectionResolver(userID: person, db: e.db).store(rule, of: e.grant)
            let r = try await rest(e, .PUT, "/oauth/grants/\(e.grant)/projects", ["project_ids": [e.root.uuidString]])
            XCTAssertEqual(ids(r.body?["project_ids"]), [e.root, child], "\(r.body ?? [:])")
            XCTAssertEqual((r.body?["selection"] as? [String: Any])?["subtreesDecided"] as? Bool, false)
        }
    }

    /// Without a tick nothing changes: the list replaces groups and exclusions, but the person is not asked again.
    func testARequestWithoutASelectionKeepsTheAnswerNo() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root)
            try await choose(e, [e.root], subtrees: [])
            let r = try await rest(e, .PUT, "/oauth/grants/\(e.grant)/projects", ["project_ids": [e.root.uuidString]])
            XCTAssertEqual((r.body?["selection"] as? [String: Any])?["subtreesDecided"] as? Bool, true, "\(r.body ?? [:])")
            let now = try await reach(e)
            XCTAssertFalse(now.contains(child))
        }
    }

    func testProjectsTheConnectionCreatesBelongToItsSelection() async throws {
        try await run { e in
            try await choose(e, [e.root], subtrees: [e.root])
            let made = try await call(e, "create_project", ["name": "By the agent"])
            XCTAssertFalse(made.isError, made.text)
            let id = try XCTUnwrap(((made.json?["project"] as? [String: Any])?["id"] as? String).flatMap(UUID.init(uuidString:)))
            let below = try await project(e, "Below", under: id)
            let now = try await reach(e)
            XCTAssertTrue(now.isSuperset(of: [id, below]))
        }
    }

    func testAMandateTakesNoSubprojectTicks() async throws {
        try await run { e in
            let r = try await rest(e, .PUT, "/v1/settings/brain-mandate", ["grantID": e.grant.uuidString, "projectIDs": [e.root.uuidString],
                "selection": ["subtreeProjectIDs": [e.root.uuidString]]])
            XCTAssertEqual(r.status, .badRequest)
        }
    }

    // MARK: All mine

    func testAllMineCountsManagedTeamProjects() async throws {
        try await run { e in
            let me = try e.f.user.requireID()
            func teamProject(_ name: String, admin: Bool) async throws -> UUID {
                let team = Team(name: name, founderID: me); try await team.save(on: e.db)
                let member = TeamMembership(teamID: try team.requireID(), userID: me); member.isAdmin = admin; member.accepted = true
                try await member.save(on: e.db)
                let p = Project(ownerID: me, parentID: nil, name: name); try await p.save(on: e.db)
                let sharing = try ProjectSharing(project: p); sharing.ownerType = "team"; sharing.ownerID = try team.requireID()
                try await sharing.save(on: e.db)
                return try p.requireID()
            }
            let managed = try await teamProject("Managed", admin: true)
            let member = try await teamProject("Only a member", admin: false)
            // A choice saved before keeps its old meaning until the person opens and saves it.
            try await choose(e, [], subtrees: nil, mode: "all_except")
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, e.unrelated])
            try await choose(e, [], subtrees: [], mode: "all_except")
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, e.unrelated, managed])
            XCTAssertFalse(now.contains(member))
        }
    }

    // MARK: Administration rights

    func testAdministrationIsOnlyOfferedToServerAdmins() async throws {
        try await run { e in
            let scope = "projects:read tasks:read admin:read admin:write"
            let person = try await e.f.authorization(scope: scope)
            XCTAssertEqual(Set(person.body?["scopes"] as? [String] ?? []), ["projects:read", "tasks:read"])
            let consentToken = try XCTUnwrap(person.body?["consent_token"] as? String)
            let consent = try await rest(e, .POST, "/oauth/consent", ["consent_token": consentToken, "approve": true, "project_ids": [e.root.uuidString]])
            XCTAssertEqual(consent.status, .ok)
            let grants = try await OAuthGrant.query(on: e.db).all()
            XCTAssertFalse(grants.contains { $0.scopes.contains { $0.hasPrefix("admin:") } })
            e.f.user.isAdmin = true; try await e.f.user.save(on: e.db)
            let admin = try await e.f.authorization(scope: scope)
            XCTAssertEqual(Set(admin.body?["scopes"] as? [String] ?? []), ["projects:read", "tasks:read", "admin:read", "admin:write"])
        }
    }

    // MARK: The clear answer

    func testReadableProjectOutsideTheSelectionGetsAClearAnswer() async throws {
        try await run { e in
            let task = TodoTask(ownerID: try e.f.user.requireID(), projectID: e.unrelated, title: "T"); try await task.save(on: e.db)
            let taskID = try task.requireID().uuidString
            for (tool, args) in [("list_tasks", ["projectID": e.unrelated.uuidString]), ("get_task", ["id": taskID]), ("create_project", ["name": "X", "parentID": e.unrelated.uuidString])] {
                let r = try await call(e, tool, args)
                XCTAssertTrue(r.isError)
                XCTAssertEqual(r.json?["error"] as? String, "project_not_released", "\(tool): \(r.text)")
                XCTAssertEqual(r.json?["noticeSent"] as? Bool, true)
                XCTAssertFalse(r.text.contains("Excluded"), "no name of the project")
            }
            let feed = try await rest(e, .GET, "/v1/feed")
            XCTAssertEqual((feed.body?["accessRequests"] as? [[String: Any]])?.count, 1)
        }
    }

    func testDeliberatelyDeselectedProjectRaisesNoNotice() async throws {
        try await run { e in
            let secret = try await project(e, "Secret", under: e.root)
            try await choose(e, [e.root], subtrees: [e.root], excluded: [secret])
            let r = try await call(e, "list_tasks", ["projectID": secret.uuidString])
            XCTAssertEqual(r.json?["error"] as? String, "project_not_released", r.text)
            XCTAssertEqual(r.json?["noticeSent"] as? Bool, false)
            let feed = try await rest(e, .GET, "/v1/feed")
            XCTAssertEqual((feed.body?["accessRequests"] as? [[String: Any]])?.count ?? 0, 0)
        }
    }

    // MARK: set_connection_projects

    /// A second connection with the mandate for `projects`; returns its token.
    private func brain(_ e: Env, mandate projects: [UUID]) async throws -> String {
        let tokens = try await e.f.tokens(scope: Self.scopes)
        let other = try await OAuthGrant.query(on: e.db).filter(\.$id != e.grant).first()
        let id = try XCTUnwrap(other).requireID()
        let r = try await rest(e, .PUT, "/v1/settings/brain-mandate", ["grantID": id.uuidString, "projectIDs": projects.map(\.uuidString)])
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return tokens.access
    }

    func testSetConnectionProjectsIncludesSubprojectsByDefault() async throws {
        try await run { e in
            let inside = try await project(e, "Inside", under: e.unrelated), outside = try await project(e, "Outside", under: e.unrelated)
            let token = try await brain(e, mandate: [e.unrelated, inside])
            let args: [String: Any] = ["grantID": e.grant.uuidString, "addProjectIDs": [e.unrelated.uuidString], "quote": "Lino: ja"]
            let r = try await call(e, "set_connection_projects", args, token: token)
            XCTAssertFalse(r.isError, r.text)
            XCTAssertEqual(ids(r.json?["added"]), [e.unrelated, inside])
            XCTAssertEqual(r.json?["leftOutSubprojects"] as? Int, 1, "a present sub-project outside the mandate is never added")
            let later = try await project(e, "Later", under: e.unrelated)
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, e.unrelated, inside, later])
            XCTAssertFalse(now.contains(outside))
            // Undo by the person takes the project, its sub-projects and the tick away again.
            let audit = try await rest(e, .GET, "/v1/settings/brain-mandate/audit")
            let item = try XCTUnwrap((audit.body?["items"] as? [[String: Any]])?.first { $0["kind"] as? String == "connection.project_added" }?["id"] as? String)
            let undone = try await rest(e, .POST, "/v1/settings/brain-mandate/audit/\(item)/undo")
            XCTAssertTrue(undone.status == .ok || undone.status == .noContent, "\(undone.status) \(undone.body ?? [:])")
            now = try await reach(e)
            XCTAssertEqual(now, [e.root])
        }
    }

    func testSetConnectionProjectsRespectsThePersonsNo() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root)
            try await choose(e, [e.root], subtrees: [])
            let token = try await brain(e, mandate: [e.root, child])
            var args: [String: Any] = ["grantID": e.grant.uuidString, "addProjectIDs": [e.root.uuidString], "quote": "Lino: ja"]
            // Already chosen without sub-projects: repeating the call changes nothing.
            let same = try await call(e, "set_connection_projects", args, token: token)
            XCTAssertEqual(ids(same.json?["added"]), [], same.text)
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root])
            args["includeSubprojects"] = true
            let more = try await call(e, "set_connection_projects", args, token: token)
            XCTAssertFalse(more.isError, more.text)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, child])
            args = ["grantID": e.grant.uuidString, "addProjectIDs": [e.unrelated.uuidString], "quote": "Lino: ja", "includeSubprojects": false]
            let brainGrant = try await mandatedGrant(e)
            _ = try await rest(e, .PUT, "/v1/settings/brain-mandate", ["grantID": brainGrant.uuidString, "projectIDs": [e.root, child, e.unrelated].map(\.uuidString)])
            let single = try await call(e, "set_connection_projects", args, token: token)
            XCTAssertFalse(single.isError, single.text)
            let later = try await project(e, "Later", under: e.unrelated)
            now = try await reach(e)
            XCTAssertFalse(now.contains(later))
        }
    }

    /// Security review: the brain ticks sub-projects of a project the person had chosen; undoing takes only that back.
    func testUndoOfATickKeepsWhatThePersonChose() async throws {
        try await run { e in
            let child = try await project(e, "Child", under: e.root), outside = try await project(e, "Outside", under: e.root)
            try await choose(e, [e.root], subtrees: [])
            let token = try await brain(e, mandate: [e.root, child])
            let args: [String: Any] = ["grantID": e.grant.uuidString, "addProjectIDs": [e.root.uuidString], "includeSubprojects": true, "quote": "Lino: ja"]
            let r = try await call(e, "set_connection_projects", args, token: token)
            XCTAssertEqual(ids(r.json?["added"]), [child], r.text)
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root, child])
            XCTAssertFalse(now.contains(outside))
            let grants = try await rest(e, .GET, "/oauth/grants")
            let mine = try XCTUnwrap(grants.list?.first { ($0["id"] as? String)?.lowercased() == e.grant.uuidString.lowercased() })
            let change = try XCTUnwrap(mine["brain_change"] as? [String: Any])
            XCTAssertEqual(ids(change["subtree_project_ids"]), [e.root])
            XCTAssertEqual(ids(change["added_project_ids"]), [child])
            XCTAssertEqual(change["added_scopes"] as? [String], [])
            let item = try XCTUnwrap(change["audit_id"] as? String)
            let undone = try await rest(e, .POST, "/v1/settings/brain-mandate/audit/\(item)/undo")
            XCTAssertTrue(undone.status == .ok || undone.status == .noContent, "\(undone.status) \(undone.body ?? [:])")
            let later = try await project(e, "Later", under: e.root)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root])
            XCTAssertFalse(now.contains(later))
            let row = try await ProjectSelectionRow.find(e.grant, on: e.db)
            XCTAssertEqual(row?.excludedProjectIDs ?? [], [], "nothing of the change stays behind")
        }
    }

    /// Security review: an agent must not hand itself or another connection existing projects by moving them below a ticked one.
    func testAnAgentCannotWidenAConnectionByMovingProjects() async throws {
        try await run { e in
            let hidden = try await project(e, "Not released", under: e.unrelated)
            try await choose(e, [e.root, e.unrelated], subtrees: [e.root])
            let version = try await Project.find(e.unrelated, on: e.db)?.version ?? 1
            let args: [String: Any] = ["projectID": e.unrelated.uuidString, "version": version, "parentID": e.root.uuidString]
            let r = try await call(e, "move_project", args)
            XCTAssertTrue(r.isError)
            XCTAssertEqual(r.text, "move_widens_access")
            let stored = try await Project.find(e.unrelated, on: e.db)
            XCTAssertNil(stored?.parentID, "nothing moved")
            var now = try await reach(e)
            XCTAssertFalse(now.contains(hidden))
            // Everything reached already, but the person said no to later sub-projects of this one: still refused.
            try await choose(e, [e.root, e.unrelated, hidden], subtrees: [e.root])
            let later = try await call(e, "move_project", args)
            XCTAssertEqual(later.text, "move_widens_access")
            // With its own tick nothing is gained: the move works.
            try await choose(e, [e.root, e.unrelated], subtrees: [e.root, e.unrelated])
            let ok = try await call(e, "move_project", args)
            XCTAssertFalse(ok.isError, ok.text)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, e.unrelated, hidden])
        }
    }

    /// Second security review: the connection of another person who shares the tree is protected as well.
    func testAnAgentCannotWidenAnotherPersonsConnection() async throws {
        try await run { e in
            let ben = User(displayName: "Ben", isAdmin: false); try await ben.save(on: e.db)
            let benID = try ben.requireID()
            for id in [e.root, e.unrelated] { try await ProjectGrant(projectID: id, principalType: "person", principalID: benID, role: .read).save(on: e.db) }
            let theirs = OAuthGrant(userID: benID, clientID: try XCTUnwrap(UUID(uuidString: e.f.clientID)), resource: "r", scopes: ["projects:read"], projects: [e.root], name: "Ben")
            try await theirs.save(on: e.db)
            let resolver = ProjectSelectionResolver(userID: benID, db: e.db)
            var rule = SelectionRule(); rule.subtreeProjectIDs = [e.root]; rule.subtreesDecided = true
            try await resolver.store(rule, of: theirs.requireID())
            try await choose(e, [e.root, e.unrelated], subtrees: [])
            let r = try await call(e, "move_project", ["projectID": e.unrelated.uuidString, "version": 1, "parentID": e.root.uuidString])
            XCTAssertTrue(r.isError)
            XCTAssertEqual(r.text, "move_widens_access")
        }
    }

    /// Deleting an account moves other people's projects up a level; one from a deselected branch must not slip in that way.
    func testAccountDeletionKeepsADeselectedBranchOut() async throws {
        try await run { e in
            let ben = User(displayName: "Ben", isAdmin: false); try await ben.save(on: e.db)
            let benID = try ben.requireID()
            let middle = Project(ownerID: benID, parentID: e.root, name: "Middle"); try await middle.save(on: e.db)
            let middleID = try middle.requireID()
            try await ProjectGrant(projectID: middleID, principalType: "person", principalID: e.f.user.requireID(), role: .manage).save(on: e.db)
            let mine = Project(ownerID: try e.f.user.requireID(), parentID: middleID, name: "Mine below"); try await mine.save(on: e.db)
            let mineID = try mine.requireID()
            try await choose(e, [e.root], subtrees: [e.root], excluded: [middleID])
            var now = try await reach(e)
            XCTAssertEqual(now, [e.root])
            try await AccountDeletion.delete(userID: benID, on: e.db)
            let lifted = try await Project.find(mineID, on: e.db)
            XCTAssertEqual(lifted?.parentID, e.root)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root])
            // The tick itself goes on working.
            let later = try await project(e, "Later", under: e.root)
            now = try await reach(e)
            XCTAssertEqual(now, [e.root, later])
        }
    }

    /// Third security review: undoing restores the stored choice exactly, exclusions and own choices included.
    func testUndoRestoresTheStoredChoiceExactly() async throws {
        try await run { e in
            let secret = try await project(e, "Secret", under: e.root), below = try await project(e, "Below", under: secret)
            let own = try await project(e, "Chosen itself", under: e.root)
            try await choose(e, [e.root, own], subtrees: [e.root], excluded: [secret])
            let token = try await brain(e, mandate: [e.root, secret, own])
            func stored() async throws -> [Set<UUID>] {
                let grant = try await OAuthGrant.find(e.grant, on: e.db), row = try await ProjectSelectionRow.find(e.grant, on: e.db)
                return [Set(grant?.explicitProjects ?? []), Set(row?.rule.subtreeProjectIDs ?? []), Set(row?.rule.excludedProjectIDs ?? [])]
            }
            let start = try await stored()
            let changes: [[String: Any]] = [["addProjectIDs": [secret.uuidString], "includeSubprojects": false], ["addProjectIDs": [secret.uuidString]],
                                            ["removeProjectIDs": [own.uuidString]]]
            for change in changes {
                var args = change
                args["grantID"] = e.grant.uuidString; args["quote"] = "Lino: ja"
                let r = try await call(e, "set_connection_projects", args, token: token)
                XCTAssertFalse(r.isError, r.text)
                let reached = try await reach(e)
                XCTAssertFalse(reached.contains(below), "outside the mandate")
                let changed = try await stored()
                XCTAssertNotEqual(changed, start)
                let last = try await BrainConnectionAudit.query(on: e.db).filter(\.$undoneAt == .null).first()
                let item = try XCTUnwrap(last).requireID()
                let undone = try await rest(e, .POST, "/v1/settings/brain-mandate/audit/\(item)/undo")
                XCTAssertTrue(undone.status == .ok || undone.status == .noContent, "\(undone.status) \(undone.body ?? [:])")
                let now = try await stored()
                XCTAssertEqual(now, start)
            }
        }
    }

    /// Fourth security review: undoing an older addition below a later tick must not bring in what both left out.
    func testUndoOfAnOlderAdditionNeverAddsAnything() async throws {
        try await run { e in
            let middle = try await project(e, "Middle", under: e.unrelated), outside = try await project(e, "Outside", under: middle)
            let token = try await brain(e, mandate: [e.unrelated, middle])
            for id in [middle, e.unrelated] {
                let args: [String: Any] = ["grantID": e.grant.uuidString, "addProjectIDs": [id.uuidString], "quote": "Lino: ja"]
                let r = try await call(e, "set_connection_projects", args, token: token)
                XCTAssertFalse(r.isError, r.text)
                // Rows within half a second count as one change.
                try await Task.sleep(nanoseconds: 700_000_000)
            }
            let rows = try await BrainConnectionAudit.query(on: e.db).filter(\.$kind == "connection.project_added").all()
            let item = try XCTUnwrap(rows.first { $0.projectID == middle }).requireID()
            let undone = try await rest(e, .POST, "/v1/settings/brain-mandate/audit/\(item)/undo")
            XCTAssertTrue(undone.status == .ok || undone.status == .noContent, "\(undone.status) \(undone.body ?? [:])")
            let later = try await project(e, "Later", under: outside)
            let now = try await reach(e)
            XCTAssertFalse(now.contains(outside))
            XCTAssertFalse(now.contains(later))
            XCTAssertTrue(now.contains(e.unrelated))
        }
    }

    private func mandatedGrant(_ e: Env) async throws -> UUID {
        let mandate = try await BrainMandate.query(on: e.db).first()
        return try XCTUnwrap(mandate).grantID
    }
}
