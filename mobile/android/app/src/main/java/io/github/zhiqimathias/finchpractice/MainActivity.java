package io.github.zhiqimathias.finchpractice;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private WebView browser;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        browser = new WebView(this);
        root.addView(browser);
        setContentView(root);
        WebSettings prefs = browser.getSettings();
        prefs.setAllowContentAccess(false);
        prefs.setAllowFileAccess(false);
        prefs.setBlockNetworkLoads(true);
        prefs.setDomStorageEnabled(false);
        prefs.setCacheMode(WebSettings.LOAD_NO_CACHE);
        prefs.setGeolocationEnabled(false);
        prefs.setJavaScriptEnabled(true);
        browser.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        browser.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest req) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView web, WebResourceRequest req) {
                return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean onRenderProcessGone(WebView web, android.webkit.RenderProcessGoneDetail detail) {
                root.removeView(web);
                web.destroy();
                browser = null;
                recreate();
                return true;
            }
        });
        browser.addJavascriptInterface(new Device(), "FinchAndroid");
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }
        try (InputStream in = getAssets().open("finch.html")) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            for (int n; (n = in.read(chunk)) != -1;) bytes.write(chunk, 0, n);
            browser.loadDataWithBaseURL("https://finch.invalid/", bytes.toString("UTF-8"), "text/html", "utf-8", null);
        } catch (IOException e) {
            TextView error = new TextView(this);
            error.setText("Unable to load bundled practice. Please reinstall Finch.");
            setContentView(error);
        }
    }

    private void navigateBack() {
        if (browser == null) return;
        browser.evaluateJavascript("window.FinchDevice && FinchDevice.back()", value -> {
            if (!"true".equals(value)) moveTaskToBack(true);
        });
    }

    @Override public void onBackPressed() { navigateBack(); }

    @Override protected void onDestroy() {
        if (browser != null) {
            browser.removeJavascriptInterface("FinchAndroid");
            browser.destroy();
        }
        super.onDestroy();
    }

    public final class Device {
        private final AtomicFile progress = new AtomicFile(new File(getNoBackupFilesDir(), "progress.json"));
        @JavascriptInterface public synchronized String read() {
            try {
                // openRead (via readFully) recovers an interrupted legacy
                // write even if only the backup exists.
                String text = new String(progress.readFully(), StandardCharsets.UTF_8);
                new JSONObject(text).getJSONObject("levels");
                return text;
            } catch (FileNotFoundException e) {
                File file = progress.getBaseFile();
                if (file.exists() || new File(file.getPath() + ".bak").exists()
                        || !file.getParentFile().canRead()) return null;
                return "";
            } catch (Exception e) { return null; }
        }

        @JavascriptInterface public synchronized boolean save(String text) {
            if (text == null || text.length() > 8 * 1024 * 1024) return false;
            FileOutputStream out = null;
            try {
                new JSONObject(text).getJSONObject("levels");
                byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
                if (bytes.length > 8 * 1024 * 1024) return false;
                out = progress.startWrite();
                out.write(bytes);
                progress.finishWrite(out);
                out = null;
                // AtomicFile can log a failed rename without throwing.
                return Arrays.equals(bytes, progress.readFully());
            } catch (Exception e) {
                if (out != null) progress.failWrite(out);
                return false;
            }
        }

        @JavascriptInterface public void feedback(String result) {
            runOnUiThread(() -> {
                if (browser == null) return;
                int effect = HapticFeedbackConstants.VIRTUAL_KEY;
                if (Build.VERSION.SDK_INT >= 30) effect = "right".equals(result)
                        ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.REJECT;
                browser.performHapticFeedback(effect);
            });
        }
    }
}
