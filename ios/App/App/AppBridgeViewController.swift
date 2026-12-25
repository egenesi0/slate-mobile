import UIKit
import WebKit
import Capacitor

/// The app's root view controller (set in Main.storyboard). Registers the local
/// plugins that are written in Swift in this target.
@objc(AppBridgeViewController)
class AppBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppIconPlugin())
        bridge?.registerPluginInstance(WidgetsPlugin())
        let glass = GlassPlugin()
        bridge?.registerPluginInstance(glass)
        if #available(iOS 26.0, *), let webView = webView {
            glass.install(over: webView)
            announceGlass(to: webView)
        }
        followTransparency()
        #if DEBUG
        prepareDemo()
        #endif
    }

    /// WebKit has no prefers-reduced-transparency, so the page is told (see src/styles/ios.css).
    private func followTransparency() {
        guard let webView = webView else { return }
        let source = { "document.documentElement.toggleAttribute('data-opaque', \(UIAccessibility.isReduceTransparencyEnabled));" }
        webView.configuration.userContentController.addUserScript(
            WKUserScript(source: source(), injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        NotificationCenter.default.addObserver(
            forName: UIAccessibility.reduceTransparencyStatusDidChangeNotification, object: nil, queue: .main
        ) { [weak webView] _ in
            webView?.evaluateJavaScript(source(), completionHandler: nil)
        }
    }

    /// Tells the web app, before it starts, that the bars are native, and hands it the system's symbols.
    private func announceGlass(to webView: WKWebView) {
        let pictures = GlassSymbols.pictures(Self.symbols)
        guard let data = try? JSONSerialization.data(withJSONObject: pictures), let json = String(data: data, encoding: .utf8) else { return }
        webView.configuration.userContentController.addUserScript(
            WKUserScript(source: "window.slateGlass = { symbols: \(json) };", injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
    }

    /// The web app's icon names (src/ui/icons.tsx) and the system symbols that replace them.
    /// The shift icons are missing on purpose: the widgets draw the same ones.
    private static let symbols = [
        "bell": "bell", "book": "book", "calendar": "calendar", "calendarCheck": "calendar.badge.checkmark",
        "cap": "graduationcap", "chart": "chart.bar", "check": "checkmark", "chevronDown": "chevron.down",
        "chevronLeft": "chevron.left", "chevronRight": "chevron.right", "close": "xmark", "coffee": "cup.and.saucer",
        "dots": "ellipsis", "download": "square.and.arrow.down", "eye": "eye", "globe": "globe", "info": "info.circle",
        "layout": "square.grid.2x2", "lock": "lock", "mapPin": "mappin.and.ellipse", "minus": "minus", "note": "doc.text",
        "palette": "paintpalette", "plus": "plus", "refresh": "arrow.clockwise", "repeat": "repeat",
        "save": "square.and.arrow.down", "settings": "slider.horizontal.3", "tap": "hand.tap", "trash": "trash",
        "upload": "square.and.arrow.up", "vibrate": "iphone.radiowaves.left.and.right", "wallet": "creditcard"
    ]

    #if DEBUG
    /// For scripts/ios-screenshots.sh: SLATE_DATA is stored as the app's data, and
    /// SLATE_JS runs once the app is on screen, with tap() and wait() at hand.
    private func prepareDemo() {
        let environment = ProcessInfo.processInfo.environment
        if let data = environment["SLATE_DATA"] {
            UserDefaults.standard.set(data, forKey: "CapacitorStorage.slate:data")
        }
        guard let steps = environment["SLATE_JS"], !steps.isEmpty else { return }
        let source = """
        (async () => {
          const wait = (ms) => new Promise((done) => setTimeout(done, ms));
          const find = async (selector, index = 0) => {
            for (let i = 0; i < 300; i++) {
              const el = document.querySelectorAll(selector)[index];
              if (el) return el;
              await wait(100);
            }
            throw new Error('not found: ' + selector);
          };
          const tap = async (selector, index) => { (await find(selector, index)).click(); await wait(700); };
          const go = async (tab) => { window.dispatchEvent(new CustomEvent('slate:navigate', { detail: { tab } })); await wait(500); };
          await find('.app');
          await wait(600);
          \(steps)
        })();
        """
        webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: source, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        )
    }
    #endif
}
