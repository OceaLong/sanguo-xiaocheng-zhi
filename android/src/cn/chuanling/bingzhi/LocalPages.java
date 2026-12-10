package cn.chuanling.bingzhi;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

final class LocalPages extends WebViewClient {
    private static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/campaign-native.html";
    private static final String POLICY = "default-src 'self'; script-src 'self';"
            + " style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;"
            + " font-src 'self' data:; media-src 'self' blob:; connect-src 'self';"
            + " object-src 'none'; frame-src 'none'; worker-src 'none';"
            + " base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private final AssetManager assets;
    private final CampaignRuntime activity;

    LocalPages(AssetManager assets, CampaignRuntime activity) {
        this.assets = assets;
        this.activity = activity;
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame()) activity.pageFailed(view, "载入本地启动页",
                "系统网页组件未能打开启动页（" + error.getErrorCode() + "）。");
    }

    @Override
    public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
        if (request.isForMainFrame()) activity.pageFailed(view, "载入本地启动页",
                "启动页读取失败（" + response.getStatusCode() + "）。");
    }

    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        activity.pageFailed(view, "显示战局", detail.didCrash()
                ? "系统网页组件的渲染进程意外退出。" : "系统已回收游戏的渲染进程。");
        return true;
    }

    private static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getEncodedAuthority());
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        return !isLocal(uri) || !request.isForMainFrame() || !"/campaign-native.html".equals(uri.getPath());
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        String path = uri.getPath();
        if (!"GET".equals(request.getMethod()) || !isLocal(uri) || path == null
                || !path.startsWith("/") || path.contains("\\") || path.indexOf(0) >= 0) {
            return missing();
        }
        for (String part : path.substring(1).split("/", -1)) {
            if (part.isEmpty() || part.equals("..") || part.equals(".")) return missing();
        }
        try {
            InputStream stream = assets.open("campaign/" + path.substring(1), AssetManager.ACCESS_STREAMING);
            String mime = mimeType(path);
            Map<String, String> headers = new HashMap<>();
            headers.put("X-Content-Type-Options", "nosniff");
            headers.put("Cache-Control", "no-store");
            if (mime.equals("text/html")) headers.put("Content-Security-Policy", POLICY);
            String charset = mime.startsWith("text/") || mime.equals("application/json") ? "UTF-8" : null;
            return new WebResourceResponse(mime, charset, 200, "OK", headers, stream);
        } catch (IOException missingAsset) {
            return missing();
        }
    }

    private static String mimeType(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "js": case "mjs": return "text/javascript";
            case "html": return "text/html";
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            default:
                String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return mime != null ? mime : "application/octet-stream";
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
                new ByteArrayInputStream(new byte[0]));
    }
}
