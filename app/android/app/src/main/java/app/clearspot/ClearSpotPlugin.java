package app.clearspot;

import android.appwidget.AppWidgetManager;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import androidx.core.content.FileProvider;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import app.clearspot.widget.SunWidgetProvider;
import app.clearspot.widget.WidgetWorker;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import io.ionic.backgroundrunner.plugin.RunnerWorker;
import java.io.File;
import java.io.FileOutputStream;

/** What no stock plugin offers: sharing a picture made in the app, the home-screen widget, and a check that outlives the app's screen (TypeScript side: core/native.ts). */
@CapacitorPlugin(name = "ClearSpot")
public class ClearSpotPlugin extends Plugin {
    @PluginMethod
    public void shareMeeting(PluginCall call) {
        String text = call.getString("text", ""), picture = call.getString("picture");
        if (picture == null) { call.reject("no picture"); return; }
        try {
            File file = new File(getContext().getCacheDir(), "clearspot.jpg"); // always the same file: nothing piles up
            try (FileOutputStream out = new FileOutputStream(file)) { out.write(Base64.decode(picture, Base64.DEFAULT)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND).setType("image/jpeg")
                .putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri("", uri)); // lets the share sheet show the picture itself
            getActivity().startActivity(Intent.createChooser(send, null));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }

    @PluginMethod
    public void pinWidget(PluginCall call) {
        boolean asked = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
            asked = manager.isRequestPinAppWidgetSupported()
                && manager.requestPinAppWidget(new ComponentName(getContext(), SunWidgetProvider.class), null, null);
        }
        call.resolve(new JSObject().put("asked", asked));
    }

    /**
     * Keep what the background check needs and, with `run`, check now, then redraw the widget. The runner plugin's own
     * dispatchEvent holds up every other plugin call while it works and crashes the app when its screen goes away meanwhile;
     * a work request does neither.
     */
    @PluginMethod
    public void check(PluginCall call) {
        String label = call.getString("label", ""), state = call.getString("state");
        if (state != null) getContext().getSharedPreferences(label, Context.MODE_PRIVATE).edit().putString(call.getString("key"), state).apply();
        if (Boolean.TRUE.equals(call.getBoolean("run", false))) {
            Data input = new Data.Builder().putString("label", label).putString("src", call.getString("src")).putString("event", call.getString("event")).build();
            Constraints online = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
            WorkManager.getInstance(getContext())
                .beginUniqueWork(label + ".now", ExistingWorkPolicy.REPLACE, new OneTimeWorkRequest.Builder(RunnerWorker.class).setInputData(input).setConstraints(online).build())
                .then(OneTimeWorkRequest.from(WidgetWorker.class)).enqueue();
        }
        call.resolve();
    }
}
