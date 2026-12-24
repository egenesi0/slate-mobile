package com.egenesio.slate.widget;

import com.egenesio.slate.widget.Snapshot.Item;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.GregorianCalendar;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** What each widget says at one moment. Only logic, no drawing; the rules are in docs/widgets.md. */
final class WidgetModel {

    private static final int DAY = Snapshot.DAY;
    private static final int MAX_CHIPS = 4;
    private static final int MAX_SEGMENTS = 6;
    private static final int QUARTER = 15;

    enum State { RUNNING, UPCOMING, OFF, NONE }

    static final class Next {
        State state = State.NONE;
        String label = "";
        String name = "";
        String detail = "";
        /** Kept whole at the end of `detail` when that is too long: the day of the next shift. */
        String detailEnd = "";
        /** The longer form for a wide widget. */
        String wideDetail = "";
        Item shift;
        float progress;
        /** Day numbers from today, on days off. */
        int[] chips = new int[0];
    }

    static final class DayRow {
        String weekday;
        String letter;
        int number;
        boolean today;
        List<Item> items;

        boolean hasShift() {
            for (Item item : items) if (item.shift) return true;
            return false;
        }
    }

    static final class MonthDay {
        int number;
        boolean today;
        /** The first shift that starts on it, or null. */
        Item shift;
    }

    static final class Month {
        String name;
        /** Empty cells before the first. */
        int lead;
        List<MonthDay> days = new ArrayList<>();
        String sum;

        int rows() {
            return (lead + days.size() + 6) / 7;
        }
    }

    static final class HoursPart {
        String name;
        int color;
        /** Null for the line that stands for several shifts. */
        String icon;
        int minutes;
        String value;
    }

    static final class Hours {
        String total;
        List<HoursPart> segments = new ArrayList<>();
        List<HoursPart> lines = new ArrayList<>();
    }

    /** Null when the widgets can only ask to open the app. */
    final Snapshot snapshot;
    /** What they say then; empty before the app has ever run. */
    final String openText;
    final int minute;
    private final Calendar now;
    /** Noon today: adding days to it is never upset by a clock change. */
    private final Calendar noon;
    private final int weekdayToday;

