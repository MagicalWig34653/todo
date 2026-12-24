import FluentKit
import XCTest
@testable import TodoKit

/// The heavily read models list their Fluent properties by hand, because FluentKit otherwise finds them by
/// reflection for every single row (card D2B38E1E). A property missing from such a list would silently be neither
/// loaded nor saved, so each list has to match what reflection finds, in declaration order.
final class ModelPropertyListTests: XCTestCase {
    func testHandWrittenPropertyListsAreComplete() {
        let models: [any Fields] = [
            User(), Project(), TodoTask(), ProjectColumn(), TaskWorkflow(), TaskQuestion(), TaskReview(),
            TaskProgressNote(), BuildArtifact(), AcceptanceCriterion(), ActivityEvent(), TaskPlanning(),
            PlanningDependency(), PlanningMilestone(), PlanningMilestoneTask(), ProjectSharing(), ProjectGrant(),
            TeamMembership(), ProjectRepositoryBinding(),
        ]
        for model in models {
            let reflected = Mirror(reflecting: model).children.compactMap { $0.value as? any AnyProperty }
            XCTAssertEqual(model.properties.map { ObjectIdentifier($0 as AnyObject) },
                           reflected.map { ObjectIdentifier($0 as AnyObject) },
                           "\(type(of: model))")
        }
    }
}
