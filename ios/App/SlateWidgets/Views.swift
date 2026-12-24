import SwiftUI

/// Where a widget is drawn.
enum WidgetPlace {
    case home, lockRectangle, lockCircle
}

/// A whole widget without its ground. Knows nothing of WidgetKit, so the previews can draw it too.
struct WidgetContent: View {
    let kind: WidgetKind
    let place: WidgetPlace
    let model: WidgetModel?
    /// Shown when there is no model.
    let open: String
    let size: CGSize
    let palette: Palette

    var body: some View {
        content
            .frame(width: size.width, height: size.height)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(model?.summary(kind) ?? open))
    }

    /// The soft accent while a shift runs, else the plain ground.
    static func ground(_ kind: WidgetKind, _ model: WidgetModel?, _ palette: Palette) -> Color {
        if kind == .next, let model = model, case .running = model.next { return palette.soft }
        return palette.ground
    }

    @ViewBuilder
    private var content: some View {
        if let model = model {
            switch place {
            case .home: home(model)
            case .lockRectangle: LockRectangle(model: model)
            case .lockCircle: LockCircle(kind: kind, model: model, size: min(size.width, size.height))
            }
        } else if place == .home {
            OpenView(text: open, size: 15, color: palette.mid).padding(16)
        } else {
            OpenView(text: open, size: place == .lockCircle ? 11 : 14, color: .white)
                .padding(place == .lockCircle ? 8 : 0)
        }
    }

    @ViewBuilder
    private func home(_ model: WidgetModel) -> some View {
        switch kind {
        case .next: NextView(model: model, size: size, palette: palette)
        case .today: TodayView(model: model, size: size, palette: palette)
        case .week: WeekView(rows: model.week, off: model.text("off"), minute: model.minute, size: size, palette: palette)
        case .month: MonthView(state: model.month, letters: model.snapshot.weekdayLetters, size: size, palette: palette)
        case .hours: HoursView(model: model, state: model.hours, size: size, palette: palette)
        }
    }
}
