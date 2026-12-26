package app.clearspot.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import app.clearspot.MainActivity;
import app.clearspot.R;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * "Today 12:40–13:25, Seğmenler Parkı" without opening the app. The background check writes the next two days, in the user's
 * language, into its own store about once an hour; the widget reads them every half hour.
 */
public class SunWidgetProvider extends AppWidgetProvider {
    /** The background runner's label names its SharedPreferences file (runner-lib.ts: RUNNER_LABEL, WIDGET_KEY). */
    private static final String STORE = "app.clearspot.check", KEY = "cs.widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        String title = "ClearSpot", line = "";
        try {
            JSONObject w = new JSONObject(context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(KEY, "{}"));
            JSONArray items = w.optJSONArray("items");
            long now = System.currentTimeMillis();
            long[] ends = new long[items == null ? 0 : items.length()];
            for (int i = 0; i < ends.length; i++) ends[i] = items.getJSONObject(i).getLong("to");
            int at = WidgetText.current(ends, now);
            if (at >= 0) {
                JSONObject it = items.getJSONObject(at);
                title = WidgetText.title(ends[at], it.getString("span"), w.getString("today"), w.getString("tomorrow"), now);
                line = it.getString("line");
            } else {
                line = w.optString("empty", "");
            }
        } catch (Exception ignored) { }
        PendingIntent open = PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.sun_widget);
            v.setTextViewText(R.id.widget_headline, title);
            v.setTextViewText(R.id.widget_place, line);
            v.setViewVisibility(R.id.widget_place, line.isEmpty() ? View.GONE : View.VISIBLE);
            v.setOnClickPendingIntent(R.id.widget_root, open);
            manager.updateAppWidget(id, v);
        }
    }

    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, SunWidgetProvider.class));
        if (ids.length > 0) new SunWidgetProvider().onUpdate(context, manager, ids);
    }
}
