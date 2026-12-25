package com.shivam.shivam365online;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

/**
 * Shivam365 shell.
 *
 * This build targets SDK 37, so Android 15 (API 35) and Android 16 (API 36) render the window
 * edge-to-edge no matter what: the Android 15 opt-out attribute is deprecated and disabled from
 * API 36. Calling EdgeToEdge.enable() after the bridge is created (Capacitor 9's recommended
 * order) keeps that same window behaviour on API 26-34 as well, so every device lays out one
 * identical, full-window WebView.
 *
 * The system bar insets are handled by Capacitor's bundled SystemBars plugin, which reads the real
 * window insets and either pads the WebView natively (older WebViews, where the page's
 * env(safe-area-inset-*) values are 0) or publishes them as --safe-area-inset-* CSS variables.
 * capacitor.config.ts selects that "css" mode, and src/styles.css maps it to --sat / --sab, which
 * the screens use to keep headers, buttons, lists and the chat input between the status bar and
 * the navigation bar. Because Capacitor zeroes those values whenever it pads the WebView itself,
 * nothing is ever spaced twice.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Blocks screenshots, screen recording and the recent-apps thumbnail.
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        super.onCreate(savedInstanceState);
        // Capacitor 9 enables edge-to-edge after the bridge (and its WebView) exist, so the
        // SystemBars window insets listener picks the new window state up on the next insets pass.
        EdgeToEdge.enable(this);
    }
}
