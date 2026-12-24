package com.egenesio.slate.widget;

import static com.egenesio.slate.widget.Samples.at;
import static com.egenesio.slate.widget.Samples.model;
import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import com.egenesio.slate.widget.WidgetModel.State;
import java.util.Calendar;
import java.util.EnumSet;
import java.util.GregorianCalendar;
import java.util.List;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 36)
public class WidgetModelTest {

    private static WidgetModel.Next next(Calendar now) {
        return model("en", now).next();
    }

    @Test
    public void runningShift() {
        WidgetModel.Next next = next(Samples.now());
        assertEquals(State.RUNNING, next.state);
        assertEquals("Now", next.label);
        assertEquals("Morning", next.name);
        assertEquals("Until 14:00", next.detail);
        assertEquals("Until 14:00, 3h 36 left", next.wideDetail);
        assertEquals(264 / 480f, next.progress, 0.001);
    }

    @Test
    public void nightRunsPastMidnight() {
        WidgetModel.Next before = next(at(3, 23, 0));
        assertEquals("Until 06:00, 7h left", before.wideDetail);
        assertEquals(60 / 480f, before.progress, 0.001);
        WidgetModel.Next after = next(at(4, 5, 30));
        assertEquals(State.RUNNING, after.state);
        assertEquals("Until 06:00, 30 min left", after.wideDetail);
        assertEquals(450 / 480f, after.progress, 0.001);
    }

    @Test
    public void upcomingShift() {
        assertEquals("Today", next(at(4, 6, 0)).label);
        WidgetModel.Next tomorrow = next(at(2, 14, 0));
        assertEquals(State.UPCOMING, tomorrow.state);
        assertEquals("Tomorrow", tomorrow.label);
        assertEquals("Night", tomorrow.name);
        assertEquals("22:00 to 06:00", tomorrow.detail);
        // The shift that ended this morning keeps today from being a day off.
        WidgetModel.Next later = next(at(5, 9, 0));
        assertEquals(State.UPCOMING, later.state);
        assertEquals("Mon 7", later.label);
    }

    @Test
    public void daysOff() {
        Snapshot sample = Samples.snapshot("en");
        sample.day("2026-12-07").clear();
        WidgetModel.Next next = new WidgetModel(sample, at(6, 9, 0)).next();
        assertEquals(State.OFF, next.state);
        assertEquals("Day off", next.label);
        assertEquals("3 days", next.name);
        assertEquals("Morning, Wed 9", next.detail);
        assertArrayEquals(new int[] {6, 7, 8}, next.chips);
        // One day away is only "Tomorrow".
        assertEquals("Tomorrow", next(at(6, 9, 0)).label);
    }

    @Test
    public void nothingAhead() {
        WidgetModel.Next next = next(at(31, 23, 0));
        assertEquals(State.NONE, next.state);
        assertEquals("No shifts", next.name);
        assertEquals("Tap to place one.", next.detail);
    }

    @Test
    public void staleMissingOrCorrupt() {
        WidgetModel last = model("en", new GregorianCalendar(2027, Calendar.JUNE, 30, 23, 59));
        assertNotNull(last.snapshot);
        WidgetModel stale = model("en", new GregorianCalendar(2027, Calendar.JULY, 1, 0, 0));
        assertNull(stale.snapshot);
        assertEquals("Open Slate to update", stale.openText);
        String json = Samples.json("en");
        for (String bad : new String[] {null, "", "{", "[]", "null", "{\"v\":1}", json.substring(0, 900), json.replace("\"v\": 1", "\"v\": 2")}) {
            assertNull(Snapshot.parse(bad));
        }
        assertEquals("", new WidgetModel(null, Samples.now()).openText);
    }

    @Test
    public void damagedItemsAreSkipped() {
        String json = Samples.json("en").replaceFirst("\"2026-12-02\": \\[", "\"2026-12-02\": [null, 3, {}, {\"k\":\"s\",\"n\":\"x\"}, {\"k\":\"b\",\"n\":\"y\",\"c\":\"\",\"a\":-5,\"b\":9999},");
        List<Snapshot.Item> items = Snapshot.parse(json).day("2026-12-02");
        assertEquals(6, items.size());
        assertEquals(0, items.get(1).start);
        assertEquals(1440, items.get(1).end);
    }

