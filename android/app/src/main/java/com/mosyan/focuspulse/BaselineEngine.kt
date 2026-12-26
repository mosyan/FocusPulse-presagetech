package com.mosyan.focuspulse

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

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
)

class BaselineEngine {
    companion object {
        const val CALIBRATION_MS = 30_000L
        const val MIN_CAL_SAMPLES = 5
        const val WINDOW_SIZE = 10
        const val COOLDOWN_MS = 180_000L
    }

    var breathThresholdRpm: Float = 2.5f
    var pulseThresholdBpm: Float = 8.0f
    var minBlinkRpm: Int = 7
    var meetingSafe: Boolean = true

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
    }

    fun applyPreset(preset: String) {
        when (preset) {
            "gentle" -> { breathThresholdRpm = 3.5f; pulseThresholdBpm = 11f; minBlinkRpm = 5 }
            "active" -> { breathThresholdRpm = 1.8f; pulseThresholdBpm = 5.5f; minBlinkRpm = 9 }
            else -> { breathThresholdRpm = 2.5f; pulseThresholdBpm = 8f; minBlinkRpm = 7 }
        }
    }

    fun markResetCompleted(isEyeRest: Boolean) {
        if (isEyeRest) eyeRestsTaken++ else resetsTaken++
    }

    fun ingest(
        nowMs: Long,
        breathRpm: Float?,
        pulseBpm: Float?,
        blinking: Boolean?,
        talking: Boolean?,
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
            breathRpm?.let { calBreath.add(it) }
            pulseBpm?.let { calPulse.add(it) }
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
        lowBlinkStreak = if (elapsedMs >= 45_000L && blinkRate != null && blinkRate < minBlinkRpm) {
            lowBlinkStreak + 1
        } else {
            max(0, lowBlinkStreak - 1)
        }

        var shouldNudge = false
        var nudgeKind = ""
        val cooldownReady = lastNudgeAtMs == null || nowMs - lastNudgeAtMs!! >= COOLDOWN_MS
        if (cooldownReady && !(meetingSafe && talkingActive)) {
            if (driftStreak >= 4) {
                shouldNudge = true
                nudgeKind = "breathing"
                driftStreak = 0
                lastNudgeAtMs = nowMs
            } else if (lowBlinkStreak >= 6) {
                shouldNudge = true
                nudgeKind = "eye-rest"
                lowBlinkStreak = 0
                lastNudgeAtMs = nowMs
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
