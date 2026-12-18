package app.habits.levelup;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.os.Build;
import android.provider.Settings;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Shared helpers: alarm-clock scheduling, nudge scheduling, notification channels and the "ringing" flag. */
final class HabitsNativeCore {
    static final String PREFS = "habits_native";
    static final String CH_ALARM = "habits_alarm_v2";
    static final String CH_ALARM_FALLBACK = "habits_alarm_fallback_v2";
    static final String CH_NUDGE = "habits_nudges_v2";
    static final String ACTION_ALARM = "app.habits.levelup.ALARM_FIRE";
    static final String ACTION_NUDGE = "app.habits.levelup.NUDGE_FIRE";
    static final String EXTRA_ALARM = "habits_alarm";
    static final int ALARM_BASE = 3000;
    static final int ALARM_SLOTS = 30;
    static final int FALLBACK_NOTIFICATION_ID = 4243;

    private static final String KEY_TIMES = "alarm_times";
    private static final String KEY_RINGING = "ringing";
    private static final String KEY_RING_AT = "ring_at";
    private static final String NUDGE_PREFIX = "nudges_";
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    private static final int FLAGS_EXISTING = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_NO_CREATE;

    private HabitsNativeCore() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static AlarmManager alarmManager(Context c) {
        return (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    }

    static boolean canExact(Context c) {
        AlarmManager am = alarmManager(c);
        if (am == null) return false;
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
    }

    // -- ringing flag (survives the app being killed) ------------------

    static void setRinging(Context c, boolean ringing, long at) {
        prefs(c).edit().putBoolean(KEY_RINGING, ringing).putLong(KEY_RING_AT, ringing ? at : 0L).apply();
    }

    static boolean isRinging(Context c) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean(KEY_RINGING, false)) return false;
        // Safety: a flag older than 2 hours is stale (the phone was off, the service died...).
        return System.currentTimeMillis() - p.getLong(KEY_RING_AT, 0L) < 2L * 3600_000L;
    }

    static long ringAt(Context c) {
        return prefs(c).getLong(KEY_RING_AT, 0L);
    }

    // -- notification channels -----------------------------------------

    static void ensureChannels(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        // The alarm sound is played by AlarmService itself (alarm volume), so this channel is silent.
        NotificationChannel alarm = new NotificationChannel(CH_ALARM, "Wake-up alarm", NotificationManager.IMPORTANCE_HIGH);
        alarm.setDescription("Shown while the wake-up alarm rings");
        alarm.setSound(null, null);
        alarm.enableVibration(false);
        alarm.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alarm);

        // Used only if the ringing service could not be started: Android plays the alarm tone itself.
        NotificationChannel fallback =
            new NotificationChannel(CH_ALARM_FALLBACK, "Wake-up alarm (backup)", NotificationManager.IMPORTANCE_HIGH);
        fallback.setDescription("Backup alarm sound");
        fallback.setSound(
            Settings.System.DEFAULT_ALARM_ALERT_URI,
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        fallback.enableVibration(true);
        fallback.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(fallback);

        NotificationChannel nudge = new NotificationChannel(CH_NUDGE, "Quotes & reminders", NotificationManager.IMPORTANCE_HIGH);
        nudge.setDescription("Mentor quotes and your daily habit reminder");
        nudge.enableVibration(true);
        nm.createNotificationChannel(nudge);
    }

    static int iconRes(Context c) {
        int id = c.getResources().getIdentifier("ic_stat_habits", "drawable", c.getPackageName());
        return id != 0 ? id : android.R.drawable.ic_dialog_info;
    }

    static Intent openAppIntent(Context c, boolean fromAlarm) {
        Intent i = new Intent(c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        i.putExtra(EXTRA_ALARM, fromAlarm);
        return i;
    }

    // -- wake-up alarm (AlarmManager alarm-clock: survives swipe-away, Doze and reboot) --

    static boolean scheduleAlarms(Context c, long[] times) {
        cancelAlarmSlots(c);
        AlarmManager am = alarmManager(c);
        JSONArray kept = new JSONArray();
        boolean exact = true;
        if (am != null) {
            long now = System.currentTimeMillis();
            int slot = 0;
            for (long t : times) {
                if (t <= now + 1000L || slot >= ALARM_SLOTS) continue;
                Intent fireIntent = new Intent(c, AlarmReceiver.class).setAction(ACTION_ALARM).putExtra("at", t);
                PendingIntent fire = PendingIntent.getBroadcast(c, ALARM_BASE + slot, fireIntent, FLAGS);
                PendingIntent show = PendingIntent.getActivity(c, ALARM_BASE + 100 + slot, openAppIntent(c, false), FLAGS);
                try {
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, show), fire);
                } catch (SecurityException e) {
                    exact = false;
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, fire);
                }
                kept.put(t);
                slot++;
            }
        }
        prefs(c).edit().putString(KEY_TIMES, kept.toString()).apply();
        return exact;
    }

    static void cancelAlarms(Context c) {
        cancelAlarmSlots(c);
        prefs(c).edit().remove(KEY_TIMES).apply();
    }

    private static void cancelAlarmSlots(Context c) {
        AlarmManager am = alarmManager(c);
        if (am == null) return;
        for (int slot = 0; slot < ALARM_SLOTS; slot++) {
            Intent probe = new Intent(c, AlarmReceiver.class).setAction(ACTION_ALARM);
            PendingIntent p = PendingIntent.getBroadcast(c, ALARM_BASE + slot, probe, FLAGS_EXISTING);
            if (p != null) {
                am.cancel(p);
                p.cancel();
            }
        }
    }

    // -- quotes / reminders (shown in the phone's notification panel) --

    static int scheduleNudges(Context c, String group, JSONArray items) {
        cancelNudges(c, group);
        AlarmManager am = alarmManager(c);
        JSONArray kept = new JSONArray();
        if (am != null) {
            long now = System.currentTimeMillis();
            boolean exact = canExact(c);
            for (int i = 0; i < items.length(); i++) {
                JSONObject o = items.optJSONObject(i);
                if (o == null) continue;
                long at = o.optLong("at", 0L);
                int id = o.optInt("id", -1);
                if (id < 0 || at <= now + 500L) continue;
                armNudge(c, am, exact, group, id, at, o.optString("title", ""), o.optString("body", ""), o.optLong("renew", 0L), o.optString("renewTitle", ""), o.optString("renewBody", ""));
                kept.put(o);
            }
        }
        prefs(c).edit().putString(NUDGE_PREFIX + group, kept.toString()).apply();
        return kept.length();
    }

    private static void armNudge(Context c, AlarmManager am, boolean exact, String group, int id, long at, String title, String body, long renew, String renewTitle, String renewBody) {
        Intent in = new Intent(c, NudgeReceiver.class)
            .setAction(ACTION_NUDGE)
            .putExtra("id", id)
            .putExtra("group", group)
            .putExtra("at", at)
            .putExtra("renew", renew)
            .putExtra("renewTitle", renewTitle)
            .putExtra("renewBody", renewBody)
            .putExtra("title", title)
            .putExtra("body", body);
        PendingIntent pi = PendingIntent.getBroadcast(c, id, in, FLAGS);
        try {
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    /**
     * Keeps quotes / reminders coming even if the app is never opened again: when a nudge has just been shown,
     * the same slot is scheduled again `renew` ms later (a new random minute for quotes). The stored list is
     * updated too, so a reboot restores it.
     */
    static void renewNudge(Context c, String group, int id, long firedAt, long renew, String title, String body) {
        if (renew <= 0L || group == null || group.isEmpty()) return;
        AlarmManager am = alarmManager(c);
        if (am == null) return;
        long next = firedAt + renew;
        // Spread the repeat a little so quotes do not land at the exact same minute each cycle.
        if (renew >= 86_400_000L) next += (long) ((Math.random() - 0.5) * 2 * 40 * 60_000L);
        while (next <= System.currentTimeMillis() + 60_000L) next += renew;
        armNudge(c, am, canExact(c), group, id, next, title, body, renew, "", "");
        String stored = prefs(c).getString(NUDGE_PREFIX + group, null);
        try {
            JSONArray arr = stored == null ? new JSONArray() : new JSONArray(stored);
            JSONArray out = new JSONArray();
            boolean replaced = false;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                if (o.optInt("id", -1) == id) {
                    o.put("at", next);
                    o.put("title", title);
                    o.put("body", body);
                    replaced = true;
                }
                out.put(o);
            }
            if (!replaced) {
                JSONObject o = new JSONObject();
                o.put("id", id);
                o.put("at", next);
                o.put("title", title);
                o.put("body", body);
                o.put("renew", renew);
                out.put(o);
            }
            prefs(c).edit().putString(NUDGE_PREFIX + group, out.toString()).apply();
        } catch (JSONException ignored) {
            // The alarm itself is already set.
        }
    }

    static void cancelNudges(Context c, String group) {
        AlarmManager am = alarmManager(c);
        String stored = prefs(c).getString(NUDGE_PREFIX + group, null);
        if (am != null && stored != null) {
            try {
                JSONArray old = new JSONArray(stored);
                for (int i = 0; i < old.length(); i++) {
                    JSONObject o = old.optJSONObject(i);
                    if (o == null) continue;
                    Intent probe = new Intent(c, NudgeReceiver.class).setAction(ACTION_NUDGE);
                    PendingIntent p = PendingIntent.getBroadcast(c, o.optInt("id", -1), probe, FLAGS_EXISTING);
                    if (p != null) {
                        am.cancel(p);
                        p.cancel();
                    }
                }
            } catch (JSONException ignored) {
                // Nothing valid stored.
            }
        }
        prefs(c).edit().remove(NUDGE_PREFIX + group).apply();
    }

    static int pendingNudgeCount(Context c) {
        int total = 0;
        long now = System.currentTimeMillis();
        for (Map.Entry<String, ?> e : prefs(c).getAll().entrySet()) {
            if (!e.getKey().startsWith(NUDGE_PREFIX) || !(e.getValue() instanceof String)) continue;
            try {
                JSONArray arr = new JSONArray((String) e.getValue());
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o != null && o.optLong("at", 0L) > now) total++;
                }
            } catch (JSONException ignored) {
                // skip
            }
        }
        return total;
    }

    static int pendingAlarmCount(Context c) {
        String stored = prefs(c).getString(KEY_TIMES, null);
        if (stored == null) return 0;
        int total = 0;
        long now = System.currentTimeMillis();
        try {
            JSONArray arr = new JSONArray(stored);
            for (int i = 0; i < arr.length(); i++) if (arr.optLong(i, 0L) > now) total++;
        } catch (JSONException ignored) {
            // skip
        }
        return total;
    }

    static long nextAlarmAt(Context c) {
        String stored = prefs(c).getString(KEY_TIMES, null);
        if (stored == null) return 0L;
        long now = System.currentTimeMillis();
        long best = 0L;
        try {
            JSONArray arr = new JSONArray(stored);
            for (int i = 0; i < arr.length(); i++) {
                long t = arr.optLong(i, 0L);
                if (t > now && (best == 0L || t < best)) best = t;
            }
        } catch (JSONException ignored) {
            // skip
        }
        return best;
    }

    /** After a reboot or an app update Android forgets every alarm -> put them all back. */
    static void restoreAll(Context c) {
        SharedPreferences p = prefs(c);
        String times = p.getString(KEY_TIMES, null);
        if (times != null) {
            try {
                JSONArray arr = new JSONArray(times);
                long[] list = new long[arr.length()];
                for (int i = 0; i < list.length; i++) list[i] = arr.optLong(i, 0L);
                scheduleAlarms(c, list);
            } catch (JSONException ignored) {
                // skip
            }
        }
        for (Map.Entry<String, ?> e : p.getAll().entrySet()) {
            if (!e.getKey().startsWith(NUDGE_PREFIX) || !(e.getValue() instanceof String)) continue;
            try {
                scheduleNudges(c, e.getKey().substring(NUDGE_PREFIX.length()), new JSONArray((String) e.getValue()));
            } catch (JSONException ignored) {
                // skip
            }
        }
    }

    // -- notifications -------------------------------------------------

    static void postNudge(Context c, int id, String title, String body) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        ensureChannels(c);
        PendingIntent open = PendingIntent.getActivity(c, 9100 + (id % 500), openAppIntent(c, false), FLAGS);
        Notification n = new Notification.Builder(c, CH_NUDGE)
            .setSmallIcon(iconRes(c))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(open)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .build();
        nm.notify(id, n);
    }

    /** Plan B when the ringing service cannot start: a loud full-screen notification with the alarm tone. */
    static void postAlarmFallback(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        ensureChannels(c);
        PendingIntent open = PendingIntent.getActivity(c, 9001, openAppIntent(c, true), FLAGS);
        Notification n = new Notification.Builder(c, CH_ALARM_FALLBACK)
            .setSmallIcon(iconRes(c))
            .setContentTitle("\u23F0 Wake up, hunter!")
            .setContentText("Open the app and finish your mission to stop the alarm.")
            .setCategory(Notification.CATEGORY_ALARM)
            .setOngoing(true)
            .setAutoCancel(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
            .build();
        n.flags |= Notification.FLAG_INSISTENT;
        nm.notify(FALLBACK_NOTIFICATION_ID, n);
    }

    static void clearAlarmFallback(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(FALLBACK_NOTIFICATION_ID);
    }
}
