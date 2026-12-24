import Foundation

enum WidgetKind: String, CaseIterable {
    case next, today, week, month, hours
}

/// What the widgets show at one moment, worked out from the snapshot (docs/widgets.md).
struct WidgetModel {
    typealias Item = Snapshot.Item

    let snapshot: Snapshot
    let calendar: Calendar
    /// Start of the day.
    let today: Date
    /// Minutes from midnight on the wall clock.
    let minute: Int

    /// Gregorian whatever calendar the phone uses, in the phone's time zone.
    static func phoneCalendar(_ zone: TimeZone = .current) -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        calendar.firstWeekday = 2
        return calendar
    }

    /// nil when there is no snapshot or it does not cover today: the widget then asks to open the app.
    init?(snapshot: Snapshot?, now: Date, calendar: Calendar) {
        guard let snapshot = snapshot else { return nil }
        let key = Self.key(now, calendar)
        guard snapshot.from <= key, key <= snapshot.to else { return nil }
        self.snapshot = snapshot
        self.calendar = calendar
        today = calendar.startOfDay(for: now)
        let time = calendar.dateComponents([.hour, .minute], from: now)
        minute = (time.hour ?? 0) * 60 + (time.minute ?? 0)
    }
}

// MARK: - Days

extension WidgetModel {
    static func key(_ date: Date, _ calendar: Calendar) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    /// The day `offset` days from today.
    func day(_ offset: Int) -> Date {
        calendar.date(byAdding: .day, value: offset, to: today) ?? today
    }

    func items(_ offset: Int) -> [Item] {
        snapshot.days[Self.key(day(offset), calendar)] ?? []
    }

    func number(_ date: Date) -> Int {
        calendar.component(.day, from: date)
    }

    /// Monday is 0.
    func weekday(_ date: Date) -> Int {
        (calendar.component(.weekday, from: date) + 5) % 7
    }

    /// Days from today to this week's Monday: 0 to -6.
    var monday: Int { -weekday(today) }

    /// "Wed 9"
    func dayName(_ date: Date) -> String {
        "\(snapshot.weekdays[weekday(date)]) \(number(date))"
    }

    /// "Today", "Tomorrow" or "Wed 9".
    func dayLabel(_ offset: Int) -> String {
        switch offset {
        case 0: return text("today")
        case 1: return text("tomorrow")
        default: return dayName(day(offset))
        }
    }

    private func daysUntil(_ key: String) -> Int? {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        let components = DateComponents(year: parts[0], month: parts[1], day: parts[2])
        guard let date = calendar.date(from: components) else { return nil }
        // Noon, so a day of 23 or 25 hours does not change the count.
        let from = calendar.date(bySettingHour: 12, minute: 0, second: 0, of: today) ?? today
        let to = calendar.date(bySettingHour: 12, minute: 0, second: 0, of: date) ?? date
        return calendar.dateComponents([.day], from: from, to: to).day
    }
}

// MARK: - Words

extension WidgetModel {
    func text(_ key: String, _ values: [String: String] = [:]) -> String {
        var result = snapshot.text[key] ?? ""
        for (name, value) in values {
            result = result.replacingOccurrences(of: "{\(name)}", with: value)
        }
        return result
    }

    /// "22:00"
    static func clock(_ minute: Int) -> String {
        let m = ((minute % 1440) + 1440) % 1440
        return String(format: "%02d:%02d", m / 60, m % 60)
    }

    /// "3h 36", "3h" or "36 min"
    static func length(_ minutes: Int) -> String {
        if minutes < 60 { return "\(minutes) min" }
        let rest = minutes % 60
        return rest == 0 ? "\(minutes / 60)h" : "\(minutes / 60)h \(rest)"
    }

