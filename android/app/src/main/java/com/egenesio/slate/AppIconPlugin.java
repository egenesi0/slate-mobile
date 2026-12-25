package com.egenesio.slate;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Switches the home-screen icon. Each colour is an activity-alias in the
 * manifest; exactly one carries the LAUNCHER filter. Enable the chosen alias
 * first, then disable the others, so there is never zero launcher entries.
 * DONT_KILL_APP keeps the app itself running.
 *
 * Side effect (shown to the user in Settings): some launchers move the icon or
 * drop pinned shortcuts to Slate when the entry changes.
 */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {

    /** Colour key -> alias class suffix. Periwinkle is the default (enabled in the manifest). */
    private static final String[] KEYS = {"teal", "lime", "violet", "apricot", "amber", "sage", "pink", "coral", "periwinkle", "chalk"};
    private static final String[] ALIASES = {"LauncherTeal", "LauncherLime", "LauncherViolet", "LauncherApricot", "LauncherAmber", "LauncherSage", "LauncherPink", "LauncherCoral", "LauncherPeriwinkle", "LauncherChalk"};
    /** Entries of older versions; always switched off once a current one is on. */
    private static final String[] OLD_ALIASES = {"LauncherTealOled", "LauncherLimeOled", "LauncherVioletOled", "LauncherApricotOled", "LauncherAmberOled", "LauncherSageOled", "LauncherPinkOled", "LauncherCoralOled", "LauncherPeriwinkleOled", "LauncherChalkOled"};

    @PluginMethod
    public void set(PluginCall call) {
        String icon = call.getString("icon");
        int chosen = -1;
        for (int i = 0; i < KEYS.length; i++) {
            if (KEYS[i].equals(icon)) chosen = i;
        }
        if (chosen < 0) {
            call.reject("unknown icon: " + icon);
            return;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            pm.setComponentEnabledSetting(
                new ComponentName(pkg, pkg + "." + ALIASES[chosen]),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP);
            for (int i = 0; i < ALIASES.length; i++) {
                if (i != chosen) disable(pm, pkg, ALIASES[i]);
            }
            for (String alias : OLD_ALIASES) disable(pm, pkg, alias);
            call.resolve();
        } catch (Exception e) {
            call.reject("could not change the icon: " + e.getMessage());
        }
    }

    private static void disable(PackageManager pm, String pkg, String alias) {
        pm.setComponentEnabledSetting(
            new ComponentName(pkg, pkg + "." + alias),
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP);
    }
}
