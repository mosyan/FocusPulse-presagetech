package com.mosyan.focuspulse

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import com.presagetech.smartspectra.CameraSelection
import com.presagetech.smartspectra.ProcessingStatus
import com.presagetech.smartspectra.SmartSpectraConfig
import com.presagetech.smartspectra.SmartSpectraSdk
import com.presagetech.smartspectra.proto.MetricTypesProto.MetricType
import com.presagetech.smartspectra.proto.MetricsProto.ExpressionType
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    private companion object {
        const val PREFS = "focuspulse_prefs"
        const val KEY_LANG = "lang"
        const val KEY_API = "api_key"

        val BG_TOP = 0xFF0A1220.toInt()
        val BG_BOT = 0xFF05080F.toInt()
        val CARD_BG = 0xEB111A27.toInt()
        val CARD_STROKE = 0x2A94B3D1.toInt()
        val TEXT_PRIMARY = 0xFFEDF4FA.toInt()
        val TEXT_MUTED = 0xFF93A7BE.toInt()
        val TEAL = 0xFF45D3C8.toInt()
        val INDIGO = 0xFF7E97FF.toInt()
        val CORAL = 0xFFFF8B6A.toInt()
        val MINT = 0xFF52D69C.toInt()
        val AMBER = 0xFFF5C451.toInt()
        val DANGER = 0xFFFF5F6D.toInt()
    }

    private val sdk by lazy { SmartSpectraSdk.shared }
    private val engine = BaselineEngine()
    private val prefs by lazy { getSharedPreferences(PREFS, Context.MODE_PRIVATE) }
    private val handler = Handler(Looper.getMainLooper())

    private var lang: AppLang = AppLang.EN
    private var privacyOn: Boolean = false
    private var sessionActive: Boolean = false
    private var latestChestTs = Long.MIN_VALUE
    private var latestAbdTs = Long.MIN_VALUE
    private var latestPressTs = Long.MIN_VALUE

    // Screens
    private lateinit var rootFrame: FrameLayout
    private lateinit var screenConsent: View
    private lateinit var screenStudio: View
    private lateinit var screenPacer: View
    private lateinit var screenSummary: View

    // Consent UI
    private lateinit var apiKeyInput: EditText
    private lateinit var consentCheck: CheckBox
    private lateinit var btnStart: Button
    private lateinit var consentEyebrow: TextView
    private lateinit var consentSub: TextView
    private lateinit var disclaimerView: TextView
    private lateinit var btnLangConsent: Button

    // Studio UI
    private lateinit var btnLangStudio: Button
    private lateinit var btnPrivacy: Button
    private lateinit var btnStop: Button
    private lateinit var previewView: PreviewView
    private lateinit var privacyOverlay: TextView
    private lateinit var statusChip: TextView
    private lateinit var valChip: TextView
    private lateinit var speakingChip: TextView
    private lateinit var nudgeBanner: LinearLayout
    private lateinit var nudgeText: TextView
    private lateinit var gaugeView: ComfortRingView
    private lateinit var calBar: ProgressBar
    private lateinit var pulseLbl: TextView
    private lateinit var breathLbl: TextView
    private lateinit var hrvLbl: TextView
    private lateinit var blinkLbl: TextView
    private lateinit var exprLbl: TextView
    private lateinit var waveTitleLbl: TextView
    private lateinit var waveView: MultiWaveView
    private lateinit var btnResetBreath: Button
    private lateinit var btnResetEyes: Button

    // Pacer UI
    private lateinit var orbView: BreathOrbView
    private lateinit var pacerTimerLbl: TextView
    private lateinit var btnClosePacer: Button
    private var pacerRunning = false
    private var pacerIsEyeRest = false
    private var pacerElapsedMs = 0L
    private var pacerTotalMs = 60_000L

    // Summary UI
    private lateinit var sumTitleLbl: TextView
    private lateinit var sumSubLbl: TextView
    private lateinit var sumGrid: LinearLayout
    private lateinit var btnWipe: Button
    private var lastSummary = AnalysisSnapshot()

    private val pacerRunnable = object : Runnable {
        override fun run() {
            if (!pacerRunning) return
            pacerElapsedMs += 50L
            val remainSec = max(0, ((pacerTotalMs - pacerElapsedMs) / 1000L).toInt())
            pacerTimerLbl.text = "${remainSec}s"

            if (pacerIsEyeRest) {
                orbView.updateState(0.84f, t("lookAway"), "$remainSec")
            } else {
                // 4-4-6 cycle = 14s
                val cycleMs = pacerElapsedMs % 14_000L
                val (phaseKey, scale, left) = when {
                    cycleMs < 4_000L -> {
                        val f = cycleMs / 4_000f
                        val s = 0.58f + 0.38f * (0.5f - 0.5f * cos(f * PI).toFloat())
                        Triple("inhale", s, ((4_000L - cycleMs) / 1000L + 1).toInt())
                    }
                    cycleMs < 8_000L -> {
                        Triple("hold", 0.96f, ((8_000L - cycleMs) / 1000L + 1).toInt())
                    }
                    else -> {
                        val f = (cycleMs - 8_000L) / 6_000f
                        val s = 0.96f - 0.38f * (0.5f - 0.5f * cos(f * PI).toFloat())
                        Triple("exhale", s, ((14_000L - cycleMs) / 1000L + 1).toInt())
                    }
                }
                orbView.updateState(scale, t(phaseKey), "$left")
            }

            if (pacerElapsedMs >= pacerTotalMs) {
                finishPacer(completed = true)
            } else {
                handler.postDelayed(this, 50L)
            }
        }
    }

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            beginSdkSession()
        } else {
            Toast.makeText(this, t("camDenied"), Toast.LENGTH_LONG).show()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        lang = if (prefs.getString(KEY_LANG, "en") == "id") AppLang.ID else AppLang.EN

        rootFrame = FrameLayout(this).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                intArrayOf(BG_TOP, BG_BOT),
            )
        }

        screenConsent = buildConsentScreen()
        screenStudio = buildStudioScreen()
        screenPacer = buildPacerScreen()
        screenSummary = buildSummaryScreen()

        rootFrame.addView(screenConsent, matchParent())
        rootFrame.addView(screenStudio, matchParent())
        rootFrame.addView(screenPacer, matchParent())
        rootFrame.addView(screenSummary, matchParent())

        ViewCompat.setOnApplyWindowInsetsListener(rootFrame) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(rootFrame)
        bindSdk()
        applyLanguage()
        showScreen("consent")
    }

    override fun onPause() {
        super.onPause()
        if (sessionActive) stopAndShowSummary()
    }

    override fun onDestroy() {
        super.onDestroy()
        handler.removeCallbacks(pacerRunnable)
    }

    private fun t(key: String): String = I18n.t(lang, key)

    private fun toggleLang() {
        lang = if (lang == AppLang.EN) AppLang.ID else AppLang.EN
        prefs.edit().putString(KEY_LANG, if (lang == AppLang.ID) "id" else "en").apply()
        applyLanguage()
    }

    private fun showScreen(name: String) {
        screenConsent.visibility = if (name == "consent") View.VISIBLE else View.GONE
        screenStudio.visibility = if (name == "studio") View.VISIBLE else View.GONE
        screenPacer.visibility = if (name == "pacer") View.VISIBLE else View.GONE
        screenSummary.visibility = if (name == "summary") View.VISIBLE else View.GONE
    }

    private fun activeApiKey(): String {
        val built = BuildConfig.PRESAGE_API_KEY.trim()
        val typed = if (::apiKeyInput.isInitialized) apiKeyInput.text.toString().trim() else ""
        val saved = prefs.getString(KEY_API, "")?.trim().orEmpty()
        return when {
            typed.isNotEmpty() -> typed
            built.isNotEmpty() -> built
            else -> saved
        }
    }

    private fun onStartTapped() {
        val key = activeApiKey()
        if (key.isEmpty()) {
            Toast.makeText(this, t("needKey"), Toast.LENGTH_LONG).show()
            return
        }
        prefs.edit().putString(KEY_API, key).apply()

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED
        ) {
            beginSdkSession()
        } else {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    private fun beginSdkSession() {
        val key = activeApiKey()
        engine.reset()
        latestChestTs = Long.MIN_VALUE
        latestAbdTs = Long.MIN_VALUE
        latestPressTs = Long.MIN_VALUE
        waveView.reset()
        calBar.progress = 0
        calBar.visibility = View.VISIBLE
        nudgeBanner.visibility = View.GONE
        speakingChip.visibility = View.GONE
        pulseLbl.text = "— bpm"
        breathLbl.text = "— rpm"
        hrvLbl.text = "— ms"
        blinkLbl.text = "— /min"
        exprLbl.text = "—"
        gaugeView.setData(false, 100, "calibrating", t("comfort"))

        sdk.config.apiKey = key
        sdk.config.imageOutputEnabled = false
        sdk.config.previewSurfaceProvider = previewView.surfaceProvider
        sdk.useCamera(CameraSelection.Front)
        sdk.config.requestedMetrics =
            SmartSpectraConfig.breathingMetrics +
            SmartSpectraConfig.cardioMetrics +
            listOf(MetricType.BLINKING, MetricType.TALKING, MetricType.EXPRESSIONS)

        sessionActive = true
        showScreen("studio")

        lifecycleScope.launch {
            runCatching { sdk.start() }
                .onFailure {
                    statusChip.text = "Error: ${it.message ?: "start failed"}"
                }
        }
    }

    private fun stopAndShowSummary() {
        pacerRunning = false
        handler.removeCallbacks(pacerRunnable)
        sessionActive = false
        lastSummary = engine.summary()
        lifecycleScope.launch {
            when (sdk.processingStatus.value) {
                ProcessingStatus.RUNNING,
                ProcessingStatus.STARTING,
                ProcessingStatus.STOPPING,
                    -> runCatching { sdk.stop() }
                else -> Unit
            }
        }
        renderSummary(lastSummary)
        showScreen("summary")
    }

    private fun wipeAndReturn() {
        engine.reset()
        waveView.reset()
        consentCheck.isChecked = false
        btnStart.isEnabled = false
        showScreen("consent")
    }

    private fun bindSdk() {
        sdk.processingStatus.observe(this) { st ->
            statusChip.text = when (st) {
                ProcessingStatus.RUNNING -> "LIVE"
                ProcessingStatus.STARTING -> "…"
                ProcessingStatus.STOPPING -> "STOP…"
                ProcessingStatus.ERROR -> "ERR"
                else -> "IDLE"
            }
        }

        sdk.validationStatus.observe(this) { st ->
            val name = st?.code?.name?.replace('_', ' ') ?: "--"
            valChip.text = name
        }

        sdk.error.observe(this) { err ->
            if (err != null) {
                statusChip.text = "ERR"
                Toast.makeText(this, err.message ?: "SDK error", Toast.LENGTH_SHORT).show()
            }
        }

        sdk.metrics.observe(this) { m ->
            if (m == null || !sessionActive) return@observe

            var curPulse: Float? = null
            var curBreath: Float? = null
            var blinking: Boolean? = null
            var talking: Boolean? = null

            if (m.hasCardio()) {
                val p = m.cardio.pulseRateList.lastOrNull { it.timestamp > 0 && it.value > 0f }?.value
                if (p != null) {
                    curPulse = p
                    pulseLbl.text = "${p.roundToInt()} bpm"
                }
                m.cardio.arterialPressureTraceList.forEach { s ->
                    if (s.timestamp > latestPressTs) {
                        latestPressTs = s.timestamp
                        waveView.appendPulse(s.value)
                    }
                }
                m.cardio.hrvList.lastOrNull()?.rmssd?.let { r ->
                    if (r > 0) hrvLbl.text = "${(r * 10).roundToInt() / 10.0} ms"
                }
            }

            if (m.hasBreathing()) {
                val b = m.breathing.rateList.lastOrNull { it.value > 0f }?.value
                if (b != null) {
                    curBreath = b
                    breathLbl.text = "${(b * 10).roundToInt() / 10f} rpm"
                }
                m.breathing.upperTraceList.forEach { s ->
                    if (s.timestamp > latestChestTs) {
                        latestChestTs = s.timestamp
                        waveView.appendChest(s.value)
                    }
                }
                m.breathing.lowerTraceList.forEach { s ->
                    if (s.timestamp > latestAbdTs) {
                        latestAbdTs = s.timestamp
                        waveView.appendAbdomen(s.value)
                    }
                }
            }

            if (m.hasFace()) {
                blinking = m.face.blinkingList.lastOrNull()?.detected
                talking = m.face.talkingList.lastOrNull()?.detected
                val top = m.face.expressionList.lastOrNull()?.scoresList
                    ?.filter { it.confidence > 0f }
                    ?.maxByOrNull { it.confidence }
                val eName = top?.type?.expressionName()
                if (eName != null) {
                    exprLbl.text = "$eName ${(top.confidence).roundToInt()}%"
                }
            }

            val a = engine.ingest(System.currentTimeMillis(), curBreath, curPulse, blinking, talking)
            speakingChip.visibility = if (a.talkingActive) View.VISIBLE else View.GONE
            if (a.blinkRatePerMin != null) {
                blinkLbl.text = "${a.blinkRatePerMin} /min"
            }

            if (!a.calibrated) {
                calBar.visibility = View.VISIBLE
                calBar.progress = (a.calibrationProgress * 100f).roundToInt()
            } else {
                calBar.visibility = View.GONE
            }
            gaugeView.setData(a.calibrated, a.comfortScore, a.comfortState, t("comfort"))

            if (a.shouldNudge) {
                hapticPulse()
                nudgeText.text = if (a.nudgeKind == "eye-rest") t("nudgeEyes") else t("nudgeBreath")
                nudgeBanner.visibility = View.VISIBLE
            }
        }
    }

    private fun startPacer(eyeRest: Boolean) {
        nudgeBanner.visibility = View.GONE
        pacerIsEyeRest = eyeRest
        pacerTotalMs = if (eyeRest) 20_000L else 60_000L
        pacerElapsedMs = 0L
        pacerRunning = true
        showScreen("pacer")
        handler.post(pacerRunnable)
    }

    private fun finishPacer(completed: Boolean) {
        pacerRunning = false
        handler.removeCallbacks(pacerRunnable)
        if (completed) {
            engine.markResetCompleted(pacerIsEyeRest)
            hapticPulse()
            orbView.updateState(0.75f, t("done"), "✓")
            handler.postDelayed({ if (sessionActive) showScreen("studio") }, 900L)
        } else {
            showScreen("studio")
        }
    }

    private fun hapticPulse() {
        runCatching {
            val vib = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vm.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            vib.vibrate(VibrationEffect.createOneShot(180L, VibrationEffect.DEFAULT_AMPLITUDE))
        }
    }

    // --- UI Builders ---

    private fun buildConsentScreen(): View {
        val scroll = ScrollView(this)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(24), dp(20), dp(24))
        }

        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        consentEyebrow = TextView(this).apply {
            setTextColor(TEAL)
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            letterSpacing = 0.08f
        }
        btnLangConsent = chipButton("EN | ID") { toggleLang() }
        topRow.addView(consentEyebrow, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        topRow.addView(btnLangConsent)
        col.addView(topRow)

        val title = TextView(this).apply {
            text = "FocusPulse"
            setTextColor(TEXT_PRIMARY)
            textSize = 32f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(10), 0, dp(4))
        }
        col.addView(title)

        consentSub = TextView(this).apply {
            setTextColor(TEXT_MUTED)
            textSize = 14f
            setLineSpacing(0f, 1.25f)
            setPadding(0, 0, 0, dp(16))
        }
        col.addView(consentSub)

        val card = cardLayout()
        apiKeyInput = EditText(this).apply {
            setTextColor(TEXT_PRIMARY)
            setHintTextColor(TEXT_MUTED)
            textSize = 14f
            background = roundBg(0xFF182332.toInt(), CARD_STROKE, 10)
            setPadding(dp(12), dp(12), dp(12), dp(12))
            val existing = BuildConfig.PRESAGE_API_KEY.ifEmpty { prefs.getString(KEY_API, "").orEmpty() }
            if (existing.isNotEmpty()) setText(existing)
        }
        card.addView(apiKeyInput, lpMatchWrap(bottom = dp(12)))

        consentCheck = CheckBox(this).apply {
            setTextColor(TEXT_PRIMARY)
            textSize = 13f
            buttonTintList = ColorStateList.valueOf(TEAL)
            setOnCheckedChangeListener { _, checked -> btnStart.isEnabled = checked }
        }
        card.addView(consentCheck, lpMatchWrap(bottom = dp(14)))

        btnStart = Button(this).apply {
            isAllCaps = false
            isEnabled = false
            setTextColor(0xFF05201E.toInt())
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            background = roundBg(TEAL, 0, 12)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            setOnClickListener { onStartTapped() }
        }
        card.addView(btnStart, lpMatchWrap())
        col.addView(card, lpMatchWrap(bottom = dp(14)))

        disclaimerView = TextView(this).apply {
            setTextColor(TEXT_MUTED)
            textSize = 12f
            gravity = Gravity.CENTER
            setPadding(dp(8), dp(8), dp(8), dp(8))
        }
        col.addView(disclaimerView)

        scroll.addView(col)
        return scroll
    }

    private fun buildStudioScreen(): View {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(10), dp(14), dp(12))
        }

        // Top controls
        val top = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        statusChip = pill("IDLE", MINT)
        valChip = pill("--", AMBER)
        btnLangStudio = chipButton("EN|ID") { toggleLang() }
        btnPrivacy = chipButton("Hide") {
            privacyOn = !privacyOn
            privacyOverlay.visibility = if (privacyOn) View.VISIBLE else View.GONE
            btnPrivacy.text = if (privacyOn) t("show") else t("hide")
        }
        btnStop = Button(this).apply {
            isAllCaps = false
            setTextColor(DANGER)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            background = roundBg(0x28FF5F6D, DANGER, 10)
            setPadding(dp(12), dp(6), dp(12), dp(6))
            setOnClickListener { stopAndShowSummary() }
        }
        top.addView(statusChip, lpWrap(end = dp(6)))
        top.addView(valChip, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(6) })
        top.addView(btnLangStudio, lpWrap(end = dp(6)))
        top.addView(btnPrivacy, lpWrap(end = dp(6)))
        top.addView(btnStop)
        col.addView(top, lpMatchWrap(bottom = dp(8)))

        // Preview + Privacy Overlay
        val pvFrame = FrameLayout(this).apply {
            background = roundBg(Color.BLACK, CARD_STROKE, 14)
            clipToOutline = true
        }
        previewView = PreviewView(this).apply {
            scaleType = PreviewView.ScaleType.FILL_CENTER
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        }
        privacyOverlay = TextView(this).apply {
            setBackgroundColor(0xFF0A101B.toInt())
            setTextColor(TEAL)
            gravity = Gravity.CENTER
            textSize = 14f
            visibility = View.GONE
        }
        speakingChip = pill("Speaking", AMBER).apply {
            visibility = View.GONE
        }
        pvFrame.addView(previewView, matchParent())
        pvFrame.addView(privacyOverlay, matchParent())
        pvFrame.addView(
            speakingChip,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply {
                topMargin = dp(8)
            },
        )
        col.addView(pvFrame, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1.0f).apply { bottomMargin = dp(8) })

        // Gentle Nudge Banner
        nudgeBanner = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = roundBg(0x2845D3C8, TEAL, 12)
            setPadding(dp(12), dp(8), dp(12), dp(8))
            visibility = View.GONE
        }
        nudgeText = TextView(this).apply {
            setTextColor(TEXT_PRIMARY)
            textSize = 12f
        }
        val btnGo = chipButton("Reset") { startPacer(false) }
        nudgeBanner.addView(nudgeText, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        nudgeBanner.addView(btnGo)
        col.addView(nudgeBanner, lpMatchWrap(bottom = dp(8)))

        // Comfort Ring + Calibration + KPIs
        val mid = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        gaugeView = ComfortRingView(this)
        mid.addView(gaugeView, LinearLayout.LayoutParams(dp(96), dp(96)).apply { marginEnd = dp(8) })

        val kpiCol = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        calBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            progressTintList = ColorStateList.valueOf(TEAL)
        }
        kpiCol.addView(calBar, lpMatchWrap(bottom = dp(6)))

        pulseLbl = TextView(this)
        breathLbl = TextView(this)
        hrvLbl = TextView(this)
        blinkLbl = TextView(this)
        val r1 = horizontalRow()
        r1.addView(kpiCard("pulse", pulseLbl, CORAL), weighted(end = dp(6)))
        r1.addView(kpiCard("breath", breathLbl, TEAL), weighted())
        val r2 = horizontalRow()
        r2.addView(kpiCard("hrv", hrvLbl, MINT), weighted(end = dp(6)))
        r2.addView(kpiCard("blink", blinkLbl, INDIGO), weighted())
        kpiCol.addView(r1, lpMatchWrap(bottom = dp(6)))
        kpiCol.addView(r2, lpMatchWrap())
        mid.addView(kpiCol, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        col.addView(mid, lpMatchWrap(bottom = dp(8)))

        // Expression chip + Waveforms
        val wCard = cardLayout(pad = 10)
        val wh = horizontalRow()
        waveTitleLbl = TextView(this).apply { setTextColor(TEXT_MUTED); textSize = 11f }
        exprLbl = TextView(this).apply { text = "—"; setTextColor(AMBER); textSize = 11f; typeface = Typeface.DEFAULT_BOLD }
        wh.addView(waveTitleLbl, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        wh.addView(exprLbl)
        waveView = MultiWaveView(this)
        wCard.addView(wh, lpMatchWrap(bottom = dp(4)))
        wCard.addView(waveView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(88)))
        col.addView(wCard, lpMatchWrap(bottom = dp(8)))

        // Action row
        val acts = horizontalRow()
        btnResetBreath = Button(this).apply {
            isAllCaps = false
            setTextColor(0xFF05201E.toInt())
            typeface = Typeface.DEFAULT_BOLD
            background = roundBg(TEAL, 0, 11)
            setOnClickListener { startPacer(false) }
        }
        btnResetEyes = Button(this).apply {
            isAllCaps = false
            setTextColor(TEXT_PRIMARY)
            background = roundBg(0xFF182332.toInt(), CARD_STROKE, 11)
            setOnClickListener { startPacer(true) }
        }
        acts.addView(btnResetBreath, weighted(end = dp(8)))
        acts.addView(btnResetEyes, weighted())
        col.addView(acts, lpMatchWrap())

        return col
    }

    private fun buildPacerScreen(): View {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(20), dp(20), dp(20))
        }
        orbView = BreathOrbView(this)
        pacerTimerLbl = TextView(this).apply {
            text = "60s"
            setTextColor(TEXT_MUTED)
            textSize = 18f
            gravity = Gravity.CENTER
            setPadding(0, dp(16), 0, dp(18))
        }
        btnClosePacer = Button(this).apply {
            isAllCaps = false
            setTextColor(TEXT_PRIMARY)
            background = roundBg(0xFF182332.toInt(), CARD_STROKE, 12)
            setPadding(dp(24), dp(12), dp(24), dp(12))
            setOnClickListener { finishPacer(completed = false) }
        }
        col.addView(orbView, LinearLayout.LayoutParams(dp(260), dp(260)))
        col.addView(pacerTimerLbl)
        col.addView(btnClosePacer)
        return col
    }

    private fun buildSummaryScreen(): View {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(24), dp(24), dp(24), dp(24))
        }
        val card = cardLayout()
        sumTitleLbl = TextView(this).apply {
            setTextColor(TEXT_PRIMARY)
            textSize = 24f
            typeface = Typeface.DEFAULT_BOLD
        }
        sumSubLbl = TextView(this).apply {
            setTextColor(TEXT_MUTED)
            textSize = 13f
            setPadding(0, dp(4), 0, dp(14))
        }
        sumGrid = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        btnWipe = Button(this).apply {
            isAllCaps = false
            setTextColor(0xFF05201E.toInt())
            typeface = Typeface.DEFAULT_BOLD
            background = roundBg(TEAL, 0, 12)
            setPadding(dp(16), dp(13), dp(16), dp(13))
            setOnClickListener { wipeAndReturn() }
        }
        card.addView(sumTitleLbl)
        card.addView(sumSubLbl)
        card.addView(sumGrid, lpMatchWrap(bottom = dp(16)))
        card.addView(btnWipe, lpMatchWrap())
        col.addView(card, lpMatchWrap())
        return col
    }

    private fun renderSummary(s: AnalysisSnapshot) {
        sumGrid.removeAllViews()
        val rows = listOf(
            t("dur") to "${s.durationSec / 60}m ${s.durationSec % 60}s",
            t("comfort") to if (s.calibrated) "${s.comfortScore}/100" else "—",
            t("resets") to "${s.resetsTaken} / ${s.eyeRestsTaken}",
            t("baseB") to (s.baselineBreath?.let { "$it rpm" } ?: "—"),
            t("baseP") to (s.baselinePulse?.let { "${it.roundToInt()} bpm" } ?: "—"),
            t("blink") to "${s.totalBlinks}",
        )
        rows.forEach { (k, v) ->
            val r = horizontalRow().apply { setPadding(0, dp(5), 0, dp(5)) }
            r.addView(TextView(this).apply { text = k; setTextColor(TEXT_MUTED); textSize = 13f }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            r.addView(TextView(this).apply { text = v; setTextColor(TEXT_PRIMARY); textSize = 15f; typeface = Typeface.DEFAULT_BOLD })
            sumGrid.addView(r)
        }
    }

    private fun applyLanguage() {
        consentEyebrow.text = t("eyebrow")
        consentSub.text = t("consentSub")
        apiKeyInput.hint = t("apiHint")
        consentCheck.text = t("consentCheck")
        btnStart.text = t("startBtn")
        disclaimerView.text = t("disclaimer")
        val langLabel = if (lang == AppLang.EN) "EN" else "ID"
        btnLangConsent.text = langLabel
        btnLangStudio.text = langLabel
        btnPrivacy.text = if (privacyOn) t("show") else t("hide")
        btnStop.text = t("stop")
        privacyOverlay.text = t("privacyOn")
        speakingChip.text = t("speaking")
        waveTitleLbl.text = t("waveTitle")
        btnResetBreath.text = t("resetBreath")
        btnResetEyes.text = t("resetEyes")
        btnClosePacer.text = t("close")
        sumTitleLbl.text = t("sumTitle")
        sumSubLbl.text = t("sumSub")
        btnWipe.text = t("wipe")
        renderSummary(lastSummary)
    }

    // --- Tiny Helpers ---

    private fun cardLayout(pad: Int = 16) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = roundBg(CARD_BG, CARD_STROKE, 14)
        setPadding(dp(pad), dp(pad), dp(pad), dp(pad))
    }

    private fun kpiCard(titleKey: String, valueView: TextView, accent: Int): LinearLayout =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = roundBg(CARD_BG, CARD_STROKE, 11)
            setPadding(dp(10), dp(7), dp(10), dp(7))
            addView(TextView(context).apply {
                text = t(titleKey)
                setTextColor(TEXT_MUTED)
                textSize = 10f
            })
            valueView.apply {
                text = "—"
                setTextColor(accent)
                textSize = 16f
                typeface = Typeface.DEFAULT_BOLD
            }
            addView(valueView)
        }

    private fun pill(text: String, color: Int) = TextView(this).apply {
        this.text = text
        setTextColor(color)
        textSize = 11f
        typeface = Typeface.DEFAULT_BOLD
        maxLines = 1
        background = roundBg(0xE6141E2C.toInt(), color, 99)
        setPadding(dp(10), dp(4), dp(10), dp(4))
    }

    private fun chipButton(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setTextColor(TEXT_PRIMARY)
        textSize = 11f
        background = roundBg(0xFF182332.toInt(), CARD_STROKE, 9)
        minHeight = 0
        minimumHeight = 0
        minWidth = 0
        minimumWidth = 0
        setPadding(dp(10), dp(6), dp(10), dp(6))
        setOnClickListener { onClick() }
    }

    private fun roundBg(fill: Int, stroke: Int, radiusDp: Int) = GradientDrawable().apply {
        setColor(fill)
        cornerRadius = dp(radiusDp).toFloat()
        if (stroke != 0) setStroke(dp(1), stroke)
    }

    private fun horizontalRow() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    private fun matchParent() = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    private fun lpMatchWrap(bottom: Int = 0) = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = bottom }
    private fun lpWrap(end: Int = 0) = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginEnd = end }
    private fun weighted(end: Int = 0) = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = end }
    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).roundToInt()

    private fun ExpressionType.expressionName(): String? = when (this) {
        ExpressionType.ANGRY -> "Angry"
        ExpressionType.CONTEMPT -> "Contempt"
        ExpressionType.DISGUST -> "Disgust"
        ExpressionType.FEAR -> "Fear"
        ExpressionType.HAPPY -> "Happy"
        ExpressionType.NEUTRAL -> "Neutral"
        ExpressionType.SAD -> "Sad"
        ExpressionType.SURPRISE -> "Surprise"
        else -> null
    }
}

