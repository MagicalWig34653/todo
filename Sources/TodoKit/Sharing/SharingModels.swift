import Fluent
import Vapor

enum ProjectRole: String, Content, CaseIterable {
    case read, comment, edit, manage
    var rank: Int { Self.allCases.firstIndex(of: self)! }
}

/// Who may start agents in a project (card 4F2C1AE5). The owner always may and is the only one who changes it.
enum AgentStartRule: String, Content, CaseIterable {
    case owner, manage, edit
    /// Later cases reach more people.
    var rank: Int { Self.allCases.firstIndex(of: self)! }

    func allows(role: ProjectRole?, owner: Bool) -> Bool {
        if owner { return true }
        guard let role else { return false }
        switch self {
        case .owner: return false
        case .manage: return role.rank >= ProjectRole.manage.rank
        case .edit: return role.rank >= ProjectRole.edit.rank
        }
    }
}

final class Team: Model, Content, @unchecked Sendable {
    static let schema = "sharing_teams"
    @ID(key: .id) var id: UUID?
    @Field(key: "name") var name: String
    @Field(key: "founder_id") var founderID: UUID
    init() {}
    init(name: String, founderID: UUID) { self.name = name; self.founderID = founderID }
}

final class TeamMembership: Model, Content, @unchecked Sendable {
    static let schema = "sharing_memberships"
    @ID(key: .id) var id: UUID?
    @Field(key: "team_id") var teamID: UUID
    @Field(key: "user_id") var userID: UUID
    @Field(key: "is_admin") var isAdmin: Bool
    @Field(key: "accepted") var accepted: Bool
    init() {}
    var properties: [any AnyProperty] { [_id, _teamID, _userID, _isAdmin, _accepted] }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _teamID.output(from: output); try _userID.output(from: output);
        try _isAdmin.output(from: output); try _accepted.output(from: output);
    }
    init(teamID: UUID, userID: UUID, isAdmin: Bool = false, accepted: Bool = false) {
        self.teamID = teamID; self.userID = userID; self.isAdmin = isAdmin; self.accepted = accepted
    }
}

/// A single principal is represented by a type and an ID, validated under the sharing lock.
final class ProjectGrant: Model, Content, @unchecked Sendable {
    static let schema = "sharing_grants"
    @ID(key: .id) var id: UUID?
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "principal_type") var principalType: String
    @Field(key: "principal_id") var principalID: UUID
    @Field(key: "role") var role: ProjectRole
    init() {}
    var properties: [any AnyProperty] { [_id, _projectID, _principalType, _principalID, _role] }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _projectID.output(from: output); try _principalType.output(from: output);
        try _principalID.output(from: output); try _role.output(from: output);
    }
    init(projectID: UUID, principalType: String, principalID: UUID, role: ProjectRole) {
        self.projectID = projectID; self.principalType = principalType; self.principalID = principalID; self.role = role
    }
}

/// Optional overlay: absent rows preserve the original personal owner and default inheritance.
/// The original projects.owner_id remains the creator for migration compatibility, never an extra grant.
final class ProjectSharing: Model, @unchecked Sendable {
    static let schema = "sharing_projects"
    @ID(key: .id) var id: UUID?
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "owner_type") var ownerType: String
    @Field(key: "owner_id") var ownerID: UUID
    @Field(key: "inherits") var inherits: Bool
    /// `AgentStartRule`; NULL = owner only. Read and written through `agentStart`.
    @OptionalField(key: "agent_start") var agentStartValue: String?
    init() {}
    var properties: [any AnyProperty] { [_id, _projectID, _ownerType, _ownerID, _inherits, _agentStartValue] }
    func output(from output: any DatabaseOutput) throws {
        try _id.output(from: output); try _projectID.output(from: output); try _ownerType.output(from: output);
        try _ownerID.output(from: output); try _inherits.output(from: output); try _agentStartValue.output(from: output);
    }
    /// An unknown value counts as owner only.
    var agentStart: AgentStartRule {
        get { agentStartValue.flatMap(AgentStartRule.init(rawValue:)) ?? .owner }
        set { agentStartValue = newValue.rawValue }
    }
    /// A new owner has not allowed anybody to start agents yet.
    func setOwner(type: String, id: UUID) {
        if type != ownerType || id != ownerID { agentStart = .owner }
        ownerType = type; ownerID = id
    }
    init(project: Project) throws {
        projectID = try project.requireID(); ownerType = "person"; ownerID = project.ownerID; inherits = true
    }
}
