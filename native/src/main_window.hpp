#pragma once

#include "baseline_engine.hpp"
#include "i18n.hpp"
#include "spectra_worker.hpp"
#include "widgets.hpp"

#include <QCheckBox>
#include <QComboBox>
#include <QLabel>
#include <QMainWindow>
#include <QPlainTextEdit>
#include <QProgressBar>
#include <QPushButton>
#include <QSlider>
#include <QStackedWidget>
#include <QTabWidget>
#include <QTimer>
#include <vector>

namespace fp {

class MainWindow : public QMainWindow {
    Q_OBJECT
public:
    explicit MainWindow(const QString& apiKey, QWidget* parent = nullptr);
    ~MainWindow() override;

private slots:
    void onStartSession();
    void onStopSession();
    void onWipeSession();
    void onMetrics(const fp::MetricsSample& sample);
    void onValidation(int code, const QString& hint, int fps);
    void onFrame(const QImage& frame);
    void onError(int code, const QString& message);
    void onClockTick();
    void onPacerTick();
    void onStartPacer();
    void onFinishPacer();
    void onTogglePrivacy();
    void onToggleTheme();
    void onExport(bool csv);

private:
    void buildUi();
    QWidget* buildConsentScreen();
    QWidget* buildStudioScreen();
    QWidget* buildSummaryScreen();
    void applyTheme();
    void applyLanguage(Lang lang);
    void resetBuffers();
    void renderSummary(const SessionSummary& s);

    QString t(const char* key) const { return trKey(lang_, key); }

    SpectraWorker* worker_ = nullptr;
    BaselineEngine engine_;
    Lang lang_ = Lang::EN;
    bool dark_ = true;
    bool sessionActive_ = false;
    bool privacyView_ = false;
    int64_t sessionStartMs_ = 0;

    // Live buffers
    std::vector<double> chestBuf_;
    std::vector<double> abdBuf_;
    std::vector<double> pulseWaveBuf_;
    std::vector<double> edaBuf_;
    std::vector<double> breathHist_;
    std::vector<double> pulseHist_;
    AnalysisSnapshot lastAnalysis_;
    SessionSummary lastSummary_;
    bool hasAnalysis_ = false;

    // Pacer state
    QString ritual_ = "4-4-6";
    QString ritualKind_ = "breathing";
    int ritualDur_ = 60;
    int pacerRemainingMs_ = 60000;
    int pacerPhaseIdx_ = 0;
    int pacerPhaseElapsedMs_ = 0;
    bool pacerRunning_ = false;
    QString pendingNudgeKind_ = "breathing";

    // Timers
    QTimer* clockTimer_ = nullptr;
    QTimer* pacerTimer_ = nullptr;

    // Root widgets
    QStackedWidget* stack_ = nullptr;
    QTabWidget* tabs_ = nullptr;

    // Topbar
    QLabel* sdkBadge_ = nullptr;
    QLabel* talkingPill_ = nullptr;
    QLabel* focusTimerLbl_ = nullptr;
    QPushButton* btnEn_ = nullptr;
    QPushButton* btnId_ = nullptr;
    QPushButton* btnTheme_ = nullptr;
    QPushButton* btnKill_ = nullptr;
    QLabel* disclaimerLbl_ = nullptr;
    QWidget* errorBar_ = nullptr;
    QLabel* errorText_ = nullptr;
    QPushButton* btnDismissErr_ = nullptr;

    // Consent
    QLabel* consentEyebrow_ = nullptr;
    QLabel* consentTitle_ = nullptr;
    QLabel* consentSub_ = nullptr;
    QCheckBox* chkConsent_ = nullptr;
    QPushButton* btnStart_ = nullptr;
    QLabel* apiStatusLbl_ = nullptr;
    QComboBox* camCombo_ = nullptr;
    QComboBox* initSensCombo_ = nullptr;
    QCheckBox* chkFace_ = nullptr;
    QCheckBox* chkEda_ = nullptr;
    QCheckBox* chkTelemetry_ = nullptr;

    // Studio status + validation + nudge
    QLabel* comfortPill_ = nullptr;
    QProgressBar* calBar_ = nullptr;
    QLabel* sessionClock_ = nullptr;
    QLabel* valHint_ = nullptr;
    QLabel* fpsLbl_ = nullptr;
    QWidget* nudgeBar_ = nullptr;
    QLabel* nudgeTitle_ = nullptr;
    QLabel* nudgeReason_ = nullptr;
    QPushButton* btnNudgeStart_ = nullptr;
    QPushButton* btnNudgeLater_ = nullptr;

    // Overview
    ComfortGaugeWidget* gauge_ = nullptr;
    QLabel* baselineLbl_ = nullptr;
    QLabel* resetsLbl_ = nullptr;
    QLabel* breathVal_ = nullptr;
    QLabel* breathDelta_ = nullptr;
    QLabel* pulseVal_ = nullptr;
    QLabel* pulseDelta_ = nullptr;
    QLabel* hrvVal_ = nullptr;
    QLabel* blinkVal_ = nullptr;
    QLabel* blinkSub_ = nullptr;
    WaveformWidget* respWave_ = nullptr;
    WaveformWidget* pulseWave_ = nullptr;
    QLabel* abdBadge_ = nullptr;
    QLabel* prqBadge_ = nullptr;
    PreviewWidget* preview_ = nullptr;
    QPushButton* btnPrivacy_ = nullptr;

    // Signals Lab
    QLabel* labRmssd_ = nullptr;
    QLabel* labSdnn_ = nullptr;
    QLabel* labMeanNn_ = nullptr;
    QLabel* labBaevsky_ = nullptr;
    QLabel* labPrq_ = nullptr;
    QLabel* labAbd_ = nullptr;
    BalanceBarWidget* balanceBar_ = nullptr;
    QLabel* edaVal_ = nullptr;
    WaveformWidget* edaWave_ = nullptr;
    QLabel* exprLabels_[5] = {};
    QProgressBar* exprBars_[5] = {};
    WaveformWidget* breathSpark_ = nullptr;
    WaveformWidget* pulseSpark_ = nullptr;

    // Reset Pacer
    BreathOrbWidget* orb_ = nullptr;
    QComboBox* ritualCombo_ = nullptr;
    QLabel* pacerBreathLbl_ = nullptr;
    QLabel* pacerPulseLbl_ = nullptr;
    QLabel* pacerRemLbl_ = nullptr;
    QLabel* pacerResultLbl_ = nullptr;
    QPushButton* btnPacerStart_ = nullptr;
    QPushButton* btnPacerDone_ = nullptr;

    // Settings & Log
    QComboBox* setSensCombo_ = nullptr;
    QSlider* sldBreath_ = nullptr;
    QLabel* lblBreathT_ = nullptr;
    QSlider* sldPulse_ = nullptr;
    QLabel* lblPulseT_ = nullptr;
    QSlider* sldFocus_ = nullptr;
    QLabel* lblFocusT_ = nullptr;
    QCheckBox* chkEyeGuard_ = nullptr;
    QCheckBox* chkMeetingSafe_ = nullptr;
    QPlainTextEdit* eventLog_ = nullptr;
    QLabel* settingsMsg_ = nullptr;

    // Summary
    QLabel* sumEyebrow_ = nullptr;
    QLabel* sumTitle_ = nullptr;
    QLabel* sumSub_ = nullptr;
    QLabel* sumValues_[6] = {};
    QLabel* sumKeys_[6] = {};
    QLabel* exportMsg_ = nullptr;
    QPushButton* btnWipe_ = nullptr;
};

} // namespace fp
