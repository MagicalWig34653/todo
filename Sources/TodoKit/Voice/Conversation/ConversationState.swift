import Foundation

// Conversation states Z0 to Z11 of T2 (concept docs/telefon-t2/KONZEPT.md at Apple repo 4b6854e, 1.2 and 1.3; card 47829A7A).
// The server keeps the state of every conversation; the apps show it (wording and symbols are theirs, concept 3.2).
// "Zurück in den Zustand davor" (Z7, Z10) is resolved with the state stored before the disturbance (`resume`).

enum ConversationState: String, Codable, CaseIterable, Sendable {
    case z0 = "Z0", z1 = "Z1", z2 = "Z2", z3 = "Z3", z4 = "Z4", z5 = "Z5"
    case z6 = "Z6", z7 = "Z7", z8 = "Z8", z9 = "Z9", z10 = "Z10", z11 = "Z11"

    enum Event: String, Sendable {
        case start, routeChosen, noRoute, connectTimeout
        case speechPause, answerPending, answerReady, handledImmediately
        case bargeIn, voiceStopped, personSpeaks, waitTimeout, answerDone, answerDoneQueued
        case macLost, routeAccepted, routeDeclined, limitReachedNoRoute
        case silence, networkLost, networkBack, networkGone
        case end, reset
    }

    /// The brain's voice is audible (Z3 immediate answer, Z5 full answer): only here does speech of the person stop it.
    var isSpeaking: Bool { self == .z3 || self == .z5 }
    /// Text only (Z8) or ended (Z11).
    var isEnded: Bool { self == .z8 || self == .z11 }
    /// "Läuft" of the disturbance diagram: Z2, Z4, Z5 (and Z3, Z6, which last a moment).
    var isRunning: Bool { [.z2, .z3, .z4, .z5, .z6].contains(self) }

    func next(_ e: Event) -> ConversationState? {
        if e == .end { return [.z0, .z8, .z11].contains(self) ? nil : .z11 }
        if isRunning {
            switch e {
            case .macLost: return .z7
            case .networkLost: return .z10
            case .limitReachedNoRoute: return .z8
            default: break
            }
        }
        switch (self, e) {
        case (.z0, .start): return .z1
        case (.z1, .routeChosen): return .z2
        case (.z1, .noRoute), (.z1, .connectTimeout): return .z0
        case (.z2, .speechPause): return .z3
        case (.z2, .silence): return .z9
        case (.z3, .answerPending): return .z4
        case (.z3, .answerReady), (.z4, .answerReady): return .z5
        // A queued answer of an earlier question arrives while listening (concept 1.4 "Reihenfolge").
        case (.z2, .answerReady): return .z5
        case (.z3, .handledImmediately): return .z2
        case (.z3, .bargeIn), (.z5, .bargeIn): return .z6
        case (.z4, .personSpeaks), (.z4, .waitTimeout): return .z2
        case (.z5, .answerDone): return .z2
        case (.z5, .answerDoneQueued): return .z5
        case (.z6, .voiceStopped): return .z2
        case (.z7, .routeDeclined), (.z7, .limitReachedNoRoute): return .z8
        case (.z9, .personSpeaks): return .z2
        case (.z9, .silence): return .z11
        case (.z10, .networkGone): return .z11
        case (.z8, .reset), (.z11, .reset): return .z0
        default: return nil
        }
    }

    /// Z7 after "Ja" and Z10 after reconnecting return to the state before the disturbance.
    func resume(_ e: Event, before: ConversationState) -> ConversationState? {
        switch (self, e) {
        case (.z7, .routeAccepted), (.z10, .networkBack): return before.isRunning ? before : .z2
        default: return nil
        }
    }
}
