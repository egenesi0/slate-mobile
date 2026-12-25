import Foundation

/// Checks on Model.swift with the sample of scripts/widget-sample.ts (Wednesday 2 December 2026, 10:24).
struct Checks {
    let en: Snapshot
    let it: Snapshot
    let ja: Snapshot
    let calendar = WidgetModel.phoneCalendar(TimeZone(identifier: "Europe/Rome")!)
    private(set) var failures = 0

    init(en: Snapshot, it: Snapshot, ja: Snapshot) {
        self.en = en
        self.it = it
        self.ja = ja
    }

    func date(_ year: Int, _ month: Int, _ day: Int, _ hour: Int = 0, _ minute: Int = 0) -> Date {
        calendar.date(from: DateComponents(year: year, month: month, day: day, hour: hour, minute: minute))!
    }

    func model(_ snapshot: Snapshot, _ day: Int, _ hour: Int, _ minute: Int = 0) -> WidgetModel {
        WidgetModel(snapshot: snapshot, now: date(2026, 12, day, hour, minute), calendar: calendar)!
    }

    private mutating func check<T: Equatable>(_ label: String, _ actual: T, _ expected: T) {
        if actual == expected {
            print("ok   \(label)")
        } else {
            failures += 1
            print("FAIL \(label): \(actual) (expected \(expected))")
        }
    }

    private func describe(_ state: NextState) -> String {
        switch state {
        case .running(let item, let end, let done):
            return "running \(item.name) \(WidgetModel.clock(end)) \(Int((done * 100).rounded()))%"
        case .upcoming(let item, let day, _):
            return "upcoming \(day) \(item.name)"
        case .dayOff(let chips, let days, let item, let day):
            return "off \(chips) \(days) \(item.name) \(day)"
        case .none:
            return "none"
        }
    }

    mutating func run() -> Int {
        next()
        lists()
        totals()
        words()
        broken()
        moments()
        return failures
    }

    private mutating func next() {
        check("a shift runs", describe(model(en, 2, 10, 24).next), "running Morning 14:00 55%")
        check("it runs from its first minute", describe(model(en, 2, 6).next), "running Morning 14:00 0%")
        check("it is over at its end", describe(model(en, 2, 14).next), "upcoming Tomorrow Night")
        check("later today", describe(model(en, 3, 9).next), "upcoming Today Night")
        check("a night before midnight", describe(model(en, 3, 23).next), "running Night 06:00 13%")
        check("the same night after midnight", describe(model(en, 4, 2).next), "running Night 06:00 50%")
        check("after a night, still a working day", describe(model(en, 5, 9).next), "upcoming Mon 7 Late")
        check("tomorrow is not a day off", describe(model(en, 6, 9).next), "upcoming Tomorrow Late")
        check("a night that ended this morning", describe(model(en, 13, 9).next), "upcoming Tue 15 Late")

        var gap = en
        gap.days["2026-12-07"] = nil
        check("three days off", describe(model(gap, 6, 9).next), "off [6, 7, 8] 3 Morning Wed 9")
        gap.days = gap.days.filter { $0.key < "2026-12-05" || $0.key > "2026-12-24" }
        check("four chips at most", describe(model(gap, 6, 9).next), "off [6, 7, 8, 9] 19 Morning Fri 25")
        gap.days = [:]
        check("nothing planned", describe(model(gap, 6, 9).next), "none")
        check("line on the Lock Screen", model(en, 2, 15).nextLine, "Tomorrow, 22:00")
    }

    private mutating func lists() {
        let today = model(en, 2, 10, 24)
        check("today's times", today.items(0).map { today.timeText($0, short: false) }, ["06:00 – 14:00", "15:00 – 15:30", "16:00 – 17:30", "18:30 – 19:30"])
        let friday = model(en, 4, 10)
        check("a night on two days", friday.items(0).map { friday.timeText($0, short: false) }, ["Until 06:00", "22:00 – 06:00"])
        check("cut at midnight", friday.items(0).map { [$0.isContinued, $0.goesOn] }, [[true, false], [false, true]])
        let thursday = model(en, 3, 10)
        check("all day", thursday.timeText(thursday.items(0)[1], short: true), "All day")

        check("week from Monday", today.week.map { $0.number }, [30, 1, 2, 3, 4, 5, 6])
        check("today in the week", today.week.map { $0.isToday }, [false, false, true, false, false, false, false])
        check("Sunday is the last day", model(en, 6, 10).week.map { $0.number }, [30, 1, 2, 3, 4, 5, 6])
        check("Sunday is empty", today.week[6].items.count, 0)
        check("a day off says so", today.week[6].note, "Off")
        check("a day with a time has its line", today.week[2].note, nil)
        var birthday = en
        birthday.days["2026-12-06"] = birthday.days["2026-12-03"]?.filter { $0.span == nil }
        let party = WidgetModel(snapshot: birthday, now: date(2026, 12, 2, 10), calendar: calendar)
        check("an all-day event is named", party?.week[6].note, birthday.days["2026-12-06"]?.first?.name)
    }

