package io.github.dinsara0611.vela;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;

import org.json.JSONObject;

/**
 * Which widgets the phone's widget list offers: none before signing in, balances with a free account, all six with
 * Premium. They start switched off in the manifest. A widget that is already on the home screen is never switched
 * off, because Android would take it away: it shows its lock instead.
 */
final class WidgetList {
    private static final Class<?>[] PREMIUM = { BudgetWidget.class, BillsWidget.class, GoalsWidget.class, RecentWidget.class, QuickAddWidget.class };

    private WidgetList() { }

    static void sync(Context c) {
        boolean signedIn = false;
        boolean premium = false;
        try {
            String data = c.getSharedPreferences(BalanceWidget.PREFS, Context.MODE_PRIVATE).getString(BalanceWidget.KEY_DATA, null);
            signedIn = data != null;
            premium = signedIn && new JSONObject(data).optBoolean("premium", false);
        } catch (Exception e) { /* unreadable: like a free account */ }
        set(c, BalanceWidget.class, signedIn);
        for (Class<?> w : PREMIUM) set(c, w, premium);
    }

    private static void set(Context c, Class<?> widget, boolean on) {
        try {
            ComponentName name = new ComponentName(c, widget);
            PackageManager pm = c.getPackageManager();
            boolean isOn = pm.getComponentEnabledSetting(name) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
            if (isOn == on) return;
            if (!on && AppWidgetManager.getInstance(c).getAppWidgetIds(name).length > 0) return;
            pm.setComponentEnabledSetting(name, on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        } catch (Exception e) { /* the list is extra: never break the app */ }
    }
}
