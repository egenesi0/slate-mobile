import SwiftUI

/// Today, medium: the date, what is on, and the day as a line of 24 hours.
struct TodayView: View {
    let model: WidgetModel
    let size: CGSize
    let palette: Palette

    private var small: Bool { size.height < 170 }
    private var narrow: Bool { size.width < 300 }
    private var top: CGFloat { small ? 12 : 14 }
    private var bottom: CGFloat { small ? 9 : 11 }
    private var lineHeight: CGFloat { small ? 18 : 22 }
    private var rowHeight: CGFloat { small ? 21 : 23 }
    private var width: CGFloat { size.width - 32 }

    /// The height above the line, for the rows.
    private var space: CGFloat { size.height - top - bottom - lineHeight - 18 - 6 }

    /// Rows sit closer together when that makes room for four.
    private var rowGap: CGFloat { min(max((space - 4 * rowHeight) / 3, 2), 5) }

    private var limit: Int {
        return max(Int((space + rowGap + 0.01) / (rowHeight + rowGap)), 2)
    }

    var body: some View {
        let items = model.items(0)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: narrow ? 6 : 10) {
                date(isOff: !items.contains { $0.kind == .shift })
                list(items)
            }
            Spacer(minLength: 0)
            DayLine(items: items, width: width, height: lineHeight, minute: model.minute, track: true, palette: palette)
            HourMarks(width: width, color: palette.mid)
                .padding(.top, 4)
        }
        .padding(EdgeInsets(top: top, leading: 16, bottom: bottom, trailing: 16))
        .frame(width: size.width, height: size.height, alignment: .topLeading)
    }

    private func date(isOff: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Plain(model.snapshot.weekdays[model.weekday(model.today)], 13, .semibold, palette.mid)
            Title(text: "\(model.number(model.today))", size: narrow ? 36 : 42, color: palette.text, stop: palette.accent)
                .padding(.top, -2)
            if isOff && !narrow {
                Plain(model.text("dayOff"), 13, .medium, palette.mid)
                    .minimumScaleFactor(0.7)
            }
        }
        .frame(width: narrow ? 50 : 70, alignment: .leading)
    }

    private func list(_ items: [Snapshot.Item]) -> some View {
        let shown = items.count > limit ? Array(items.prefix(limit - 1)) : items
        return VStack(alignment: .leading, spacing: rowGap) {
            ForEach(shown.indices, id: \.self) { index in
                row(shown[index])
            }
            if shown.count < items.count {
                Plain(model.text("more", ["n": "\(items.count - shown.count)"]), 13, .medium, palette.mid)
                    .padding(.leading, tile + 9)
                    .frame(height: rowHeight)
            }
            if items.isEmpty {
                Plain(model.text("nothing"), 14, .medium, palette.mid)
                    .frame(height: rowHeight)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var tile: CGFloat { small ? 18 : 20 }

    private func row(_ item: Snapshot.Item) -> some View {
        HStack(spacing: 9) {
            Tile(item: item, size: tile, palette: palette)
            Plain(item.name, 14, .semibold, palette.text)
                .frame(maxWidth: .infinity, alignment: .leading)
            Plain(model.timeText(item, short: narrow), 13, .medium, palette.mid)
                .fixedSize()
        }
        .frame(height: rowHeight)
    }
}

/// 00, 06, 12, 18, 24 under the line.
private struct HourMarks: View {
    let width: CGFloat
    let color: Color

    private static let hours = [0, 6, 12, 18, 24]
    private static let box: CGFloat = 24

    var body: some View {
        ZStack(alignment: .topLeading) {
            ForEach(HourMarks.hours, id: \.self) { hour in
                Plain(hour < 10 ? "0\(hour)" : "\(hour)", 11, .medium, color)
                    .frame(width: HourMarks.box, alignment: alignment(hour))
                    .offset(x: left(hour))
            }
        }
        .frame(width: width, height: 14, alignment: .topLeading)
    }

    private func alignment(_ hour: Int) -> Alignment {
        switch hour {
        case 0: return .leading
        case 24: return .trailing
        default: return .center
        }
    }

    private func left(_ hour: Int) -> CGFloat {
        switch hour {
        case 0: return 0
        case 24: return width - HourMarks.box
        default: return width * CGFloat(hour) / 24 - HourMarks.box / 2
        }
    }
}
