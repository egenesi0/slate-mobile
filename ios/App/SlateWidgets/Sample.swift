import Foundation

/// What the gallery shows before the app has written anything: a rotation around today, in the phone's language.
enum Sample {
    /// Today at 10:24, with the morning shift running.
    static func moment(_ calendar: Calendar) -> Date {
        let now = Date()
        return calendar.date(bySettingHour: 10, minute: 24, second: 0, of: now) ?? now
    }

    static func snapshot(now: Date, calendar: Calendar) -> Snapshot {
        let today = calendar.startOfDay(for: now)
        var days: [String: [Snapshot.Item]] = [:]
        for offset in -45...45 {
            guard let date = calendar.date(byAdding: .day, value: offset, to: today) else { continue }
            let items = night(before: offset) + shift(on: offset) + (offset == 0 ? extras : [])
            if !items.isEmpty { days[WidgetModel.key(date, calendar)] = items }
        }
        let first = calendar.date(byAdding: .day, value: -45, to: today) ?? today
        let last = calendar.date(byAdding: .day, value: 45, to: today) ?? today
        let names = weekdays(calendar)
        return Snapshot(
            version: 1,
            locale: Locale.current.identifier,
            theme: "system",
            accent: Palette.defaultAccent,
            from: WidgetModel.key(first, calendar),
            to: WidgetModel.key(last, calendar),
            days: days,
            weekdayLetters: names.map { String($0.prefix(1)) },
            weekdays: names,
            text: text
        )
    }

    private enum Turn {
        case morning, late, night
    }

    /// Eight days: two mornings, two nights, two off, a late, one off. Today is the second morning.
    private static func turn(_ offset: Int) -> Turn? {
        switch ((offset + 1) % 8 + 8) % 8 {
        case 0, 1: return .morning
        case 2, 3: return .night
        case 6: return .late
        default: return nil
        }
    }

    private static func shift(on offset: Int) -> [Snapshot.Item] {
        switch turn(offset) {
        case .morning:
            return [Snapshot.Item(kind: .shift, name: word("morning"), color: "#F5B942", start: 360, end: 840, shift: "m", icon: "early", length: 480, paid: 450)]
        case .late:
            return [Snapshot.Item(kind: .shift, name: word("late"), color: "#7CC4A4", start: 840, end: 1320, shift: "l", icon: "afternoon", length: 480, paid: 450)]
        case .night:
            return [Snapshot.Item(kind: .shift, name: word("night"), color: "#B79CFF", start: 1320, end: 1440, shift: "n", icon: "night", length: 480, paid: 450)]
        case nil:
            return []
        }
    }

    /// The end of a night that began the day before.
    private static func night(before offset: Int) -> [Snapshot.Item] {
        guard turn(offset - 1) == .night else { return [] }
        return [Snapshot.Item(kind: .shift, name: word("night"), color: "#B79CFF", start: 0, end: 360, shift: "n", icon: "night", length: 480, continued: true)]
    }

    private static var extras: [Snapshot.Item] {
        [Snapshot.Item(kind: .block, name: word("gym"), color: "#F09AC0", start: 1080, end: 1170)]
    }

    private static func weekdays(_ calendar: Calendar) -> [String] {
        let formatter = DateFormatter()
        formatter.locale = Locale.current
        formatter.calendar = calendar
        let names = (formatter.shortStandaloneWeekdaySymbols ?? []).map { name in
            name.prefix(1).uppercased() + name.dropFirst()
        }
        guard names.count == 7 else { return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] }
        // The formatter starts on Sunday.
        return Array(names[1...]) + [names[0]]
    }

    private static let keys = [
        "now", "today", "tomorrow", "dayOff", "range", "untilLeft", "allDay", "nothing", "until", "days", "more", "off",
        "paidWeek", "paidWeekShort", "others", "sum", "sumOne", "noShifts", "placeOne", "open", "done",
    ]

    private static var text: [String: String] {
        Dictionary(uniqueKeysWithValues: keys.map { ($0, NSLocalizedString("text.\($0)", comment: "")) })
    }

    private static func word(_ key: String) -> String {
        NSLocalizedString("sample.\(key)", comment: "")
    }
}
