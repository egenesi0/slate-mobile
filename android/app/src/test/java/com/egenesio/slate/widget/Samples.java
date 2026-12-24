package com.egenesio.slate.widget;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Calendar;
import java.util.GregorianCalendar;

/** The snapshots the app's own test writes (scripts/fixtures), and the moments they are looked at. */
final class Samples {

    private Samples() {}

    static String json(String locale) {
        try {
            File file = new File("../../scripts/fixtures/widget-snapshot-" + locale + ".json");
            return new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8);
        } catch (java.io.IOException e) {
            throw new AssertionError(e);
        }
    }

    static Snapshot snapshot(String locale) {
        return Snapshot.parse(json(locale));
    }

    /** A day of December 2026. */
    static Calendar at(int day, int hour, int minute) {
        return new GregorianCalendar(2026, Calendar.DECEMBER, day, hour, minute);
    }

    /** The sample's own moment: Wednesday 2 December 2026, 10:24. */
    static Calendar now() {
        return at(2, 10, 24);
    }

    static WidgetModel model(String locale, Calendar now) {
        return new WidgetModel(snapshot(locale), now);
    }
}
