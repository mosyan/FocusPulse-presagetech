package com.mosyan.focuspulse

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.media.ToneGenerator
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
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.Spinner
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
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : ComponentActivity() {

    private companion object {
        const val PREFS = "focuspulse_prefs"
        const val KEY_LANG = "lang"
        const val KEY_API = "api_key"
        const val KEY_DARK = "dark"

        val TEAL = 0xFF45D3C8.toInt()
        val INDIGO = 0xFF7E97FF.toInt()
        val CORAL = 0xFFFF8B6A.toInt()
        val MINT = 0xFF52D69C.toInt()
        val AMBER = 0xFFF5C451.toInt()
        val DANGER = 0xFFFF5F6D.toInt()
    }

    private data class ThemeColors(
        val bgTop: Int,
        val bgBot: Int,
        val cardBg: Int,
        val subBg: Int,
        val stroke: Int,
        val text: Int,
        val muted: Int,
        val accent: Int,
        val accentText: Int,
    )

    private fun colors(): ThemeColors = if (darkMode) {
        ThemeColors(
            bgTop = 0xFF0A1220.toInt(),
            bgBot = 0xFF05080F.toInt(),
            cardBg = 0xEB111A27.toInt(),
            subBg = 0xFF182332.toInt(),
            stroke = 0x2A94B3D1.toInt(),
            text = 0xFFEDF4FA.toInt(),
            muted = 0xFF93A7BE.toInt(),
            accent = TEAL,
            accentText = 0xFF05201E.toInt(),
        )
    } else {
        ThemeColors(
            bgTop = 0xFFF1F5F9.toInt(),
            bgBot = 0xFFE2E8F0.toInt(),
            cardBg = 0xFFFFFFFF.toInt(),
            subBg = 0xFFE9EFF6.toInt(),
            stroke = 0x2412283E.toInt(),
            text = 0xFF102030.toInt(),
            muted = 0xFF4E637A.toInt(),
            accent = 0xFF0D8F86.toInt(),
            accentText = 0xFFFFFFFF.toInt(),
        )
    }

    private val sdk by lazy { SmartSpectraSdk.shared }
    private val engine = BaselineEngine()
    private val prefs by lazy { getSharedPreferences(PREFS, Context.MODE_PRIVATE) }
    private val handler = Handler(Looper.getMainLooper())
    private val timeFmt = SimpleDateFormat("HH:mm:ss", Locale.US)

    private var lang: AppLang = AppLang.EN
    private var darkMode: Boolean = true
    private var audioEnabled: Boolean = false
    private var privacyOn: Boolean = false
    private var sessionActive: Boolean = false
    private var sessionStartMs: Long = 0L
    private var activeTab: Int = 0
    private var toneGen: ToneGenerator? = null

    private var latestChestTs = Long.MIN_VALUE
    private var latestAbdTs = Long.MIN_VALUE
    private var latestPressTs = Long.MIN_VALUE
    private var latestEdaTs = Long.MIN_VALUE
    private val chestEnergyBuf = ArrayDeque<Float>()
    private val abdEnergyBuf = ArrayDeque<Float>()
    private val breathHist = ArrayDeque<Float>()
    private val pulseHist = ArrayDeque<Float>()
    private var lastSummary = AnalysisSnapshot()

    // Root & screens
    private lateinit var rootFrame: FrameLayout
    private lateinit var screenConsent: View
    private lateinit var screenStudio: View
    private lateinit var screenSummary: View
    private val tabPanels = arrayOfNulls<View>(4)
    private val tabButtons = arrayOfNulls<Button>(4)

    // Consent UI
    private lateinit var consentEyebrow: TextView
    private lateinit var consentSub: TextView
    private lateinit var apiKeyInput: EditText
    private lateinit var chkFaceBundle: CheckBox
    private lateinit var chkEdaBundle: CheckBox
    private lateinit var consentCheck: CheckBox
    private lateinit var btnStart: Button
    private lateinit var disclaimerView: TextView
    private lateinit var btnLangConsent: Button

    // Studio Header
    private lateinit var statusChip: TextView
    private lateinit var valChip: TextView
    private lateinit var timerChip: TextView
    private lateinit var btnLangStudio: Button
    private lateinit var btnAudio: Button
    private lateinit var btnTheme: Button
    private lateinit var btnStop: Button
    private lateinit var nudgeBanner: LinearLayout
    private lateinit var nudgeText: TextView
    private lateinit var btnNudgeGo: Button

    // Tab 0: Overview
    private lateinit var previewView: PreviewView
    private lateinit var privacyOverlay: TextView
    private lateinit var speakingChip: TextView
    private lateinit var btnPrivacy: Button
    private lateinit var gaugeView: ComfortRingView
    private lateinit var calBar: ProgressBar
    private lateinit var pulseLbl: TextView
    private lateinit var breathLbl: TextView
    private lateinit var hrvLbl: TextView
    private lateinit var blinkLbl: TextView
    private lateinit var waveTitleLbl: TextView
    private lateinit var prqBadge: TextView
    private lateinit var waveView: MultiWaveView

    // Tab 1: Signals Lab
    private lateinit var labRmssd: TextView
    private lateinit var labSdnn: TextView
    private lateinit var labMeanNn: TextView
    private lateinit var labBaevsky: TextView
    private lateinit var labPrq: TextView
    private lateinit var labAbd: TextView
    private lateinit var balanceBar: BalanceBarView
    private lateinit var edaLbl: TextView
    private lateinit var edaWave: SingleWaveView
    private val exprLabels = arrayOfNulls<TextView>(5)
    private val exprBars = arrayOfNulls<ProgressBar>(5)
    private lateinit var breathSpark: SingleWaveView
    private lateinit var pulseSpark: SingleWaveView

    // Tab 2: Reset Pacer
    private lateinit var ritualSpinner: Spinner
    private lateinit var orbView: BreathOrbView
    private lateinit var pacerTimerLbl: TextView
    private lateinit var pacerLiveLbl: TextView
    private lateinit var pacerResultLbl: TextView
    private lateinit var btnPacerStart: Button
    private lateinit var btnPacerFinish: Button
    private var ritual = "4-4-6"
    private var ritualIsEye = false
    private var ritualDurSec = 60
    private var pacerRunning = false
    private var pacerElapsedMs = 0L
    private var lastPhaseIdx = -1
    private var lastValidationOk: Boolean = true
    private var latestPulseVal: Float? = null
    private var latestBreathVal: Float? = null

    // Tab 3: Settings & Log
    private lateinit var sensSpinner: Spinner
    private lateinit var lblBreathT: TextView
    private lateinit var seekBreath: SeekBar
    private lateinit var lblPulseT: TextView
    private lateinit var seekPulse: SeekBar
    private lateinit var lblFocusT: TextView
    private lateinit var seekFocus: SeekBar
    private lateinit var chkEyeGuard: CheckBox
    private lateinit var chkMeetingSafe: CheckBox
    private lateinit var eventLogView: TextView

    // Summary
    private lateinit var sumTitleLbl: TextView
    private lateinit var sumSubLbl: TextView
    private lateinit var sumGrid: LinearLayout
    private lateinit var btnWipe: Button

    private val clockRunnable = object : Runnable {
        override fun run() {
            if (!sessionActive) return
            val elapsedSec = ((System.currentTimeMillis() - sessionStartMs) / 1000L).toInt()
            val blockSec = max(60, engine.focusBlockMinutes * 60)
            val rem = blockSec - (elapsedSec % blockSec)
            timerChip.text = "%02d:%02d".format(rem / 60, rem % 60)
            handler.postDelayed(this, 1000L)
        }
    }

    private data class PhaseDef(val key: String, val sec: Int, val targetScale: Float, val tone: Int)

    private fun currentPhases(): List<PhaseDef> = when (ritual) {
        "20-20-20" -> listOf(PhaseDef("lookAway", 20, 0.86f, ToneGenerator.TONE_PROP_BEEP))
        "4-7-8" -> listOf(
            PhaseDef("inhale", 4, 0.96f, ToneGenerator.TONE_PROP_BEEP),
            PhaseDef("hold", 7, 0.96f, ToneGenerator.TONE_PROP_ACK),
            PhaseDef("exhale", 8, 0.58f, ToneGenerator.TONE_PROP_BEEP2),
        )
        "4-4-4-4" -> listOf(
            PhaseDef("inhale", 4, 0.96f, ToneGenerator.TONE_PROP_BEEP),
            PhaseDef("hold", 4, 0.96f, ToneGenerator.TONE_PROP_ACK),
            PhaseDef("exhale", 4, 0.58f, ToneGenerator.TONE_PROP_BEEP2),
            PhaseDef("hold", 4, 0.58f, ToneGenerator.TONE_PROP_ACK),
        )
        else -> listOf(
            PhaseDef("inhale", 4, 0.96f, ToneGenerator.TONE_PROP_BEEP),
            PhaseDef("hold", 4, 0.96f, ToneGenerator.TONE_PROP_ACK),
            PhaseDef("exhale", 6, 0.58f, ToneGenerator.TONE_PROP_BEEP2),
        )
    }

    private val pacerRunnable = object : Runnable {
        override fun run() {
            if (!pacerRunning) return
            pacerElapsedMs += 50L
            val totalMs = ritualDurSec * 1000L
            val remainSec = max(0, ((totalMs - pacerElapsedMs) / 1000L).toInt())
            pacerTimerLbl.text = "${remainSec}s"

            val phases = currentPhases()
            val cycleMs = phases.sumOf { it.sec * 1000L }
            var cursor = pacerElapsedMs % cycleMs
            var idx = 0
            while (idx < phases.lastIndex && cursor >= phases[idx].sec * 1000L) {
                cursor -= phases[idx].sec * 1000L
                idx++
            }
            val p = phases[idx]
            val prev = phases[(idx + phases.size - 1) % phases.size]
            val pDur = p.sec * 1000L
            val frac = (cursor.toFloat() / pDur).coerceIn(0f, 1f)
            val smooth = 0.5f - 0.5f * cos(frac * PI).toFloat()
            val scale = prev.targetScale + (p.targetScale - prev.targetScale) * smooth
            val left = max(1, ceil((pDur - cursor) / 1000.0).toInt())
            orbView.updateState(scale, t(p.key), "$left")

            if (idx != lastPhaseIdx) {
                lastPhaseIdx = idx
                chime(p.tone)
            }

            if (pacerElapsedMs >= totalMs) {
                finishPacer()
            } else {
                handler.postDelayed(this, 50L)
            }
        }
    }

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) beginSdkSession()
        else Toast.makeText(this, t("camDenied"), Toast.LENGTH_LONG).show()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        lang = if (prefs.getString(KEY_LANG, "en") == "id") AppLang.ID else AppLang.EN
        darkMode = prefs.getBoolean(KEY_DARK, true)

        rootFrame = FrameLayout(this)
        screenConsent = buildConsentScreen()
        screenStudio = buildStudioScreen()
        screenSummary = buildSummaryScreen()
        rootFrame.addView(screenConsent, matchParent())
        rootFrame.addView(screenStudio, matchParent())
        rootFrame.addView(screenSummary, matchParent())

        ViewCompat.setOnApplyWindowInsetsListener(rootFrame) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(rootFrame)
        bindSdk()
        applyTheme()
        applyLanguage()
        switchTab(0)
        showScreen("consent")
    }

    override fun onPause() {
        super.onPause()
        if (sessionActive) stopAndShowSummary()
    }

    override fun onDestroy() {
        super.onDestroy()
        handler.removeCallbacks(pacerRunnable)
        handler.removeCallbacks(clockRunnable)
        toneGen?.release()
        toneGen = null
    }

    private fun t(key: String): String = I18n.t(lang, key)

    private fun toggleLang() {
        lang = if (lang == AppLang.EN) AppLang.ID else AppLang.EN
        prefs.edit().putString(KEY_LANG, if (lang == AppLang.ID) "id" else "en").apply()
        applyLanguage()
    }

    private fun toggleTheme() {
        darkMode = !darkMode
        prefs.edit().putBoolean(KEY_DARK, darkMode).apply()
        applyTheme()
        applyLanguage()
    }

    private fun applyTheme() {
        val c = colors()
        rootFrame.background = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(c.bgTop, c.bgBot),
        )
        rootFrame.invalidate()
        btnTheme.text = if (darkMode) t("dark") else t("light")
    }

    private fun showScreen(name: String) {
        screenConsent.visibility = if (name == "consent") View.VISIBLE else View.GONE
        screenStudio.visibility = if (name == "studio") View.VISIBLE else View.GONE
        screenSummary.visibility = if (name == "summary") View.VISIBLE else View.GONE
    }

    private fun switchTab(idx: Int) {
        activeTab = idx
        val c = colors()
        for (i in 0..3) {
            tabPanels[i]?.visibility = if (i == idx) View.VISIBLE else View.GONE
            tabButtons[i]?.apply {
                background = roundBg(if (i == idx) c.accent else c.subBg, if (i == idx) 0 else c.stroke, 9)
                setTextColor(if (i == idx) c.accentText else c.muted)
                typeface = if (i == idx) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
            }
        }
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
        latestEdaTs = Long.MIN_VALUE
        chestEnergyBuf.clear()
        abdEnergyBuf.clear()
        breathHist.clear()
        pulseHist.clear()
        latestPulseVal = null
        latestBreathVal = null
        waveView.reset()
        edaWave.reset()
        breathSpark.reset()
        pulseSpark.reset()
        calBar.progress = 0
        calBar.visibility = View.VISIBLE
        nudgeBanner.visibility = View.GONE
        speakingChip.visibility = View.GONE
        pacerResultLbl.visibility = View.GONE
        eventLogView.text = t("noEvents")
        pulseLbl.text = "— bpm"
        breathLbl.text = "— rpm"
        hrvLbl.text = "— ms"
        blinkLbl.text = "— /min"
        edaLbl.text = "—"
        gaugeView.setData(false, 100, "calibrating", t("comfort"))

        val requested = mutableListOf<MetricType>()
        requested.addAll(SmartSpectraConfig.breathingMetrics)
        requested.addAll(SmartSpectraConfig.cardioMetrics)
        if (chkFaceBundle.isChecked) {
            requested.add(MetricType.BLINKING)
            requested.add(MetricType.TALKING)
            requested.add(MetricType.EXPRESSIONS)
        }
        if (chkEdaBundle.isChecked) {
            requested.add(MetricType.EDA_TRACE)
        }

        sdk.config.apiKey = key
        sdk.config.imageOutputEnabled = false
        sdk.config.previewSurfaceProvider = previewView.surfaceProvider
        sdk.useCamera(CameraSelection.Front)
        sdk.config.requestedMetrics = requested

        sessionActive = true
        sessionStartMs = System.currentTimeMillis()
        switchTab(0)
        showScreen("studio")
        handler.post(clockRunnable)

        lifecycleScope.launch {
            runCatching { sdk.start() }
                .onFailure { statusChip.text = "ERR" }
        }
    }

    private fun stopAndShowSummary() {
        pacerRunning = false
        handler.removeCallbacks(pacerRunnable)
        handler.removeCallbacks(clockRunnable)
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
        edaWave.reset()
        breathSpark.reset()
        pulseSpark.reset()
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
            val raw = st?.code?.name ?: ""
            lastValidationOk = raw == "OK" || raw.isEmpty()
            valChip.text = friendlyValidation(raw)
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
                    latestPulseVal = p
                    pulseLbl.text = "${p.roundToInt()} bpm"
                    pushFixed(pulseHist, p, 40)
                    pulseSpark.setValues(pulseHist)
                }
                m.cardio.arterialPressureTraceList.forEach { s ->
                    if (s.timestamp > latestPressTs) {
                        latestPressTs = s.timestamp
                        waveView.appendPulse(s.value)
                    }
                }
                m.cardio.hrvList.lastOrNull()?.let { h ->
                    if (h.rmssd > 0) {
                        val r = round1d(h.rmssd)
                        hrvLbl.text = "$r ms"
                        labRmssd.text = "$r ms"
                    }
                    if (h.sdnn > 0) labSdnn.text = "${round1d(h.sdnn)} ms"
                    if (h.meanNn > 0) labMeanNn.text = "${round1d(h.meanNn)} ms"
                    if (h.baevsky > 0) labBaevsky.text = "${round1d(h.baevsky)}"
                }
            }

            if (m.hasBreathing()) {
                val b = m.breathing.rateList.lastOrNull { it.value > 0f }?.value
                if (b != null) {
                    curBreath = b
                    latestBreathVal = b
                    breathLbl.text = "${round1f(b)} rpm"
                    pushFixed(breathHist, b, 40)
                    breathSpark.setValues(breathHist)
                }
                m.breathing.upperTraceList.forEach { s ->
                    if (s.timestamp > latestChestTs) {
                        latestChestTs = s.timestamp
                        waveView.appendChest(s.value)
                        pushFixed(chestEnergyBuf, abs(s.value), 30)
                    }
                }
                m.breathing.lowerTraceList.forEach { s ->
                    if (s.timestamp > latestAbdTs) {
                        latestAbdTs = s.timestamp
                        waveView.appendAbdomen(s.value)
                        pushFixed(abdEnergyBuf, abs(s.value), 30)
                    }
                }
                if (chestEnergyBuf.isNotEmpty() || abdEnergyBuf.isNotEmpty()) {
                    val ce = if (chestEnergyBuf.isEmpty()) 0f else chestEnergyBuf.average().toFloat()
                    val ae = if (abdEnergyBuf.isEmpty()) 0f else abdEnergyBuf.average().toFloat()
                    if (ce + ae > 0.0001f) {
                        val pct = ((ae / (ce + ae)) * 100f).roundToInt()
                        labAbd.text = "$pct%"
                        balanceBar.setRatio(pct)
                    }
                }
            }

            if (latestPulseVal != null && latestBreathVal != null && latestBreathVal!! > 0.5f) {
                val prq = ((latestPulseVal!! / latestBreathVal!!) * 100f).roundToInt() / 100f
                prqBadge.text = "PRQ $prq"
                labPrq.text = "$prq"
            }

            if (m.hasEda()) {
                m.eda.traceList.forEach { s ->
                    if (s.timestamp > latestEdaTs) {
                        latestEdaTs = s.timestamp
                        edaLbl.text = "%.3f".format(s.value)
                        edaWave.append(s.value)
                    }
                }
            }

            if (m.hasFace()) {
                blinking = m.face.blinkingList.lastOrNull()?.detected
                talking = m.face.talkingList.lastOrNull()?.detected
                val top5 = m.face.expressionList.lastOrNull()?.scoresList
                    ?.sortedByDescending { it.confidence }
                    ?.take(5)
                if (!top5.isNullOrEmpty()) {
                    for (i in 0..4) {
                        if (i < top5.size) {
                            val name = top5[i].type.expressionName() ?: "—"
                            val pct = top5[i].confidence.roundToInt().coerceIn(0, 100)
                            exprLabels[i]?.text = "$name ($pct%)"
                            exprBars[i]?.progress = pct
                        } else {
                            exprLabels[i]?.text = "—"
                            exprBars[i]?.progress = 0
                        }
                    }
                }
            }

            val pTxt = latestPulseVal?.let { "${it.roundToInt()} bpm" } ?: "— bpm"
            val bTxt = latestBreathVal?.let { "${round1f(it)} rpm" } ?: "— rpm"
            pacerLiveLbl.text = "$bTxt · $pTxt"

            val a = engine.ingest(
                System.currentTimeMillis(),
                curBreath,
                curPulse,
                blinking,
                talking,
                qualityOk = lastValidationOk,
            )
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

            if (a.events.isNotEmpty()) {
                eventLogView.text = a.events.asReversed().joinToString("\n") { ev ->
                    "${timeFmt.format(Date(ev.timestampMs))}  ${ev.message}"
                }
            }

            if (a.shouldNudge) {
                hapticPulse()
                chime(ToneGenerator.TONE_PROP_BEEP2)
                nudgeText.text = if (a.nudgeKind == "eye-rest") t("nudgeEyes") else t("nudgeBreath")
                btnNudgeGo.tag = a.nudgeKind == "eye-rest"
                nudgeBanner.visibility = View.VISIBLE
            }
        }
    }

    private fun startPacer() {
        nudgeBanner.visibility = View.GONE
        pacerResultLbl.visibility = View.GONE
        engine.startPacer(System.currentTimeMillis(), ritualIsEye)
        pacerElapsedMs = 0L
        lastPhaseIdx = -1
        pacerRunning = true
        btnPacerStart.visibility = View.GONE
        btnPacerFinish.visibility = View.VISIBLE
        handler.post(pacerRunnable)
    }

    private fun finishPacer() {
        pacerRunning = false
        handler.removeCallbacks(pacerRunnable)
        btnPacerStart.visibility = View.VISIBLE
        btnPacerFinish.visibility = View.GONE
        val d = engine.completePacer(System.currentTimeMillis())
        hapticPulse()
        chime(ToneGenerator.TONE_PROP_ACK)
        orbView.updateState(0.74f, t("done"), "✓")
        if (d != null) {
            val parts = mutableListOf("${if (d.kind == "eye-rest") "Eye rest" else "Reset"} (${d.durationSec}s)")
            if (d.breathChange != null) parts.add("${d.beforeBreath}→${d.afterBreath} rpm (${if (d.breathChange > 0) "+" else ""}${d.breathChange})")
            if (d.pulseChange != null) parts.add("${d.beforePulse}→${d.afterPulse} bpm (${if (d.pulseChange > 0) "+" else ""}${d.pulseChange})")
            pacerResultLbl.text = parts.joinToString(" · ")
            pacerResultLbl.visibility = View.VISIBLE
        }
    }

    private fun hapticPulse() {
        runCatching {
            val vib = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            vib.vibrate(VibrationEffect.createOneShot(180L, VibrationEffect.DEFAULT_AMPLITUDE))
        }
    }

    private fun chime(tone: Int) {
        if (!audioEnabled) return
        runCatching {
            if (toneGen == null) toneGen = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 45)
            toneGen?.startTone(tone, 140)
        }
    }

    private fun shareExport(csv: Boolean) {
        val s = if (sessionActive) engine.summary() else lastSummary
        val content = if (csv) {
            val sb = StringBuilder("timestamp,kind,message\n")
            s.events.forEach { e ->
                val msg = e.message.replace("\"", "\"\"")
                sb.append("${timeFmt.format(Date(e.timestampMs))},${e.kind},\"$msg\"\n")
            }
            sb.toString()
        } else {
            val arr = JSONArray()
            s.events.forEach { e ->
                arr.put(JSONObject().put("timestamp", e.timestampMs).put("kind", e.kind).put("message", e.message))
            }
            JSONObject()
                .put("durationSec", s.durationSec)
                .put("comfortScore", s.comfortScore)
                .put("resetsTaken", s.resetsTaken)
                .put("eyeRestsTaken", s.eyeRestsTaken)
                .put("totalBlinks", s.totalBlinks)
                .put("baselineBreath", s.baselineBreath ?: JSONObject.NULL)
                .put("baselinePulse", s.baselinePulse ?: JSONObject.NULL)
                .put("events", arr)
                .toString(2)
        }
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = if (csv) "text/csv" else "application/json"
            putExtra(Intent.EXTRA_SUBJECT, "FocusPulse Session (${if (csv) "CSV" else "JSON"})")
            putExtra(Intent.EXTRA_TEXT, content)
        }
        startActivity(Intent.createChooser(intent, if (csv) t("shareCsv") else t("shareJson")))
    }

    // --- UI Builders ---

    private fun buildConsentScreen(): View {
        val c = colors()
        val scroll = ScrollView(this)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(22), dp(20), dp(22))
        }

        val topRow = horizontalRow().apply { gravity = Gravity.CENTER_VERTICAL }
        consentEyebrow = TextView(this).apply {
            setTextColor(c.accent); textSize = 11f; typeface = Typeface.DEFAULT_BOLD; letterSpacing = 0.08f
        }
        btnLangConsent = chipButton("EN") { toggleLang() }
        topRow.addView(consentEyebrow, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        topRow.addView(btnLangConsent)
        col.addView(topRow)

        col.addView(TextView(this).apply {
            text = "FocusPulse"; setTextColor(c.text); textSize = 32f; typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(10), 0, dp(4))
        })

        consentSub = TextView(this).apply {
            setTextColor(c.muted); textSize = 14f; setLineSpacing(0f, 1.25f)
            setPadding(0, 0, 0, dp(16))
        }
        col.addView(consentSub)

        val card = cardLayout()
        apiKeyInput = EditText(this).apply {
            setTextColor(c.text); setHintTextColor(c.muted); textSize = 14f
            background = roundBg(c.subBg, c.stroke, 10)
            setPadding(dp(12), dp(12), dp(12), dp(12))
            val existing = BuildConfig.PRESAGE_API_KEY.ifEmpty { prefs.getString(KEY_API, "").orEmpty() }
            if (existing.isNotEmpty()) setText(existing)
        }
        card.addView(apiKeyInput, lpMatchWrap(bottom = dp(10)))

        chkFaceBundle = CheckBox(this).apply {
            isChecked = true; setTextColor(c.text); textSize = 13f
            buttonTintList = ColorStateList.valueOf(TEAL)
        }
        chkEdaBundle = CheckBox(this).apply {
            isChecked = true; setTextColor(c.text); textSize = 13f
            buttonTintList = ColorStateList.valueOf(TEAL)
        }
        card.addView(chkFaceBundle, lpMatchWrap(bottom = dp(4)))
        card.addView(chkEdaBundle, lpMatchWrap(bottom = dp(10)))

        consentCheck = CheckBox(this).apply {
            setTextColor(c.text); textSize = 13f
            buttonTintList = ColorStateList.valueOf(TEAL)
            setOnCheckedChangeListener { _, checked -> btnStart.isEnabled = checked }
        }
        card.addView(consentCheck, lpMatchWrap(bottom = dp(14)))

        btnStart = Button(this).apply {
            isAllCaps = false; isEnabled = false
            setTextColor(c.accentText); textSize = 15f; typeface = Typeface.DEFAULT_BOLD
            background = roundBg(c.accent, 0, 12)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            setOnClickListener { onStartTapped() }
        }
        card.addView(btnStart, lpMatchWrap())
        col.addView(card, lpMatchWrap(bottom = dp(12)))

        disclaimerView = TextView(this).apply {
            setTextColor(c.muted); textSize = 12f; gravity = Gravity.CENTER
            setPadding(dp(6), dp(6), dp(6), dp(6))
        }
        col.addView(disclaimerView)
        scroll.addView(col)
        return scroll
    }

    private fun buildStudioScreen(): View {
        val c = colors()
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(8), dp(12), dp(10))
        }

        // Top bar
        val top = horizontalRow().apply { gravity = Gravity.CENTER_VERTICAL }
        statusChip = pill("IDLE", MINT)
        valChip = pill("--", AMBER)
        timerChip = pill("25:00", TEAL)
        btnLangStudio = chipButton("EN") { toggleLang() }
        btnAudio = chipButton("Muted") {
            audioEnabled = !audioEnabled
            btnAudio.text = if (audioEnabled) t("audioOn") else t("audioOff")
        }
        btnTheme = chipButton("Dark") { toggleTheme() }
        btnStop = Button(this).apply {
            isAllCaps = false; setTextColor(DANGER); textSize = 11f; typeface = Typeface.DEFAULT_BOLD
            background = roundBg(0x28FF5F6D, DANGER, 9)
            minHeight = 0; minimumHeight = 0; minWidth = 0; minimumWidth = 0
            setPadding(dp(10), dp(6), dp(10), dp(6))
            setOnClickListener { stopAndShowSummary() }
        }
        top.addView(statusChip, lpWrap(end = dp(4)))
        top.addView(valChip, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(4) })
        top.addView(timerChip, lpWrap(end = dp(4)))
        top.addView(btnLangStudio, lpWrap(end = dp(4)))
        top.addView(btnAudio, lpWrap(end = dp(4)))
        top.addView(btnTheme, lpWrap(end = dp(4)))
        top.addView(btnStop)
        col.addView(top, lpMatchWrap(bottom = dp(6)))

        // 4-tab bar
        val tabBar = horizontalRow()
        for (i in 0..3) {
            val b = Button(this).apply {
                isAllCaps = false; textSize = 12f
                minHeight = 0; minimumHeight = 0
                setPadding(dp(6), dp(8), dp(6), dp(8))
                setOnClickListener { switchTab(i) }
            }
            tabButtons[i] = b
            tabBar.addView(b, weighted(end = if (i < 3) dp(5) else 0))
        }
        col.addView(tabBar, lpMatchWrap(bottom = dp(6)))

        // Nudge banner
        nudgeBanner = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            background = roundBg(0x2845D3C8, TEAL, 11)
            setPadding(dp(10), dp(7), dp(10), dp(7))
            visibility = View.GONE
        }
        nudgeText = TextView(this).apply { setTextColor(c.text); textSize = 12f }
        val btnGo = chipButton("Reset") {
            val isEye = btnNudgeGo.tag == true
            ritualSpinner.setSelection(if (isEye) 3 else 0)
            switchTab(2)
            startPacer()
        }
        val btnDismissNudge = chipButton("✕") {
            nudgeBanner.visibility = View.GONE
        }
        btnNudgeGo = btnGo
        nudgeBanner.addView(nudgeText, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(6) })
        nudgeBanner.addView(btnGo, lpWrap(end = dp(4)))
        nudgeBanner.addView(btnDismissNudge)
        col.addView(nudgeBanner, lpMatchWrap(bottom = dp(6)))

        // Tab container
        val tabHost = FrameLayout(this)
        tabPanels[0] = buildOverviewTab()
        tabPanels[1] = buildSignalsLabTab()
        tabPanels[2] = buildPacerTab()
        tabPanels[3] = buildSettingsTab()
        for (i in 0..3) tabHost.addView(tabPanels[i], matchParent())
        col.addView(tabHost, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        return col
    }

    private fun buildOverviewTab(): View {
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        val pvFrame = FrameLayout(this).apply {
            background = roundBg(Color.BLACK, colors().stroke, 14)
            clipToOutline = true
        }
        previewView = PreviewView(this).apply {
            scaleType = PreviewView.ScaleType.FILL_CENTER
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        }
        privacyOverlay = TextView(this).apply {
            setBackgroundColor(0xFF0A101B.toInt()); setTextColor(TEAL)
            gravity = Gravity.CENTER; textSize = 14f; visibility = View.GONE
        }
        speakingChip = pill("Speaking", AMBER).apply { visibility = View.GONE }
        btnPrivacy = chipButton("Hide") {
            privacyOn = !privacyOn
            privacyOverlay.visibility = if (privacyOn) View.VISIBLE else View.GONE
            btnPrivacy.text = if (privacyOn) t("show") else t("hide")
        }
        pvFrame.addView(previewView, matchParent())
        pvFrame.addView(privacyOverlay, matchParent())
        pvFrame.addView(speakingChip, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.START).apply { setMargins(dp(8), dp(8), 0, 0) })
        pvFrame.addView(btnPrivacy, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.END).apply { setMargins(0, dp(8), dp(8), 0) })
        col.addView(pvFrame, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f).apply { bottomMargin = dp(8) })

        val mid = horizontalRow().apply { gravity = Gravity.CENTER_VERTICAL }
        gaugeView = ComfortRingView(this)
        mid.addView(gaugeView, LinearLayout.LayoutParams(dp(92), dp(92)).apply { marginEnd = dp(8) })

        val kpiCol = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        calBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100; progressTintList = ColorStateList.valueOf(TEAL)
        }
        kpiCol.addView(calBar, lpMatchWrap(bottom = dp(5)))
        pulseLbl = TextView(this); breathLbl = TextView(this); hrvLbl = TextView(this); blinkLbl = TextView(this)
        val r1 = horizontalRow().apply {
            addView(kpiCard("pulse", pulseLbl, CORAL), weighted(end = dp(5)))
            addView(kpiCard("breath", breathLbl, TEAL), weighted())
        }
        val r2 = horizontalRow().apply {
            addView(kpiCard("hrv", hrvLbl, MINT), weighted(end = dp(5)))
            addView(kpiCard("blink", blinkLbl, INDIGO), weighted())
        }
        kpiCol.addView(r1, lpMatchWrap(bottom = dp(5)))
        kpiCol.addView(r2)
        mid.addView(kpiCol, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        col.addView(mid, lpMatchWrap(bottom = dp(8)))

        val wCard = cardLayout(pad = 10)
        val wh = horizontalRow().apply { gravity = Gravity.CENTER_VERTICAL }
        waveTitleLbl = TextView(this).apply { setTextColor(colors().muted); textSize = 11f }
        prqBadge = pill("PRQ —", INDIGO)
        wh.addView(waveTitleLbl, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        wh.addView(prqBadge)
        val legend = TextView(this).apply {
            val s = android.text.SpannableString("● Pulse   ● Chest   ● Abdomen")
            s.setSpan(android.text.style.ForegroundColorSpan(CORAL), 0, 1, 0)
            s.setSpan(android.text.style.ForegroundColorSpan(TEAL), 10, 11, 0)
            s.setSpan(android.text.style.ForegroundColorSpan(INDIGO), 20, 21, 0)
            text = s
            textSize = 10f
            setTextColor(colors().muted)
            setPadding(0, 0, 0, dp(2))
        }
        waveView = MultiWaveView(this)
        wCard.addView(wh, lpMatchWrap(bottom = dp(2)))
        wCard.addView(legend, lpMatchWrap(bottom = dp(2)))
        wCard.addView(waveView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(86)))
        col.addView(wCard)
        return col
    }

    private fun buildSignalsLabTab(): View {
        val c = colors()
        val scroll = ScrollView(this)
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(2), 0, dp(16)) }

        val hrvCard = cardLayout(pad = 12)
        hrvCard.addView(sectionHeader("hrvSuite"), lpMatchWrap(bottom = dp(8)))
        labRmssd = TextView(this); labSdnn = TextView(this); labMeanNn = TextView(this)
        labBaevsky = TextView(this); labPrq = TextView(this); labAbd = TextView(this)
        val g1 = horizontalRow().apply {
            addView(miniStat("RMSSD", labRmssd), weighted(end = dp(5)))
            addView(miniStat("SDNN", labSdnn), weighted(end = dp(5)))
            addView(miniStat("Mean NN", labMeanNn), weighted())
        }
        val g2 = horizontalRow().apply {
            addView(miniStat("Baevsky", labBaevsky), weighted(end = dp(5)))
            addView(miniStat("PRQ", labPrq), weighted(end = dp(5)))
            addView(miniStat("Abdomen %", labAbd), weighted())
        }
        hrvCard.addView(g1, lpMatchWrap(bottom = dp(6)))
        hrvCard.addView(g2, lpMatchWrap(bottom = dp(8)))
        val bLbls = horizontalRow().apply {
            addView(TextView(context).apply { text = t("chestLbl"); setTextColor(c.muted); textSize = 11f }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            addView(TextView(context).apply { text = t("bellyLbl"); setTextColor(c.muted); textSize = 11f })
        }
        balanceBar = BalanceBarView(this)
        hrvCard.addView(bLbls, lpMatchWrap(bottom = dp(4)))
        hrvCard.addView(balanceBar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(14)))
        col.addView(hrvCard, lpMatchWrap(bottom = dp(8)))

        val edaCard = cardLayout(pad = 12)
        edaCard.addView(sectionHeader("edaTitle"), lpMatchWrap(bottom = dp(4)))
        edaLbl = TextView(this).apply { text = "—"; setTextColor(MINT); textSize = 20f; typeface = Typeface.DEFAULT_BOLD }
        edaWave = SingleWaveView(this, MINT)
        edaCard.addView(edaLbl, lpMatchWrap(bottom = dp(4)))
        edaCard.addView(edaWave, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(76)))
        col.addView(edaCard, lpMatchWrap(bottom = dp(8)))

        val exCard = cardLayout(pad = 12)
        exCard.addView(sectionHeader("exprTitle"), lpMatchWrap(bottom = dp(6)))
        for (i in 0..4) {
            val row = horizontalRow().apply { gravity = Gravity.CENTER_VERTICAL }
            val lbl = TextView(this).apply { text = "—"; setTextColor(c.text); textSize = 11f }
            val bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
                max = 100; progressTintList = ColorStateList.valueOf(INDIGO)
            }
            exprLabels[i] = lbl; exprBars[i] = bar
            row.addView(lbl, LinearLayout.LayoutParams(dp(116), ViewGroup.LayoutParams.WRAP_CONTENT))
            row.addView(bar, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            exCard.addView(row, lpMatchWrap(bottom = dp(4)))
        }
        col.addView(exCard, lpMatchWrap(bottom = dp(8)))

        val histCard = cardLayout(pad = 12)
        histCard.addView(sectionHeader("histTitle"), lpMatchWrap(bottom = dp(6)))
        breathSpark = SingleWaveView(this, TEAL)
        pulseSpark = SingleWaveView(this, CORAL)
        histCard.addView(breathSpark, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64)).apply { bottomMargin = dp(6) })
        histCard.addView(pulseSpark, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64)))
        col.addView(histCard)
        scroll.addView(col)
        return scroll
    }

    private fun buildPacerTab(): View {
        val c = colors()
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding(dp(12), dp(8), dp(12), dp(12))
        }
        col.addView(sectionHeader("pacerTitle"), lpMatchWrap(bottom = dp(8)))

        val items = arrayOf("4-4-6 Exhale (60s)", "4-7-8 Deep (60s)", "Box 4-4-4-4 (64s)", "20-20-20 Eyes (20s)")
        ritualSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(context, android.R.layout.simple_spinner_dropdown_item, items)
            onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                override fun onItemSelected(parent: AdapterView<*>?, view: View?, pos: Int, id: Long) {
                    when (pos) {
                        1 -> { ritual = "4-7-8"; ritualIsEye = false; ritualDurSec = 60 }
                        2 -> { ritual = "4-4-4-4"; ritualIsEye = false; ritualDurSec = 64 }
                        3 -> { ritual = "20-20-20"; ritualIsEye = true; ritualDurSec = 20 }
                        else -> { ritual = "4-4-6"; ritualIsEye = false; ritualDurSec = 60 }
                    }
                    if (!pacerRunning) pacerTimerLbl.text = "${ritualDurSec}s"
                }
                override fun onNothingSelected(parent: AdapterView<*>?) {}
            }
        }
        col.addView(ritualSpinner, lpMatchWrap(bottom = dp(10)))

        orbView = BreathOrbView(this)
        col.addView(orbView, LinearLayout.LayoutParams(dp(236), dp(236)).apply { bottomMargin = dp(10) })

        pacerTimerLbl = TextView(this).apply { text = "60s"; setTextColor(c.text); textSize = 20f; typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER }
        pacerLiveLbl = TextView(this).apply { text = "— rpm · — bpm"; setTextColor(c.muted); textSize = 13f; gravity = Gravity.CENTER }
        pacerResultLbl = TextView(this).apply {
            setTextColor(MINT); textSize = 13f; gravity = Gravity.CENTER; visibility = View.GONE
            background = roundBg(c.subBg, MINT, 10); setPadding(dp(12), dp(8), dp(12), dp(8))
        }
        col.addView(pacerTimerLbl)
        col.addView(pacerLiveLbl, lpMatchWrap(bottom = dp(8)))
        col.addView(pacerResultLbl, lpMatchWrap(bottom = dp(10)))

        btnPacerStart = Button(this).apply {
            isAllCaps = false; setTextColor(c.accentText); typeface = Typeface.DEFAULT_BOLD
            background = roundBg(c.accent, 0, 12); setPadding(dp(24), dp(12), dp(24), dp(12))
            setOnClickListener { startPacer() }
        }
        btnPacerFinish = Button(this).apply {
            isAllCaps = false; setTextColor(c.text); visibility = View.GONE
            background = roundBg(c.subBg, c.stroke, 12); setPadding(dp(24), dp(12), dp(24), dp(12))
            setOnClickListener { finishPacer() }
        }
        col.addView(btnPacerStart)
        col.addView(btnPacerFinish)
        return col
    }

    private fun buildSettingsTab(): View {
        val c = colors()
        val scroll = ScrollView(this)
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(2), 0, dp(16)) }

        val card = cardLayout(pad = 12)
        card.addView(sectionHeader("settingsTitle"), lpMatchWrap(bottom = dp(8)))
        sensSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(context, android.R.layout.simple_spinner_dropdown_item, arrayOf("Gentle", "Balanced", "Active"))
            setSelection(1)
            onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                override fun onItemSelected(p: AdapterView<*>?, v: View?, pos: Int, id: Long) {
                    val key = when (pos) { 0 -> "gentle"; 2 -> "active"; else -> "balanced" }
                    engine.applyPreset(key)
                    seekBreath.progress = (engine.breathThresholdRpm * 2).roundToInt()
                    seekPulse.progress = engine.pulseThresholdBpm.roundToInt()
                }
                override fun onNothingSelected(p: AdapterView<*>?) {}
            }
        }
        card.addView(sensSpinner, lpMatchWrap(bottom = dp(10)))

        lblBreathT = TextView(this).apply { setTextColor(c.muted); textSize = 12f }
        seekBreath = SeekBar(this).apply {
            max = 12; progress = 5
            setOnSeekBarChangeListener(simpleSeek { p ->
                val v = max(1f, p / 2f)
                engine.breathThresholdRpm = v
                lblBreathT.text = "${t("breathThresh")}: $v rpm"
            })
        }
        lblPulseT = TextView(this).apply { setTextColor(c.muted); textSize = 12f }
        seekPulse = SeekBar(this).apply {
            max = 20; progress = 8
            setOnSeekBarChangeListener(simpleSeek { p ->
                val v = max(3, p).toFloat()
                engine.pulseThresholdBpm = v
                lblPulseT.text = "${t("pulseThresh")}: ${v.toInt()} bpm"
            })
        }
        lblFocusT = TextView(this).apply { setTextColor(c.muted); textSize = 12f }
        seekFocus = SeekBar(this).apply {
            max = 60; progress = 25
            setOnSeekBarChangeListener(simpleSeek { p ->
                val v = max(5, p)
                engine.focusBlockMinutes = v
                lblFocusT.text = "${t("focusMin")}: $v min"
            })
        }
        card.addView(lblBreathT); card.addView(seekBreath, lpMatchWrap(bottom = dp(6)))
        card.addView(lblPulseT); card.addView(seekPulse, lpMatchWrap(bottom = dp(6)))
        card.addView(lblFocusT); card.addView(seekFocus, lpMatchWrap(bottom = dp(8)))

        chkEyeGuard = CheckBox(this).apply {
            isChecked = true; setTextColor(c.text); textSize = 13f
            buttonTintList = ColorStateList.valueOf(TEAL)
            setOnCheckedChangeListener { _, on -> engine.eyeStrainEnabled = on }
        }
        chkMeetingSafe = CheckBox(this).apply {
            isChecked = true; setTextColor(c.text); textSize = 13f
            buttonTintList = ColorStateList.valueOf(TEAL)
            setOnCheckedChangeListener { _, on -> engine.meetingSafe = on }
        }
        card.addView(chkEyeGuard)
        card.addView(chkMeetingSafe, lpMatchWrap(bottom = dp(10)))

        val expRow = horizontalRow().apply {
            addView(chipButton("Share JSON") { shareExport(false) }, weighted(end = dp(8)))
            addView(chipButton("Share CSV") { shareExport(true) }, weighted())
        }
        card.addView(expRow)
        col.addView(card, lpMatchWrap(bottom = dp(8)))

        val logCard = cardLayout(pad = 12)
        logCard.addView(sectionHeader("timeline"), lpMatchWrap(bottom = dp(6)))
        eventLogView = TextView(this).apply {
            text = t("noEvents"); setTextColor(c.muted); textSize = 12f
            typeface = Typeface.MONOSPACE; setLineSpacing(0f, 1.3f)
        }
        logCard.addView(eventLogView)
        col.addView(logCard)
        scroll.addView(col)
        return scroll
    }

    private fun buildSummaryScreen(): View {
        val c = colors()
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding(dp(24), dp(24), dp(24), dp(24))
        }
        val card = cardLayout()
        sumTitleLbl = TextView(this).apply { setTextColor(c.text); textSize = 24f; typeface = Typeface.DEFAULT_BOLD }
        sumSubLbl = TextView(this).apply { setTextColor(c.muted); textSize = 13f; setPadding(0, dp(4), 0, dp(12)) }
        sumGrid = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val expRow = horizontalRow().apply {
            addView(chipButton("Share JSON") { shareExport(false) }, weighted(end = dp(8)))
            addView(chipButton("Share CSV") { shareExport(true) }, weighted())
        }
        btnWipe = Button(this).apply {
            isAllCaps = false; setTextColor(c.accentText); typeface = Typeface.DEFAULT_BOLD
            background = roundBg(c.accent, 0, 12); setPadding(dp(16), dp(13), dp(16), dp(13))
            setOnClickListener { wipeAndReturn() }
        }
        card.addView(sumTitleLbl)
        card.addView(sumSubLbl)
        card.addView(sumGrid, lpMatchWrap(bottom = dp(12)))
        card.addView(expRow, lpMatchWrap(bottom = dp(10)))
        card.addView(btnWipe, lpMatchWrap())
        col.addView(card, lpMatchWrap())
        return col
    }

    private fun renderSummary(s: AnalysisSnapshot) {
        val c = colors()
        sumGrid.removeAllViews()
        listOf(
            t("dur") to "${s.durationSec / 60}m ${s.durationSec % 60}s",
            t("comfort") to if (s.calibrated) "${s.comfortScore}/100" else "—",
            t("resets") to "${s.resetsTaken} / ${s.eyeRestsTaken}",
            t("baseB") to (s.baselineBreath?.let { "$it rpm" } ?: "—"),
            t("baseP") to (s.baselinePulse?.let { "${it.roundToInt()} bpm" } ?: "—"),
            t("blink") to "${s.totalBlinks}",
        ).forEach { (k, v) ->
            val r = horizontalRow().apply { setPadding(0, dp(5), 0, dp(5)) }
            r.addView(TextView(this).apply { text = k; setTextColor(c.muted); textSize = 13f }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            r.addView(TextView(this).apply { text = v; setTextColor(c.text); textSize = 15f; typeface = Typeface.DEFAULT_BOLD })
            sumGrid.addView(r)
        }
    }

    private fun applyLanguage() {
        val lCode = if (lang == AppLang.EN) "EN" else "ID"
        consentEyebrow.text = t("eyebrow")
        consentSub.text = t("consentSub")
        apiKeyInput.hint = t("apiHint")
        chkFaceBundle.text = t("consentFace")
        chkEdaBundle.text = t("consentEda")
        consentCheck.text = t("consentCheck")
        btnStart.text = t("startBtn")
        disclaimerView.text = t("disclaimer")
        btnLangConsent.text = lCode
        btnLangStudio.text = lCode
        btnAudio.text = if (audioEnabled) t("audioOn") else t("audioOff")
        btnTheme.text = if (darkMode) t("dark") else t("light")
        btnStop.text = t("stop")
        btnPrivacy.text = if (privacyOn) t("show") else t("hide")
        privacyOverlay.text = t("privacyOn")
        speakingChip.text = t("speaking")
        waveTitleLbl.text = t("waveTitle")
        btnPacerStart.text = t("startRitual")
        btnPacerFinish.text = t("finishRitual")
        chkEyeGuard.text = t("eyeGuard")
        chkMeetingSafe.text = t("meetingSafe")
        lblBreathT.text = "${t("breathThresh")}: ${engine.breathThresholdRpm} rpm"
        lblPulseT.text = "${t("pulseThresh")}: ${engine.pulseThresholdBpm.toInt()} bpm"
        lblFocusT.text = "${t("focusMin")}: ${engine.focusBlockMinutes} min"
        sumTitleLbl.text = t("sumTitle")
        sumSubLbl.text = t("sumSub")
        btnWipe.text = t("wipe")
        tabButtons[0]?.text = t("tabOverview")
        tabButtons[1]?.text = t("tabLab")
        tabButtons[2]?.text = t("tabPacer")
        tabButtons[3]?.text = t("tabSettings")
        if (!pacerRunning) orbView.updateState(0.7f, t("ready"), "●")
        renderSummary(lastSummary)
    }

    // --- Helpers ---
    private fun simpleSeek(onChange: (Int) -> Unit) = object : SeekBar.OnSeekBarChangeListener {
        override fun onProgressChanged(s: SeekBar?, progress: Int, fromUser: Boolean) { onChange(progress) }
        override fun onStartTrackingTouch(s: SeekBar?) {}
        override fun onStopTrackingTouch(s: SeekBar?) {}
    }

    private fun sectionHeader(key: String) = TextView(this).apply {
        text = t(key); setTextColor(colors().text); textSize = 14f; typeface = Typeface.DEFAULT_BOLD
    }

    private fun cardLayout(pad: Int = 14) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = roundBg(colors().cardBg, colors().stroke, 14)
        setPadding(dp(pad), dp(pad), dp(pad), dp(pad))
    }

    private fun miniStat(label: String, valueView: TextView) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = roundBg(colors().subBg, colors().stroke, 9)
        setPadding(dp(8), dp(6), dp(8), dp(6))
        addView(TextView(context).apply { text = label; setTextColor(colors().muted); textSize = 10f })
        valueView.apply { text = "—"; setTextColor(colors().text); textSize = 13f; typeface = Typeface.DEFAULT_BOLD }
        addView(valueView)
    }

    private fun kpiCard(titleKey: String, valueView: TextView, accent: Int) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = roundBg(colors().cardBg, colors().stroke, 11)
        setPadding(dp(9), dp(6), dp(9), dp(6))
        addView(TextView(context).apply { text = t(titleKey); setTextColor(colors().muted); textSize = 10f })
        valueView.apply { text = "—"; setTextColor(accent); textSize = 15f; typeface = Typeface.DEFAULT_BOLD }
        addView(valueView)
    }

    private fun pill(text: String, color: Int) = TextView(this).apply {
        this.text = text; setTextColor(color); textSize = 10f; typeface = Typeface.DEFAULT_BOLD; maxLines = 1
        background = roundBg(0xE6141E2C.toInt(), color, 99)
        setPadding(dp(8), dp(4), dp(8), dp(4))
    }

    private fun chipButton(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label; isAllCaps = false; setTextColor(colors().text); textSize = 11f
        background = roundBg(colors().subBg, colors().stroke, 9)
        minHeight = 0; minimumHeight = 0; minWidth = 0; minimumWidth = 0
        setPadding(dp(9), dp(6), dp(9), dp(6))
        setOnClickListener { onClick() }
    }

    private fun roundBg(fill: Int, stroke: Int, radiusDp: Int) = GradientDrawable().apply {
        setColor(fill); cornerRadius = dp(radiusDp).toFloat()
        if (stroke != 0) setStroke(dp(1), stroke)
    }

    private fun pushFixed(q: ArrayDeque<Float>, v: Float, maxN: Int) {
        q.addLast(v); while (q.size > maxN) q.removeFirst()
    }

    private fun round1f(v: Float): Float = (v * 10f).roundToInt() / 10f
    private fun round1d(v: Double): Double = (v * 10.0).roundToInt() / 10.0
    private fun horizontalRow() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    private fun matchParent() = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    private fun lpMatchWrap(bottom: Int = 0) = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = bottom }
    private fun lpWrap(end: Int = 0) = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginEnd = end }
    private fun weighted(end: Int = 0) = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = end }
    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).roundToInt()

    private fun friendlyValidation(raw: String): String = when (raw) {
        "OK" -> "OK"
        "NO_FACE_FOUND" -> if (lang == AppLang.ID) "No wajah" else "No face"
        "MULTIPLE_FACES_FOUND" -> "1 face"
        "FACE_NOT_CENTERED" -> if (lang == AppLang.ID) "Tengah" else "Center"
        "FACE_TOO_CLOSE" -> if (lang == AppLang.ID) "Mundur" else "Back up"
        "FACE_TOO_FAR" -> if (lang == AppLang.ID) "Mendekat" else "Closer"
        "TOO_DARK" -> if (lang == AppLang.ID) "Gelap" else "Dark"
        "TOO_BRIGHT" -> if (lang == AppLang.ID) "Silau" else "Bright"
        "CHEST_NOT_VISIBLE" -> if (lang == AppLang.ID) "Dada" else "Show chest"
        "EXCESSIVE_MOVEMENT", "FACE_MOTION" -> if (lang == AppLang.ID) "Diam" else "Hold still"
        "" -> "--"
        else -> raw.replace('_', ' ').lowercase().replaceFirstChar { it.uppercase() }.take(12)
    }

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
    private var calibrated = false; private var score = 100; private var state = "calibrating"; private var label = "Comfort"
    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x3594B3D1; strokeWidth = 16f; style = Paint.Style.STROKE }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeWidth = 16f; strokeCap = Paint.Cap.ROUND; style = Paint.Style.STROKE }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT_BOLD; textSize = 52f }
    private val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF93A7BE.toInt(); textAlign = Paint.Align.CENTER; textSize = 22f }

    fun setData(cal: Boolean, sc: Int, st: String, lbl: String) {
        calibrated = cal; score = sc; state = st; label = lbl; invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val rect = RectF(14f, 14f, width - 14f, height - 14f)
        canvas.drawArc(rect, 0f, 360f, false, trackPaint)
        fillPaint.color = when {
            !calibrated -> 0xFF45D3C8.toInt()
            state == "elevated" -> 0xFFFF8B6A.toInt()
            state == "engaged" -> 0xFFF5C451.toInt()
            else -> 0xFF52D69C.toInt()
        }
        canvas.drawArc(rect, -90f, if (calibrated) (score / 100f) * 360f else 90f, false, fillPaint)
        canvas.drawText(if (calibrated) "$score" else "—", width / 2f, height / 2f + 10f, textPaint)
        canvas.drawText(label, width / 2f, height / 2f + 36f, subPaint)
    }
}

