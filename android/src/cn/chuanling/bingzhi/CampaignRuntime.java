package cn.chuanling.bingzhi;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebChromeClient;
import org.json.JSONException;
import org.json.JSONObject;

/** The game scene reads versioned frames and sends controls to the local rules runtime. */
public final class CampaignRuntime {
    private static final String TAG = "ChuanlingCampaign";
    private static volatile CampaignRuntime current;
    final Activity host;
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile Frame latest;
    volatile GameBridge bridge;
    WebView page;
    private boolean foreground;
    private Runnable timeout;
    private final Runnable heartbeat = new Runnable() {
        @Override public void run() {
            if (!foreground || current != CampaignRuntime.this) return;
            event("gamepulse");
            main.postDelayed(this, 1000);
        }
    };

    private static final class Frame {
        final String revision;
        final String json;
        Frame(String revision, String json) {
            this.revision = revision;
            this.json = json;
        }
    }

    CampaignRuntime(Activity host) {
        this.host = host;
        current = this;
    }

    @SuppressLint("SetJavaScriptEnabled")
    void start() {
        if (this != current || host.isDestroyed()) return;
        disposePage();
        latest = null;
        try {
            bridge = new GameBridge(host, this);
            page = new WebView(host) {
                @Override public boolean dispatchTouchEvent(MotionEvent event) { return false; }
            };
            page.setAlpha(0f);
            page.setFocusable(false);
            page.setClickable(false);
            page.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            page.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
            WebSettings settings = page.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowContentAccess(false);
            settings.setAllowFileAccess(false);
            settings.setBlockNetworkLoads(true);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            page.setWebChromeClient(new WebChromeClient());
            page.setWebViewClient(new LocalPages(host.getAssets(), this));
            page.addJavascriptInterface(bridge, "NativeGame");
            ViewGroup root = host.findViewById(android.R.id.content);
            int fill = ViewGroup.LayoutParams.MATCH_PARENT;
            root.addView(page, 0, new ViewGroup.LayoutParams(fill, fill));
            final WebView initialPage = page;
            timeout = () -> {
                if (page == initialPage && latest == null && foreground)
                    pageFailed(initialPage, "启用战役", "未收到本机战役数据，请重试。");
            };
            main.postDelayed(timeout, 30000);
            page.loadUrl(LocalPages.START);
        } catch (RuntimeException | LinkageError failure) {
            Log.e(TAG, "Error opening local rules runtime", failure);
            pageFailed(page, "读取战役", "请检查系统 WebView 是否可用，然后重试。");
        }
    }

    public static String campaignFrame(String lastRevision) {
        CampaignRuntime instance = current;
        Frame frame = instance == null ? null : instance.latest;
        return frame == null || frame.revision.equals(lastRevision) ? "" : frame.json;
    }

    public static void campaignAction(String json) {
        CampaignRuntime instance = current;
        if (instance == null || json == null) return;
        instance.main.post(() -> instance.deliver(json));
    }

    private void deliver(String json) {
        if (this != current) return;
        try {
            JSONObject action = new JSONObject(json);
            if ("retry-runtime".equals(action.optString("type"))) {
                start();
                return;
            }
            if (page != null && foreground)
                page.evaluateJavascript("window.CampaignNative && window.CampaignNative.input(JSON.parse("
                        + JSONObject.quote(json) + "))", null);
        } catch (JSONException invalid) {
            Log.w(TAG, "Invalid scene action", invalid);
        }
    }

    boolean active(GameBridge source) {
        return this == current && source == bridge;
    }

    void publish(GameBridge source, String json) {
        if (!active(source) || json == null) return;
        try {
            JSONObject frame = new JSONObject(json);
            String rev = frame.getString("revision");
            // Godot parses every JSON number as a float. Keep the revision stable on both sides.
            if (!(frame.get("revision") instanceof String)) json = frame.put("revision", rev).toString();
            if (!rev.isEmpty()) latest = new Frame(rev, json);
        } catch (JSONException invalid) {
            Log.w(TAG, "Invalid campaign frame", invalid);
        }
    }

    void pageFailed(WebView view, String stage, String detail) {
        if (this != current || view != page) return;
        disposePage();
        String rev = "error-" + SystemClock.elapsedRealtime();
        latest = new Frame(rev, "{\"revision\":" + JSONObject.quote(rev)
                + ",\"error\":" + JSONObject.quote(stage + " · " + detail) + "}");
        Log.w(TAG, stage + " · " + detail);
    }

    private void event(String name) {
        if (page != null)
            page.evaluateJavascript("window.dispatchEvent(new Event('" + name + "'))", null);
    }

    void resume() {
        foreground = true;
        if (page != null) page.onResume();
        event("gameresume");
        main.removeCallbacks(heartbeat);
        main.postDelayed(heartbeat, 1000);
        if (timeout != null && latest == null) {
            main.removeCallbacks(timeout);
            main.postDelayed(timeout, 30000);
        }
    }

    void pause() {
        foreground = false;
        main.removeCallbacks(heartbeat);
        if (page != null) {
            event("gamepause");
            page.onPause();
        }
        if (bridge != null) bridge.checkpoint();
    }

    private void disposePage() {
        if (timeout != null) main.removeCallbacks(timeout);
        timeout = null;
        WebView previous = page;
        page = null;
        bridge = null;
        if (previous == null) return;
        if (previous.getParent() instanceof ViewGroup)
            ((ViewGroup) previous.getParent()).removeView(previous);
        previous.destroy();
    }

    void close() {
        if (current == this) current = null;
        main.removeCallbacksAndMessages(null);
        disposePage();
        latest = null;
    }
}
