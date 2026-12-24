package com.egenesio.slate.widget;

import static com.egenesio.slate.widget.Samples.at;
import static com.egenesio.slate.widget.Samples.model;
import static org.junit.Assert.assertEquals;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.List;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

/**
 * Draws every widget in its states, sizes, themes and languages, to be looked at:
 * build/widget-previews holds one sheet per group and the pictures of the widget picker.
 */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 36, qualifiers = "xxhdpi")
public class WidgetRendererTest {

    private static final float SCALE = 2;
    private static final int GAP = 24;
    private static final int SHEET_WIDTH = 2400;
    private static final File OUT = new File("build/widget-previews");

    private final Context context = RuntimeEnvironment.getApplication();

    /** Bitmaps in rows on the grey the design was reviewed on. */
    private static final class Sheet {
        private final List<Bitmap> bitmaps = new ArrayList<>();

        void add(Bitmap bitmap) {
            bitmaps.add(bitmap);
        }

        void save(String name) throws IOException {
            int height = place(null);
            Bitmap sheet = Bitmap.createBitmap(SHEET_WIDTH, height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(sheet);
            canvas.drawColor(0xFF8A8F98);
            place(canvas);
            write(sheet, name);
        }

        private int place(Canvas canvas) {
            int x = GAP;
            int y = GAP;
            int row = 0;
            for (Bitmap b : bitmaps) {
                if (x + b.getWidth() + GAP > SHEET_WIDTH) {
                    x = GAP;
                    y += row + GAP;
                    row = 0;
                }
                if (canvas != null) canvas.drawBitmap(b, x, y, new Paint());
                x += b.getWidth() + GAP;
                row = Math.max(row, b.getHeight());
            }
            return y + row + GAP;
        }
    }

    private static void write(Bitmap bitmap, String name) throws IOException {
        OUT.mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(OUT, name + ".png"))) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }

    private Bitmap draw(WidgetKind kind, WidgetModel model, boolean dark, float w, float h) {
        return WidgetRenderer.draw(context, kind, model, dark, w, h, SCALE, 28);
    }

    /** The states the design shows, with a long name and a long list. */
    private List<WidgetModel> states(String locale) {
        List<WidgetModel> out = new ArrayList<>();
        out.add(model(locale, Samples.now()));
        out.add(model(locale, at(2, 14, 30)));
        Snapshot off = Samples.snapshot(locale);
        off.day("2026-12-07").clear();
        out.add(new WidgetModel(off, at(6, 9, 0)));
        out.add(model(locale, new GregorianCalendar(2027, Calendar.MARCH, 3, 9, 0)));
        Snapshot full = Samples.snapshot(locale);
        for (Snapshot.Item item : full.day("2026-12-03")) item.name = item.shift ? "Reperibilità notturna" : item.name;
        full.day("2026-12-03").addAll(full.day("2026-12-02"));
        out.add(new WidgetModel(full, at(3, 14, 5)));
        out.add(new WidgetModel(null, Samples.now()));
        return out;
    }

    @Test
    public void designSizes() throws IOException {
        for (boolean dark : new boolean[] {true, false}) {
            for (String locale : new String[] {"en", "it", "ja"}) {
                Sheet sheet = new Sheet();
                for (WidgetModel model : states(locale)) sheet.add(draw(WidgetKind.NEXT, model, dark, 182, 196));
                for (WidgetModel model : states(locale)) sheet.add(draw(WidgetKind.NEXT, model, dark, 380, 88));
                for (WidgetModel model : states(locale)) sheet.add(draw(WidgetKind.TODAY, model, dark, 380, 196));
                for (WidgetModel model : states(locale)) sheet.add(draw(WidgetKind.WEEK, model, dark, 380, 196));
                for (WidgetModel model : states(locale)) sheet.add(draw(WidgetKind.HOURS, model, dark, 182, 196));
                for (WidgetModel model : states(locale)) sheet.add(draw(WidgetKind.MONTH, model, dark, 380, 396));
                sheet.save("sheet-" + locale + (dark ? "-dark" : "-light"));
            }
        }
    }

    @Test
    public void everySize() throws IOException {
        float[][] sizes = {{110, 100}, {130, 100}, {130, 130}, {148, 148}, {130, 220}, {110, 300}, {182, 130}, {200, 100}, {276, 102}, {276, 220}, {330, 60}, {320, 148}, {420, 500}, {700, 420}};
        for (WidgetKind kind : WidgetKind.values()) {
            for (String locale : new String[] {"en", "it", "ja"}) {
                Sheet sheet = new Sheet();
                WidgetModel full = states(locale).get(4);
                for (float[] size : sizes) {
                    sheet.add(draw(kind, model(locale, Samples.now()), true, size[0], size[1]));
                    if (size[0] < 400) sheet.add(draw(kind, full, true, size[0], size[1]));
                    if (size[0] < 300 && kind == WidgetKind.NEXT) {
                        sheet.add(draw(kind, states(locale).get(2), true, size[0], size[1]));
                        sheet.add(draw(kind, states(locale).get(3), true, size[0], size[1]));
                    }
                }
                sheet.add(draw(kind, new WidgetModel(null, Samples.now()), true, 110, 100));
                sheet.save("sizes-" + kind.key + "-" + locale);
            }
        }
    }

    /** Six, five and four rows, and a sum with a decimal. */
    @Test
    public void monthRows() throws IOException {
        Sheet sheet = new Sheet();
        for (int month : new int[] {Calendar.MAY, Calendar.APRIL, Calendar.FEBRUARY}) {
            Snapshot sample = Samples.snapshot("en");
            WidgetModel model = new WidgetModel(sample, new GregorianCalendar(2027, month, 28, 9, 0));
            sheet.add(draw(WidgetKind.MONTH, model, true, 380, 396));
            sheet.add(draw(WidgetKind.MONTH, model, false, 320, 324));
            sheet.add(draw(WidgetKind.MONTH, model, true, 200, 200));
        }
        sheet.save("month-rows");
    }

    /** The largest numbers, many shifts and an awkward colour. */
    @Test
    public void crowdedHours() throws IOException {
        String json = Samples.json("en").replace("\"p\": 450", "\"p\": 1655");
        for (int i = 0; i < 5; i++) {
            json = json.replaceFirst("\"id\": \"[mln]\"", "\"id\": \"x" + i + "\", \"n\": \"Reperibilità " + i + "\"");
        }
        WidgetModel model = new WidgetModel(Snapshot.parse(json.replaceFirst("#7CC4A4", "#22334E")), Samples.now());
        assertEquals("137.9", model.hours().total);
        Sheet sheet = new Sheet();
        for (float[] size : new float[][] {{182, 196}, {110, 100}, {148, 148}, {276, 102}, {130, 220}, {380, 196}}) {
            sheet.add(draw(WidgetKind.HOURS, model, true, size[0], size[1]));
            sheet.add(draw(WidgetKind.HOURS, model, false, size[0], size[1]));
        }
        sheet.add(draw(WidgetKind.MONTH, model, true, 380, 396));
        sheet.add(draw(WidgetKind.WEEK, model, true, 380, 196));
        sheet.save("hours-crowded");
    }

    /** The pictures of the widget picker: copy them to src/main/res/drawable-nodpi after a design change. */
    @Test
    public void pickerPreviews() throws IOException {
        for (WidgetKind kind : WidgetKind.values()) {
            write(draw(kind, model("en", Samples.now()), true, kind.width, kind.height), "widget_preview_" + kind.key);
        }
    }
}
