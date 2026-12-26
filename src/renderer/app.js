/**
 * FocusPulse — Accessible Renderer Controller
 * Communicates strictly through context-isolated window.focusPulse IPC bridge.
 */

const api = window.focusPulse;

const screens = {
  consent: document.getElementById('screenConsent'),
  dashboard: document.getElementById('screenDashboard'),
  pacer: document.getElementById('screenPacer'),
  summary: document.getElementById('screenSummary'),
};

const el = {
  sdkBadge: document.getElementById('sdkBadge'),
  btnAudio: document.getElementById('btnAudio'),
  btnMotion: document.getElementById('btnMotion'),
  btnTheme: document.getElementById('btnTheme'),
  btnKill: document.getElementById('btnKill'),
  errorBanner: document.getElementById('errorBanner'),
  errorText: document.getElementById('errorText'),
  btnDismissError: document.getElementById('btnDismissError'),

  cameraSelect: document.getElementById('cameraSelect'),
  chkTelemetry: document.getElementById('chkTelemetry'),
  chkConsent: document.getElementById('chkConsent'),
  btnStart: document.getElementById('btnStart'),
  apiKeyStatus: document.getElementById('apiKeyStatus'),

  comfortPill: document.getElementById('comfortPill'),
  sessionClock: document.getElementById('sessionClock'),
  calibrationWrap: document.getElementById('calibrationWrap'),
  calibrationFill: document.getElementById('calibrationFill'),
  calibrationLabel: document.getElementById('calibrationLabel'),
  btnPrivacyView: document.getElementById('btnPrivacyView'),
  btnOpenPacer: document.getElementById('btnOpenPacer'),
  nudgeBanner: document.getElementById('nudgeBanner'),
  nudgeReason: document.getElementById('nudgeReason'),
  btnNudgePacer: document.getElementById('btnNudgePacer'),
  btnDismissNudge: document.getElementById('btnDismissNudge'),
  valDot: document.getElementById('valDot'),
  validationText: document.getElementById('validationText'),

  previewCanvas: document.getElementById('previewCanvas'),
  framingGuide: document.getElementById('framingGuide'),
  privacyOverlay: document.getElementById('privacyOverlay'),

  breathValue: document.getElementById('breathValue'),
  breathConf: document.getElementById('breathConf'),
  breathDelta: document.getElementById('breathDelta'),
  breathSpark: document.getElementById('breathSpark'),

  pulseValue: document.getElementById('pulseValue'),
  pulseConf: document.getElementById('pulseConf'),
  pulseDelta: document.getElementById('pulseDelta'),
  pulseSpark: document.getElementById('pulseSpark'),

  hrvValue: document.getElementById('hrvValue'),
  breaksCount: document.getElementById('breaksCount'),

  breathOrb: document.getElementById('breathOrb'),
  pacerPhase: document.getElementById('pacerPhase'),
  pacerCount: document.getElementById('pacerCount'),
  pacerLiveBreath: document.getElementById('pacerLiveBreath'),
  pacerLivePulse: document.getElementById('pacerLivePulse'),
  pacerTimer: document.getElementById('pacerTimer'),
  pacerResult: document.getElementById('pacerResult'),
  btnFinishPacer: document.getElementById('btnFinishPacer'),

  summaryGrid: document.getElementById('summaryGrid'),
  btnExport: document.getElementById('btnExport'),
  btnWipe: document.getElementById('btnWipe'),
  exportMsg: document.getElementById('exportMsg'),
};

const state = {
  screen: 'consent',
  sessionActive: false,
  sessionStartMs: null,
  clockTimer: null,
  audioEnabled: false,
  reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false,
  privacyView: false,
  pattern: [4, 4, 6],
  pacerTimerId: null,
  pacerRemainingSec: 60,
  latestBreath: null,
  latestPulse: null,
  breathSeries: [],
  pulseSeries: [],
};

const previewCtx = el.previewCanvas.getContext('2d');
let audioCtx = null;

function showScreen(name) {
  state.screen = name;
  Object.entries(screens).forEach(([k, node]) => node.classList.toggle('active', k === name));
  el.btnKill.classList.toggle('hidden', !state.sessionActive);
}

function showError(msg) {
  el.errorText.textContent = msg;
  el.errorBanner.classList.remove('hidden');
}

