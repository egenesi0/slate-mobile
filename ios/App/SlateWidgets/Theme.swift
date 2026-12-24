import SwiftUI

/// A colour that can be mixed. Channels go from 0 to 255.
struct RGB: Equatable {
    var red: Double
    var green: Double
    var blue: Double

    static let black = RGB(red: 0, green: 0, blue: 0)
    static let white = RGB(red: 255, green: 255, blue: 255)

    init(red: Double, green: Double, blue: Double) {
        self.red = red
        self.green = green
        self.blue = blue
    }

    /// "#RRGGBB". Anything else is a middle grey.
    init(_ hex: String) {
        let digits = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
        let value = digits.count == 6 ? Int(digits, radix: 16) ?? 0xA6A6AB : 0xA6A6AB
        self.init(red: Double((value >> 16) & 255), green: Double((value >> 8) & 255), blue: Double(value & 255))
    }

    /// `part` of this colour (0 to 1) over another one.
    func mixed(_ part: Double, over other: RGB) -> RGB {
        let rest = 1 - part
        return RGB(
            red: (red * part + other.red * rest).rounded(),
            green: (green * part + other.green * rest).rounded(),
            blue: (blue * part + other.blue * rest).rounded()
        )
    }

    /// Same rule as textOn in src/lib/shiftIcons.ts.
    var isLight: Bool {
        (0.299 * red + 0.587 * green + 0.114 * blue) / 255 > 0.6
    }

    var color: Color {
        Color(.sRGB, red: red / 255, green: green / 255, blue: blue / 255, opacity: 1)
    }
}

enum Look {
    case dark, light
    /// The phone tints the widget: it keeps only the opacity of what is drawn.
    case tinted
}

struct Palette {
    let look: Look
    let accentRGB: RGB
    let groundRGB: RGB
    let softRGB: RGB

    let text: Color
    let mid: Color
    let card: Color
    let card2: Color
    let line: Color
    let event: Color
    let accent: Color
    let softText: Color

    var isTinted: Bool { look == .tinted }
    var ground: Color { groundRGB.color }
    var soft: Color { softRGB.color }

    static let defaultAccent = Snapshot.Accent(dark: "#8FA8FF", light: "#3F55B8")

    init(_ look: Look, accent pair: Snapshot.Accent? = nil) {
        let pair = pair ?? Palette.defaultAccent
        self.look = look
        switch look {
        case .dark:
            accentRGB = RGB(pair.dark)
            groundRGB = .black
            softRGB = accentRGB.mixed(0.22, over: RGB("#08080c"))
            text = .white
            mid = RGB("#a1a1a8").color
            card = RGB("#1c1c1e").color
            card2 = RGB("#2c2c2e").color
            line = RGB("#1c1c1e").color
            event = RGB("#7a7a80").color
            accent = accentRGB.color
            softText = accentRGB.mixed(0.5, over: .white).color
        case .light:
            accentRGB = RGB(pair.light)
            groundRGB = .white
            softRGB = accentRGB.mixed(0.17, over: .white)
            text = .black
            mid = RGB("#606067").color
            card = RGB("#f2f2f7").color
            card2 = RGB("#e3e3ea").color
            line = RGB("#f2f2f7").color
            event = RGB("#7c7c84").color
            accent = accentRGB.color
            softText = accentRGB.mixed(0.84, over: .black).color
        case .tinted:
            accentRGB = .white
            // Only seen in the previews: the phone puts its own ground here.
            groundRGB = RGB("#2f3d5e")
            softRGB = RGB("#2f3d5e")
            text = .white
            mid = Color.white.opacity(0.75)
            card = Color.white.opacity(0.12)
            card2 = Color.white.opacity(0.16)
            line = Color.white.opacity(0.14)
            event = Color.white.opacity(0.6)
            accent = .white
            softText = Color.white.opacity(0.8)
        }
    }

    // Three fills: a shift is a solid colour, a block a soft tint with an edge, a phone event an outline.

    func solid(_ hex: String) -> Color {
        isTinted ? Color.white.opacity(0.95) : RGB(hex).color
    }

    /// On a solid colour. In the tinted look it is cut out instead (see `ink` in ViewsParts.swift).
    func ink(_ hex: String) -> Color {
        if isTinted { return .black }
        return RGB(hex).isLight ? RGB("#0f1222").color : .white
    }

    func tint(_ hex: String) -> Color {
        isTinted ? Color.white.opacity(0.3) : RGB(hex).mixed(0.34, over: groundRGB).color
    }

    func edge(_ hex: String) -> Color {
        switch look {
        case .tinted: return .white
        case .light: return RGB.black.mixed(0.32, over: RGB(hex)).color
        case .dark: return RGB(hex).color
        }
    }

    var ringTrack: Color {
        isTinted ? Color.white.opacity(0.25) : accentRGB.mixed(0.25, over: softRGB).color
    }
}

/// Syne has Latin letters only: for the others the system font steps in.
enum Syne {
    static func bold(_ size: CGFloat) -> Font { Font.custom("Syne-Bold", fixedSize: size) }
    static func extraBold(_ size: CGFloat) -> Font { Font.custom("Syne-ExtraBold", fixedSize: size) }
}
