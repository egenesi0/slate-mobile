package com.egenesio.slate.widget;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.text.TextPaint;
import com.egenesio.slate.R;
import com.egenesio.slate.widget.Snapshot.Item;
import com.egenesio.slate.widget.WidgetModel.State;
import java.util.ArrayList;
import java.util.List;

/**
 * Draws one widget into a bitmap. Text in RemoteViews cannot use the app's
 * typeface, so the whole widget is one picture. Sizes are in dp; a widget
 * smaller than its layout needs is drawn smaller as a whole, so nothing is cut.
 */
final class WidgetRenderer {

    private static final float MAX_ZOOM = 1.6f;

    private final Pen pen;
    private final Palette colors;
    private final WidgetModel model;
    private float w;
    private float h;

    private WidgetRenderer(Pen pen, WidgetModel model, float w, float h) {
        this.pen = pen;
        this.colors = pen.palette;
        this.model = model;
        this.w = w;
        this.h = h;
    }

    /** `scale` is pixels per dp; `radius` rounds the corners in the picture, 0 when the layout does it. */
    static Bitmap draw(Context context, WidgetKind kind, WidgetModel model, boolean dark, float width, float height, float scale, float radius) {
        Bitmap bitmap = Bitmap.createBitmap(pixels(width, scale), pixels(height, scale), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Palette colors = Palette.of(dark, model.snapshot);
        Paint ground = new Paint(Paint.ANTI_ALIAS_FLAG);
        ground.setColor(ground(kind, model, colors));
        float r = radius * scale;
        canvas.drawRoundRect(new RectF(0, 0, bitmap.getWidth(), bitmap.getHeight()), r, r, ground);

        float zoom = zoom(kind, width, height);
        canvas.scale(scale * zoom, scale * zoom);
        WidgetRenderer renderer = new WidgetRenderer(new Pen(context, canvas, colors), model, width / zoom, height / zoom);
        if (model.snapshot == null) {
            renderer.open(model.openText.isEmpty() ? context.getString(R.string.widget_open) : model.openText);
            return bitmap;
        }
        switch (kind) {
            case NEXT: renderer.next(); break;
            case TODAY: renderer.today(); break;
            case WEEK: renderer.week(); break;
            case MONTH: renderer.month(); break;
            case HOURS: renderer.hours(); break;
        }
        return bitmap;
    }

    static int pixels(float dp, float scale) {
        return Math.max(1, Math.round(dp * scale));
    }

    /** The background: a running shift has the soft accent. */
    static int ground(WidgetKind kind, WidgetModel model, Palette colors) {
        boolean running = kind == WidgetKind.NEXT && model.snapshot != null && model.next().state == State.RUNNING;
        return running ? colors.soft : colors.bg;
    }

    private static boolean isBar(float w, float h) {
        return h < 134 && w >= 190;
    }

    /** Below 1 when the widget is smaller than its layout needs, above 1 on a much larger one. */
    private static float zoom(WidgetKind kind, float w, float h) {
        float minW = 104;
        float minH = 0;
        switch (kind) {
            case NEXT: minH = isBar(w, h) ? 78 : 92; break;
            case TODAY: minH = 98; break;
            case WEEK: minH = 100; break;
            case MONTH: minH = 100; break;
            case HOURS: minH = 96; break;
        }
        float small = Math.min(w / minW, h / minH);
        if (small < 1) return small;
        return Math.max(1, Math.min(MAX_ZOOM, Math.min(w / kind.width, h / kind.height) / 1.15f));
    }

    // ---- text that has to fit

    /** A name in Syne that has been fitted: one line, or two smaller ones. */
    private static final class Title {
        final List<String> lines = new ArrayList<>();
        final TextPaint paint;
        final float line;

        Title(TextPaint paint) {
            this.paint = paint;
            this.line = Pen.syneLine(paint.getTextSize());
        }

        float height() {
            return line * lines.size();
        }

        void draw(Pen pen, float x, float top, float width) {
            for (int i = 0; i < lines.size(); i++) pen.text(lines.get(i), x, top + i * line, line, width, paint);
        }
    }

    /** One line at `big`; else two at `small`; a single long word shrinks first. */
    private Title title(String s, float width, float big, float small, int maxLines) {
        boolean oneWord = s.trim().indexOf(' ') < 0;
        float floor = maxLines == 1 ? big * 0.64f : oneWord ? small : big;
        for (float size = big; ; size -= 0.5f) {
            Title t = new Title(Pen.syne(Math.max(size, floor), colors.text));
            boolean fits = t.paint.measureText(s) <= width;
            if (fits || (maxLines == 1 && size <= floor)) {
                t.lines.add(s);
                return t;
            }
            if (size <= floor) break;
        }
        float size = small;
        while (size > 12 && longestWord(s, Pen.syne(size, 0)) > width) size -= 0.5f;
        Title t = new Title(Pen.syne(size, colors.text));
        t.lines.addAll(wrap(s, width, maxLines, t.paint));
        return t;
    }

    private static float longestWord(String s, TextPaint p) {
        float longest = 0;
        for (String word : s.trim().split("\\s+")) longest = Math.max(longest, p.measureText(word));
        return longest;
    }

    /** Breaks at spaces, or inside a word that is longer than a line. The last line keeps the rest, to be cut when drawn. */
    private static List<String> wrap(String s, float width, int maxLines, TextPaint p) {
        List<String> lines = new ArrayList<>();
        String rest = s.trim();
        while (!rest.isEmpty()) {
            if (lines.size() == maxLines - 1 || p.measureText(rest) <= width) {
                lines.add(rest);
                break;
            }
            int fit = Math.max(1, p.breakText(rest, true, width, null));
            if (fit >= rest.length()) {
                lines.add(rest);
                break;
            }
            int cut = fit;
            if (rest.charAt(fit) != ' ') {
                int space = rest.lastIndexOf(' ', fit - 1);
                if (space > 0) cut = space;
                else if (Character.isLowSurrogate(rest.charAt(fit)) && fit > 1) cut = fit - 1;
            }
            lines.add(rest.substring(0, cut).trim());
            rest = rest.substring(cut).trim();
        }
        return lines;
    }

    private void lines(List<String> lines, float x, float top, float height, float width, TextPaint p) {
        for (int i = 0; i < lines.size(); i++) pen.text(lines.get(i), x, top + i * height, height, width, p);
    }

    // ---- no data

    private void open(String s) {
        TextPaint p = Pen.semibold(15, colors.text);
        List<String> lines = wrap(s, w - 28, 3, p);
        float line = Pen.line(15);
        float top = (h - lines.size() * line) / 2;
        for (int i = 0; i < lines.size(); i++) pen.centered(lines.get(i), w / 2, top + i * line, line, w - 28, p);
    }

    // ---- next shift

    private void next() {
        WidgetModel.Next next = model.next();
        if (isBar(w, h)) {
            bar(next);
            return;
        }
        boolean running = next.state == State.RUNNING;
        int second = running ? colors.softText : colors.mid;
        boolean off = next.state == State.OFF;
        boolean none = next.state == State.NONE;
        TextPaint label = Pen.semibold(13, second);
        TextPaint detail = Pen.medium(13, second);
        for (int step = w >= 160 ? 0 : 1; step < 2; step++) {
            boolean small = step == 1;
            float pad = small && !none ? 14 : 16;
            float width = w - 2 * pad;
            float mark = small ? 46 : 56;
            float markHeight = running ? mark + 4 : off ? mark - (small ? 6 : 10) : none ? mark - (small ? 2 : 4) : mark;
            Title name = title(next.name, width, none ? (small ? 18 : 21) : w < 140 ? 19 : small ? 21 : 25, small ? 15 : 18, 2);
            List<String> last = none ? wrap(next.detail, width, 2, detail) : null;
            float textHeight = name.height() + (none ? 3 + 17 * last.size() : 32);
            if (2 * pad + markHeight + 6 + textHeight > h) continue;

            if (running) pen.ring(next.shift.icon, next.progress, pad, pad, markHeight);
            else if (off) chips(next.chips, pad, pad, Math.min(small ? 25 : 30, (width - 12) / 4), markHeight);
            else if (none) pen.plusTile(pad, pad, markHeight);
            else pen.tile(next.shift, pad, pad, mark);
            float y = h - pad - textHeight;
            if (!none) {
                pen.text(next.label, pad, y, 16, width, label);
                y += 16;
            }
            name.draw(pen, pad, y, width);
            y += name.height();
            if (none) lines(last, pad, y + 3, 17, width, detail);
            else detail(next, next.detail, pad, y, 16, width, detail);
            return;
        }

        // Too low for that: the mark beside the label.
        float pad = 12;
        float width = w - 2 * pad;
        float mark = 28;
        if (running) pen.ring(next.shift.icon, next.progress, pad, pad, mark);
        else if (none) pen.plusTile(pad, pad, mark);
        else pen.tile(next.shift, pad, pad, mark);
        Pen.shrink(label, next.label, width - mark - 8, 0.8f);
        pen.text(next.label, pad + mark + 8, pad, mark, width - mark - 8, label);
        Title name = title(next.name, width, 19, 15, h - 2 * pad - mark - 4 - 16 >= 2 * Pen.syneLine(15) ? 2 : 1);
        float y = h - pad - 16;
        name.draw(pen, pad, y - name.height(), width);
        detail(next, next.detail, pad, y, 16, width, detail);
    }

    /** The low, wide form: words on the left, the mark on the right. */
    private void bar(WidgetModel.Next next) {
        boolean running = next.state == State.RUNNING;
        int second = running ? colors.softText : colors.mid;
        float pad = 18;
        float mark = Math.min(w < 240 ? 46 : 58, h - 24);
        float markWidth = mark;
        float markX = w - pad - mark;
        float markY = (h - mark) / 2;
        boolean chips = next.state == State.OFF && w >= 330;
        if (chips) {
            markWidth = next.chips.length * 34 - 4;
            chips(next.chips, w - pad - markWidth, (h - 46) / 2, 30, 46);
        } else if (running) {
            pen.ring(next.shift.icon, next.progress, markX, markY, mark);
        } else if (next.state == State.NONE) {
            pen.plusTile(markX, markY, mark);
        } else {
            pen.tile(next.shift, markX, markY, mark);
        }
        float width = w - 2 * pad - 14 - markWidth;
        TextPaint detail = Pen.medium(14, second);
        String last = w >= 300 && detail.measureText(next.wideDetail) <= width ? next.wideDetail : next.detail;
        Title name = title(next.name, width, 24, 17, h >= 96 ? 2 : 1);
        float label = next.label.isEmpty() ? 0 : 16;
        float y = (h - label - name.height() - 18) / 2;
        if (label > 0) pen.text(next.label, pad, y, label, width, Pen.semibold(13, second));
        name.draw(pen, pad, y + label, width);
        detail(next, last, pad, y + label + name.height(), 18, width, detail);
    }

    /** On days off the name gives way, so the day of the next shift stays readable. */
    private void detail(WidgetModel.Next next, String s, float x, float top, float height, float width, TextPaint p) {
        Pen.shrink(p, s, width, 0.8f);
        if (next.detailEnd.isEmpty() || p.measureText(s) <= width) {
            pen.text(s, x, top, height, width, p);
            return;
        }
        float end = p.measureText(next.detailEnd);
        float used = pen.text(next.shift.name, x, top, height, width - end, p);
        pen.text(next.detailEnd, x + used, top, height, end + 1, p);
    }

    private void chips(int[] days, float x, float y, float width, float height) {
        TextPaint number = Pen.syne(14, colors.text);
        for (int i = 0; i < days.length; i++) {
            float left = x + i * (width + 4);
            pen.round(left, y, width, height, 11, colors.card2);
            if (i == 0) pen.todayRing(left, y, width, height, 11, 2);
            pen.centered(String.valueOf(days[i]), left + width / 2, y + (height - 16) / 2, 16, width, number);
        }
    }

    // ---- today

    private void today() {
        WidgetModel.DayRow day = model.today();
        boolean low = h < 160;
        boolean narrow = w < 300;
        boolean stacked = w < 200;
        boolean hours = h >= 124;
        float side = stacked ? 14 : 16;
        float width = w - 2 * side;
        float top = low ? 12 : 14;
        float bar = low ? 18 : 22;
        float barY = h - (low ? 9 : 11) - (hours ? 18 : 0) - bar;
        TextPaint small = Pen.medium(13, colors.mid);
        TextPaint weekday = Pen.semibold(13, colors.mid);
        String note = day.hasShift() ? "" : model.snapshot.text("dayOff");

        float listX;
        float listY = top;
        if (stacked) {
            float used = pen.text(day.weekday, side, top + 3, 20, width, weekday) + 6;
            used += pen.withStop(String.valueOf(day.number), side + used, top, 24, width - used, Pen.syne(21, colors.text)) + 8;
            float noteWidth = small.measureText(note);
            if (noteWidth <= width - used) pen.text(note, side + width - noteWidth, top + 3, 20, noteWidth + 1, small);
            listX = side;
            listY = top + 24 + 4;
        } else {
            float column = narrow ? 46 : 62;
            float size = narrow ? 36 : 42;
            float number = Pen.syneLine(size);
            pen.text(day.weekday, side, top, 16, column, weekday);
            pen.withStop(String.valueOf(day.number), side, top + 14, number, column + 8, fitted(day.number, size, column));
            float left = barY - 6 - (top + 14 + number);
            List<String> words = wrap(note, column + 4, 2, small);
            if (!note.isEmpty() && words.size() * 16 <= left && longestWord(note, small) <= column + 4) {
                lines(words, side, top + 14 + number, 16, column + 4, small);
            }
            listX = side + column + (narrow ? 10 : 18);
        }
        items(day.items, listX, listY, side + width - listX, barY - 6 - listY, low, narrow);

        pen.dayLine(day.items, side, barY, width, bar, true);
        pen.nowDot(model.minute, side, barY, width);
        if (hours) {
            TextPaint p = Pen.medium(11, colors.mid);
            float y = barY + bar + 4;
            pen.text("00", side, y, 14, 40, p);
            for (int hour = w < 130 ? 12 : 6; hour < 24; hour += w < 130 ? 12 : 6) {
                pen.centered(hour < 10 ? "0" + hour : String.valueOf(hour), side + width * hour / 24, y, 14, 40, p);
            }
            pen.text("24", side + width - p.measureText("24"), y, 14, 40, p);
        }
    }

    /** The day's number, a little smaller when two digits and the full stop need it. */
    private TextPaint fitted(int number, float size, float width) {
        TextPaint p = Pen.syne(size, colors.text);
        float needed = p.measureText(number + ".");
        if (needed > width) p.setTextSize(size * width / needed);
        return p;
    }

    private void items(List<Item> items, float x, float y, float width, float height, boolean low, boolean narrow) {
        TextPaint small = Pen.medium(13, colors.mid);
        if (items.isEmpty()) {
            TextPaint p = Pen.medium(14, colors.mid);
            lines(wrap(model.snapshot.text("nothing"), width, height >= 38 ? 2 : 1, p), x, y + 2, 18, width, p);
            return;
        }
        float row = low ? 21 : 23;
        float gap = low ? 3 : 5;
        float tile = low ? 18 : 20;
        int max = Math.max(1, (int) ((height + gap + 0.5f) / (row + gap)));
        int shown = items.size() <= max ? items.size() : Math.max(1, max - 1);
        // With room for one line only, the item that matters now.
        int first = 0;
        if (max == 1) while (first < items.size() - 1 && !items.get(first).allDay() && items.get(first).end <= model.minute) first++;
        TextPaint name = Pen.semibold(14, colors.text);
        for (int i = 0; i < shown; i++) {
            Item item = items.get(first + i);
            float top = y + i * (row + gap);
            pen.tile(item, x, top + (row - tile) / 2, tile);
            float nameX = tile + 9;
            float room = width - nameX;
            String times = times(item, room, narrow, name, small);
            float timesWidth = small.measureText(times);
            if (!times.isEmpty()) pen.text(times, x + width - timesWidth, top, row, timesWidth + 1, small);
            pen.text(item.name, x + nameX, top, row, times.isEmpty() ? room : room - timesWidth - 9, name);
        }
        if (max > 1 && shown < items.size()) {
            String more = model.snapshot.text("more", "n", String.valueOf(items.size() - shown));
            pen.text(more, x + tile + 9, y + shown * (row + gap), row, width - tile - 9, small);
        }
    }

    /** The longest form of an item's times that leaves room for its name. */
    private String times(Item item, float room, boolean narrow, TextPaint name, TextPaint small) {
        float wanted = Math.min(name.measureText(item.name), 64);
        String full = model.times(item);
        boolean tryFull = !narrow || item.continued || item.allDay();
        if (tryFull && small.measureText(full) + 9 + wanted <= room) return full;
        String brief = model.shortTimes(item);
        return small.measureText(brief) + 9 + wanted <= room ? brief : "";
    }

    // ---- week

    private void week() {
        List<WidgetModel.DayRow> days = model.week();
        float pad = h < 160 ? 10 : 13;
        float side = w < 200 ? 14 : 16;
        float row = (float) Math.floor((h - 2 * pad - 1) / 7);
        float shrink = Math.min(1, (row + 1) / 17);
        float letters = w < 200 ? 15 : 17;
        float lineX = side + letters + (w < 200 ? 23 : 27);
        float width = w - side - lineX;
        // On a tall, narrow widget the hours are short, so the bars stay low enough to read as bars.
        float bar = Math.min(row - 4, Math.min(26, Math.max(8, width * 0.22f)));
        float y = (h - 7 * row) / 2;
        for (int i = 0; i < days.size(); i++, y += row) {
            WidgetModel.DayRow day = days.get(i);
            if (i > 0) pen.round(side, y - 1, w - 2 * side, 1, 0, colors.card);
            pen.text(day.letter, side, y, row, letters, Pen.semibold(11 * shrink, day.today ? colors.accent : colors.mid));
            pen.text(String.valueOf(day.number), side + letters, y, row, lineX - side - letters, Pen.syne(13 * shrink, day.today ? colors.accent : colors.text));
            String note = note(day.items);
            if (note != null) {
                pen.text(note, lineX, y, row, width, Pen.medium(11 * shrink, colors.mid));
                continue;
            }
            float barY = y + (row - bar) / 2;
            pen.dayLine(day.items, lineX, barY, width, bar, false);
        }
        // Last, so the row above cannot cover it.
        for (int i = 0; i < days.size(); i++) {
            WidgetModel.DayRow day = days.get(i);
            if (day.today && note(day.items) == null) pen.nowDot(model.minute, lineX, (h - 7 * row) / 2 + i * row + (row - bar) / 2, width);
        }
    }

    /** Words for a day with nothing to draw across its hours: free, or only an all-day event. */
    private String note(List<Item> items) {
        for (Item item : items) if (!item.allDay()) return null;
        return items.isEmpty() ? model.snapshot.text("off") : items.get(0).name;
    }

    // ---- month

    private void month() {
        WidgetModel.Month month = model.month();
        boolean tight = w < 240 || h < 240;
        float pad = tight ? 12 : 16;
        float width = w - 2 * pad;
        float colGap = tight ? 3 : 6;
        float rowGap = h < 150 ? 2 : tight ? 3 : 5;
        float y = pad;

        if (h >= 150) {
            TextPaint name = Pen.syne(tight ? 18 : 24, colors.text);
            TextPaint sum = Pen.medium(13, colors.mid);
            float sumWidth = sum.measureText(month.sum);
            float line = Pen.syneLine(name.getTextSize());
            float both = name.measureText(month.name + ".") + 12 + sumWidth;
            if (both > width && both - width < 0.25f * (both - sumWidth)) {
                name.setTextSize(name.getTextSize() * (width - 12 - sumWidth) / (both - 12 - sumWidth));
                both = width;
            }
            Pen.shrink(name, month.name + ".", width - 4, 0.6f);
            pen.withStop(month.name, pad, y, line, width, name);
            if (both <= width + 0.5f) {
                pen.text(month.sum, pad + width - sumWidth, y, line, sumWidth + 1, sum);
            } else if (h >= 220) {
                y += line + 1;
                line = 16;
                Pen.shrink(sum, month.sum, width, 0.75f);
                pen.text(month.sum, pad, y, line, width, sum);
            }
            y += line + (tight ? 4 : 8);
        }
        float cellW = (width - 6 * colGap) / 7;
        if (h >= 180) {
            TextPaint letter = Pen.semibold(tight ? 11 : 12, colors.mid);
            for (int i = 0; i < 7; i++) {
                pen.centered(model.snapshot.weekdayLetters[i], pad + i * (cellW + colGap) + cellW / 2, y, 15, cellW + colGap, letter);
            }
            y += 15 + (tight ? 3 : 5);
        }

        int rows = month.rows();
        float cellH = Math.min((h - pad - y - rowGap * (rows - 1)) / rows, cellW * 1.6f);
        boolean stacked = cellH >= 42;
        float radius = Math.min(stacked ? 13 : 10, Math.min(cellW, cellH) * 0.31f);
        float glyph = stacked ? 13 : 12;
        TextPaint number = Pen.syne(Math.min(stacked ? 14 : 12, cellH * 0.8f), colors.text);
        float widest = number.measureText("28");
        if (widest > cellW - 2) number.setTextSize(number.getTextSize() * (cellW - 2) / widest);
        float line = Pen.syneLine(number.getTextSize());
        boolean icons = stacked ? cellW >= glyph + 4 : number.measureText("28") + 2 + glyph <= cellW - 3 && cellH >= glyph + 2;
        float ring = Math.min(2, rowGap * 0.4f);

        for (WidgetModel.MonthDay day : month.days) {
            int at = month.lead + day.number - 1;
            float cx = pad + (at % 7) * (cellW + colGap);
            float cy = y + (at / 7) * (cellH + rowGap);
            Item shift = day.shift;
            pen.round(cx, cy, cellW, cellH, radius, shift == null ? colors.card : shift.color);
            if (day.today) pen.todayRing(cx, cy, cellW, cellH, radius, ring);
            int ink = shift == null ? colors.text : Palette.inkOn(shift.color);
            number.setColor(ink);
            String n = String.valueOf(day.number);
            if (shift == null || !icons) {
                pen.centered(n, cx + cellW / 2, cy + (cellH - line) / 2, line, cellW, number);
            } else if (stacked) {
                float top = cy + (cellH - line - 1 - glyph) / 2;
                pen.centered(n, cx + cellW / 2, top, line, cellW, number);
                pen.icon(shift.icon, cx + (cellW - glyph) / 2, top + line + 1, glyph, 2.2f, ink);
            } else {
                float numberWidth = number.measureText(n);
                float left = cx + (cellW - numberWidth - 2 - glyph) / 2;
                pen.text(n, left, cy + (cellH - line) / 2, line, numberWidth + 1, number);
                pen.icon(shift.icon, left + numberWidth + 2, cy + (cellH - glyph) / 2, glyph, 2.2f, ink);
            }
        }
    }

    // ---- hours

    private void hours() {
        WidgetModel.Hours hours = model.hours();
        boolean low = h < 160;
        float pad = low || w < 150 ? 14 : 16;
        float width = w - 2 * pad;
        TextPaint label = Pen.semibold(13, colors.mid);
        String title = model.snapshot.text("paidWeek");
        if (label.measureText(title) > width) title = model.snapshot.text("paidWeekShort");
        Pen.shrink(label, title, width, 0.8f);
        pen.text(title, pad, pad, 16, width, label);

        TextPaint number = Pen.syneExtra(low ? 31 : 36, colors.accent);
        float numberLine = low ? 36 : 43;
        float needed = number.measureText(hours.total);
        if (needed > width) number.setTextSize(number.getTextSize() * width / needed);
        pen.text(hours.total, pad, pad + 16, numberLine, width + 1, number);

        float bar = low ? 12 : 14;
        float gap = low ? 5 : 8;
        float tile = low ? 16 : 18;
        int rows = hours.lines.size();
        while (rows > 0 && 2 * pad + 16 + numberLine + 4 + bar + rows * (gap + tile) > h) rows--;
        float y = h - pad - bar - rows * (gap + tile);
        segments(hours.segments, pad, y, width, bar);
        y += bar + gap;
        TextPaint name = Pen.medium(13, colors.text);
        TextPaint value = Pen.medium(13, colors.mid);
        for (int i = 0; i < rows; i++, y += tile + gap) {
            WidgetModel.HoursPart line = hours.lines.get(i);
            if (line.icon != null) pen.shiftTile(line.icon, line.color, pad, y, tile);
            float valueWidth = value.measureText(line.value);
            pen.text(line.value, pad + width - valueWidth, y, tile, valueWidth + 1, value);
            float indent = tile + 7;
            // The line without an icon may start further left; with an icon the name can go.
            if (line.icon == null && name.measureText(line.name) > width - indent - 7 - valueWidth) indent = 0;
            float room = width - indent - 7 - valueWidth;
            if (line.icon != null && room < 34) continue;
            TextPaint fitted = new TextPaint(name);
            Pen.shrink(fitted, line.name, room, 0.85f);
            pen.text(line.name, pad + indent, y, tile, room, fitted);
        }
    }

    private void segments(List<WidgetModel.HoursPart> parts, float x, float y, float width, float height) {
        if (parts.isEmpty()) {
            pen.round(x, y, width, height, height / 2, colors.card);
            return;
        }
        int total = 0;
        for (WidgetModel.HoursPart part : parts) total += part.minutes;
        // Every segment keeps a visible minimum; the rest is shared by hours.
        float least = parts.get(parts.size() - 1).minutes * width / total < 6 ? 5 : 0;
        float room = width - 3 * (parts.size() - 1) - least * parts.size();
        for (WidgetModel.HoursPart part : parts) {
            float length = least + room * part.minutes / total;
            pen.round(x, y, length, height, height / 2, part.color);
            x += length + 3;
        }
    }
}