    /// Decimal hours in the app's language: "37.5", "37,5".
    func decimal(_ minutes: Int) -> String {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: snapshot.locale)
        formatter.numberStyle = .decimal
        formatter.usesGroupingSeparator = false
        formatter.minimumFractionDigits = 0
        formatter.maximumFractionDigits = 1
        formatter.roundingMode = .halfUp
        return formatter.string(from: NSNumber(value: Double(minutes) / 60)) ?? "\(minutes / 60)"
    }

    /// "15h". The letter is the one the month's total uses ("u" in Dutch).
    func hoursText(_ minutes: Int) -> String {
        let parts = text("sumOne").components(separatedBy: "{h}")
        let unit = parts.count == 2 && !parts[1].isEmpty ? parts[1] : "h"
        return decimal(minutes) + unit
    }

    func untilText(_ end: Int) -> String {
        text("until", ["time": Self.clock(end)])
    }

    /// "22:00 to 06:00"
    func rangeText(_ item: Item) -> String {
        text("range", ["start": Self.clock(item.start ?? 0), "end": Self.clock(item.wholeEnd)])
    }

    /// The time beside an item in Today: "06:00 – 14:00", "Until 06:00", "All day".
    func timeText(_ item: Item, short: Bool) -> String {
        guard let span = item.span else { return text("allDay") }
        if item.isContinued { return untilText(span.upperBound) }
        let start = Self.clock(span.lowerBound)
        return short ? start : "\(start) – \(Self.clock(item.wholeEnd))"
    }
}

// MARK: - Next shift

enum NextState {
    /// `end` in minutes of today (more than 1440 after midnight), `done` from 0 to 1.
    case running(item: Snapshot.Item, end: Int, done: Double)
    case upcoming(item: Snapshot.Item, day: String, offset: Int)
    /// `chips` are the day numbers from today, `days` how long until the shift.
    case dayOff(chips: [Int], days: Int, item: Snapshot.Item, day: String)
    case none
}

extension WidgetModel {
    var next: NextState {
        let now = items(0)
        for item in now where item.kind == .shift {
            guard let span = item.span, span.contains(minute) else { continue }
            let end = item.isContinued ? span.upperBound : item.wholeEnd
            let length = max(item.length ?? span.count, 1)
            let passed = item.isContinued ? length - (end - minute) : minute - span.lowerBound
            return .running(item: item, end: end, done: min(max(Double(passed) / Double(length), 0), 1))
        }
        guard let (item, offset) = firstShift() else { return .none }
        if offset >= 2, !now.contains(where: { $0.kind == .shift }) {
            let chips = (0..<min(offset, 4)).map { number(day($0)) }
            return .dayOff(chips: chips, days: offset, item: item, day: dayLabel(offset))
        }
        return .upcoming(item: item, day: dayLabel(offset), offset: offset)
    }

    /// The first shift that starts after now, and in how many days.
    private func firstShift() -> (Item, Int)? {
        let todayKey = Self.key(today, calendar)
        for key in snapshot.days.keys.sorted() where key >= todayKey {
            let found = (snapshot.days[key] ?? []).first { item in
                item.startsHere && (key > todayKey || (item.start ?? 0) > minute)
            }
            if let found = found, let days = daysUntil(key) { return (found, days) }
        }
        return nil
    }

    /// The one line under the name on the Lock Screen: "Until 14:00", "Tomorrow, 22:00".
    var nextLine: String {
        switch next {
        case .running(_, let end, _): return untilText(end)
        case .upcoming(let item, let day, _), .dayOff(_, _, let item, let day): return "\(day), \(Self.clock(item.start ?? 0))"
        case .none: return text("noShifts")
        }
    }
}

// MARK: - Week

struct WeekRow {
    let letter: String
    let number: Int
    let isToday: Bool
    /// Only what has a time: the row is a line of 24 hours.
    let items: [Snapshot.Item]
}

