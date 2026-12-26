package app.clearspot.widget;

/** What the widget shows: the first day whose sun is not over yet. Written ahead for two days, so it turns the page by itself. */
final class WidgetText {
    private static final long DAY = 86_400_000L, TURKEY = 3 * 3_600_000L;

    private WidgetText() {}

    /** Index of the first entry that ends after now, or -1. */
    static int current(long[] ends, long nowMs) {
        for (int i = 0; i < ends.length; i++) if (ends[i] > nowMs) return i;
        return -1;
    }

    /** "Bugün 12:40–13:25", "Yarın 10:15–11:45". */
    static String title(long endMs, String span, String today, String tomorrow, long nowMs) {
        long days = (endMs + TURKEY) / DAY - (nowMs + TURKEY) / DAY;
        return days == 0 ? today + " " + span : days == 1 ? tomorrow + " " + span : span;
    }
}
