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
        #if DEBUG
        prepareDemo()
        #endif
    }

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