extension WidgetModel {
    var week: [WeekRow] {
        (0..<7).map { index in
            let offset = monday + index
            return WeekRow(
                letter: snapshot.weekdayLetters[index],
                number: number(day(offset)),
                isToday: offset == 0,
                items: items(offset).filter { $0.span != nil }
            )
        }
    }
}

// MARK: - Month

struct MonthState {
    let name: String
    let sum: String
    /// Empty cells before the 1st.
    let lead: Int
    let today: Int
    /// The first shift that starts on each day, from the 1st.
    let days: [Snapshot.Item?]

    var weeks: Int { (lead + days.count + 6) / 7 }
}

extension WidgetModel {
    var month: MonthState {
        let todayNumber = number(today)
        let count = calendar.range(of: .day, in: .month, for: today)?.count ?? 30
        var days: [Item?] = []
        var shifts = 0
        var paid = 0
        for number in 1...count {
            let starting = items(number - todayNumber).filter { $0.startsHere }
            days.append(starting.first)
            shifts += starting.count
            paid += starting.reduce(0) { $0 + ($1.paid ?? 0) }
        }
        let sum = shifts == 1 ? text("sumOne", ["h": decimal(paid)]) : text("sum", ["n": "\(shifts)", "h": decimal(paid)])
        return MonthState(name: monthName, sum: sum, lead: weekday(day(1 - todayNumber)), today: todayNumber, days: days)
    }

    private var monthName: String {
        let locale = Locale(identifier: snapshot.locale)
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.dateFormat = "LLLL"
        let name = formatter.string(from: today)
        return name.prefix(1).uppercased(with: locale) + name.dropFirst()
    }
}

// MARK: - Hours

struct HoursState {
    struct Group {
        let name: String
        let icon: String
        let color: String
        var minutes: Int
    }

    struct Row {
        /// nil on the row that sums the others.
        let group: Group?
        let name: String
        let value: String
    }

    let total: Int
    /// Paid minutes of the shifts already over.
    let done: Int
    /// One per shift definition, the largest first.
    let groups: [Group]
    let rows: [Row]
}

extension WidgetModel {
    var hours: HoursState {
        var order: [String] = []
        var groups: [String: HoursState.Group] = [:]
        var done = 0
        for offset in monday..<(monday + 7) {
            for item in items(offset) where item.startsHere {
                let paid = item.paid ?? 0
                guard paid > 0 else { continue }
                let id = item.shift ?? item.name
                if groups[id] == nil {
                    order.append(id)
                    groups[id] = HoursState.Group(name: item.name, icon: item.icon ?? "", color: item.color, minutes: 0)
                }
                groups[id]?.minutes += paid
                if offset * 1440 + item.wholeEnd <= minute { done += paid }
            }
        }
        // Equal ones stay in the order they come in the week.
        let ids = order.indices.sorted { a, b in
            let first = groups[order[a]]?.minutes ?? 0
            let second = groups[order[b]]?.minutes ?? 0
            return first == second ? a < b : first > second
        }
        let sorted: [HoursState.Group] = ids.compactMap { groups[order[$0]] }
        let total = sorted.reduce(0) { $0 + $1.minutes }

        let shown = sorted.prefix(sorted.count > 2 ? 1 : 2)
        var rows: [HoursState.Row] = shown.map { group in
            HoursState.Row(group: group, name: group.name, value: hoursText(group.minutes))
        }
        if sorted.count > 2 {
            let rest = total - sorted[0].minutes
            rows.append(HoursState.Row(group: nil, name: text("others", ["n": "\(sorted.count - 1)"]), value: hoursText(rest)))
        }
        return HoursState(total: total, done: done, groups: sorted, rows: rows)
    }
}

// MARK: - Spoken

extension WidgetModel {
    /// One sentence or two for VoiceOver, made of the snapshot's words.
    func summary(_ kind: WidgetKind) -> String {
        switch kind {
        case .next: return nextSummary
        case .today: return daySummary(0)
        case .week: return (0..<7).map { daySummary(monday + $0) }.joined(separator: " ")
        case .month: return monthSummary
        case .hours: return hoursSummary
        }
    }

