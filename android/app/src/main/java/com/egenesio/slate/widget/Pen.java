package com.egenesio.slate.widget;

import android.content.Context;
import android.content.res.Resources;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Build;
import android.text.TextPaint;
import android.text.TextUtils;
import androidx.core.content.res.ResourcesCompat;
import com.egenesio.slate.R;
import com.egenesio.slate.widget.Snapshot.Item;
import java.util.List;

/** The marks every widget is made of: text, icons, tiles, the ring and the line of a day. All sizes are in dp. */
final class Pen {

    private static final float NOW_DOT = 4;

    private static Typeface syneBold;
    private static Typeface syneExtraBold;
    private static Typeface medium;
    private static Typeface semibold;

    final Canvas canvas;
    final Palette palette;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect = new RectF();
    private final Path path = new Path();

    Pen(Context context, Canvas canvas, Palette palette) {
        this.canvas = canvas;
        this.palette = palette;
        stroke.setStyle(Paint.Style.STROKE);
        loadFonts(context);
    }

    private static synchronized void loadFonts(Context context) {
        if (syneBold == null) syneBold = font(context, R.font.syne_bold);
        if (syneExtraBold == null) syneExtraBold = font(context, R.font.syne_extrabold);
        if (medium != null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            medium = Typeface.create(Typeface.SANS_SERIF, 500, false);
            semibold = Typeface.create(Typeface.SANS_SERIF, 600, false);
        } else {
            medium = semibold = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        }
        // Many phones have no weight between medium and bold and would show the two the same.
        String sample = "Morning";
        if (paint(medium, 100, 0).measureText(sample) == paint(semibold, 100, 0).measureText(sample)) semibold = Typeface.DEFAULT_BOLD;
    }

    private static Typeface font(Context context, int id) {
        try {
            Typeface font = ResourcesCompat.getFont(context, id);
            if (font != null) return font;
        } catch (Resources.NotFoundException e) {
            // the system font below
        }
        return Typeface.DEFAULT_BOLD;
    }

    // ---- text

    /** Weight 500, for what is secondary. */
    static TextPaint medium(float size, int color) {
        return paint(medium, size, color);
    }

    /** Weight 600, for names and labels. */
    static TextPaint semibold(float size, int color) {
        return paint(semibold, size, color);
    }

    static TextPaint syne(float size, int color) {
        return paint(syneBold, size, color);
    }

    static TextPaint syneExtra(float size, int color) {
        return paint(syneExtraBold, size, color);
    }

