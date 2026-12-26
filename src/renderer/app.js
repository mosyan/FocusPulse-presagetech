/**
 * FocusPulse Studio v1.0 — Multi-Tab Accessible Renderer Controller
 * Communicates strictly via context-isolated window.focusPulse IPC bridge.
 */

import { MESSAGES, loadSavedLang, saveLang } from './i18n.js';

const api = window.focusPulse;

const stateLang = { current: loadSavedLang() };
function t(key) {
  return MESSAGES[stateLang.current]?.[key] ?? MESSAGES.en[key] ?? key;
}

function applyLanguage(lang) {
  stateLang.current = saveLang(lang);
  document.documentElement.lang = stateLang.current;
  document.title = t('pageTitle');

  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-html]').forEach((node) => {
    node.innerHTML = t(node.dataset.i18nHtml);
  });
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    const active = btn.dataset.lang === stateLang.current;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (el.btnAudio) {
    el.btnAudio.innerHTML = `${state.audioEnabled ? '🔊' : '🔇'} <span class="btn-label">${state.audioEnabled ? t('audioOn') : t('audioOff')}</span>`;
  }
  if (el.btnTheme) {
    const isDark = document.documentElement.dataset.theme === 'dark';
    el.btnTheme.innerHTML = `${isDark ? '🌙' : '☀️'} <span class="btn-label">${isDark ? t('dark') : t('light')}</span>`;
  }
  if (el.btnPrivacyView) {
    el.btnPrivacyView.textContent = state.privacyView ? t('showPreview') : t('hidePreview');
  }
  if (el.apiKeyStatus && state.hasApiKey !== undefined) {
    el.apiKeyStatus.textContent = state.hasApiKey ? t('apiKeyOk') : t('apiKeyMissing');
  }
  if (el.comfortPill) {
    const map = {
      calibrating: t('stateCalibrating'),
      settled: t('stateSettled'),
      engaged: t('stateEngaged'),
      elevated: t('stateElevated'),
    };
    const key = Array.from(el.comfortPill.classList).find((c) => map[c]) || 'calibrating';
    el.comfortPill.textContent = map[key];
  }
  if (state.lastSummary) renderSummary(state.lastSummary);
  if (state.lastAnalysis) {
    renderEvents(state.lastAnalysis.events);
    el.breaksCount.textContent = `${state.lastAnalysis.breaksTaken} ${state.lastAnalysis.breaksTaken === 1 ? t('resetSingular') : t('resetPlural')}`;
    el.eyeRestsCount.textContent = `${state.lastAnalysis.eyeRestsTaken} ${state.lastAnalysis.eyeRestsTaken === 1 ? t('eyeRestSingular') : t('eyeRestPlural')}`;
    if (state.lastAnalysis.calibrated) {
      el.baselineSummary.textContent = `${t('baselinePrefix')}: ${state.lastAnalysis.baselineBreath ?? '—'} rpm · ${state.lastAnalysis.baselinePulse ? Math.round(state.lastAnalysis.baselinePulse) : '—'} bpm`;
      el.breathDelta.textContent =
        state.lastAnalysis.breathDelta !== null
          ? `${state.lastAnalysis.breathDelta > 0 ? '+' : ''}${state.lastAnalysis.breathDelta} rpm ${t('vsBaseline')}`
          : t('atBaseline');
      el.pulseDelta.textContent =
        state.lastAnalysis.pulseDelta !== null
          ? `${state.lastAnalysis.pulseDelta > 0 ? '+' : ''}${state.lastAnalysis.pulseDelta} bpm ${t('vsBaseline')}`
          : t('atBaseline');
    } else {
      el.baselineSummary.textContent = t('collectingBaseline');
    }
    if (state.lastAnalysis.blinkRatePerMin !== null) {
      el.blinkTotal.textContent = `${state.lastAnalysis.totalBlinks} ${t('blinksCounted')}`;
      el.blinkState.textContent =
        state.lastAnalysis.blinkRatePerMin < 7 && state.lastAnalysis.totalBlinks > 0 ? t('lowBlink') : t('comfortable');
    }
  }
}

const screens = {
  consent: document.getElementById('screenConsent'),
  studio: document.getElementById('screenStudio'),
  summary: document.getElementById('screenSummary'),
};

