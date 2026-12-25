import SwiftUI
import WidgetKit

@main
struct SlateWidgetBundle: WidgetBundle {
    var body: some Widget {
        NextShiftWidget()
        TodayWidget()
        WeekWidget()
        MonthWidget()
        HoursWidget()
    }
}

struct NextShiftWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetKind.next.rawValue, provider: SlateProvider(kind: .next)) { entry in
            SlateWidgetView(kind: .next, entry: entry)
        }
        .configurationDisplayName("next.name")
        .description("next.hint")
        .supportedFamilies([.systemSmall, .accessoryRectangular, .accessoryCircular, .accessoryInline])
        .contentMarginsDisabled()
    }
}

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetKind.today.rawValue, provider: SlateProvider(kind: .today)) { entry in
            SlateWidgetView(kind: .today, entry: entry)
        }
        .configurationDisplayName("today.name")
        .description("today.hint")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
}

struct WeekWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetKind.week.rawValue, provider: SlateProvider(kind: .week)) { entry in
            SlateWidgetView(kind: .week, entry: entry)
        }
        .configurationDisplayName("week.name")
        .description("week.hint")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
}

struct MonthWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetKind.month.rawValue, provider: SlateProvider(kind: .month)) { entry in
            SlateWidgetView(kind: .month, entry: entry)
        }
        .configurationDisplayName("month.name")
        .description("month.hint")
        .supportedFamilies([.systemLarge])
        .contentMarginsDisabled()
    }
}

struct HoursWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetKind.hours.rawValue, provider: SlateProvider(kind: .hours)) { entry in
            SlateWidgetView(kind: .hours, entry: entry)
        }
        .configurationDisplayName("hours.name")
        .description("hours.hint")
        .supportedFamilies([.systemSmall, .accessoryCircular])
        .contentMarginsDisabled()
    }
}

// MARK: - Timeline

struct SlateEntry: TimelineEntry {
    let date: Date
    let snapshot: Snapshot?
}

struct SlateProvider: TimelineProvider {
    let kind: WidgetKind

    /// Month and Hours change only when a day or a shift ends.
    private var showsTime: Bool { kind != .month && kind != .hours }

    func placeholder(in context: Context) -> SlateEntry {
        sample()
    }

    func getSnapshot(in context: Context, completion: @escaping (SlateEntry) -> Void) {
        let snapshot = Snapshot.load()
        if snapshot == nil && context.isPreview {
            completion(sample())
        } else {
            completion(SlateEntry(date: Date(), snapshot: snapshot))
        }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SlateEntry>) -> Void) {
        let now = Date()
        let snapshot = Snapshot.load()
        let dates = WidgetModel.moments(
            snapshot: snapshot,
            now: now,
            calendar: WidgetModel.phoneCalendar(),
            showsTime: showsTime
        )
        let entries = dates.map { SlateEntry(date: $0, snapshot: snapshot) }
        completion(Timeline(entries: entries, policy: .after(min(dates.last ?? now, now.addingTimeInterval(6 * 3600)))))
    }

    private func sample() -> SlateEntry {
        let calendar = WidgetModel.phoneCalendar()
        let now = Sample.moment(calendar)
        return SlateEntry(date: now, snapshot: Sample.snapshot(now: now, calendar: calendar))
    }
}

// MARK: - View

struct SlateWidgetView: View {
    let kind: WidgetKind
    let entry: SlateEntry

    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    @Environment(\.showsWidgetContainerBackground) private var hasGround
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let model = WidgetModel(snapshot: entry.snapshot, now: entry.date, calendar: WidgetModel.phoneCalendar())
        let palette = Palette(look, accent: entry.snapshot?.accent)
        content(model, palette)
            .containerBackground(for: .widget) {
                if isLock {
                    Color.clear
                } else {
                    WidgetContent.ground(kind, model, palette)
                }
            }
    }

    @ViewBuilder
    private func content(_ model: WidgetModel?, _ palette: Palette) -> some View {
        if family == .accessoryInline {
            inline(model)
        } else {
            GeometryReader { box in
                WidgetContent(kind: kind, place: place, model: model, open: open, size: box.size, palette: palette)
            }
        }
    }

    /// Only text and a symbol are drawn beside the date.
    @ViewBuilder
    private func inline(_ model: WidgetModel?) -> some View {
        if let model = model {
            Label {
                Text(model.nextLine)
            } icon: {
                Image(systemName: symbol(model))
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(model.summary(.next)))
        } else {
            Text(open)
        }
    }

    private func symbol(_ model: WidgetModel) -> String {
        switch model.next {
        case .running(let item, _, _), .upcoming(let item, _, _), .dayOff(_, _, let item, _):
            return Icons.symbol(item.icon ?? "")
        case .none:
            return "plus"
        }
    }

    /// The app's words, or the phone's language before the app has run.
    private var open: String {
        entry.snapshot?.text["open"] ?? NSLocalizedString("open", comment: "")
    }

    private var isLock: Bool {
        family == .accessoryInline || place != .home
    }

    private var place: WidgetPlace {
        switch family {
        case .accessoryRectangular: return .lockRectangle
        case .accessoryCircular: return .lockCircle
        default: return .home
        }
    }

    private var look: Look {
        guard mode == .fullColor else { return .tinted }
        // Without its ground (StandBy) a widget sits on black.
        guard hasGround else { return .dark }
        switch entry.snapshot?.theme {
        case "dark": return .dark
        case "light": return .light
        default: return scheme == .dark ? .dark : .light
        }
    }
}
