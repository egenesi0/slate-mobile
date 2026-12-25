package com.egenesio.slate.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Redraws the widgets when time has moved on: the alarm of WidgetUpdater, a new clock or time zone, an app update. The words come from the app, so a new phone language shows when Slate is next opened. */
public class WidgetRefreshReceiver extends BroadcastReceiver {

    static final String ACTION_REFRESH = "com.egenesio.slate.widget.REFRESH";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        switch (action) {
            case ACTION_REFRESH:
            case Intent.ACTION_TIME_CHANGED:
            case Intent.ACTION_TIMEZONE_CHANGED:
            case Intent.ACTION_LOCALE_CHANGED:
            case Intent.ACTION_MY_PACKAGE_REPLACED:
                WidgetUpdater.updateAll(context, goAsync());
                break;
        }
    }
}
