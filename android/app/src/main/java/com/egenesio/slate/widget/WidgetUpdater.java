package com.egenesio.slate.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.hardware.display.DisplayManager;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.SizeF;
import android.view.Display;
import android.widget.RemoteViews;
import androidx.annotation.RequiresApi;
import com.egenesio.slate.MainActivity;
import com.egenesio.slate.R;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.GregorianCalendar;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Draws the placed widgets, one update at a time and off the main thread, and sets the alarm for the next change. */
public final class WidgetUpdater {

    private static final String TAG = "SlateWidgets";
    private static final int BYTES_PER_PIXEL = 4;
    /** The system refuses a widget whose pictures take more than 1.5 screens; this is the part of that used at most. */
    private static final float SCREENS = 1.5f * 0.7f;
    private static final long ALARM_WINDOW = 10 * 60_000L;

    private static final ThreadPoolExecutor WORKER = new ThreadPoolExecutor(1, 1, 10, TimeUnit.SECONDS, new LinkedBlockingQueue<>(), (task) -> new Thread(task, "slate-widgets"));
    static {
        WORKER.allowCoreThreadTimeOut(true);
    }

    private WidgetUpdater() {}

    // ---- entry points

    /** Keeps what the app wrote, redraws every widget, then runs `done`. */
    public static void store(Context context, String json, Runnable done) {
        Context app = context.getApplicationContext();
        WORKER.execute(() -> {
            try {
                Snapshot.store(app, json);
                redraw(app, null, null);
            } catch (RuntimeException e) {
                Log.w(TAG, "update failed", e);
            } finally {
                done.run();
            }
        });
    }

    static void updateAll(Context context, BroadcastReceiver.PendingResult broadcast) {
        run(context, null, null, broadcast);
    }

    static void update(Context context, WidgetKind kind, int[] ids, BroadcastReceiver.PendingResult broadcast) {
        run(context, kind, ids, broadcast);
    }

    private static void run(Context context, WidgetKind kind, int[] ids, BroadcastReceiver.PendingResult broadcast) {
        Context app = context.getApplicationContext();
        WORKER.execute(() -> {
            try {
                redraw(app, kind, ids);
            } catch (RuntimeException e) {
                Log.w(TAG, "update failed", e);
            } finally {
                if (broadcast != null) broadcast.finish();
            }
        });
    }

    /** The class behind a widget key of the app; null when there is none. */
    public static ComponentName provider(Context context, String key) {
        WidgetKind kind = WidgetKind.of(key);
        return kind == null ? null : new ComponentName(context, kind.provider);
    }

    // ---- drawing

