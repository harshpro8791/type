package app.habits.levelup;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Fires at the exact alarm time (even if the app was swiped away) and starts the ringing service. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        long at = intent != null ? intent.getLongExtra("at", System.currentTimeMillis()) : System.currentTimeMillis();
        HabitsNativeCore.setRinging(context, true, at);
        try {
            Intent service = new Intent(context, AlarmService.class).setAction(AlarmService.ACTION_START).putExtra("at", at);
            context.startForegroundService(service);
        } catch (Exception e) {
            HabitsNativeCore.postAlarmFallback(context);
        }
    }
}
