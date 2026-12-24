import SwiftUI

/// Week, medium: one row a day across 24 hours, like the week in the app.
struct WeekView: View {
    let rows: [WeekRow]
    /// Shown on a day with nothing.
    let off: String
    let minute: Int
    let size: CGSize
    let palette: Palette

    private var pad: CGFloat { size.height < 160 ? 10 : 13 }
    private var rowHeight: CGFloat { ((size.height - 2 * pad - 1) / 7).rounded(.down) }
    private var width: CGFloat { size.width - 32 }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(rows.indices, id: \.self) { index in
                row(rows[index], isFirst: index == 0)
            }
        }
        .frame(width: size.width, height: size.height)
    }

    private func row(_ row: WeekRow, isFirst: Bool) -> some View {
        HStack(spacing: 0) {
            Plain(row.letter, 11, .semibold, row.isToday ? palette.accent : palette.mid)
                .frame(width: 17, alignment: .leading)
            Title(text: "\(row.number)", size: 13, color: row.isToday ? palette.accent : palette.text)
                .frame(width: 27, alignment: .leading)
            if row.items.isEmpty {
                Plain(off, 11, .medium, palette.mid)
                Spacer(minLength: 0)
            } else {
                DayLine(items: row.items, width: width - 44, height: rowHeight - 4, minute: row.isToday ? minute : nil, track: false, palette: palette)
            }
        }
        .frame(width: width, height: rowHeight)
        .background(alignment: .top) {
            if !isFirst {
                Rectangle()
                    .fill(palette.line)
                    .frame(height: 1)
                    .offset(y: -1)
            }
        }
    }
}
