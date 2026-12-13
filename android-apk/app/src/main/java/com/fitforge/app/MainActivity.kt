package com.fitforge.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.util.Base64
import android.view.ViewGroup
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.min

class MainActivity : AppCompatActivity(), TextToSpeech.OnInitListener, SensorEventListener {

    private lateinit var webView: WebView
    private lateinit var billingManager: BillingManager
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var sensorManager: SensorManager? = null
    private var stepSensor: Sensor? = null
    @Volatile
    private var cachedTodaySteps = 0
    private var tempCameraUri: Uri? = null

    private val cameraPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) launchCameraCapture()
            else sendJsError("__onFitForgePhotoError", "Kamera izni verilmedi.")
        }

    private val activityRecPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) registerStepCounter()
        }

    private val notifPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

    private val takePictureLauncher =
        registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
            val uri = tempCameraUri
            if (ok && uri != null) {
                processUriToBase64Jpeg(uri)
            } else {
                File(cacheDir, "camera").listFiles()?.forEach { it.delete() }
                sendJsError("__onFitForgePhotoError", "Fotoğraf çekilmedi.")
            }
        }

    private val galleryPickerLauncher =
        registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
            if (uri != null) processUriToBase64Jpeg(uri)
            else sendJsError("__onFitForgePhotoError", "Fotoğraf seçilmedi.")
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, true)
        val insetsController = WindowCompat.getInsetsController(window, window.decorView)
        insetsController.isAppearanceLightStatusBars = false
        insetsController.isAppearanceLightNavigationBars = false

        tts = TextToSpeech(this, this)
        billingManager = BillingManager(this) { jsonStr ->
            val quoted = JSONObject.quote(jsonStr)
            runJs("window.__onFitForgeBillingResult && window.__onFitForgeBillingResult($quoted);")
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#090D16"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#090D16"))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        root.addView(webView)
        setContentView(root)

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime()
            )
            v.setPadding(insets.left, insets.top, insets.right, insets.bottom)
            windowInsets
        }
        ViewCompat.requestApplyInsets(root)

        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            useWideViewPort = true
            loadWithOverviewMode = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        webView.addJavascriptInterface(NativeBridge(this), "FitForgeNative")

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url.toString()
                if (url.startsWith("https://appassets.androidplatform.net/")) return false
                if (url.startsWith("https://") || url.startsWith("mailto:")) {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    } catch (_: Exception) {}
                    return true
                }
                return true
            }
        }

        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("window.__onAndroidBackPress ? window.__onAndroidBackPress() : false;") { res ->
                    if (res != "true") {
                        if (webView.canGoBack()) webView.goBack() else finish()
                    }
                }
            }
        })

        sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        stepSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        if (hasActivityRecognitionPerm()) registerStepCounter()
        billingManager.settleExistingPurchasesSilently()
    }

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
    }

    fun speakText(text: String, lang: String) {
        if (!ttsReady) return
        runOnUiThread {
            tts?.language = if (lang == "en") Locale.US else Locale("tr", "TR")
            tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "fitforge_tts")
        }
    }

    fun stopTts() {
        runOnUiThread { tts?.stop() }
    }

    fun triggerHaptic(style: String) {
        val ms = when (style) {
            "success" -> 60L
            "medium" -> 35L
            else -> 18L
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vm.defaultVibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
                } else {
                    @Suppress("DEPRECATION")
                    v.vibrate(ms)
                }
            }
        } catch (_: Exception) {}
    }

    fun requestMealPhoto(source: String) {
        runOnUiThread {
            if (source == "gallery") {
                galleryPickerLauncher.launch("image/*")
            } else {
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    launchCameraCapture()
                } else {
                    cameraPermLauncher.launch(Manifest.permission.CAMERA)
                }
            }
        }
    }

    private fun launchCameraCapture() {
        try {
            val dir = File(cacheDir, "camera").apply { mkdirs() }
            val photoFile = File(dir, "meal_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", photoFile)
            tempCameraUri = uri
            takePictureLauncher.launch(uri)
        } catch (e: Exception) {
            sendJsError("__onFitForgePhotoError", e.message ?: "Kamera başlatılamadı.")
        }
    }

    private fun processUriToBase64Jpeg(uri: Uri) {
        Thread {
            try {
                val input = contentResolver.openInputStream(uri)
                    ?: throw IllegalStateException("Dosya açılamadı.")
                val decoded = BitmapFactory.decodeStream(input)
                input.close()
                if (decoded == null) throw IllegalStateException("Görsel çözümlenemedi.")

                val maxDim = 1024f
                val scale = min(1f, maxDim / maxOf(decoded.width, decoded.height))
                val targetW = (decoded.width * scale).toInt().coerceAtLeast(1)
                val targetH = (decoded.height * scale).toInt().coerceAtLeast(1)
                val scaled = Bitmap.createScaledBitmap(decoded, targetW, targetH, true)

                val baos = ByteArrayOutputStream()
                scaled.compress(Bitmap.CompressFormat.JPEG, 80, baos)
                val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)

                // Immediately delete temp camera file (ephemeral meal photo guarantee)
                if (uri == tempCameraUri) {
                    File(cacheDir, "camera").listFiles()?.forEach { it.delete() }
                }

                val qB64 = JSONObject.quote(b64)
                runJs("window.__onFitForgePhotoResult && window.__onFitForgePhotoResult($qB64, 'image/jpeg');")
            } catch (e: Exception) {
                sendJsError("__onFitForgePhotoError", e.message ?: "Fotoğraf işlenemedi.")
            }
        }.start()
    }

    fun getCachedTodaySteps(): Int = cachedTodaySteps

    private fun hasActivityRecognitionPerm(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
        } else true
    }

    fun requestActivityRecognition() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && !hasActivityRecognitionPerm()) {
            activityRecPermLauncher.launch(Manifest.permission.ACTIVITY_RECOGNITION)
        } else {
            registerStepCounter()
        }
    }

    private fun registerStepCounter() {
        stepSensor?.let {
            sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_UI)
        }
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (event?.sensor?.type != Sensor.TYPE_STEP_COUNTER) return
        val totalSinceBoot = event.values.firstOrNull()?.toInt() ?: return
        val prefs = getSharedPreferences("fitforge_steps", Context.MODE_PRIVATE)
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val savedDay = prefs.getString("day", "")
        var baseline = prefs.getInt("baseline", totalSinceBoot)
        if (savedDay != today || totalSinceBoot < baseline) {
            baseline = totalSinceBoot
            prefs.edit().putString("day", today).putInt("baseline", baseline).apply()
        }
        cachedTodaySteps = (totalSinceBoot - baseline).coerceAtLeast(0)
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    fun startRestTimerService(title: String, seconds: Int) {
        runOnUiThread {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) {
                notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
            val intent = Intent(this, WorkoutTimerService::class.java).apply {
                action = WorkoutTimerService.ACTION_START
                putExtra(WorkoutTimerService.EXTRA_TITLE, title)
                putExtra(WorkoutTimerService.EXTRA_SECONDS, seconds)
            }
            try {
                ContextCompat.startForegroundService(this, intent)
            } catch (_: Exception) {}
        }
    }

    fun stopRestTimerService() {
        val intent = Intent(this, WorkoutTimerService::class.java).apply {
            action = WorkoutTimerService.ACTION_STOP
        }
        try {
            startService(intent)
        } catch (_: Exception) {}
    }

    fun sharePngCard(base64Png: String, title: String) {
        Thread {
            try {
                val bytes = Base64.decode(base64Png, Base64.DEFAULT)
                val dir = File(cacheDir, "share").apply { mkdirs() }
                val outFile = File(dir, "fitforge_summary.png")
                FileOutputStream(outFile).use { it.write(bytes) }
                val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", outFile)
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "image/png"
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_TEXT, title)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                runOnUiThread {
                    startActivity(Intent.createChooser(shareIntent, title))
                }
            } catch (_: Exception) {}
        }.start()
    }

    fun exportTextDocument(filename: String, mimeType: String, content: String) {
        Thread {
            try {
                val safeName = filename.replace(Regex("[^A-Za-z0-9._-]"), "_")
                val dir = File(cacheDir, "share").apply { mkdirs() }
                val outFile = File(dir, safeName)
                outFile.writeText(content, Charsets.UTF_8)
                val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", outFile)
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = mimeType
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_SUBJECT, safeName)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                runOnUiThread {
                    try {
                        startActivity(Intent.createChooser(shareIntent, safeName))
                    } catch (_: Exception) {}
                }
            } catch (_: Exception) {}
        }.start()
    }

    fun launchBillingPurchase(productId: String, userId: String) {
        billingManager.launchSubscription(productId, userId)
    }

    fun launchBillingRestore() {
        billingManager.restoreSubscriptions()
    }

    private fun sendJsError(callbackName: String, msg: String) {
        val q = JSONObject.quote(msg)
        runJs("window.$callbackName && window.$callbackName($q);")
    }

    private fun runJs(script: String) {
        runOnUiThread { webView.evaluateJavascript(script, null) }
    }

    override fun onDestroy() {
        sensorManager?.unregisterListener(this)
        tts?.shutdown()
        billingManager.destroy()
        super.onDestroy()
    }
}
