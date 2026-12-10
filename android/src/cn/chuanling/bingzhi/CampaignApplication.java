package cn.chuanling.bingzhi;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;

/** Godot owns the single game window, input, navigation and system back. */
public final class CampaignApplication extends Application implements Application.ActivityLifecycleCallbacks {
    private CampaignRuntime runtime;

    @Override public void onCreate() {
        super.onCreate();
        registerActivityLifecycleCallbacks(this);
    }

    @Override public void onActivityCreated(Activity activity, Bundle state) {
        if (activity.getClass().getName().equals("com.godot.game.GodotApp")) {
            if (runtime != null) runtime.close();
            runtime = new CampaignRuntime(activity);
            // Godot installs its content after the Activity-created callback.
            activity.getWindow().getDecorView().post(runtime::start);
        }
    }

    @Override public void onActivityResumed(Activity activity) {
        if (owns(activity)) runtime.resume();
    }

    @Override public void onActivityPaused(Activity activity) {
        if (owns(activity)) runtime.pause();
    }

    @Override public void onActivityDestroyed(Activity activity) {
        if (owns(activity)) {
            runtime.close();
            runtime = null;
        }
    }

    private boolean owns(Activity activity) {
        return runtime != null && runtime.host == activity;
    }
    @Override public void onActivityStarted(Activity activity) {}
    @Override public void onActivityStopped(Activity activity) {}
    @Override public void onActivitySaveInstanceState(Activity activity, Bundle out) {}
}
