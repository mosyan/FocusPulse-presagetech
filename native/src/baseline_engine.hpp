#pragma once
// C++20 port of FocusPulse BaselineEngine (personal baseline, comfort score,
// rising-edge blink eye-strain guard, meeting-safe suppression, live presets,
// before/after reset deltas, in-memory event log, and zero-retention wipe).

#include "proto_decoder.hpp"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <deque>
#include <optional>
#include <string>
#include <vector>

namespace fp {

struct SessionEvent {
    int64_t timestampMs = 0;
    std::string kind;
    std::string message;
};

struct GuardSettings {
    std::string sensitivity = "balanced"; // gentle | balanced | active
    double driftBreathDeltaRpm = 2.5;
    double driftPulseDeltaBpm = 8.0;
    int minBlinkRpm = 7;
    bool eyeStrainEnabled = true;
    bool meetingSafe = true;
    int focusBlockMinutes = 25;
};

struct ResetDelta {
    std::string kind = "breathing";
    int durationSec = 0;
    std::optional<double> beforeBreath;
    std::optional<double> afterBreath;
    std::optional<double> breathChange;
    std::optional<double> beforePulse;
    std::optional<double> afterPulse;
    std::optional<double> pulseChange;
};

struct AnalysisSnapshot {
    bool calibrated = false;
    double calibrationProgress = 0.0;
    std::string comfortState = "calibrating"; // calibrating | settled | engaged | elevated
    int comfortScore = 100;

    std::optional<double> baselineBreath;
    std::optional<double> baselinePulse;
    std::optional<double> currentBreath;
    std::optional<double> currentPulse;
    std::optional<double> breathDelta;
    std::optional<double> pulseDelta;

    std::optional<int> blinkRatePerMin;
    int totalBlinks = 0;
    bool talkingActive = false;

    bool shouldNudge = false;
    std::string nudgeKind;
    std::string nudgeReason;

    int breaksTaken = 0;
    int eyeRestsTaken = 0;
    std::vector<SessionEvent> events;
};

struct SessionSummary {
    int durationSec = 0;
    bool calibrated = false;
    int comfortScore = 100;
    std::string comfortState = "calibrating";
    std::optional<double> baselineBreath;
    std::optional<double> baselinePulse;
    int breaksTaken = 0;
    int eyeRestsTaken = 0;
    int totalBlinks = 0;
    std::vector<SessionEvent> events;
};

class BaselineEngine {
public:
    static constexpr int64_t kCalibrationMs = 30'000;
    static constexpr size_t kMinCalibrationSamples = 5;
    static constexpr size_t kWindowSize = 10;
    static constexpr int64_t kNudgeCooldownMs = 180'000;
    static constexpr int kSustainedDriftCount = 4;

    BaselineEngine() = default;

    void reset() {
        startedAtMs_ = 0;
        lastNowMs_ = 0;
        calibrated_ = false;
        calBreath_.clear();
        calPulse_.clear();
        winBreath_.clear();
        winPulse_.clear();
        baselineBreath_.reset();
        baselinePulse_.reset();
        driftStreak_ = 0;
        lowBlinkStreak_ = 0;
        lastNudgeAtMs_.reset();
        lastBlinkState_ = false;
        totalBlinks_ = 0;
        blinkTimestamps_.clear();
        talkingActive_ = false;
        breaksTaken_ = 0;
        eyeRestsTaken_ = 0;
        pacerActive_ = false;
        pacerKind_ = "breathing";
        pacerStartedAtMs_ = 0;
        pacerBeforeBreath_.reset();
        pacerBeforePulse_.reset();
        events_.clear();
        comfortScore_ = 100;
        comfortState_ = "calibrating";
    }

    const GuardSettings& settings() const { return settings_; }

    void applyPreset(const std::string& preset) {
        settings_.sensitivity = preset;
        if (preset == "gentle") {
            settings_.driftBreathDeltaRpm = 3.5;
            settings_.driftPulseDeltaBpm = 11.0;
            settings_.minBlinkRpm = 5;
        } else if (preset == "active") {
            settings_.driftBreathDeltaRpm = 1.8;
            settings_.driftPulseDeltaBpm = 5.5;
            settings_.minBlinkRpm = 9;
        } else {
            settings_.sensitivity = "balanced";
            settings_.driftBreathDeltaRpm = 2.5;
            settings_.driftPulseDeltaBpm = 8.0;
            settings_.minBlinkRpm = 7;
        }
    }

    void setThresholds(double breathRpm, double pulseBpm, int focusMin, bool eyeGuard, bool meetingSafe) {
        settings_.driftBreathDeltaRpm = std::clamp(breathRpm, 1.0, 6.0);
        settings_.driftPulseDeltaBpm = std::clamp(pulseBpm, 3.0, 20.0);
        settings_.focusBlockMinutes = std::clamp(focusMin, 5, 60);
        settings_.eyeStrainEnabled = eyeGuard;
        settings_.meetingSafe = meetingSafe;
    }

