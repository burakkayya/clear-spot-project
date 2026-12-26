package app.clearspot;

import android.appwidget.AppWidgetManager;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import androidx.core.content.FileProvider;
import app.clearspot.widget.SunWidgetProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

/** What no stock plugin offers: sharing a picture made in the app, and the home-screen widget (TypeScript side: core/native.ts). */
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

    @PluginMethod
    public void refreshWidget(PluginCall call) {
        SunWidgetProvider.refresh(getContext());
        call.resolve();
    }
}
