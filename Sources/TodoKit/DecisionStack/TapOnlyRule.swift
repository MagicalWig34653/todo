import Foundation

/// Card 8D7100AF: uploading, deleting and spending are never decided by a swipe. The server cannot know what "Ja" sets off,
/// so a swipe needs the asking agent's explicit `harmless` mark; the words of the question stay as a veto against a wrong
/// mark. Both apps follow the flag, neither has its own list.
enum TapOnlyRule {
    private static let pattern = [
        // delete
        "l(ö|oe)sch", "entfern", "(ü|ue)berschr(ei|ie)b", "verwerf", "\\bdelet", "\\bremov", "\\bdrop\\b", "\\bwipe", "\\bpurg",
        // upload and publish
        "hochlad", "hochgeladen", "hochzulad", "\\bupload", "\\bdeploy", "ver(ö|oe)ffentlich", "\\bpublish", "\\brelease", "ausroll", "live ?schalt",
        "\\bpush(en)?\\b", "testflight", "app ?store",
        // costs
        "kosten", "kostet", "\\babos?\\b", "bezahl", "\\bkauf", "gekauft", "abonn", "geb(ü|ue)hr", "\\bcost", "\\bpay(ment)?\\b", "\\bpaid\\b", "purchas", "\\bbuy\\b", "€", "\\$ ?[0-9]", "\\b(eur|usd|chf)\\b",
    ].joined(separator: "|")

    static func tapOnly(harmless: Bool?, texts: [String]) -> Bool { harmless != true || applies(to: texts) }

    static func applies(to texts: [String]) -> Bool {
        texts.joined(separator: "\n").range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
    }
}
