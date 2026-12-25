import UIKit
import Capacitor

/// Draws the tab bar and the buttons at the top of a screen with the system's Liquid
/// Glass, over the web view (iOS 26 and later). The web app says what they hold
/// (src/native/glass.ts) and hears about taps; earlier versions of iOS keep the web ones.
@objc(GlassPlugin)
public class GlassPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GlassPlugin"
    public let jsName = "Glass"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise)
    ]

    /// A GlassBars; the type needs iOS 26.
    private var bars: UIView?

    func install(over webView: UIView) {
        guard #available(iOS 26.0, *) else { return }
        let bars = GlassBars(frame: webView.bounds)
        bars.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        bars.onTab = { [weak self] id in self?.notifyListeners("tab", data: ["id": id]) }
        bars.onButton = { [weak self] id in self?.notifyListeners("button", data: ["id": id]) }
        webView.addSubview(bars)
        self.bars = bars
    }

    @objc func update(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else {
            call.unavailable("Liquid Glass needs iOS 26")
            return
        }
        let state = GlassState(call)
        DispatchQueue.main.async {
            (self.bars as? GlassBars)?.apply(state)
            call.resolve()
        }
    }
}

struct GlassItem: Equatable {
    let id: String
    let label: String
    let symbol: String

    init?(_ object: JSObject) {
        guard let id = object["id"] as? String, let label = object["label"] as? String, let symbol = object["symbol"] as? String else { return nil }
        self.id = id
        self.label = label
        self.symbol = symbol
    }
}

struct GlassState {
    let tabs: [GlassItem]
    let selected: String?
    let leading: [GlassItem]
    let trailing: [GlassItem]
    /// A sheet or a dialog of the web app is open: the bars leave the screen.
    let covered: Bool
    let dark: Bool
    let accent: UIColor

    init(_ call: CAPPluginCall) {
        func items(_ key: String) -> [GlassItem] {
            (call.getArray(key) ?? []).compactMap { ($0 as? JSObject).flatMap(GlassItem.init) }
        }
        tabs = items("tabs")
        selected = call.getString("selected")
        leading = items("leading")
        trailing = items("trailing")
        covered = call.getBool("covered") ?? false
        dark = call.getBool("dark") ?? true
        accent = UIColor(hex: call.getString("accent") ?? "") ?? .tintColor
    }
}

private extension UIColor {
    /// "#RRGGBB"
    convenience init?(hex: String) {
        guard hex.count == 7, hex.hasPrefix("#"), let value = Int(hex.dropFirst(), radix: 16) else { return nil }
        self.init(
            red: CGFloat((value >> 16) & 255) / 255,
            green: CGFloat((value >> 8) & 255) / 255,
            blue: CGFloat(value & 255) / 255,
            alpha: 1
        )
    }
}

@available(iOS 26.0, *)
final class GlassBars: UIView, UITabBarDelegate {
    var onTab: ((String) -> Void)?
    var onButton: ((String) -> Void)?

    private let tabBar = UITabBar()
    private let leading = GlassButtonGroup()
    private let trailing = GlassButtonGroup()
    private var tabs: [GlassItem] = []
    private var showsTabs = false
    /// The tab the page last asked for.
    private var pageTab: String?
    private var hasAppeared = false

    /// Distance from the safe area; the same as --bar-top in src/styles/ios.css.
    private let top: CGFloat = 6
    private let side: CGFloat = 16

    override init(frame: CGRect) {
        super.init(frame: frame)
        tabBar.delegate = self
        tabBar.isHidden = true
        for view in [tabBar, leading, trailing] {
            view.translatesAutoresizingMaskIntoConstraints = false
            addSubview(view)
        }
        NSLayoutConstraint.activate([
            tabBar.leadingAnchor.constraint(equalTo: leadingAnchor),
            tabBar.trailingAnchor.constraint(equalTo: trailingAnchor),
            tabBar.bottomAnchor.constraint(equalTo: bottomAnchor),
            leading.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor, constant: top),
            leading.leadingAnchor.constraint(equalTo: safeAreaLayoutGuide.leadingAnchor, constant: side),
            trailing.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor, constant: top),
            trailing.trailingAnchor.constraint(equalTo: safeAreaLayoutGuide.trailingAnchor, constant: -side)
        ])
        leading.onTap = { [weak self] in self?.onButton?($0) }
        trailing.onTap = { [weak self] in self?.onButton?($0) }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("not used") }

    /// Everything but the bars belongs to the web view underneath.
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let hit = super.hitTest(point, with: event)
        return hit === self ? nil : hit
    }

    func apply(_ state: GlassState) {
        overrideUserInterfaceStyle = state.dark ? .dark : .light
        tintColor = state.accent
        tabBar.tintColor = state.accent

        let rebuilt = state.tabs != tabs
        if rebuilt {
            tabs = state.tabs
            tabBar.setItems(tabs.enumerated().map { index, tab in
                UITabBarItem(title: tab.label, image: UIImage(systemName: tab.symbol), tag: index)
            }, animated: false)
        }
        // Only when the page changes tab: an update sent just before a tap must not undo it.
        if rebuilt || state.selected != pageTab {
            pageTab = state.selected
            tabBar.selectedItem = tabs.firstIndex { $0.id == state.selected }.flatMap { tabBar.items?[$0] }
        }

        setTabs(visible: !state.covered && !tabs.isEmpty)
        leading.show(state.covered ? [] : state.leading)
        trailing.show(state.covered ? [] : state.trailing)
    }

    /// The tab bar leaves downwards, where the sheet comes from.
    private func setTabs(visible: Bool) {
        guard visible != showsTabs else { return }
        showsTabs = visible
        layoutIfNeeded()
        let away = CGAffineTransform(translationX: 0, y: tabBar.bounds.height + 20)
        if visible, tabBar.isHidden {
            tabBar.isHidden = false
            tabBar.transform = away
        }
        let move = { self.tabBar.transform = visible ? .identity : away }
        let done = { (_: Bool) in if !self.showsTabs { self.tabBar.isHidden = true } }
        // The first time it is simply there, under the launch screen that fades away.
        let first = !hasAppeared
        hasAppeared = true
        if first || UIAccessibility.isReduceMotionEnabled || window == nil {
            move()
            done(true)
        } else {
            UIView.animate(springDuration: 0.4, bounce: 0, options: [.beginFromCurrentState, .allowUserInteraction], animations: move, completion: done)
        }
    }

    func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        guard tabs.indices.contains(item.tag) else { return }
        onTab?(tabs[item.tag].id)
    }
}

