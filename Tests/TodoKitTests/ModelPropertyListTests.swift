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
            // The hand-written `output(from:)` has to read every column as well.
            let recorder = KeyRecorder()
            XCTAssertNoThrow(try model.output(from: recorder))
            XCTAssertEqual(recorder.keys, type(of: model).keys, "\(type(of: model))")
        }
    }
}

/// Notes which columns a model asks for and pretends none is there, so nothing is decoded.
private final class KeyRecorder: DatabaseOutput, @unchecked Sendable {
    var keys: [FieldKey] = []
    var description: String { "KeyRecorder" }

    func schema(_ schema: String) -> any DatabaseOutput { self }

    func contains(_ key: FieldKey) -> Bool {
        keys.append(key)
        return false
    }

    func decodeNil(_ key: FieldKey) throws -> Bool { true }

    func decode<T: Decodable>(_ key: FieldKey, as type: T.Type) throws -> T { throw FluentError.missingField(name: key.description) }
}
