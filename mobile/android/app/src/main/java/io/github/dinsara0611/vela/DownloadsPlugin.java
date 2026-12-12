package io.github.dinsara0611.vela;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;

/**
 * Saves a file Vela made (PDF report, spreadsheet, backup) into the phone's Downloads > Vela folder, where the
 * Files app and every PDF app can find it, and shows a "Downloaded" notification that opens it.
 * Uses Android's MediaStore (Android 10 and newer), so no storage permission is needed. Older Android versions
 * get an error and the app falls back to its own folder plus Share.
 */
@CapacitorPlugin(name = "VelaDownloads")
public class DownloadsPlugin extends Plugin {
    private static final String CHANNEL = "vela-downloads";

    @PluginMethod
    public void save(PluginCall call) {
        String data = call.getString("data");
        String name = call.getString("name", "vela-file");
        String mime = call.getString("mime", "application/octet-stream");
        String title = call.getString("title", "Downloaded");
        if (data == null) { call.reject("no_data"); return; }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) { call.reject("old_android"); return; }
        Context ctx = getContext();
        ContentResolver resolver = ctx.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, mime);
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Vela");
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = null;
        try {
            uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new Exception("insert failed");
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new Exception("no stream");
                out.write(bytes);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, done, null, null);
        } catch (Exception e) {
            if (uri != null) { try { resolver.delete(uri, null, null); } catch (Exception ignored) { } }
            call.reject("save_failed", e);
            return;
        }
        // The name Android actually used (it adds " (1)" when the same name is already there).
        String saved = name;
        try (android.database.Cursor c = resolver.query(uri, new String[] { MediaStore.Downloads.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) saved = c.getString(0);
        } catch (Exception ignored) { }
        notifyDone(ctx, uri, mime, title, saved);
        JSObject ret = new JSObject();
        ret.put("uri", uri.toString());
        ret.put("name", saved);
        ret.put("where", "Downloads > Vela");
        call.resolve(ret);
    }

    /** Opens a saved file in the phone's PDF / spreadsheet app. */
    @PluginMethod
    public void open(PluginCall call) {
        String uri = call.getString("uri");
        String mime = call.getString("mime", "*/*");
        if (uri == null) { call.reject("no_uri"); return; }
        try {
            Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(uri), mime)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(Intent.createChooser(view, "Open with").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (Exception e) {
            call.reject("no_app", e);
        }
    }

    private static void notifyDone(Context ctx, Uri uri, String mime, String title, String name) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "Downloads", NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("Reports and files Vela saved to your phone");
                ctx.getSystemService(NotificationManager.class).createNotificationChannel(ch);
            }
            Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent open = PendingIntent.getActivity(ctx, (int) (System.currentTimeMillis() & 0xffff), view, flags);
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_vela).setColor(0xFF9B51E0)
                .setContentTitle(title)
                .setContentText(name + " · Tap to open")
                .setSubText("Downloads > Vela")
                .setContentIntent(open)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT);
            NotificationManagerCompat.from(ctx).notify((int) (System.currentTimeMillis() & 0x7fffffff), b.build());
        } catch (SecurityException ignored) {
            // Notifications are off for Vela: the file is still saved, and the app shows it.
        }
    }
}