private class BalanceBarView(context: Context) : View(context) {
    private var pct = 50
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val knob = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }

    fun setRatio(p: Int) { pct = p.coerceIn(0, 100); invalidate() }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        paint.shader = LinearGradient(0f, 0f, width.toFloat(), 0f, 0xFF45D3C8.toInt(), 0xFF7E97FF.toInt(), Shader.TileMode.CLAMP)
        canvas.drawRoundRect(RectF(0f, 8f, width.toFloat(), height - 8f), 10f, 10f, paint)
        val x = (pct / 100f) * (width - 14f) + 7f
        canvas.drawRoundRect(RectF(x - 5f, 0f, x + 5f, height.toFloat()), 6f, 6f, knob)
    }
}

private class SingleWaveView(context: Context, color: Int) : View(context) {
    private val data = ArrayDeque<Float>()
    private val maxPts = 80
    private val path = Path()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = color; strokeWidth = 3.5f; style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
    }

    fun append(v: Float) {
        data.addLast(v); while (data.size > maxPts) data.removeFirst(); invalidate()
    }

    fun setValues(src: Collection<Float>) {
        data.clear(); data.addAll(src); invalidate()
    }

    fun reset() { data.clear(); invalidate() }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (data.size < 2) return
        var mn = Float.POSITIVE_INFINITY; var mx = Float.NEGATIVE_INFINITY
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
}

