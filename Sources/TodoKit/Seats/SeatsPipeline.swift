import Vapor

// Right half of the pipeline (card 76496935, contracts/seats.yaml 1.8.0): what the orchestrator reports about finished work,
// versions and deployments. The server stores and returns it; it derives nothing from it. Every value is optional and lenient:
// an unreadable one is dropped, the report still lands (a refused report freezes the page).

struct PipelineStation: Content, Equatable {
    var id: String
    var state: String
    var since: String?
    var round: Int?
    var reason: String?
}

struct PipelineStep: Content, Equatable {
    var station: String
    var at: String
    var result: String?
}

struct PipelineRework: Content, Equatable {
    var round: Int
    var from: String?
    var reason: String?
    var at: String?
}

struct PipelineStuck: Content, Equatable {
    var since: String?
    var reason: String
}

struct PipelineJam: Content, Equatable {
    var station: String
    var since: String?
    var reason: String
    var project: String?
    var projectID: String?
}

struct PipelineCard: Content, Equatable {
    var card: String
    var taskID: String?
    var mergedAt: String?
}

struct PipelineVersion: Content, Equatable {
    var version: String?
    var state: String?
    var since: String?
    var cards: [PipelineCard]?
    var moreCards: Int?
}

struct PipelineRelease: Content, Equatable {
    var project: String
    var projectID: String?
    var published: PipelineVersion?
    var pending: PipelineVersion?
    var stuck: PipelineStuck?
}

struct PipelineNext: Content, Equatable {
    var person: String
    var personID: String?
    var text: String?
}

struct PipelineDeployment: Content, Equatable {
    var project: String
    var projectID: String?
    var target: String
    var version: String?
    var since: String?
    var pendingVersion: String?
    var next: PipelineNext?
    var stuck: PipelineStuck?
}

extension SeatsService {
    static let maxReleases = 24, maxDeployments = 24, maxJams = 16, maxReleaseCards = 20, maxTrail = 20
    static let pipelineStations = ["ready", "work", "waiting", "test", "review", "merge", "release", "use"]

    static func pipelineStation(_ value: JSONValue?) -> PipelineStation? {
        guard case .object(let o)? = value,
              let id = try? enumValue(o["id"], ["test", "review", "merge"]),
              let state = try? enumValue(o["state"], ["running", "passed", "failed", "waiting"]) else { return nil }
        return PipelineStation(id: id, state: state, since: try? date(o["since"]), round: try? integer(o["round"], 1...99),
                               reason: try? text(o["reason"], max: 200))
    }

    /// Oldest first; of more than `maxTrail` steps the latest stay.
    static func pipelineTrail(_ value: JSONValue?) -> [PipelineStep]? {
        list(value) { o in
            guard let station = try? enumValue(o["station"], pipelineStations), let at = try? date(o["at"]) else { return nil }
            return PipelineStep(station: station, at: at, result: try? enumValue(o["result"], ["passed", "failed"]))
        }.map { Array($0.suffix(maxTrail)) }
    }

    static func pipelineRework(_ value: JSONValue?) -> PipelineRework? {
        guard case .object(let o)? = value, let round = try? integer(o["round"], 1...99) else { return nil }
        return PipelineRework(round: round, from: try? enumValue(o["from"], ["test", "review"]),
                              reason: try? text(o["reason"], max: 200), at: try? date(o["at"]))
    }

    static func pipelineStuck(_ value: JSONValue?) -> PipelineStuck? {
        guard case .object(let o)? = value, let reason = try? text(o["reason"], max: 200) else { return nil }
        return PipelineStuck(since: try? date(o["since"]), reason: reason)
    }

    static func pipelineJams(_ value: JSONValue?) -> [PipelineJam]? {
        list(value) { o in
            guard let station = try? enumValue(o["station"], pipelineStations), let reason = try? text(o["reason"], max: 200) else { return nil }
            return PipelineJam(station: station, since: try? date(o["since"]), reason: reason,
                               project: try? text(o["project"], max: 120), projectID: try? uuid(o["projectID"]))
        }.map { Array($0.prefix(maxJams)) }
    }

    static func pipelineReleases(_ value: JSONValue?) -> [PipelineRelease]? {
        list(value) { o in
            guard let project = try? text(o["project"], max: 120) else { return nil }
            return PipelineRelease(project: project, projectID: try? uuid(o["projectID"]), published: pipelineVersion(o["published"]),
                                   pending: pipelineVersion(o["pending"]), stuck: pipelineStuck(o["stuck"]))
        }.map { Array($0.prefix(maxReleases)) }
    }

    static func pipelineDeployments(_ value: JSONValue?) -> [PipelineDeployment]? {
        list(value) { o in
            guard let project = try? text(o["project"], max: 120), let target = try? text(o["target"], max: 60) else { return nil }
            var next: PipelineNext?
            if case .object(let n)? = o["next"], let person = try? text(n["person"], max: 60) {
                next = PipelineNext(person: person, personID: try? uuid(n["personID"]), text: try? text(n["text"], max: 120))
            }
            return PipelineDeployment(project: project, projectID: try? uuid(o["projectID"]), target: target,
                                      version: try? text(o["version"], max: 60), since: try? date(o["since"]),
                                      pendingVersion: try? text(o["pendingVersion"], max: 60), next: next, stuck: pipelineStuck(o["stuck"]))
        }.map { Array($0.prefix(maxDeployments)) }
    }

    private static func pipelineVersion(_ value: JSONValue?) -> PipelineVersion? {
        guard case .object(let o)? = value else { return nil }
        let cards = list(o["cards"]) { c -> PipelineCard? in
            guard let card = try? text(c["card"], max: 200) else { return nil }
            return PipelineCard(card: card, taskID: try? uuid(c["taskID"]), mergedAt: try? date(c["mergedAt"]))
        }
        let version = PipelineVersion(version: try? text(o["version"], max: 60), state: try? enumValue(o["state"], ["collecting", "draft", "published"]),
                                      since: try? date(o["since"]), cards: cards.map { Array($0.prefix(maxReleaseCards)) },
                                      moreCards: try? count(o["moreCards"]))
        return version == PipelineVersion() ? nil : version
    }

    /// nil = not reported (or not a list); unreadable items are left out.
    private static func list<T>(_ value: JSONValue?, _ item: ([String: JSONValue]) -> T?) -> [T]? {
        guard case .array(let items)? = value else { return nil }
        return items.compactMap { if case .object(let o) = $0 { return item(o) } else { return nil } }
    }
}
