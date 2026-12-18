package app.habits.levelup;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Shows a scheduled quote / habit reminder in the phone's notification panel, then re-arms it if it repeats. */
public class NudgeReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        int id = intent.getIntExtra("id", 1);
        HabitsNativeCore.postNudge(context, id, title != null ? title : "", body != null ? body : "");
        long renew = intent.getLongExtra("renew", 0L);
        if (renew > 0L) {
            String renewTitle = intent.getStringExtra("renewTitle");
            String renewBody = intent.getStringExtra("renewBody");
            HabitsNativeCore.renewNudge(
                context,
                intent.getStringExtra("group"),
                id,
                intent.getLongExtra("at", System.currentTimeMillis()),
                renew,
                renewTitle != null && !renewTitle.isEmpty() ? renewTitle : (title != null ? title : ""),
                renewBody != null && !renewBody.isEmpty() ? renewBody : (body != null ? body : ""));
        }
    }
}