    void recordEvent(int64_t nowMs, const std::string& kind, const std::string& msg) {
        events_.push_back({nowMs, kind, msg});
        if (events_.size() > 60) {
            events_.erase(events_.begin());
        }
    }

    AnalysisSnapshot ingest(const MetricsSample& sample) {
        int64_t now = sample.timestampMs;
        if (startedAtMs_ == 0) startedAtMs_ = now;
        lastNowMs_ = now;

        // Rising-edge blink tracking
        if (sample.blinkingDetected.has_value()) {
            bool cur = *sample.blinkingDetected;
            if (cur && !lastBlinkState_) {
                totalBlinks_ += 1;
                blinkTimestamps_.push_back(now);
            }
            lastBlinkState_ = cur;
        }
        while (!blinkTimestamps_.empty() && now - blinkTimestamps_.front() > 60'000) {
            blinkTimestamps_.pop_front();
        }
        if (sample.talkingDetected.has_value()) {
            talkingActive_ = *sample.talkingDetected;
        }

        if (sample.breathingRpm) pushWindow(winBreath_, *sample.breathingRpm, kWindowSize);
        if (sample.pulseBpm) pushWindow(winPulse_, *sample.pulseBpm, kWindowSize);

        AnalysisSnapshot snap;
        snap.totalBlinks = totalBlinks_;
        snap.talkingActive = talkingActive_;
        snap.breaksTaken = breaksTaken_;
        snap.eyeRestsTaken = eyeRestsTaken_;
        int64_t elapsedMs = std::max<int64_t>(0, now - startedAtMs_);
        if (elapsedMs >= 15'000 || totalBlinks_ > 0) {
            double mins = std::max(0.25, std::min(1.0, static_cast<double>(elapsedMs) / 60'000.0));
            snap.blinkRatePerMin = static_cast<int>(std::lround(static_cast<double>(blinkTimestamps_.size()) / mins));
        }

        if (!calibrated_) {
            if (sample.breathingRpm) calBreath_.push_back(*sample.breathingRpm);
            if (sample.pulseBpm) calPulse_.push_back(*sample.pulseBpm);
            double timePct = std::min(1.0, static_cast<double>(elapsedMs) / static_cast<double>(kCalibrationMs));
            size_t count = std::max(calBreath_.size(), calPulse_.size());
            double samplePct = std::min(1.0, static_cast<double>(count) / static_cast<double>(kMinCalibrationSamples));
            snap.calibrationProgress = std::min(timePct, samplePct);

            if (elapsedMs >= kCalibrationMs && count >= kMinCalibrationSamples) {
                baselineBreath_ = mean(calBreath_);
                baselinePulse_ = mean(calPulse_);
                calibrated_ = true;
                snap.calibrated = true;
                snap.calibrationProgress = 1.0;
                recordEvent(now, "baseline", "Personal baseline locked");
            }
            snap.comfortState = calibrated_ ? "settled" : "calibrating";
            snap.comfortScore = comfortScore_;
            snap.events = events_;
            return snap;
        }

        snap.calibrated = true;
        snap.calibrationProgress = 1.0;
        snap.baselineBreath = round1(baselineBreath_);
        snap.baselinePulse = round1(baselinePulse_);
        snap.currentBreath = round1(mean(winBreath_));
        snap.currentPulse = round1(mean(winPulse_));

        if (snap.currentBreath && baselineBreath_) {
            snap.breathDelta = std::round((*snap.currentBreath - *baselineBreath_) * 10.0) / 10.0;
        }
        if (snap.currentPulse && baselinePulse_) {
            snap.pulseDelta = std::round((*snap.currentPulse - *baselinePulse_) * 10.0) / 10.0;
        }

        double bRatio = (snap.breathDelta && settings_.driftBreathDeltaRpm > 0)
                            ? std::max(0.0, *snap.breathDelta / settings_.driftBreathDeltaRpm)
                            : 0.0;
        double pRatio = (snap.pulseDelta && settings_.driftPulseDeltaBpm > 0)
                            ? std::max(0.0, *snap.pulseDelta / settings_.driftPulseDeltaBpm)
                            : 0.0;
        double strain = std::max(bRatio, pRatio);
        comfortScore_ = static_cast<int>(std::clamp(std::lround(100.0 - strain * 34.0), 18L, 100L));
        comfortState_ = strain >= 1.0 ? "elevated" : strain >= 0.5 ? "engaged" : "settled";
        snap.comfortScore = comfortScore_;
        snap.comfortState = comfortState_;

        if (strain >= 1.0) driftStreak_ += 1;
        else driftStreak_ = std::max(0, driftStreak_ - 1);

        if (settings_.eyeStrainEnabled && elapsedMs >= 45'000 && snap.blinkRatePerMin &&
            *snap.blinkRatePerMin < settings_.minBlinkRpm) {
            lowBlinkStreak_ += 1;
        } else {
            lowBlinkStreak_ = std::max(0, lowBlinkStreak_ - 1);
        }

        bool cooldownReady = !lastNudgeAtMs_ || (now - *lastNudgeAtMs_ >= kNudgeCooldownMs);
        bool callBlocked = settings_.meetingSafe && talkingActive_;
        if (cooldownReady && !callBlocked && !pacerActive_) {
            if (driftStreak_ >= kSustainedDriftCount) {
                snap.shouldNudge = true;
                snap.nudgeKind = "breathing";
                snap.nudgeReason = "Breathing or pulse shifted above your personal baseline.";
                lastNudgeAtMs_ = now;
                driftStreak_ = 0;
                recordEvent(now, "nudge", "Gentle breathing reset suggested");
            } else if (lowBlinkStreak_ >= 6) {
                snap.shouldNudge = true;
                snap.nudgeKind = "eye-rest";
                snap.nudgeReason = "Blink rate dipped below your eye-comfort threshold.";
                lastNudgeAtMs_ = now;
                lowBlinkStreak_ = 0;
                recordEvent(now, "eye-nudge", "20-20-20 eye rest suggested");
            }
        }

        snap.events = events_;
        return snap;
    }

    void startPacer(int64_t nowMs, const std::string& kind) {
        pacerActive_ = true;
        pacerKind_ = kind;
        pacerStartedAtMs_ = nowMs;
        pacerBeforeBreath_ = round1(mean(winBreath_));
        pacerBeforePulse_ = round1(mean(winPulse_));
    }

    std::optional<ResetDelta> completePacer(int64_t nowMs) {
        if (!pacerActive_) return std::nullopt;
        pacerActive_ = false;
        ResetDelta d;
        d.kind = pacerKind_;
        d.durationSec = static_cast<int>(std::max<int64_t>(0, (nowMs - pacerStartedAtMs_) / 1000));
        d.beforeBreath = pacerBeforeBreath_;
        d.afterBreath = round1(mean(winBreath_));
        d.beforePulse = pacerBeforePulse_;
        d.afterPulse = round1(mean(winPulse_));
        if (d.beforeBreath && d.afterBreath) {
            d.breathChange = std::round((*d.afterBreath - *d.beforeBreath) * 10.0) / 10.0;
        }
        if (d.beforePulse && d.afterPulse) {
            d.pulseChange = std::round((*d.afterPulse - *d.beforePulse) * 10.0) / 10.0;
        }
        if (pacerKind_ == "eye-rest") {
            eyeRestsTaken_ += 1;
            recordEvent(nowMs, "eye-rest", "Completed 20-20-20 eye rest");
        } else {
            breaksTaken_ += 1;
            recordEvent(nowMs, "reset", "Completed guided breathing reset");
        }
        return d;
    }

    SessionSummary summary() const {
        SessionSummary s;
        if (startedAtMs_ > 0 && lastNowMs_ >= startedAtMs_) {
            s.durationSec = static_cast<int>((lastNowMs_ - startedAtMs_) / 1000);
        }
        s.calibrated = calibrated_;
        s.comfortScore = comfortScore_;
        s.comfortState = comfortState_;
        s.baselineBreath = round1(baselineBreath_);
        s.baselinePulse = round1(baselinePulse_);
        s.breaksTaken = breaksTaken_;
        s.eyeRestsTaken = eyeRestsTaken_;
        s.totalBlinks = totalBlinks_;
        s.events = events_;
        return s;
    }

private:
    static void pushWindow(std::deque<double>& q, double v, size_t maxN) {
        q.push_back(v);
        while (q.size() > maxN) q.pop_front();
    }

    static std::optional<double> mean(const std::vector<double>& v) {
        if (v.empty()) return std::nullopt;
        double s = 0.0;
        for (double x : v) s += x;
        return s / static_cast<double>(v.size());
    }

    static std::optional<double> mean(const std::deque<double>& q) {
        if (q.empty()) return std::nullopt;
        double s = 0.0;
        for (double x : q) s += x;
        return s / static_cast<double>(q.size());
    }

    static std::optional<double> round1(std::optional<double> v) {
        if (!v) return std::nullopt;
        return std::round(*v * 10.0) / 10.0;
    }

    GuardSettings settings_;
    int64_t startedAtMs_ = 0;
    int64_t lastNowMs_ = 0;
    bool calibrated_ = false;
    std::vector<double> calBreath_;
    std::vector<double> calPulse_;
    std::deque<double> winBreath_;
    std::deque<double> winPulse_;
    std::optional<double> baselineBreath_;
    std::optional<double> baselinePulse_;
    int driftStreak_ = 0;
    int lowBlinkStreak_ = 0;
    std::optional<int64_t> lastNudgeAtMs_;
    bool lastBlinkState_ = false;
    int totalBlinks_ = 0;
    std::deque<int64_t> blinkTimestamps_;
    bool talkingActive_ = false;
    int breaksTaken_ = 0;
    int eyeRestsTaken_ = 0;
    bool pacerActive_ = false;
    std::string pacerKind_ = "breathing";
    int64_t pacerStartedAtMs_ = 0;
    std::optional<double> pacerBeforeBreath_;
    std::optional<double> pacerBeforePulse_;
    std::vector<SessionEvent> events_;
    int comfortScore_ = 100;
    std::string comfortState_ = "calibrating";
};

} // namespace fp
