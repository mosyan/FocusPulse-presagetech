import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BaselineEngine } from '../src/main/baselineEngine.js';

describe('BaselineEngine', () => {
  it('calibrates personal baseline only after elapsed duration and min samples', () => {
    const engine = new BaselineEngine({
      calibrationSeconds: 10,
      minCalibrationSamples: 4,
    });

    for (let i = 0; i < 3; i++) {
      const out = engine.ingest({ timestamp: i * 1000, pulseBpm: 72, breathingRpm: 14 });
      assert.equal(out.calibrated, false);
      assert.equal(out.comfortState, 'calibrating');
    }

    const done = engine.ingest({ timestamp: 12_000, pulseBpm: 74, breathingRpm: 15 });
    assert.equal(done.calibrated, true);
    assert.equal(done.baselinePulse, 72.5);
    assert.equal(done.baselineBreath, 14.3);
  });

  it('triggers a gentle nudge after sustained shift above personal baseline', () => {
    const engine = new BaselineEngine({
      calibrationSeconds: 5,
      minCalibrationSamples: 3,
      windowSize: 3,
      driftBreathDeltaRpm: 2.5,
      driftPulseDeltaBpm: 8,
      sustainedDriftCount: 3,
      nudgeCooldownMs: 60_000,
    });

    engine.ingest({ timestamp: 0, pulseBpm: 70, breathingRpm: 13 });
    engine.ingest({ timestamp: 3000, pulseBpm: 70, breathingRpm: 13 });
    engine.ingest({ timestamp: 6000, pulseBpm: 70, breathingRpm: 13 });

    let nudged = false;
    let reason = null;
    for (let i = 1; i <= 6; i++) {
      const out = engine.ingest({
        timestamp: 6000 + i * 2000,
        pulseBpm: 82,
        breathingRpm: 18,
      });
      if (out.shouldNudge) {
        nudged = true;
        reason = out.nudgeReason;
      }
    }

    assert.equal(nudged, true);
    assert.match(reason, /session baseline/i);
  });

  it('suppresses nudges while talking when meetingSafe is enabled', () => {
    const engine = new BaselineEngine({
      calibrationSeconds: 1,
      minCalibrationSamples: 2,
      windowSize: 2,
      sustainedDriftCount: 2,
      meetingSafe: true,
    });

    engine.ingest({ timestamp: 0, pulseBpm: 70, breathingRpm: 13 });
    engine.ingest({ timestamp: 2000, pulseBpm: 70, breathingRpm: 13 });

    let anyNudge = false;
    for (let i = 1; i <= 6; i++) {
      const out = engine.ingest({
        timestamp: 2000 + i * 2000,
        pulseBpm: 90,
        breathingRpm: 20,
        talkingDetected: true,
      });
      if (out.shouldNudge) anyNudge = true;
      assert.equal(out.suppressedByMeeting, true);
    }
    assert.equal(anyNudge, false);
  });

  it('tracks rising-edge blink rate and eye-rest counts accurately', () => {
    const engine = new BaselineEngine({ calibrationSeconds: 1, minCalibrationSamples: 1 });
    engine.ingest({ timestamp: 0, pulseBpm: 72, breathingRpm: 14 });
    engine.recordFaceEvent({ blinking: true, timestamp: 1000 });
    engine.recordFaceEvent({ blinking: true, timestamp: 1200 }); // same blink, must not double-count
    engine.recordFaceEvent({ blinking: false, timestamp: 1400 });
    engine.recordFaceEvent({ blinking: true, timestamp: 5000 });
    assert.equal(engine.totalBlinks, 2);

    engine.startResetPacer(6000, 'eye-rest');
    engine.completeResetPacer(26_000);
    assert.equal(engine.eyeRestsTaken, 1);
  });

  it('updates sensitivity presets live without wiping calibration', () => {
    const engine = new BaselineEngine({ calibrationSeconds: 1, minCalibrationSamples: 1 });
    engine.ingest({ timestamp: 0, pulseBpm: 72, breathingRpm: 14 });
    engine.ingest({ timestamp: 2000, pulseBpm: 72, breathingRpm: 14 });
    const cfg = engine.updateSettings({ sensitivity: 'active', focusBlockMinutes: 45 });
    assert.equal(engine.calibrated, true);
    assert.equal(cfg.sensitivity, 'active');
    assert.equal(cfg.driftBreathDeltaRpm, 1.8);
    assert.equal(cfg.focusBlockMinutes, 45);
  });

  it('tracks Before vs After breathing pacer reset deltas accurately', () => {
    const engine = new BaselineEngine({
      calibrationSeconds: 1,
      minCalibrationSamples: 2,
      windowSize: 3,
    });

    engine.ingest({ timestamp: 0, pulseBpm: 84, breathingRpm: 19 });
    engine.ingest({ timestamp: 2000, pulseBpm: 84, breathingRpm: 19 });

    engine.startResetPacer(3000, 'breathing');
    engine.ingest({ timestamp: 20_000, pulseBpm: 76, breathingRpm: 13 });
    engine.ingest({ timestamp: 40_000, pulseBpm: 74, breathingRpm: 12 });
    engine.ingest({ timestamp: 60_000, pulseBpm: 72, breathingRpm: 11 });

    const delta = engine.completeResetPacer(63_000);
    assert.equal(delta.durationSec, 60);
    assert.ok(delta.pulseChange < 0, 'Expected pulse to settle');
    assert.ok(delta.breathChange < 0, 'Expected breathing rate to settle');
    assert.equal(engine.breaksTaken, 1);
  });

  it('wipes all in-memory history on reset()', () => {
    const engine = new BaselineEngine({ calibrationSeconds: 1, minCalibrationSamples: 1 });
    engine.ingest({ timestamp: 0, pulseBpm: 75, breathingRpm: 15 });
    engine.ingest({ timestamp: 2000, pulseBpm: 75, breathingRpm: 15 });
    engine.recordFaceEvent({ blinking: true, timestamp: 2500 });
    assert.equal(engine.calibrated, true);

    engine.reset();
    assert.equal(engine.calibrated, false);
    assert.equal(engine.baselinePulse, null);
    assert.equal(engine.totalBlinks, 0);
    assert.equal(engine.getSummary().samplesRecorded, 0);
  });
});
