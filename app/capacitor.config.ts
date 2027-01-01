import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shiv.shivamgroup',
  appName: 'Shivam365',
  webDir: 'dist',
  loggingBehavior: 'none',
  server: { androidScheme: 'https', cleartext: false },
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
  plugins: {
    // Capacitor's bundled SystemBars plugin owns the Android window insets. In "css" mode it
    // publishes the real status/navigation bar insets as --safe-area-inset-* CSS variables, and
    // writes 0px while it pads the WebView natively on older WebViews. Either way the page gets
    // one consistent number per edge (see --sat / --sab in src/styles.css) instead of relying on
    // env(safe-area-inset-*), which Android WebView versions before 140 report as 0.
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
