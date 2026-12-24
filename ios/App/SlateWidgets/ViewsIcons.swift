import Foundation
import SwiftUI

/// The icons of the app (src/ui/icons.tsx), 24 by 24, drawn as strokes.
enum Icons {
    /// Snapshot key (see src/lib/shiftIcons.ts) to path data.
    static let data: [String: String] = [
        "day": "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41",
        "early": "M12 2v8M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M8 6l4-4 4 4M16 18a4 4 0 0 0-8 0",
        "afternoon": "M12 10V2M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M16 6l-4 4-4-4M16 18a4 4 0 0 0-8 0",
        "night": "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z",
        "flexible": "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
        "plus": "M12 5v14M5 12h14",
    ]

    private static let paths: [String: Path] = data.mapValues { PathReader.path($0) }

    static func path(_ name: String) -> Path {
        paths[name] ?? paths["flexible"] ?? Path()
    }

    /// The same idea among the system's symbols, for the line above the clock: only symbols are drawn there.
    static func symbol(_ name: String) -> String {
        switch name {
        case "day": return "sun.max"
        case "early": return "sunrise"
        case "afternoon": return "sunset"
        case "night": return "moon"
        default: return "clock"
        }
    }
}

struct IconShape: Shape {
    let name: String

    func path(in rect: CGRect) -> Path {
        let scale = min(rect.width, rect.height) / 24
        return Icons.path(name).applying(CGAffineTransform(scaleX: scale, y: scale))
    }
}

struct Icon: View {
    let name: String
    let size: CGFloat
    let color: Color
    var weight: CGFloat = 2

    var body: some View {
        IconShape(name: name)
            .stroke(color, style: StrokeStyle(lineWidth: weight * size / 24, lineCap: .round, lineJoin: .round))
            .frame(width: size, height: size)
    }
}

/// Reads SVG path data with the commands the icons use: M, L, H, V, A and Z, absolute or relative.
struct PathReader {
    private let characters: [Character]
    private var index = 0
    private var path = Path()
    private var point = CGPoint.zero
    private var start = CGPoint.zero

    static func path(_ data: String) -> Path {
        var reader = PathReader(data)
        reader.run()
        return reader.path
    }

    private init(_ data: String) {
        characters = Array(data)
    }

    private mutating func run() {
        while let command = nextCommand() {
            if command == "Z" || command == "z" {
                path.closeSubpath()
                point = start
                continue
            }
            // Numbers after the first set repeat the command; after a move they are lines.
            var current = command
            while step(current) {
                if current == "M" { current = "L" }
                if current == "m" { current = "l" }
            }
        }
    }

    /// Draws one set of numbers. false when there are none left for this command.
    private mutating func step(_ command: Character) -> Bool {
        let relative = command.isLowercase
        let origin = relative ? point : CGPoint.zero
        switch command {
        case "M", "m":
            guard let x = number(), let y = number() else { return false }
            point = CGPoint(x: origin.x + x, y: origin.y + y)
            start = point
            path.move(to: point)
        case "L", "l":
            guard let x = number(), let y = number() else { return false }
            line(to: CGPoint(x: origin.x + x, y: origin.y + y))
        case "H", "h":
            guard let x = number() else { return false }
            line(to: CGPoint(x: origin.x + x, y: point.y))
        case "V", "v":
            guard let y = number() else { return false }
            line(to: CGPoint(x: point.x, y: origin.y + y))
        case "A", "a":
            guard let rx = number(), let ry = number(), let turn = number(),
                  let large = flag(), let sweep = flag(),
                  let x = number(), let y = number() else { return false }
            let end = CGPoint(x: origin.x + x, y: origin.y + y)
            arc(to: end, radii: CGSize(width: rx, height: ry), turn: turn, large: large, sweep: sweep)
        default:
            return false
        }
        return true
    }

    private mutating func line(to end: CGPoint) {
        path.addLine(to: end)
        point = end
    }