private class ComfortRingView(context: Context) : View(context) {
    private var calibrated = false
    private var score = 100
    private var state = "calibrating"
    private var label = "Comfort"

    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = 0x3594B3D1
        strokeWidth = 18f
        style = Paint.Style.STROKE
    }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        strokeWidth = 18f
        strokeCap = Paint.Cap.ROUND
        style = Paint.Style.STROKE
    }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textAlign = Paint.Align.CENTER
        typeface = Typeface.DEFAULT_BOLD
        textSize = 54f
    }
    private val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = 0xFF93A7BE.toInt()
        textAlign = Paint.Align.CENTER
        textSize = 24f
    }

    fun setData(cal: Boolean, sc: Int, st: String, lbl: String) {
        calibrated = cal; score = sc; state = st; label = lbl
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val pad = 16f
        val rect = RectF(pad, pad, width - pad, height - pad)
        canvas.drawArc(rect, 0f, 360f, false, trackPaint)
        fillPaint.color = when {
            !calibrated -> 0xFF45D3C8.toInt()
            state == "elevated" -> 0xFFFF8B6A.toInt()
            state == "engaged" -> 0xFFF5C451.toInt()
            else -> 0xFF52D69C.toInt()
        }
        val sweep = if (calibrated) (score / 100f) * 360f else 90f
        canvas.drawArc(rect, -90f, sweep, false, fillPaint)
        canvas.drawText(if (calibrated) "$score" else "—", width / 2f, height / 2f + 10f, textPaint)
        canvas.drawText(label, width / 2f, height / 2f + 38f, subPaint)
    }
}

