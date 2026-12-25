import Foundation

/// What the app last wrote for the widgets. The format is in docs/widgets.md,
/// the writer in src/widgets/snapshot.ts.
struct Snapshot: Codable, Equatable {
    struct Accent: Codable, Equatable {
        var dark: String
        var light: String
    }

    struct Item: Codable, Equatable {
        enum Kind: String, Codable {
            case shift = "s"
            case block = "b"
            case event = "e"
        }

        var kind: Kind
        var name: String
        var color: String
        /// Minutes from midnight on this day. Missing on an all-day event.
        var start: Int?
        var end: Int?
        /// Shifts only: definition, icon, whole length in minutes.
        var shift: String?
        var icon: String?
        var length: Int?
        /// Paid minutes, on the day the shift starts.
        var paid: Int?
        /// The shift began the day before.
        var continued: Bool?

        enum CodingKeys: String, CodingKey {
            case kind = "k"
            case name = "n"
            case color = "c"
            case start = "a"
            case end = "b"
            case shift = "id"
            case icon = "ic"
            case length = "t"
            case paid = "p"
            case continued = "cont"
        }
    }

    var version: Int
    var locale: String
    /// "dark", "light" or "system".
    var theme: String
    var accent: Accent
    /// First and last day covered, yyyy-MM-dd.
    var from: String
    var to: String
    var days: [String: [Item]]
    /// Monday first.
    var weekdayLetters: [String]
    var weekdays: [String]
    var text: [String: String]

    enum CodingKeys: String, CodingKey {
        case version = "v"
        case locale, theme, accent, from, to, days, weekdayLetters, weekdays, text
    }
}

extension Snapshot {
    /// AltStore gives the group a name of its own and lists it in Info.plist.
    static let group: String = {
        let base = "group.com.egenesio.slate"
        let renamed = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String]
        return renamed?.first { $0 == base || $0.hasPrefix(base + ".") } ?? base
    }()
    static let key = "snapshot"

    /// nil when the text is not a snapshot this version can read.
    static func decode(_ json: String) -> Snapshot? {
        guard let snapshot = try? JSONDecoder().decode(Snapshot.self, from: Data(json.utf8)) else { return nil }
        guard snapshot.version == 1, snapshot.weekdays.count == 7, snapshot.weekdayLetters.count == 7 else { return nil }
        return snapshot
    }

    static func load() -> Snapshot? {
        guard let json = UserDefaults(suiteName: group)?.string(forKey: key) else { return nil }
        return decode(json)
    }
}

extension Snapshot.Item {
    /// The part of the day it takes, or nil when it lasts the whole day.
    var span: Range<Int>? {
        guard let start = start, let end = end else { return nil }
        let from = min(max(start, 0), 1440)
        let to = min(max(end, 0), 1440)
        return from < to ? from..<to : nil
    }

    var isContinued: Bool { continued == true }
    var startsHere: Bool { kind == .shift && !isContinued }

    /// When a shift that starts on this day ends, in minutes from this day's midnight (more than 1440 after a night).
    var wholeEnd: Int {
        guard let start = start else { return 1440 }
        if startsHere, let length = length { return start + length }
        return end ?? start
    }

    /// The shift goes on after midnight.
    var goesOn: Bool { startsHere && wholeEnd > 1440 }
}
