package app.habits.levelup;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/**
 * The ringing alarm. A foreground service keeps the sound going (alarm volume, looping) even if the
 * notification is swiped away or the app is removed from Recents. It only stops when the web app calls
 * stopAlarm() after the wake-up mission, or after a 60-minute safety limit.
 */
public class AlarmService extends Service {
    static final String ACTION_START = "app.habits.levelup.ALARM_START";
    static final String ACTION_REPOST = "app.habits.levelup.ALARM_REPOST";
    private static final int NOTIFICATION_ID = 4242;
    private static final long MAX_RING_MS = 60L * 60_000L;

    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable safetyStop = new Runnable() {
        @Override
        public void run() {
            HabitsNativeCore.setRinging(AlarmService.this, false, 0L);
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
        }
    };

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;

        // Restarted by Android with no intent: only continue if an alarm is really still ringing.
        if (intent == null && !HabitsNativeCore.isRinging(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        try {
            Notification notification = buildNotification();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception e) {
            // Android refused to run us as a foreground service -> loud full-screen notification instead.
            HabitsNativeCore.postAlarmFallback(this);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (!ACTION_REPOST.equals(action)) {
            if (!HabitsNativeCore.isRinging(this)) {
                HabitsNativeCore.setRinging(this, true, System.currentTimeMillis());
            }
            startRinging();
            handler.removeCallbacks(safetyStop);
            handler.postDelayed(safetyStop, MAX_RING_MS);
        }
        return START_STICKY;
    }

    private Notification buildNotification() {
        HabitsNativeCore.ensureChannels(this);
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent open = PendingIntent.getActivity(this, 9001, HabitsNativeCore.openAppIntent(this, true), flags);
        // If the user swipes the notification away, put it straight back (the alarm keeps ringing anyway).
        PendingIntent repost = PendingIntent.getService(
            this, 9002, new Intent(this, AlarmService.class).setAction(ACTION_REPOST), flags);
        Notification.Builder b = new Notification.Builder(this, HabitsNativeCore.CH_ALARM)
            .setSmallIcon(HabitsNativeCore.iconRes(this))
            .setContentTitle("\u23F0 Wake up, hunter!")
            .setContentText("Open the app and finish your mission to stop the alarm.")
            .setCategory(Notification.CATEGORY_ALARM)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
            .setDeleteIntent(repost)
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        }
        return b.build();
    }

    private void startRinging() {
        if (player != null) return;

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null && wakeLock == null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "habits:alarm");
            wakeLock.acquire(MAX_RING_MS);
        }

        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager != null) {
            try {
                // A muted alarm is a useless alarm: make sure the alarm volume is clearly audible.
                int max = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM);
                int want = Math.max(1, Math.round(max * 0.8f));
                if (audioManager.getStreamVolume(AudioManager.STREAM_ALARM) < want) {
                    audioManager.setStreamVolume(AudioManager.STREAM_ALARM, want, 0);
                }
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
                    .setAudioAttributes(attrs)
                    .build();
                audioManager.requestAudioFocus(focusRequest);
            } catch (Exception ignored) {
                // Volume / focus are best effort.
            }
        }

        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(attrs);
            int raw = getResources().getIdentifier("alarm", "raw", getPackageName());
            if (raw != 0) {
                AssetFileDescriptor afd = getResources().openRawResourceFd(raw);
                mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                afd.close();
            } else {
                mp.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
            }
            mp.setLooping(true);
            mp.prepare();
            mp.start();
            player = mp;
        } catch (Exception e) {
            HabitsNativeCore.postAlarmFallback(this);
        }

        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            startVibration(attrs);
        }
    }

    @SuppressWarnings("deprecation")
    private void startVibration(AudioAttributes attrs) {
        try {
            vibrator.vibrate(VibrationEffect.createWaveform(new long[] {0, 800, 500}, 0), attrs);
        } catch (Exception ignored) {
            // Vibration is optional.
        }
    }

    private void stopRinging() {
        handler.removeCallbacks(safetyStop);
        if (player != null) {
            try {
                player.stop();
            } catch (Exception ignored) {
                // Already stopped.
            }
            player.release();
            player = null;
        }
        if (vibrator != null) {
            vibrator.cancel();
            vibrator = null;
        }
        if (audioManager != null && focusRequest != null) {
            audioManager.abandonAudioFocusRequest(focusRequest);
            focusRequest = null;
        }
        if (wakeLock != null) {
            if (wakeLock.isHeld()) wakeLock.release();
            wakeLock = null;
        }
        HabitsNativeCore.clearAlarmFallback(this);
    }

    @Override
    public void onDestroy() {
        stopRinging();
        HabitsNativeCore.setRinging(this, false, 0L);
        super.onDestroy();
    }
}
