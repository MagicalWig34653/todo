import Foundation

/// Card 8D7100AF: uploading, deleting and spending are never decided by a swipe. The server cannot know what "Ja" sets off,
/// so it reads the words of the question and errs on the side of a tap. Both apps follow the flag, neither has its own list.
enum TapOnlyRule {
    private static let pattern = [
        // delete
        "l(ö|oe)sch", "entfern", "verwerf", "\\bdelet", "\\bremov", "\\bdrop\\b", "\\bwipe", "\\bpurg",
        // upload and publish
        "hochlad", "hochgeladen", "\\bupload", "\\bdeploy", "ver(ö|oe)ffentlich", "\\bpublish", "\\brelease", "ausroll", "live ?schalt",
        "\\bpush(en)?\\b", "testflight", "app ?store",
        // costs
        "kosten", "bezahl", "\\bkauf", "gekauft", "abonn", "geb(ü|ue)hr", "\\bcost", "\\bpay(ment)?\\b", "\\bpaid\\b", "purchas", "\\bbuy\\b", "€", "\\$ ?[0-9]", "\\b(eur|usd|chf)\\b",
    ].joined(separator: "|")

    static func applies(to texts: [String]) -> Bool {
        texts.joined(separator: "\n").range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
    }
}
