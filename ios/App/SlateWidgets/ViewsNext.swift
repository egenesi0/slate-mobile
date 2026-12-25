import SwiftUI

/// Next shift, small: what is on now, or what comes next.
struct NextView: View {
    let model: WidgetModel
    let size: CGSize
    let palette: Palette

    private var small: Bool { size.width < 160 }
    private var pad: CGFloat { small ? 14 : 16 }
    /// The tile, smaller when a name on two lines leaves less room.
    private var tile: CGFloat { min(small ? 46 : 56, room) }
    private var ring: CGFloat { min(small ? 50 : 60, room) }
    private var room: CGFloat { size.height - 2 * pad - 32 - (small ? 36 : 44) }

    var body: some View {
        content
            .padding(pad)
            .frame(width: size.width, height: size.height, alignment: .topLeading)
    }

    @ViewBuilder
    private var content: some View {
        switch model.next {
        case .running(let item, let end, let done):
            stack {
                ProgressRing(icon: item.icon ?? "", size: ring, part: done, palette: palette)
            } bottom: {
                Plain(model.text("now"), 13, .semibold, palette.softText)
                name(item.name)
                Plain(model.untilText(end), 13, .medium, palette.softText)
            }
        case .upcoming(let item, let day, _):
            stack {
                Tile(item: item, size: tile, palette: palette)
            } bottom: {
                Plain(day, 13, .semibold, palette.mid)
                name(item.name)
                Plain(model.rangeText(item), 13, .medium, palette.mid)
            }
        case .dayOff(let chips, let days, let item, let day):
            stack {
                chipRow(chips)
            } bottom: {
                Plain(model.text("dayOff"), 13, .semibold, palette.mid)
                Title(text: model.text("days", ["n": "\(days)"]), size: small ? 21 : 25, color: palette.text)
                // The day stays whole; a long name is cut.
                HStack(spacing: 0) {
                    Plain(item.name, 13, .medium, palette.mid)
                    Plain(", \(day)", 13, .medium, palette.mid).fixedSize()
                }
            }
        case .none:
            stack {
                plus
            } bottom: {
                Title(text: model.text("noShifts"), size: small ? 18 : 21, color: palette.text)
                Text(model.text("placeOne"))
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(palette.mid)
                    .lineLimit(2)
                    .padding(.top, 3)
            }
        }
    }

    private func stack<Top: View, Bottom: View>(
        @ViewBuilder top: () -> Top,
        @ViewBuilder bottom: () -> Bottom
    ) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            top()
            Spacer(minLength: 0)
            VStack(alignment: .leading, spacing: 0) { bottom() }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    /// One large line, or two smaller ones when the name is long.
    private func name(_ text: String) -> some View {
        let large: CGFloat = small ? 21 : 25
        return ViewThatFits(in: .horizontal) {
            Text(text)
                .font(Syne.bold(large))
                .lineLimit(1)
                .frame(height: (large * 1.16).rounded())
            Text(text)
                .font(Syne.bold(small ? 15 : 18))
                .lineLimit(2)
                .fixedSize(horizontal: false, vertical: true)
        }
        .foregroundColor(palette.text)
    }

    private func chipRow(_ chips: [Int]) -> some View {
        HStack(spacing: 4) {
            ForEach(chips.indices, id: \.self) { index in
                chip(chips[index], isToday: index == 0)
            }
        }
    }

    private func chip(_ number: Int, isToday: Bool) -> some View {
        let shape = RoundedRectangle(cornerRadius: 11, style: .circular)
        return ZStack {
            shape.fill(palette.card2)
            if isToday { TodayRing(radius: 11, palette: palette) }
            Title(text: "\(number)", size: 14, color: palette.text)
        }
        .frame(width: small ? 25 : 30, height: small ? 40 : 46)
    }

    private var plus: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 16, style: .circular).fill(palette.card)
            Icon(name: "plus", size: 24, color: palette.accent, weight: 2.2).accentPart()
        }
        .frame(width: small ? 44 : 52, height: small ? 44 : 52)
    }
}

/// The accent line around today, 2 points away from it.
struct TodayRing: View {
    let radius: CGFloat
    let palette: Palette

    var body: some View {
        RoundedRectangle(cornerRadius: radius + 4, style: .circular)
            .strokeBorder(palette.accent, lineWidth: 2)
            .padding(-4)
            .accentPart()
    }
}
