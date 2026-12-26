#pragma once

#include "proto_decoder.hpp"
#include "smartspectra_capi.h"

#include <QImage>
#include <QObject>
#include <QProcess>
#include <QString>
#include <QVector>
#include <atomic>
#include <chrono>
#include <mutex>

namespace fp {

struct CameraInfo {
    QString id;
    QString name;
};

struct StartOptions {
    QString cameraId;
    bool consentAccepted = false;
    bool enableTelemetry = false;
    bool enableFace = true;
    bool enableEda = true;
};

class SpectraWorker : public QObject {
    Q_OBJECT
public:
    explicit SpectraWorker(const QString& apiKey, QObject* parent = nullptr);
    ~SpectraWorker() override;

    bool initApi();
    bool hasApiKey() const;
    bool isApiLoaded() const { return api_.isLoaded(); }
    QString apiLoadError() const { return QString::fromStdString(api_.loadError); }
    QVector<CameraInfo> listCameras();

    bool startSession(const StartOptions& opts, QString* outError = nullptr);
    void stopSession();
    void setPreviewEnabled(bool enabled) { previewEnabled_.store(enabled); }
    bool isRunning() const { return running_.load(); }
    QString inputMode() const { return inputMode_; }
    int currentFps() const { return lastFps_.load(); }

signals:
    void metricsReady(const fp::MetricsSample& sample);
    void validationReady(int code, const QString& hint, int fps);
    void frameReady(const QImage& frame);
    void statusChanged(int status);
    void errorOccurred(int code, const QString& message);

private:
    static void onStatusCb(uintptr_t handle, int status);
    static void onValidationCb(uintptr_t handle, int code, const char* hint, int64_t tsUs);
    static void onMetricsCb(uintptr_t handle, const uint8_t* data, int len, int64_t tsUs);
    static void onErrorCb(uintptr_t handle, int code, const char* message, int retryable);
    static void onVideoOutputCb(uintptr_t handle, const uint8_t* data, int width, int height,
                                int stride, int pixelFormat, int64_t tsUs);

    bool probeNeedsBridge(const QString& devicePath, int& outW, int& outH, QString& outFormats);
    void startFfmpegBridge(const QString& devicePath, int width, int height);
    void stopBridge();

    QString apiKey_;
    SmartSpectraApi api_;
    smartspectra_session_t* session_ = nullptr;
    std::mutex sessionMu_;

    std::atomic<bool> running_{false};
    std::atomic<bool> stopping_{false};
    std::atomic<bool> previewEnabled_{true};
    std::atomic<int> lastFps_{0};
    QString inputMode_ = "native";

    std::chrono::steady_clock::time_point fpsWinStart_;
    int fpsFrames_ = 0;
    int64_t lastPreviewMs_ = 0;

    QProcess* bridgeProc_ = nullptr;
    QByteArray bridgeCarry_;
    int bridgeW_ = 640;
    int bridgeH_ = 360;
    int64_t bridgeLastTsUs_ = 0;
    int bridgeFrameCount_ = 0;
    QString bridgeStderr_;
};

} // namespace fp
