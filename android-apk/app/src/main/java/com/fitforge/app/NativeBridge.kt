package com.fitforge.app

import android.webkit.JavascriptInterface

class NativeBridge(private val host: MainActivity) {

    @JavascriptInterface
    fun isNativeAndroid(): Boolean = true

    @JavascriptInterface
    fun isDebugBuild(): Boolean = BillingRules.allowDebugProToggle(BuildConfig.DEBUG)

    @JavascriptInterface
    fun speak(text: String, lang: String) {
        host.speakText(text, lang)
    }

    @JavascriptInterface
    fun stopSpeaking() {
        host.stopTts()
    }

    @JavascriptInterface
    fun haptic(style: String) {
        host.triggerHaptic(style)
    }

    @JavascriptInterface
    fun pickMealPhoto(source: String) {
        host.requestMealPhoto(source)
    }

    @JavascriptInterface
    fun getTodaySteps(): Int = host.getCachedTodaySteps()

    @JavascriptInterface
    fun requestStepPermission() {
        host.requestActivityRecognition()
    }

    @JavascriptInterface
    fun startForegroundTimer(title: String, seconds: Int) {
        host.startRestTimerService(title, seconds)
    }

    @JavascriptInterface
    fun stopForegroundTimer() {
        host.stopRestTimerService()
    }

    @JavascriptInterface
    fun shareImageBase64(base64Png: String, title: String) {
        host.sharePngCard(base64Png, title)
    }

    @JavascriptInterface
    fun exportTextFile(filename: String, mimeType: String, content: String) {
        host.exportTextDocument(filename, mimeType, content)
    }

    @JavascriptInterface
    fun purchasePro(productId: String, userId: String) {
        host.launchBillingPurchase(productId, userId)
    }

    @JavascriptInterface
    fun restorePurchases() {
        host.launchBillingRestore()
    }
}
