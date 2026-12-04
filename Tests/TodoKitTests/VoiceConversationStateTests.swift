import XCTest
@testable import TodoKit

/// Server side of the conversation states Z0 to Z11 (concept T2 1.2/1.3, card 47829A7A) and the route choice (Vorgaben "Weg").
final class VoiceConversationStateTests: XCTestCase {
    typealias S = ConversationState

    func testNormalFlowFollowsTheConceptTable() {
        XCTAssertEqual(S.z0.next(.start), .z1)
        XCTAssertEqual(S.z1.next(.routeChosen), .z2)
        XCTAssertEqual(S.z1.next(.noRoute), .z0)
        XCTAssertEqual(S.z1.next(.connectTimeout), .z0)
        XCTAssertEqual(S.z2.next(.speechPause), .z3)
        XCTAssertEqual(S.z3.next(.answerPending), .z4)
        XCTAssertEqual(S.z3.next(.answerReady), .z5)
        XCTAssertEqual(S.z3.next(.handledImmediately), .z2)  // forwarded or refused (class C)
        XCTAssertEqual(S.z4.next(.answerReady), .z5)
        XCTAssertEqual(S.z4.next(.personSpeaks), .z2)       // the question keeps running (1.4)
        XCTAssertEqual(S.z4.next(.waitTimeout), .z2)
        XCTAssertEqual(S.z5.next(.answerDone), .z2)
        XCTAssertEqual(S.z5.next(.answerDoneQueued), .z5)
        XCTAssertEqual(S.z11.next(.reset), .z0)
        XCTAssertEqual(S.z8.next(.reset), .z0)
    }

    func testBargeInStopsTheVoiceOnlyWhileTheBrainSpeaks() {
        XCTAssertEqual(S.z3.next(.bargeIn), .z6)
        XCTAssertEqual(S.z5.next(.bargeIn), .z6)
        XCTAssertEqual(S.z6.next(.voiceStopped), .z2)
        XCTAssertNil(S.z2.next(.bargeIn), "nothing is spoken in Z2")
        XCTAssertNil(S.z4.next(.bargeIn), "while waiting a new sentence is queued (personSpeaks), not a barge-in")
        XCTAssertTrue(S.z3.isSpeaking)
        XCTAssertTrue(S.z5.isSpeaking)
        XCTAssertFalse(S.z4.isSpeaking)
    }

    func testDisturbancesReturnToTheStateBefore() {
        for running in [S.z2, .z4, .z5] {
            XCTAssertEqual(running.next(.macLost), .z7, "\(running)")
            XCTAssertEqual(running.next(.networkLost), .z10, "\(running)")
            XCTAssertEqual(running.next(.limitReachedNoRoute), .z8, "\(running)")
        }
        XCTAssertEqual(S.z2.next(.silence), .z9)
        XCTAssertEqual(S.z9.next(.personSpeaks), .z2)
        XCTAssertEqual(S.z9.next(.silence), .z11)
        XCTAssertEqual(S.z7.next(.routeDeclined), .z8)
        XCTAssertEqual(S.z7.next(.limitReachedNoRoute), .z8)
        XCTAssertEqual(S.z10.next(.networkGone), .z11)
        // "zurück in den Zustand davor": resolved with the stored state before the disturbance.
        XCTAssertEqual(S.z7.resume(.routeAccepted, before: .z4), .z4)
        XCTAssertEqual(S.z10.resume(.networkBack, before: .z5), .z5)
        XCTAssertNil(S.z2.resume(.routeAccepted, before: .z4))
    }

    func testEndLeadsFromEveryStateToZ11ExceptTheEndStates() {
        for s in S.allCases where ![S.z0, .z8, .z11].contains(s) {
            XCTAssertEqual(s.next(.end), .z11, "\(s)")
        }
        XCTAssertNil(S.z11.next(.end))
        XCTAssertTrue(S.z8.isEnded)
        XCTAssertTrue(S.z11.isEnded)
        XCTAssertEqual(S.allCases.count, 12)
        XCTAssertEqual(S.allCases.map(\.rawValue), (0...11).map { "Z\($0)" })
    }

    // MARK: Route choice

    private let mac = RouteCandidate(id: UUID(), label: "Linos MacBook Pro", busy: false)

    func testReachableMacWinsInAutomaticAndOpenAIOtherwise() {
        XCTAssertEqual(RouteChoice.decide(.init(choice: .auto, fixedDevice: nil, macs: [mac], limitReached: false, openAIReady: true)),
                       .local(mac))
        XCTAssertEqual(RouteChoice.decide(.init(choice: .auto, fixedDevice: nil, macs: [], limitReached: false, openAIReady: true)),
                       .openAI)
    }

    func testLimitReachedMeansTextOnlyUnlessAMacIsFree() {
        XCTAssertEqual(RouteChoice.decide(.init(choice: .auto, fixedDevice: nil, macs: [], limitReached: true, openAIReady: true)),
                       .none(.macOffAndLimit))
        var busy = mac; busy.busy = true
        XCTAssertEqual(RouteChoice.decide(.init(choice: .auto, fixedDevice: nil, macs: [busy], limitReached: true, openAIReady: true)),
                       .none(.allMacsBusyAndLimit))
        // Concept 3.7: limit reached but a Mac is reachable, the conversation starts there even when OpenAI is chosen.
        XCTAssertEqual(RouteChoice.decide(.init(choice: .openAI, fixedDevice: nil, macs: [mac], limitReached: true, openAIReady: true)),
                       .local(mac))
        XCTAssertEqual(RouteChoice.decide(.init(choice: .openAI, fixedDevice: nil, macs: [mac], limitReached: false, openAIReady: true)),
                       .openAI)
    }

    func testFixedMacNeverFallsBackToOpenAI() {
        XCTAssertEqual(RouteChoice.decide(.init(choice: .mac, fixedDevice: mac.id, macs: [mac], limitReached: false, openAIReady: true)),
                       .local(mac))
        XCTAssertEqual(RouteChoice.decide(.init(choice: .mac, fixedDevice: UUID(), macs: [mac], limitReached: false, openAIReady: true)),
                       .none(.fixedMacOff))
    }

    func testWithoutServerKeyOpenAIIsNotOffered() {
        XCTAssertEqual(RouteChoice.decide(.init(choice: .auto, fixedDevice: nil, macs: [], limitReached: false, openAIReady: false)),
                       .none(.openAINotConfigured))
    }

    func testMacLostAsksOnlyWhenOpenAIIsPossible() {
        XCTAssertEqual(RouteChoice.onMacLost(choice: .auto, limitReached: false, openAIReady: true), .ask)
        XCTAssertEqual(RouteChoice.onMacLost(choice: .mac, limitReached: false, openAIReady: true), .textOnly(.fixedMacOff))
        XCTAssertEqual(RouteChoice.onMacLost(choice: .auto, limitReached: true, openAIReady: true), .textOnly(.macOffAndLimit))
    }
}
