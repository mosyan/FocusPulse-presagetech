#include "main_window.hpp"

#include <QDateTime>
#include <QFile>
#include <QFileDialog>
#include <QGridLayout>
#include <QHBoxLayout>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QPixmap>
#include <QSettings>
#include <QShortcut>
#include <QTextStream>
#include <QVBoxLayout>
#include <algorithm>
#include <cmath>

namespace fp {

namespace {

void pushTrim(std::vector<double>& dst, const std::vector<double>& src, size_t maxN) {
    for (double v : src) dst.push_back(v);
    if (dst.size() > maxN) {
        dst.erase(dst.begin(), dst.begin() + static_cast<ptrdiff_t>(dst.size() - maxN));
    }
}

struct PhaseDef {
    const char* key;
    int sec;
    double targetScale;
};

std::vector<PhaseDef> ritualPhases(const QString& ritual) {
    if (ritual == "20-20-20") {
        return {{"lookAway", 20, 0.85}};
    }
    const auto parts = ritual.split('-');
    if (parts.size() == 4) {
        return {
            {"inhale", parts[0].toInt(), 0.96},
            {"hold", parts[1].toInt(), 0.96},
            {"exhale", parts[2].toInt(), 0.58},
            {"hold", parts[3].toInt(), 0.58},
        };
    }
    auto parseSec = [&](int idx, int fallback) {
        bool ok = false;
        int val = parts.value(idx).toInt(&ok);
        return (ok && val > 0) ? val : fallback;
    };
    return {
        {"inhale", parseSec(0, 4), 0.96},
        {"hold", parseSec(1, 4), 0.96},
        {"exhale", parseSec(2, 6), 0.58},
    };
}

} // namespace

MainWindow::MainWindow(const QString& apiKey, QWidget* parent) : QMainWindow(parent) {
    QSettings prefs("FocusPulse", "FocusPulseNative");
    lang_ = prefs.value("lang", "en").toString() == "id" ? Lang::ID : Lang::EN;

    worker_ = new SpectraWorker(apiKey, this);
    worker_->initApi();

    buildUi();
    applyTheme();
    applyLanguage(lang_);

    // Populate cameras
    const auto cams = worker_->listCameras();
    if (cams.isEmpty()) {
        camCombo_->addItem(t("defaultCam"), "");
    } else {
        for (const auto& c : cams) camCombo_->addItem(c.name, c.id);
    }

    apiStatusLbl_->setText(worker_->hasApiKey() ? t("apiOk") : t("apiMiss"));
    if (!worker_->isApiLoaded()) {
        errorText_->setText(QString("libsmartspectra_capi.so: %1").arg(worker_->apiLoadError()));
        errorBar_->show();
    }

    connect(worker_, &SpectraWorker::metricsReady, this, &MainWindow::onMetrics);
    connect(worker_, &SpectraWorker::validationReady, this, &MainWindow::onValidation);
    connect(worker_, &SpectraWorker::frameReady, this, &MainWindow::onFrame);
    connect(worker_, &SpectraWorker::errorOccurred, this, &MainWindow::onError);

    clockTimer_ = new QTimer(this);
    connect(clockTimer_, &QTimer::timeout, this, &MainWindow::onClockTick);

    pacerTimer_ = new QTimer(this);
    pacerTimer_->setInterval(50);
    connect(pacerTimer_, &QTimer::timeout, this, &MainWindow::onPacerTick);

    auto* scEsc = new QShortcut(QKeySequence(Qt::Key_Escape), this);
    connect(scEsc, &QShortcut::activated, this, [this]() {
        if (sessionActive_) onStopSession();
    });
    auto* scB = new QShortcut(QKeySequence(Qt::Key_B), this);
    connect(scB, &QShortcut::activated, this, [this]() {
        if (sessionActive_) tabs_->setCurrentIndex(2);
    });

    resize(1240, 820);
    setMinimumSize(960, 680);
}

MainWindow::~MainWindow() {
    if (clockTimer_) clockTimer_->stop();
    if (pacerTimer_) pacerTimer_->stop();
    if (worker_) worker_->stopSession();
}

void MainWindow::buildUi() {
    auto* central = new QWidget(this);
    auto* root = new QVBoxLayout(central);
    root->setContentsMargins(18, 12, 18, 14);
    root->setSpacing(10);

    // Topbar
    auto* top = new QHBoxLayout();
    auto* iconLbl = new QLabel(this);
    QPixmap pm(FOCUSPULSE_REPO_DIR "/assets/icon.png");
    if (!pm.isNull()) iconLbl->setPixmap(pm.scaled(32, 32, Qt::KeepAspectRatio, Qt::SmoothTransformation));
    top->addWidget(iconLbl);

    auto* brandLbl = new QLabel("FocusPulse", this);
    brandLbl->setObjectName("brandName");
    top->addWidget(brandLbl);

    sdkBadge_ = new QLabel("Native C++ / Qt6", this);
    sdkBadge_->setObjectName("pill");
    top->addWidget(sdkBadge_);

    talkingPill_ = new QLabel(this);
    talkingPill_->setObjectName("talkingPill");
    talkingPill_->hide();
    top->addWidget(talkingPill_);

    top->addStretch(1);

    focusTimerLbl_ = new QLabel("⏱ 25:00", this);
    focusTimerLbl_->setObjectName("pill");
    focusTimerLbl_->hide();
    top->addWidget(focusTimerLbl_);

    btnEn_ = new QPushButton("EN", this);
    btnId_ = new QPushButton("ID", this);
    btnEn_->setCheckable(true);
    btnId_->setCheckable(true);
    btnEn_->setFixedWidth(44);
    btnId_->setFixedWidth(44);
    btnEn_->setObjectName("langBtn");
    btnId_->setObjectName("langBtn");
    connect(btnEn_, &QPushButton::clicked, this, [this]() { applyLanguage(Lang::EN); });
    connect(btnId_, &QPushButton::clicked, this, [this]() { applyLanguage(Lang::ID); });
    top->addWidget(btnEn_);
    top->addWidget(btnId_);

    btnTheme_ = new QPushButton(this);
    connect(btnTheme_, &QPushButton::clicked, this, &MainWindow::onToggleTheme);
    top->addWidget(btnTheme_);

    btnKill_ = new QPushButton(this);
    btnKill_->setObjectName("killBtn");
    btnKill_->hide();
    connect(btnKill_, &QPushButton::clicked, this, &MainWindow::onStopSession);
    top->addWidget(btnKill_);
    root->addLayout(top);

    disclaimerLbl_ = new QLabel(this);
    disclaimerLbl_->setObjectName("disclaimer");
    disclaimerLbl_->setAlignment(Qt::AlignCenter);
    root->addWidget(disclaimerLbl_);

    // Error bar
    errorBar_ = new QWidget(this);
    errorBar_->setObjectName("errorBar");
    auto* errL = new QHBoxLayout(errorBar_);
    errL->setContentsMargins(12, 6, 12, 6);
    errorText_ = new QLabel(errorBar_);
    errorText_->setWordWrap(true);
    btnDismissErr_ = new QPushButton(errorBar_);
    connect(btnDismissErr_, &QPushButton::clicked, errorBar_, &QWidget::hide);
    errL->addWidget(errorText_, 1);
    errL->addWidget(btnDismissErr_);
    errorBar_->hide();
    root->addWidget(errorBar_);

    stack_ = new QStackedWidget(this);
    stack_->addWidget(buildConsentScreen());
    stack_->addWidget(buildStudioScreen());
    stack_->addWidget(buildSummaryScreen());
    root->addWidget(stack_, 1);

    setCentralWidget(central);
}

QWidget* MainWindow::buildConsentScreen() {
    auto* page = new QWidget(this);
    auto* layout = new QHBoxLayout(page);
    layout->setSpacing(16);

    auto* card = new QWidget(page);
    card->setObjectName("card");
    auto* cl = new QVBoxLayout(card);
    cl->setContentsMargins(24, 22, 24, 22);
    cl->setSpacing(12);

    consentEyebrow_ = new QLabel(card);
    consentEyebrow_->setObjectName("eyebrow");
    cl->addWidget(consentEyebrow_);

    consentTitle_ = new QLabel(card);
    consentTitle_->setObjectName("heroTitle");
    consentTitle_->setWordWrap(true);
    cl->addWidget(consentTitle_);

    consentSub_ = new QLabel(card);
    consentSub_->setObjectName("muted");
    consentSub_->setWordWrap(true);
    cl->addWidget(consentSub_);

    auto* pg = new QGridLayout();
    pg->setSpacing(10);
    const char* pKeys[4][2] = {{"priv1T", "priv1D"}, {"priv2T", "priv2D"}, {"priv3T", "priv3D"}, {"priv4T", "priv4D"}};
    for (int i = 0; i < 4; ++i) {
        auto* box = new QWidget(card);
        box->setObjectName("subCard");
        auto* bl = new QVBoxLayout(box);
        auto* tLbl = new QLabel(t(pKeys[i][0]), box);
        tLbl->setObjectName("boldLbl");
        tLbl->setProperty("i18nKey", pKeys[i][0]);
        auto* dLbl = new QLabel(t(pKeys[i][1]), box);
        dLbl->setObjectName("muted");
        dLbl->setWordWrap(true);
        dLbl->setProperty("i18nKey", pKeys[i][1]);
        bl->addWidget(tLbl);
        bl->addWidget(dLbl);
        pg->addWidget(box, i / 2, i % 2);
    }
    cl->addLayout(pg);

    chkConsent_ = new QCheckBox(card);
    chkConsent_->setObjectName("consentChk");
    connect(chkConsent_, &QCheckBox::toggled, this, [this](bool on) {
        btnStart_->setEnabled(on && worker_->hasApiKey() && worker_->isApiLoaded());
    });
    cl->addWidget(chkConsent_);

    auto* act = new QHBoxLayout();
    btnStart_ = new QPushButton(card);
    btnStart_->setObjectName("primaryBtn");
    btnStart_->setEnabled(false);
    connect(btnStart_, &QPushButton::clicked, this, &MainWindow::onStartSession);
    apiStatusLbl_ = new QLabel(card);
    apiStatusLbl_->setObjectName("muted");
    act->addWidget(btnStart_);
    act->addWidget(apiStatusLbl_);
    act->addStretch(1);
    cl->addLayout(act);
    cl->addStretch(1);

    // Sidebar config
    auto* side = new QWidget(page);
    side->setObjectName("card");
    side->setMaximumWidth(400);
    auto* sl = new QVBoxLayout(side);
    sl->setContentsMargins(20, 20, 20, 20);
    sl->setSpacing(10);

    auto* cfgT = new QLabel(t("cfgTitle"), side);
    cfgT->setObjectName("sectionTitle");
    cfgT->setProperty("i18nKey", "cfgTitle");
    sl->addWidget(cfgT);

    auto* camL = new QLabel(t("camLabel"), side);
    camL->setObjectName("muted");
    camL->setProperty("i18nKey", "camLabel");
    sl->addWidget(camL);
    camCombo_ = new QComboBox(side);
    sl->addWidget(camCombo_);

    auto* sensL = new QLabel(t("sensLabel"), side);
    sensL->setObjectName("muted");
    sensL->setProperty("i18nKey", "sensLabel");
    sl->addWidget(sensL);
    initSensCombo_ = new QComboBox(side);
    initSensCombo_->addItem("Gentle", "gentle");
    initSensCombo_->addItem("Balanced", "balanced");
    initSensCombo_->addItem("Active", "active");
    initSensCombo_->setCurrentIndex(1);
    sl->addWidget(initSensCombo_);

    auto* bCap = new QLabel(t("bundles"), side);
    bCap->setObjectName("eyebrow");
    bCap->setProperty("i18nKey", "bundles");
    sl->addWidget(bCap);

    auto* chkCore = new QCheckBox(t("bundleCore"), side);
    chkCore->setChecked(true);
    chkCore->setEnabled(false);
    chkCore->setProperty("i18nKey", "bundleCore");
    sl->addWidget(chkCore);

    chkFace_ = new QCheckBox(t("bundleFace"), side);
    chkFace_->setChecked(true);
    chkFace_->setProperty("i18nKey", "bundleFace");
    sl->addWidget(chkFace_);

    chkEda_ = new QCheckBox(t("bundleEda"), side);
    chkEda_->setChecked(true);
    chkEda_->setProperty("i18nKey", "bundleEda");
    sl->addWidget(chkEda_);

    chkTelemetry_ = new QCheckBox(t("telemetry"), side);
    chkTelemetry_->setChecked(false); // OFF by default
    chkTelemetry_->setProperty("i18nKey", "telemetry");
    sl->addWidget(chkTelemetry_);
    sl->addStretch(1);

    layout->addWidget(card, 3);
    layout->addWidget(side, 2);
    return page;
}

QWidget* MainWindow::buildStudioScreen() {
    auto* page = new QWidget(this);
    auto* layout = new QVBoxLayout(page);
    layout->setContentsMargins(0, 0, 0, 0);
    layout->setSpacing(8);

    // Status row
    auto* sRow = new QHBoxLayout();
    comfortPill_ = new QLabel(page);
    comfortPill_->setObjectName("statePill");
    calBar_ = new QProgressBar(page);
    calBar_->setRange(0, 100);
    calBar_->setMaximumWidth(140);
    sessionClock_ = new QLabel("00:00", page);
    sessionClock_->setObjectName("pill");
    valHint_ = new QLabel(page);
    valHint_->setObjectName("muted");
    fpsLbl_ = new QLabel("— fps", page);
    fpsLbl_->setObjectName("pill");

    sRow->addWidget(comfortPill_);
    sRow->addWidget(calBar_);
    sRow->addWidget(valHint_, 1);
    sRow->addWidget(fpsLbl_);
    sRow->addWidget(sessionClock_);
    layout->addLayout(sRow);

    // Nudge banner
    nudgeBar_ = new QWidget(page);
    nudgeBar_->setObjectName("nudgeBar");
    auto* nl = new QHBoxLayout(nudgeBar_);
    auto* ntWrap = new QVBoxLayout();
    nudgeTitle_ = new QLabel(nudgeBar_);
    nudgeTitle_->setObjectName("boldLbl");
    nudgeReason_ = new QLabel(nudgeBar_);
    nudgeReason_->setObjectName("muted");
    ntWrap->addWidget(nudgeTitle_);
    ntWrap->addWidget(nudgeReason_);
    btnNudgeStart_ = new QPushButton(nudgeBar_);
    btnNudgeStart_->setObjectName("primaryBtn");
    connect(btnNudgeStart_, &QPushButton::clicked, this, [this]() {
        tabs_->setCurrentIndex(2);
        ritualCombo_->setCurrentIndex(pendingNudgeKind_ == "eye-rest" ? 3 : 0);
        onStartPacer();
        nudgeBar_->hide();
    });
    btnNudgeLater_ = new QPushButton(nudgeBar_);
    connect(btnNudgeLater_, &QPushButton::clicked, nudgeBar_, &QWidget::hide);
    nl->addLayout(ntWrap, 1);
    nl->addWidget(btnNudgeStart_);
    nl->addWidget(btnNudgeLater_);
    nudgeBar_->hide();
    layout->addWidget(nudgeBar_);

    tabs_ = new QTabWidget(page);

    // --- Tab 1: Overview ---
    auto* tabOv = new QWidget(tabs_);
    auto* ovL = new QVBoxLayout(tabOv);
    auto* ovTop = new QHBoxLayout();

    auto* gCard = new QWidget(tabOv);
    gCard->setObjectName("card");
    auto* gl = new QHBoxLayout(gCard);
    gauge_ = new ComfortGaugeWidget(gCard);
    auto* gm = new QVBoxLayout();
    auto* bCap = new QLabel(t("baselineCap"), gCard);
    bCap->setObjectName("eyebrow");
    bCap->setProperty("i18nKey", "baselineCap");
    baselineLbl_ = new QLabel(t("collecting"), gCard);
    baselineLbl_->setWordWrap(true);
    resetsLbl_ = new QLabel("0 resets · 0 eye rests", gCard);
    resetsLbl_->setObjectName("muted");
    gm->addWidget(bCap);
    gm->addWidget(baselineLbl_);
    gm->addWidget(resetsLbl_);
    gm->addStretch(1);
    gl->addWidget(gauge_);
    gl->addLayout(gm, 1);
    ovTop->addWidget(gCard, 2);

    auto makeKpi = [&](const char* key, const QString& unit, QLabel*& valOut, QLabel*& subOut) {
        auto* k = new QWidget(tabOv);
        k->setObjectName("card");
        auto* kl = new QVBoxLayout(k);
        auto* h = new QLabel(t(key), k);
        h->setObjectName("muted");
        h->setProperty("i18nKey", key);
        valOut = new QLabel("— " + unit, k);
        valOut->setObjectName("kpiVal");
        subOut = new QLabel("—", k);
        subOut->setObjectName("muted");
        kl->addWidget(h);
        kl->addWidget(valOut);
        kl->addWidget(subOut);
        return k;
    };
    auto* kpiGrid = new QGridLayout();
    QLabel* dummyHrv = nullptr;
    kpiGrid->addWidget(makeKpi("breathRate", "rpm", breathVal_, breathDelta_), 0, 0);
    kpiGrid->addWidget(makeKpi("pulse", "bpm", pulseVal_, pulseDelta_), 0, 1);
    kpiGrid->addWidget(makeKpi("hrv", "ms", hrvVal_, dummyHrv), 1, 0);
    dummyHrv->setText("Autonomic balance");
    kpiGrid->addWidget(makeKpi("blinkRate", "/min", blinkVal_, blinkSub_), 1, 1);
    ovTop->addLayout(kpiGrid, 3);
    ovL->addLayout(ovTop);

    auto* ovBot = new QHBoxLayout();
    auto* wCol = new QVBoxLayout();

    auto* rwCard = new QWidget(tabOv);
    rwCard->setObjectName("card");
    auto* rwl = new QVBoxLayout(rwCard);
    auto* rwH = new QHBoxLayout();
    auto* rwT = new QLabel(t("respTrace"), rwCard);
    rwT->setProperty("i18nKey", "respTrace");
    abdBadge_ = new QLabel("—", rwCard);
    abdBadge_->setObjectName("pill");
    rwH->addWidget(rwT, 1);
    rwH->addWidget(abdBadge_);
    respWave_ = new WaveformWidget(rwCard);
    rwl->addLayout(rwH);
    rwl->addWidget(respWave_);
    wCol->addWidget(rwCard);

    auto* pwCard = new QWidget(tabOv);
    pwCard->setObjectName("card");
    auto* pwl = new QVBoxLayout(pwCard);
    auto* pwH = new QHBoxLayout();
    auto* pwT = new QLabel(t("pulseTrace"), pwCard);
    pwT->setProperty("i18nKey", "pulseTrace");
    prqBadge_ = new QLabel("PRQ —", pwCard);
    prqBadge_->setObjectName("pill");
    pwH->addWidget(pwT, 1);
    pwH->addWidget(prqBadge_);
    pulseWave_ = new WaveformWidget(pwCard);
    pwl->addLayout(pwH);
    pwl->addWidget(pulseWave_);
    wCol->addWidget(pwCard);
    ovBot->addLayout(wCol, 3);

    auto* pvCard = new QWidget(tabOv);
    pvCard->setObjectName("card");
    auto* pvl = new QVBoxLayout(pvCard);
    auto* pvH = new QHBoxLayout();
    auto* pvT = new QLabel(t("previewTitle"), pvCard);
    pvT->setProperty("i18nKey", "previewTitle");
    btnPrivacy_ = new QPushButton(t("hide"), pvCard);
    connect(btnPrivacy_, &QPushButton::clicked, this, &MainWindow::onTogglePrivacy);
    pvH->addWidget(pvT, 1);
    pvH->addWidget(btnPrivacy_);
    preview_ = new PreviewWidget(pvCard);
    pvl->addLayout(pvH);
    pvl->addWidget(preview_, 1);
    ovBot->addWidget(pvCard, 2);

    ovL->addLayout(ovBot, 1);
    tabs_->addTab(tabOv, t("tabOverview"));

    // --- Tab 2: Signals Lab ---
    auto* tabLab = new QWidget(tabs_);
    auto* lg = new QGridLayout(tabLab);

    auto* hrvCard = new QWidget(tabLab);
    hrvCard->setObjectName("card");
    auto* hl = new QVBoxLayout(hrvCard);
    auto* hTitle = new QLabel(t("hrvSuite"), hrvCard);
    hTitle->setObjectName("sectionTitle");
    hTitle->setProperty("i18nKey", "hrvSuite");
    hl->addWidget(hTitle);
    auto* hg = new QGridLayout();
    auto addStat = [&](const QString& lbl, QLabel*& out, int r, int c) {
        auto* box = new QWidget(hrvCard);
        box->setObjectName("subCard");
        auto* bl = new QVBoxLayout(box);
        auto* kl = new QLabel(lbl, box);
        kl->setObjectName("muted");
        out = new QLabel("—", box);
        out->setObjectName("boldLbl");
        bl->addWidget(kl);
        bl->addWidget(out);
        hg->addWidget(box, r, c);
    };
    addStat("RMSSD", labRmssd_, 0, 0);
    addStat("SDNN", labSdnn_, 0, 1);
    addStat("Mean NN", labMeanNn_, 0, 2);
    addStat("Baevsky", labBaevsky_, 1, 0);
    addStat("PRQ", labPrq_, 1, 1);
    addStat("Abdomen %", labAbd_, 1, 2);
    hl->addLayout(hg);
    auto* balLbls = new QHBoxLayout();
    auto* cLbl = new QLabel(t("chestLbl"), hrvCard);
    cLbl->setProperty("i18nKey", "chestLbl");
    auto* bLbl = new QLabel(t("bellyLbl"), hrvCard);
    bLbl->setProperty("i18nKey", "bellyLbl");
    balLbls->addWidget(cLbl);
    balLbls->addStretch(1);
    balLbls->addWidget(bLbl);
    hl->addLayout(balLbls);
    balanceBar_ = new BalanceBarWidget(hrvCard);
    hl->addWidget(balanceBar_);
    lg->addWidget(hrvCard, 0, 0);

    auto* edaCard = new QWidget(tabLab);
    edaCard->setObjectName("card");
    auto* el = new QVBoxLayout(edaCard);
    auto* eTitle = new QLabel(t("edaTitle"), edaCard);
    eTitle->setObjectName("sectionTitle");
    eTitle->setProperty("i18nKey", "edaTitle");
    edaVal_ = new QLabel("—", edaCard);
    edaVal_->setObjectName("kpiVal");
    edaWave_ = new WaveformWidget(edaCard);
    el->addWidget(eTitle);
    el->addWidget(edaVal_);
    el->addWidget(edaWave_, 1);
    lg->addWidget(edaCard, 0, 1);

    auto* exCard = new QWidget(tabLab);
    exCard->setObjectName("card");
    auto* exl = new QVBoxLayout(exCard);
    auto* exTitle = new QLabel(t("exprTitle"), exCard);
    exTitle->setObjectName("sectionTitle");
    exTitle->setProperty("i18nKey", "exprTitle");
    exl->addWidget(exTitle);
    for (int i = 0; i < 5; ++i) {
        auto* row = new QHBoxLayout();
        exprLabels_[i] = new QLabel("—", exCard);
        exprLabels_[i]->setFixedWidth(84);
        exprBars_[i] = new QProgressBar(exCard);
        exprBars_[i]->setRange(0, 100);
        exprBars_[i]->setValue(0);
        row->addWidget(exprLabels_[i]);
        row->addWidget(exprBars_[i], 1);
        exl->addLayout(row);
    }
    exl->addStretch(1);
    lg->addWidget(exCard, 1, 0);

    auto* histCard = new QWidget(tabLab);
    histCard->setObjectName("card");
    auto* hcl = new QVBoxLayout(histCard);
    auto* hiTitle = new QLabel(t("histTitle"), histCard);
    hiTitle->setObjectName("sectionTitle");
    hiTitle->setProperty("i18nKey", "histTitle");
    breathSpark_ = new WaveformWidget(histCard);
    pulseSpark_ = new WaveformWidget(histCard);
    hcl->addWidget(hiTitle);
    hcl->addWidget(breathSpark_, 1);
    hcl->addWidget(pulseSpark_, 1);
    lg->addWidget(histCard, 1, 1);
    tabs_->addTab(tabLab, t("tabSignals"));

    // --- Tab 3: Reset Pacer ---
    auto* tabPac = new QWidget(tabs_);
    auto* pl = new QVBoxLayout(tabPac);
    pl->setAlignment(Qt::AlignCenter);
    auto* pCard = new QWidget(tabPac);
    pCard->setObjectName("card");
    auto* pcl = new QVBoxLayout(pCard);
    pcl->setContentsMargins(28, 22, 28, 22);
    pcl->setSpacing(12);

    auto* ph = new QHBoxLayout();
    auto* pTitle = new QLabel(t("pacerTitle"), pCard);
    pTitle->setObjectName("heroTitle");
    pTitle->setProperty("i18nKey", "pacerTitle");
    ritualCombo_ = new QComboBox(pCard);
    ritualCombo_->addItem("4-4-6 Exhale (60s)", "4-4-6");
    ritualCombo_->addItem("4-7-8 Deep (60s)", "4-7-8");
    ritualCombo_->addItem("Box 4-4-4-4 (64s)", "4-4-4-4");
    ritualCombo_->addItem("20-20-20 Eyes (20s)", "20-20-20");
    connect(ritualCombo_, &QComboBox::currentIndexChanged, this, [this](int) {
        ritual_ = ritualCombo_->currentData().toString();
        ritualKind_ = (ritual_ == "20-20-20") ? "eye-rest" : "breathing";
        ritualDur_ = (ritual_ == "20-20-20") ? 20 : (ritual_ == "4-4-4-4" ? 64 : 60);
        pacerRemLbl_->setText(QString("%1s").arg(ritualDur_));
    });
    ph->addWidget(pTitle, 1);
    ph->addWidget(ritualCombo_);
    pcl->addLayout(ph);

    orb_ = new BreathOrbWidget(pCard);
    pcl->addWidget(orb_, 1, Qt::AlignCenter);

    auto* pStats = new QHBoxLayout();
    pacerBreathLbl_ = new QLabel("— rpm", pCard);
    pacerPulseLbl_ = new QLabel("— bpm", pCard);
    pacerRemLbl_ = new QLabel("60s", pCard);
    for (auto* w : {pacerBreathLbl_, pacerPulseLbl_, pacerRemLbl_}) {
        w->setObjectName("pill");
        pStats->addWidget(w, 1, Qt::AlignCenter);
    }
    pcl->addLayout(pStats);

    pacerResultLbl_ = new QLabel(pCard);
    pacerResultLbl_->setObjectName("subCard");
    pacerResultLbl_->setAlignment(Qt::AlignCenter);
    pacerResultLbl_->hide();
    pcl->addWidget(pacerResultLbl_);

    auto* pBtns = new QHBoxLayout();
    btnPacerStart_ = new QPushButton(t("startRitual"), pCard);
    btnPacerStart_->setObjectName("primaryBtn");
    btnPacerDone_ = new QPushButton(t("finishRitual"), pCard);
    btnPacerDone_->hide();
    connect(btnPacerStart_, &QPushButton::clicked, this, &MainWindow::onStartPacer);
    connect(btnPacerDone_, &QPushButton::clicked, this, &MainWindow::onFinishPacer);
    pBtns->addStretch(1);
    pBtns->addWidget(btnPacerStart_);
    pBtns->addWidget(btnPacerDone_);
    pBtns->addStretch(1);
    pcl->addLayout(pBtns);
    pl->addWidget(pCard);
    tabs_->addTab(tabPac, t("tabPacer"));

    // --- Tab 4: Settings & Log ---
    auto* tabSet = new QWidget(tabs_);
    auto* stg = new QHBoxLayout(tabSet);
    auto* sc = new QWidget(tabSet);
    sc->setObjectName("card");
    auto* scl = new QVBoxLayout(sc);
    auto* stTitle = new QLabel(t("settingsTitle"), sc);
    stTitle->setObjectName("sectionTitle");
    stTitle->setProperty("i18nKey", "settingsTitle");
    scl->addWidget(stTitle);

    setSensCombo_ = new QComboBox(sc);
    setSensCombo_->addItem("Gentle", "gentle");
    setSensCombo_->addItem("Balanced", "balanced");
    setSensCombo_->addItem("Active", "active");
    setSensCombo_->setCurrentIndex(1);
    connect(setSensCombo_, &QComboBox::currentIndexChanged, this, [this](int) {
        engine_.applyPreset(setSensCombo_->currentData().toString().toStdString());
        sldBreath_->setValue(static_cast<int>(engine_.settings().driftBreathDeltaRpm * 2));
        sldPulse_->setValue(static_cast<int>(engine_.settings().driftPulseDeltaBpm));
    });
    scl->addWidget(setSensCombo_);

    lblBreathT_ = new QLabel(sc);
    sldBreath_ = new QSlider(Qt::Horizontal, sc);
    sldBreath_->setRange(2, 12);
    sldBreath_->setValue(5);
    connect(sldBreath_, &QSlider::valueChanged, this, [this](int v) {
        double d = v / 2.0;
        lblBreathT_->setText(QString("%1: %2 rpm").arg(t("breathThresh")).arg(d));
        engine_.setThresholds(d, sldPulse_->value(), sldFocus_->value(), chkEyeGuard_->isChecked(), chkMeetingSafe_->isChecked());
    });
    scl->addWidget(lblBreathT_);
    scl->addWidget(sldBreath_);

    lblPulseT_ = new QLabel(sc);
    sldPulse_ = new QSlider(Qt::Horizontal, sc);
    sldPulse_->setRange(3, 20);
    sldPulse_->setValue(8);
    connect(sldPulse_, &QSlider::valueChanged, this, [this](int v) {
        lblPulseT_->setText(QString("%1: %2 bpm").arg(t("pulseThresh")).arg(v));
        engine_.setThresholds(sldBreath_->value() / 2.0, v, sldFocus_->value(), chkEyeGuard_->isChecked(), chkMeetingSafe_->isChecked());
    });
    scl->addWidget(lblPulseT_);
    scl->addWidget(sldPulse_);

    lblFocusT_ = new QLabel(sc);
    sldFocus_ = new QSlider(Qt::Horizontal, sc);
    sldFocus_->setRange(5, 60);
    sldFocus_->setValue(25);
    connect(sldFocus_, &QSlider::valueChanged, this, [this](int v) {
        lblFocusT_->setText(QString("%1: %2 min").arg(t("focusMin")).arg(v));
        engine_.setThresholds(sldBreath_->value() / 2.0, sldPulse_->value(), v, chkEyeGuard_->isChecked(), chkMeetingSafe_->isChecked());
    });
    scl->addWidget(lblFocusT_);
    scl->addWidget(sldFocus_);

    chkEyeGuard_ = new QCheckBox(t("eyeGuard"), sc);
    chkEyeGuard_->setChecked(true);
    chkEyeGuard_->setProperty("i18nKey", "eyeGuard");
    connect(chkEyeGuard_, &QCheckBox::toggled, this, [this](bool on) {
        engine_.setThresholds(sldBreath_->value() / 2.0, sldPulse_->value(), sldFocus_->value(), on, chkMeetingSafe_->isChecked());
    });
    chkMeetingSafe_ = new QCheckBox(t("meetingSafe"), sc);
    chkMeetingSafe_->setChecked(true);
    chkMeetingSafe_->setProperty("i18nKey", "meetingSafe");
    connect(chkMeetingSafe_, &QCheckBox::toggled, this, [this](bool on) {
        engine_.setThresholds(sldBreath_->value() / 2.0, sldPulse_->value(), sldFocus_->value(), chkEyeGuard_->isChecked(), on);
    });
    scl->addWidget(chkEyeGuard_);
    scl->addWidget(chkMeetingSafe_);

    auto* expRow = new QHBoxLayout();
    auto* bj = new QPushButton(t("exportJson"), sc);
    auto* bc = new QPushButton(t("exportCsv"), sc);
    bj->setProperty("i18nKey", "exportJson");
    bc->setProperty("i18nKey", "exportCsv");
    connect(bj, &QPushButton::clicked, this, [this]() { onExport(false); });
    connect(bc, &QPushButton::clicked, this, [this]() { onExport(true); });
    expRow->addWidget(bj);
    expRow->addWidget(bc);
    scl->addLayout(expRow);
    settingsMsg_ = new QLabel(sc);
    settingsMsg_->setObjectName("muted");
    scl->addWidget(settingsMsg_);
    scl->addStretch(1);
    stg->addWidget(sc, 1);

    auto* logCard = new QWidget(tabSet);
    logCard->setObjectName("card");
    auto* ll = new QVBoxLayout(logCard);
    auto* lTitle = new QLabel(t("timeline"), logCard);
    lTitle->setObjectName("sectionTitle");
    lTitle->setProperty("i18nKey", "timeline");
    eventLog_ = new QPlainTextEdit(logCard);
    eventLog_->setReadOnly(true);
    ll->addWidget(lTitle);
    ll->addWidget(eventLog_, 1);
    stg->addWidget(logCard, 1);
    tabs_->addTab(tabSet, t("tabSettings"));

    layout->addWidget(tabs_, 1);
    return page;
}

QWidget* MainWindow::buildSummaryScreen() {
    auto* page = new QWidget(this);
    auto* ol = new QVBoxLayout(page);
    ol->setAlignment(Qt::AlignCenter);

    auto* card = new QWidget(page);
    card->setObjectName("card");
    card->setMaximumWidth(780);
    auto* cl = new QVBoxLayout(card);
    cl->setContentsMargins(28, 24, 28, 24);
    cl->setSpacing(12);

    sumEyebrow_ = new QLabel(card);
    sumEyebrow_->setObjectName("eyebrow");
    sumTitle_ = new QLabel(card);
    sumTitle_->setObjectName("heroTitle");
    sumSub_ = new QLabel(card);
    sumSub_->setObjectName("muted");
    cl->addWidget(sumEyebrow_);
    cl->addWidget(sumTitle_);
    cl->addWidget(sumSub_);

    auto* grid = new QGridLayout();
    const char* sKeys[6] = {"sumDur", "sumComfort", "sumResets", "sumBaseB", "sumBaseP", "sumBlinks"};
    for (int i = 0; i < 6; ++i) {
        auto* box = new QWidget(card);
        box->setObjectName("subCard");
        auto* bl = new QVBoxLayout(box);
        sumKeys_[i] = new QLabel(t(sKeys[i]), box);
        sumKeys_[i]->setObjectName("muted");
        sumValues_[i] = new QLabel("—", box);
        sumValues_[i]->setObjectName("kpiVal");
        bl->addWidget(sumKeys_[i]);
        bl->addWidget(sumValues_[i]);
        grid->addWidget(box, i / 3, i % 3);
    }
    cl->addLayout(grid);

    auto* br = new QHBoxLayout();
    auto* bj = new QPushButton(t("exportJson"), card);
    auto* bc = new QPushButton(t("exportCsv"), card);
    btnWipe_ = new QPushButton(t("wipeBtn"), card);
    btnWipe_->setObjectName("primaryBtn");
    bj->setProperty("i18nKey", "exportJson");
    bc->setProperty("i18nKey", "exportCsv");
    connect(bj, &QPushButton::clicked, this, [this]() { onExport(false); });
    connect(bc, &QPushButton::clicked, this, [this]() { onExport(true); });
    connect(btnWipe_, &QPushButton::clicked, this, &MainWindow::onWipeSession);
    br->addStretch(1);
    br->addWidget(bj);
    br->addWidget(bc);
    br->addWidget(btnWipe_);
    br->addStretch(1);
    cl->addLayout(br);

    exportMsg_ = new QLabel(card);
    exportMsg_->setObjectName("muted");
    exportMsg_->setAlignment(Qt::AlignCenter);
    cl->addWidget(exportMsg_);

    ol->addWidget(card);
    return page;
}

void MainWindow::applyTheme() {
    if (dark_) {
        setStyleSheet(R"(
            QMainWindow, QWidget { background: #070b11; color: #edf4fa; font-family: "Inter", "Segoe UI", sans-serif; font-size: 13px; }
            #card { background: #111924; border: 1px solid rgba(148,179,209,0.16); border-radius: 14px; }
            #subCard { background: #182332; border: 1px solid rgba(148,179,209,0.14); border-radius: 10px; padding: 6px; }
            #brandName { font-size: 16px; font-weight: 700; }
            #heroTitle { font-size: 21px; font-weight: 700; }
            #sectionTitle { font-size: 14px; font-weight: 700; }
            #boldLbl { font-weight: 700; }
            #kpiVal { font-size: 22px; font-weight: 700; }
            #eyebrow { color: #45d3c8; font-size: 11px; font-weight: 700; letter-spacing: 1px; }
            #muted { color: #93a7be; font-size: 12px; }
            #disclaimer { background: #101824; color: #93a7be; border: 1px solid rgba(148,179,209,0.14); border-radius: 8px; padding: 5px; font-size: 11px; }
            #pill { background: #182332; border: 1px solid rgba(148,179,209,0.16); border-radius: 12px; padding: 3px 10px; font-size: 11px; color: #b7c9dc; }
            #statePill { background: rgba(69,211,200,0.18); border: 1px solid #45d3c8; color: #45d3c8; border-radius: 12px; padding: 4px 11px; font-weight: 700; font-size: 12px; }
            #talkingPill { background: rgba(245,196,81,0.16); border: 1px solid #f5c451; color: #f5c451; border-radius: 12px; padding: 3px 10px; font-size: 11px; font-weight: 600; }
            #errorBar { background: rgba(255,95,109,0.16); border: 1px solid #ff5f6d; border-radius: 10px; }
            #nudgeBar { background: rgba(69,211,200,0.12); border: 1px solid rgba(69,211,200,0.45); border-radius: 12px; padding: 6px; }
            QPushButton { background: #182332; color: #edf4fa; border: 1px solid rgba(148,179,209,0.22); border-radius: 9px; padding: 6px 12px; }
            QPushButton:hover { background: #223247; }
            QPushButton:disabled { color: #5b6d82; }
            #primaryBtn { background: #45d3c8; color: #05201e; border: none; font-weight: 700; padding: 9px 18px; }
            #primaryBtn:hover { background: #2bbab0; }
            #killBtn { background: rgba(255,95,109,0.18); color: #ff808b; border: 1px solid rgba(255,95,109,0.5); font-weight: 700; }
            #langBtn:checked { background: #45d3c8; color: #05201e; border: none; font-weight: 700; }
            QComboBox, QPlainTextEdit { background: #182332; color: #edf4fa; border: 1px solid rgba(148,179,209,0.2); border-radius: 8px; padding: 5px; }
            QProgressBar { background: #182332; border: 1px solid rgba(148,179,209,0.18); border-radius: 6px; text-align: center; height: 14px; }
            QProgressBar::chunk { background: qlineargradient(x1:0,y1:0,x2:1,y2:0,stop:0 #45d3c8,stop:1 #7e97ff); border-radius: 5px; }
            QTabWidget::pane { border: none; }
            QTabBar::tab { background: #111924; color: #93a7be; padding: 8px 16px; border-radius: 9px; margin-right: 6px; }
            QTabBar::tab:selected { background: #45d3c8; color: #05201e; font-weight: 700; }
        )");
    } else {
        setStyleSheet(R"(
            QMainWindow, QWidget { background: #f1f5f9; color: #102030; font-family: "Inter", "Segoe UI", sans-serif; font-size: 13px; }
            #card { background: #ffffff; border: 1px solid rgba(18,40,62,0.12); border-radius: 14px; }
            #subCard { background: #e9eff6; border: 1px solid rgba(18,40,62,0.10); border-radius: 10px; padding: 6px; }
            #brandName { font-size: 16px; font-weight: 700; }
            #heroTitle { font-size: 21px; font-weight: 700; }
            #sectionTitle { font-size: 14px; font-weight: 700; }
            #boldLbl { font-weight: 700; }
            #kpiVal { font-size: 22px; font-weight: 700; }
            #eyebrow { color: #0d8f86; font-size: 11px; font-weight: 700; letter-spacing: 1px; }
            #muted { color: #4e637a; font-size: 12px; }
            #disclaimer { background: #e9eff6; color: #4e637a; border-radius: 8px; padding: 5px; font-size: 11px; }
            #pill { background: #e9eff6; border: 1px solid rgba(18,40,62,0.14); border-radius: 12px; padding: 3px 10px; font-size: 11px; }
            #statePill { background: rgba(13,143,134,0.14); border: 1px solid #0d8f86; color: #0d8f86; border-radius: 12px; padding: 4px 11px; font-weight: 700; }
            QPushButton { background: #e9eff6; color: #102030; border: 1px solid rgba(18,40,62,0.18); border-radius: 9px; padding: 6px 12px; }
            #primaryBtn { background: #0d8f86; color: #ffffff; border: none; font-weight: 700; padding: 9px 18px; }
            #killBtn { background: rgba(198,40,57,0.14); color: #c62839; border: 1px solid #c62839; font-weight: 700; }
            #langBtn:checked { background: #0d8f86; color: #ffffff; border: none; font-weight: 700; }
            QComboBox, QPlainTextEdit { background: #ffffff; color: #102030; border: 1px solid rgba(18,40,62,0.18); border-radius: 8px; padding: 5px; }
            QTabBar::tab { background: #e9eff6; color: #4e637a; padding: 8px 16px; border-radius: 9px; margin-right: 6px; }
            QTabBar::tab:selected { background: #0d8f86; color: #ffffff; font-weight: 700; }
        )");
    }
}

void MainWindow::applyLanguage(Lang lang) {
    lang_ = lang;
    QSettings prefs("FocusPulse", "FocusPulseNative");
    prefs.setValue("lang", lang == Lang::ID ? "id" : "en");

    setWindowTitle(t("title"));
    btnEn_->setChecked(lang == Lang::EN);
    btnId_->setChecked(lang == Lang::ID);
    btnTheme_->setText(dark_ ? t("dark") : t("light"));
    btnKill_->setText(t("stopClear"));
    talkingPill_->setText(t("talking"));
    disclaimerLbl_->setText(t("disclaimer"));
    btnDismissErr_->setText(t("dismiss"));

    consentEyebrow_->setText(t("eyebrow"));
    consentTitle_->setText(t("consentTitle"));
    consentSub_->setText(t("consentSub"));
    chkConsent_->setText(t("consentChk"));
    btnStart_->setText(t("startBtn"));
    apiStatusLbl_->setText(worker_->hasApiKey() ? t("apiOk") : t("apiMiss"));

    tabs_->setTabText(0, t("tabOverview"));
    tabs_->setTabText(1, t("tabSignals"));
    tabs_->setTabText(2, t("tabPacer"));
    tabs_->setTabText(3, t("tabSettings"));

    btnNudgeStart_->setText(t("startReset"));
    btnNudgeLater_->setText(t("later"));
    btnPrivacy_->setText(privacyView_ ? t("show") : t("hide"));
    btnPacerStart_->setText(t("startRitual"));
    btnPacerDone_->setText(t("finishRitual"));
    lblBreathT_->setText(QString("%1: %2 rpm").arg(t("breathThresh")).arg(sldBreath_->value() / 2.0));
    lblPulseT_->setText(QString("%1: %2 bpm").arg(t("pulseThresh")).arg(sldPulse_->value()));
    lblFocusT_->setText(QString("%1: %2 min").arg(t("focusMin")).arg(sldFocus_->value()));

    sumEyebrow_->setText(t("sumEyebrow"));
    sumTitle_->setText(t("sumTitle"));
    sumSub_->setText(t("sumSub"));
    btnWipe_->setText(t("wipeBtn"));
    const char* sKeys[6] = {"sumDur", "sumComfort", "sumResets", "sumBaseB", "sumBaseP", "sumBlinks"};
    for (int i = 0; i < 6; ++i) sumKeys_[i]->setText(t(sKeys[i]));

    for (auto* w : findChildren<QLabel*>()) {
        const QVariant k = w->property("i18nKey");
        if (k.isValid()) w->setText(t(k.toString().toUtf8().constData()));
    }
    for (auto* w : findChildren<QCheckBox*>()) {
        const QVariant k = w->property("i18nKey");
        if (k.isValid()) w->setText(t(k.toString().toUtf8().constData()));
    }
    for (auto* w : findChildren<QPushButton*>()) {
        const QVariant k = w->property("i18nKey");
        if (k.isValid()) w->setText(t(k.toString().toUtf8().constData()));
    }

    if (!hasAnalysis_) {
        comfortPill_->setText(t("calibrating"));
        valHint_->setText(t("initHint"));
        baselineLbl_->setText(t("collecting"));
    }
    gauge_->setData(hasAnalysis_ && lastAnalysis_.calibrated, lastAnalysis_.comfortScore,
                    QString::fromStdString(lastAnalysis_.comfortState), t("comfort"));
    if (!pacerRunning_) orb_->setState(0.68, t("ready"), "●");
}

void MainWindow::resetBuffers() {
    chestBuf_.clear();
    abdBuf_.clear();
    pulseWaveBuf_.clear();
    edaBuf_.clear();
    breathHist_.clear();
    pulseHist_.clear();
    hasAnalysis_ = false;
    respWave_->clear();
    pulseWave_->clear();
    edaWave_->clear();
    breathSpark_->clear();
    pulseSpark_->clear();
    preview_->clear();
    eventLog_->setPlainText(t("noEvents"));
    nudgeBar_->hide();
    pacerResultLbl_->hide();
    calBar_->setValue(0);
    calBar_->show();
    gauge_->setData(false, 100, "calibrating", t("comfort"));
    baselineLbl_->setText(t("collecting"));
    breathVal_->setText("— rpm");
    pulseVal_->setText("— bpm");
    hrvVal_->setText("— ms");
    blinkVal_->setText("— /min");
    edaVal_->setText("—");
}

void MainWindow::onStartSession() {
    errorBar_->hide();
    engine_.reset();
    engine_.applyPreset(initSensCombo_->currentData().toString().toStdString());
    setSensCombo_->setCurrentIndex(initSensCombo_->currentIndex());
    resetBuffers();

    StartOptions opts;
    opts.cameraId = camCombo_->currentData().toString();
    opts.consentAccepted = chkConsent_->isChecked();
    opts.enableFace = chkFace_->isChecked();
    opts.enableEda = chkEda_->isChecked();
    opts.enableTelemetry = chkTelemetry_->isChecked();

    QString err;
    if (!worker_->startSession(opts, &err)) {
        errorText_->setText(err);
        errorBar_->show();
        return;
    }

    sessionActive_ = true;
    sessionStartMs_ = QDateTime::currentMSecsSinceEpoch();
    btnKill_->show();
    focusTimerLbl_->show();
    clockTimer_->start(1000);
    tabs_->setCurrentIndex(0);
    stack_->setCurrentIndex(1);
}

void MainWindow::onStopSession() {
    clockTimer_->stop();
    pacerTimer_->stop();
    pacerRunning_ = false;
    worker_->stopSession();
    sessionActive_ = false;
    btnKill_->hide();
    focusTimerLbl_->hide();
    talkingPill_->hide();
    lastSummary_ = engine_.summary();
    renderSummary(lastSummary_);
    stack_->setCurrentIndex(2);
}

void MainWindow::onWipeSession() {
    worker_->stopSession();
    engine_.reset();
    resetBuffers();
    chkConsent_->setChecked(false);
    btnStart_->setEnabled(false);
    exportMsg_->clear();
    stack_->setCurrentIndex(0);
}

void MainWindow::onMetrics(const MetricsSample& sample) {
    if (sample.fps > 0) fpsLbl_->setText(QString("%1 fps").arg(sample.fps));
    const auto a = engine_.ingest(sample);
    lastAnalysis_ = a;
    hasAnalysis_ = true;

    if (sample.breathingRpm) {
        breathVal_->setText(QString("%1 rpm").arg(*sample.breathingRpm, 0, 'f', 1));
        pacerBreathLbl_->setText(QString("%1 rpm").arg(*sample.breathingRpm, 0, 'f', 1));
        pushTrim(breathHist_, {*sample.breathingRpm}, 40);
        breathSpark_->setSeries({{breathHist_, QColor(69, 211, 200), 2.0}});
    }
    if (sample.pulseBpm) {
        pulseVal_->setText(QString("%1 bpm").arg(std::lround(*sample.pulseBpm)));
        pacerPulseLbl_->setText(QString("%1 bpm").arg(std::lround(*sample.pulseBpm)));
        pushTrim(pulseHist_, {*sample.pulseBpm}, 40);
        pulseSpark_->setSeries({{pulseHist_, QColor(255, 139, 106), 2.0}});
    }
    if (sample.hrv) {
        if (sample.hrv->rmssd) {
            hrvVal_->setText(QString("%1 ms").arg(std::lround(*sample.hrv->rmssd)));
            labRmssd_->setText(QString("%1 ms").arg(*sample.hrv->rmssd, 0, 'f', 1));
        }
        if (sample.hrv->sdnn) labSdnn_->setText(QString("%1 ms").arg(*sample.hrv->sdnn, 0, 'f', 1));
        if (sample.hrv->meanNn) labMeanNn_->setText(QString("%1 ms").arg(*sample.hrv->meanNn, 0, 'f', 1));
        if (sample.hrv->baevsky) labBaevsky_->setText(QString::number(*sample.hrv->baevsky, 'f', 1));
    }
    if (sample.prq) {
        prqBadge_->setText(QString("PRQ %1").arg(*sample.prq, 0, 'f', 2));
        labPrq_->setText(QString::number(*sample.prq, 'f', 2));
    }
    if (!sample.chestWave.empty() || !sample.abdomenWave.empty()) {
        pushTrim(chestBuf_, sample.chestWave, 90);
        pushTrim(abdBuf_, sample.abdomenWave, 90);
        respWave_->setSeries({
            {chestBuf_, QColor(69, 211, 200), 2.0},
            {abdBuf_, QColor(126, 151, 255), 2.0},
        });
    }
    if (sample.abdomenRatio) {
        abdBadge_->setText(QString("Abdomen %1%").arg(*sample.abdomenRatio));
        labAbd_->setText(QString("%1%").arg(*sample.abdomenRatio));
        balanceBar_->setRatio(*sample.abdomenRatio);
    }
    if (!sample.pulseWave.empty()) {
        pushTrim(pulseWaveBuf_, sample.pulseWave, 110);
        pulseWave_->setSeries({{pulseWaveBuf_, QColor(255, 139, 106), 2.2}});
    }
    if (sample.edaValue) {
        edaVal_->setText(QString::number(*sample.edaValue, 'f', 3));
        pushTrim(edaBuf_, sample.edaWave.empty() ? std::vector<double>{*sample.edaValue} : sample.edaWave, 80);
        edaWave_->setSeries({{edaBuf_, QColor(82, 214, 156), 2.0}});
    }
    if (sample.hasExpressions) {
        for (int i = 0; i < 5; ++i) {
            if (i < static_cast<int>(sample.expressions.size())) {
                exprLabels_[i]->setText(QString::fromStdString(sample.expressions[i].label));
                exprBars_[i]->setValue(std::clamp(static_cast<int>(std::lround(sample.expressions[i].confidence)), 0, 100));
            } else {
                exprLabels_[i]->setText("—");
                exprBars_[i]->setValue(0);
            }
        }
    }

    if (a.blinkRatePerMin) {
        blinkVal_->setText(QString("%1 /min").arg(*a.blinkRatePerMin));
        blinkSub_->setText(QString("%1 blinks").arg(a.totalBlinks));
    }
    talkingPill_->setVisible(a.talkingActive);
    resetsLbl_->setText(QString("%1 resets · %2 eye rests").arg(a.breaksTaken).arg(a.eyeRestsTaken));

    comfortPill_->setText(t(a.comfortState.c_str()));
    gauge_->setData(a.calibrated, a.comfortScore, QString::fromStdString(a.comfortState), t("comfort"));

    if (!a.calibrated) {
        calBar_->setValue(static_cast<int>(std::lround(a.calibrationProgress * 100)));
        calBar_->show();
    } else {
        calBar_->hide();
        baselineLbl_->setText(QString("Baseline: %1 rpm · %2 bpm")
                                  .arg(a.baselineBreath ? QString::number(*a.baselineBreath, 'f', 1) : "—")
                                  .arg(a.baselinePulse ? QString::number(std::lround(*a.baselinePulse)) : "—"));
        breathDelta_->setText(a.breathDelta ? QString("%1%2 rpm").arg(*a.breathDelta > 0 ? "+" : "").arg(*a.breathDelta, 0, 'f', 1) : t("atBase"));
        pulseDelta_->setText(a.pulseDelta ? QString("%1%2 bpm").arg(*a.pulseDelta > 0 ? "+" : "").arg(*a.pulseDelta, 0, 'f', 1) : t("atBase"));
    }

    if (!a.events.empty()) {
        QStringList lines;
        for (auto it = a.events.rbegin(); it != a.events.rend(); ++it) {
            QString ts = QDateTime::fromMSecsSinceEpoch(it->timestampMs).toString("HH:mm:ss");
            lines.append(QString("%1  %2").arg(ts, QString::fromStdString(it->message)));
        }
        eventLog_->setPlainText(lines.join("\n"));
    }

    if (a.shouldNudge) {
        pendingNudgeKind_ = QString::fromStdString(a.nudgeKind);
        nudgeTitle_->setText(pendingNudgeKind_ == "eye-rest" ? t("nudgeEye") : t("nudgeBreath"));
        nudgeReason_->setText(QString::fromStdString(a.nudgeReason));
        nudgeBar_->show();
    }
}

void MainWindow::onValidation(int code, const QString& hint, int fps) {
    valHint_->setText(hint.isEmpty() ? QString("Status %1").arg(code) : hint);
    if (fps > 0) fpsLbl_->setText(QString("%1 fps").arg(fps));
}

void MainWindow::onFrame(const QImage& frame) {
    if (!privacyView_ && tabs_->currentIndex() == 0) {
        preview_->setFrame(frame);
    }
}

void MainWindow::onError(int, const QString& message) {
    errorText_->setText(QString("SmartSpectra: %1").arg(message));
    errorBar_->show();
}

void MainWindow::onClockTick() {
    if (!sessionActive_) return;
    int sec = static_cast<int>((QDateTime::currentMSecsSinceEpoch() - sessionStartMs_) / 1000);
    sessionClock_->setText(QString("%1:%2").arg(sec / 60, 2, 10, QChar('0')).arg(sec % 60, 2, 10, QChar('0')));
    int blockSec = std::max(60, engine_.settings().focusBlockMinutes * 60);
    int rem = blockSec - (sec % blockSec);
    focusTimerLbl_->setText(QString("⏱ %1:%2").arg(rem / 60, 2, 10, QChar('0')).arg(rem % 60, 2, 10, QChar('0')));
}

void MainWindow::onStartPacer() {
    engine_.startPacer(QDateTime::currentMSecsSinceEpoch(), ritualKind_.toStdString());
    pacerRunning_ = true;
    pacerRemainingMs_ = ritualDur_ * 1000;
    pacerPhaseIdx_ = 0;
    pacerPhaseElapsedMs_ = 0;
    pacerResultLbl_->hide();
    btnPacerStart_->hide();
    btnPacerDone_->show();
    pacerTimer_->start();
}

void MainWindow::onPacerTick() {
    if (!pacerRunning_) return;
    const auto phases = ritualPhases(ritual_);
    pacerRemainingMs_ -= 50;
    pacerPhaseElapsedMs_ += 50;

    if (pacerPhaseIdx_ >= static_cast<int>(phases.size())) pacerPhaseIdx_ = 0;
    auto p = phases[pacerPhaseIdx_];
    int pDurMs = std::max(1000, p.sec * 1000);
    if (pacerPhaseElapsedMs_ >= pDurMs) {
        pacerPhaseElapsedMs_ = 0;
        pacerPhaseIdx_ = (pacerPhaseIdx_ + 1) % static_cast<int>(phases.size());
        p = phases[pacerPhaseIdx_];
        pDurMs = std::max(1000, p.sec * 1000);
    }

    const auto prev = phases[(pacerPhaseIdx_ + phases.size() - 1) % phases.size()];
    double frac = std::clamp(static_cast<double>(pacerPhaseElapsedMs_) / pDurMs, 0.0, 1.0);
    double smooth = 0.5 - 0.5 * std::cos(frac * M_PI);
    double scale = prev.targetScale + (p.targetScale - prev.targetScale) * smooth;
    int secLeft = std::max(1, static_cast<int>(std::ceil((pDurMs - pacerPhaseElapsedMs_) / 1000.0)));
    orb_->setState(scale, t(p.key), QString::number(secLeft));
    pacerRemLbl_->setText(QString("%1s").arg(std::max(0, pacerRemainingMs_ / 1000)));

    if (pacerRemainingMs_ <= 0) onFinishPacer();
}

void MainWindow::onFinishPacer() {
    pacerTimer_->stop();
    pacerRunning_ = false;
    btnPacerStart_->show();
    btnPacerDone_->hide();
    orb_->setState(0.68, t("done"), "✓");

    if (auto d = engine_.completePacer(QDateTime::currentMSecsSinceEpoch())) {
        QStringList parts;
        parts << QString("%1 (%2s)").arg(d->kind == "eye-rest" ? "Eye rest" : "Breathing reset").arg(d->durationSec);
        if (d->breathChange) parts << QString("Breathing: %1 -> %2 rpm (%3%4)").arg(*d->beforeBreath).arg(*d->afterBreath).arg(*d->breathChange > 0 ? "+" : "").arg(*d->breathChange);
        if (d->pulseChange) parts << QString("Pulse: %1 -> %2 bpm (%3%4)").arg(*d->beforePulse).arg(*d->afterPulse).arg(*d->pulseChange > 0 ? "+" : "").arg(*d->pulseChange);
        pacerResultLbl_->setText(parts.join(" · "));
        pacerResultLbl_->show();
    }
}

void MainWindow::onTogglePrivacy() {
    privacyView_ = !privacyView_;
    worker_->setPreviewEnabled(!privacyView_);
    preview_->setPrivacy(privacyView_, t("privacyOn"));
    btnPrivacy_->setText(privacyView_ ? t("show") : t("hide"));
}

void MainWindow::onToggleTheme() {
    dark_ = !dark_;
    applyTheme();
    btnTheme_->setText(dark_ ? t("dark") : t("light"));
}

void MainWindow::renderSummary(const SessionSummary& s) {
    sumValues_[0]->setText(QString("%1m %2s").arg(s.durationSec / 60).arg(s.durationSec % 60));
    sumValues_[1]->setText(s.calibrated ? QString("%1/100").arg(s.comfortScore) : "—");
    sumValues_[2]->setText(QString("%1 / %2").arg(s.breaksTaken).arg(s.eyeRestsTaken));
    sumValues_[3]->setText(s.baselineBreath ? QString("%1 rpm").arg(*s.baselineBreath, 0, 'f', 1) : "—");
    sumValues_[4]->setText(s.baselinePulse ? QString("%1 bpm").arg(std::lround(*s.baselinePulse)) : "—");
    sumValues_[5]->setText(QString::number(s.totalBlinks));
}

void MainWindow::onExport(bool csv) {
    const SessionSummary s = sessionActive_ ? engine_.summary() : lastSummary_;
    const QString ext = csv ? "csv" : "json";
    const QString defName = QString("focuspulse-session-%1.%2").arg(QDate::currentDate().toString(Qt::ISODate), ext);
    const QString path = QFileDialog::getSaveFileName(this, "Export Session", defName, QString("*.%1").arg(ext));
    QLabel* target = (stack_->currentIndex() == 2) ? exportMsg_ : settingsMsg_;
    if (path.isEmpty()) {
        target->setText(t("exportCancel"));
        return;
    }

    QFile f(path);
    if (!f.open(QIODevice::WriteOnly | QIODevice::Truncate | QIODevice::Text)) {
        target->setText(f.errorString());
        return;
    }

    if (csv) {
        QTextStream out(&f);
        out << "timestamp,kind,message\n";
        for (const auto& e : s.events) {
            QString ts = QDateTime::fromMSecsSinceEpoch(e.timestampMs).toString(Qt::ISODate);
            QString msg = QString::fromStdString(e.message).replace('"', "\"\"");
            out << ts << "," << QString::fromStdString(e.kind) << ",\"" << msg << "\"\n";
        }
    } else {
        QJsonObject obj;
        obj["durationSec"] = s.durationSec;
        obj["comfortScore"] = s.comfortScore;
        obj["breaksTaken"] = s.breaksTaken;
        obj["eyeRestsTaken"] = s.eyeRestsTaken;
        obj["totalBlinks"] = s.totalBlinks;
        if (s.baselineBreath) obj["baselineBreath"] = *s.baselineBreath;
        if (s.baselinePulse) obj["baselinePulse"] = *s.baselinePulse;
        QJsonArray arr;
        for (const auto& e : s.events) {
            QJsonObject eo;
            eo["timestamp"] = QString::number(e.timestampMs);
            eo["kind"] = QString::fromStdString(e.kind);
            eo["message"] = QString::fromStdString(e.message);
            arr.append(eo);
        }
        obj["events"] = arr;
        f.write(QJsonDocument(obj).toJson(QJsonDocument::Indented));
    }
    target->setText(QString("%1 %2").arg(t("savedTo"), path));
}

} // namespace fp