function chime(freq = 440, duration = 0.22) {
  if (!state.audioEnabled) return;
  try {
    audioCtx = audioCtx || new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {
    // Ignore audio errors on headless setups
  }
}

function drawSparkline(canvas, values, color) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (values.length < 2) return;

  const min = Math.min(...values) - 1;
  const max = Math.max(...values) + 1;
  const span = Math.max(1, max - min);

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  values.forEach((v, idx) => {
    const x = (idx / (values.length - 1)) * w;
    const y = h - 6 - ((v - min) / span) * (h - 12);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function renderVideoFrame(frame) {
  if (state.privacyView || state.screen !== 'dashboard') return;
  const { buffer, width, height, stride, pixelFormat } = frame;
  if (!buffer || !width || !height) return;

  if (el.previewCanvas.width !== width || el.previewCanvas.height !== height) {
    el.previewCanvas.width = width;
    el.previewCanvas.height = height;
  }

  const src = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const imgData = previewCtx.createImageData(width, height);
  const dst = imgData.data;

  // SmartSpectra PixelFormat: kRGB=0, kBGR=1, kRGBA=2, kBGRA=3
  const rowStride = stride || width * (pixelFormat === 2 || pixelFormat === 3 ? 4 : 3);
  if (pixelFormat === 2) {
    for (let y = 0; y < height; y++) {
      const sOff = y * rowStride;
      const dOff = y * width * 4;
      dst.set(src.subarray(sOff, sOff + width * 4), dOff);
    }
  } else if (pixelFormat === 3) {
    for (let y = 0; y < height; y++) {
      let s = y * rowStride;
      let d = y * width * 4;
      for (let x = 0; x < width; x++, s += 4, d += 4) {
        dst[d] = src[s + 2];
        dst[d + 1] = src[s + 1];
        dst[d + 2] = src[s];
        dst[d + 3] = 255;
      }
    }
  } else if (pixelFormat === 1) {
    for (let y = 0; y < height; y++) {
      let s = y * rowStride;
      let d = y * width * 4;
      for (let x = 0; x < width; x++, s += 3, d += 4) {
        dst[d] = src[s + 2];
        dst[d + 1] = src[s + 1];
        dst[d + 2] = src[s];
        dst[d + 3] = 255;
      }
    }
  } else {
    // Default kRGB (0)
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
  const sec = Math.floor((Date.now() - state.sessionStartMs) / 1000);
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  el.sessionClock.textContent = `${mm}:${ss}`;
}

function resetUiNumbers() {
  state.breathSeries = [];
  state.pulseSeries = [];
  state.latestBreath = null;
  state.latestPulse = null;
  el.breathValue.textContent = '—';
  el.pulseValue.textContent = '—';
  el.hrvValue.textContent = '—';
  el.breathConf.textContent = '—';
  el.pulseConf.textContent = '—';
  el.breathDelta.textContent = '';
  el.pulseDelta.textContent = '';
  el.breaksCount.textContent = '0 resets taken';
  el.calibrationFill.style.width = '0%';
  el.calibrationLabel.textContent = '0%';
  el.calibrationWrap.classList.remove('hidden');
  el.nudgeBanner.classList.add('hidden');
  previewCtx.clearRect(0, 0, el.previewCanvas.width, el.previewCanvas.height);
  drawSparkline(el.breathSpark, [], '#4ecdc4');
  drawSparkline(el.pulseSpark, [], '#ff8c6b');
}

function fmtDelta(val, unit) {
  if (val === null || val === undefined) return '';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)} ${unit} vs baseline`;
}

function handleMetrics({ sample, analysis }) {
  if (sample.breathingRpm !== null) {
    state.latestBreath = sample.breathingRpm;
    el.breathValue.textContent = sample.breathingRpm.toFixed(1);
    el.breathConf.textContent =
      sample.breathConfidence !== null ? `conf ${Math.round(sample.breathConfidence)}%` : sample.breathStable ? 'stable' : 'warming up';
    el.pacerLiveBreath.textContent = `${sample.breathingRpm.toFixed(1)} rpm`;
    state.breathSeries.push(sample.breathingRpm);
    if (state.breathSeries.length > 40) state.breathSeries.shift();
    drawSparkline(el.breathSpark, state.breathSeries, '#4ecdc4');
  }

  if (sample.pulseBpm !== null) {
    state.latestPulse = sample.pulseBpm;
    el.pulseValue.textContent = sample.pulseBpm.toFixed(0);
    el.pulseConf.textContent =
      sample.pulseConfidence !== null ? `conf ${Math.round(sample.pulseConfidence)}%` : sample.pulseStable ? 'stable' : 'warming up';
    el.pacerLivePulse.textContent = `${sample.pulseBpm.toFixed(0)} bpm`;
    state.pulseSeries.push(sample.pulseBpm);
    if (state.pulseSeries.length > 40) state.pulseSeries.shift();
    drawSparkline(el.pulseSpark, state.pulseSeries, '#ff8c6b');
  }

  if (sample.hrvMs !== null) {
    el.hrvValue.textContent = sample.hrvMs.toFixed(0);
  }

  el.breaksCount.textContent = `${analysis.breaksTaken} reset${analysis.breaksTaken === 1 ? '' : 's'} taken`;

  const labels = {
    calibrating: 'Calibrating baseline…',
    settled: 'Settled',
    engaged: 'Engaged',
    elevated: 'Elevated vs baseline',
  };
  el.comfortPill.className = `state-pill ${analysis.comfortState}`;
  el.comfortPill.textContent = labels[analysis.comfortState] || analysis.comfortState;

  if (!analysis.calibrated) {
    const pct = Math.round(analysis.calibrationProgress * 100);
    el.calibrationFill.style.width = `${pct}%`;
    el.calibrationLabel.textContent = `${pct}%`;
    el.calibrationWrap.classList.remove('hidden');
  } else {
    el.calibrationWrap.classList.add('hidden');
    el.breathDelta.textContent = fmtDelta(analysis.breathDelta, 'rpm');
    el.pulseDelta.textContent = fmtDelta(analysis.pulseDelta, 'bpm');
  }

  if (analysis.shouldNudge && state.screen === 'dashboard') {
    el.nudgeReason.textContent = analysis.nudgeReason;
    el.nudgeBanner.classList.remove('hidden');
    chime(392, 0.35);
  }
}

async function openPacer() {
  if (!state.sessionActive) return;
  el.nudgeBanner.classList.add('hidden');
  el.pacerResult.classList.add('hidden');
  await api.startPacer();
  showScreen('pacer');

  state.pacerRemainingSec = 60;
  el.pacerTimer.textContent = '60s';

  const [inhale, hold, exhale] = state.pattern;
  const phases = [
    { name: 'Inhale', cls: 'inhale', dur: inhale, freq: 392 },
    { name: 'Hold', cls: 'hold', dur: hold, freq: 440 },
    { name: 'Exhale', cls: 'exhale', dur: exhale, freq: 329 },
  ];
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

    if (state.pacerRemainingSec <= 0) {
      finishPacer();
    }
  }, 1000);
}

async function finishPacer() {
  if (state.pacerTimerId) {
    clearInterval(state.pacerTimerId);
    state.pacerTimerId = null;
  }
  const delta = await api.completePacer();
  if (delta && (delta.breathChange !== null || delta.pulseChange !== null)) {
    const parts = [];
    if (delta.breathChange !== null) {
      parts.push(`Breathing: ${delta.beforeBreath} → ${delta.afterBreath} rpm (${delta.breathChange > 0 ? '+' : ''}${delta.breathChange})`);
    }
    if (delta.pulseChange !== null) {
      parts.push(`Pulse: ${delta.beforePulse} → ${delta.afterPulse} bpm (${delta.pulseChange > 0 ? '+' : ''}${delta.pulseChange})`);
    }
    el.pacerResult.textContent = `Reset complete (${delta.durationSec}s) · ${parts.join(' · ')}`;
    el.pacerResult.classList.remove('hidden');
  }
  setTimeout(() => {
    if (state.screen === 'pacer' && state.sessionActive) showScreen('dashboard');
  }, el.pacerResult.classList.contains('hidden') ? 0 : 2400);
}

function renderSummary(summary) {
  const mm = Math.floor((summary.durationSec || 0) / 60);
  const ss = (summary.durationSec || 0) % 60;
  const boxes = [
    ['Duration', `${mm}m ${ss}s`],
    ['Resets Taken', String(summary.breaksTaken ?? 0)],
    ['Samples (in RAM)', String(summary.samplesRecorded ?? 0)],
    ['Baseline Breathing', summary.baselineBreath ? `${summary.baselineBreath} rpm` : '—'],
    ['Average Breathing', summary.avgBreath ? `${summary.avgBreath} rpm` : '—'],
    ['Baseline Pulse', summary.baselinePulse ? `${summary.baselinePulse} bpm` : '—'],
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

async function init() {
  if (state.reducedMotion) {
    document.body.classList.add('reduced-motion');
    el.btnMotion.setAttribute('aria-pressed', 'true');
  }

  const status = await api.getStatus();
  el.sdkBadge.textContent = `SmartSpectra v${status.sdkVersion}`;

  el.cameraSelect.innerHTML = '';
  if (status.cameras.length > 0) {
    status.cameras.forEach((cam, idx) => {
      const opt = document.createElement('option');
      opt.value = cam.id;
      opt.textContent = `${cam.name || `Camera ${idx + 1}`}`;
      el.cameraSelect.appendChild(opt);
    });
  } else {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Default system camera';
    el.cameraSelect.appendChild(opt);
  }

  el.apiKeyStatus.textContent = status.hasApiKey
    ? '✓ API key loaded from .env (kept in main process)'
    : '⚠ Missing PRESAGE_API_KEY in .env';

  // IPC listeners
  api.onMetrics(handleMetrics);
  api.onValidation(({ code, hint }) => {
    el.validationText.textContent = hint || `Status code ${code}`;
    el.valDot.className = code === 0 ? 'val-dot ok' : 'val-dot warn';
  });
  api.onFrame(renderVideoFrame);
  api.onError(({ message }) => showError(`SmartSpectra: ${message}`));

  // UI events
  el.chkConsent.addEventListener('change', () => {
    el.btnStart.disabled = !(el.chkConsent.checked && status.hasApiKey);
  });

  el.btnStart.addEventListener('click', async () => {
    el.btnStart.disabled = true;
    el.errorBanner.classList.add('hidden');
    resetUiNumbers();
    try {
      await api.startSession({
        cameraId: el.cameraSelect.value || null,
        enableTelemetry: el.chkTelemetry.checked,
        consentAccepted: el.chkConsent.checked,
      });
      state.sessionActive = true;
      state.sessionStartMs = Date.now();
      updateClock();
      state.clockTimer = setInterval(updateClock, 1000);
      showScreen('dashboard');
    } catch (err) {
      showError(err.message);
      el.btnStart.disabled = !el.chkConsent.checked;
    }
  });

  el.btnKill.addEventListener('click', stopAndShowSummary);
  el.btnDismissError.addEventListener('click', () => el.errorBanner.classList.add('hidden'));
  el.btnOpenPacer.addEventListener('click', openPacer);
  el.btnNudgePacer.addEventListener('click', openPacer);
  el.btnDismissNudge.addEventListener('click', () => el.nudgeBanner.classList.add('hidden'));
  el.btnFinishPacer.addEventListener('click', finishPacer);

  el.btnPrivacyView.addEventListener('click', async () => {
    state.privacyView = !state.privacyView;
    await api.setPreviewEnabled(!state.privacyView);
    el.privacyOverlay.classList.toggle('hidden', !state.privacyView);
    el.framingGuide.classList.toggle('hidden', state.privacyView);
    el.btnPrivacyView.setAttribute('aria-pressed', String(state.privacyView));
    el.btnPrivacyView.textContent = state.privacyView ? '👁 Show Preview' : '👁 Hide Preview';
  });

  el.btnAudio.addEventListener('click', () => {
    state.audioEnabled = !state.audioEnabled;
    el.btnAudio.setAttribute('aria-pressed', String(state.audioEnabled));
    el.btnAudio.innerHTML = `${state.audioEnabled ? '🔊' : '🔇'} <span class="btn-label">${state.audioEnabled ? 'Audio On' : 'Audio Off'}</span>`;
  });

  el.btnMotion.addEventListener('click', () => {
    state.reducedMotion = !state.reducedMotion;
    document.body.classList.toggle('reduced-motion', state.reducedMotion);
    el.btnMotion.setAttribute('aria-pressed', String(state.reducedMotion));
  });

  el.btnTheme.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    el.btnTheme.innerHTML = `${next === 'dark' ? '🌙' : '☀️'} <span class="btn-label">${next === 'dark' ? 'Dark' : 'Light'}</span>`;
  });

  document.querySelectorAll('[data-pattern]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-pattern]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.pattern = btn.dataset.pattern.split('-').map(Number);
    });
  });

  el.btnExport.addEventListener('click', async () => {
    const r = await api.exportSummary();
    el.exportMsg.textContent = r.saved ? `Saved locally to ${r.filePath}` : 'Export cancelled.';
  });

  el.btnWipe.addEventListener('click', async () => {
    await api.wipeSession();
    resetUiNumbers();
    el.chkConsent.checked = false;
    el.btnStart.disabled = true;
    showScreen('consent');
  });

  // Keyboard accessibility shortcuts
  window.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape' && state.sessionActive) {
      stopAndShowSummary();
    } else if ((evt.key === 'b' || evt.key === 'B') && state.screen === 'dashboard') {
      openPacer();
    }
  });
}

init();
