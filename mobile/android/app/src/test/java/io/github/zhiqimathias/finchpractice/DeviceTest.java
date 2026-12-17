package io.github.zhiqimathias.finchpractice;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;
import android.graphics.drawable.ColorDrawable;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.webkit.WebSettings;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import java.io.File;
import java.nio.file.Files;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 36)
public class DeviceTest {
    @Test @Config(qualifiers = "night")
    public void matchesSystemAndRestoresTheExplicitAppearanceBeforeRendering() {
        var controller = Robolectric.buildActivity(MainActivity.class).setup();
        MainActivity activity = controller.get();
        var device = activity.new Device();
        assertTrue(device.systemDark());
        ViewGroup content = activity.findViewById(android.R.id.content);
        var root = content.getChildAt(0);
        assertEquals(0xff172337, ((ColorDrawable) root.getBackground()).getColor());
        device.appearance("light");
        assertEquals(0xffffffff, ((ColorDrawable) root.getBackground()).getColor());
        device.appearance("system");
        assertEquals(0xff172337, ((ColorDrawable) root.getBackground()).getColor());
        assertTrue(device.save("{\"levels\":{},\"theme\":\"light\"}"));
        controller.recreate();
        ViewGroup reopened = controller.get().findViewById(android.R.id.content);
        assertEquals(0xffffffff, ((ColorDrawable) reopened.getChildAt(0).getBackground()).getColor());
        controller.pause().stop().destroy();
    }

    @Test public void recoversInterruptedLegacyAtomicWrite() throws Exception {
        MainActivity activity = Robolectric.buildActivity(MainActivity.class).get();
        File backup = new File(activity.getNoBackupFilesDir(), "progress.json.bak");
        String previous = "{\"levels\":{\"1\":{\"attempts\":3}}}";
        Files.writeString(backup.toPath(), previous);
        assertEquals(previous, activity.new Device().read());
    }

    @Test public void reportsFailureWhenProgressCannotBeReplaced() throws Exception {
        MainActivity activity = Robolectric.buildActivity(MainActivity.class).get();
        File target = new File(activity.getNoBackupFilesDir(), "progress.json");
        assertTrue(target.mkdir());
        assertTrue(new File(target, "busy").createNewFile());
        assertFalse(activity.new Device().save("{\"levels\":{}}"));
    }

    @Test public void launchOfflineUseBackAndRecreateWithTheBundledPage() {
        var controller = Robolectric.buildActivity(MainActivity.class).setup();
        MainActivity activity = controller.get();
        ViewGroup content = activity.findViewById(android.R.id.content);
        WebView web = (WebView) ((ViewGroup) content.getChildAt(0)).getChildAt(0);
        var shadow = shadowOf(web);
        var bundled = shadow.getLastLoadDataWithBaseURL();
        assertEquals("https://finch.invalid/", bundled.baseUrl);
        assertTrue(bundled.data.contains("window.FinchDevice="));
        assertTrue(bundled.data.contains("connect-src 'none'"));
        WebSettings settings = web.getSettings();
        assertTrue(settings.getJavaScriptEnabled());
        assertTrue(settings.getBlockNetworkLoads());
        assertFalse(settings.getAllowFileAccess());
        assertFalse(settings.getAllowContentAccess());
        assertFalse(settings.getDomStorageEnabled());
        assertTrue(shadow.getWebViewClient().shouldOverrideUrlLoading(web, (android.webkit.WebResourceRequest)null));
        var store = (MainActivity.Device) shadow.getJavascriptInterface("FinchAndroid");
        String progress = "{\"levels\":{\"1\":{\"attempts\":1}},\"tab\":\"tests\"}";
        assertTrue(store.save(progress));
        activity.onBackPressed();
        assertTrue(shadow.getLastEvaluatedJavascript().contains("FinchDevice.back()"));
        shadow.getLastEvaluatedJavascriptCallback().onReceiveValue("true");
        controller.recreate();
        assertTrue(shadow.wasDestroyCalled());
        assertNull(shadow.getJavascriptInterface("FinchAndroid"));
        assertEquals(progress, controller.get().new Device().read());
        controller.pause().stop().destroy();
    }

    @Test public void unreadableFileDoesNotLookLikeANewInstall() throws Exception {
        MainActivity activity = Robolectric.buildActivity(MainActivity.class).get();
        MainActivity.Device store = activity.new Device();
        File file = new File(activity.getNoBackupFilesDir(), "progress.json");
        Files.write(file.toPath(), "{broken".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        assertNull(store.read());
        assertFalse(store.save("{\"levels\":[] }"));
        assertFalse(store.save("x".repeat(8 * 1024 * 1024 + 1)));
        assertNull(store.read());
        assertTrue(store.save("{\"levels\":{}}"));
        assertEquals("{\"levels\":{}}", store.read());
    }

    @Test public void savesOnlyInPrivateNoBackupFilesAndSurvivesRecreation() {
        MainActivity activity = Robolectric.buildActivity(MainActivity.class).get();
        MainActivity.Device store = activity.new Device();
        assertEquals("", store.read());
        String progress = "{\"levels\":{\"cfp\":{\"guessed\":[\"example\"]}},\"points\":50}";
        assertTrue(store.save(progress));
        assertTrue(new File(activity.getNoBackupFilesDir(), "progress.json").isFile());
        assertFalse(new File(activity.getFilesDir(), "progress.json").exists());
        MainActivity reopened = Robolectric.buildActivity(MainActivity.class).get();
        MainActivity.Device second = reopened.new Device();
        assertEquals(progress, second.read());
        assertFalse(second.save("damaged"));
        assertEquals(progress, second.read());
        assertTrue(second.save("{\"levels\":{}}"));
        assertEquals("{\"levels\":{}}", store.read());
    }
}
