package com.egenesio.slate.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.AlarmManager;
import android.app.Application;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.graphics.drawable.BitmapDrawable;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.RemoteViews;
import com.egenesio.slate.R;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.shadows.ShadowAlarmManager;
import org.robolectric.shadows.ShadowAppWidgetManager;

@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = {28, 36}, qualifiers = "w411dp-h891dp-xxhdpi")
public class WidgetUpdaterTest {

    private final Application app = RuntimeEnvironment.getApplication();
    private final AppWidgetManager manager = AppWidgetManager.getInstance(app);
    private final ShadowAppWidgetManager widgets = shadowOf(manager);

    @Before
    public void allowBinding() {
        widgets.setAllowedToBindAppWidgets(true);
    }

    private int place(int id, WidgetKind kind) {
        manager.bindAppWidgetIdIfAllowed(id, new ComponentName(app, kind.provider));
        return id;
    }

    private static Bundle options(float... sizes) {
        Bundle options = new Bundle();
        ArrayList<SizeF> list = new ArrayList<>();
        for (int i = 0; i < sizes.length; i += 2) list.add(new SizeF(sizes[i], sizes[i + 1]));
        options.putParcelableArrayList("appWidgetSizes", list);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, (int) sizes[0]);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, (int) sizes[1]);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, (int) sizes[sizes.length - 2]);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, (int) sizes[sizes.length - 1]);
        return options;
    }

    private RemoteViews build(WidgetKind kind, String json, Bundle options) {
        Snapshot snapshot = Snapshot.parse(json);
        WidgetModel model = new WidgetModel(snapshot, Samples.now());
        return WidgetUpdater.build(app, kind, options, model, snapshot, WidgetUpdater.budget(app));
    }

    private void assertShows(RemoteViews views) {
        View root = views.apply(app, new FrameLayout(app));
        ImageView image = root.findViewById(R.id.widget_image);
        assertTrue(image.getDrawable() instanceof BitmapDrawable);
        assertTrue(root.getContentDescription().length() > 0);
        assertTrue(root.hasOnClickListeners());
    }

    @Test
    public void everyWidgetCanBeShown() {
        String json = Samples.json("en");
        String[] stored = {json, json.replace("\"theme\": \"system\"", "\"theme\": \"light\""), null, "{broken"};
        for (WidgetKind kind : WidgetKind.values()) {
            for (String snapshot : stored) {
                assertShows(build(kind, snapshot, null));
                assertShows(build(kind, snapshot, new Bundle()));
                assertShows(build(kind, snapshot, options(180, 196, 320, 110)));
            }
        }
    }

    @Test
    @Config(sdk = 28)
    public void beforeAndroid12TheLayoutPicksTheTheme() {
        assertThemes(View.VISIBLE, View.GONE);
    }

    @Test
    @Config(sdk = 28, qualifiers = "w411dp-h891dp-night-xxhdpi")
    public void beforeAndroid12TheLayoutPicksTheThemeAtNight() {
        assertThemes(View.GONE, View.VISIBLE);
    }

    private void assertThemes(int light, int dark) {
        View root = build(WidgetKind.MONTH, Samples.json("en"), null).apply(app, new FrameLayout(app));
        ImageView day = root.findViewById(R.id.widget_image);
        ImageView night = root.findViewById(R.id.widget_image_night);
        assertEquals(light, day.getVisibility());
        assertEquals(dark, night.getVisibility());
        assertNotNull(day.getDrawable());
        assertNotNull(night.getDrawable());
    }

    @Test
    public void picturesStayUnderTheLimit() throws Exception {
        long limit = 6L * 1233 * 2673;
        assertTrue(WidgetUpdater.budget(app) <= limit * 0.701);
        for (WidgetKind kind : WidgetKind.values()) {
            RemoteViews views = build(kind, Samples.json("en").replace("\"system\"", "\"dark\""), options(400, 640, 860, 300, 700, 700));
            Object bytes = RemoteViews.class.getMethod("estimateMemoryUsage").invoke(views);
            assertTrue(kind + ": " + bytes, ((Number) bytes).longValue() <= limit * 0.701);
        }
    }

    @Test
    public void sizesAreDroppedBeforeTheScale() {
        List<SizeF> sizes = new ArrayList<>(Arrays.asList(new SizeF(380, 396), new SizeF(700, 200)));
        long one = WidgetUpdater.bytes(sizes.subList(0, 1), 2, 3);
        assertEquals(3, WidgetUpdater.fit(sizes, 2, 3, one * 3), 0);
        assertEquals(2, sizes.size());
        assertEquals(3, WidgetUpdater.fit(sizes, 2, 3, one), 0);
        assertEquals(1, sizes.size());
        float scale = WidgetUpdater.fit(sizes, 2, 3, one / 3);
        assertTrue(scale < 3 && WidgetUpdater.bytes(sizes, 2, scale) <= one / 3);
    }

    @Test
    public void theCurrentSizeComesFirst() {
        List<SizeF> sizes = WidgetUpdater.sizes(app, WidgetKind.TODAY, options(380, 196, 640, 120));
        assertEquals(new SizeF(380, 196), sizes.get(0));
        assertEquals(2, sizes.size());
        assertEquals(Arrays.asList(new SizeF(182, 196)), WidgetUpdater.sizes(app, WidgetKind.NEXT, null));
    }

    @Test
    @Config(qualifiers = "w891dp-h411dp-land-xxhdpi")
    public void inLandscapeTheWideSizeComesFirst() {
        assertEquals(new SizeF(640, 120), WidgetUpdater.sizes(app, WidgetKind.TODAY, options(380, 196, 640, 120)).get(0));
    }

    @Test
    public void updatingDrawsAndSetsOneAlarm() throws Exception {
        int id = place(7, WidgetKind.NEXT);
        place(8, WidgetKind.MONTH);
        CountDownLatch done = new CountDownLatch(1);
        WidgetUpdater.store(app, Samples.json("en"), done::countDown);
        assertTrue(done.await(60, TimeUnit.SECONDS));
        assertNotNull(Snapshot.load(app));
        assertNotNull(widgets.getViewFor(id).findViewById(R.id.widget_image));

        ShadowAlarmManager alarms = shadowOf((AlarmManager) app.getSystemService(Application.ALARM_SERVICE));
        WidgetUpdater.redraw(app, null, null);
        assertEquals(1, alarms.getScheduledAlarms().size());
        ShadowAlarmManager.ScheduledAlarm alarm = alarms.getScheduledAlarms().get(0);
        assertEquals(AlarmManager.RTC, alarm.getType());
        assertTrue(alarm.getTriggerAtMs() > System.currentTimeMillis());
    }

    @Test
    public void theAlarmIsCancelledWithoutWidgets() {
        ShadowAlarmManager alarms = shadowOf((AlarmManager) app.getSystemService(Application.ALARM_SERVICE));
        WidgetModel model = new WidgetModel(Samples.snapshot("en"), Samples.now());
        WidgetUpdater.schedule(app, model, java.util.EnumSet.of(WidgetKind.WEEK));
        assertEquals(1, alarms.getScheduledAlarms().size());
        WidgetUpdater.redraw(app, WidgetKind.WEEK, new int[0]);
        assertEquals(0, alarms.getScheduledAlarms().size());
    }

    @Test
    public void nothingStoredOrSomethingBroken() {
        int id = place(9, WidgetKind.TODAY);
        assertNull(Snapshot.load(app));
        WidgetUpdater.redraw(app, null, null);
        assertEquals("Open Slate", widgets.getViewFor(id).getContentDescription().toString());
        Snapshot.store(app, "{\"v\":1,\"days\":");
        WidgetUpdater.redraw(app, WidgetKind.TODAY, new int[] {id});
        assertEquals("Open Slate", widgets.getViewFor(id).getContentDescription().toString());
    }
}
