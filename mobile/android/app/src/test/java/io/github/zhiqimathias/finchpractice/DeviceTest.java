package io.github.zhiqimathias.finchpractice;

import static org.junit.Assert.*;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import java.io.File;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 36, manifest = Config.NONE)
public class DeviceTest {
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
