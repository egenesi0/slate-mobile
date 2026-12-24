import SwiftUI
#if os(iOS)
import WidgetKit
#endif

extension View {
    /// The part that takes the phone's tint colour.
    @ViewBuilder
    func accentPart() -> some View {
        #if os(iOS)
        widgetAccentable()
        #else
        self
        #endif
    }

    /// Ink on a solid colour. A tinted widget keeps only opacity, so there the ink is a hole in the solid.
    /// The two must share a `compositingGroup`.
    func ink(_ palette: Palette) -> some View {
        blendMode(palette.isTinted ? .destinationOut : .normal)
    }
}

/// One line in the system font, with the line height of the design.
struct Plain: View {
    let text: String
    let size: CGFloat
    let weight: Font.Weight
    let color: Color

    init(_ text: String, _ size: CGFloat, _ weight: Font.Weight, _ color: Color) {
        self.text = text
        self.size = size
        self.weight = weight
        self.color = color
    }

    var body: some View {
        Text(text)
            .font(.system(size: size, weight: weight))
            .monospacedDigit()
            .foregroundColor(color)
            .lineLimit(1)
            .frame(height: (size * 1.25).rounded())
    }
}

/// One line in Syne. It gets smaller rather than being cut.
struct Title: View {
    let text: String
    let size: CGFloat
    let color: Color
    /// The full stop in the accent colour.
    var stop: Color?
    var smallest: CGFloat = 0.6

    var body: some View {
        words
            .font(Syne.bold(size))
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(smallest)
            // Syne is a little taller than its line: only the width may shrink it.
            .fixedSize(horizontal: false, vertical: true)
            .frame(height: (size * 1.16).rounded())
    }

    private var words: Text {
        let name = Text(text).foregroundColor(color)
        guard let stop = stop else { return name }
        return name + Text(".").foregroundColor(stop)
    }
}

/// The square beside a name: a shift's icon, a block's dot, an event's outline.
struct Tile: View {
    let item: Snapshot.Item
    let size: CGFloat
    let palette: Palette

    private var shape: RoundedRectangle {
        RoundedRectangle(cornerRadius: (size * 0.3).rounded(), style: .circular)
    }

    var body: some View {
        content
            .frame(width: size, height: size)
            .compositingGroup()
    }

    @ViewBuilder
    private var content: some View {
        switch item.kind {
        case .shift:
            ZStack {
                shape.fill(palette.solid(item.color))
                Icon(name: item.icon ?? "", size: (size * 0.62).rounded(), color: palette.ink(item.color))
                    .ink(palette)
            }
        case .block:
            ZStack {
                shape.fill(palette.tint(item.color))
                RoundedRectangle(cornerRadius: max(2, (size * 0.1).rounded()), style: .circular)
                    .fill(palette.edge(item.color))
                    .frame(width: (size * 0.34).rounded(), height: (size * 0.34).rounded())
            }
        case .event:
            shape.strokeBorder(palette.event, lineWidth: 1.5)
        }
    }
}

/// How much of the shift is done, around its icon.
struct ProgressRing: View {
    let icon: String
    let size: CGFloat
    let part: Double
    let palette: Palette

    var body: some View {
        let width = size * 0.09
        ZStack {
            Circle()
                .stroke(palette.ringTrack, lineWidth: width)
                .padding(width / 2)
            Circle()
                .trim(from: 0, to: CGFloat(part))
                .stroke(palette.accent, style: StrokeStyle(lineWidth: width, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .padding(width / 2)
                .accentPart()
            Icon(name: icon, size: (size * 0.42).rounded(), color: palette.text)
        }
        .frame(width: size, height: size)
    }
}

/// A day as a line of 24 hours. The dot marks now.
struct DayLine: View {
    let items: [Snapshot.Item]
    let width: CGFloat
    let height: CGFloat
    let minute: Int?
    let track: Bool
    let palette: Palette

    private struct Bar {
        let item: Snapshot.Item
        let x: CGFloat
        let width: CGFloat
        let minutes: Int
    }

    private var bars: [Bar] {
        items.compactMap { item in
            guard let span = item.span else { return nil }
            let left = place(span.lowerBound)
            // A short one is still seen.
            let wide = max(place(span.upperBound) - left - 1, 4)
            return Bar(item: item, x: min(left, width - wide), width: wide, minutes: span.count)
        }
    }

    private func place(_ minute: Int) -> CGFloat {
        width * CGFloat(minute) / 1440
    }

    var body: some View {
        ZStack(alignment: .topLeading) {
            line
            if let minute = minute {
                Circle()
                    .fill(palette.accent)
                    .frame(width: 8, height: 8)
                    .offset(x: place(minute) - 4, y: -4)
                    .accentPart()
            }
        }
        .frame(width: width, height: height, alignment: .topLeading)
    }

    private var line: some View {
        let list = bars
        return ZStack(alignment: .topLeading) {
            if track {
                RoundedRectangle(cornerRadius: height / 2, style: .circular)
                    .fill(palette.card)
                    .frame(width: width, height: height)
            }
            ForEach(list.indices, id: \.self) { index in
                bar(list[index])
            }
            if let minute = minute {
                Circle()
                    .fill(palette.ground)
                    .frame(width: 12, height: 12)
                    .ink(palette)
                    .offset(x: place(minute) - 6, y: -6)
            }
        }
        .frame(width: width, height: height, alignment: .topLeading)
        .compositingGroup()
    }

    private func bar(_ bar: Bar) -> some View {
        ZStack(alignment: .leading) {
            fill(bar)
            if bar.item.kind == .shift, height >= 12, bar.minutes >= 300 {
                Icon(name: bar.item.icon ?? "", size: min(16, height - 3), color: palette.ink(bar.item.color), weight: 2.2)
                    .ink(palette)
                    .padding(.leading, (height * 0.35).rounded())
            }
        }
        .frame(width: bar.width, height: height)
        .offset(x: bar.x)
    }

    @ViewBuilder
    private func fill(_ bar: Bar) -> some View {
        switch bar.item.kind {
        case .shift:
            // Cut flat where it crosses midnight.
            let round = min(height, bar.width) / 2
            let flat = min(3, round)
            let left = bar.item.isContinued ? flat : round
            let right = bar.item.goesOn ? flat : round
            UnevenRoundedRectangle(
                topLeadingRadius: left, bottomLeadingRadius: left,
                bottomTrailingRadius: right, topTrailingRadius: right,
                style: .circular
            )
            .fill(palette.solid(bar.item.color))
        case .block:
            let shape = RoundedRectangle(cornerRadius: min(6, height / 2, bar.width / 2), style: .circular)
            ZStack {
                shape.fill(palette.tint(bar.item.color))
                shape.strokeBorder(palette.edge(bar.item.color), lineWidth: 1)
            }
        case .event:
            RoundedRectangle(cornerRadius: min(6, height / 2, bar.width / 2), style: .circular)
                .strokeBorder(palette.event, lineWidth: 1.5)
        }
    }
}

/// No snapshot, or an old one: only the words that ask to open the app.
struct OpenView: View {
    let text: String
    let size: CGFloat
    let color: Color

    var body: some View {
        Text(text)
            .font(.system(size: size, weight: .semibold))
            .foregroundColor(color)
            .multilineTextAlignment(.center)
            .lineLimit(4)
            .minimumScaleFactor(0.6)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
