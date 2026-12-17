package app.clearspot.widget;

import static org.junit.Assert.assertArrayEquals;

import org.junit.Test;

public class WidgetTextTest {
    private static final long UNTIL = 1_765_710_000_000L;

    @Test
    public void showsTheHeadlineWhileTheDataIsValid() {
        assertArrayEquals(new String[] {"Sun is 18 min away", "Dikmen"},
            WidgetText.pick("Sun is 18 min away", "Dikmen", UNTIL, "Tap for today's sun", UNTIL - 60_000));
    }

    @Test
    public void neverShowsYesterdaysHeadlineAsCurrent() {
        assertArrayEquals(new String[] {"Tap for today's sun", ""},
            WidgetText.pick("Sun is 18 min away", "Dikmen", UNTIL, "Tap for today's sun", UNTIL + 1));
    }

    @Test
    public void oldDataWithoutAnExpiryIsTreatedAsStale() {
        assertArrayEquals(new String[] {"Tap for today's sun", ""},
            WidgetText.pick("Sun is 18 min away", "Dikmen", 0, "Tap for today's sun", UNTIL));
    }
}
