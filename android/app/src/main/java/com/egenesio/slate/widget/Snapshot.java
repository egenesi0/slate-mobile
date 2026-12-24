package com.egenesio.slate.widget;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** What the app last wrote for the widgets. The format is described in docs/widgets.md. */
final class Snapshot {

    static final int DAY = 1440;

    private static final String FILE = "slate_widgets";
    private static final String KEY = "snapshot";
    private static final int VERSION = 1;

    /** One thing on one day. Times are minutes from midnight on that day. */
    static final class Item {
        boolean shift;
        boolean block;
        String name;
        int color;
        /** -1 on an all-day event. */
        int start = -1;
        int end = -1;
        String id;
        String icon;
        /** Whole length of a shift, both sides of midnight. */
        int length;
        int paid;
        /** The shift began the day before. */
        boolean continued;

        boolean allDay() {
            return start < 0;
        }

        boolean startsShift() {
            return shift && !continued;
        }

        /** A shift that goes on after midnight. */
        boolean pastMidnight() {
            return startsShift() && start + length > DAY;
        }

        /** The minute of the day it is really over, also when that is tomorrow. */
        int endTime() {
            return pastMidnight() ? start + length - DAY : end;
        }
    }

    Locale locale = Locale.ENGLISH;
    String theme = "system";
    int accentDark = Palette.ACCENT_DARK;
    int accentLight = Palette.ACCENT_LIGHT;
    String to;
    final String[] weekdays = new String[7];
    final String[] weekdayLetters = new String[7];
    private final Map<String, List<Item>> days = new HashMap<>();
    private final Map<String, String> text = new HashMap<>();

    private Snapshot() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    /** Written before it returns: the widgets are drawn from it next, and the app may be about to stop. */
    @SuppressLint("ApplySharedPref")
    static void store(Context context, String json) {
        prefs(context).edit().putString(KEY, json).commit();
    }

    /** Null when the app has not written one yet, or it cannot be read. */
    static Snapshot load(Context context) {
        try {
            return parse(prefs(context).getString(KEY, null));
        } catch (ClassCastException e) {
            return null;
        }
    }

    static Snapshot parse(String json) {
        if (json == null) return null;
        try {
            JSONObject root = new JSONObject(json);
            if (root.getInt("v") != VERSION) return null;
            Snapshot s = new Snapshot();
            s.to = root.getString("to");
            s.locale = Locale.forLanguageTag(root.optString("locale", "en"));
            s.theme = root.optString("theme", "system");
            JSONObject accent = root.optJSONObject("accent");
            if (accent != null) {
                s.accentDark = color(accent.optString("dark"), s.accentDark);
                s.accentLight = color(accent.optString("light"), s.accentLight);
            }
            JSONArray names = root.getJSONArray("weekdays");
            JSONArray letters = root.getJSONArray("weekdayLetters");
            for (int i = 0; i < 7; i++) {
                s.weekdays[i] = names.getString(i);
                s.weekdayLetters[i] = letters.getString(i);
            }
            JSONObject text = root.getJSONObject("text");
            for (Iterator<String> it = text.keys(); it.hasNext(); ) {
                String key = it.next();
                s.text.put(key, text.getString(key));
            }
            JSONObject days = root.getJSONObject("days");
            for (Iterator<String> it = days.keys(); it.hasNext(); ) {
                String key = it.next();
                s.days.put(key, items(days.getJSONArray(key)));
            }
            return s;
        } catch (JSONException e) {
            return null;
        }
    }

    private static List<Item> items(JSONArray list) {
        List<Item> out = new ArrayList<>();
        for (int i = 0; i < list.length(); i++) {
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            Item item = new Item();
            String kind = o.optString("k");
            item.shift = kind.equals("s");
            item.block = kind.equals("b");
            item.name = o.optString("n");
            item.color = color(o.optString("c"), 0xFFA6A6AB);
            if (o.has("a") && o.has("b")) {
                item.start = Math.max(0, Math.min(DAY - 1, o.optInt("a")));
                item.end = Math.max(item.start + 1, Math.min(DAY, o.optInt("b")));
            } else if (item.shift || item.block) {
                continue;
            }
            item.id = o.optString("id", item.name);
            item.icon = o.optString("ic", "day");
            item.length = o.optInt("t", 0) > 0 ? o.optInt("t") : item.end - item.start;
            item.paid = Math.max(0, o.optInt("p"));
            item.continued = o.optBoolean("cont");
            out.add(item);
        }
        return out;
    }

    private static int color(String hex, int fallback) {
        try {
            return Color.parseColor(hex) | 0xFF000000;
        } catch (IllegalArgumentException | StringIndexOutOfBoundsException e) {
            return fallback;
        }
    }

    List<Item> day(String key) {
        List<Item> items = days.get(key);
        return items == null ? Collections.<Item>emptyList() : items;
    }

    /** A translated text; empty when the app did not write it. */
    String text(String key) {
        String s = text.get(key);
        return s == null ? "" : s;
    }

    String text(String key, String name, String value) {
        return text(key).replace("{" + name + "}", value);
    }
}
