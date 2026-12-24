package com.egenesio.slate.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

/** What the five widgets have in common. Each one is a class of its own because the launcher lists classes. */
public abstract class SlateWidget extends AppWidgetProvider {

    private final WidgetKind kind;

    SlateWidget(WidgetKind kind) {
        this.kind = kind;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetUpdater.update(context, kind, ids, goAsync());
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        WidgetUpdater.update(context, kind, new int[] {id}, goAsync());
    }

    /** The last one of this kind is gone. */
    @Override
    public void onDisabled(Context context) {
        WidgetUpdater.update(context, kind, new int[0], goAsync());
    }
}
