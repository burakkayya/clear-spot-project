package app.clearspot;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

/** Forwards geo: links and shared map text to the web app (window.__csShare). */
public class MainActivity extends BridgeActivity {
    private String pendingShare = null;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ClearSpotPlugin.class);
        super.onCreate(savedInstanceState);
        handle(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handle(intent);
    }

    private void handle(Intent intent) {
        if (intent == null) return;
        String text = null;
        if (Intent.ACTION_SEND.equals(intent.getAction())) text = intent.getStringExtra(Intent.EXTRA_TEXT);
        else if (Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) text = intent.getData().toString();
        if (text == null) return;
        pendingShare = text;
        deliver();
    }

    private void deliver() {
        if (pendingShare == null || getBridge() == null) return;
        WebView web = getBridge().getWebView();
        String js = "(function(t){var go=function(){if(window.__csShare){window.__csShare(t);}else{setTimeout(go,300);}};go();})(" + JSONObject.quote(pendingShare) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
        pendingShare = null;
    }
}