private class MultiWaveView(context: Context) : View(context) {
    private val pulse = ArrayDeque<Float>(); private val chest = ArrayDeque<Float>(); private val abd = ArrayDeque<Float>()
    private val maxPts = 120; private val path = Path()
    private val pPulse = strokePaint(0xFFFF8B6A.toInt(), 4f)
    private val pChest = strokePaint(0xFF45D3C8.toInt(), 3f)
    private val pAbd = strokePaint(0xFF7E97FF.toInt(), 3f)

    fun appendPulse(v: Float) { push(pulse, v); invalidate() }
    fun appendChest(v: Float) { push(chest, v); invalidate() }
    fun appendAbdomen(v: Float) { push(abd, v); invalidate() }
    fun reset() { pulse.clear(); chest.clear(); abd.clear(); invalidate() }
    private fun push(q: ArrayDeque<Float>, v: Float) { q.addLast(v); while (q.size > maxPts) q.removeFirst() }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        drawTrace(canvas, abd, pAbd); drawTrace(canvas, chest, pChest); drawTrace(canvas, pulse, pPulse)
    }

    private fun drawTrace(canvas: Canvas, data: ArrayDeque<Float>, paint: Paint) {
        if (data.size < 2) return
        var mn = Float.POSITIVE_INFINITY; var mx = Float.NEGATIVE_INFINITY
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
    private var scale = 0.7f; private var phase = "Ready"; private var count = "●"
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val txtP = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF05201E.toInt(); textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT_BOLD; textSize = 36f }
    private val cntP = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF05201E.toInt(); textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT_BOLD; textSize = 68f }

    fun updateState(s: Float, p: String, c: String) { scale = s; phase = p; count = c; invalidate() }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val cx = width / 2f; val cy = height / 2f
        val maxR = min(width, height) * 0.46f; val r = maxR * scale
        paint.shader = RadialGradient(cx, cy, maxR * 1.05f, 0x6645D3C8, 0x007E97FF, Shader.TileMode.CLAMP)
        canvas.drawCircle(cx, cy, maxR * 1.05f, paint)
        paint.shader = RadialGradient(cx - r * 0.25f, cy - r * 0.25f, r * 1.2f, 0xFFC8FFFA.toInt(), 0xFF3856C2.toInt(), Shader.TileMode.CLAMP)
        canvas.drawCircle(cx, cy, r, paint)
        paint.shader = null
        canvas.drawText(phase, cx, cy - 16f, txtP)
        canvas.drawText(count, cx, cy + 52f, cntP)
    }
}