/// One or more buttons that share a capsule of glass, like the items of a navigation bar.
@available(iOS 26.0, *)
final class GlassButtonGroup: UIVisualEffectView {
    var onTap: ((String) -> Void)?

    private let stack = UIStackView()
    private var items: [GlassItem] = []
    private let height: CGFloat = 44

    init() {
        super.init(effect: nil)
        cornerConfiguration = .capsule()
        isHidden = true
        stack.alpha = 0
        stack.translatesAutoresizingMaskIntoConstraints = false
        contentView.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: contentView.topAnchor),
            stack.bottomAnchor.constraint(equalTo: contentView.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: contentView.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: contentView.trailingAnchor),
            heightAnchor.constraint(equalToConstant: height)
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("not used") }

    /// Shows these buttons; with none, the glass dissolves.
    func show(_ next: [GlassItem]) {
        guard next != items else { return }
        let wasEmpty = items.isEmpty
        items = next
        guard !next.isEmpty else {
            isUserInteractionEnabled = false
            UIView.animate(withDuration: 0.2, delay: 0, options: .beginFromCurrentState) {
                self.effect = nil
                self.stack.alpha = 0
            } completion: { _ in
                if self.items.isEmpty { self.isHidden = true }
            }
            return
        }
        stack.arrangedSubviews.forEach { $0.removeFromSuperview() }
        next.forEach { stack.addArrangedSubview(button($0)) }
        isUserInteractionEnabled = true
        isHidden = false
        superview?.layoutIfNeeded()
        guard wasEmpty else { return }
        // Setting the effect inside an animation is what makes glass materialise.
        UIView.animate(withDuration: 0.25, delay: 0, options: .beginFromCurrentState) {
            let glass = UIGlassEffect(style: .regular)
            glass.isInteractive = true
            self.effect = glass
            self.stack.alpha = 1
        }
    }

    private func button(_ item: GlassItem) -> UIButton {
        var look = UIButton.Configuration.plain()
        look.image = UIImage(systemName: item.symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 18, weight: .medium))
        look.baseForegroundColor = .label
        look.contentInsets = .zero
        let button = UIButton(configuration: look, primaryAction: UIAction { [weak self] _ in self?.onTap?(item.id) })
        button.accessibilityLabel = item.label
        button.showsLargeContentViewer = true
        button.largeContentTitle = item.label
        button.addInteraction(UILargeContentViewerInteraction())
        button.widthAnchor.constraint(equalToConstant: height).isActive = true
        return button
    }
}

/// The system's symbols for the web app's own icons, as pictures it can use as masks.
enum GlassSymbols {
    /// { "plus": "data:image/png;base64,…" } for every name that exists on this version of iOS.
    static func pictures(_ names: [String: String]) -> [String: String] {
        let side: CGFloat = 24
        let format = UIGraphicsImageRendererFormat()
        format.scale = 3
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format)
        let look = UIImage.SymbolConfiguration(pointSize: 18, weight: .medium)
        return names.compactMapValues { name in
            guard let symbol = UIImage(systemName: name, withConfiguration: look)?.withTintColor(.black, renderingMode: .alwaysOriginal) else { return nil }
            // Wide symbols shrink to fit the square.
            let scale = min(1, side / max(symbol.size.width, symbol.size.height))
            let size = CGSize(width: symbol.size.width * scale, height: symbol.size.height * scale)
            let png = renderer.pngData { _ in
                symbol.draw(in: CGRect(x: (side - size.width) / 2, y: (side - size.height) / 2, width: size.width, height: size.height))
            }
            return "data:image/png;base64," + png.base64EncodedString()
        }
    }
}
