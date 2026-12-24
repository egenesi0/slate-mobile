import SwiftUI

/// Hours, small: the week's paid hours, by shift.
struct HoursView: View {
    let model: WidgetModel
    let state: HoursState
    let size: CGSize
    let palette: Palette

    private var small: Bool { size.width < 160 }
    private var pad: CGFloat { small ? 14 : 16 }
    private var gap: CGFloat { small ? 5 : 8 }
    private var tile: CGFloat { small ? 16 : 18 }
    private var width: CGFloat { size.width - 2 * pad }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ViewThatFits(in: .horizontal) {
                Plain(model.text("paidWeek"), 13, .semibold, palette.mid)
                Plain(model.text("paidWeekShort"), 13, .semibold, palette.mid)
            }
            Text(model.decimal(state.total))
                .font(Syne.extraBold(small ? 31 : 36))
                .monospacedDigit()
                .foregroundColor(palette.accent)
                .lineLimit(1)
                .minimumScaleFactor(0.4)
                .fixedSize(horizontal: false, vertical: true)
                .frame(height: small ? 36 : 43)
                .accentPart()
            Spacer(minLength: 0)
            VStack(alignment: .leading, spacing: gap) {
                bar
                ForEach(state.rows.indices, id: \.self) { index in
                    row(state.rows[index])
                }
            }
        }
        .padding(pad)
        .frame(width: size.width, height: size.height, alignment: .topLeading)
    }

    @ViewBuilder
    private var bar: some View {
        let groups = Array(state.groups.prefix(6))
        let height: CGFloat = small ? 12 : 14
        if groups.isEmpty {
            RoundedRectangle(cornerRadius: height / 2, style: .circular)
                .fill(palette.card)
                .frame(width: width, height: height)
        } else {
            HStack(spacing: 3) {
                ForEach(groups.indices, id: \.self) { index in
                    RoundedRectangle(cornerRadius: height / 2, style: .circular)
                        .fill(palette.solid(groups[index].color))
                        .frame(width: segment(groups, index), height: height)
                }
            }
        }
    }

    /// Its share of the bar; a very small one is still seen.
    private func segment(_ groups: [HoursState.Group], _ index: Int) -> CGFloat {
        let least: CGFloat = 4
        let count = CGFloat(groups.count)
        let total = groups.reduce(0) { $0 + $1.minutes }
        let free = width - 3 * (count - 1) - least * count
        return least + free * CGFloat(groups[index].minutes) / CGFloat(max(total, 1))
    }

    private func row(_ row: HoursState.Row) -> some View {
        HStack(spacing: 7) {
            if let group = row.group {
                Tile(item: shift(group), size: tile, palette: palette)
            } else {
                Color.clear.frame(width: tile, height: tile)
            }
            Plain(row.name, 13, .medium, palette.text)
                .frame(maxWidth: .infinity, alignment: .leading)
            Plain(row.value, 13, .medium, palette.mid)
                .fixedSize()
        }
        .frame(height: tile)
    }

    private func shift(_ group: HoursState.Group) -> Snapshot.Item {
        Snapshot.Item(kind: .shift, name: group.name, color: group.color, icon: group.icon)
    }
}
