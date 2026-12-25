package com.egenesio.slate.widget;

import android.annotation.SuppressLint;
import android.graphics.Path;
import androidx.core.graphics.PathParser;
import java.util.HashMap;
import java.util.Map;

/** Shift icons as outlines on a 24 x 24 grid, the same paths as src/ui/icons.tsx (lucide, ISC licence). */
final class Icons {

    static final String PLUS = "plus";

    private static final String SUN = "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41";

    private static final Map<String, String> DATA = new HashMap<>();
    static {
        DATA.put("day", SUN);
        DATA.put("early", "M12 2v8M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M8 6l4-4 4 4M16 18a4 4 0 0 0-8 0");
        DATA.put("afternoon", "M12 10V2M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M16 6l-4 4-4-4M16 18a4 4 0 0 0-8 0");
        DATA.put("night", "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z");
        DATA.put("flexible", "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2");
        DATA.put(PLUS, "M12 5v14M5 12h14");
    }

    private static final Map<String, Path> PATHS = new HashMap<>();

    private Icons() {}

    @SuppressLint("RestrictedApi")
    static synchronized Path path(String name) {
        Path path = PATHS.get(name);
        if (path == null) {
            String data = DATA.get(name);
            path = PathParser.createPathFromPathData(data == null ? SUN : data);
            PATHS.put(name, path);
        }
        return path;
    }
}
