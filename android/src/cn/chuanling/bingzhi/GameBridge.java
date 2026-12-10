package cn.chuanling.bingzhi;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

/** The timestamp and the game save are committed in one preferences transaction. */
public final class GameBridge {
    private final SharedPreferences prefs;
    private final int boot;
    private final long anchorTime;
    private final long anchorElapsed;
    private String committedSave;

    private final CampaignRuntime runtime;

    GameBridge(Context context, CampaignRuntime runtime) {
        this.runtime = runtime;
        prefs = context.getSharedPreferences("campaign", Context.MODE_PRIVATE);
        committedSave = prefs.getString("save", "");
        boot = Settings.Global.getInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
        anchorElapsed = SystemClock.elapsedRealtime();
        long wall = System.currentTimeMillis();
        long lastElapsed = prefs.getLong("elapsed", 0);
        long lastTime = prefs.getLong("time", wall);
        if (!prefs.contains("time")) {
            anchorTime = wall;
        } else if (boot == prefs.getInt("boot", -2) && anchorElapsed >= lastElapsed) {
            anchorTime = lastTime + (anchorElapsed - lastElapsed);
        } else {
            long lastWall = prefs.getLong("wall", wall);
            anchorTime = lastTime + Math.max(0L, wall - lastWall);
        }
        checkpoint();
    }

    @JavascriptInterface
    public void publishFrame(String json) {
        runtime.publish(this, json);
    }

    @JavascriptInterface
    public long clock() {
        return anchorTime + (SystemClock.elapsedRealtime() - anchorElapsed);
    }

    @JavascriptInterface
    public synchronized String readSave() {
        return committedSave;
    }

    @JavascriptInterface
    public synchronized boolean writeSave(String text) {
        if (!runtime.active(this) || text == null || !timedEdit().putString("save", text).commit()) return false;
        committedSave = text;
        return true;
    }

    synchronized void checkpoint() {
        // SharedPreferences can update its memory cache even when a disk write fails.
        timedEdit().putString("save", committedSave).commit();
    }

    private SharedPreferences.Editor timedEdit() {
        long elapsed = SystemClock.elapsedRealtime();
        return prefs.edit()
                .putInt("boot", boot)
                .putLong("elapsed", elapsed)
                .putLong("time", anchorTime + (elapsed - anchorElapsed))
                .putLong("wall", System.currentTimeMillis());
    }
}
