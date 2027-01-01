import Fluent
import XCTVapor
@testable import TodoKit

/// Card E4213909: a project on which a runner once worked can be deleted; open work is refused with a reason.
final class ProjectDeletionAgentHistoryTests: XCTestCase {
    private struct Work {
        let card: TodoTask
        let job: AgentJob
    }

    private func withFixture(_ body: (OAuthFixture) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { try await body(f) } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func card(_ f: OAuthFixture, in project: Project) async throws -> TodoTask {
        let task = TodoTask(ownerID: try f.user.requireID(), projectID: try project.requireID(), title: "Card", details: "")
        try await task.save(on: f.test.app.db)
        return task
    }

    private func binding(_ f: OAuthFixture, to project: Project, on device: RunnerDevice) async throws -> ProjectRunnerBinding {
        let binding = ProjectRunnerBinding(projectID: try project.requireID(), deviceID: try device.requireID(),
            repositoryKey: UUID().uuidString, label: "repo")
        try await binding.save(on: f.test.app.db)
        return binding
    }

    /// A job with everything a runner leaves behind: run, checkpoint, question, answer and event.
    private func work(_ f: OAuthFixture, on card: TodoTask, binding: ProjectRunnerBinding, state: String = "succeeded",
                      previous: AgentJob? = nil) async throws -> Work {
        let db = f.test.app.db, user = try f.user.requireID()
        let job = AgentJob(taskID: try card.requireID(), projectID: binding.projectID, bindingID: try binding.requireID(),
            requestedBy: user, previousJobID: try previous?.requireID(), taskRevision: 1, mode: "implement", scope: "x",
            state: state, progress: "", result: nil)
        try await job.save(on: db)
        let run = AgentRun(jobID: try job.requireID(), bindingID: try binding.requireID(), deviceID: binding.deviceID,
            generation: 1, leaseUntil: Date(), endedAt: Date())
        try await run.save(on: db)
        try await AgentCheckpoint(runID: run.requireID(), contextRevision: 1, sessionReference: "s", nextStep: "n").save(on: db)
        let question = AgentQuestion(jobID: try job.requireID(), taskID: try card.requireID(), prompt: "?", options: ["yes"])
        try await question.save(on: db)
        try await AgentAnswer(questionID: question.requireID(), authorID: user, value: "yes").save(on: db)
        try await AgentEvent(jobID: job.requireID(), runID: run.requireID(), kind: "done", detail: "", createdAt: Date()).save(on: db)
        return Work(card: card, job: job)
    }

    private func device(_ f: OAuthFixture) async throws -> RunnerDevice {
        let device = RunnerDevice()
        device.ownerID = try f.user.requireID(); device.label = "Mac"
        try await device.save(on: f.test.app.db)
        return device
    }

    private func subproject(_ f: OAuthFixture) async throws -> Project {
        let sub = Project(ownerID: try f.user.requireID(), parentID: try f.project.requireID(), name: "Sub")
        try await sub.save(on: f.test.app.db)
        return sub
    }

    private func delete(_ f: OAuthFixture) async throws -> (status: HTTPStatus, reason: String?) {
        let r = try await f.test.json(.DELETE, "/v1/projects/\(try f.project.requireID().uuidString)", token: f.session)
        return (r.status, r.body?["reason"] as? String)
    }

    func testProjectWithBindingAndFinishedRunIsDeleted() async throws {
        try await withFixture { f in
            let db = f.test.app.db, mac = try await device(f)
            let bound = try await binding(f, to: f.project, on: mac)
            let first = try await work(f, on: card(f, in: f.project), binding: bound, state: "failed")
            _ = try await work(f, on: first.card, binding: bound, previous: first.job)
            // A subproject with its own binding and a card that already lies in the trash.
            let sub = try await subproject(f)
            let trashed = try await work(f, on: card(f, in: sub), binding: binding(f, to: sub, on: mac))
            try await trashed.card.delete(on: db)

            let deleted = try await delete(f)

            XCTAssertEqual(deleted.status, .noContent, deleted.reason ?? "")
            let projects = try await Project.query(on: db).filter(\.$id == f.project.requireID()).count()
            XCTAssertEqual(projects, 0)
            let jobs = try await AgentJob.query(on: db).count()
            let runs = try await AgentRun.query(on: db).count()
            let bindings = try await ProjectRunnerBinding.query(on: db).count()
            XCTAssertEqual([jobs, runs, bindings], [0, 0, 0])
        }
    }

    /// A card moved between projects ties the two together; only what hangs on the deleted project goes.
    func testMovedCardsAndOtherProjectsKeepWhatStays() async throws {
        try await withFixture { f in
            let db = f.test.app.db, mac = try await device(f)
            let doomed = try await binding(f, to: f.project, on: mac)
            let kept = try await binding(f, to: f.other, on: mac)
            let unrelated = try await work(f, on: card(f, in: f.other), binding: kept)
            // Worked on here, then moved out: the card stays.
            let movedOut = try await work(f, on: card(f, in: f.other), binding: doomed)
            // Worked on elsewhere, then moved in: the card goes with the project.
            _ = try await work(f, on: card(f, in: f.project), binding: kept)
            // A follow-up outside the project points at a job that goes.
            let followUp = try await work(f, on: movedOut.card, binding: kept, previous: movedOut.job)

            let deleted = try await delete(f)

            XCTAssertEqual(deleted.status, .noContent, deleted.reason ?? "")
            let jobs = try await AgentJob.query(on: db).all()
            XCTAssertEqual(Set(jobs.compactMap(\.id)), Set([try unrelated.job.requireID(), try followUp.job.requireID()]))
            XCTAssertEqual(jobs.compactMap(\.previousJobID), [])
            let survivor = try await TodoTask.find(movedOut.card.requireID(), on: db)
            XCTAssertNotNil(survivor)
            let bindings = try await ProjectRunnerBinding.query(on: db).all()
            XCTAssertEqual(bindings.compactMap(\.id), [try kept.requireID()])
        }
    }

    func testProjectWithOpenRunIsRefusedAndKeepsEverything() async throws {
        try await withFixture { f in
            let db = f.test.app.db, mac = try await device(f)
            let sub = try await subproject(f)
            let open = try await work(f, on: card(f, in: sub), binding: binding(f, to: sub, on: mac))
            for state in PipelineExecution.openJobStates {
                open.job.state = state
                try await open.job.save(on: db)

                let refused = try await delete(f)

                XCTAssertEqual(refused.status, .conflict, state)
                XCTAssertEqual(refused.reason, "project_has_open_agent_job", state)
            }
            let projects = try await Project.query(on: db).filter(\.$id == sub.requireID()).count()
            let runs = try await AgentRun.query(on: db).count()
            let bindings = try await ProjectRunnerBinding.query(on: db).count()
            XCTAssertEqual([projects, runs, bindings], [1, 1, 1])
        }
    }
}
