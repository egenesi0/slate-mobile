package com.egenesio.slate.widget;

/** The five widgets, with the key the app uses and the size in dp each one is designed at. */
enum WidgetKind {
    NEXT("next", NextShiftWidget.class, 182, 196),
    TODAY("today", TodayWidget.class, 380, 196),
    WEEK("week", WeekWidget.class, 380, 196),
    MONTH("month", MonthWidget.class, 380, 396),
    HOURS("hours", HoursWidget.class, 182, 196);

    final String key;
    final Class<? extends SlateWidget> provider;
    final int width;
    final int height;

    WidgetKind(String key, Class<? extends SlateWidget> provider, int width, int height) {
        this.key = key;
        this.provider = provider;
        this.width = width;
        this.height = height;
    }

    /** Null for an unknown key. */
    static WidgetKind of(String key) {
        for (WidgetKind kind : values()) if (kind.key.equals(key)) return kind;
        return null;
    }
}
