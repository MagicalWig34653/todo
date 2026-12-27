import Fluent
import Vapor

/// Agent rows do not cascade from cards and projects (`onDelete: .restrict`): whoever deletes one of those removes them first.
enum AgentHistory {
    /// Removes the jobs with everything a runner left behind, leaves before parents.
    static func remove(_ jobs: [AgentJob], on db: any Database) async throws {
        let jobIDs = try jobs.map { try $0.requireID() }
        guard !jobIDs.isEmpty else { return }
        let runIDs = try await AgentRun.query(on: db).filter(\.$jobID ~~ jobIDs).all().map { try $0.requireID() }
        let questionIDs = try await AgentQuestion.query(on: db).filter(\.$jobID ~~ jobIDs).all().map { try $0.requireID() }
        if !questionIDs.isEmpty {
            try await AgentAnswer.query(on: db).filter(\.$questionID ~~ questionIDs).delete()
            try await AgentQuestion.query(on: db).filter(\.$id ~~ questionIDs).delete()
        }
        try await AgentEvent.query(on: db).filter(\.$jobID ~~ jobIDs).delete()
        if !runIDs.isEmpty {
            try await AgentCheckpoint.query(on: db).filter(\.$runID ~~ runIDs).delete()
            try await AgentRun.query(on: db).filter(\.$id ~~ runIDs).delete()
        }
        // Follow-up jobs may point to an earlier job, also from a card that stays.
        for job in try await AgentJob.query(on: db).filter(\.$previousJobID ~~ jobIDs.map(Optional.some)).all() {
            job.previousJobID = nil
            try await job.save(on: db)
        }
        try await AgentJob.query(on: db).filter(\.$id ~~ jobIDs).delete()
    }

    /// Clears the way for deleting these projects: refuses while a runner still has work there, otherwise removes the
    /// jobs and then the runner bindings. A card that was moved ties two projects together, so jobs are collected by
    /// card, project and binding.
    static func removeForDeletion(ofProjects projectIDs: Set<UUID>, on db: any Database) async throws {
        let ids = Array(projectIDs)
        let taskIDs = try await TodoTask.query(on: db).withDeleted().filter(\.$projectID ~~ ids).all().map { try $0.requireID() }
        let bindingIDs = try await ProjectRunnerBinding.query(on: db).filter(\.$projectID ~~ ids).all().map { try $0.requireID() }
        let jobs = try await AgentJob.query(on: db).group(.or) { any in
            any.filter(\.$projectID ~~ ids)
            if !taskIDs.isEmpty { any.filter(\.$taskID ~~ taskIDs) }
            if !bindingIDs.isEmpty { any.filter(\.$bindingID ~~ bindingIDs) }
        }.all()
        guard !jobs.contains(where: { PipelineExecution.openJobStates.contains($0.state) }) else {
            throw Abort(.conflict, reason: "project_has_open_agent_job")
        }
        try await remove(jobs, on: db)
        if !bindingIDs.isEmpty { try await ProjectRunnerBinding.query(on: db).filter(\.$id ~~ bindingIDs).delete() }
    }
}
