package io.github.dinsara0611.vela;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Says whether this build has Firebase (google-services.json was there when it was built). Push must not be started
 * without it: Android would close the app ("Default FirebaseApp is not initialized").
 */
@CapacitorPlugin(name = "PushCheck")
public class PushCheckPlugin extends Plugin {
    @PluginMethod
    public void available(PluginCall call) {
        int id = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        JSObject ret = new JSObject();
        ret.put("available", id != 0);
        call.resolve(ret);
    }
}
