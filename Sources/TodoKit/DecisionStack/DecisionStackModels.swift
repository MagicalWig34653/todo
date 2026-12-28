import Vapor

/// Card 8D7100AF: the decision stack. Everything that waits for the person's decision, newest first (contracts/decision-stack.yaml).
/// A read model over existing tables; the decisions themselves go through the existing endpoints.
struct DecisionStackItemDTO: Content {
    /// Stable per object, e.g. `question:<uuid>`.
    let id: String
    /// question | review | plan
    let kind: String
    let projectID: UUID
    let projectName: String
    let taskID: UUID
    let taskTitle: String
    /// Prompt of a question, summary of a review, headline of a plan.
    let title: String
    /// First line of a plan.
    let detail: String?
    /// Question: the option the agent named as recommended. Review: the comment of the mandated brain connection.
    let recommendation: String?
    let options: [String]
    let blocking: Bool
    let questionID: UUID?
    let reviewID: UUID?
    let planVersion: Int?
    let variants: [ReviewVariantDTO]?
    /// Files named by the review request; all of them, not only pictures.
    let attachmentIDs: [UUID]?
    /// Pictures to show on the card: those named by the review, else the latest build screenshots of the task.
    let images: [FeedImageDTO]
    let actor: FeedActorDTO
    let createdAt: Date?
    /// Agents waiting for an answer on this task (blocking questions and reviews they requested).
    let waitingAgents: Int
    /// True: upload, deletion, cost or a plan approval may be at stake. Clients accept a deliberate tap only, never a swipe
    /// or a single decision key.
    let tapOnly: Bool
    /// The asking agent marked a security alarm.
    var alarm: Bool? = nil
    /// False when somebody else is responsible (ADR 0043).
    var concernsMe: Bool = true
    var assigneeID: UUID? = nil
    var assigneeName: String? = nil
}

struct DecisionStackResponse: Content {
    let generatedAt: Date
    let projectID: UUID?
    /// All items that wait (`items` is capped).
    let total: Int
    let items: [DecisionStackItemDTO]
    /// Requests with buttons of their own that "Für dich" shows in the same pile (same shapes as feed.yaml). Only for a
    /// signed-in person asking for one project: the account view reads them from the feed.
    var confirmations: [FeedConfirmationDTO]? = nil
    var confirmationBundles: [DeletionBundleDTO]? = nil
    var accessRequests: [FeedAccessRequestDTO]? = nil
    var roleAsks: [RoleAskDTO]? = nil
}
