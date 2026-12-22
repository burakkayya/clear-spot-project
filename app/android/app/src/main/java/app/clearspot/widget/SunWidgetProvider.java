package app.clearspot.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import app.clearspot.MainActivity;
import app.clearspot.R;
import org.json.JSONObject;

/** "Sun is 18 min away" without opening the app. The app writes the text (in the user's language) to Capacitor Preferences. */
public class SunWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String headline = "ClearSpot", place = "";
        try {
            JSONObject w = new JSONObject(prefs.getString("widget", "{}"));
            String[] shown = WidgetText.pick(w.optString("headline", headline), w.optString("place", ""),
                w.optLong("validUntilMs", 0), w.optString("staleText", headline), System.currentTimeMillis());
            headline = shown[0];
            place = shown[1];
        } catch (Exception ignored) { }
        PendingIntent open = PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.sun_widget);
            v.setTextViewText(R.id.widget_headline, headline);
            v.setTextViewText(R.id.widget_place, place);
            v.setOnClickPendingIntent(R.id.widget_root, open);
            manager.updateAppWidget(id, v);
        }
    }
}