const el = {
  sdkBadge: document.getElementById('sdkBadge'),
  talkingPill: document.getElementById('talkingPill'),
  focusTimerPill: document.getElementById('focusTimerPill'),
  focusTimerText: document.getElementById('focusTimerText'),
  btnAudio: document.getElementById('btnAudio'),
  btnMotion: document.getElementById('btnMotion'),
  btnTheme: document.getElementById('btnTheme'),
  btnKill: document.getElementById('btnKill'),
  errorBanner: document.getElementById('errorBanner'),
  errorText: document.getElementById('errorText'),
  btnDismissError: document.getElementById('btnDismissError'),

  cameraSelect: document.getElementById('cameraSelect'),
  initSensitivity: document.getElementById('initSensitivity'),
  chkFace: document.getElementById('chkFace'),
  chkEda: document.getElementById('chkEda'),
  chkTelemetry: document.getElementById('chkTelemetry'),
  chkConsent: document.getElementById('chkConsent'),
  btnStart: document.getElementById('btnStart'),
  apiKeyStatus: document.getElementById('apiKeyStatus'),

  comfortPill: document.getElementById('comfortPill'),
  calibrationWrap: document.getElementById('calibrationWrap'),
  calibrationFill: document.getElementById('calibrationFill'),
  calibrationLabel: document.getElementById('calibrationLabel'),
  sessionClock: document.getElementById('sessionClock'),
  valDot: document.getElementById('valDot'),
  validationText: document.getElementById('validationText'),
  fpsChip: document.getElementById('fpsChip'),
  nudgeBanner: document.getElementById('nudgeBanner'),
  nudgeTitle: document.getElementById('nudgeTitle'),
  nudgeReason: document.getElementById('nudgeReason'),
  btnNudgeAction: document.getElementById('btnNudgeAction'),
  btnDismissNudge: document.getElementById('btnDismissNudge'),

  comfortRingFill: document.getElementById('comfortRingFill'),
  comfortScore: document.getElementById('comfortScore'),
  baselineSummary: document.getElementById('baselineSummary'),
  breaksCount: document.getElementById('breaksCount'),
  eyeRestsCount: document.getElementById('eyeRestsCount'),

  breathValue: document.getElementById('breathValue'),
  breathConf: document.getElementById('breathConf'),
  breathDelta: document.getElementById('breathDelta'),
  pulseValue: document.getElementById('pulseValue'),
  pulseConf: document.getElementById('pulseConf'),
  pulseDelta: document.getElementById('pulseDelta'),
  hrvValue: document.getElementById('hrvValue'),
  hrvConf: document.getElementById('hrvConf'),
  hrvSub: document.getElementById('hrvSub'),
  blinkValue: document.getElementById('blinkValue'),
  blinkState: document.getElementById('blinkState'),
  blinkTotal: document.getElementById('blinkTotal'),

  respWaveCanvas: document.getElementById('respWaveCanvas'),
  pulseWaveCanvas: document.getElementById('pulseWaveCanvas'),
  edaWaveCanvas: document.getElementById('edaWaveCanvas'),
  abdBalanceBadge: document.getElementById('abdBalanceBadge'),
  prqBadge: document.getElementById('prqBadge'),
  previewCanvas: document.getElementById('previewCanvas'),
  framingGuide: document.getElementById('framingGuide'),
  privacyOverlay: document.getElementById('privacyOverlay'),
  btnPrivacyView: document.getElementById('btnPrivacyView'),

  // Signals Lab
  hrvLabConf: document.getElementById('hrvLabConf'),
  labRmssd: document.getElementById('labRmssd'),
  labSdnn: document.getElementById('labSdnn'),
  labMeanNn: document.getElementById('labMeanNn'),
  labBaevsky: document.getElementById('labBaevsky'),
  labPrq: document.getElementById('labPrq'),
  labAbdShare: document.getElementById('labAbdShare'),
  abdBalanceFill: document.getElementById('abdBalanceFill'),
  edaStatus: document.getElementById('edaStatus'),
  edaValue: document.getElementById('edaValue'),
  exprStatus: document.getElementById('exprStatus'),
  exprBars: document.getElementById('exprBars'),
  breathSpark: document.getElementById('breathSpark'),
  pulseSpark: document.getElementById('pulseSpark'),

  // Pacer
  pacerTitle: document.getElementById('pacerTitle'),
  breathOrb: document.getElementById('breathOrb'),
  pacerPhase: document.getElementById('pacerPhase'),
  pacerCount: document.getElementById('pacerCount'),
  pacerLiveBreath: document.getElementById('pacerLiveBreath'),
  pacerLivePulse: document.getElementById('pacerLivePulse'),
  pacerTimer: document.getElementById('pacerTimer'),
  pacerResult: document.getElementById('pacerResult'),
  btnStartPacerRun: document.getElementById('btnStartPacerRun'),
  btnFinishPacer: document.getElementById('btnFinishPacer'),

  // Settings & Log
  setSensitivity: document.getElementById('setSensitivity'),
  setBreathDelta: document.getElementById('setBreathDelta'),
  lblBreathDelta: document.getElementById('lblBreathDelta'),
  setPulseDelta: document.getElementById('setPulseDelta'),
  lblPulseDelta: document.getElementById('lblPulseDelta'),
  setFocusMin: document.getElementById('setFocusMin'),
  lblFocusMin: document.getElementById('lblFocusMin'),
  setEyeGuard: document.getElementById('setEyeGuard'),
  setMeetingSafe: document.getElementById('setMeetingSafe'),
  btnExportJsonLive: document.getElementById('btnExportJsonLive'),
  btnExportCsvLive: document.getElementById('btnExportCsvLive'),
  settingsMsg: document.getElementById('settingsMsg'),
  eventLog: document.getElementById('eventLog'),

  // Summary
  summaryGrid: document.getElementById('summaryGrid'),
  btnExportJson: document.getElementById('btnExportJson'),
  btnExportCsv: document.getElementById('btnExportCsv'),
  btnWipe: document.getElementById('btnWipe'),
  exportMsg: document.getElementById('exportMsg'),
};

