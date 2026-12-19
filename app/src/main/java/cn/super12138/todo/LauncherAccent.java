package cn.super12138.todo;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleEventObserver;
import androidx.lifecycle.ProcessLifecycleOwner;
import java.util.ArrayList;

/** Only launcher aliases change state. Direct launches, deep links and widgets keep their real activity. */
public final class LauncherAccent {
    private LauncherAccent() {}

    private static final String[] ALIASES = {
        "cn.super12138.todo.launcher.Default",
        "cn.super12138.todo.launcher.Ocean",
        "cn.super12138.todo.launcher.Forest",
        "cn.super12138.todo.launcher.Teal",
        "cn.super12138.todo.launcher.Lavender",
        "cn.super12138.todo.launcher.Rose",
        "cn.super12138.todo.launcher.Sunset",
        "cn.super12138.todo.launcher.Dynamic"
    };

    private static ComponentName component(Context context, int index) {
        return new ComponentName(context, ALIASES[index]);
    }

    private static final String PREFERENCES = "launcher_accent";
    private static final String CHOICE = "choice";
    private static boolean observing;

    public static int current(Context context) {
        int selected = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getInt(CHOICE, 0);
        return selected >= 0 && selected < ALIASES.length ? selected : 0;
    }

    // Some launchers remove the running task when its entry is disabled. Update the UI
    // immediately, but wait until the entire app is hidden to replace that entry.
    public static void select(Context context, int index) {
        if (index < 0 || index >= ALIASES.length) return;
        Context app = context.getApplicationContext();
        if (current(app) != index)
            app.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit().putInt(CHOICE, index).apply();
        watch(app);
    }

    public static void watch(Context context) {
        if (observing) return;
        observing = true;
        Context app = context.getApplicationContext();
        ProcessLifecycleOwner.get().getLifecycle().addObserver((LifecycleEventObserver) (owner, event) -> {
            if (event == Lifecycle.Event.ON_STOP) applyLauncher(app, current(app));
        });
    }

    private static void applyLauncher(Context context, int index) {
        PackageManager pm = context.getPackageManager();
        int flags = PackageManager.DONT_KILL_APP;
        // On older versions enable the replacement first, so an interruption never hides the app.
        ArrayList<Integer> changes = new ArrayList<>();
        for (int i = 0; i < ALIASES.length; i++) {
            int state = pm.getComponentEnabledSetting(component(context, i));
            boolean enabled = state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                || (i == 0 && state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT);
            if (enabled != (i == index)) changes.add(i == index ? 0 : changes.size(), i);
        }
        if (changes.isEmpty()) return;
        if (Build.VERSION.SDK_INT >= 33) {
            ArrayList<PackageManager.ComponentEnabledSetting> batch = new ArrayList<>();
            for (int i : changes)
                batch.add(new PackageManager.ComponentEnabledSetting(component(context, i), stateFor(i, index), flags));
            pm.setComponentEnabledSettings(batch);
        } else {
            for (int i : changes) pm.setComponentEnabledSetting(component(context, i), stateFor(i, index), flags);
        }
    }

    private static int stateFor(int i, int index) {
        return i == index ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
    }

    // Custom colours keep their exact seed in the app. Launchers require packaged drawables.
    public static int closest(int color) {
        int[] seeds = {0xFF0061A4, 0xFF386A20, 0xFF006A6A, 0xFF6750A4, 0xFF984061, 0xFF9C432E};
        float[] hsv = new float[3];
        android.graphics.Color.colorToHSV(color, hsv);
        float[] sample = new float[3];
        int best = 0;
        float distance = Float.MAX_VALUE;
        for (int i = 0; i < seeds.length; i++) {
            android.graphics.Color.colorToHSV(seeds[i], sample);
            float delta = Math.abs(hsv[0] - sample[0]);
            delta = Math.min(delta, 360 - delta);
            if (delta < distance) {
                best = i + 1;
                distance = delta;
            }
        }
        return best;
    }
}
