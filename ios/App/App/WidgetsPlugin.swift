import Foundation
import Capacitor
import WidgetKit

/// Stores what the home-screen widgets show (src/native/widgets.ts) where the
/// SlateWidgets extension reads it, and redraws them.
@objc(WidgetsPlugin)
public class WidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetsPlugin"
    public let jsName = "Widgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "canPin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pin", returnType: CAPPluginReturnPromise)
    ]

    // Same as in SlateWidgets/Snapshot.swift.
    private let group: String = {
        let base = "group.com.egenesio.slate"
        let renamed = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String]
        return renamed?.first { $0 == base || $0.hasPrefix(base + ".") } ?? base
    }()
    private let key = "snapshot"

    @objc func update(_ call: CAPPluginCall) {
        guard let data = call.getString("data") else {
            call.reject("data is required")
            return
        }
        // Without the App Group the extension would never see what is written.
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) != nil,
              let defaults = UserDefaults(suiteName: group) else {
            call.reject("the app group is not available")
            return
        }
        defaults.set(data, forKey: key)
        // The widgets need iOS 17; the app runs from iOS 15.
        if #available(iOS 17.0, *) {
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve()
    }

    /// iOS lets only the user add a widget.
    @objc func canPin(_ call: CAPPluginCall) {
        call.resolve(["value": false])
    }

    @objc func pin(_ call: CAPPluginCall) {
        call.reject("widgets are added from the Home Screen on iOS")
    }
}
