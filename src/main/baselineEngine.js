/**
 * FocusPulse — Personal Adaptive Baseline & Strain Drift Engine (Pure JS)
 *
 * Non-medical framing: computes relative comfort/pacing changes against the
 * user's own session calibration baseline. Never uses clinical thresholds or
 * makes diagnostic/treatment claims.
 */

export const STATES = Object.freeze({
  IDLE: 'idle',
  CONSENT: 'consent',
  CALIBRATING: 'calibrating',
  ACTIVE: 'active',
  NUDGE: 'nudge',
  PACER: 'pacer',
  SUMMARY: 'summary',
  ERROR: 'error',
});

function mean(values) {
  if (!values.length) return null;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export class BaselineEngine {
  /**
   * @param {object} [opts]
   * @param {number} [opts.calibrationSeconds=30] Duration to gather initial personal baseline.
   * @param {number} [opts.minCalibrationSamples=5] Minimum valid samples before baseline locks.
   * @param {number} [opts.windowSize=12] Rolling sample window for live trend smoothing.
   * @param {number} [opts.driftBreathDeltaRpm=2.5] Breathing rate rise above baseline to notice tension.
   * @param {number} [opts.driftPulseDeltaBpm=8.0] Pulse rise above baseline to notice tension.
   * @param {number} [opts.nudgeCooldownMs=300000] Minimum cooldown between gentle break nudges (5 min).
   * @param {number} [opts.sustainedDriftCount=4] Consecutive elevated ticks before nudging.
   */
  constructor(opts = {}) {
    this.calibrationSeconds = opts.calibrationSeconds ?? 30;
    this.minCalibrationSamples = opts.minCalibrationSamples ?? 5;
    this.windowSize = opts.windowSize ?? 12;
    this.driftBreathDeltaRpm = opts.driftBreathDeltaRpm ?? 2.5;
    this.driftPulseDeltaBpm = opts.driftPulseDeltaBpm ?? 8.0;
    this.nudgeCooldownMs = opts.nudgeCooldownMs ?? 300_000;
    this.sustainedDriftCount = opts.sustainedDriftCount ?? 4;
    this.reset();
  }

  /** Clear all in-memory physiological history immediately (zero-retention wipe). */
  reset() {
    this.startedAt = null;
    this.calibrated = false;
    this.baselinePulse = null;
    this.baselineBreath = null;
    this.baselineHrv = null;

    this._calPulse = [];
    this._calBreath = [];
    this._calHrv = [];

    this._recentPulse = [];
    this._recentBreath = [];
    this._recentHrv = [];

    this._history = []; // Compact sparkline ring buffer (max 60 points)
    this._driftStreak = 0;
    this._lastNudgeAt = null;

    this.breaksTaken = 0;
    this._pacerBefore = null;
    this.lastResetDelta = null;
    this.resetDeltas = [];
  }

  _pushBounded(arr, value, maxLen) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return;
    arr.push(value);
    if (arr.length > maxLen) arr.shift();
  }

  /**
   * Ingest one derived SmartSpectra sample.
   * @param {object} sample
   * @param {number} [sample.timestamp] Epoch ms
   * @param {number|null} [sample.pulseBpm]
   * @param {number|null} [sample.breathingRpm]
   * @param {number|null} [sample.hrvMs]
   * @param {number|null} [sample.confidence] 0..1 quality indicator
   */
  ingest(sample = {}) {
    const now = sample.timestamp ?? Date.now();
    if (this.startedAt === null) this.startedAt = now;

    const pulse = sample.pulseBpm ?? null;
    const breath = sample.breathingRpm ?? null;
    const hrv = sample.hrvMs ?? null;
    const confidence = sample.confidence ?? null;

    this._pushBounded(this._recentPulse, pulse, this.windowSize);
    this._pushBounded(this._recentBreath, breath, this.windowSize);
    this._pushBounded(this._recentHrv, hrv, this.windowSize);

    if (pulse || breath || hrv) {
      this._history.push({ t: now, pulse, breath, hrv, confidence });
      if (this._history.length > 60) this._history.shift();
    }

    // Phase A: Gather personal session baseline
    if (!this.calibrated) {
      this._pushBounded(this._calPulse, pulse, 120);
      this._pushBounded(this._calBreath, breath, 120);
      this._pushBounded(this._calHrv, hrv, 120);

      const elapsedSec = (now - this.startedAt) / 1000;
      const sampleCount = Math.max(this._calPulse.length, this._calBreath.length);
      if (elapsedSec >= this.calibrationSeconds && sampleCount >= this.minCalibrationSamples) {
        this.baselinePulse = mean(this._calPulse);
        this.baselineBreath = mean(this._calBreath);
        this.baselineHrv = mean(this._calHrv);
        this.calibrated = true;
      }

      const progress = clamp(
        Math.min(
          elapsedSec / Math.max(1, this.calibrationSeconds),
          sampleCount / Math.max(1, this.minCalibrationSamples)
        ),
        0,
        1
      );

      return this._buildOutput(now, {
        phase: 'calibrating',
        calibrationProgress: progress,
        comfortState: 'calibrating',
        shouldNudge: false,
        nudgeReason: null,
      });
    }

    // Phase B: Compare rolling window against personal baseline
    const avgPulse = mean(this._recentPulse);
    const avgBreath = mean(this._recentBreath);
    const avgHrv = mean(this._recentHrv);

    const pulseDelta =
      avgPulse !== null && this.baselinePulse !== null ? avgPulse - this.baselinePulse : null;
    const breathDelta =
      avgBreath !== null && this.baselineBreath !== null ? avgBreath - this.baselineBreath : null;
    const hrvDelta =
      avgHrv !== null && this.baselineHrv !== null ? avgHrv - this.baselineHrv : null;

    const breathElevated = breathDelta !== null && breathDelta >= this.driftBreathDeltaRpm;
    const pulseElevated = pulseDelta !== null && pulseDelta >= this.driftPulseDeltaBpm;

    let comfortState = 'settled';
    if (breathElevated || pulseElevated) {
      comfortState = 'elevated';
      this._driftStreak += 1;
    } else if (
      (breathDelta !== null && breathDelta >= this.driftBreathDeltaRpm * 0.5) ||
      (pulseDelta !== null && pulseDelta >= this.driftPulseDeltaBpm * 0.5)
    ) {
      comfortState = 'engaged';
      this._driftStreak = Math.max(0, this._driftStreak - 1);
    } else {
      comfortState = 'settled';
      this._driftStreak = 0;
    }

    const cooldownPassed =
      this._lastNudgeAt === null || now - this._lastNudgeAt >= this.nudgeCooldownMs;
    let shouldNudge = false;
    let nudgeReason = null;

    if (this._driftStreak >= this.sustainedDriftCount && cooldownPassed) {
      shouldNudge = true;
      this._lastNudgeAt = now;
      this._driftStreak = 0;
      const parts = [];
      if (breathElevated) parts.push(`breathing +${breathDelta.toFixed(1)} rpm`);
      if (pulseElevated) parts.push(`pulse +${pulseDelta.toFixed(1)} bpm`);
      nudgeReason = `Sustained shift above your session baseline (${parts.join(', ')}). A 60-second breathing reset may help you feel steadier.`;
    }

    return this._buildOutput(now, {
      phase: 'active',
      calibrationProgress: 1,
      comfortState,
      shouldNudge,
      nudgeReason,
      pulseDelta,
      breathDelta,
      hrvDelta,
    });
  }

  /** Capture pre-pacer averages so we can show Before vs After reset delta. */
  startResetPacer(timestamp = Date.now()) {
    this._pacerBefore = {
      startedAt: timestamp,
      pulse: mean(this._recentPulse.slice(-5)),
      breath: mean(this._recentBreath.slice(-5)),
    };
    return this._pacerBefore;
  }

  /** Finish guided breathing reset and record neutral delta against pre-pacer state. */
  completeResetPacer(timestamp = Date.now()) {
    const afterPulse = mean(this._recentPulse.slice(-5));
    const afterBreath = mean(this._recentBreath.slice(-5));
    const before = this._pacerBefore;
    this._pacerBefore = null;
    this.breaksTaken += 1;

    if (!before) return null;

    const delta = {
      durationSec: Math.max(1, Math.round((timestamp - before.startedAt) / 1000)),
      beforePulse: before.pulse !== null ? Number(before.pulse.toFixed(1)) : null,
      afterPulse: afterPulse !== null ? Number(afterPulse.toFixed(1)) : null,
      pulseChange:
        before.pulse !== null && afterPulse !== null
          ? Number((afterPulse - before.pulse).toFixed(1))
          : null,
      beforeBreath: before.breath !== null ? Number(before.breath.toFixed(1)) : null,
      afterBreath: afterBreath !== null ? Number(afterBreath.toFixed(1)) : null,
      breathChange:
        before.breath !== null && afterBreath !== null
          ? Number((afterBreath - before.breath).toFixed(1))
          : null,
    };

    this.lastResetDelta = delta;
    this.resetDeltas.push(delta);
    this._driftStreak = 0;
    return delta;
  }

  /** Return an anonymized, zero-video in-memory session summary. */
  getSummary(now = Date.now()) {
    const durationSec = this.startedAt ? Math.max(0, Math.round((now - this.startedAt) / 1000)) : 0;
    const pulseVals = this._history.map((h) => h.pulse).filter((v) => typeof v === 'number');
    const breathVals = this._history.map((h) => h.breath).filter((v) => typeof v === 'number');
    return {
      disclaimer:
        'Everyday wellbeing and pacing awareness only. Not a medical device, diagnosis, or treatment.',
      durationSec,
      samplesRecorded: this._history.length,
      breaksTaken: this.breaksTaken,
      baselinePulse: this.baselinePulse !== null ? Number(this.baselinePulse.toFixed(1)) : null,
      baselineBreath: this.baselineBreath !== null ? Number(this.baselineBreath.toFixed(1)) : null,
      avgPulse: pulseVals.length ? Number(mean(pulseVals).toFixed(1)) : null,
      avgBreath: breathVals.length ? Number(mean(breathVals).toFixed(1)) : null,
      resetDeltas: this.resetDeltas,
    };
  }

  _buildOutput(now, extra) {
    return {
      timestamp: now,
      calibrated: this.calibrated,
      baselinePulse: this.baselinePulse !== null ? Number(this.baselinePulse.toFixed(1)) : null,
      baselineBreath: this.baselineBreath !== null ? Number(this.baselineBreath.toFixed(1)) : null,
      baselineHrv: this.baselineHrv !== null ? Number(this.baselineHrv.toFixed(1)) : null,
      rollingPulse: mean(this._recentPulse),
      rollingBreath: mean(this._recentBreath),
      rollingHrv: mean(this._recentHrv),
      pulseDelta: extra.pulseDelta !== undefined && extra.pulseDelta !== null ? Number(extra.pulseDelta.toFixed(1)) : null,
      breathDelta: extra.breathDelta !== undefined && extra.breathDelta !== null ? Number(extra.breathDelta.toFixed(1)) : null,
      hrvDelta: extra.hrvDelta !== undefined && extra.hrvDelta !== null ? Number(extra.hrvDelta.toFixed(1)) : null,
      phase: extra.phase,
      calibrationProgress: Number((extra.calibrationProgress ?? 0).toFixed(2)),
      comfortState: extra.comfortState,
      shouldNudge: Boolean(extra.shouldNudge),
      nudgeReason: extra.nudgeReason ?? null,
      breaksTaken: this.breaksTaken,
      history: this._history.slice(-30),
    };
  }
}
