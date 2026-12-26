package com.mosyan.focuspulse

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class SessionEvent(
    val timestampMs: Long,
    val kind: String,
    val message: String,
)

data class ResetDelta(
    val kind: String,
    val durationSec: Int,
    val beforeBreath: Float?,
    val afterBreath: Float?,
    val breathChange: Float?,
    val beforePulse: Float?,
    val afterPulse: Float?,
    val pulseChange: Float?,
)

data class AnalysisSnapshot(
    val calibrated: Boolean = false,
    val calibrationProgress: Float = 0f,
    val comfortState: String = "calibrating", // calibrating | settled | engaged | elevated
    val comfortScore: Int = 100,
    val baselineBreath: Float? = null,
    val baselinePulse: Float? = null,
    val breathDelta: Float? = null,
    val pulseDelta: Float? = null,
    val blinkRatePerMin: Int? = null,
    val totalBlinks: Int = 0,
    val talkingActive: Boolean = false,
    val shouldNudge: Boolean = false,
    val nudgeKind: String = "",
    val resetsTaken: Int = 0,
    val eyeRestsTaken: Int = 0,
    val durationSec: Int = 0,
    val events: List<SessionEvent> = emptyList(),
)

class BaselineEngine {
    companion object {
        const val CALIBRATION_MS = 30_000L
        const val MIN_CAL_SAMPLES = 5
        const val WINDOW_SIZE = 10
        const val COOLDOWN_MS = 180_000L
    }

    var sensitivity: String = "balanced"
    var breathThresholdRpm: Float = 2.5f
    var pulseThresholdBpm: Float = 8.0f
    var minBlinkRpm: Int = 7
    var eyeStrainEnabled: Boolean = true
    var meetingSafe: Boolean = true
    var focusBlockMinutes: Int = 25

    private var startedAtMs: Long = 0L
    private var lastNowMs: Long = 0L
    private var calibrated: Boolean = false
    private val calBreath = mutableListOf<Float>()
    private val calPulse = mutableListOf<Float>()
    private val winBreath = ArrayDeque<Float>()
    private val winPulse = ArrayDeque<Float>()
    private var baseBreath: Float? = null
    private var basePulse: Float? = null
    private var driftStreak: Int = 0
    private var lowBlinkStreak: Int = 0
    private var lastNudgeAtMs: Long? = null
    private var lastBlinkState: Boolean = false
    private var totalBlinks: Int = 0
    private val blinkTimestamps = ArrayDeque<Long>()
    private var talkingActive: Boolean = false
    private var resetsTaken: Int = 0
    private var eyeRestsTaken: Int = 0
    private var comfortScore: Int = 100
    private var comfortState: String = "calibrating"
    private val events = mutableListOf<SessionEvent>()

    private var pacerActive = false
    private var pacerKind = "breathing"
    private var pacerStartedAtMs = 0L
    private var pacerBeforeBreath: Float? = null
    private var pacerBeforePulse: Float? = null

    fun reset() {
        startedAtMs = 0L
        lastNowMs = 0L
        calibrated = false
        calBreath.clear()
        calPulse.clear()
        winBreath.clear()
        winPulse.clear()
        baseBreath = null
        basePulse = null
        driftStreak = 0
        lowBlinkStreak = 0
        lastNudgeAtMs = null
        lastBlinkState = false
        totalBlinks = 0
        blinkTimestamps.clear()
        talkingActive = false
        resetsTaken = 0
        eyeRestsTaken = 0
        comfortScore = 100
        comfortState = "calibrating"
        events.clear()
        pacerActive = false
        pacerBeforeBreath = null
        pacerBeforePulse = null
    }

    fun applyPreset(preset: String) {
        sensitivity = preset
        when (preset) {
            "gentle" -> { breathThresholdRpm = 3.5f; pulseThresholdBpm = 11f; minBlinkRpm = 5 }
            "active" -> { breathThresholdRpm = 1.8f; pulseThresholdBpm = 5.5f; minBlinkRpm = 9 }
            else -> { sensitivity = "balanced"; breathThresholdRpm = 2.5f; pulseThresholdBpm = 8f; minBlinkRpm = 7 }
        }
    }