    /// An SVG arc as curves of at most a quarter turn (SVG 1.1, appendix F.6).
    private mutating func arc(to end: CGPoint, radii: CGSize, turn: CGFloat, large: Bool, sweep: Bool) {
        let from = point
        point = end
        var rx = Double(abs(radii.width))
        var ry = Double(abs(radii.height))
        if from == end { return }
        if rx == 0 || ry == 0 {
            path.addLine(to: end)
            return
        }
        let angle = Double(turn) * Double.pi / 180
        let cosA = cos(angle)
        let sinA = sin(angle)
        let halfX = Double(from.x - end.x) / 2
        let halfY = Double(from.y - end.y) / 2
        let x1 = cosA * halfX + sinA * halfY
        let y1 = cosA * halfY - sinA * halfX

        // Radii too small to reach are made larger.
        let need = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
        if need > 1 {
            rx *= need.squareRoot()
            ry *= need.squareRoot()
        }
        let below = rx * rx * y1 * y1 + ry * ry * x1 * x1
        let above = max(rx * rx * ry * ry - below, 0)
        var factor = (above / below).squareRoot()
        if large == sweep { factor = -factor }
        let cx1 = factor * rx * y1 / ry
        let cy1 = -factor * ry * x1 / rx
        let centerX = cosA * cx1 - sinA * cy1 + Double(from.x + end.x) / 2
        let centerY = sinA * cx1 + cosA * cy1 + Double(from.y + end.y) / 2

        let first = atan2((y1 - cy1) / ry, (x1 - cx1) / rx)
        let last = atan2((-y1 - cy1) / ry, (-x1 - cx1) / rx)
        var sweepAngle = last - first
        if sweep && sweepAngle < 0 { sweepAngle += 2 * Double.pi }
        if !sweep && sweepAngle > 0 { sweepAngle -= 2 * Double.pi }

        let count = max(Int((abs(sweepAngle) / (Double.pi / 2)).rounded(.up)), 1)
        let part = sweepAngle / Double(count)
        let handle = 4 / 3 * tan(part / 4)

        func place(_ x: Double, _ y: Double) -> CGPoint {
            let px = cosA * rx * x - sinA * ry * y + centerX
            let py = sinA * rx * x + cosA * ry * y + centerY
            return CGPoint(x: px, y: py)
        }

        for index in 0..<count {
            let a = first + part * Double(index)
            let b = a + part
            let control1 = place(cos(a) - handle * sin(a), sin(a) + handle * cos(a))
            let control2 = place(cos(b) + handle * sin(b), sin(b) - handle * cos(b))
            let stop = index == count - 1 ? end : place(cos(b), sin(b))
            path.addCurve(to: stop, control1: control1, control2: control2)
        }
    }

    // MARK: Characters

    private mutating func skipSpace() {
        while index < characters.count, characters[index] == " " || characters[index] == "," { index += 1 }
    }

    private mutating func nextCommand() -> Character? {
        skipSpace()
        guard index < characters.count, characters[index].isLetter else { return nil }
        index += 1
        return characters[index - 1]
    }

    /// Numbers may touch: "1.41-1.41".
    private mutating func number() -> CGFloat? {
        skipSpace()
        var text = ""
        var dot = false
        while index < characters.count {
            let character = characters[index]
            if character == "-" && text.isEmpty {
                text.append(character)
            } else if character == "." && !dot {
                dot = true
                text.append(character)
            } else if character.isASCII && character.isNumber {
                text.append(character)
            } else {
                break
            }
            index += 1
        }
        return Double(text).map { CGFloat($0) }
    }

    /// One digit, 0 or 1: the next number may follow without a space.
    private mutating func flag() -> Bool? {
        skipSpace()
        guard index < characters.count, characters[index] == "0" || characters[index] == "1" else { return nil }
        index += 1
        return characters[index - 1] == "1"
    }
}
