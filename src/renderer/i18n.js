/**
 * FocusPulse — Lightweight Zero-Dependency i18n (EN / ID, default EN)
 *
 * Only stores the user's UI language preference in localStorage.
 * Never touches biometric readings or camera data.
 */

export const SUPPORTED_LANGS = ['en', 'id'];

export const MESSAGES = {
  en: {
    // Topbar & global
    pageTitle: 'FocusPulse — Calm Coding & Bio-Aware Studio',
    talkingPaused: '🎙 Speaking · nudges paused',
    audioOff: 'Audio Off',
    audioOn: 'Audio On',
    motion: 'Motion',
    dark: 'Dark',
    light: 'Light',
    stopAndClear: '■ Stop & Clear',
    disclaimer:
      'Everyday wellbeing, eye-comfort & breathing pacing only — not a medical device, diagnosis, or treatment.',
    dismiss: 'Dismiss',
    langTitle: 'Switch interface language (English / Bahasa Indonesia)',

    // Consent Screen
    consentEyebrow: 'PRESAGE SMARTSPECTRA · OPT-IN STUDIO',
    consentTitle: 'Your calm, bio-aware coding companion',
    consentSubtitle:
      'FocusPulse senses real-time breathing, pulse, HRV, and blink cues from your webcam to spot rising tension relative to your <strong>own</strong> baseline — without wearables, cloud video uploads, or invasive alarms.',
    privVideoTitle: 'On-device video only',
    privVideoDesc: 'Frames are never recorded, saved to disk, or sent to any AI/LLM service.',
    privRamTitle: 'RAM-only session state',
    privRamDesc: 'Derived metrics stay in memory and wipe instantly on Stop & Clear (<kbd>Esc</kbd>).',
    privEyeTitle: 'Smart Eye & Call Guards',
    privEyeDesc: 'Low-blink 20-20-20 reminders auto-pause when you\'re speaking in a meeting.',
    privPacerTitle: 'Adaptive Breathing Pacer',
    privPacerDesc: '4-4-6, 4-7-8 & Box breathing rituals with live Before vs. After deltas.',
    consentCheckbox:
      'I explicitly consent to live camera processing for everyday wellbeing and pacing awareness, and understand I can stop and clear session data at any time.',
    startSession: 'Start Focus Session',
    checkingSdk: 'Checking SDK status…',
    apiKeyOk: '✓ API key loaded securely in main process',
    apiKeyMissing: '⚠ Missing PRESAGE_API_KEY in .env',
    defaultCamera: 'Default system camera',

    // Consent Sidebar
    sessionConfig: 'Session Configuration',
    cameraDevice: 'Camera device',
    guardSensitivity: 'Guard sensitivity',
    sensGentle: 'Gentle (fewer nudges)',
    sensBalanced: 'Balanced (recommended)',
    sensActive: 'Active (quick feedback)',
    sensGentleShort: 'Gentle',
    sensBalancedShort: 'Balanced',
    sensActiveShort: 'Active',
    signalBundles: 'SIGNAL BUNDLES',
    bundleCore: '<strong>Core Vitals</strong> · Breathing, Pulse, Waves &amp; HRV',
    bundleFace: '<strong>Face &amp; Eye Care</strong> · Blink rate, Talking &amp; Expressions',
    bundleEda: '<strong>EDA Proxy</strong> · Autonomic trend (~35s warmup)',
    telemetryTitle: 'Optional SDK Telemetry',
    telemetryDesc: 'Off by default. Sends aggregate session/device diagnostics to Presage; never video or vitals.',

    // Studio Tabs & Status
    tabOverview: 'Overview',
    tabSignals: 'Signals Lab',
    tabPacer: 'Reset Pacer <kbd>B</kbd>',
    tabSettings: 'Settings &amp; Log',
    initializingPipeline: 'Initializing camera & SmartSpectra pipeline…',
    nudgeTitleBreathing: 'Gentle breathing reset suggestion',
    nudgeTitleEye: '20-20-20 eye-care nudge',
    startReset: 'Start Reset',
    later: 'Later',

    // Comfort States
    stateCalibrating: 'Calibrating…',
    stateSettled: 'Settled',
    stateEngaged: 'Engaged',
    stateElevated: 'Elevated',

    // Overview Tab
    comfortLabel: 'Comfort',
    personalBaseline: 'PERSONAL BASELINE',
    collectingBaseline: 'Collecting initial 30s baseline…',
    baselinePrefix: 'Baseline',
    warmingUp: 'Warming up',
    atBaseline: 'At baseline',
    vsBaseline: 'vs baseline',
    resetSingular: 'reset',
    resetPlural: 'resets',
    eyeRestSingular: 'eye rest',
    eyeRestPlural: 'eye rests',
    breathingRate: 'Breathing Rate',
    pulse: 'Pulse',
    hrvRmssd: 'HRV (RMSSD)',
    hrvSub: 'Autonomic balance',
    blinkRate: 'Blink Rate',
    eyeGuardTag: 'Eye guard',
    lowBlink: 'low blink',
    comfortable: 'comfortable',
    blinksCounted: 'blinks counted',
    stable: 'stable',
    live: 'live',
    waiting: 'waiting',
    dualRespTitle: 'Dual Respiratory Trace <small>(<i class="dot teal"></i>Chest · <i class="dot indigo"></i>Abdomen)</small>',
    balancePlaceholder: 'Balance —',
    abdomenLabel: 'Abdomen',
    arterialPulseTitle: 'Arterial Pulse Waveform <small>(PPG-like live trace)</small>',
    localPreviewTitle: 'Local Preview <small>(never saved)</small>',
    hidePreview: '👁 Hide',
    showPreview: '👁 Show',
    privacyActiveTitle: 'Privacy View active',
    privacyActiveDesc: 'No pixels sent to UI. Sensing continues locally.',

    // Signals Lab Tab
    hrvSuiteTitle: 'HRV & Cardio-Respiratory Suite',
    baevskyIndex: 'Baevsky Index',
    prqRatio: 'PRQ Ratio',
    abdomenShare: 'Abdomen Share',
    upperChest: 'Upper Chest',
    diaphragmatic: 'Diaphragmatic (Belly)',
    edaTitle: 'EDA Proxy Trace',
    edaWarmup: '~35s warmup',
    edaDesc: 'Autonomic arousal proxy (uncalibrated trend)',
    exprTitle: 'Facial Expression Signals',
    exprNeutral: 'Neutral cues',
    exprWaiting: 'Waiting for face & expression frames…',
    historyTitle: 'Breathing & Pulse History',
    last40: 'Last 40 samples',

    // Reset Pacer Tab
    pacerTitle: 'Guided Calm Reset',
    pacerSubtitle: 'Follow the orb rhythm — live vitals update continuously',
    ritual446: '4-4-6 Exhale',
    ritual478: '4-7-8 Deep',
    ritualBox: 'Box 4-4-4-4',
    ritualEyes: '20-20-20 Eyes',
    pacerReady: 'Ready',
    pacerDone: 'Done',
    phaseInhale: 'Inhale',
    phaseHold: 'Hold',
    phaseExhale: 'Exhale',
    phaseLookAway: 'Look 20 ft away',
    liveBreathing: 'Live Breathing',
    livePulse: 'Live Pulse',
    remaining: 'Remaining',
    startRitual: 'Start Ritual',
    finishRitual: 'Complete & Save Delta',
    completedEyeRest: 'Completed eye rest',
    completedBreathing: 'Completed breathing reset',
    breathingWord: 'Breathing',
    pulseWord: 'Pulse',

    // Settings & Log Tab
    guardSettingsTitle: 'Adaptive Guard Settings',
    sensitivityPreset: 'Sensitivity preset',
    breathDeltaLabel: 'Breathing shift threshold',
    pulseDeltaLabel: 'Pulse shift threshold',
    focusBlockLabel: 'Focus block timer',
    eyeGuardTitle: '20-20-20 Eye-Strain Guard',
    eyeGuardDesc: 'Nudge when blink rate dips below threshold.',
    meetingSafeTitle: 'Meeting-Safe Mode',
    meetingSafeDesc: 'Pause break nudges automatically while speaking.',
    exportJson: '⬇ Export JSON',
    exportCsvLog: '⬇ Export CSV Log',
    exportCsv: '⬇ Export CSV',
    timelineTitle: 'In-Memory Session Timeline',
    clearedOnWipe: 'Cleared on Wipe',
    noEvents: 'No events recorded yet.',
    savedLocally: 'Saved locally to',
    exportCancelled: 'Export cancelled.',

    // Summary Screen
    summaryEyebrow: 'ZERO-RETENTION SUMMARY',
    summaryTitle: 'Session Complete — Camera Stopped',
    summarySubtitle: 'Camera capture halted immediately. Nothing is stored on disk unless you export below.',
    wipeAndReturn: '🗑 Wipe Session & Return',
    sumDuration: 'Session Duration',
    sumComfort: 'Comfort Score',
    sumResets: 'Resets / Eye Rests',
    sumBaselineBreath: 'Baseline Breathing',
    sumBaselinePulse: 'Baseline Pulse',
    sumBlinks: 'Total Blinks',
    statusCode: 'Status code',
  },

  id: {
    // Topbar & global
    pageTitle: 'FocusPulse — Studio Fokus Tenang & Bio-Aware',
    talkingPaused: '🎙 Berbicara · pengingat dijeda',
    audioOff: 'Audio Mati',
    audioOn: 'Audio Aktif',
    motion: 'Gerak',
    dark: 'Gelap',
    light: 'Terang',
    stopAndClear: '■ Stop & Hapus',
    disclaimer:
      'Hanya untuk kenyamanan fokus, istirahat mata & latihan napas harian — bukan alat medis, diagnosis, atau pengobatan.',
    dismiss: 'Tutup',
    langTitle: 'Ganti bahasa antarmuka (English / Bahasa Indonesia)',

    // Consent Screen
    consentEyebrow: 'PRESAGE SMARTSPECTRA · STUDIO OPT-IN',
    consentTitle: 'Pendamping ngoding tenang & sadar-tubuh',
    consentSubtitle:
      'FocusPulse membaca napas, nadi, HRV, dan kedipan mata secara real-time dari webcam untuk mengenali ketegangan relatif terhadap baseline <strong>kamu sendiri</strong> — tanpa wearable, tanpa upload video, dan tanpa alarm mengganggu.',
    privVideoTitle: 'Video hanya di perangkat',
    privVideoDesc: 'Frame tidak pernah direkam, disimpan ke disk, atau dikirim ke layanan AI/LLM.',
    privRamTitle: 'Data sesi khusus RAM',
    privRamDesc: 'Metrik turunan hanya disimpan di memori dan langsung terhapus saat Stop & Hapus (<kbd>Esc</kbd>).',
    privEyeTitle: 'Penjaga Mata & Rapat Pintar',
    privEyeDesc: 'Pengingat 20-20-20 saat kedipan rendah otomatis dijeda ketika kamu bicara.',
    privPacerTitle: 'Pemandu Napas Adaptif',
    privPacerDesc: 'Ritual napas 4-4-6, 4-7-8 & Box lengkap dengan selisih Sebelum vs. Sesudah.',
    consentCheckbox:
      'Saya menyetujui pemrosesan kamera secara langsung untuk kenyamanan dan pengaturan ritme fokus harian, serta memahami saya dapat menghentikan dan menghapus data sesi kapan saja.',
    startSession: 'Mulai Sesi Fokus',
    checkingSdk: 'Memeriksa status SDK…',
    apiKeyOk: '✓ API key termuat aman di main process',
    apiKeyMissing: '⚠ PRESAGE_API_KEY belum ada di .env',
    defaultCamera: 'Kamera default sistem',

    // Consent Sidebar
    sessionConfig: 'Konfigurasi Sesi',
    cameraDevice: 'Perangkat kamera',
    guardSensitivity: 'Sensitivitas penjaga',
    sensGentle: 'Lembut (lebih jarang mengingatkan)',
    sensBalanced: 'Seimbang (disarankan)',
    sensActive: 'Aktif (umpan balik cepat)',
    sensGentleShort: 'Lembut',
    sensBalancedShort: 'Seimbang',
    sensActiveShort: 'Aktif',
    signalBundles: 'PAKET SINYAL',
    bundleCore: '<strong>Vital Inti</strong> · Napas, Nadi, Gelombang &amp; HRV',
    bundleFace: '<strong>Wajah &amp; Mata</strong> · Laju kedip, Bicara &amp; Ekspresi',
    bundleEda: '<strong>Proksi EDA</strong> · Tren otonom (~35 dtk pemanasan)',
    telemetryTitle: 'Telemetri SDK Opsional',
    telemetryDesc: 'Mati secara default. Hanya mengirim diagnostik agregat sesi/perangkat ke Presage; bukan video atau vital.',

    // Studio Tabs & Status
    tabOverview: 'Ringkasan',
    tabSignals: 'Lab Sinyal',
    tabPacer: 'Latihan Napas <kbd>B</kbd>',
    tabSettings: 'Pengaturan &amp; Log',
    initializingPipeline: 'Menyiapkan kamera & pipeline SmartSpectra…',
    nudgeTitleBreathing: 'Saran jeda napas tenang',
    nudgeTitleEye: 'Pengingat istirahat mata 20-20-20',
    startReset: 'Mulai Reset',
    later: 'Nanti',

    // Comfort States
    stateCalibrating: 'Kalibrasi…',
    stateSettled: 'Tenang',
    stateEngaged: 'Fokus Aktif',
    stateElevated: 'Meningkat',

    // Overview Tab
    comfortLabel: 'Nyaman',
    personalBaseline: 'BASELINE PRIBADI',
    collectingBaseline: 'Mengumpulkan baseline awal 30 dtk…',
    baselinePrefix: 'Baseline',
    warmingUp: 'Pemanasan',
    atBaseline: 'Sesuai baseline',
    vsBaseline: 'dr baseline',
    resetSingular: 'reset',
    resetPlural: 'reset',
    eyeRestSingular: 'istirahat mata',
    eyeRestPlural: 'istirahat mata',
    breathingRate: 'Laju Napas',
    pulse: 'Nadi',
    hrvRmssd: 'HRV (RMSSD)',
    hrvSub: 'Keseimbangan otonom',
    blinkRate: 'Laju Kedip',
    eyeGuardTag: 'Jaga mata',
    lowBlink: 'kedip rendah',
    comfortable: 'nyaman',
    blinksCounted: 'kedipan tercatat',
    stable: 'stabil',
    live: 'aktif',
    waiting: 'menunggu',
    dualRespTitle: 'Gelombang Napas Ganda <small>(<i class="dot teal"></i>Dada · <i class="dot indigo"></i>Perut)</small>',
    balancePlaceholder: 'Porsi —',
    abdomenLabel: 'Perut',
    arterialPulseTitle: 'Gelombang Nadi Arteri <small>(sinyal mirip PPG)</small>',
    localPreviewTitle: 'Pratinjau Lokal <small>(tidak disimpan)</small>',
    hidePreview: '👁 Sembunyi',
    showPreview: '👁 Tampil',
    privacyActiveTitle: 'Mode Privasi aktif',
    privacyActiveDesc: 'Tidak ada piksel dikirim ke UI. Deteksi tetap berjalan lokal.',

    // Signals Lab Tab
    hrvSuiteTitle: 'Paket HRV & Kardio-Respirasi',
    baevskyIndex: 'Indeks Baevsky',
    prqRatio: 'Rasio PRQ',
    abdomenShare: 'Porsi Perut',
    upperChest: 'Dada Atas',
    diaphragmatic: 'Diafragma (Perut)',
    edaTitle: 'Tren Proksi EDA',
    edaWarmup: '~35 dtk pemanasan',
    edaDesc: 'Proksi respons otonom (tren tanpa kalibrasi)',
    exprTitle: 'Sinyal Ekspresi Wajah',
    exprNeutral: 'Isyarat netral',
    exprWaiting: 'Menunggu frame wajah & ekspresi…',
    historyTitle: 'Riwayat Napas & Nadi',
    last40: '40 sampel terakhir',

    // Reset Pacer Tab
    pacerTitle: 'Reset Napas Terpandu',
    pacerSubtitle: 'Ikuti irama bola — nilai vital terus diperbarui langsung',
    ritual446: '4-4-6 Hembus',
    ritual478: '4-7-8 Dalam',
    ritualBox: 'Box 4-4-4-4',
    ritualEyes: '20-20-20 Mata',
    pacerReady: 'Siap',
    pacerDone: 'Selesai',
    phaseInhale: 'Tarik',
    phaseHold: 'Tahan',
    phaseExhale: 'Hembus',
    phaseLookAway: 'Lihat 6m jauh',
    liveBreathing: 'Napas Langsung',
    livePulse: 'Nadi Langsung',
    remaining: 'Sisa',
    startRitual: 'Mulai Ritual',
    finishRitual: 'Selesai & Simpan Selisih',
    completedEyeRest: 'Istirahat mata selesai',
    completedBreathing: 'Reset napas selesai',
    breathingWord: 'Napas',
    pulseWord: 'Nadi',

    // Settings & Log Tab
    guardSettingsTitle: 'Pengaturan Penjaga Adaptif',
    sensitivityPreset: 'Preset sensitivitas',
    breathDeltaLabel: 'Ambang perubahan napas',
    pulseDeltaLabel: 'Ambang perubahan nadi',
    focusBlockLabel: 'Timer blok fokus',
    eyeGuardTitle: 'Penjaga Mata 20-20-20',
    eyeGuardDesc: 'Ingatkan saat laju kedip turun di bawah ambang.',
    meetingSafeTitle: 'Mode Aman Rapat',
    meetingSafeDesc: 'Jeda pengingat otomatis saat kamu sedang bicara.',
    exportJson: '⬇ Ekspor JSON',
    exportCsvLog: '⬇ Ekspor Log CSV',
    exportCsv: '⬇ Ekspor CSV',
    timelineTitle: 'Linimasa Sesi (RAM)',
    clearedOnWipe: 'Terhapus saat Reset',
    noEvents: 'Belum ada aktivitas tercatat.',
    savedLocally: 'Tersimpan lokal di',
    exportCancelled: 'Ekspor dibatalkan.',

    // Summary Screen
    summaryEyebrow: 'RINGKASAN ZERO-RETENTION',
    summaryTitle: 'Sesi Selesai — Kamera Dimatikan',
    summarySubtitle: 'Pengambilan kamera langsung berhenti. Tidak ada yang disimpan ke disk kecuali kamu ekspor di bawah.',
    wipeAndReturn: '🗑 Hapus Sesi & Kembali',
    sumDuration: 'Durasi Sesi',
    sumComfort: 'Skor Nyaman',
    sumResets: 'Reset / Istirahat Mata',
    sumBaselineBreath: 'Baseline Napas',
    sumBaselinePulse: 'Baseline Nadi',
    sumBlinks: 'Total Kedipan',
    statusCode: 'Kode status',
  },
};

export function loadSavedLang() {
  try {
    const saved = localStorage.getItem('focuspulse_lang');
    return SUPPORTED_LANGS.includes(saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

export function saveLang(lang) {
  const safe = SUPPORTED_LANGS.includes(lang) ? lang : 'en';
  try {
    localStorage.setItem('focuspulse_lang', safe);
  } catch {
    // Ignore storage restriction
  }
  return safe;
}
