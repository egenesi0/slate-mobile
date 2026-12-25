package com.egenesio.slate.widget;

import android.graphics.Color;

/** The widget colours, the same as the app's (src/styles/ios.css). */
final class Palette {

    static final int ACCENT_DARK = 0xFF8FA8FF;
    static final int ACCENT_LIGHT = 0xFF3F55B8;

    private static final int INK = 0xFF0F1222;
    private static final float TINT = 0.34f;

    final boolean dark;
    final int bg;
    final int text;
    final int mid;
    final int card;
    final int card2;
    final int event;
    final int accent;
    /** The ground of a running shift, and the secondary text on it. */
    final int soft;
    final int softText;

    private Palette(boolean dark, int accent) {
        this.dark = dark;
        this.accent = accent;
        bg = dark ? 0xFF000000 : 0xFFFFFFFF;
        text = dark ? 0xFFFFFFFF : 0xFF000000;
        mid = dark ? 0xFFA1A1A8 : 0xFF606067;
        card = dark ? 0xFF1C1C1E : 0xFFF2F2F7;
        card2 = dark ? 0xFF2C2C2E : 0xFFE3E3EA;
        event = dark ? 0xFF7A7A80 : 0xFF7C7C84;
        soft = dark ? mix(accent, 0xFF08080C, 0.22f) : mix(accent, 0xFFFFFFFF, 0.17f);
        softText = dark ? mix(accent, 0xFFFFFFFF, 0.5f) : mix(accent, 0xFF000000, 0.84f);
    }

    static Palette of(boolean dark, Snapshot snapshot) {
        if (snapshot == null) return new Palette(dark, dark ? ACCENT_DARK : ACCENT_LIGHT);
        return new Palette(dark, dark ? snapshot.accentDark : snapshot.accentLight);
    }

    /** `part` of a over the rest of b. */
    static int mix(int a, int b, float part) {
        return Color.rgb(
            Math.round(Color.red(a) * part + Color.red(b) * (1 - part)),
            Math.round(Color.green(a) * part + Color.green(b) * (1 - part)),
            Math.round(Color.blue(a) * part + Color.blue(b) * (1 - part)));
    }

    /** Text and icons on a solid colour (textOn in src/lib/shiftIcons.ts). */
    static int inkOn(int color) {
        double luminance = (0.299 * Color.red(color) + 0.587 * Color.green(color) + 0.114 * Color.blue(color)) / 255;
        return luminance > 0.6 ? INK : 0xFFFFFFFF;
    }

    /** The fill of a block. */
    int tint(int color) {
        return mix(color, bg, TINT);
    }

    /** The edge of a block, darker on white so it stays visible. */
    int edge(int color) {
        return dark ? color : mix(0xFF000000, color, 0.32f);
    }

    int ringTrack() {
        return mix(accent, soft, 0.25f);
    }
}
