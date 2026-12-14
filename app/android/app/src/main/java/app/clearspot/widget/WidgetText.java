package app.clearspot.widget;

/** What the widget shows: the saved headline while its live data is valid, otherwise a neutral prompt. */
final class WidgetText {
    private WidgetText() {}

    static String[] pick(String headline, String place, long validUntilMs, String staleText, long nowMs) {
        if (validUntilMs <= 0 || nowMs > validUntilMs) return new String[] {staleText, ""};
        return new String[] {headline, place};
    }
}
