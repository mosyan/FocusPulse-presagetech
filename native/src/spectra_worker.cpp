#include "spectra_worker.hpp"

#include <QCoreApplication>
#include <QDir>
#include <QMetaObject>
#include <QRegularExpression>
#include <algorithm>
#include <vector>

namespace fp {

namespace {

int64_t nowEpochMs() {
    using namespace std::chrono;
    return duration_cast<milliseconds>(system_clock::now().time_since_epoch()).count();
}

int64_t nowMonotonicUs() {
    using namespace std::chrono;
    return duration_cast<microseconds>(steady_clock::now().time_since_epoch()).count();
}

void chooseBridgeSize(int srcW, int srcH, int& dstW, int& dstH) {
    constexpr int kMaxW = 640;
    if (srcW <= 0 || srcH <= 0) {
        dstW = 640;
        dstH = 360;
        return;
    }
    if (srcW <= kMaxW) {
        dstW = std::max(2, srcW & ~1);
        dstH = std::max(2, srcH & ~1);
        return;
    }
    dstW = kMaxW;
    dstH = std::max(2, static_cast<int>(std::lround(static_cast<double>(srcH) * kMaxW / srcW)) & ~1);
}

} // namespace

SpectraWorker::SpectraWorker(const QString& apiKey, QObject* parent)
    : QObject(parent), apiKey_(apiKey.trimmed()) {
    fpsWinStart_ = std::chrono::steady_clock::now();
}

SpectraWorker::~SpectraWorker() {
    stopSession();
}

bool SpectraWorker::hasApiKey() const {
    return !apiKey_.isEmpty() && apiKey_ != "your_presage_api_key_here";
}

bool SpectraWorker::initApi() {
    const QString appDir = QCoreApplication::applicationDirPath();
    std::vector<std::string> dirs = {
        QDir(FOCUSPULSE_REPO_DIR "/node_modules/@smartspectra/node-sdk-linux-x64").absolutePath().toStdString(),
        QDir(appDir + "/../lib/smartspectra").absolutePath().toStdString(),
        QDir(appDir + "/smartspectra").absolutePath().toStdString(),
        QDir::currentPath().toStdString() + "/node_modules/@smartspectra/node-sdk-linux-x64",
    };
    return api_.load(dirs);
}

QVector<CameraInfo> SpectraWorker::listCameras() {
    QVector<CameraInfo> out;
    if (!api_.isLoaded()) return out;

    smartspectra_camera_list_t* list = nullptr;
    smartspectra_error_t err{};
    if (api_.available_cameras(&list, &err) != 0 || !list) {
        return out;
    }
    size_t count = api_.camera_list_size(list);
    for (size_t i = 0; i < count; ++i) {
        const smartspectra_camera_info_t* info = api_.camera_list_get(list, i);
        if (!info) continue;
        CameraInfo ci;
        ci.id = info->id ? QString::fromUtf8(info->id) : QString();
        ci.name = info->name ? QString::fromUtf8(info->name) : QString("Camera %1").arg(i + 1);
        out.push_back(ci);
    }
    api_.camera_list_free(list);
    return out;
}

bool SpectraWorker::probeNeedsBridge(const QString& devicePath, int& outW, int& outH, QString& outFormats) {
    outW = 1280;
    outH = 720;
    outFormats.clear();
    if (!devicePath.startsWith("/dev/")) return false;

    QProcess p;
    p.start("v4l2-ctl", {"-d", devicePath, "--list-formats"});
    if (!p.waitForFinished(1800)) return false;
    QString text = QString::fromUtf8(p.readAllStandardOutput());

    QStringList fmts;
    QRegularExpression re("'([A-Z0-9 ]{4})'");
    auto it = re.globalMatch(text);
    while (it.hasNext()) {
        QString code = it.next().captured(1).trimmed();
        if (!code.isEmpty() && !fmts.contains(code)) fmts.append(code);
    }
    outFormats = fmts.join(", ");
    bool nativeOk = fmts.contains("MJPG") || fmts.contains("MJPEG") || fmts.contains("YUYV");

    QProcess p2;
    p2.start("v4l2-ctl", {"-d", devicePath, "--get-fmt-video"});
    if (p2.waitForFinished(1500)) {
        QString fmtText = QString::fromUtf8(p2.readAllStandardOutput());
        QRegularExpression whRe("Width/Height\\s*:\\s*(\\d+)\\s*/\\s*(\\d+)");
        auto m = whRe.match(fmtText);
        if (m.hasMatch()) {
            outW = m.captured(1).toInt();
            outH = m.captured(2).toInt();
        }
    }
    return !fmts.isEmpty() && !nativeOk;
}

void SpectraWorker::startFfmpegBridge(const QString& devicePath, int width, int height) {
    stopBridge();
    bridgeW_ = width;
    bridgeH_ = height;
    bridgeCarry_.clear();
    bridgeLastTsUs_ = 0;
    bridgeFrameCount_ = 0;
    bridgeStderr_.clear();

    const int stride = width * 2;
    const int frameBytes = stride * height;

    auto* proc = new QProcess(this);
    bridgeProc_ = proc;

    connect(proc, &QProcess::readyReadStandardError, this, [this, proc]() {
        if (bridgeStderr_.size() < 1024) {
            bridgeStderr_ += QString::fromUtf8(proc->readAllStandardError());
        }
    });

    connect(proc, &QProcess::readyReadStandardOutput, this, [this, proc, stride, frameBytes]() {
        if (!running_.load() || stopping_.load() || !session_) return;
        bridgeCarry_.append(proc->readAllStandardOutput());
        while (bridgeCarry_.size() >= frameBytes) {
            QByteArray frame = bridgeCarry_.left(frameBytes);
            bridgeCarry_.remove(0, frameBytes);

            int64_t nowUs = nowMonotonicUs();
            bridgeLastTsUs_ = nowUs > bridgeLastTsUs_ ? nowUs : bridgeLastTsUs_ + 1;

            smartspectra_error_t err{};
            std::lock_guard<std::mutex> lk(sessionMu_);
            if (!session_ || stopping_.load()) break;
            int rc = api_.session_send_frame(
                session_,
                reinterpret_cast<const uint8_t*>(frame.constData()),
                static_cast<size_t>(frame.size()),
                bridgeW_, bridgeH_, stride,
                6, // PixelFormat::kYUYV
                bridgeLastTsUs_, &err);
            if (rc != 0 && !stopping_.load()) {
                emit errorOccurred(err.code, QString::fromUtf8(err.message));
                break;
            }
            bridgeFrameCount_ += 1;
        }
    });

    connect(proc, &QProcess::errorOccurred, this, [this](QProcess::ProcessError e) {
        if (stopping_.load()) return;
        QString msg = (e == QProcess::FailedToStart)
                          ? "ffmpeg is required to bridge YU12 virtual cameras (like Iriun Webcam)."
                          : "Camera bridge process error.";
        emit errorOccurred(7, msg);
    });

    connect(proc, QOverload<int, QProcess::ExitStatus>::of(&QProcess::finished), this,
            [this, devicePath](int code, QProcess::ExitStatus) {
                if (stopping_.load() || !running_.load()) return;
                QString detail = bridgeStderr_.trimmed();
                QString msg = (bridgeFrameCount_ == 0)
                                  ? QString("Camera bridge exited before receiving frames from %1%2")
                                        .arg(devicePath, detail.isEmpty() ? " (is Iriun Webcam streaming?)" : ": " + detail)
                                  : QString("Camera bridge stopped unexpectedly (code %1)%2")
                                        .arg(code)
                                        .arg(detail.isEmpty() ? "" : ": " + detail);
                emit errorOccurred(7, msg);
            });

    QStringList args = {
        "-loglevel", "error",
        "-fflags", "nobuffer",
        "-flags", "low_delay",
        "-f", "v4l2",
        "-i", devicePath,
        "-vf", QString("scale=%1:%2").arg(width).arg(height),
        "-pix_fmt", "yuyv422",
        "-f", "rawvideo",
        "pipe:1",
    };
    proc->start("ffmpeg", args);
}

void SpectraWorker::stopBridge() {
    QProcess* proc = bridgeProc_;
    bridgeProc_ = nullptr;
    bridgeCarry_.clear();
    if (!proc) return;
    proc->disconnect(this);
    if (proc->state() != QProcess::NotRunning) {
        proc->terminate();
        if (!proc->waitForFinished(1200)) {
            proc->kill();
            proc->waitForFinished(500);
        }
    }
    proc->deleteLater();
}

bool SpectraWorker::startSession(const StartOptions& opts, QString* outError) {
    if (!opts.consentAccepted) {
        if (outError) *outError = "Explicit camera consent is required.";
        return false;
    }
    if (!hasApiKey()) {
        if (outError) *outError = "PRESAGE_API_KEY is missing in .env.";
        return false;
    }
    if (!api_.isLoaded() && !initApi()) {
        if (outError) *outError = QString("Failed to load SmartSpectra native library: %1").arg(apiLoadError());
        return false;
    }
    if (running_.load()) stopSession();

    stopping_.store(false);
    fpsFrames_ = 0;
    lastFps_.store(0);
    lastPreviewMs_ = 0;
    fpsWinStart_ = std::chrono::steady_clock::now();

    std::vector<int32_t> metrics = {0, 1, 2, 15, 16, 17}; // breathing + cardio
    if (opts.enableFace) {
        metrics.push_back(11);
        metrics.push_back(12);
        metrics.push_back(13);
        metrics.push_back(14);
    }
    if (opts.enableEda) {
        metrics.push_back(10);
    }

    const QByteArray keyBytes = apiKey_.toUtf8();
    smartspectra_config_t cfg{};
    cfg.api_key = keyBytes.constData();
    cfg.requested_metrics = metrics.data();
    cfg.requested_metrics_len = static_cast<int>(metrics.size());
    cfg.enable_accumulated_output = 0;
    cfg.log_level = 2; // warning
    cfg.struct_size = static_cast<uint32_t>(sizeof(smartspectra_config_t));
    cfg.disable_telemetry = opts.enableTelemetry ? 0 : 1; // OFF by default
    cfg.reserved0 = 0;

    smartspectra_callbacks_t cbs{};
    cbs.on_status = &SpectraWorker::onStatusCb;
    cbs.on_validation = &SpectraWorker::onValidationCb;
    cbs.on_metrics = &SpectraWorker::onMetricsCb;
    cbs.on_error = &SpectraWorker::onErrorCb;
    cbs.on_video_output = &SpectraWorker::onVideoOutputCb;

    smartspectra_error_t err{};
    smartspectra_session_t* sess = api_.session_create(&cfg, reinterpret_cast<uintptr_t>(this), &cbs, &err);
    if (!sess) {
        if (outError) *outError = QString::fromUtf8(err.message);
        return false;
    }

    {
        std::lock_guard<std::mutex> lk(sessionMu_);
        session_ = sess;
    }

    QString resolvedId = opts.cameraId;
    if (resolvedId.isEmpty()) {
        auto cams = listCameras();
        if (!cams.isEmpty()) resolvedId = cams.first().id;
    }

    int srcW = 1280, srcH = 720;
    QString formats;
    bool needsBridge = !resolvedId.isEmpty() && probeNeedsBridge(resolvedId, srcW, srcH, formats);

    running_.store(true);
    if (needsBridge) {
        int dstW = 640, dstH = 360;
        chooseBridgeSize(srcW, srcH, dstW, dstH);
        inputMode_ = "ffmpeg-bridge";
        if (api_.session_start_custom(sess, 0, &err) != 0) {
            running_.store(false);
            if (outError) *outError = QString::fromUtf8(err.message);
            stopSession();
            return false;
        }
        startFfmpegBridge(resolvedId, dstW, dstH);
        return true;
    }

    inputMode_ = "native";
    smartspectra_camera_capture_options_t cap{640, 480, 0, 0};
    QByteArray idBytes = resolvedId.toUtf8();
    int kind = resolvedId.isEmpty() ? 0 : 3; // default=0, byId=3
    if (api_.session_start_selected_camera(sess, kind, resolvedId.isEmpty() ? nullptr : idBytes.constData(), &cap, &err) != 0) {
        // Fallback bridge attempt if Linux camera rejected native format
        QString msg = QString::fromUtf8(err.message);
        if (resolvedId.startsWith("/dev/") && msg.contains("unavailable", Qt::CaseInsensitive)) {
            int dstW = 640, dstH = 360;
            chooseBridgeSize(srcW, srcH, dstW, dstH);
            inputMode_ = "ffmpeg-bridge";
            if (api_.session_start_custom(sess, 0, &err) == 0) {
                startFfmpegBridge(resolvedId, dstW, dstH);
                return true;
            }
        }
        running_.store(false);
        if (outError) *outError = msg;
        stopSession();
        return false;
    }
    return true;
}

void SpectraWorker::stopSession() {
    stopping_.store(true);
    running_.store(false);
    stopBridge();

    smartspectra_session_t* sess = nullptr;
    {
        std::lock_guard<std::mutex> lk(sessionMu_);
        sess = session_;
        session_ = nullptr;
    }
    if (sess && api_.isLoaded()) {
        api_.session_stop(sess);
        api_.session_destroy(sess);
    }
    inputMode_ = "native";
    stopping_.store(false);
}

void SpectraWorker::onStatusCb(uintptr_t handle, int status) {
    auto* self = reinterpret_cast<SpectraWorker*>(handle);
    if (!self || self->stopping_.load()) return;
    QMetaObject::invokeMethod(self, [self, status]() {
        emit self->statusChanged(status);
    }, Qt::QueuedConnection);
}

void SpectraWorker::onValidationCb(uintptr_t handle, int code, const char* hint, int64_t) {
    auto* self = reinterpret_cast<SpectraWorker*>(handle);
    if (!self || self->stopping_.load()) return;
    QString hintStr = hint ? QString::fromUtf8(hint) : QString();
    int fps = self->lastFps_.load();
    QMetaObject::invokeMethod(self, [self, code, hintStr, fps]() {
        emit self->validationReady(code, hintStr, fps);
    }, Qt::QueuedConnection);
}

void SpectraWorker::onMetricsCb(uintptr_t handle, const uint8_t* data, int len, int64_t) {
    auto* self = reinterpret_cast<SpectraWorker*>(handle);
    if (!self || self->stopping_.load() || !data || len <= 0) return;
    MetricsSample sample = decodeMetricsProto(data, static_cast<size_t>(len), nowEpochMs());
    sample.fps = self->lastFps_.load();
    QMetaObject::invokeMethod(self, [self, sample = std::move(sample)]() {
        emit self->metricsReady(sample);
    }, Qt::QueuedConnection);
}

void SpectraWorker::onErrorCb(uintptr_t handle, int code, const char* message, int) {
    auto* self = reinterpret_cast<SpectraWorker*>(handle);
    if (!self || (self->stopping_.load() && code == 1)) return;
    QString msg = message ? QString::fromUtf8(message) : QString("SDK error %1").arg(code);
    QMetaObject::invokeMethod(self, [self, code, msg]() {
        emit self->errorOccurred(code, msg);
    }, Qt::QueuedConnection);
}

void SpectraWorker::onVideoOutputCb(uintptr_t handle, const uint8_t* data, int width, int height,
                                    int stride, int pixelFormat, int64_t) {
    auto* self = reinterpret_cast<SpectraWorker*>(handle);
    if (!self || self->stopping_.load() || !data || width <= 0 || height <= 0) return;

    auto now = std::chrono::steady_clock::now();
    self->fpsFrames_ += 1;
    auto elapsedMs = std::chrono::duration_cast<std::chrono::milliseconds>(now - self->fpsWinStart_).count();
    if (elapsedMs >= 1000) {
        self->lastFps_.store(static_cast<int>(std::lround(self->fpsFrames_ * 1000.0 / elapsedMs)));
        self->fpsFrames_ = 0;
        self->fpsWinStart_ = now;
    }

    if (!self->previewEnabled_.load()) return;
    int64_t epochMs = nowEpochMs();
    if (epochMs - self->lastPreviewMs_ < 90) return;
    self->lastPreviewMs_ = epochMs;

    QImage img;
    if (pixelFormat == 0) { // RGB888
        img = QImage(data, width, height, stride, QImage::Format_RGB888).copy();
    } else if (pixelFormat == 1) { // BGR888
        img = QImage(data, width, height, stride, QImage::Format_RGB888).rgbSwapped();
    } else if (pixelFormat == 2) { // RGBA8888
        img = QImage(data, width, height, stride, QImage::Format_RGBA8888).copy();
    } else if (pixelFormat == 3) { // BGRA8888
        img = QImage(data, width, height, stride, QImage::Format_ARGB32).copy();
    } else {
        return;
    }
    QMetaObject::invokeMethod(self, [self, img]() {
        emit self->frameReady(img);
    }, Qt::QueuedConnection);
}

} // namespace fp
