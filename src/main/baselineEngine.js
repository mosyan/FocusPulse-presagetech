/**
 * FocusPulse — Personal Adaptive Baseline, Multi-Signal Comfort & Guard Engine (Pure JS)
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

const SENSITIVITY_PRESETS = Object.freeze({
  gentle: { driftBreathDeltaRpm: 3.5, driftPulseDeltaBpm: 11, sustainedDriftCount: 6, minBlinkRpm: 5 },
  balanced: { driftBreathDeltaRpm: 2.5, driftPulseDeltaBpm: 8, sustainedDriftCount: 4, minBlinkRpm: 7 },
  active: { driftBreathDeltaRpm: 1.8, driftPulseDeltaBpm: 6, sustainedDriftCount: 3, minBlinkRpm: 9 },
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
  constructor(opts = {}) {
    this.calibrationSeconds = opts.calibrationSeconds ?? 30;
    this.minCalibrationSamples = opts.minCalibrationSamples ?? 5;
    this.windowSize = opts.windowSize ?? 12;
    this.driftBreathDeltaRpm = opts.driftBreathDeltaRpm ?? 2.5;
    this.driftPulseDeltaBpm = opts.driftPulseDeltaBpm ?? 8.0;
    this.minBlinkRpm = opts.minBlinkRpm ?? 7;
    this.eyeStrainEnabled = opts.eyeStrainEnabled ?? true;
    this.meetingSafe = opts.meetingSafe ?? true;
    this.nudgeCooldownMs = opts.nudgeCooldownMs ?? 180_000;
    this.sustainedDriftCount = opts.sustainedDriftCount ?? 4;
    this.focusBlockMinutes = opts.focusBlockMinutes ?? 25;
    this.sensitivity = opts.sensitivity ?? 'balanced';
    this.reset();
  }

  /** Update user-configurable tuning live without wiping session baseline. */
  updateSettings(partial = {}) {
    if (partial.sensitivity && SENSITIVITY_PRESETS[partial.sensitivity]) {
      this.sensitivity = partial.sensitivity;
      Object.assign(this, SENSITIVITY_PRESETS[partial.sensitivity]);
    }
    if (typeof partial.calibrationSeconds === 'number' && partial.calibrationSeconds >= 10) {
      this.calibrationSeconds = Math.min(120, Math.round(partial.calibrationSeconds));
    }
    if (typeof partial.driftBreathDeltaRpm === 'number' && partial.driftBreathDeltaRpm >= 0.5) {
      this.driftBreathDeltaRpm = partial.driftBreathDeltaRpm;
    }
    if (typeof partial.driftPulseDeltaBpm === 'number' && partial.driftPulseDeltaBpm >= 2) {
      this.driftPulseDeltaBpm = partial.driftPulseDeltaBpm;
    }
    if (typeof partial.minBlinkRpm === 'number' && partial.minBlinkRpm >= 2) {
      this.minBlinkRpm = partial.minBlinkRpm;
    }
    if (typeof partial.eyeStrainEnabled === 'boolean') {
      this.eyeStrainEnabled = partial.eyeStrainEnabled;
    }
    if (typeof partial.meetingSafe === 'boolean') {
      this.meetingSafe = partial.meetingSafe;
    }
    if (typeof partial.focusBlockMinutes === 'number' && partial.focusBlockMinutes >= 5) {
      this.focusBlockMinutes = Math.min(90, Math.round(partial.focusBlockMinutes));
    }
    return this.getSettings();
  }

  getSettings() {
    return {
      sensitivity: this.sensitivity,
      calibrationSeconds: this.calibrationSeconds,
      driftBreathDeltaRpm: this.driftBreathDeltaRpm,
      driftPulseDeltaBpm: this.driftPulseDeltaBpm,
      minBlinkRpm: this.minBlinkRpm,
      eyeStrainEnabled: this.eyeStrainEnabled,
      meetingSafe: this.meetingSafe,
      focusBlockMinutes: this.focusBlockMinutes,
      nudgeCooldownMs: this.nudgeCooldownMs,
    };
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
    this._events = []; // Compact in-memory session timeline (max 80 entries)
    this._blinkTimestamps = []; // Rising-edge blink events (rolling 60s)
    this._lastBlinkDetected = false;
    this.totalBlinks = 0;
    this.talkingActive = false;

    this._driftStreak = 0;
    this._lowBlinkStreak = 0;
    this._lastNudgeAt = null;
    this._lastEyeNudgeAt = null;

    this.breaksTaken = 0;
    this.eyeRestsTaken = 0;
    this._pacerBefore = null;
    this.lastResetDelta = null;
    this.resetDeltas = [];
    this.comfortScore = 80;
  }

  recordEvent(kind, message, timestamp = Date.now()) {
    this._events.push({ timestamp, kind, message });
    if (this._events.length > 80) this._events.shift();
  }

  /** Track blink edge detection (false->true) and talking state. */
  recordFaceEvent({ blinking = null, talking = null, timestamp = Date.now() } = {}) {
    if (typeof blinking === 'boolean') {
      if (blinking && !this._lastBlinkDetected) {
        this._blinkTimestamps.push(timestamp);
        this.totalBlinks += 1;
      }
      this._lastBlinkDetected = blinking;
    }
    if (typeof talking === 'boolean') {
      this.talkingActive = talking;
    }
    this._pruneBlinks(timestamp);
    return {
      blinkRatePerMin: this._computeBlinkRate(timestamp),
      totalBlinks: this.totalBlinks,
      talkingActive: this.talkingActive,
    };
  }

  _pruneBlinks(now) {
    const cutoff = now - 60_000;
    while (this._blinkTimestamps.length && this._blinkTimestamps[0] < cutoff) {
      this._blinkTimestamps.shift();
    }
  }

  _computeBlinkRate(now) {
    this._pruneBlinks(now);
    if (this.startedAt === null) return null;
    const elapsedMin = Math.max(0.25, Math.min(1, (now - this.startedAt) / 60_000));
    return Number((this._blinkTimestamps.length / elapsedMin).toFixed(1));
  }

  _pushBounded(arr, value, maxLen) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return;
    arr.push(value);
    if (arr.length > maxLen) arr.shift();
  }

  /** Ingest one derived SmartSpectra metrics packet. */
  ingest(sample = {}) {
    const now = sample.timestamp ?? Date.now();
    if (this.startedAt === null) {
      this.startedAt = now;
      this.recordEvent('session', 'Session calibration started', now);
    }

    const pulse = sample.pulseBpm ?? null;
    const breath = sample.breathingRpm ?? null;
    const hrv = sample.hrvMs ?? null;
    const confidence = sample.breathConfidence ?? sample.pulseConfidence ?? sample.confidence ?? null;

    if (typeof sample.blinkingDetected === 'boolean' || typeof sample.talkingDetected === 'boolean') {
      this.recordFaceEvent({
        blinking: sample.blinkingDetected ?? null,
        talking: sample.talkingDetected ?? null,
        timestamp: now,
      });
    }

    this._pushBounded(this._recentPulse, pulse, this.windowSize);
    this._pushBounded(this._recentBreath, breath, this.windowSize);
    this._pushBounded(this._recentHrv, hrv, this.windowSize);

    if (pulse || breath || hrv) {
      this._history.push({ t: now, pulse, breath, hrv, confidence });
      if (this._history.length > 60) this._history.shift();
    }

    const blinkRate = this._computeBlinkRate(now);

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
        this.recordEvent(
          'calibrated',
          `Baseline locked (breathing ${this.baselineBreath?.toFixed(1) ?? '—'} rpm, pulse ${this.baselinePulse?.toFixed(0) ?? '—'} bpm)`,
          now
        );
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
        nudgeKind: null,
        nudgeReason: null,
        blinkRatePerMin: blinkRate,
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

    let penalty = 0;
    if (breathDelta !== null && breathDelta > 0) {
      penalty += clamp((breathDelta / this.driftBreathDeltaRpm) * 28, 0, 38);
    }
    if (pulseDelta !== null && pulseDelta > 0) {
      penalty += clamp((pulseDelta / this.driftPulseDeltaBpm) * 24, 0, 34);
    }
    this.comfortScore = Math.round(clamp(92 - penalty, 20, 98));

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

    // Eye-strain check (low blink rate sustained for >= 30s)
    const elapsedSec = (now - this.startedAt) / 1000;
    const lowBlink =
      this.eyeStrainEnabled &&
      elapsedSec >= 35 &&
      this.totalBlinks > 0 &&
      blinkRate !== null &&
      blinkRate < this.minBlinkRpm;
    if (lowBlink) this._lowBlinkStreak += 1;
    else this._lowBlinkStreak = Math.max(0, this._lowBlinkStreak - 1);

    const suppressedByMeeting = this.meetingSafe && this.talkingActive;
    const cooldownPassed =
      this._lastNudgeAt === null || now - this._lastNudgeAt >= this.nudgeCooldownMs;
    const eyeCooldownPassed =
      this._lastEyeNudgeAt === null || now - this._lastEyeNudgeAt >= this.nudgeCooldownMs;

    let shouldNudge = false;
    let nudgeKind = null;
    let nudgeReason = null;

    if (!suppressedByMeeting && this._driftStreak >= this.sustainedDriftCount && cooldownPassed) {
      shouldNudge = true;
      nudgeKind = 'breathing';
      this._lastNudgeAt = now;
      this._driftStreak = 0;
      const parts = [];
      if (breathElevated) parts.push(`breathing +${breathDelta.toFixed(1)} rpm`);
      if (pulseElevated) parts.push(`pulse +${pulseDelta.toFixed(1)} bpm`);
      nudgeReason = `Sustained shift above your session baseline (${parts.join(', ')}). A 60-second breathing reset may help you feel steadier.`;
      this.recordEvent('nudge', nudgeReason, now);
    } else if (!suppressedByMeeting && this._lowBlinkStreak >= 5 && eyeCooldownPassed) {
      shouldNudge = true;
      nudgeKind = 'eye-rest';
      this._lastEyeNudgeAt = now;
      this._lowBlinkStreak = 0;
      nudgeReason = `Blink rate dipped to ~${blinkRate}/min. Try a quick 20-20-20 eye rest (look 20 ft away for 20 seconds).`;
      this.recordEvent('eye-nudge', nudgeReason, now);
    }

    return this._buildOutput(now, {
      phase: 'active',
      calibrationProgress: 1,
      comfortState,
      shouldNudge,
      nudgeKind,
      nudgeReason,
      suppressedByMeeting,
      pulseDelta,
      breathDelta,
      hrvDelta,
      blinkRatePerMin: blinkRate,
    });
  }

  /** Capture pre-pacer averages so we can show Before vs After reset delta. */
  startResetPacer(timestamp = Date.now(), kind = 'breathing') {
    this._pacerBefore = {
      kind,
      startedAt: timestamp,
      pulse: mean(this._recentPulse.slice(-5)),
      breath: mean(this._recentBreath.slice(-5)),
    };
    this.recordEvent('pacer-start', `Started ${kind === 'eye-rest' ? '20-20-20 eye rest' : 'breathing reset'}`, timestamp);
    return this._pacerBefore;
  }

  /** Finish guided breathing reset or eye rest and record neutral delta. */
  completeResetPacer(timestamp = Date.now()) {
    const afterPulse = mean(this._recentPulse.slice(-5));
    const afterBreath = mean(this._recentBreath.slice(-5));
    const before = this._pacerBefore;
    this._pacerBefore = null;

    if (before?.kind === 'eye-rest') this.eyeRestsTaken += 1;
    else this.breaksTaken += 1;

    if (!before) return null;

    const delta = {
      kind: before.kind,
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
    this.recordEvent(
      'pacer-done',
      `Completed ${delta.kind} (${delta.durationSec}s)` +
        (delta.breathChange !== null ? ` · breath ${delta.breathChange > 0 ? '+' : ''}${delta.breathChange} rpm` : ''),
      timestamp
    );
    return delta;
  }

  /** Return an anonymized, zero-video in-memory session summary. */
  getSummary(now = Date.now()) {
    const durationSec = this.startedAt ? Math.max(0, Math.round((now - this.startedAt) / 1000)) : 0;
    const pulseVals = this._history.map((h) => h.pulse).filter((v) => typeof v === 'number');
    const breathVals = this._history.map((h) => h.breath).filter((v) => typeof v === 'number');
    const hrvVals = this._history.map((h) => h.hrv).filter((v) => typeof v === 'number');
    return {
      disclaimer:
        'Everyday wellbeing and pacing awareness only. Not a medical device, diagnosis, or treatment.',
      durationSec,
      samplesRecorded: this._history.length,
      breaksTaken: this.breaksTaken,
      eyeRestsTaken: this.eyeRestsTaken,
      totalBlinks: this.totalBlinks,
      comfortScore: this.comfortScore,
      baselinePulse: this.baselinePulse !== null ? Number(this.baselinePulse.toFixed(1)) : null,
      baselineBreath: this.baselineBreath !== null ? Number(this.baselineBreath.toFixed(1)) : null,
      baselineHrv: this.baselineHrv !== null ? Number(this.baselineHrv.toFixed(1)) : null,
      avgPulse: pulseVals.length ? Number(mean(pulseVals).toFixed(1)) : null,
      avgBreath: breathVals.length ? Number(mean(breathVals).toFixed(1)) : null,
      avgHrv: hrvVals.length ? Number(mean(hrvVals).toFixed(1)) : null,
      resetDeltas: this.resetDeltas,
      events: this._events.slice(-40),
    };
  }

  _buildOutput(now, extra) {
    return {
      timestamp: now,
      calibrated: this.calibrated,
      comfortScore: this.comfortScore,
      baselinePulse: this.baselinePulse !== null ? Number(this.baselinePulse.toFixed(1)) : null,
      baselineBreath: this.baselineBreath !== null ? Number(this.baselineBreath.toFixed(1)) : null,
      baselineHrv: this.baselineHrv !== null ? Number(this.baselineHrv.toFixed(1)) : null,
      rollingPulse: mean(this._recentPulse),
      rollingBreath: mean(this._recentBreath),
      rollingHrv: mean(this._recentHrv),
      pulseDelta: extra.pulseDelta !== undefined && extra.pulseDelta !== null ? Number(extra.pulseDelta.toFixed(1)) : null,
      breathDelta: extra.breathDelta !== undefined && extra.breathDelta !== null ? Number(extra.breathDelta.toFixed(1)) : null,
      hrvDelta: extra.hrvDelta !== undefined && extra.hrvDelta !== null ? Number(extra.hrvDelta.toFixed(1)) : null,
      blinkRatePerMin: extra.blinkRatePerMin ?? this._computeBlinkRate(now),
      totalBlinks: this.totalBlinks,
      talkingActive: this.talkingActive,
      suppressedByMeeting: Boolean(extra.suppressedByMeeting),
      phase: extra.phase,
      calibrationProgress: Number((extra.calibrationProgress ?? 0).toFixed(2)),
      comfortState: extra.comfortState,
      shouldNudge: Boolean(extra.shouldNudge),
      nudgeKind: extra.nudgeKind ?? null,
      nudgeReason: extra.nudgeReason ?? null,
      breaksTaken: this.breaksTaken,
      eyeRestsTaken: this.eyeRestsTaken,
      events: this._events.slice(-15),
      history: this._history.slice(-30),
    };
  }
}