    private mutating func totals() {
        let month = model(en, 2, 10, 24).month
        check("month", [month.name, month.sum], ["December", "22 shifts, 165h"])
        check("month grid", [month.lead, month.days.count, month.weeks, month.today], [1, 31, 5, 2])
        check("first shift of a day", month.days[3]?.name, "Night")
        check("a night's end is no shift", month.days[12]?.name, nil)
        check("four weeks", weeks(2027, 2), 4)
        check("six weeks", weeks(2027, 5), 6)

        let hours = model(en, 2, 10, 24).hours
        check("hours of the week", [hours.total, hours.done], [2250, 900])
        check("groups, largest first", hours.groups.map { $0.name }, ["Morning", "Night", "Late"])
        check("rows", hours.rows.map { "\($0.name) \($0.value)" }, ["Morning 15h", "2 others 22.5h"])
        check("a night counts when it ends", [model(en, 4, 5, 59).hours.done, model(en, 4, 6).hours.done], [1350, 1800])
        check("no hours", model(en, 2, 10).decimal(0), "0")
    }

    private func weeks(_ year: Int, _ month: Int) -> Int {
        WidgetModel(snapshot: en, now: date(year, month, 10), calendar: calendar)!.month.weeks
    }

    private mutating func words() {
        let italian = model(it, 2, 10, 24)
        check("decimals in Italian", italian.hoursText(2250), "37,5h")
        check("month in Italian", italian.month.name, "Dicembre")
        check("until in Japanese", model(ja, 2, 10).nextLine, "14:00まで")
        check("month in Japanese", model(ja, 2, 10).month.name, "12月")
        check("one decimal, half up", [15, 435, 20].map { model(en, 2, 10).decimal($0) }, ["0.3", "7.3", "0.3"])
        check("spoken", model(en, 2, 10, 24).summary(.next), "Now: Morning. Until 14:00.")
        for kind in WidgetKind.allCases {
            let all = [en, it, ja].map { model($0, 2, 10, 24).summary(kind) }
            check("no placeholder is spoken (\(kind.rawValue))", all.contains { $0.contains("{") || $0.isEmpty }, false)
        }
    }

    private mutating func broken() {
        check("not JSON", Snapshot.decode("{\"v\":1,") == nil, true)
        check("empty", Snapshot.decode("") == nil, true)
        check("another version", Snapshot.decode("{\"v\":2}") == nil, true)
        check("no snapshot", WidgetModel(snapshot: nil, now: Date(), calendar: calendar) == nil, true)
        check("after the last day", WidgetModel(snapshot: en, now: date(2027, 7, 1), calendar: calendar) == nil, true)
        check("on the last day", WidgetModel(snapshot: en, now: date(2027, 6, 30, 23, 59), calendar: calendar) == nil, false)

        // Values that make no sense still give every widget something to show.
        var odd = en
        odd.text = [:]
        odd.locale = "?"
        odd.days["2026-12-02"] = [
            Snapshot.Item(kind: .shift, name: "", color: "red", start: 900, end: 100, length: 0),
            Snapshot.Item(kind: .shift, name: "x", color: "", start: -50, end: 5000, length: 0, paid: -5),
            Snapshot.Item(kind: .event, name: "y", color: "#12")
        ]
        for kind in WidgetKind.allCases {
            check("odd values (\(kind.rawValue))", model(odd, 2, 10).summary(kind).isEmpty, false)
        }
    }

    private mutating func moments() {
        let now = date(2026, 12, 2, 10, 24)
        let all = WidgetModel.moments(snapshot: en, now: now, calendar: calendar, showsTime: true)
        check("starts now", all.first, now)
        check("sorted and unique", all, Array(Set(all)).sorted())
        check("at most 60", all.count <= 60, true)
        check("next quarter hour", all[1], date(2026, 12, 2, 10, 30))
        let edges = [date(2026, 12, 2, 14), date(2026, 12, 2, 15, 30), date(2026, 12, 3), date(2026, 12, 3, 22), date(2026, 12, 4), date(2026, 12, 4, 6)]
        check("every start, end and midnight", edges.allSatisfy { all.contains($0) }, true)
        check("within 48 hours", all.last! <= now.addingTimeInterval(48 * 3600), true)

        let calm = WidgetModel.moments(snapshot: en, now: now, calendar: calendar, showsTime: false)
        check("without the clock, only starts and ends", calm.count, 12)
        check("no snapshot, only midnights", WidgetModel.moments(snapshot: nil, now: now, calendar: calendar, showsTime: false).count, 3)

        var busy = en
        busy.days["2026-12-02"] = (0..<200).map { index in
            Snapshot.Item(kind: .block, name: "b", color: "#A6A6AB", start: index * 7, end: index * 7 + 5)
        }
        check("a very full day", WidgetModel.moments(snapshot: busy, now: now, calendar: calendar, showsTime: true).count, 60)
        // The clocks go back on 25 October 2026 in Rome.
        let autumn = date(2026, 10, 24, 12)
        let long = WidgetModel.moments(snapshot: nil, now: autumn, calendar: calendar, showsTime: false)
        check("a day of 25 hours", long, [autumn, date(2026, 10, 25), date(2026, 10, 26)])
    }
}