    private var nextSummary: String {
        switch next {
        case .running(let item, let end, _):
            let left = text("untilLeft", ["time": Self.clock(end), "left": Self.length(end - minute)])
            return "\(text("now")): \(item.name). \(left)."
        case .upcoming(let item, let day, _):
            return "\(day): \(item.name), \(rangeText(item))."
        case .dayOff(_, let days, let item, let day):
            return "\(text("dayOff")): \(text("days", ["n": "\(days)"])). \(day): \(item.name), \(rangeText(item))."
        case .none:
            return "\(text("noShifts")). \(text("placeOne"))"
        }
    }

    private func daySummary(_ offset: Int) -> String {
        let list = items(offset).map { item -> String in
            let time = item.span == nil || item.isContinued ? timeText(item, short: false) : rangeText(item)
            return "\(item.name), \(time)"
        }
        let what = list.isEmpty ? text("nothing") : list.joined(separator: "; ")
        return "\(dayName(day(offset))): \(what)."
    }

    private var monthSummary: String {
        let state = month
        let names = items(0).filter { $0.kind == .shift }.map { $0.name }
        let shift = names.isEmpty ? text("dayOff") : names.joined(separator: ", ")
        return "\(state.name): \(state.sum). \(text("today")): \(shift)."
    }

    private var hoursSummary: String {
        let state = hours
        let list = state.groups.map { "\($0.name) \(hoursText($0.minutes))" }.joined(separator: ", ")
        let total = "\(text("paidWeek")): \(hoursText(state.total)), \(hoursText(state.done)) \(text("done"))."
        return list.isEmpty ? total : "\(total) \(list)."
    }
}

// MARK: - Timeline

extension WidgetModel {
    static let maxEntries = 60

    /// The moments a widget is redrawn at. Every start, end and midnight of the next 48 hours always has its place.
    /// A widget that shows the time also moves every 15 minutes for 6 hours, then every hour while there is room.
    static func moments(snapshot: Snapshot?, now: Date, calendar: Calendar, showsTime: Bool) -> [Date] {
        let end = now.addingTimeInterval(48 * 3600)
        let today = calendar.startOfDay(for: now)
        var fixed = Set<Date>()
        for offset in 0...2 {
            guard let day = calendar.date(byAdding: .day, value: offset, to: today) else { continue }
            var minutes: Set<Int> = [0, 1440]
            for item in snapshot?.days[key(day, calendar)] ?? [] {
                if let span = item.span { minutes.formUnion([span.lowerBound, span.upperBound]) }
            }
            for minute in minutes {
                let date = moment(day, minute, calendar)
                if date > now && date <= end { fixed.insert(date) }
            }
        }
        var chosen = Set(fixed.sorted().prefix(maxEntries - 1))
        chosen.insert(now)
        guard showsTime else { return chosen.sorted() }

        // On the quarter hour, so they meet the starts and ends.
        let quarter: TimeInterval = 900
        let first = (now.timeIntervalSinceReferenceDate / quarter).rounded(.down) * quarter
        let quarters = (1...24).map { first + Double($0) * quarter }
        let hours = (7...48).map { first + Double($0) * 3600 }
        for time in quarters + hours where chosen.count < maxEntries {
            let date = Date(timeIntervalSinceReferenceDate: time)
            if date <= end { chosen.insert(date) }
        }
        return chosen.sorted()
    }

    private static func moment(_ day: Date, _ minute: Int, _ calendar: Calendar) -> Date {
        if minute >= 1440 { return calendar.date(byAdding: .day, value: 1, to: day) ?? day.addingTimeInterval(86400) }
        return calendar.date(bySettingHour: minute / 60, minute: minute % 60, second: 0, of: day)
            ?? day.addingTimeInterval(Double(minute) * 60)
    }
}
