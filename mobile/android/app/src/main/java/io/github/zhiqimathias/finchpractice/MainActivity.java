package io.github.zhiqimathias.finchpractice;

import android.app.Activity;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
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
    private FrameLayout root;
    private String theme = "system";

    private boolean systemNight() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applyTheme(String choice) {
        if (browser == null) return;
        theme = choice;
        boolean dark = "dark".equals(choice) || ("system".equals(choice) && systemNight());
        int surface = dark ? 0xff172337 : Color.WHITE;
        root.setBackgroundColor(surface);
        browser.setBackgroundColor(dark ? 0xff0e1625 : 0xfff5f8fd);
        getWindow().setStatusBarColor(surface);
        getWindow().setNavigationBarColor(surface);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (bars != null) bars.setSystemBarsAppearance(dark ? 0 : mask, mask);
        } else {
            View decor = getWindow().getDecorView();
            int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int flags = decor.getSystemUiVisibility();
            decor.setSystemUiVisibility(dark ? flags & ~mask : flags | mask);
        }
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        if (browser != null && "system".equals(theme)) {
            applyTheme(theme);
            browser.evaluateJavascript("window.dispatchEvent(new Event('finchappearance'))", null);
        }
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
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
        Device device = new Device();
        browser.addJavascriptInterface(device, "FinchAndroid");
        applyTheme(device.savedTheme());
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
        private String savedTheme() {
            String text = read();
            if (text != null && !text.isEmpty()) {
                try {
                    String preference = new JSONObject(text).optString("theme");
                    if ("dark".equals(preference) || "light".equals(preference)) return preference;
                } catch (org.json.JSONException ignored) {}
            }
            return "system";
        }

        @JavascriptInterface public boolean systemDark() { return systemNight(); }

        @JavascriptInterface public void appearance(String mode) {
            if ("dark".equals(mode) || "light".equals(mode) || "system".equals(mode)) {
                runOnUiThread(() -> applyTheme(mode));
            }
        }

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
