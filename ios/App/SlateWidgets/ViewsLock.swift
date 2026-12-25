import SwiftUI
#if os(iOS)
import WidgetKit
#endif

/// Opaque greys: the phone turns them into its own material on the Lock Screen.
private enum LockColor {
    static let text = Color.white
    static let mid = RGB("#d0d0d0").color
    static let track = RGB("#7d7d7d").color
}

/// Next shift under the clock: name, time, and how much is done.
struct LockRectangle: View {
    let model: WidgetModel

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                Icon(name: icon, size: 18, color: LockColor.text)
                Plain(title, 17, .bold, LockColor.text)
            }
            Plain(line, 14, .medium, LockColor.mid)
            GeometryReader { box in
                ZStack(alignment: .leading) {
                    Capsule().fill(LockColor.track)
                    if let done = done {
                        Capsule()
                            .fill(LockColor.text)
                            .frame(width: max(box.size.width * CGFloat(done), 10))
                    }
                }
            }
            .frame(height: 10)
            .padding(.top, 3)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    private var icon: String {
        switch model.next {
        case .running(let item, _, _), .upcoming(let item, _, _), .dayOff(_, _, let item, _): return item.icon ?? ""
        case .none: return "plus"
        }
    }

    private var title: String {
        switch model.next {
        case .running(let item, _, _), .upcoming(let item, _, _), .dayOff(_, _, let item, _): return item.name
        case .none: return model.text("noShifts")
        }
    }

    private var line: String {
        if case .none = model.next { return model.text("placeOne") }
        return model.nextLine
    }

    private var done: Double? {
        if case .running(_, _, let done) = model.next { return done }
        return nil
    }
}

/// Next shift (icon and time) or Hours (paid hours already done) in a ring.
struct LockCircle: View {
    let kind: WidgetKind
    let model: WidgetModel
    let size: CGFloat

    private var scale: CGFloat { size / 72 }

    var body: some View {
        ZStack {
            disc
            Circle()
                .stroke(LockColor.track, lineWidth: 5 * scale)
                .padding(4 * scale)
            if let part = part {
                Circle()
                    .trim(from: 0, to: CGFloat(part))
                    .stroke(LockColor.text, style: StrokeStyle(lineWidth: 5 * scale, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .padding(4 * scale)
            }
            label
                .minimumScaleFactor(0.6)
                .frame(width: 50 * scale)
        }
        .frame(width: size, height: size)
    }

    @ViewBuilder
    private var disc: some View {
        #if os(iOS)
        AccessoryWidgetBackground().clipShape(Circle())
        #else
        Circle().fill(RGB("#26314a").color)
        #endif
    }

    @ViewBuilder
    private var label: some View {
        if kind == .hours {
            VStack(spacing: 0) {
                Plain(model.hoursText(model.hours.done), 17 * scale, .bold, LockColor.text)
                Plain(model.text("done"), 12 * scale, .semibold, LockColor.mid)
            }
        } else {
            switch model.next {
            case .running(let item, let end, _):
                shift(item, WidgetModel.clock(end))
            case .upcoming(let item, _, let offset):
                shift(item, when(item, offset))
            case .dayOff(_, let days, let item, _):
                shift(item, when(item, days))
            case .none:
                Icon(name: "plus", size: 24 * scale, color: LockColor.text)
            }
        }
    }

    private func shift(_ item: Snapshot.Item, _ time: String) -> some View {
        VStack(spacing: 0) {
            Icon(name: item.icon ?? "", size: 20 * scale, color: LockColor.text)
            Plain(time, 13 * scale, .bold, LockColor.text)
        }
    }

    /// The time when the shift starts within a day, else the day.
    private func when(_ item: Snapshot.Item, _ offset: Int) -> String {
        let start = item.start ?? 0
        if offset * 1440 + start - model.minute < 1440 { return WidgetModel.clock(start) }
        return model.dayName(model.day(offset))
    }

    private var part: Double? {
        if kind == .hours {
            let state = model.hours
            return state.done > 0 ? Double(state.done) / Double(max(state.total, 1)) : nil
        }
        if case .running(_, _, let done) = model.next { return done }
        return nil
    }
}
