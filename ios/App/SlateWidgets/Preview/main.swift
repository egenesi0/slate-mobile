// Draws every widget to PNG files on a Mac and checks the logic, without a phone.
// Not part of the app: .github/workflows/ios-build.yml compiles and runs it.
//
//   preview <fixtures folder> <fonts folder> <output folder>

import AppKit
import CoreText
import ImageIO
import SwiftUI
import UniformTypeIdentifiers

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

func fixture(_ language: String, in folder: URL) -> Snapshot {
    let file = folder.appendingPathComponent("widget-snapshot-\(language).json")
    guard let json = try? String(contentsOf: file, encoding: .utf8), let snapshot = Snapshot.decode(json) else {
        fail("cannot read \(file.path)")
    }
    return snapshot
}

@MainActor
struct Gallery {
    let output: URL
    let checks: Checks
    var count = 0

    private let grey = RGB("#8a8f98").color
    private let wall = RGB("#33415f").color

    init(output: URL, checks: Checks) {
        self.output = output
        self.checks = checks
    }

    private func save(_ view: some View, as name: String) {
        let renderer = ImageRenderer(content: view)
        renderer.scale = 2
        let file = output.appendingPathComponent(name + ".png")
        guard let image = renderer.cgImage,
              let target = CGImageDestinationCreateWithURL(file as CFURL, UTType.png.identifier as CFString, 1, nil) else {
            fail("cannot draw \(name)")
        }
        CGImageDestinationAddImage(target, image, nil)
        if !CGImageDestinationFinalize(target) { fail("cannot write \(file.path)") }
    }

    /// One widget on a neutral ground.
    mutating func draw(
        _ name: String, _ kind: WidgetKind, _ snapshot: Snapshot?, _ now: Date,
        _ width: CGFloat, _ height: CGFloat, _ look: Look = .dark
    ) {
        let model = WidgetModel(snapshot: snapshot, now: now, calendar: checks.calendar)
        let palette = Palette(look, accent: snapshot?.accent)
        let size = CGSize(width: width, height: height)
        let content = WidgetContent(kind: kind, place: .home, model: model, open: snapshot?.text["open"] ?? "Open Slate", size: size, palette: palette)
        let view = content
            .background(WidgetContent.ground(kind, model, palette))
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .padding(16)
            .background(grey)
        save(view, as: "\(kind.rawValue)-\(name)")
        count += 1
    }

    mutating func lock(_ name: String, _ kind: WidgetKind, _ place: WidgetPlace, _ snapshot: Snapshot?, _ now: Date, _ width: CGFloat, _ height: CGFloat) {
        let model = WidgetModel(snapshot: snapshot, now: now, calendar: checks.calendar)
        let size = CGSize(width: width, height: height)
        let content = WidgetContent(kind: kind, place: place, model: model, open: snapshot?.text["open"] ?? "Open Slate", size: size, palette: Palette(.tinted))
        save(content.padding(20).background(wall), as: "lock-\(kind.rawValue)-\(name)")
        count += 1
    }

    mutating func drawAll() {
        next()
        today()
        week()
        month()
        hours()
        lockScreen()
    }

