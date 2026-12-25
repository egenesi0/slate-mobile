package com.egenesio.slate;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.os.Build;
import com.egenesio.slate.widget.WidgetUpdater;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Hands the home-screen widgets their data. src/native/widgets.ts sends one
 * summary after every change; it is kept in SharedPreferences, because the
 * widgets are drawn when the app is not running.
 */
@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("data is required");
            return;
        }
        WidgetUpdater.store(getContext(), data, call::resolve);
    }

    /** Whether the launcher can add a widget from inside the app. */
    @PluginMethod
    public void canPin(PluginCall call) {
        JSObject out = new JSObject();
        out.put("value", supportsPin());
        call.resolve(out);
    }

    /** Asks the launcher to add one; it shows its own dialog. */
    @PluginMethod
    public void pin(PluginCall call) {
        ComponentName provider = WidgetUpdater.provider(getContext(), call.getString("kind"));
        if (provider == null) {
            call.reject("unknown widget: " + call.getString("kind"));
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && supportsPin() && AppWidgetManager.getInstance(getContext()).requestPinAppWidget(provider, null, null)) {
                call.resolve();
            } else {
                call.reject("this launcher cannot add widgets");
            }
        } catch (IllegalStateException e) {
            call.reject("could not add the widget: " + e.getMessage());
        }
    }

    private boolean supportsPin() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        return manager != null && manager.isRequestPinAppWidgetSupported();
    }
}
