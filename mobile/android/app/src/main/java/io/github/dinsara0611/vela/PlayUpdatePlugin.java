package io.github.dinsara0611.vela;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

/**
 * "Update ready": asks Google Play whether a newer Vela is out for this person (internal testers, closed testers and
 * everyone else can each have another version), and starts Google's own update screen. Only works for a Vela installed
 * from Google Play; anywhere else check() is rejected and the app falls back to version.json.
 */
@CapacitorPlugin(name = "PlayUpdate")
public class PlayUpdatePlugin extends Plugin {
    private static boolean ready(AppUpdateInfo info) {
        int a = info.updateAvailability();
        return a == UpdateAvailability.UPDATE_AVAILABLE || a == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
    }

    @PluginMethod
    public void check(PluginCall call) {
        try {
            AppUpdateManagerFactory.create(getContext()).getAppUpdateInfo()
                .addOnSuccessListener(info -> {
                    JSObject ret = new JSObject();
                    ret.put("available", ready(info));
                    ret.put("code", info.availableVersionCode());
                    call.resolve(ret);
                })
                .addOnFailureListener(e -> call.reject("Google Play did not answer"));
        } catch (Exception e) {
            call.reject("Google Play is not available");
        }
    }

    /** The answer of check() can be used only once, so Google Play is asked again here. */
    @PluginMethod
    public void start(PluginCall call) {
        try {
            AppUpdateManager manager = AppUpdateManagerFactory.create(getContext());
            manager.getAppUpdateInfo()
                .addOnSuccessListener(info -> {
                    if (getActivity() == null || !ready(info) || !info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) { call.reject("Not possible here"); return; }
                    try {
                        manager.startUpdateFlow(info, getActivity(), AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build())
                            .addOnSuccessListener(code -> { JSObject ret = new JSObject(); ret.put("result", code); call.resolve(ret); })
                            .addOnFailureListener(e -> call.reject("The update did not start"));
                    } catch (Exception e) {
                        call.reject("The update did not start");
                    }
                })
                .addOnFailureListener(e -> call.reject("Google Play did not answer"));
        } catch (Exception e) {
            call.reject("Google Play is not available");
        }
    }
}
