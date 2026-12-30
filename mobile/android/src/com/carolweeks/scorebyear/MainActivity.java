/*
 * Score by Ear for Android. Shows the app (assets/www) in a WebView and connects it to Android: the phone's
 * own voice, TalkBack, saving and opening files where you choose, and the Back button.
 * Only the page with the YouTube player uses the internet. The app asks for no permissions.
 * Copyright (C) 2026 Carol and Josh (jhdrummer3). GNU AGPL v3 or later.
 */
package com.carolweeks.scorebyear;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.accessibility.AccessibilityManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;

public class MainActivity extends Activity implements TextToSpeech.OnInitListener {
    // The app is served from this made-up https address so it can save settings
    // (localStorage) like a normal web page.
    private static final String HOST = "appassets.scorebyear.local";
    private static final String START = "https://" + HOST + "/www/index.html";

    private WebView web;
    private volatile boolean tube = false;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private static final int SAVE = 7;
    // The request that waits until you have chosen where the file goes.
    private int saving = 0;
    // Android may close the app while you choose. Then the app starts afresh, and this is what the page still has to hear.
    private boolean late = false, loaded = false;
    private String lateWord = null;
    private static final int OPEN = 8;
    private int opening = 0;
    // A sound file is big: it is copied here, and the page fetches it from the address /song.
    private boolean sound = false;
    private File songFile() { return new File(getCacheDir(), "song.tmp"); }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(Math.round(getResources().getConfiguration().fontScale * 100));
        web.setWebViewClient(new AssetClient());
        web.setWebChromeClient(new android.webkit.WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "AppNative");
        setContentView(web);
        tts = new TextToSpeech(this, this);
        if (state != null) { saving = state.getInt("saving", 0); opening = state.getInt("opening", 0); sound = state.getBoolean("sound", false); late = saving != 0 || opening != 0; }
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS) return;
        tts.setLanguage(Locale.getDefault());
        ttsReady = true;
    }

    private File waitingFile() { return new File(getCacheDir(), "save.tmp"); }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == OPEN && opening != 0) { final int id = opening; opening = 0; openFile(id, result == RESULT_OK && data != null ? data.getData() : null); return; }
        if (code != SAVE || saving == 0) return;
        final int id = saving; saving = 0;
        final Uri to = result == RESULT_OK && data != null ? data.getData() : null;
        if (to == null) { waitingFile().delete(); reply(id, true, "no"); return; }
        new Thread(() -> {
            try (InputStream in = new FileInputStream(waitingFile()); OutputStream out = getContentResolver().openOutputStream(to)) {
                byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n);
                reply(id, true, "yes");
            } catch (Exception e) { reply(id, false, "not saved"); }
            waitingFile().delete();
        }).start();
    }

    /** Reads the file that you chose, and gives its name and bytes to the app. */
    private void openFile(final int id, final Uri from) {
        if (from == null) { reply(id, true, "null"); return; }
        new Thread(() -> {
            String name = "Score";
            try (android.database.Cursor c = getContentResolver().query(from, new String[] { android.provider.OpenableColumns.DISPLAY_NAME }, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0); } catch (Exception e) { /* it has no name */ }
            try (InputStream in = getContentResolver().openInputStream(from)) {
                if (sound) {
                    long all = 0; byte[] c = new byte[65536]; int k; try (OutputStream to = new FileOutputStream(songFile())) { while ((k = in.read(c)) > 0) { to.write(c, 0, k); all += k; if (all > 200000000L) throw new IOException("too big"); } }
                    reply(id, true, new JSONObject().put("name", name).put("song", true).toString()); return;
                }
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream(); byte[] b = new byte[65536]; int n;
                while ((n = in.read(b)) > 0) { out.write(b, 0, n); if (out.size() > 20000000) throw new IOException("too big"); }
                reply(id, true, new JSONObject().put("name", name).put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)).toString());
            } catch (Exception e) { reply(id, false, "not read"); }
        }).start();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); out.putInt("saving", saving); out.putInt("opening", opening); out.putBoolean("sound", sound); }

    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.appPause && appPause()", null);
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack ? appBack() : false", value -> { if (!"true".equals(value)) finish(); });
    }

    /** Serves the app's own files from the APK. The page itself loads nothing from the internet. */
    private class AssetClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            if (tube && youtube(req.getUrl())) return null;
            if (!HOST.equals(req.getUrl().getHost())) return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null, null);
            String path = req.getUrl().getPath();
            if (path == null || path.contains("..")) return null;
            if ("/song".equals(path)) try { return new WebResourceResponse("application/octet-stream", null, new FileInputStream(songFile())); } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null); }
            try {
                InputStream in = getAssets().open(path.substring(1));
                return new WebResourceResponse(mime(path), "utf-8", in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null);
            }
        }
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            if (HOST.equals(req.getUrl().getHost())) return false;
            if (!req.isForMainFrame() && tube && youtube(req.getUrl())) return false;
            if (tube && req.isForMainFrame() && req.hasGesture() && youtube(req.getUrl())) try { startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl())); } catch (Exception e) { /* no browser */ }
            return true;
        }
        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) { tube = url != null && url.startsWith("https://" + HOST + "/www/tube.html"); }
        /** What the YouTube player itself needs, and only on its own page. */
        private boolean youtube(Uri u) {
            String h = u.getHost(); if (h == null || !"https".equals(u.getScheme())) return false;
            for (String d : new String[] { "youtube.com", "youtube-nocookie.com", "ytimg.com", "googlevideo.com", "ggpht.com", "google.com", "gstatic.com", "googleapis.com", "doubleclick.net", "googleusercontent.com" }) if (h.equals(d) || h.endsWith("." + d)) return true;
            return false;
        }
        @Override
        public void onPageFinished(WebView view, String url) { loaded = true; sayLate(); }
        private String mime(String p) {
            if (p.endsWith(".html")) return "text/html";
            if (p.endsWith(".js")) return "application/javascript";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".png")) return "image/png";
            return "application/octet-stream";
        }
    }

    private void sayLate() { if (loaded && lateWord != null) { web.evaluateJavascript(lateWord, null); lateWord = null; } }

    private void reply(final int id, final boolean ok, final String data) {
        if (late) { late = false; runOnUiThread(() -> { lateWord = "window.appLate && appLate(" + ok + "," + JSONObject.quote(data == null ? "" : data) + ")"; sayLate(); }); return; }
        final String js = "window.appReply && appReply(" + id + "," + ok + "," + JSONObject.quote(data == null ? "" : data) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    /** Functions the app can call as window.AppNative.*. */
    private class Bridge {
        /** Asks for something that takes time; the answer comes back through appReply(id, ok, data). */
        @JavascriptInterface
        public void request(final int id, final String method, final String argsJson) {
            final JSONObject a;
            try { a = new JSONObject(argsJson == null ? "{}" : argsJson); } catch (Exception e) { reply(id, false, "bad request"); return; }
            switch (method) {
                case "openSound":
                case "open": runOnUiThread(() -> {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"); if ("openSound".equals(method)) i.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "audio/*", "video/*" });
                    try { opening = id; sound = "openSound".equals(method); startActivityForResult(i, OPEN); } catch (Exception e) { opening = 0; reply(id, false, "no file app"); } }); return;
                case "saveStart": reply(id, !waitingFile().exists() || waitingFile().delete(), "true"); return;
                case "saveChunk":
                    try (OutputStream out = new FileOutputStream(waitingFile(), true)) { out.write(Base64.decode(a.optString("data"), Base64.DEFAULT)); reply(id, true, "true"); } catch (Exception e) { reply(id, false, "no room"); }
                    return;
                case "saveEnd": runOnUiThread(() -> {
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(a.optString("type")).putExtra(Intent.EXTRA_TITLE, a.optString("name"));
                    try { saving = id; startActivityForResult(i, SAVE); } catch (Exception e) { saving = 0; reply(id, false, "no file app"); } }); return;
                default: reply(id, false, "unknown");
            }
        }

        /** The app voice for short messages. urgent = interrupt what is being said now. */
        @JavascriptInterface
        public void speak(String text, float rate, boolean urgent) {
            if (!ttsReady) return;
            tts.setSpeechRate(Math.max(0.5f, Math.min(2.5f, rate)));
            tts.speak(text, urgent ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, "app");
        }

        @JavascriptInterface
        public void stop() { if (ttsReady) tts.stop(); }

        @JavascriptInterface
        public boolean isScreenReaderOn() {
            AccessibilityManager am = (AccessibilityManager) getSystemService(Context.ACCESSIBILITY_SERVICE);
            return am != null && am.isEnabled() && am.isTouchExplorationEnabled();
        }
    }
}
