package app.habits.levelup;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;

/**
 * Bridge between the web app and the real Android alarm / notification machinery:
 * permissions, the alarm-clock alarm + ringing service, and quote / reminder notifications.
 */
@CapacitorPlugin(
    name = "HabitsNative",
    permissions = {@Permission(alias = "notifications", strings = {"android.permission.POST_NOTIFICATIONS"})})
public class HabitsNativePlugin extends Plugin {

    private JSObject status() {
        Context c = getContext();
        JSObject o = new JSObject();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        o.put("notifications", nm != null && nm.areNotificationsEnabled());
        o.put("exactAlarms", HabitsNativeCore.canExact(c));
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        o.put("batteryUnrestricted", pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName()));
        o.put("ringing", HabitsNativeCore.isRinging(c));
        o.put("ringAt", HabitsNativeCore.ringAt(c));
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("alarmsScheduled", HabitsNativeCore.pendingAlarmCount(c));
        o.put("nextAlarmAt", HabitsNativeCore.nextAlarmAt(c));
        o.put("nudgesScheduled", HabitsNativeCore.pendingNudgeCount(c));
        return o;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsResult");
        } else {
            call.resolve(status());
        }
    }

    @PermissionCallback
    private void notificationsResult(PluginCall call) {
        call.resolve(status());
    }

    private void launch(PluginCall call, Intent intent) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open that settings screen");
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        launch(call, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null)));
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        launch(call, new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            launch(call, new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName())));
        } else {
            call.resolve();
        }
    }

    @PluginMethod
    public void requestBatteryExemption(PluginCall call) {
        launch(call, new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName())));
    }

    /** times = list of epoch-millis when the alarm must ring. Replaces everything scheduled before. */
    @PluginMethod
    public void scheduleAlarms(PluginCall call) {
        JSArray times = call.getArray("times");
        long[] list = new long[times == null ? 0 : times.length()];
        for (int i = 0; i < list.length; i++) list[i] = times.optLong(i, 0L);
        boolean exact = HabitsNativeCore.scheduleAlarms(getContext(), list);
        JSObject res = status();
        res.put("exact", exact);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelAlarms(PluginCall call) {
        HabitsNativeCore.cancelAlarms(getContext());
        call.resolve(status());
    }

    /** Stops the ringing (called after the wake-up mission, or on snooze). */
    @PluginMethod
    public void stopAlarm(PluginCall call) {
        Context c = getContext();
        HabitsNativeCore.setRinging(c, false, 0L);
        c.stopService(new Intent(c, AlarmService.class));
        HabitsNativeCore.clearAlarmFallback(c);
        call.resolve(status());
    }

    /** group + items [{id, at, title, body}] - replaces that group's earlier notifications. */
    @PluginMethod
    public void scheduleNudges(PluginCall call) {
        String group = call.getString("group", "default");
        JSArray items = call.getArray("items");
        JSONArray safe = items == null ? new JSONArray() : items;
        int count = HabitsNativeCore.scheduleNudges(getContext(), group, safe);
        JSObject res = new JSObject();
        res.put("scheduled", count);
        res.put("exact", HabitsNativeCore.canExact(getContext()));
        call.resolve(res);
    }

    @PluginMethod
    public void cancelNudges(PluginCall call) {
        HabitsNativeCore.cancelNudges(getContext(), call.getString("group", "default"));
        call.resolve();
    }
}
