import SwiftUI

/// Month, large: every day in the colour of its first shift.
struct MonthView: View {
    let state: MonthState
    let letters: [String]
    let size: CGSize
    let palette: Palette

    private let rowGap: CGFloat = 5
    private let columnGap: CGFloat = 6

    private var cellWidth: CGFloat { (size.width - 32 - 6 * columnGap) / 7 }

    /// The rows share the height, so four, five and six weeks all fit.
    private var cellHeight: CGFloat {
        let weeks = CGFloat(state.weeks)
        let head: CGFloat = 28 + 8 + 15 + rowGap
        return (size.height - 32 - head - rowGap * (weeks - 1)) / weeks
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Title(text: state.name, size: 24, color: palette.text, stop: palette.accent)
                Spacer(minLength: 0)
                Plain(state.sum, 13, .medium, palette.mid).fixedSize()
            }
            .frame(height: 28)
            HStack(spacing: columnGap) {
                ForEach(letters.indices, id: \.self) { index in
                    Plain(letters[index], 12, .semibold, palette.mid)
                        .frame(width: cellWidth)
                }
            }
            .padding(.top, 8)
            VStack(alignment: .leading, spacing: rowGap) {
                ForEach(0..<state.weeks, id: \.self) { week in
                    HStack(spacing: columnGap) {
                        ForEach(0..<7, id: \.self) { column in
                            cell(week * 7 + column - state.lead + 1)
                        }
                    }
                }
            }
            .padding(.top, rowGap)
        }
        .padding(16)
        .frame(width: size.width, height: size.height, alignment: .topLeading)
    }

    @ViewBuilder
    private func cell(_ day: Int) -> some View {
        if day >= 1 && day <= state.days.count {
            MonthCell(
                day: day,
                shift: state.days[day - 1],
                isToday: day == state.today,
                size: CGSize(width: cellWidth, height: cellHeight),
                palette: palette
            )
        } else {
            Color.clear.frame(width: cellWidth, height: cellHeight)
        }
    }
}

private struct MonthCell: View {
    let day: Int
    let shift: Snapshot.Item?
    let isToday: Bool
    let size: CGSize
    let palette: Palette

    /// Too low for the icon under the number: they go side by side.
    private var low: Bool { size.height < 42 }
    private var radius: CGFloat { low ? 10 : 13 }
    /// Number and icon side by side need 36 points at full size.
    private var scale: CGFloat { low ? min(size.width / 36, 1) : 1 }

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: radius, style: .circular)
                .fill(shift.map { palette.solid($0.color) } ?? palette.card)
            if let shift = shift {
                label(shift).ink(palette)
            } else {
                Title(text: "\(day)", size: (low ? 12 : 14) * scale, color: palette.text)
            }
        }
        .frame(width: size.width, height: size.height)
        .compositingGroup()
        .overlay {
            if isToday { TodayRing(radius: radius, palette: palette) }
        }
    }

    @ViewBuilder
    private func label(_ shift: Snapshot.Item) -> some View {
        let color = palette.ink(shift.color)
        if low {
            HStack(spacing: 2 * scale) {
                Title(text: "\(day)", size: 12 * scale, color: color)
                Icon(name: shift.icon ?? "", size: 12 * scale, color: color, weight: 2.2)
            }
        } else {
            VStack(spacing: 1) {
                Title(text: "\(day)", size: 14, color: color)
                Icon(name: shift.icon ?? "", size: 13, color: color, weight: 2.2)
            }
        }
    }
}