    WidgetModel(Snapshot snapshot, Calendar now) {
        this.now = now;
        minute = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        noon = new GregorianCalendar(now.getTimeZone(), Locale.ROOT);
        noon.clear();
        noon.set(now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH), 12, 0);
        weekdayToday = weekday(noon);
        openText = snapshot == null ? "" : snapshot.text("open");
        this.snapshot = snapshot != null && key(noon).compareTo(snapshot.to) > 0 ? null : snapshot;
    }

    /** 0 = Monday. */
    private static int weekday(Calendar c) {
        return (c.get(Calendar.DAY_OF_WEEK) + 5) % 7;
    }

    private static String key(Calendar c) {
        return c.get(Calendar.YEAR) + "-" + two(c.get(Calendar.MONTH) + 1) + "-" + two(c.get(Calendar.DAY_OF_MONTH));
    }

    private static String two(int n) {
        return n < 10 ? "0" + n : String.valueOf(n);
    }

    private Calendar plus(int days) {
        Calendar c = (Calendar) noon.clone();
        c.add(Calendar.DAY_OF_MONTH, days);
        return c;
    }

    static String time(int minutes) {
        int m = minutes % DAY;
        return two(m / 60) + ":" + two(m % 60);
    }

    static String length(int minutes) {
        if (minutes < 60) return minutes + " min";
        return minutes / 60 + "h" + (minutes % 60 == 0 ? "" : " " + minutes % 60);
    }

    private String hours(int minutes) {
        NumberFormat format = NumberFormat.getNumberInstance(snapshot.locale);
        format.setMaximumFractionDigits(1);
        format.setGroupingUsed(false);
        format.setRoundingMode(java.math.RoundingMode.HALF_UP);
        return format.format(minutes / 60.0);
    }

    /** "15h", "15u" in Dutch: the unit is the one the month's sum uses. */
    private String hoursWithUnit(int minutes) {
        String sum = snapshot.text("sumOne");
        int at = sum.indexOf("{h}");
        return hours(minutes) + (at < 0 ? "h" : sum.substring(at + 3).trim());
    }

    private String dayName(int daysAhead) {
        if (daysAhead == 0) return snapshot.text("today");
        if (daysAhead == 1) return snapshot.text("tomorrow");
        Calendar c = plus(daysAhead);
        return snapshot.weekdays[weekday(c)] + " " + c.get(Calendar.DAY_OF_MONTH);
    }

    Next next() {
        Next out = new Next();
        List<Item> today = snapshot.day(key(noon));
        for (Item item : today) {
            if (item.shift && item.start <= minute && minute < item.end) return running(item);
        }
        for (int ahead = 0; ; ahead++) {
            String key = key(plus(ahead));
            if (key.compareTo(snapshot.to) > 0) break;
            for (Item item : snapshot.day(key)) {
                if (!item.startsShift() || (ahead == 0 && item.start <= minute)) continue;
                return ahead >= 2 && !row(0).hasShift() ? daysOff(item, ahead) : upcoming(item, ahead);
            }
        }
        out.name = snapshot.text("noShifts");
        out.detail = out.wideDetail = snapshot.text("placeOne");
        return out;
    }

    private Next running(Item shift) {
        int left = shift.continued ? shift.end - minute : shift.start + shift.length - minute;
        Next out = new Next();
        out.state = State.RUNNING;
        out.shift = shift;
        out.label = snapshot.text("now");
        out.name = shift.name;
        out.detail = snapshot.text("until", "time", time(shift.endTime()));
        out.wideDetail = snapshot.text("untilLeft", "time", time(shift.endTime())).replace("{left}", length(left));
        out.progress = Math.max(0, Math.min(1, (shift.length - left) / (float) shift.length));
        return out;
    }

    private Next upcoming(Item shift, int ahead) {
        Next out = new Next();
        out.state = State.UPCOMING;
        out.shift = shift;
        out.label = dayName(ahead);
        out.name = shift.name;
        out.detail = snapshot.text("range", "start", time(shift.start)).replace("{end}", time(shift.start + shift.length));
        out.wideDetail = out.detail;
        return out;
    }

    private Next daysOff(Item shift, int ahead) {
        Next out = new Next();
        out.state = State.OFF;
        out.shift = shift;
        out.label = snapshot.text("dayOff");
        out.name = snapshot.text("days", "n", String.valueOf(ahead));
        out.detailEnd = ", " + dayName(ahead);
        out.detail = shift.name + out.detailEnd;
        out.wideDetail = out.detail;
        out.chips = new int[Math.min(ahead, MAX_CHIPS)];
        for (int i = 0; i < out.chips.length; i++) out.chips[i] = plus(i).get(Calendar.DAY_OF_MONTH);
        return out;
    }

    private DayRow row(int ahead) {
        Calendar c = plus(ahead);
        DayRow row = new DayRow();
        row.weekday = snapshot.weekdays[weekday(c)];
        row.letter = snapshot.weekdayLetters[weekday(c)];
        row.number = c.get(Calendar.DAY_OF_MONTH);
        row.today = ahead == 0;
        row.items = snapshot.day(key(c));
        return row;
    }

    DayRow today() {
        return row(0);
    }

    /** Monday to Sunday of this week. */
    List<DayRow> week() {
        List<DayRow> rows = new ArrayList<>();
        for (int i = 0; i < 7; i++) rows.add(row(i - weekdayToday));
        return rows;
    }

    /** "06:00 – 14:00", "Until 06:00", "All day". */
    String times(Item item) {
        if (item.allDay()) return snapshot.text("allDay");
        if (item.continued) return snapshot.text("until", "time", time(item.end));
        return time(item.start) + " – " + time(item.endTime());
    }

    /** The same for a narrow line. */
    String shortTimes(Item item) {
        if (item.allDay()) return "";
        return item.continued ? "– " + time(item.end) : time(item.start);
    }

    Month month() {
        Month out = new Month();
        Calendar first = (Calendar) noon.clone();
        first.set(Calendar.DAY_OF_MONTH, 1);
        SimpleDateFormat format = new SimpleDateFormat("LLLL", snapshot.locale);
        format.setTimeZone(noon.getTimeZone());
        out.name = capitalised(format.format(first.getTime()));
        out.lead = weekday(first);
        int today = noon.get(Calendar.DAY_OF_MONTH);
        int count = 0;
        int minutes = 0;
        for (int n = 1; n <= noon.getActualMaximum(Calendar.DAY_OF_MONTH); n++) {
            MonthDay day = new MonthDay();
            day.number = n;
            day.today = n == today;
            for (Item item : snapshot.day(key(plus(n - today)))) {
                if (!item.startsShift()) continue;
                if (day.shift == null) day.shift = item;
                count++;
                minutes += item.paid;
            }
            out.days.add(day);
        }
        out.sum = snapshot.text(count == 1 ? "sumOne" : "sum", "n", String.valueOf(count)).replace("{h}", hours(minutes));
        return out;
    }

    private String capitalised(String s) {
        if (s.isEmpty()) return s;
        int end = s.offsetByCodePoints(0, 1);
        return s.substring(0, end).toUpperCase(snapshot.locale) + s.substring(end);
    }

    Hours hours() {
        Map<String, HoursPart> byShift = new LinkedHashMap<>();
        int total = 0;
        for (DayRow day : week()) {
            for (Item item : day.items) {
                if (!item.startsShift() || item.paid == 0) continue;
                HoursPart part = byShift.get(item.id);
                if (part == null) byShift.put(item.id, part = part(item.name, item.color, item.icon));
                part.minutes += item.paid;
                total += item.paid;
            }
        }
        List<HoursPart> parts = new ArrayList<>(byShift.values());
        Collections.sort(parts, (a, b) -> Integer.compare(b.minutes, a.minutes));
        Hours out = new Hours();
        out.total = hours(total);
        for (HoursPart part : parts) {
            part.value = hoursWithUnit(part.minutes);
            if (out.segments.size() < MAX_SEGMENTS) {
                HoursPart segment = part(part.name, part.color, part.icon);
                segment.minutes = part.minutes;
                out.segments.add(segment);
            } else {
                out.segments.get(MAX_SEGMENTS - 1).minutes += part.minutes;
            }
        }
        if (parts.size() <= 2) {
            out.lines = parts;
        } else {
            HoursPart others = part(snapshot.text("others", "n", String.valueOf(parts.size() - 1)), 0, null);
            others.minutes = total - parts.get(0).minutes;
            others.value = hoursWithUnit(others.minutes);
            out.lines.add(parts.get(0));
            out.lines.add(others);
        }
        return out;
    }

    private static HoursPart part(String name, int color, String icon) {
        HoursPart part = new HoursPart();
        part.name = name;
        part.color = color;
        part.icon = icon;
        return part;
    }

    /** What a screen reader says for the whole widget. */
    String summary(WidgetKind kind) {
        StringBuilder out = new StringBuilder();
        switch (kind) {
            case NEXT: {
                Next next = next();
                sentence(out, next.label);
                sentence(out, next.name);
                sentence(out, next.wideDetail);
                break;
            }
            case TODAY:
                sentence(out, spoken(today()));
                break;
            case WEEK:
                for (DayRow day : week()) sentence(out, spoken(day));
                break;
            case MONTH: {
                Month month = month();
                sentence(out, month.name);
                sentence(out, month.sum);
                break;
            }
            case HOURS: {
                Hours hours = hours();
                sentence(out, snapshot.text("paidWeek") + ": " + hours.total);
                for (HoursPart line : hours.lines) sentence(out, line.name + " " + line.value);
                break;
            }
        }
        return out.toString();
    }

    private String spoken(DayRow day) {
        StringBuilder out = new StringBuilder(day.weekday).append(' ').append(day.number).append(": ");
        if (day.items.isEmpty()) return out.append(snapshot.text(day.today ? "nothing" : "off")).toString();
        for (int i = 0; i < day.items.size(); i++) {
            Item item = day.items.get(i);
            out.append(i == 0 ? "" : ", ").append(item.name).append(' ').append(times(item));
        }
        return out.toString();
    }

    private static void sentence(StringBuilder out, String s) {
        if (s.isEmpty()) return;
        if (out.length() > 0) out.append(' ');
        out.append(s);
        if (!s.endsWith(".") && !s.endsWith("。")) out.append('.');
    }

    /** When the placed widgets next look different, in milliseconds. */
    long nextChange(Set<WidgetKind> placed) {
        int at = DAY;
        if (snapshot != null) {
            boolean line = placed.contains(WidgetKind.TODAY) || placed.contains(WidgetKind.WEEK);
            boolean next = placed.contains(WidgetKind.NEXT);
            if (line || (next && next().state == State.RUNNING)) at = Math.min(at, (minute / QUARTER + 1) * QUARTER);
            if (line || next) {
                for (Item item : snapshot.day(key(noon))) {
                    if (item.start > minute) at = Math.min(at, item.start);
                    if (item.end > minute) at = Math.min(at, item.end);
                }
            }
        }
        Calendar when = (Calendar) noon.clone();
        when.set(Calendar.HOUR_OF_DAY, 0);
        if (at == DAY) {
            when.add(Calendar.DAY_OF_MONTH, 1);
        } else {
            when.set(Calendar.HOUR_OF_DAY, at / 60);
            when.set(Calendar.MINUTE, at % 60);
        }
        // An hour the clock skips or repeats must not give a moment that has passed.
        return Math.max(when.getTimeInMillis(), now.getTimeInMillis() + 60_000);
    }
}
