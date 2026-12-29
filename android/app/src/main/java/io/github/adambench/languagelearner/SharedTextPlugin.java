package io.github.adambench.languagelearner;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Holds text sent from another app (Share, or the text selection menu) until the web side takes it. */
@CapacitorPlugin(name = "SharedText")
public class SharedTextPlugin extends Plugin {

    private static final int MAX_CHARS = 200_000;
    private static String pending;

    static void keep(Intent intent) {
        if (intent == null) return;
        CharSequence text = null;
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        } else if (Intent.ACTION_PROCESS_TEXT.equals(intent.getAction())) {
            text = intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
        }
        if (text == null || text.length() == 0) return;
        pending = text.subSequence(0, Math.min(text.length(), MAX_CHARS)).toString();
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject result = new JSObject();
        if (pending != null) result.put("text", pending);
        pending = null;
        call.resolve(result);
    }
}
