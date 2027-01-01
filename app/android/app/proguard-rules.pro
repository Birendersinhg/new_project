# Release rules: R8 full mode shrinks, optimizes and renames everything not listed here.
#
# Already supplied automatically, so not repeated:
#   - manifest and layout classes (aapt rules), AndroidX (library consumer rules)
#   - Capacitor plugins, @PluginMethod / callback methods and their annotations
#     (capacitor-android consumer rules; plugins are loaded by class name from
#     capacitor.plugins.json)
#   - @JavascriptInterface methods (proguard-android-optimize.txt)

# Read at runtime through reflection.
-keepattributes *Annotation*

# Move renamed classes into the root package and widen access so more can be merged.
-repackageclasses ''
-allowaccessmodification

# No original file names or line numbers in stack traces.
-renamesourcefileattribute x

# Strip logging from the release build.
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
    public static int i(...);
    public static int w(...);
    public static int e(...);
    public static int wtf(...);
    public static int println(...);
}
-assumenosideeffects class java.lang.Throwable {
    public void printStackTrace();
}