    @Test
    public void today() {
        WidgetModel model = model("en", Samples.now());
        WidgetModel.DayRow day = model.today();
        assertEquals("Wed", day.weekday);
        assertEquals(2, day.number);
        assertTrue(day.hasShift());
        assertEquals("06:00 – 14:00", model.times(day.items.get(0)));
        WidgetModel night = model("en", at(4, 12, 0));
        assertEquals("Until 06:00", night.times(night.today().items.get(0)));
        assertEquals("22:00 – 06:00", night.times(night.today().items.get(1)));
        WidgetModel thursday = model("en", at(3, 12, 0));
        assertEquals("All day", thursday.times(thursday.today().items.get(1)));
        assertFalse(model("en", at(6, 12, 0)).today().hasShift());
    }

    @Test
    public void weekStartsOnMonday() {
        for (int day : new int[] {2, 6}) {
            List<WidgetModel.DayRow> week = model("en", at(day, 0, 0)).week();
            assertEquals(30, week.get(0).number);
            assertEquals("M", week.get(0).letter);
            assertEquals("Late", week.get(0).items.get(0).name);
            assertEquals(6, week.get(6).number);
            assertTrue(week.get(day == 2 ? 2 : 6).today);
        }
        assertEquals(7, model("en", at(7, 0, 0)).week().get(0).number);
    }

    @Test
    public void month() {
        WidgetModel.Month month = model("en", Samples.now()).month();
        assertEquals("December", month.name);
        assertEquals(1, month.lead);
        assertEquals(31, month.days.size());
        assertEquals(5, month.rows());
        assertEquals("22 shifts, 165h", month.sum);
        assertEquals("night", month.days.get(3).shift.icon);
        assertNull("only the end of a night", month.days.get(4).shift);
        assertEquals("Dicembre", model("it", Samples.now()).month().name);
        assertEquals("22 turni, 165h", model("it", Samples.now()).month().sum);
        // August 2027 is out of range, so take months inside it.
        assertEquals(6, model("en", new GregorianCalendar(2027, Calendar.MAY, 9)).month().rows());
        assertEquals(4, model("en", new GregorianCalendar(2027, Calendar.FEBRUARY, 9)).month().rows());
    }

    @Test
    public void hours() {
        WidgetModel.Hours hours = model("en", Samples.now()).hours();
        assertEquals("37.5", hours.total);
        assertEquals("37,5", model("it", Samples.now()).hours().total);
        assertEquals(3, hours.segments.size());
        assertEquals(2, hours.lines.size());
        assertEquals("15h", hours.lines.get(0).value);
        assertEquals("2 others", hours.lines.get(1).name);
        assertEquals("22.5h", hours.lines.get(1).value);
        WidgetModel.Hours none = model("en", new GregorianCalendar(2027, Calendar.MARCH, 3)).hours();
        assertEquals("0", none.total);
        assertTrue(none.segments.isEmpty());
        assertTrue(none.lines.isEmpty());
    }

    @Test
    public void summaries() {
        WidgetModel model = model("en", Samples.now());
        assertEquals("Now. Morning. Until 14:00, 3h 36 left.", model.summary(WidgetKind.NEXT));
        assertEquals("Wed 2: Morning 06:00 – 14:00, Dentist 15:00 – 15:30, Statistics 16:00 – 17:30, Gym 18:30 – 19:30.", model.summary(WidgetKind.TODAY));
        assertEquals("December. 22 shifts, 165h.", model.summary(WidgetKind.MONTH));
        assertEquals("Paid hours this week: 37.5. Morning 15h. 2 others 22.5h.", model.summary(WidgetKind.HOURS));
        assertTrue(model.summary(WidgetKind.WEEK).endsWith("Sun 6: Off."));
    }

    @Test
    public void nextChange() {
        EnumSet<WidgetKind> next = EnumSet.of(WidgetKind.NEXT);
        EnumSet<WidgetKind> month = EnumSet.of(WidgetKind.MONTH, WidgetKind.HOURS);
        assertChange(at(2, 10, 30), at(2, 10, 24), next);
        assertChange(at(2, 14, 0), at(2, 13, 50), next);
        assertChange(at(2, 15, 0), at(2, 14, 0), next);
        assertChange(at(2, 14, 15), at(2, 14, 0), EnumSet.of(WidgetKind.WEEK));
        assertChange(at(3, 0, 0), at(2, 10, 24), month);
        assertChange(at(3, 0, 0), at(2, 23, 50), EnumSet.of(WidgetKind.TODAY));
        assertEquals(at(3, 0, 0).getTimeInMillis(), new WidgetModel(null, Samples.now()).nextChange(next));
    }

    private static void assertChange(Calendar expected, Calendar now, EnumSet<WidgetKind> placed) {
        assertEquals(expected.getTimeInMillis(), model("en", now).nextChange(placed));
    }
}
