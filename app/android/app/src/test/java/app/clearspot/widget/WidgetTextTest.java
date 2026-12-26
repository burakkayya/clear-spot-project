package app.clearspot.widget;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class WidgetTextTest {
    // 14 December 2026, 13:25 and 15 December, 11:45 in Turkey
    private static final long MON = 1_797_243_900_000L, TUE = 1_797_324_300_000L;

    @Test
    public void turnsToTomorrowWhenTodayIsOver() {
        long[] ends = {MON, TUE};
        assertEquals(0, WidgetText.current(ends, MON - 1));
        assertEquals(1, WidgetText.current(ends, MON + 1));
        assertEquals(-1, WidgetText.current(ends, TUE + 1));
    }

    @Test
    public void namesTheDayFromWhereItStands() {
        assertEquals("Yarın 10:15–11:45", WidgetText.title(TUE, "10:15–11:45", "Bugün", "Yarın", MON + 60_000));
        assertEquals("Bugün 10:15–11:45", WidgetText.title(TUE, "10:15–11:45", "Bugün", "Yarın", TUE - 3_600_000L));
        // one minute after midnight in Turkey the same entry is already "today"
        assertEquals("Bugün 10:15–11:45", WidgetText.title(TUE, "10:15–11:45", "Bugün", "Yarın", TUE - (11 * 60 + 44) * 60_000L));
    }
}