    /** The given widgets, or every one when `only` is null. */
    static void redraw(Context context, WidgetKind only, int[] onlyIds) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        Snapshot snapshot = Snapshot.load(context);
        WidgetModel model = new WidgetModel(snapshot, new GregorianCalendar());
        Set<WidgetKind> placed = EnumSet.noneOf(WidgetKind.class);
        for (WidgetKind kind : WidgetKind.values()) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, kind.provider));
            if (ids != null && ids.length > 0) placed.add(kind);
            if (only != null) ids = only == kind ? onlyIds : null;
            if (ids == null) continue;
            for (int id : ids) update(context, manager, id, kind, model, snapshot);
        }
        schedule(context, model, placed);
    }

    private static void update(Context context, AppWidgetManager manager, int id, WidgetKind kind, WidgetModel model, Snapshot snapshot) {
        long budget = budget(context);
        // The second try is for a phone that is short of memory or stricter than expected.
        for (long bytes : new long[] {budget, budget / 4}) {
            try {
                manager.updateAppWidget(id, build(context, kind, manager.getAppWidgetOptions(id), model, snapshot, bytes));
                return;
            } catch (OutOfMemoryError | RuntimeException e) {
                Log.w(TAG, "could not draw " + kind.key, e);
            }
        }
    }

    static RemoteViews build(Context context, WidgetKind kind, Bundle options, WidgetModel model, Snapshot snapshot, long budget) {
        String theme = snapshot == null ? "system" : snapshot.theme;
        boolean system = !theme.equals("dark") && !theme.equals("light");
        boolean dark = theme.equals("dark");

        List<SizeF> sizes = sizes(context, kind, options);
        float density = context.getResources().getDisplayMetrics().density;
        float scale = fit(sizes, system ? 2 : 1, density, budget);
        String summary = model.snapshot == null ? openText(context, model) : model.summary(kind);

        Map<SizeF, RemoteViews> views = new LinkedHashMap<>();
        for (SizeF size : sizes) views.put(size, view(context, kind, model, size, scale, dark, system, summary));
        if (views.size() == 1) return views.values().iterator().next();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return new RemoteViews(views);
        // Older phones know two sizes; the current one is first in the list.
        SizeF a = sizes.get(0);
        SizeF b = sizes.get(1);
        boolean landscapeFirst = a.getWidth() > b.getWidth();
        return new RemoteViews(views.get(landscapeFirst ? a : b), views.get(landscapeFirst ? b : a));
    }

    private static String openText(Context context, WidgetModel model) {
        return model.openText.isEmpty() ? context.getString(R.string.widget_open) : model.openText;
    }

    private static RemoteViews view(Context context, WidgetKind kind, WidgetModel model, SizeF size, float scale, boolean dark, boolean both, String summary) {
        boolean clipped = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
        RemoteViews views = new RemoteViews(context.getPackageName(), both && !clipped ? R.layout.slate_widget_themed : R.layout.slate_widget);
        float radius = clipped ? 0 : context.getResources().getDimension(R.dimen.widget_radius) / context.getResources().getDisplayMetrics().density;
        if (both && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            themed(views, context, kind, model, size, scale);
        } else if (both) {
            views.setImageViewBitmap(R.id.widget_image, WidgetRenderer.draw(context, kind, model, false, size.getWidth(), size.getHeight(), scale, radius));
            views.setImageViewBitmap(R.id.widget_image_night, WidgetRenderer.draw(context, kind, model, true, size.getWidth(), size.getHeight(), scale, radius));
        } else {
            views.setImageViewBitmap(R.id.widget_image, WidgetRenderer.draw(context, kind, model, dark, size.getWidth(), size.getHeight(), scale, radius));
            if (clipped) {
                views.setInt(R.id.widget_image, "setBackgroundColor", WidgetRenderer.ground(kind, model, Palette.of(dark, model.snapshot)));
            } else {
                // The picture has its own corners.
                views.setInt(android.R.id.background, "setBackgroundResource", 0);
            }
        }
        views.setContentDescription(android.R.id.background, summary);
        views.setOnClickPendingIntent(android.R.id.background, openApp(context));
        return views;
    }

    /** Both themes at once, so a switch needs no redraw. */
    @RequiresApi(Build.VERSION_CODES.S)
    private static void themed(RemoteViews views, Context context, WidgetKind kind, WidgetModel model, SizeF size, float scale) {
        Bitmap light = WidgetRenderer.draw(context, kind, model, false, size.getWidth(), size.getHeight(), scale, 0);
        Bitmap dark = WidgetRenderer.draw(context, kind, model, true, size.getWidth(), size.getHeight(), scale, 0);
        views.setIcon(R.id.widget_image, "setImageIcon", Icon.createWithBitmap(light), Icon.createWithBitmap(dark));
        views.setColorInt(R.id.widget_image, "setBackgroundColor",
            WidgetRenderer.ground(kind, model, Palette.of(false, model.snapshot)),
            WidgetRenderer.ground(kind, model, Palette.of(true, model.snapshot)));
    }

    private static PendingIntent openApp(Context context) {
        Intent intent = new Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .setClass(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // ---- sizes and memory

    /** The sizes in dp the launcher may show, the one for the way the phone is held now first. */
    static List<SizeF> sizes(Context context, WidgetKind kind, Bundle options) {
        boolean landscape = context.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        int minW = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        int minH = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        int maxW = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH);
        int maxH = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        SizeF tall = size(minW, maxH > 0 ? maxH : minH);
        SizeF wide = size(maxW > 0 ? maxW : minW, minH);
        SizeF current = landscape ? wide : tall;

        List<SizeF> out = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && options != null) {
            List<SizeF> listed = options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            if (listed != null) {
                for (SizeF s : listed) {
                    SizeF size = s == null ? null : size(s.getWidth(), s.getHeight());
                    if (size != null && !out.contains(size) && out.size() < 16) out.add(size);
                }
            }
        }
        if (out.isEmpty()) {
            if (tall != null) out.add(tall);
            if (wide != null && !wide.equals(tall)) out.add(wide);
        }
        if (out.isEmpty()) out.add(new SizeF(kind.width, kind.height));
        if (current != null && out.size() > 1) {
            SizeF nearest = out.get(0);
            for (SizeF s : out) if (distance(s, current) < distance(nearest, current)) nearest = s;
            out.remove(nearest);
            out.add(0, nearest);
        }
        return out;
    }

    private static SizeF size(float width, float height) {
        return width < 1 || height < 1 ? null : new SizeF(Math.min(width, 1600), Math.min(height, 1600));
    }

    private static float distance(SizeF a, SizeF b) {
        return Math.abs(a.getWidth() - b.getWidth()) + Math.abs(a.getHeight() - b.getHeight());
    }

    static long budget(Context context) {
        DisplayMetrics metrics = new DisplayMetrics();
        DisplayManager displays = (DisplayManager) context.getSystemService(Context.DISPLAY_SERVICE);
        Display display = displays == null ? null : displays.getDisplay(Display.DEFAULT_DISPLAY);
        if (display == null) metrics = context.getResources().getDisplayMetrics();
        else display.getRealMetrics(metrics);
        return (long) (SCREENS * metrics.widthPixels * metrics.heightPixels * BYTES_PER_PIXEL);
    }

    static long bytes(List<SizeF> sizes, int themes, float scale) {
        long total = 0;
        for (SizeF s : sizes) {
            total += (long) WidgetRenderer.pixels(s.getWidth(), scale) * WidgetRenderer.pixels(s.getHeight(), scale) * BYTES_PER_PIXEL * themes;
        }
        return total;
    }

    /** Drops the last sizes until the pictures fit the budget; if one is still too much, draws it at a lower scale. */
    static float fit(List<SizeF> sizes, int themes, float density, long budget) {
        while (sizes.size() > 1 && bytes(sizes, themes, density) > budget) sizes.remove(sizes.size() - 1);
        long total = bytes(sizes, themes, density);
        return total <= budget ? density : (float) (density * 0.99 * Math.sqrt((double) budget / total));
    }

    // ---- the next redraw

    /** One alarm for the next moment a widget looks different. It never wakes the phone. */
    static void schedule(Context context, WidgetModel model, Set<WidgetKind> placed) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Intent intent = new Intent(context, WidgetRefreshReceiver.class).setAction(WidgetRefreshReceiver.ACTION_REFRESH);
        PendingIntent refresh = PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (placed.isEmpty()) alarms.cancel(refresh);
        else alarms.setWindow(AlarmManager.RTC, model.nextChange(placed), ALARM_WINDOW, refresh);
    }
}