    fun recordEvent(nowMs: Long, kind: String, message: String) {
        events.add(SessionEvent(nowMs, kind, message))
        if (events.size > 60) events.removeAt(0)
    }

    fun startPacer(nowMs: Long, isEyeRest: Boolean) {
        pacerActive = true
        pacerKind = if (isEyeRest) "eye-rest" else "breathing"
        pacerStartedAtMs = nowMs
        pacerBeforeBreath = avg(winBreath)?.let { round1(it) }
        pacerBeforePulse = avg(winPulse)?.let { round1(it) }
    }

    fun completePacer(nowMs: Long): ResetDelta? {
        if (!pacerActive) return null
        pacerActive = false
        val afterB = avg(winBreath)?.let { round1(it) }
        val afterP = avg(winPulse)?.let { round1(it) }
        val bChange = if (pacerBeforeBreath != null && afterB != null) round1(afterB - pacerBeforeBreath!!) else null
        val pChange = if (pacerBeforePulse != null && afterP != null) round1(afterP - pacerBeforePulse!!) else null
        val dur = max(0L, (nowMs - pacerStartedAtMs) / 1000L).toInt()
        if (pacerKind == "eye-rest") {
            eyeRestsTaken++
            recordEvent(nowMs, "eye-rest", "Completed 20-20-20 eye rest (${dur}s)")
        } else {
            resetsTaken++
            recordEvent(nowMs, "reset", "Completed guided breathing reset (${dur}s)")
        }
        return ResetDelta(
            kind = pacerKind,
            durationSec = dur,
            beforeBreath = pacerBeforeBreath,
            afterBreath = afterB,
            breathChange = bChange,
            beforePulse = pacerBeforePulse,
            afterPulse = afterP,
            pulseChange = pChange,
        )
    }

