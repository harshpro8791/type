package app.habits.levelup;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CutoutPlugin.class);
        registerPlugin(HabitsNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        showOverLockScreenIfAlarm(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        showOverLockScreenIfAlarm(intent);
    }

    /** The alarm opens the app over the lock screen and keeps the screen on until the mission is done. */
    private void showOverLockScreenIfAlarm(Intent intent) {
        if (intent == null || !intent.getBooleanExtra(HabitsNativeCore.EXTRA_ALARM, false)) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
}
