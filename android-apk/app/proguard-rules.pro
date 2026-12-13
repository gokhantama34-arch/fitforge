-keepattributes *Annotation*
-keepclassmembers class com.fitforge.app.NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.android.billingclient.api.** { *; }
