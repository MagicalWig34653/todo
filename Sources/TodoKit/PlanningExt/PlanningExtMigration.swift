import Fluent

struct CreatePlanningExtension: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TaskPlanning.schema)
            .field("id", .uuid, .identifier(auto: false), .references("tasks", "id", onDelete: .cascade))
            .field("due_at", .datetime).field("planned_at", .datetime)
            .field("priority", .int, .required).field("position", .int, .required)
            .field("recurrence", .json).field("reminders", .json, .required).create()
        try await db.schema(PlanningDependency.schema).id()
            .field("task_id", .uuid, .required, .references("tasks", "id", onDelete: .cascade))
            .field("prerequisite_id", .uuid, .required, .references("tasks", "id", onDelete: .cascade))
            .unique(on: "task_id", "prerequisite_id").create()
        try await db.schema(PlanningMilestone.schema).id()
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("title", .string, .required).field("due_at", .datetime).create()
        try await db.schema(PlanningMilestoneTask.schema).id()
            .field("milestone_id", .uuid, .required, .references(PlanningMilestone.schema, "id", onDelete: .cascade))
            .field("task_id", .uuid, .required, .references("tasks", "id", onDelete: .cascade))
            .unique(on: "milestone_id", "task_id").create()
        try await db.schema(PlanningOccurrence.schema)
            .field("id", .uuid, .identifier(auto: false), .references("tasks", "id", onDelete: .cascade))
            .field("next_task_id", .uuid, .references("tasks", "id", onDelete: .setNull)).create()
    }
    func revert(on db: any Database) async throws {
        for table in [PlanningOccurrence.schema, PlanningMilestoneTask.schema, PlanningMilestone.schema,
                      PlanningDependency.schema, TaskPlanning.schema] { try await db.schema(table).delete() }
    }
}

/// ADR 0033: duration and all-day flag for the calendar. Additive; existing rows keep their values (no duration, not all-day).
struct AddScheduleToTaskPlanning: AsyncMigration {
    func prepare(on db: any Database) async throws {
        // One ALTER per column: SQLite cannot add several columns in one statement.
        try await db.schema(TaskPlanning.schema).field("planned_minutes", .int).update()
        try await db.schema(TaskPlanning.schema).field("planned_all_day", .bool, .required, .sql(.default(false))).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskPlanning.schema).deleteField("planned_minutes").update()
        try await db.schema(TaskPlanning.schema).deleteField("planned_all_day").update()
    }
}

/// ADR 0033 stage C: per-card permission for the guard to start the card automatically. Additive, default off.
struct AddAutoStartToTaskPlanning: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TaskPlanning.schema).field("auto_start", .bool, .required, .sql(.default(false))).update()
        try await db.schema(TaskPlanning.schema).field("auto_started_at", .datetime).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskPlanning.schema).deleteField("auto_start").update()
        try await db.schema(TaskPlanning.schema).deleteField("auto_started_at").update()
    }
}

/// ADR 0033: account switch "allow automatic starts" (default off). One row per person.
struct CreateAutoStartAccount: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(AutoStartAccount.schema)
            .field("id", .uuid, .identifier(auto: false), .references("users", "id", onDelete: .cascade))
            .field("allowed", .bool, .required, .sql(.default(false)))
            .field("updated_at", .datetime, .required).create()
    }
    func revert(on db: any Database) async throws { try await db.schema(AutoStartAccount.schema).delete() }
}

/// UX step 7: optional calendar start date for the timeline. Text `YYYY-MM-DD` (sorts like the date, no time zone
/// conversion by the driver). Additive and nullable; existing rows have no start date.
struct AddStartOnToTaskPlanning: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(TaskPlanning.schema).field("start_on", .string).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(TaskPlanning.schema).deleteField("start_on").update()
    }
}
