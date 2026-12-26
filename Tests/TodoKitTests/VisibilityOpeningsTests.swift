import Fluent
import SQLKit
import XCTVapor
import SQLKit
@testable import TodoKit

/// ADR 0055 (card 837D3736): questions and reviews of agent runs follow the project role; runs, pipeline, access and deploy
/// targets are visible from the read role on. Each opening through REST and MCP, always with a project of a stranger as the
/// negative case.
final class VisibilityOpeningsTests: XCTestCase {
    private static let secret = "hunter2-geheim-4711"
    private static let session = "session-local-9f3a"
    private typealias Reply = (status: HTTPStatus, body: [String: Any]?, list: [[String: Any]]?, cookie: String?)

    /// The project "Shared" belongs to the boss; `f.user` (and their connection) gets a role in it. "Private" is never shared.
    private struct Env {
        let f: OAuthFixture
        let access: String
        let grantID: UUID
        let boss: User
        let bossSession: String
        let shared: Project
        let hidden: Project
        let binding: ProjectRunnerBinding
        let device: RunnerDevice
        var db: any Database { f.test.app.db }
        var pid: UUID { shared.id! }
    }

    private static func signIn(_ name: String, on db: any Database) async throws -> (User, String) {
        let user = User(displayName: name, isAdmin: false)
        try await user.save(on: db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
        return (user, token)
    }

    private func with(_ role: ProjectRole, _ body: (Env) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            let access = try await f.tokens(scope: "projects:read tasks:read tasks:write runs:read runs:write agents:read sharing:read").access
            let db = f.test.app.db
            let stored = try await OAuthGrant.query(on: db).first()
            let grant = try XCTUnwrap(stored)
            let (boss, bossSession) = try await Self.signIn("Boss", on: db)
            let shared = Project(ownerID: try boss.requireID(), parentID: nil, name: "Shared")
            let hidden = Project(ownerID: try boss.requireID(), parentID: nil, name: "Private")
            try await shared.save(on: db); try await hidden.save(on: db)
            // The connection lists both; the person's missing right must still keep "Private" away.
            grant.explicitProjects.append(contentsOf: [try shared.requireID(), try hidden.requireID()])
            try await grant.save(on: db)
            let device = RunnerDevice(ownerID: try boss.requireID(), label: "Boss Mac", tokenHash: "h", revokedAt: nil)
            try await device.save(on: db)
            let binding = ProjectRunnerBinding(projectID: try shared.requireID(), deviceID: try device.requireID(), repositoryKey: UUID().uuidString.lowercased(), label: "repo")
            try await binding.save(on: db)
            let env = Env(f: f, access: access, grantID: try grant.requireID(), boss: boss, bossSession: bossSession, shared: shared,
                          hidden: hidden, binding: binding, device: device)
            try await setRole(env, role)
            try await body(env)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func setRole(_ e: Env, _ role: ProjectRole) async throws {
        let uid = try e.f.user.requireID()
        try await ProjectGrant.query(on: e.db).filter(\.$projectID == e.pid).filter(\.$principalID == uid).delete()
        try await ProjectGrant(projectID: e.pid, principalType: "person", principalID: uid, role: role).save(on: e.db)
    }

    private func rest(_ e: Env, _ method: HTTPMethod, _ path: String, _ body: [String: Any]? = nil, token: String? = nil) async throws -> Reply {
        try await e.f.test.json(method, path, body, token: token ?? e.f.session)
    }

    private func mcp(_ e: Env, _ name: String, _ args: [String: Any] = [:]) async throws -> (isError: Bool, text: String, json: Any?) {
        let r = try await e.f.rpc("tools/call", ["name": name, "arguments": args], access: e.access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return (result["isError"] as? Bool ?? false, text, try? JSONSerialization.jsonObject(with: Data(text.utf8)))
    }

    private func raw(_ r: Reply) throws -> String {
        if let list = r.list { return String(decoding: try JSONSerialization.data(withJSONObject: list), as: UTF8.self) }
        return String(decoding: try JSONSerialization.data(withJSONObject: r.body ?? [:]), as: UTF8.self)
    }

    private struct Work { let task: TodoTask; let job: AgentJob; let run: AgentRun }

    /// A run of the boss's Mac on a card, as the runner leaves it behind; the runner's own words carry a password.
    private func work(_ e: Env, state: String, project: Project? = nil) async throws -> Work {
        let task = TodoTask(ownerID: try e.boss.requireID(), projectID: try (project ?? e.shared).requireID(), title: "Runner card")
        try await task.save(on: e.db)
        let job = AgentJob(taskID: try task.requireID(), projectID: task.projectID, bindingID: try e.binding.requireID(), requestedBy: try e.boss.requireID(),
                           taskRevision: task.version, mode: "implement", scope: "Tidy up, password=\(Self.secret)", state: state,
                           progress: "Step 2 of 3, password=\(Self.secret)", result: nil)
        try await job.save(on: e.db)
        let run = AgentRun(jobID: try job.requireID(), bindingID: try e.binding.requireID(), deviceID: try e.device.requireID(),
                           generation: 1, leaseUntil: Date().addingTimeInterval(60), endedAt: nil)
        try await run.save(on: e.db)
        try await AgentCheckpoint(runID: try run.requireID(), contextRevision: 1, sessionReference: Self.session,
                                  nextStep: "Write tests, password=\(Self.secret)").save(on: e.db)
        return Work(task: task, job: job, run: run)
    }

    private func ask(_ e: Env, options: [String] = ["A", "B"]) async throws -> (work: Work, agentQuestion: UUID, question: UUID) {
        let work = try await work(e, state: "waiting_for_answer")
        let asked = AgentQuestion(jobID: try work.job.requireID(), taskID: try work.task.requireID(), prompt: "A or B? password=\(Self.secret)", options: options)
        try await asked.save(on: e.db)
        try await WorkflowMirror.runnerAsked(asked, runID: work.run.requireID(), on: e.db)
        let id = try asked.requireID()
        let mirror = try await TaskQuestion.query(on: e.db).filter(\.$agentQuestionID == id).first()
        return (work, id, try XCTUnwrap(mirror?.id))
    }

    private func submit(_ e: Env) async throws -> (work: Work, review: UUID) {
        let work = try await work(e, state: "awaiting_review")
        try await WorkflowMirror.runnerSubmitted(job: work.job, runID: work.run.requireID(), summary: "Ready, password=\(Self.secret)", on: e.db)
        let jobID = try work.job.requireID()
        let mirror = try await TaskReview.query(on: e.db).filter(\.$agentJobID == jobID).first()
        return (work, try XCTUnwrap(mirror?.id))
    }

    private func mandate(_ e: Env) async throws {
        let r = try await rest(e, .PUT, "/v1/settings/brain-mandate", ["grantID": e.grantID.uuidString, "projectIDs": [e.pid.uuidString]])
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    private func state(_ e: Env, _ work: Work) async throws -> String? {
        try await AgentJob.find(work.job.requireID(), on: e.db)?.state
    }

    // MARK: 1. Questions and reviews of agent runs follow the project role

    func testQuestionOfARunIsAnsweredFromTheCommentRoleOn() async throws {
        try await with(.read) { e in
            let first = try await ask(e), second = try await ask(e)
            for path in ["/v1/questions/\(first.question)/answer", "/v1/agents/questions/\(first.agentQuestion)/answer"] {
                let reader = try await rest(e, .POST, path, ["value": "A", "answer": "A"])
                XCTAssertEqual(reader.status, .forbidden, path)
            }
            try await setRole(e, .comment)
            let card = try await rest(e, .POST, "/v1/questions/\(first.question)/answer", ["answer": "A"])
            XCTAssertEqual(card.status, .ok, "\(card.body ?? [:])")
            XCTAssertEqual(card.body?["state"] as? String, "answered")
            let direct = try await rest(e, .POST, "/v1/agents/questions/\(second.agentQuestion)/answer", ["value": "B"])
            XCTAssertEqual(direct.status, .ok, "\(direct.body ?? [:])")
            XCTAssertFalse(try raw(direct).contains(Self.secret))
            // Answering is no right to stop, and nobody outside the project gets near.
            let stop = try await rest(e, .POST, "/v1/agents/jobs/\(try second.work.job.requireID())/stop")
            XCTAssertEqual(stop.status, .forbidden)
            let third = try await ask(e)
            let (_, stranger) = try await Self.signIn("Stranger", on: e.db)
            for path in ["/v1/questions/\(third.question)/answer", "/v1/agents/questions/\(third.agentQuestion)/answer"] {
                let r = try await rest(e, .POST, path, ["value": "A", "answer": "A"], token: stranger)
                XCTAssertEqual(r.status, .notFound, path)
            }
        }
    }

    /// The agent writes the choices freely, so they are masked like its other words; the run still gets what it offered.
    func testChoicesOfARunAreMaskedAndStillReachTheRunUnchanged() async throws {
        try await with(.read) { e in
            let raw = ["Use password=\(Self.secret)", "Use password=\(Self.secret)-2", "Ask again"]
            let first = try await ask(e, options: raw), second = try await ask(e, options: raw)
            let jobPath = "/v1/agents/jobs/\(try first.work.job.requireID())"
            let detail = try await rest(e, .GET, jobPath)
            let list = try await rest(e, .GET, "/v1/questions?projectID=\(e.pid)")
            let one = try await rest(e, .GET, "/v1/questions/\(first.question)")
            let center = try await rest(e, .GET, "/v1/command-center?projectID=\(e.pid)")
            for (name, reply) in [("detail", detail), ("list", list), ("question", one), ("command center", center)] {
                XCTAssertEqual(reply.status, .ok, name)
                let text = try self.raw(reply)
                XCTAssertTrue(text.contains("Ask again"), name)
                XCTAssertFalse(text.contains(Self.secret), name)
            }
            for (tool, args) in [("list_open_questions", ["projectID": e.pid.uuidString]), ("get_question", ["questionID": first.question.uuidString])] {
                let r = try await mcp(e, tool, args)
                XCTAssertFalse(r.isError, r.text)
                XCTAssertTrue(r.text.contains("Ask again"), tool)
                XCTAssertFalse(r.text.contains(Self.secret), tool)
            }
            let shown = try XCTUnwrap(one.body?["options"] as? [String])
            XCTAssertEqual(shown, ["Use password=[gefiltert]", "Use password=[gefiltert] (2)", "Ask again"])

            try await setRole(e, .comment)
            // A guessed secret gets the same refusal as any other wrong choice.
            for guess in [raw[0], "Use password=wrong"] {
                let r = try await rest(e, .POST, "/v1/agents/questions/\(first.agentQuestion)/answer", ["value": guess])
                XCTAssertEqual(r.status, .badRequest, guess)
            }
            let card = try await rest(e, .POST, "/v1/questions/\(first.question)/answer", ["answer": shown[1]])
            XCTAssertEqual(card.status, .ok, "\(card.body ?? [:])")
            XCTAssertEqual(card.body?["answer"] as? String, shown[1])
            let direct = try await rest(e, .POST, "/v1/agents/questions/\(second.agentQuestion)/answer", ["value": shown[0]])
            XCTAssertEqual(direct.status, .ok, "\(direct.body ?? [:])")
            XCTAssertFalse(try self.raw(direct).contains(Self.secret))
            // Repeating the same choice is harmless.
            let again = try await rest(e, .POST, "/v1/agents/questions/\(second.agentQuestion)/answer", ["value": shown[0]])
            XCTAssertEqual(again.status, .ok, "\(again.body ?? [:])")
            // Nor does the answered question confirm a guess, on neither way.
            let guessed = try await rest(e, .POST, "/v1/agents/questions/\(second.agentQuestion)/answer", ["value": raw[0]])
            XCTAssertEqual(guessed.status, .conflict)
            let guessedFreely = try await rest(e, .POST, "/v1/questions/\(second.question)/answer", ["answer": raw[0], "freeText": true])
            XCTAssertEqual(guessedFreely.status, .conflict)
            let after = try await rest(e, .GET, "/v1/agents/jobs/\(try first.work.job.requireID())")
            XCTAssertEqual((after.body?["questions"] as? [[String: Any]])?.first?["answer"] as? String, shown[1])
            for (id, expected) in [(first.agentQuestion, raw[1]), (second.agentQuestion, raw[0])] {
                let answer = try await AgentAnswer.query(on: e.db).filter(\.$questionID == id).first()
                XCTAssertEqual(answer?.value, expected)
            }
        }
    }

    /// Naming a reviewer or taking a share away waits for a running decision and the other way round (same lock).
    func testDecidingAndAnsweringTakeTheLockOfTheShares() async throws {
        try await with(.edit) { e in
            let asked = try await ask(e), submitted = try await submit(e)
            func revision() async throws -> Int {
                let sql = try XCTUnwrap(e.db as? any SQLDatabase)
                let row = try await sql.raw("SELECT revision FROM sharing_lock").first()
                return try XCTUnwrap(row).decode(column: "revision", as: Int.self)
            }
            let start = try await revision()
            let answer = try await rest(e, .POST, "/v1/agents/questions/\(asked.agentQuestion)/answer", ["value": "A"])
            XCTAssertEqual(answer.status, .ok)
            let answered = try await revision()
            XCTAssertGreaterThan(answered, start)
            let review = try await rest(e, .POST, "/v1/agents/jobs/\(try submitted.work.job.requireID())/review", ["decision": "accept"])
            XCTAssertEqual(review.status, .ok)
            let decided = try await revision()
            XCTAssertGreaterThan(decided, answered)
        }
    }

    func testRepeatedStartAnswersWithoutTheRawWordsOfTheRun() async throws {
        try await with(.read) { e in
            let work = try await work(e, state: "running")
            let body: [String: Any] = ["id": try work.job.requireID().uuidString, "taskID": try work.task.requireID().uuidString,
                "bindingID": try e.binding.requireID().uuidString, "taskRevision": work.job.taskRevision, "mode": "implement", "scope": work.job.scope]
            let r = try await rest(e, .POST, "/v1/agents/jobs", body, token: e.bossSession)
            XCTAssertTrue(r.status == .ok || r.status == .created, "\(r.body ?? [:])")
            let text = try self.raw(r)
            XCTAssertTrue(text.contains("Step 2 of 3"))
            XCTAssertFalse(text.contains(Self.secret))
        }
    }

    func testCardsFromBeforeTheMaskAreCleaned() async throws {
        try await with(.read) { e in
            let asked = try await ask(e), submitted = try await submit(e)
            let foundQuestion = try await TaskQuestion.find(asked.question, on: e.db)
            let foundReview = try await TaskReview.find(submitted.review, on: e.db)
            let question = try XCTUnwrap(foundQuestion), review = try XCTUnwrap(foundReview)
            question.prompt = "password=\(Self.secret)"; question.options = ["password=\(Self.secret)", "password=\(Self.secret)-2", "B"]; question.answer = "password=\(Self.secret)-2"
            review.summary = "password=\(Self.secret)"
            try await question.save(on: e.db); try await review.save(on: e.db)
            for _ in 1...2 { try await MaskRunnerTextsOnCards().prepare(on: e.db) }
            let cleanQuestion = try await TaskQuestion.find(asked.question, on: e.db)
            let cleanReview = try await TaskReview.find(submitted.review, on: e.db)
            XCTAssertEqual(cleanQuestion?.prompt, "password=[gefiltert]")
            XCTAssertEqual(cleanQuestion?.options, ["password=[gefiltert]", "password=[gefiltert] (2)", "B"])
            XCTAssertEqual(cleanQuestion?.answer, "password=[gefiltert] (2)")
            XCTAssertEqual(cleanReview?.summary, "password=[gefiltert]")
        }
    }

    func testReviewOfARunIsDecidedFromTheEditRoleOn() async throws {
        try await with(.comment) { e in
            let first = try await submit(e), second = try await submit(e)
            let taskPath = "/v1/tasks/\(try first.work.task.requireID())/review/decision"
            let jobPath = "/v1/agents/jobs/\(try second.work.job.requireID())/review"
            for path in [taskPath, jobPath] {
                let r = try await rest(e, .POST, path, ["decision": "accept"])
                XCTAssertEqual(r.status, .forbidden, path)
            }
            try await setRole(e, .edit)
            let card = try await rest(e, .POST, taskPath, ["decision": "accept"])
            XCTAssertEqual(card.status, .ok, "\(card.body ?? [:])")
            let firstState = try await state(e, first.work)
            XCTAssertEqual(firstState, "succeeded")
            let direct = try await rest(e, .POST, jobPath, ["decision": "request_changes"])
            XCTAssertEqual(direct.status, .ok, "\(direct.body ?? [:])")
            XCTAssertFalse(try raw(direct).contains(Self.secret))
            let secondState = try await state(e, second.work)
            XCTAssertEqual(secondState, "failed")
            let third = try await submit(e)
            let (_, stranger) = try await Self.signIn("Stranger", on: e.db)
            let foreign = try await rest(e, .POST, "/v1/agents/jobs/\(try third.work.job.requireID())/review", ["decision": "accept"], token: stranger)
            XCTAssertEqual(foreign.status, .notFound)
        }
    }

    func testQuestionAndReviewOfARunCanBeHandedOver() async throws {
        try await with(.edit) { e in
            let (named, namedSession) = try await Self.signIn("Named", on: e.db)
            let namedID = try named.requireID()
            try await ProjectGrant(projectID: e.pid, principalType: "person", principalID: namedID, role: .edit).save(on: e.db)
            let question = try await ask(e)
            let q = try await rest(e, .PUT, "/v1/questions/\(question.question)/assignee", ["assigneeID": namedID.uuidString])
            XCTAssertEqual(q.status, .ok, "\(q.body ?? [:])")
            XCTAssertEqual((q.body?["assigneeID"] as? String)?.uppercased(), namedID.uuidString)

            let review = try await submit(e)
            let r = try await rest(e, .PUT, "/v1/reviews/\(review.review)/assignee", ["assigneeID": namedID.uuidString])
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            // A named reviewer decides alone (or the project management), on every way.
            let jobPath = "/v1/agents/jobs/\(try review.work.job.requireID())/review"
            for path in [jobPath, "/v1/tasks/\(try review.work.task.requireID())/review/decision"] {
                let refused = try await rest(e, .POST, path, ["decision": "accept"])
                XCTAssertEqual(refused.status, .forbidden, path)
                XCTAssertEqual(refused.body?["reason"] as? String, "not_the_reviewer", path)
            }
            let decided = try await rest(e, .POST, jobPath, ["decision": "accept"], token: namedSession)
            XCTAssertEqual(decided.status, .ok, "\(decided.body ?? [:])")
            // Somebody without the needed role cannot be named.
            let (reader, _) = try await Self.signIn("Reader", on: e.db)
            try await ProjectGrant(projectID: e.pid, principalType: "person", principalID: reader.requireID(), role: .read).save(on: e.db)
            let other = try await ask(e)
            let bad = try await rest(e, .PUT, "/v1/questions/\(other.question)/assignee", ["assigneeID": reader.id!.uuidString])
            XCTAssertEqual(bad.status, .badRequest)
        }
    }

    func testMCPQuestionsAndReviewsOfRunsFollowTheRole() async throws {
        try await with(.comment) { e in
            try await mandate(e)
            let question = try await ask(e), review = try await submit(e)
            let taskID = try review.work.task.requireID().uuidString
            let early = try await mcp(e, "decide_review", ["taskID": taskID, "decision": "accept", "quote": "ja"])
            XCTAssertTrue(early.isError, early.text)
            let answered = try await mcp(e, "answer_question", ["questionID": question.question.uuidString, "answer": "A", "quote": "nimm A"])
            XCTAssertFalse(answered.isError, answered.text)
            try await setRole(e, .edit)
            let decided = try await mcp(e, "decide_review", ["taskID": taskID, "decision": "accept", "quote": "ja"])
            XCTAssertFalse(decided.isError, decided.text)
            let next = try await ask(e)
            let handed = try await mcp(e, "set_assignee", ["questionID": next.question.uuidString, "assigneeID": e.boss.id!.uuidString])
            XCTAssertFalse(handed.isError, handed.text)
            try await setRole(e, .read)
            let reader = try await mcp(e, "answer_question", ["questionID": next.question.uuidString, "answer": "A", "quote": "nimm A"])
            XCTAssertTrue(reader.isError, reader.text)
        }
    }

    // MARK: 2. Runs and pipeline are visible from the read role on

    func testReaderSeesRunsWithProgressButNoSecretsAndCannotStop() async throws {
        try await with(.read) { e in
            let running = try await work(e, state: "running"), finished = try await work(e, state: "succeeded")
            let jobID = try running.job.requireID()
            for path in ["/v1/agents/jobs", "/v1/agents/jobs?projectID=\(e.pid)"] {
                let list = try await rest(e, .GET, path)
                XCTAssertEqual(list.status, .ok, path)
                let jobs = (list.body?["items"] as? [[String: Any]] ?? []).compactMap { $0["job"] as? [String: Any] }
                XCTAssertEqual(Set(jobs.compactMap { ($0["id"] as? String)?.uppercased() }), [jobID.uuidString, try finished.job.requireID().uuidString], path)
                XCTAssertTrue(jobs.allSatisfy { ($0["progress"] as? String)?.hasPrefix("Step 2 of 3") == true })
                XCTAssertFalse(try raw(list).contains(Self.secret), path)
            }
            // The question and the review a run leaves on its card are read by everybody as well.
            let asked = try await ask(e), submitted = try await submit(e)
            for path in ["/v1/tasks/\(asked.work.task.id!)/context", "/v1/tasks/\(submitted.work.task.id!)/context"] {
                let card = try await rest(e, .GET, path)
                XCTAssertEqual(card.status, .ok, path)
                XCTAssertFalse(try raw(card).contains(Self.secret), path)
            }
            let detail = try await rest(e, .GET, "/v1/agents/jobs/\(jobID)")
            XCTAssertEqual(detail.status, .ok)
            XCTAssertFalse(try raw(detail).contains(Self.secret))
            XCTAssertFalse(try raw(detail).contains(Self.session))
            let stop = try await rest(e, .POST, "/v1/agents/jobs/\(jobID)/stop")
            XCTAssertEqual(stop.status, .forbidden)
            let center = try await rest(e, .GET, "/v1/command-center?projectID=\(e.pid)")
            let text = try raw(center)
            XCTAssertTrue(text.contains("Write tests"), text)
            XCTAssertFalse(text.contains(Self.secret))
            let now = try await rest(e, .GET, "/v1/overview/now")
            XCTAssertEqual(now.status, .ok)
            XCTAssertFalse(try raw(now).contains(Self.secret))

            let hidden = try await work(e, state: "running", project: e.hidden)
            let foreign = try await rest(e, .GET, "/v1/agents/jobs/\(try hidden.job.requireID())")
            XCTAssertEqual(foreign.status, .notFound)
            let foreignList = try await rest(e, .GET, "/v1/agents/jobs?projectID=\(try e.hidden.requireID())")
            XCTAssertEqual(foreignList.status, .notFound)
            let all = try await rest(e, .GET, "/v1/agents/jobs")
            XCTAssertEqual((all.body?["items"] as? [Any])?.count, 4)
        }
    }

    func testReaderSeesTheProgressOfAPipeline() async throws {
        try await with(.read) { e in
            let work = try await work(e, state: "running")
            let execution = TaskPipelineExecution()
            execution.taskID = try work.task.requireID(); execution.projectID = e.pid; execution.bindingID = try e.binding.requireID()
            execution.requestedBy = try e.boss.requireID(); execution.state = ExecutionState.running; execution.step = "developer"
            execution.contentHash = ""; execution.createdAt = Date(); execution.updatedAt = Date()
            try await execution.save(on: e.db)
            work.job.pipelineExecutionID = try execution.requireID(); work.job.pipelineStep = "developer"
            try await work.job.save(on: e.db)
            let taskID = try work.task.requireID().uuidString
            let shown = try await rest(e, .GET, "/v1/tasks/\(taskID)/pipeline")
            XCTAssertEqual(shown.status, .ok)
            let progress = (shown.body?["execution"] as? [String: Any])?["jobProgress"] as? String
            XCTAssertEqual(progress?.hasPrefix("Step 2 of 3"), true, "\(shown.body ?? [:])")
            XCTAssertFalse(try raw(shown).contains(Self.secret))
            let agent = try await mcp(e, "get_task_pipeline", ["taskID": taskID])
            XCTAssertTrue(agent.text.contains("Step 2 of 3"), agent.text)
            XCTAssertFalse(agent.text.contains(Self.secret))
        }
    }

    func testMCPReaderSeesRunsButNoSecretsAndNoSession() async throws {
        try await with(.read) { e in
            let running = try await work(e, state: "running")
            let jobs = try await mcp(e, "list_agent_jobs", ["projectID": e.pid.uuidString])
            XCTAssertFalse(jobs.isError, jobs.text)
            XCTAssertTrue(jobs.text.contains("Step 2 of 3"), jobs.text)
            let progress = try await mcp(e, "get_progress", ["taskID": running.task.id!.uuidString])
            XCTAssertFalse(progress.isError, progress.text)
            XCTAssertTrue(progress.text.contains("Write tests"), progress.text)
            XCTAssertFalse(progress.text.contains(Self.session), "the session on the Mac belongs to whoever may start agents")
            for text in [jobs.text, progress.text] { XCTAssertFalse(text.contains(Self.secret), text) }
            let stop = try await mcp(e, "stop_agent_job", ["jobID": running.job.id!.uuidString])
            XCTAssertTrue(stop.isError)

            let hidden = try await work(e, state: "running", project: e.hidden)
            let foreign = try await mcp(e, "get_progress", ["taskID": hidden.task.id!.uuidString])
            XCTAssertEqual(foreign.text, "not_found")
            let foreignJobs = try await mcp(e, "list_agent_jobs", ["projectID": e.hidden.id!.uuidString])
            XCTAssertEqual(foreignJobs.text, "not_found")
        }
    }

    // MARK: 3. Who has access is visible from the read role on

    /// Shared parent -> child: a team on the parent, a person on the child.
    private func family(_ e: Env) async throws -> (child: Project, team: Team) {
        let child = Project(ownerID: try e.boss.requireID(), parentID: e.pid, name: "Child")
        try await child.save(on: e.db)
        let team = Team(name: "Team LAB", founderID: try e.boss.requireID())
        try await team.save(on: e.db)
        try await ProjectGrant(projectID: e.pid, principalType: "team", principalID: team.requireID(), role: .comment).save(on: e.db)
        let (friend, _) = try await Self.signIn("Friend", on: e.db)
        try await ProjectGrant(projectID: child.requireID(), principalType: "person", principalID: friend.requireID(), role: .edit).save(on: e.db)
        return (child, team)
    }

    func testReaderSeesWhoHasAccessWithOrigin() async throws {
        try await with(.read) { e in
            let (child, _) = try await family(e)
            let cid = try child.requireID()
            let direct = try await rest(e, .GET, "/v1/projects/\(cid)/grants")
            XCTAssertEqual(direct.status, .ok)
            XCTAssertEqual(direct.list?.compactMap { $0["principalName"] as? String }, ["Friend"], "without the parameter as before: direct shares only")
            let all = try await rest(e, .GET, "/v1/projects/\(cid)/grants?inherited=true")
            let rows = all.list ?? []
            XCTAssertEqual(Set(rows.compactMap { $0["principalName"] as? String }), ["Friend", "Team LAB", "OAuth User"])
            let team = try XCTUnwrap(rows.first { $0["principalName"] as? String == "Team LAB" })
            XCTAssertEqual(team["role"] as? String, "comment")
            XCTAssertEqual(team["inherited"] as? Bool, true)
            XCTAssertEqual(team["inheritedFromName"] as? String, "Shared")
            XCTAssertEqual((team["inheritedFromID"] as? String)?.uppercased(), e.pid.uuidString)
            // Seeing is not changing.
            let friend = try XCTUnwrap(direct.list?.first)
            let removal = try await rest(e, .DELETE, "/v1/projects/\(cid)/grants/\(try XCTUnwrap(friend["id"] as? String))")
            XCTAssertEqual(removal.status, .forbidden)
            let foreign = try await rest(e, .GET, "/v1/projects/\(try e.hidden.requireID())/grants?inherited=true")
            XCTAssertEqual(foreign.status, .notFound)
        }
    }

    /// Somebody who only knows the child still learns who else is there, but nothing about the parent.
    func testInheritedAccessNeverNamesAParentTheReaderCannotOpen() async throws {
        try await with(.read) { e in
            let (child, _) = try await family(e)
            let cid = try child.requireID(), uid = try e.f.user.requireID()
            try await ProjectGrant.query(on: e.db).filter(\.$projectID == e.pid).filter(\.$principalID == uid).delete()
            try await ProjectGrant(projectID: cid, principalType: "person", principalID: uid, role: .read).save(on: e.db)
            let stored = try await OAuthGrant.find(e.grantID, on: e.db)
            let grant = try XCTUnwrap(stored)
            grant.explicitProjects.append(cid); try await grant.save(on: e.db)
            let list = try await rest(e, .GET, "/v1/projects/\(cid)/grants?inherited=true")
            let team = try XCTUnwrap(list.list?.first { $0["principalName"] as? String == "Team LAB" })
            XCTAssertEqual(team["inherited"] as? Bool, true)
            XCTAssertNil(team["inheritedFromName"])
            let agent = try await mcp(e, "list_project_grants", ["projectID": cid.uuidString, "includeInherited": true])
            XCTAssertTrue(agent.text.contains("Team LAB"), agent.text)
            for text in [try raw(list), agent.text] {
                XCTAssertFalse(text.contains("Shared"), text)
                XCTAssertFalse(text.uppercased().contains(e.pid.uuidString), text)
            }
        }
    }

    /// The boundary of the connection counts too: a parent outside its grant stays unnamed for the agent.
    func testMCPReaderSeesGrantsWithinTheConnection() async throws {
        try await with(.read) { e in
            let (child, _) = try await family(e)
            let stored = try await OAuthGrant.find(e.grantID, on: e.db)
            let grant = try XCTUnwrap(stored)
            grant.explicitProjects = [try child.requireID(), try e.hidden.requireID()]; try await grant.save(on: e.db)
            let list = try await mcp(e, "list_project_grants", ["projectID": child.id!.uuidString, "includeInherited": true])
            XCTAssertFalse(list.isError, list.text)
            XCTAssertTrue(list.text.contains("Friend") && list.text.contains("Team LAB"), list.text)
            XCTAssertFalse(list.text.contains("Shared"), list.text)
            let foreign = try await mcp(e, "list_project_grants", ["projectID": e.hidden.id!.uuidString])
            XCTAssertEqual(foreign.text, "not_found")
        }
    }

    func testReaderSeesConnectionsByNameAndPersonOnly() async throws {
        try await with(.read) { e in
            // A connection of the boss reaches the project as well.
            let clients = try await OAuthClient.query(on: e.db).first()
            let boss = OAuthGrant(userID: try e.boss.requireID(), clientID: try XCTUnwrap(clients?.id), resource: e.f.test.settings.oauthResource,
                                  scopes: ["tasks:read", "tasks:write"], projects: [e.pid], name: "Boss Claude")
            boss.lastUsedAt = Date()
            try await boss.save(on: e.db)
            let list = try await rest(e, .GET, "/v1/projects/\(e.pid)/connections")
            XCTAssertEqual(list.status, .ok)
            let other = try XCTUnwrap(list.list?.first { $0["name"] as? String == "Boss Claude" }, "\(list.list ?? [])")
            XCTAssertEqual(other["ownerName"] as? String, "Boss")
            XCTAssertEqual(other["isOwn"] as? Bool, false)
            XCTAssertEqual(other["scopes"] as? [String], [], "what it may do is for its person and the management")
            XCTAssertNil(other["lastUsedAt"]); XCTAssertNil(other["clientName"])
            let own = try XCTUnwrap(list.list?.first { $0["isOwn"] as? Bool == true })
            XCTAssertEqual((own["scopes"] as? [String])?.contains("tasks:read"), true)

            let agent = try await mcp(e, "list_project_connections", ["projectID": e.pid.uuidString])
            XCTAssertFalse(agent.isError, agent.text)
            let rows = try XCTUnwrap(agent.json as? [[String: Any]])
            let seen = try XCTUnwrap(rows.first { $0["name"] as? String == "Boss Claude" })
            XCTAssertEqual(seen["ownerName"] as? String, "Boss")
            XCTAssertEqual(seen["scopes"] as? [String], [])

            let id = try boss.requireID()
            let removal = try await rest(e, .DELETE, "/v1/projects/\(e.pid)/connections/\(id)")
            XCTAssertEqual(removal.status, .forbidden)
            // The management still sees everything.
            try await setRole(e, .manage)
            let managed = try await rest(e, .GET, "/v1/projects/\(e.pid)/connections")
            let full = managed.list?.first { $0["name"] as? String == "Boss Claude" }
            XCTAssertEqual(full?["scopes"] as? [String], ["tasks:read", "tasks:write"])

            let foreign = try await rest(e, .GET, "/v1/projects/\(try e.hidden.requireID())/connections")
            XCTAssertEqual(foreign.status, .notFound)
            let foreignAgent = try await mcp(e, "list_project_connections", ["projectID": e.hidden.id!.uuidString])
            XCTAssertEqual(foreignAgent.text, "not_found")
        }
    }
}