private class MultiWaveView(context: Context) : View(context) {
    private val pulse = ArrayDeque<Float>()
    private val chest = ArrayDeque<Float>()
    private val abd = ArrayDeque<Float>()
    private val maxPts = 120
    private val path = Path()

    private val pPulse = strokePaint(0xFFFF8B6A.toInt(), 4f)
    private val pChest = strokePaint(0xFF45D3C8.toInt(), 3f)
    private val pAbd = strokePaint(0xFF7E97FF.toInt(), 3f)

    fun appendPulse(v: Float) { push(pulse, v); invalidate() }
    fun appendChest(v: Float) { push(chest, v); invalidate() }
    fun appendAbdomen(v: Float) { push(abd, v); invalidate() }
    fun reset() { pulse.clear(); chest.clear(); abd.clear(); invalidate() }

    private fun push(q: ArrayDeque<Float>, v: Float) {
        q.addLast(v)
        while (q.size > maxPts) q.removeFirst()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        drawTrace(canvas, abd, pAbd)
        drawTrace(canvas, chest, pChest)
        drawTrace(canvas, pulse, pPulse)
    }

    private fun drawTrace(canvas: Canvas, data: ArrayDeque<Float>, paint: Paint) {
        if (data.size < 2) return
        var mn = Float.POSITIVE_INFINITY
        var mx = Float.NEGATIVE_INFINITY
        data.forEach { mn = min(mn, it); mx = max(mx, it) }
        val span = max(0.0001f, mx - mn)
        path.reset()
        data.forEachIndexed { idx, v ->
            val x = 6f + (width - 12f) * idx / (data.size - 1)
            val y = (height - 8f) - ((v - mn) / span) * (height - 16f)
            if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        canvas.drawPath(path, paint)
    }

    private fun strokePaint(c: Int, w: Float) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = c; strokeWidth = w; style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
    }
}

private class BreathOrbView(context: Context) : View(context) {
    private var scale = 0.7f
    private var phase = "Ready"
    private var count = "●"
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val txtP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = 0xFF05201E.toInt(); textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT_BOLD; textSize = 38f
    }
    private val cntP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = 0xFF05201E.toInt(); textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT_BOLD; textSize = 72f
    }

    fun updateState(s: Float, p: String, c: String) {
        scale = s; phase = p; count = c; invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val cx = width / 2f
        val cy = height / 2f
        val maxR = min(width, height) * 0.46f
        val r = maxR * scale

        paint.shader = RadialGradient(cx, cy, maxR * 1.05f, 0x6645D3C8, 0x007E97FF, Shader.TileMode.CLAMP)
        canvas.drawCircle(cx, cy, maxR * 1.05f, paint)

        paint.shader = RadialGradient(cx - r * 0.25f, cy - r * 0.25f, r * 1.2f, 0xFFC8FFFA.toInt(), 0xFF3856C2.toInt(), Shader.TileMode.CLAMP)
        canvas.drawCircle(cx, cy, r, paint)
        paint.shader = null

        canvas.drawText(phase, cx, cy - 18f, txtP)
        canvas.drawText(count, cx, cy + 54f, cntP)
    }
}