    private func at(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Date {
        checks.date(2026, 12, day, hour, minute)
    }

    private var now: Date { at(2, 10, 24) }

    /// Four days off from Saturday 5.
    private var free: Snapshot {
        var snapshot = checks.en
        for day in ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"] { snapshot.days[day] = nil }
        return snapshot
    }

    private var empty: Snapshot {
        var snapshot = checks.en
        snapshot.days = [:]
        return snapshot
    }

    private func renamed(_ snapshot: Snapshot, _ name: String) -> Snapshot {
        var copy = snapshot
        copy.days = snapshot.days.mapValues { items in
            items.map { item in
                var item = item
                item.name = name
                return item
            }
        }
        return copy
    }

    private mutating func next() {
        let en = checks.en
        for look in [Look.dark, .light, .tinted] {
            draw("running-\(look)", .next, en, now, 170, 170, look)
            draw("upcoming-\(look)", .next, en, at(2, 15), 170, 170, look)
            draw("off-\(look)", .next, free, at(5, 9), 170, 170, look)
            draw("none-\(look)", .next, empty, now, 170, 170, look)
        }
        draw("night-after-midnight", .next, en, at(4, 2), 170, 170)
        draw("open", .next, nil, now, 170, 170)
        draw("open-old", .next, en, checks.date(2027, 8, 1), 170, 170)
        let long = renamed(checks.it, "Reperibilità notturna")
        var longFree = long
        longFree.days = longFree.days.filter { $0.key > "2026-12-08" }
        for side in [CGFloat(141), 148, 158, 165, 170] {
            let size = Int(side)
            draw("running-\(size)", .next, en, now, side, side)
            draw("off-\(size)", .next, free, at(5, 9), side, side)
            draw("long-running-\(size)", .next, long, now, side, side)
            draw("long-upcoming-\(size)", .next, long, at(2, 15), side, side)
            draw("long-off-\(size)", .next, longFree, at(5, 9), side, side)
            draw("none-it-\(size)", .next, { var s = checks.it; s.days = [:]; return s }(), now, side, side)
        }
        draw("running-ja", .next, renamed(checks.ja, "早番"), now, 170, 170)
        draw("upcoming-ja", .next, renamed(checks.ja, "夜勤"), at(2, 15), 141, 141)
        draw("one-word", .next, renamed(en, "Bereitschaftsdienstvertretung"), now, 148, 148)
    }

    private mutating func today() {
        let en = checks.en
        var full = en
        full.days["2026-12-02"]?.append(Snapshot.Item(kind: .block, name: "Dinner", color: "#B79CFF", start: 1200, end: 1320))
        full.days["2026-12-02"]?.append(Snapshot.Item(kind: .event, name: "Anna’s birthday", color: "#7AB4E6"))
        for look in [Look.dark, .light, .tinted] {
            draw("\(look)", .today, en, now, 364, 170, look)
        }
        draw("full", .today, full, now, 364, 170)
        draw("after-night", .today, en, at(5, 9), 364, 170)
        draw("night-starts", .today, en, at(3, 23), 364, 170)
        draw("day-off", .today, en, at(24, 9), 364, 170)
        draw("day-off-it", .today, checks.it, at(24, 9), 364, 170)
        draw("open", .today, nil, now, 364, 170)
        let long = renamed(checks.it, "Reperibilità notturna in ospedale")
        for (width, height) in [(CGFloat(292), CGFloat(141)), (321, 148), (338, 158), (364, 170), (379, 180)] {
            draw("\(Int(width))", .today, en, now, width, height)
            draw("full-\(Int(width))", .today, full, at(2, 23, 55), width, height)
            draw("long-\(Int(width))", .today, long, at(4, 0, 5), width, height)
        }
        draw("ja", .today, checks.ja, at(3, 10), 292, 141)
    }

    private mutating func week() {
        let en = checks.en
        for look in [Look.dark, .light, .tinted] {
            draw("\(look)", .week, en, now, 364, 170, look)
        }
        draw("sunday", .week, en, at(6, 9), 364, 170)
        draw("empty", .week, empty, now, 364, 170)
        draw("open", .week, nil, now, 364, 170)
        for (width, height) in [(CGFloat(292), CGFloat(141)), (321, 148), (338, 158), (379, 180)] {
            draw("\(Int(width))", .week, en, now, width, height)
        }
        draw("ja", .week, checks.ja, now, 292, 141)
    }

    private mutating func month() {
        let en = checks.en
        for look in [Look.dark, .light, .tinted] {
            draw("\(look)", .month, en, now, 364, 382, look)
        }
        // May 2027 has six weeks, February four: the days of December, moved.
        var six = en
        var four = en
        for (key, items) in en.days {
            let day = String(key.suffix(3))
            guard key.hasPrefix("2026-12") else { continue }
            six.days["2027-05" + day] = items
            four.days["2027-02" + day] = items
        }
        for (width, height) in [(CGFloat(292), CGFloat(311)), (321, 324), (338, 354), (364, 382)] {
            draw("\(Int(width))", .month, en, now, width, height)
            draw("six-weeks-\(Int(width))", .month, six, checks.date(2027, 5, 24, 9), width, height)
        }
        draw("four-weeks", .month, four, checks.date(2027, 2, 9, 9), 364, 382)
        draw("it", .month, checks.it, now, 292, 311)
        draw("ja", .month, checks.ja, now, 364, 382)
        draw("open", .month, nil, now, 364, 382)
    }

    private mutating func hours() {
        let en = checks.en
        var two = en
        two.days["2026-11-30"] = nil
        var much = renamed(checks.it, "Reperibilità notturna")
        much.days["2026-12-02"]?[0].paid = 6450
        for look in [Look.dark, .light, .tinted] {
            draw("\(look)", .hours, en, now, 170, 170, look)
        }
        draw("two", .hours, two, now, 170, 170)
        draw("zero", .hours, empty, now, 170, 170)
        draw("open", .hours, nil, now, 170, 170)
        for side in [CGFloat(141), 148, 158, 170] {
            draw("\(Int(side))", .hours, en, now, side, side)
            draw("much-\(Int(side))", .hours, much, now, side, side)
        }
        draw("ja", .hours, checks.ja, now, 148, 148)
    }

    private mutating func lockScreen() {
        let en = checks.en
        let rectangles: [(String, Snapshot?, Date)] = [
            ("running", en, now), ("upcoming", en, at(2, 15)), ("off", free, at(5, 9)),
            ("none", empty, now), ("open", nil, now), ("long", renamed(checks.it, "Reperibilità notturna"), now)
        ]
        for (name, snapshot, date) in rectangles {
            lock("rectangle-\(name)", .next, .lockRectangle, snapshot, date, 160, 72)
            lock("circle-\(name)", .next, .lockCircle, snapshot, date, 72, 72)
        }
        lock("rectangle-small", .next, .lockRectangle, en, now, 141, 58)
        lock("circle-small", .next, .lockCircle, en, now, 58, 58)
        lock("circle", .hours, .lockCircle, en, now, 72, 72)
        lock("circle-half", .hours, .lockCircle, en, at(4, 1), 72, 72)
        lock("circle-zero", .hours, .lockCircle, empty, now, 72, 72)
        lock("circle-open", .hours, .lockCircle, nil, now, 72, 72)
    }
}

let arguments = CommandLine.arguments
guard arguments.count == 4 else { fail("usage: preview <fixtures> <fonts> <output>") }
let fixtures = URL(fileURLWithPath: arguments[1], isDirectory: true)
let fonts = URL(fileURLWithPath: arguments[2], isDirectory: true)
let output = URL(fileURLWithPath: arguments[3], isDirectory: true)

for name in ["Syne-Bold", "Syne-ExtraBold"] {
    let file = fonts.appendingPathComponent(name + ".ttf")
    if !CTFontManagerRegisterFontsForURL(file as CFURL, .process, nil) { fail("cannot register \(file.path)") }
    if NSFont(name: name, size: 12) == nil { fail("\(name) is not the font's PostScript name") }
}
do {
    try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
} catch {
    fail("cannot create \(output.path): \(error)")
}

var checks = Checks(en: fixture("en", in: fixtures), it: fixture("it", in: fixtures), ja: fixture("ja", in: fixtures))
let failures = checks.run()

// Top level code runs on the main thread.
MainActor.assumeIsolated {
    _ = NSApplication.shared
    var gallery = Gallery(output: output, checks: checks)
    gallery.drawAll()
    print("\(gallery.count) previews in \(output.path)")
}

if failures > 0 { fail("\(failures) check(s) failed") }
print("All checks passed.")
