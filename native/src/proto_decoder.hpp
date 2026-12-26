#pragma once
// Zero-dependency protobuf wire decoder for @smartspectra/node-sdk 3.5.0 Metrics.
// Field tags match js/messages/generated.js one-to-one.

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace fp {

struct HrvReading {
    std::optional<double> rmssd;
    std::optional<double> sdnn;
    std::optional<double> meanNn;
    std::optional<double> baevsky;
    std::optional<int> confidence;
    bool stable = false;
};

struct ExpressionScoreItem {
    std::string label;
    double confidence = 0.0;
};

struct MetricsSample {
    int64_t timestampMs = 0;
    int fps = 0;

    std::optional<double> pulseBpm;
    std::optional<int> pulseConfidence;
    bool pulseStable = false;

    std::optional<double> breathingRpm;
    std::optional<int> breathConfidence;
    bool breathStable = false;

    std::optional<HrvReading> hrv;
    std::optional<double> prq;

    std::vector<double> chestWave;
    std::vector<double> abdomenWave;
    std::optional<int> abdomenRatio;
    std::vector<double> pulseWave;

    std::optional<bool> blinkingDetected;
    std::optional<bool> talkingDetected;
    bool hasExpressions = false;
    bool expressionsStable = false;
    std::vector<ExpressionScoreItem> expressions;

    std::optional<double> edaValue;
    std::vector<double> edaWave;
};

namespace pb {

struct Reader {
    const uint8_t* data;
    size_t size;
    size_t pos = 0;

    bool hasMore() const { return pos < size; }

    bool readVarint(uint64_t& out) {
        out = 0;
        int shift = 0;
        while (pos < size && shift < 64) {
            uint8_t b = data[pos++];
            out |= static_cast<uint64_t>(b & 0x7F) << shift;
            if ((b & 0x80) == 0) return true;
            shift += 7;
        }
        return false;
    }

    bool readTag(uint32_t& fieldNum, uint32_t& wireType) {
        uint64_t tag = 0;
        if (!readVarint(tag)) return false;
        fieldNum = static_cast<uint32_t>(tag >> 3);
        wireType = static_cast<uint32_t>(tag & 0x07);
        return true;
    }

    bool readFloat(float& out) {
        if (pos + 4 > size) return false;
        std::memcpy(&out, data + pos, 4);
        pos += 4;
        return true;
    }

    bool readDouble(double& out) {
        if (pos + 8 > size) return false;
        std::memcpy(&out, data + pos, 8);
        pos += 8;
        return true;
    }

    bool readLengthDelimited(Reader& sub) {
        uint64_t len = 0;
        if (!readVarint(len)) return false;
        if (pos + len > size) return false;
        sub = Reader{data + pos, static_cast<size_t>(len), 0};
        pos += static_cast<size_t>(len);
        return true;
    }

    bool skip(uint32_t wireType) {
        uint64_t v = 0;
        switch (wireType) {
            case 0: return readVarint(v);
            case 1: if (pos + 8 > size) return false; pos += 8; return true;
            case 2: if (!readVarint(v) || pos + v > size) return false; pos += static_cast<size_t>(v); return true;
            case 5: if (pos + 4 > size) return false; pos += 4; return true;
            default: return false;
        }
    }
};

struct Measurement {
    bool hasValue = false;
    double value = 0.0;
    bool stable = false;
    std::optional<double> confidence;
};

struct Detection {
    bool hasDetected = false;
    bool detected = false;
    bool stable = false;
};

inline Measurement decodeMeasurement(Reader r) {
    Measurement m;
    uint32_t fn = 0, wt = 0;
    while (r.hasMore() && r.readTag(fn, wt)) {
        if (fn == 1 && wt == 5) { float f = 0; if (r.readFloat(f) && std::isfinite(f)) { m.value = f; m.hasValue = true; } }
        else if (fn == 2 && wt == 0) { uint64_t v = 0; r.readVarint(v); m.stable = (v != 0); }
        else if (fn == 3 && wt == 5) { float f = 0; if (r.readFloat(f) && std::isfinite(f)) m.confidence = f; }
        else { if (!r.skip(wt)) break; }
    }
    return m;
}

inline Detection decodeDetection(Reader r) {
    Detection d;
    uint32_t fn = 0, wt = 0;
    while (r.hasMore() && r.readTag(fn, wt)) {
        if (fn == 1 && wt == 0) { uint64_t v = 0; r.readVarint(v); d.detected = (v != 0); d.hasDetected = true; }
        else if (fn == 2 && wt == 0) { uint64_t v = 0; r.readVarint(v); d.stable = (v != 0); }
        else { if (!r.skip(wt)) break; }
    }
    return d;
}

inline HrvReading decodeHrv(Reader r) {
    HrvReading h;
    uint32_t fn = 0, wt = 0;
    while (r.hasMore() && r.readTag(fn, wt)) {
        if (fn == 1 && wt == 1) { double d = 0; if (r.readDouble(d) && std::isfinite(d)) h.rmssd = std::round(d * 10.0) / 10.0; }
        else if (fn == 2 && wt == 1) { double d = 0; if (r.readDouble(d) && std::isfinite(d)) h.meanNn = std::round(d * 10.0) / 10.0; }
        else if (fn == 3 && wt == 1) { double d = 0; if (r.readDouble(d) && std::isfinite(d)) h.sdnn = std::round(d * 10.0) / 10.0; }
        else if (fn == 4 && wt == 1) { double d = 0; if (r.readDouble(d) && std::isfinite(d)) h.baevsky = std::round(d * 10.0) / 10.0; }
        else if (fn == 6 && wt == 5) { float f = 0; if (r.readFloat(f) && std::isfinite(f)) h.confidence = static_cast<int>(std::lround(f)); }
        else if (fn == 7 && wt == 0) { uint64_t v = 0; r.readVarint(v); h.stable = (v != 0); }
        else { if (!r.skip(wt)) break; }
    }
    return h;
}

inline const char* expressionName(int type) {
    switch (type) {
        case 1: return "Angry";
        case 2: return "Contempt";
        case 3: return "Disgust";
        case 4: return "Fear";
        case 5: return "Happy";
        case 6: return "Neutral";
        case 7: return "Sad";
        case 8: return "Surprise";
        default: return nullptr;
    }
}

inline void appendTrimmed(std::vector<double>& vec, double v, size_t maxN) {
    vec.push_back(v);
    if (vec.size() > maxN) {
        vec.erase(vec.begin(), vec.begin() + static_cast<ptrdiff_t>(vec.size() - maxN));
    }
}

inline double energy(const std::vector<double>& v) {
    if (v.empty()) return 0.0;
    double s = 0.0;
    for (double x : v) s += std::abs(x);
    return s / static_cast<double>(v.size());
}

} // namespace pb

inline MetricsSample decodeMetricsProto(const uint8_t* bytes, size_t len, int64_t nowMs) {
    MetricsSample out;
    out.timestampMs = nowMs;
    if (!bytes || len == 0) return out;

    pb::Reader root{bytes, len, 0};
    uint32_t fn = 0, wt = 0;
    while (root.hasMore() && root.readTag(fn, wt)) {
        if (wt != 2) { if (!root.skip(wt)) break; continue; }
        pb::Reader sub{nullptr, 0, 0};
        if (!root.readLengthDelimited(sub)) break;

        if (fn == 1) { // Breathing
            uint32_t bfn = 0, bwt = 0;
            while (sub.hasMore() && sub.readTag(bfn, bwt)) {
                if (bwt != 2) { if (!sub.skip(bwt)) break; continue; }
                pb::Reader item{nullptr, 0, 0};
                if (!sub.readLengthDelimited(item)) break;
                if (bfn == 1) {
                    auto m = pb::decodeMeasurement(item);
                    if (m.hasValue && m.value > 0) {
                        out.breathingRpm = std::round(m.value * 10.0) / 10.0;
                        out.breathStable = m.stable;
                        if (m.confidence) out.breathConfidence = static_cast<int>(std::lround(*m.confidence));
                    }
                } else if (bfn == 2) {
                    auto m = pb::decodeMeasurement(item);
                    if (m.hasValue) pb::appendTrimmed(out.chestWave, m.value, 24);
                } else if (bfn == 3) {
                    auto m = pb::decodeMeasurement(item);
                    if (m.hasValue) pb::appendTrimmed(out.abdomenWave, m.value, 24);
                }
            }
        } else if (fn == 3) { // EDA
            uint32_t efn = 0, ewt = 0;
            while (sub.hasMore() && sub.readTag(efn, ewt)) {
                if (ewt != 2) { if (!sub.skip(ewt)) break; continue; }
                pb::Reader item{nullptr, 0, 0};
                if (!sub.readLengthDelimited(item)) break;
                if (efn == 1) {
                    auto m = pb::decodeMeasurement(item);
                    if (m.hasValue) {
                        out.edaValue = std::round(m.value * 1000.0) / 1000.0;
                        pb::appendTrimmed(out.edaWave, m.value, 24);
                    }
                }
            }
        } else if (fn == 4) { // Face
            uint32_t ffn = 0, fwt = 0;
            while (sub.hasMore() && sub.readTag(ffn, fwt)) {
                if (fwt != 2) { if (!sub.skip(fwt)) break; continue; }
                pb::Reader item{nullptr, 0, 0};
                if (!sub.readLengthDelimited(item)) break;
                if (ffn == 1) {
                    auto d = pb::decodeDetection(item);
                    if (d.hasDetected) out.blinkingDetected = d.detected;
                } else if (ffn == 2) {
                    auto d = pb::decodeDetection(item);
                    if (d.hasDetected) out.talkingDetected = d.detected;
                } else if (ffn == 4) { // Expression
                    std::vector<ExpressionScoreItem> scores;
                    bool stable = false;
                    uint32_t xfn = 0, xwt = 0;
                    while (item.hasMore() && item.readTag(xfn, xwt)) {
                        if (xfn == 1 && xwt == 0) { uint64_t v = 0; item.readVarint(v); stable = (v != 0); }
                        else if (xfn == 3 && xwt == 2) {
                            pb::Reader sc{nullptr, 0, 0};
                            if (!item.readLengthDelimited(sc)) break;
                            int type = 0; float conf = 0.0f;
                            uint32_t sfn = 0, swt = 0;
                            while (sc.hasMore() && sc.readTag(sfn, swt)) {
                                if (sfn == 1 && swt == 0) { uint64_t v = 0; sc.readVarint(v); type = static_cast<int>(v); }
                                else if (sfn == 2 && swt == 5) { sc.readFloat(conf); }
                                else { if (!sc.skip(swt)) break; }
                            }
                            if (const char* name = pb::expressionName(type)) {
                                scores.push_back({name, std::isfinite(conf) ? conf : 0.0});
                            }
                        } else { if (!item.skip(xwt)) break; }
                    }
                    if (!scores.empty()) {
                        std::sort(scores.begin(), scores.end(), [](const auto& a, const auto& b) {
                            return a.confidence > b.confidence;
                        });
                        out.hasExpressions = true;
                        out.expressionsStable = stable;
                        out.expressions = std::move(scores);
                    }
                }
            }
        } else if (fn == 5) { // Cardio
            uint32_t cfn = 0, cwt = 0;
            while (sub.hasMore() && sub.readTag(cfn, cwt)) {
                if (cwt != 2) { if (!sub.skip(cwt)) break; continue; }
                pb::Reader item{nullptr, 0, 0};
                if (!sub.readLengthDelimited(item)) break;
                if (cfn == 1) {
                    auto m = pb::decodeMeasurement(item);
                    if (m.hasValue && m.value > 0) {
                        out.pulseBpm = std::round(m.value * 10.0) / 10.0;
                        out.pulseStable = m.stable;
                        if (m.confidence) out.pulseConfidence = static_cast<int>(std::lround(*m.confidence));
                    }
                } else if (cfn == 2) {
                    auto m = pb::decodeMeasurement(item);
                    if (m.hasValue) pb::appendTrimmed(out.pulseWave, m.value, 28);
                } else if (cfn == 3) {
                    auto h = pb::decodeHrv(item);
                    if (h.rmssd || h.sdnn || h.meanNn || h.baevsky) out.hrv = h;
                }
            }
        }
    }

    if (!out.chestWave.empty() || !out.abdomenWave.empty()) {
        double ce = pb::energy(out.chestWave);
        double ae = pb::energy(out.abdomenWave);
        if (ce + ae > 0.0001) {
            out.abdomenRatio = static_cast<int>(std::lround((ae / (ce + ae)) * 100.0));
        }
    }
    if (out.pulseBpm && out.breathingRpm && *out.breathingRpm > 0.5) {
        out.prq = std::round((*out.pulseBpm / *out.breathingRpm) * 100.0) / 100.0;
    }
    return out;
}

} // namespace fp