const state = {
  screen: 'consent',
  activeTab: 'overview',
  sessionActive: false,
  sessionStartMs: null,
  focusBlockMin: 25,
  clockTimer: null,
  audioEnabled: false,
  reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false,
  privacyView: false,
  pendingNudgeKind: 'breathing',
  hasApiKey: undefined,
  lastAnalysis: null,
  lastSummary: null,

  ritual: '4-4-6',
  ritualDur: 60,
  ritualKind: 'breathing',
  pacerTimerId: null,
  pacerRemainingSec: 60,

  breathSeries: [],
  pulseSeries: [],
  chestBuf: [],
  abdBuf: [],
  pulseWaveBuf: [],
  edaBuf: [],
};

const previewCtx = el.previewCanvas.getContext('2d');
let audioCtx = null;

function showScreen(name) {
  state.screen = name;
  Object.entries(screens).forEach(([k, node]) => node.classList.toggle('active', k === name));
  el.btnKill.classList.toggle('hidden', !state.sessionActive);
  el.focusTimerPill.classList.toggle('hidden', !state.sessionActive);
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
}

function showError(msg) {
  el.errorText.textContent = msg;
  el.errorBanner.classList.remove('hidden');
}

function chime(freq = 440, duration = 0.24) {
  if (!state.audioEnabled) return;
  try {
    audioCtx = audioCtx || new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.055, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {
    // Ignore audio errors
  }
}

function appendBuf(buf, values, max = 90) {
  for (const v of values) {
    buf.push(v);
    if (buf.length > max) buf.shift();
  }
}

function drawMultiWave(canvas, seriesList) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle horizontal grid
  ctx.strokeStyle = 'rgba(148, 179, 209, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  const all = seriesList.flatMap((s) => s.values);
  if (all.length < 2) return;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = Math.max(0.001, max - min);

  for (const s of seriesList) {
    if (s.values.length < 2) continue;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width || 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    s.values.forEach((v, i) => {
      const x = (i / (s.values.length - 1)) * w;
      const y = h - 10 - ((v - min) / span) * (h - 20);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

function renderVideoFrame(frame) {
  if (state.privacyView || state.screen !== 'studio' || state.activeTab !== 'overview') return;
  const { buffer, width, height, stride, pixelFormat } = frame;
  if (!buffer || !width || !height) return;

  if (el.previewCanvas.width !== width || el.previewCanvas.height !== height) {
    el.previewCanvas.width = width;
    el.previewCanvas.height = height;
  }

  const src = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const imgData = previewCtx.createImageData(width, height);
  const dst = imgData.data;
  const rowStride = stride || width * (pixelFormat === 2 || pixelFormat === 3 ? 4 : 3);

  if (pixelFormat === 2) {
    for (let y = 0; y < height; y++) {
      dst.set(src.subarray(y * rowStride, y * rowStride + width * 4), y * width * 4);
    }
  } else if (pixelFormat === 3 || pixelFormat === 1) {
    const step = pixelFormat === 3 ? 4 : 3;
    for (let y = 0; y < height; y++) {
      let s = y * rowStride;
      let d = y * width * 4;
      for (let x = 0; x < width; x++, s += step, d += 4) {
        dst[d] = src[s + 2];
        dst[d + 1] = src[s + 1];
        dst[d + 2] = src[s];
        dst[d + 3] = 255;
      }
    }
  } else {
    for (let y = 0; y < height; y++) {
      let s = y * rowStride;
      let d = y * width * 4;
      for (let x = 0; x < width; x++, s += 3, d += 4) {
        dst[d] = src[s];
        dst[d + 1] = src[s + 1];
        dst[d + 2] = src[s + 2];
        dst[d + 3] = 255;
      }
    }
  }
  previewCtx.putImageData(imgData, 0, 0);
}

function updateClock() {
  if (!state.sessionStartMs) return;
  const elapsed = Math.floor((Date.now() - state.sessionStartMs) / 1000);
  el.sessionClock.textContent = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;

  const blockSec = state.focusBlockMin * 60;
  const rem = Math.max(0, blockSec - (elapsed % blockSec));
  el.focusTimerText.textContent = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
}

function renderEvents(events = []) {
  if (!events.length) {
    el.eventLog.innerHTML = `<p class="muted-note">${t('noEvents')}</p>`;
    return;
  }
  el.eventLog.innerHTML = events
    .slice()
    .reverse()
    .map((e) => {
      const t = new Date(e.timestamp).toLocaleTimeString([], { hour12: false });
      return `<div class="event-row"><span class="event-time">${t}</span><span>${e.message}</span></div>`;
    })
    .join('');
}

function renderExpressions(expressions) {
  if (!expressions || !Array.isArray(expressions.scores)) return;
  el.exprStatus.textContent = expressions.stable ? t('stable') : t('live');
  const top = expressions.scores.slice(0, 5);
  el.exprBars.innerHTML = top
    .map(
      (s) => `
      <div class="expr-row">
        <span>${s.label}</span>
        <div class="expr-track"><div style="width:${Math.min(100, s.confidence)}%"></div></div>
        <span>${Math.round(s.confidence)}%</span>
      </div>`
    )
    .join('');
}

function resetUi() {
  state.breathSeries = [];
  state.pulseSeries = [];
  state.chestBuf = [];
  state.abdBuf = [];
  state.pulseWaveBuf = [];
  state.edaBuf = [];

  ['breathValue', 'pulseValue', 'hrvValue', 'blinkValue', 'edaValue'].forEach((k) => {
    el[k].textContent = '—';
  });
  el.comfortScore.textContent = '—';
  el.comfortRingFill.style.strokeDashoffset = '314.16';
  el.baselineSummary.textContent = t('collectingBaseline');
  el.breathDelta.textContent = t('warmingUp');
  el.pulseDelta.textContent = t('warmingUp');
  el.blinkTotal.textContent = `0 ${t('blinksCounted')}`;
  el.breaksCount.textContent = `0 ${t('resetPlural')}`;
  el.eyeRestsCount.textContent = `0 ${t('eyeRestPlural')}`;
  el.nudgeBanner.classList.add('hidden');
  el.eventLog.innerHTML = `<p class="muted-note">${t('noEvents')}</p>`;
  el.exprBars.innerHTML = `<p class="muted-note">${t('exprWaiting')}</p>`;
  state.lastAnalysis = null;
  state.lastSummary = null;
  previewCtx.clearRect(0, 0, el.previewCanvas.width, el.previewCanvas.height);
  drawMultiWave(el.respWaveCanvas, []);
  drawMultiWave(el.pulseWaveCanvas, []);
  drawMultiWave(el.edaWaveCanvas, []);
  drawMultiWave(el.breathSpark, []);
  drawMultiWave(el.pulseSpark, []);
}

function handleMetrics({ sample, analysis }) {
  state.lastAnalysis = analysis;
  if (sample.fps) el.fpsChip.textContent = `${sample.fps} fps`;

  if (sample.breathingRpm !== null) {
    el.breathValue.textContent = sample.breathingRpm.toFixed(1);
    el.breathConf.textContent = sample.breathConfidence !== null ? `${Math.round(sample.breathConfidence)}%` : sample.breathStable ? t('stable') : t('live');
    el.pacerLiveBreath.textContent = `${sample.breathingRpm.toFixed(1)} rpm`;
    state.breathSeries.push(sample.breathingRpm);
    if (state.breathSeries.length > 40) state.breathSeries.shift();
    drawMultiWave(el.breathSpark, [{ values: state.breathSeries, color: '#45d3c8' }]);
  }

  if (sample.pulseBpm !== null) {
    el.pulseValue.textContent = sample.pulseBpm.toFixed(0);
    el.pulseConf.textContent = sample.pulseConfidence !== null ? `${Math.round(sample.pulseConfidence)}%` : sample.pulseStable ? t('stable') : t('live');
    el.pacerLivePulse.textContent = `${sample.pulseBpm.toFixed(0)} bpm`;
    state.pulseSeries.push(sample.pulseBpm);
    if (state.pulseSeries.length > 40) state.pulseSeries.shift();
    drawMultiWave(el.pulseSpark, [{ values: state.pulseSeries, color: '#ff8b6a' }]);
  }

  if (sample.hrv) {
    el.hrvValue.textContent = sample.hrv.rmssd !== null ? sample.hrv.rmssd.toFixed(0) : '—';
    el.hrvConf.textContent = sample.hrv.confidence !== null ? `${sample.hrv.confidence}%` : t('live');
    el.hrvLabConf.textContent = sample.hrv.stable ? t('stable') : t('warmingUp');
    el.labRmssd.textContent = sample.hrv.rmssd !== null ? `${sample.hrv.rmssd} ms` : '— ms';
    el.labSdnn.textContent = sample.hrv.sdnn !== null ? `${sample.hrv.sdnn} ms` : '— ms';
    el.labMeanNn.textContent = sample.hrv.meanNn !== null ? `${sample.hrv.meanNn} ms` : '— ms';
    el.labBaevsky.textContent = sample.hrv.baevsky !== null ? String(sample.hrv.baevsky) : '—';
  }

  if (sample.prq !== null) {
    el.prqBadge.textContent = `PRQ ${sample.prq}`;
    el.labPrq.textContent = String(sample.prq);
  }

  if (sample.chestWave?.length || sample.abdomenWave?.length) {
    appendBuf(state.chestBuf, sample.chestWave || [], 90);
    appendBuf(state.abdBuf, sample.abdomenWave || [], 90);
    drawMultiWave(el.respWaveCanvas, [
      { values: state.chestBuf, color: '#45d3c8', width: 2 },
      { values: state.abdBuf, color: '#7e97ff', width: 2 },
    ]);
  }
  if (sample.abdomenRatio !== null) {
    el.abdBalanceBadge.textContent = `${t('abdomenLabel')} ${sample.abdomenRatio}%`;
    el.labAbdShare.textContent = `${sample.abdomenRatio}%`;
    el.abdBalanceFill.style.left = `calc(${Math.min(96, Math.max(4, sample.abdomenRatio))}% - 3px)`;
  }

  if (sample.pulseWave?.length) {
    appendBuf(state.pulseWaveBuf, sample.pulseWave, 110);
    drawMultiWave(el.pulseWaveCanvas, [{ values: state.pulseWaveBuf, color: '#ff8b6a', width: 2.2 }]);
  }

  if (sample.edaValue !== null) {
    el.edaValue.textContent = sample.edaValue.toFixed(3);
    el.edaStatus.textContent = t('live');
    appendBuf(state.edaBuf, sample.edaWave?.length ? sample.edaWave : [sample.edaValue], 80);
    drawMultiWave(el.edaWaveCanvas, [{ values: state.edaBuf, color: '#52d69c', width: 2 }]);
  }

  if (sample.expressions) renderExpressions(sample.expressions);

  // Blink & Talking
  if (analysis.blinkRatePerMin !== null) {
    el.blinkValue.textContent = String(analysis.blinkRatePerMin);
    el.blinkTotal.textContent = `${analysis.totalBlinks} ${t('blinksCounted')}`;
    el.blinkState.textContent = analysis.blinkRatePerMin < 7 && analysis.totalBlinks > 0 ? t('lowBlink') : t('comfortable');
  }
  el.talkingPill.classList.toggle('hidden', !analysis.talkingActive);

  // Comfort Ring & Status
  const labels = {
    calibrating: t('stateCalibrating'),
    settled: t('stateSettled'),
    engaged: t('stateEngaged'),
    elevated: t('stateElevated'),
  };
  el.comfortPill.className = `state-pill ${analysis.comfortState}`;
  el.comfortPill.textContent = labels[analysis.comfortState] || analysis.comfortState;
  el.breaksCount.textContent = `${analysis.breaksTaken} ${analysis.breaksTaken === 1 ? t('resetSingular') : t('resetPlural')}`;
  el.eyeRestsCount.textContent = `${analysis.eyeRestsTaken} ${analysis.eyeRestsTaken === 1 ? t('eyeRestSingular') : t('eyeRestPlural')}`;

  if (!analysis.calibrated) {
    const pct = Math.round(analysis.calibrationProgress * 100);
    el.calibrationFill.style.width = `${pct}%`;
    el.calibrationLabel.textContent = `${pct}%`;
    el.calibrationWrap.classList.remove('hidden');
  } else {
    el.calibrationWrap.classList.add('hidden');
    el.comfortScore.textContent = String(analysis.comfortScore);
    const offset = 314.16 * (1 - analysis.comfortScore / 100);
    el.comfortRingFill.style.strokeDashoffset = String(offset);
    el.comfortRingFill.style.stroke =
      analysis.comfortState === 'elevated' ? 'var(--elevated)' : analysis.comfortState === 'engaged' ? 'var(--engaged)' : 'var(--calm)';

    el.baselineSummary.textContent = `${t('baselinePrefix')}: ${analysis.baselineBreath ?? '—'} rpm · ${analysis.baselinePulse ? Math.round(analysis.baselinePulse) : '—'} bpm`;
    el.breathDelta.textContent = analysis.breathDelta !== null ? `${analysis.breathDelta > 0 ? '+' : ''}${analysis.breathDelta} rpm ${t('vsBaseline')}` : t('atBaseline');
    el.pulseDelta.textContent = analysis.pulseDelta !== null ? `${analysis.pulseDelta > 0 ? '+' : ''}${analysis.pulseDelta} bpm ${t('vsBaseline')}` : t('atBaseline');
  }

  renderEvents(analysis.events);

  if (analysis.shouldNudge) {
    state.pendingNudgeKind = analysis.nudgeKind || 'breathing';
    el.nudgeTitle.textContent =
      state.pendingNudgeKind === 'eye-rest' ? t('nudgeTitleEye') : t('nudgeTitleBreathing');
    el.nudgeReason.textContent = analysis.nudgeReason;
    el.nudgeBanner.classList.remove('hidden');
    chime(392, 0.35);
  }
}

function getRitualPhases() {
  if (state.ritual === '20-20-20') {
    return [{ name: t('phaseLookAway'), cls: 'hold', dur: 20, freq: 392 }];
  }
  const nums = state.ritual.split('-').map(Number);
  if (nums.length === 4) {
    return [
      { name: t('phaseInhale'), cls: 'inhale', dur: nums[0], freq: 392 },
      { name: t('phaseHold'), cls: 'hold', dur: nums[1], freq: 440 },
      { name: t('phaseExhale'), cls: 'exhale', dur: nums[2], freq: 329 },
      { name: t('phaseHold'), cls: 'exhale', dur: nums[3], freq: 294 },
    ];
  }
  return [
    { name: t('phaseInhale'), cls: 'inhale', dur: nums[0], freq: 392 },
    { name: t('phaseHold'), cls: 'hold', dur: nums[1], freq: 440 },
    { name: t('phaseExhale'), cls: 'exhale', dur: nums[2], freq: 329 },
  ];
}

async function startPacerRun() {
  el.nudgeBanner.classList.add('hidden');
  el.pacerResult.classList.add('hidden');
  el.btnStartPacerRun.classList.add('hidden');
  el.btnFinishPacer.classList.remove('hidden');
  await api.startPacer(state.ritualKind);

  const phases = getRitualPhases();
  state.pacerRemainingSec = state.ritualDur;
  el.pacerTimer.textContent = `${state.pacerRemainingSec}s`;

  let pIdx = 0;
  let count = phases[0].dur;
  const paint = () => {
    const p = phases[pIdx];
    el.pacerPhase.textContent = p.name;
    el.pacerCount.textContent = String(count);
    el.breathOrb.className = `breath-orb ${p.cls}`;
    el.breathOrb.style.transitionDuration = `${p.dur}s`;
  };
  paint();
  chime(phases[0].freq, 0.28);

  if (state.pacerTimerId) clearInterval(state.pacerTimerId);
  state.pacerTimerId = setInterval(() => {
    state.pacerRemainingSec -= 1;
    el.pacerTimer.textContent = `${Math.max(0, state.pacerRemainingSec)}s`;
    count -= 1;
    if (count <= 0) {
      pIdx = (pIdx + 1) % phases.length;
      count = phases[pIdx].dur;
      chime(phases[pIdx].freq, 0.28);
    }
    paint();
    if (state.pacerRemainingSec <= 0) finishPacerRun();
  }, 1000);
}

async function finishPacerRun() {
  if (state.pacerTimerId) {
    clearInterval(state.pacerTimerId);
    state.pacerTimerId = null;
  }
  el.btnStartPacerRun.classList.remove('hidden');
  el.btnFinishPacer.classList.add('hidden');
  el.breathOrb.className = 'breath-orb';
  el.pacerPhase.textContent = t('pacerDone');
  el.pacerCount.textContent = '✓';

  const delta = await api.completePacer();
  if (delta) {
    const parts = [`${delta.kind === 'eye-rest' ? t('completedEyeRest') : t('completedBreathing')} (${delta.durationSec}s)`];
    if (delta.breathChange !== null) parts.push(`${t('breathingWord')}: ${delta.beforeBreath} → ${delta.afterBreath} rpm (${delta.breathChange > 0 ? '+' : ''}${delta.breathChange})`);
    if (delta.pulseChange !== null) parts.push(`${t('pulseWord')}: ${delta.beforePulse} → ${delta.afterPulse} bpm (${delta.pulseChange > 0 ? '+' : ''}${delta.pulseChange})`);
    el.pacerResult.textContent = parts.join(' · ');
    el.pacerResult.classList.remove('hidden');
  }
}

function renderSummary(s) {
  state.lastSummary = s;
  const mm = Math.floor((s.durationSec || 0) / 60);
  const ss = (s.durationSec || 0) % 60;
  const boxes = [
    [t('sumDuration'), `${mm}m ${ss}s`],
    [t('sumComfort'), s.comfortScore ? `${s.comfortScore}/100` : '—'],
    [t('sumResets'), `${s.breaksTaken ?? 0} / ${s.eyeRestsTaken ?? 0}`],
    [t('sumBaselineBreath'), s.baselineBreath ? `${s.baselineBreath} rpm` : '—'],
    [t('sumBaselinePulse'), s.baselinePulse ? `${s.baselinePulse} bpm` : '—'],
    [t('sumBlinks'), String(s.totalBlinks ?? 0)],
  ];
  el.summaryGrid.innerHTML = boxes
    .map(([k, v]) => `<div class="sum-box"><small>${k}</small><strong>${v}</strong></div>`)
    .join('');
  el.exportMsg.textContent = '';
}

async function stopAndShowSummary() {
  if (state.pacerTimerId) {
    clearInterval(state.pacerTimerId);
    state.pacerTimerId = null;
  }
  if (state.clockTimer) {
    clearInterval(state.clockTimer);
    state.clockTimer = null;
  }
  const res = await api.stopSession();
  state.sessionActive = false;
  renderSummary(res.summary || {});
  showScreen('summary');
}

function syncSettingsUi(cfg) {
  el.setSensitivity.value = cfg.sensitivity;
  el.setBreathDelta.value = String(cfg.driftBreathDeltaRpm);
  el.lblBreathDelta.textContent = String(cfg.driftBreathDeltaRpm);
  el.setPulseDelta.value = String(cfg.driftPulseDeltaBpm);
  el.lblPulseDelta.textContent = String(cfg.driftPulseDeltaBpm);
  el.setFocusMin.value = String(cfg.focusBlockMinutes);
  el.lblFocusMin.textContent = String(cfg.focusBlockMinutes);
  el.setEyeGuard.checked = Boolean(cfg.eyeStrainEnabled);
  el.setMeetingSafe.checked = Boolean(cfg.meetingSafe);
  state.focusBlockMin = cfg.focusBlockMinutes;
}

async function handleExport(format, targetMsg) {
  const r = await api.exportSummary(format);
  targetMsg.textContent = r.saved ? `${t('savedLocally')} ${r.filePath}` : t('exportCancelled');
}

async function init() {
  applyLanguage(stateLang.current);

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyLanguage(btn.dataset.lang));
  });

  if (state.reducedMotion) {
    document.body.classList.add('reduced-motion');
    el.btnMotion.setAttribute('aria-pressed', 'true');
  }

  const status = await api.getStatus();
  state.hasApiKey = status.hasApiKey;
  el.sdkBadge.textContent = `SmartSpectra v${status.sdkVersion}`;
  if (status.settings) syncSettingsUi(status.settings);

  el.cameraSelect.innerHTML = '';
  if (status.cameras.length > 0) {
    status.cameras.forEach((cam, idx) => {
      const opt = document.createElement('option');
      opt.value = cam.id;
      opt.textContent = cam.name || `Camera ${idx + 1}`;
      el.cameraSelect.appendChild(opt);
    });
  } else {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = t('defaultCamera');
    el.cameraSelect.appendChild(opt);
  }

  el.apiKeyStatus.textContent = status.hasApiKey ? t('apiKeyOk') : t('apiKeyMissing');

  api.onMetrics(handleMetrics);
  api.onValidation(({ code, hint, fps }) => {
    el.validationText.textContent = hint || `${t('statusCode')} ${code}`;
    el.valDot.className = code === 0 ? 'val-dot ok' : 'val-dot warn';
    if (fps) el.fpsChip.textContent = `${fps} fps`;
  });
  api.onFrame(renderVideoFrame);
  api.onError(({ message }) => showError(`SmartSpectra: ${message}`));

  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Consent & Start
  el.chkConsent.addEventListener('change', () => {
    el.btnStart.disabled = !(el.chkConsent.checked && status.hasApiKey);
  });

  el.btnStart.addEventListener('click', async () => {
    el.btnStart.disabled = true;
    el.errorBanner.classList.add('hidden');
    resetUi();
    try {
      await api.startSession({
        cameraId: el.cameraSelect.value || null,
        enableTelemetry: el.chkTelemetry.checked,
        enableFace: el.chkFace.checked,
        enableEda: el.chkEda.checked,
        consentAccepted: el.chkConsent.checked,
        settings: { sensitivity: el.initSensitivity.value },
      });
      syncSettingsUi(await api.getSettings());
      state.sessionActive = true;
      state.sessionStartMs = Date.now();
      updateClock();
      state.clockTimer = setInterval(updateClock, 1000);
      switchTab('overview');
      showScreen('studio');
    } catch (err) {
      showError(err.message);
      el.btnStart.disabled = !el.chkConsent.checked;
    }
  });

  // Nudge actions
  el.btnNudgeAction.addEventListener('click', () => {
    switchTab('pacer');
    const target = state.pendingNudgeKind === 'eye-rest' ? '20-20-20' : '4-4-6';
    const chip = document.querySelector(`[data-ritual="${target}"]`);
    if (chip) chip.click();
    startPacerRun();
  });
  el.btnDismissNudge.addEventListener('click', () => el.nudgeBanner.classList.add('hidden'));

  // Pacer controls
  document.querySelectorAll('[data-ritual]').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('[data-ritual]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.ritual = chip.dataset.ritual;
      state.ritualDur = Number(chip.dataset.dur);
      state.ritualKind = chip.dataset.kind;
      el.pacerTimer.textContent = `${state.ritualDur}s`;
    });
  });
  el.btnStartPacerRun.addEventListener('click', startPacerRun);
  el.btnFinishPacer.addEventListener('click', finishPacerRun);

  // Settings live sync
  el.setSensitivity.addEventListener('change', async () => {
    syncSettingsUi(await api.updateSettings({ sensitivity: el.setSensitivity.value }));
  });
  el.setBreathDelta.addEventListener('input', async () => {
    el.lblBreathDelta.textContent = el.setBreathDelta.value;
    await api.updateSettings({ driftBreathDeltaRpm: Number(el.setBreathDelta.value) });
  });
  el.setPulseDelta.addEventListener('input', async () => {
    el.lblPulseDelta.textContent = el.setPulseDelta.value;
    await api.updateSettings({ driftPulseDeltaBpm: Number(el.setPulseDelta.value) });
  });
  el.setFocusMin.addEventListener('input', async () => {
    el.lblFocusMin.textContent = el.setFocusMin.value;
    state.focusBlockMin = Number(el.setFocusMin.value);
    await api.updateSettings({ focusBlockMinutes: state.focusBlockMin });
  });
  el.setEyeGuard.addEventListener('change', async () => {
    await api.updateSettings({ eyeStrainEnabled: el.setEyeGuard.checked });
  });
  el.setMeetingSafe.addEventListener('change', async () => {
    await api.updateSettings({ meetingSafe: el.setMeetingSafe.checked });
  });

  // Preview, Accessibility, Kill, Exports
  el.btnPrivacyView.addEventListener('click', async () => {
    state.privacyView = !state.privacyView;
    await api.setPreviewEnabled(!state.privacyView);
    el.privacyOverlay.classList.toggle('hidden', !state.privacyView);
    el.framingGuide.classList.toggle('hidden', state.privacyView);
    el.btnPrivacyView.setAttribute('aria-pressed', String(state.privacyView));
    el.btnPrivacyView.textContent = state.privacyView ? t('showPreview') : t('hidePreview');
  });
  el.btnAudio.addEventListener('click', () => {
    state.audioEnabled = !state.audioEnabled;
    el.btnAudio.setAttribute('aria-pressed', String(state.audioEnabled));
    el.btnAudio.innerHTML = `${state.audioEnabled ? '🔊' : '🔇'} <span class="btn-label">${state.audioEnabled ? t('audioOn') : t('audioOff')}</span>`;
  });
  el.btnMotion.addEventListener('click', () => {
    state.reducedMotion = !state.reducedMotion;
    document.body.classList.toggle('reduced-motion', state.reducedMotion);
    el.btnMotion.setAttribute('aria-pressed', String(state.reducedMotion));
  });
  el.btnTheme.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    el.btnTheme.innerHTML = `${next === 'dark' ? '🌙' : '☀️'} <span class="btn-label">${next === 'dark' ? t('dark') : t('light')}</span>`;
  });

  el.btnKill.addEventListener('click', stopAndShowSummary);
  el.btnDismissError.addEventListener('click', () => el.errorBanner.classList.add('hidden'));
  el.btnExportJsonLive.addEventListener('click', () => handleExport('json', el.settingsMsg));
  el.btnExportCsvLive.addEventListener('click', () => handleExport('csv', el.settingsMsg));
  el.btnExportJson.addEventListener('click', () => handleExport('json', el.exportMsg));
  el.btnExportCsv.addEventListener('click', () => handleExport('csv', el.exportMsg));
  el.btnWipe.addEventListener('click', async () => {
    await api.wipeSession();
    resetUi();
    el.chkConsent.checked = false;
    el.btnStart.disabled = true;
    showScreen('consent');
  });

  window.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape' && state.sessionActive) {
      stopAndShowSummary();
    } else if ((evt.key === 'b' || evt.key === 'B') && state.sessionActive) {
      switchTab('pacer');
    }
  });
}

init();