    private static TextPaint paint(Typeface font, float size, int color) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        p.setTypeface(font);
        p.setTextSize(size);
        p.setColor(color);
        p.setLinearText(true);
        p.setFontFeatureSettings("tnum");
        return p;
    }

    /** Makes the text smaller to fit `width`, down to `least` of its size. */
    static void shrink(TextPaint p, String s, float width, float least) {
        float needed = p.measureText(s);
        if (needed > width) p.setTextSize(p.getTextSize() * Math.max(least, width / needed * 0.995f));
    }

    /** Height of a line of system text. */
    static float line(float size) {
        return Math.round(size * 1.25f);
    }

    /** Height of a line of Syne. */
    static float syneLine(float size) {
        return Math.round(size * 1.16f);
    }

    /** Draws one line in a box from `top`, `height` high; cut with an ellipsis at `max`. Returns its width. */
    float text(String s, float x, float top, float height, float max, TextPaint p) {
        if (s.isEmpty() || max <= 0) return 0;
        String shown = p.measureText(s) <= max ? s : TextUtils.ellipsize(s, p, max, TextUtils.TruncateAt.END).toString();
        Paint.FontMetrics m = p.getFontMetrics();
        canvas.drawText(shown, x, top + (height - (m.descent - m.ascent)) / 2 - m.ascent, p);
        return p.measureText(shown);
    }

    void centered(String s, float cx, float top, float height, float max, TextPaint p) {
        text(s, cx - Math.min(max, p.measureText(s)) / 2, top, height, max, p);
    }

    /** Text and the accent full stop. */
    float withStop(String s, float x, float top, float height, float max, TextPaint p) {
        TextPaint stop = new TextPaint(p);
        stop.setColor(palette.accent);
        float dot = stop.measureText(".");
        float width = text(s, x, top, height, max - dot, p);
        text(".", x + width, top, height, dot + 1, stop);
        return width + dot;
    }

    // ---- shapes

    void round(float x, float y, float w, float h, float radius, int color) {
        fill.setColor(color);
        rect.set(x, y, x + w, y + h);
        float r = Math.min(radius, Math.min(w, h) / 2);
        canvas.drawRoundRect(rect, r, r, fill);
    }

    /** An outline inside the box, `width` thick. */
    void outline(float x, float y, float w, float h, float radius, float width, int color) {
        stroke.setColor(color);
        stroke.setStrokeWidth(width);
        stroke.setStrokeCap(Paint.Cap.BUTT);
        rect.set(x + width / 2, y + width / 2, x + w - width / 2, y + h - width / 2);
        float r = Math.max(0, Math.min(radius, Math.min(w, h) / 2) - width / 2);
        canvas.drawRoundRect(rect, r, r, stroke);
    }

    /** The accent ring around today, a gap away from the shape. */
    void todayRing(float x, float y, float w, float h, float radius, float width) {
        float d = width * 2;
        outline(x - d, y - d, w + 2 * d, h + 2 * d, radius + d, width, palette.accent);
    }

    /** `width` is the line on the icon's 24-unit grid. */
    void icon(String name, float x, float y, float size, float width, int color) {
        stroke.setColor(color);
        stroke.setStrokeWidth(width);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        canvas.save();
        canvas.translate(x, y);
        canvas.scale(size / 24, size / 24);
        canvas.drawPath(Icons.path(name), stroke);
        canvas.restore();
    }

    /** The square that says what an item is: a shift solid, a block tinted, a phone event outlined. */
    void tile(Item item, float x, float y, float size) {
        if (item.shift) {
            shiftTile(item.icon, item.color, x, y, size);
        } else if (item.block) {
            round(x, y, size, size, Math.round(size * 0.3f), palette.tint(item.color));
            float dot = Math.round(size * 0.34f);
            round(x + (size - dot) / 2, y + (size - dot) / 2, dot, dot, Math.max(2, Math.round(size * 0.1f)), palette.edge(item.color));
        } else {
            outline(x, y, size, size, Math.round(size * 0.3f), 1.5f, palette.event);
        }
    }

    void shiftTile(String icon, int color, float x, float y, float size) {
        round(x, y, size, size, Math.round(size * 0.3f), color);
        float glyph = Math.round(size * 0.62f);
        icon(icon, x + (size - glyph) / 2, y + (size - glyph) / 2, glyph, 2, Palette.inkOn(color));
    }

    void plusTile(float x, float y, float size) {
        round(x, y, size, size, size * 0.31f, palette.card);
        float glyph = Math.min(24, size * 0.6f);
        icon(Icons.PLUS, x + (size - glyph) / 2, y + (size - glyph) / 2, glyph, 2.2f, palette.accent);
    }

    /** How much of a running shift is done, around its icon. */
    void ring(String icon, float progress, float x, float y, float size) {
        float width = size * 0.09f;
        stroke.setStrokeWidth(width);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        rect.set(x + width / 2, y + width / 2, x + size - width / 2, y + size - width / 2);
        stroke.setColor(palette.ringTrack());
        canvas.drawOval(rect, stroke);
        stroke.setColor(palette.accent);
        canvas.drawArc(rect, -90, Math.max(0.1f, 360 * progress), false, stroke);
        float glyph = Math.round(size * 0.42f);
        icon(icon, x + (size - glyph) / 2, y + (size - glyph) / 2, glyph, 2, palette.text);
    }

    // ---- a day as a line of 24 hours

    void dayLine(List<Item> items, float x, float y, float w, float h, boolean track) {
        if (track) round(x, y, w, h, h / 2, palette.card);
        // Shifts under blocks under events, so an overlap hides nothing.
        for (Item item : items) if (item.shift) span(item, x, y, w, h);
        for (Item item : items) if (item.block) span(item, x, y, w, h);
        for (Item item : items) if (!item.shift && !item.block && !item.allDay()) span(item, x, y, w, h);
    }

    private void span(Item item, float x, float y, float w, float h) {
        float left = x + w * item.start / Snapshot.DAY;
        float width = Math.max(4, w * (item.end - item.start) / Snapshot.DAY - 1);
        left = Math.min(left, x + w - width);
        if (!item.shift) {
            if (item.block) {
                round(left, y, width, h, 6, palette.tint(item.color));
                outline(left, y, width, h, 6, 1, palette.edge(item.color));
            } else {
                outline(left, y, width, h, 6, 1.5f, palette.event);
            }
            return;
        }
        float r = Math.min(h, width) / 2;
        float flat = Math.min(3, r);
        float before = item.continued ? flat : r;
        float after = item.pastMidnight() ? flat : r;
        rect.set(left, y, left + width, y + h);
        path.reset();
        path.addRoundRect(rect, new float[] {before, before, after, after, after, after, before, before}, Path.Direction.CW);
        fill.setColor(item.color);
        canvas.drawPath(path, fill);
        float glyph = Math.min(16, h - 3);
        float inset = Math.round(h * 0.35f);
        if (h >= 12 && width >= glyph + 2 * inset) icon(item.icon, left + inset, y + (h - glyph) / 2, glyph, 2.2f, Palette.inkOn(item.color));
    }

    /** The dot on the top edge of a day line. */
    void nowDot(int minute, float x, float y, float w) {
        float cx = x + w * minute / Snapshot.DAY;
        fill.setColor(palette.bg);
        canvas.drawCircle(cx, y, NOW_DOT + 2, fill);
        fill.setColor(palette.accent);
        canvas.drawCircle(cx, y, NOW_DOT, fill);
    }
}