    fun ingest(
        nowMs: Long,
        breathRpm: Float?,
        pulseBpm: Float?,
        blinking: Boolean?,
        talking: Boolean?,
        qualityOk: Boolean = true,
    ): AnalysisSnapshot {
        if (startedAtMs == 0L) startedAtMs = nowMs
        lastNowMs = nowMs
        val elapsedMs = max(0L, nowMs - startedAtMs)

        if (blinking != null) {
            if (blinking && !lastBlinkState) {
                totalBlinks++
                blinkTimestamps.addLast(nowMs)
            }
            lastBlinkState = blinking
        }
        while (blinkTimestamps.isNotEmpty() && nowMs - blinkTimestamps.first() > 60_000L) {
            blinkTimestamps.removeFirst()
        }
        if (talking != null) talkingActive = talking

        breathRpm?.let { push(winBreath, it) }
        pulseBpm?.let { push(winPulse, it) }

        val blinkRate = if (elapsedMs >= 15_000L || totalBlinks > 0) {
            val mins = max(0.25f, min(1f, elapsedMs / 60_000f))
            (blinkTimestamps.size / mins).roundToInt()
        } else null

        if (!calibrated) {
            // Only collect clean calibration samples when user isn't speaking/moving excessively
            if (qualityOk && !talkingActive) {
                breathRpm?.let { calBreath.add(it) }
                pulseBpm?.let { calPulse.add(it) }
            }
            val count = max(calBreath.size, calPulse.size)
            val progress = min(
                min(1f, elapsedMs.toFloat() / CALIBRATION_MS),
                min(1f, count.toFloat() / MIN_CAL_SAMPLES),
            )
            if (elapsedMs >= CALIBRATION_MS && count >= MIN_CAL_SAMPLES) {
                baseBreath = avg(calBreath)
                basePulse = avg(calPulse)
                calibrated = true
                comfortState = "settled"
                val bTxt = baseBreath?.let { "${round1(it)} rpm" } ?: "—"
                val pTxt = basePulse?.let { "${it.roundToInt()} bpm" } ?: "—"
                recordEvent(nowMs, "baseline", "Personal baseline locked ($bTxt · $pTxt)")
            }
            return AnalysisSnapshot(
                calibrated = calibrated,
                calibrationProgress = if (calibrated) 1f else progress,
                comfortState = comfortState,
                comfortScore = comfortScore,
                blinkRatePerMin = blinkRate,
                totalBlinks = totalBlinks,
                talkingActive = talkingActive,
                resetsTaken = resetsTaken,
                eyeRestsTaken = eyeRestsTaken,
                durationSec = (elapsedMs / 1000L).toInt(),
                events = events.toList(),
            )
        }

        val curB = avg(winBreath)
        val curP = avg(winPulse)
        val bDelta = if (curB != null && baseBreath != null) round1(curB - baseBreath!!) else null
        val pDelta = if (curP != null && basePulse != null) round1(curP - basePulse!!) else null

        val bRatio = if (bDelta != null) max(0f, bDelta / breathThresholdRpm) else 0f
        val pRatio = if (pDelta != null) max(0f, pDelta / pulseThresholdBpm) else 0f
        val strain = max(bRatio, pRatio)
        comfortScore = (100f - strain * 34f).roundToInt().coerceIn(18, 100)
        comfortState = when {
            strain >= 1f -> "elevated"
            strain >= 0.5f -> "engaged"
            else -> "settled"
        }

        driftStreak = if (strain >= 1f) driftStreak + 1 else max(0, driftStreak - 1)
        lowBlinkStreak = if (eyeStrainEnabled && elapsedMs >= 45_000L && blinkRate != null && blinkRate < minBlinkRpm) {
            lowBlinkStreak + 1
        } else {
            max(0, lowBlinkStreak - 1)
        }

        var shouldNudge = false
        var nudgeKind = ""
        val cooldownReady = lastNudgeAtMs == null || nowMs - lastNudgeAtMs!! >= COOLDOWN_MS
        if (cooldownReady && !pacerActive && !(meetingSafe && talkingActive)) {
            if (driftStreak >= 4) {
                shouldNudge = true
                nudgeKind = "breathing"
                driftStreak = 0
                lastNudgeAtMs = nowMs
                recordEvent(nowMs, "nudge", "Gentle breathing reset suggested")
            } else if (lowBlinkStreak >= 6) {
                shouldNudge = true
                nudgeKind = "eye-rest"
                lowBlinkStreak = 0
                lastNudgeAtMs = nowMs
                recordEvent(nowMs, "eye-nudge", "20-20-20 eye rest suggested")
            }
        }

        return AnalysisSnapshot(
            calibrated = true,
            calibrationProgress = 1f,
            comfortState = comfortState,
            comfortScore = comfortScore,
            baselineBreath = baseBreath?.let { round1(it) },
            baselinePulse = basePulse?.let { round1(it) },
            breathDelta = bDelta,
            pulseDelta = pDelta,
            blinkRatePerMin = blinkRate,
            totalBlinks = totalBlinks,
            talkingActive = talkingActive,
            shouldNudge = shouldNudge,
            nudgeKind = nudgeKind,
            resetsTaken = resetsTaken,
            eyeRestsTaken = eyeRestsTaken,
            durationSec = (elapsedMs / 1000L).toInt(),
            events = events.toList(),
        )
    }

    fun summary(): AnalysisSnapshot {
        val dur = if (startedAtMs > 0 && lastNowMs >= startedAtMs) {
            ((lastNowMs - startedAtMs) / 1000L).toInt()
        } else 0
        return AnalysisSnapshot(
            calibrated = calibrated,
            calibrationProgress = if (calibrated) 1f else 0f,
            comfortState = comfortState,
            comfortScore = comfortScore,
            baselineBreath = baseBreath?.let { round1(it) },
            baselinePulse = basePulse?.let { round1(it) },
            totalBlinks = totalBlinks,
            resetsTaken = resetsTaken,
            eyeRestsTaken = eyeRestsTaken,
            durationSec = dur,
            events = events.toList(),
        )
    }

    private fun push(q: ArrayDeque<Float>, v: Float) {
        q.addLast(v)
        while (q.size > WINDOW_SIZE) q.removeFirst()
    }

    private fun avg(values: Collection<Float>): Float? =
        if (values.isEmpty()) null else values.sum() / values.size

    private fun round1(v: Float): Float = (v * 10f).roundToInt() / 10f
}
