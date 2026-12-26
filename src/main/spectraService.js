/**
 * FocusPulse — Multi-Modal SmartSpectra SDK Service (Main Process Only)
 *
 * Extracts all authorized real-time signals from @smartspectra/node-sdk 3.5.0:
 *  - Breathing: rate (rpm), confidence, upperTrace (chest wave), lowerTrace (abdomen wave)
 *  - Cardio: pulseRate (bpm), confidence, arterialPressureTrace (PPG-like wave),
 *            HRV suite (rmssd, sdnn, meanNn, baevsky)
 *  - Face (optional bundle): blinking, talking, expression confidence scores
 *  - EDA Proxy (optional bundle, warms up after ~35s): eda.trace
 *
 * Security & Privacy:
 *  - PRESAGE_API_KEY never leaves the main process.
 *  - Consent checkbox must be explicitly true before camera opens.
 *  - SmartSpectra SDK telemetry defaults to FALSE (explicit opt-in only).
 *  - Zero video recording or disk writes; preview frames dropped if Privacy View ON.
 */

import { EventEmitter } from 'node:events';
import { execFileSync, spawn } from 'node:child_process';
import {
  SmartSpectraSDK,
  CameraSelection,
  ProcessingStatus,
  PixelFormat,
  breathingMetrics,
  cardioMetrics,
  faceMetrics,
  edaMetrics,
  decodeMetrics,
} from '@smartspectra/node-sdk';

/**
 * Probes Linux V4L2 camera formats to detect virtual cameras (such as Iriun
 * Webcam exposing only YU12) that SmartSpectra's native V4L2 reader rejects.
 * Returns { needsBridge, width, height, formats } or null if unavailable.
 */
function probeV4l2Camera(devicePath) {
  if (process.platform !== 'linux' || !devicePath || !devicePath.startsWith('/dev/')) {
    return null;
  }
  try {
    const fmtListOut = execFileSync('v4l2-ctl', ['-d', devicePath, '--list-formats'], {
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const formats = [];
    for (const m of fmtListOut.matchAll(/'([A-Z0-9 ]{4})'/g)) {
      const code = m[1].trim();
      if (code && !formats.includes(code)) formats.push(code);
    }
    const nativeCompatible = formats.some((f) => f === 'MJPG' || f === 'MJPEG' || f === 'YUYV');

    let width = 1280;
    let height = 720;
    try {
      const curOut = execFileSync('v4l2-ctl', ['-d', devicePath, '--get-fmt-video'], {
        encoding: 'utf8',
        timeout: 2000,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const wh = curOut.match(/Width\/Height\s*:\s*(\d+)\s*\/\s*(\d+)/);
      if (wh) {
        width = Number(wh[1]) || width;
        height = Number(wh[2]) || height;
      }
    } catch {
      // Keep default 1280x720 fallback
    }

    return {
      needsBridge: formats.length > 0 && !nativeCompatible,
      width,
      height,
      formats,
    };
  } catch {
    return null;
  }
}

function chooseBridgeSize(srcWidth, srcHeight) {
  const maxWidth = 640;
  if (!srcWidth || !srcHeight) return { width: 640, height: 360 };
  if (srcWidth <= maxWidth) {
    return {
      width: srcWidth & ~1 || 2,
      height: srcHeight & ~1 || 2,
    };
  }
  const width = maxWidth;
  const height = Math.max(2, Math.round((srcHeight * maxWidth) / srcWidth) & ~1);
  return { width, height };
}

const STATUS_NAMES = {
  [ProcessingStatus.kUninitialized]: 'uninitialized',
  [ProcessingStatus.kIdle]: 'idle',
  [ProcessingStatus.kStarting]: 'starting',
  [ProcessingStatus.kRunning]: 'running',
  [ProcessingStatus.kStopping]: 'stopping',
  [ProcessingStatus.kError]: 'error',
};

const EXPRESSION_NAMES = {
  1: 'Angry',
  2: 'Contempt',
  3: 'Disgust',
  4: 'Fear',
  5: 'Happy',
  6: 'Neutral',
  7: 'Sad',
  8: 'Surprise',
};

function latestMeasurement(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    if (!item || typeof item.value !== 'number' || !Number.isFinite(item.value)) continue;
    return {
      value: item.value,
      stable: Boolean(item.stable),
      confidence: typeof item.confidence === 'number' ? item.confidence : null,
    };
  }
  return null;
}

function latestHrv(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    if (!item) continue;
    if (
      typeof item.rmssd === 'number' ||
      typeof item.sdnn === 'number' ||
      typeof item.meanNn === 'number' ||
      typeof item.baevsky === 'number'
    ) {
      return {
        rmssd: typeof item.rmssd === 'number' && Number.isFinite(item.rmssd) ? Number(item.rmssd.toFixed(1)) : null,
        sdnn: typeof item.sdnn === 'number' && Number.isFinite(item.sdnn) ? Number(item.sdnn.toFixed(1)) : null,
        meanNn: typeof item.meanNn === 'number' && Number.isFinite(item.meanNn) ? Number(item.meanNn.toFixed(1)) : null,
        baevsky: typeof item.baevsky === 'number' && Number.isFinite(item.baevsky) ? Number(item.baevsky.toFixed(1)) : null,
        confidence: typeof item.confidence === 'number' ? Math.round(item.confidence) : null,
        stable: Boolean(item.stable),
      };
    }
  }
  return null;
}

function latestDetection(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const item = list[list.length - 1];
  if (!item || typeof item.detected !== 'boolean') return null;
  return { detected: item.detected, stable: Boolean(item.stable) };
}

function latestExpressions(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const item = list[list.length - 1];
  if (!item || !Array.isArray(item.scores)) return null;
  const scores = item.scores
    .map((s) => ({
      label: EXPRESSION_NAMES[s.type] || null,
      confidence: typeof s.confidence === 'number' ? Number(s.confidence.toFixed(1)) : 0,
    }))
    .filter((s) => s.label !== null)
    .sort((a, b) => b.confidence - a.confidence);
  return scores.length ? { stable: Boolean(item.stable), scores } : null;
}

function extractTraceSlice(list, maxPoints = 24) {
  if (!Array.isArray(list) || list.length === 0) return [];
  const start = Math.max(0, list.length - maxPoints);
  const out = [];
  for (let i = start; i < list.length; i++) {
    const v = list[i]?.value;
    if (typeof v === 'number' && Number.isFinite(v)) out.push(Number(v.toFixed(3)));
  }
  return out;
}

function computeEnergy(values) {
  if (!values.length) return 0;
  let sum = 0;
  for (const v of values) sum += Math.abs(v);
  return sum / values.length;
}

export class SpectraService extends EventEmitter {
  constructor(apiKey) {
    super();
    this.apiKey = (apiKey || '').trim();
    this.sdk = null;
    this.running = false;
    this.status = ProcessingStatus.kIdle;
    this.enableTelemetry = false;
    this.enableFace = true;
    this.enableEda = true;
    this.previewEnabled = true;
    this._lastFrameSentAt = 0;
    this._frameCounter = 0;
    this._fpsWindowStart = Date.now();
    this._lastFps = 0;
    this._stopping = false;
    this._bridgeProc = null;
    this._inputMode = 'native';
  }

  hasApiKey() {
    return Boolean(this.apiKey && this.apiKey !== 'your_presage_api_key_here');
  }

  listCameras() {
    try {
      return SmartSpectraSDK.availableCameras() || [];
    } catch (err) {
      console.warn('[SpectraService] Camera discovery failed:', err.message);
      return [];
    }
  }

  getStatus() {
    return {
      sdkVersion: SmartSpectraSDK.version,
      hasApiKey: this.hasApiKey(),
      cameras: this.listCameras(),
      running: this.running,
      processingStatus: STATUS_NAMES[this.status] || 'idle',
      enableTelemetry: this.enableTelemetry,
      enableFace: this.enableFace,
      enableEda: this.enableEda,
      previewEnabled: this.previewEnabled,
      inputMode: this._inputMode,
      fps: this._lastFps,
    };
  }

  _stopBridge() {
    const proc = this._bridgeProc;
    this._bridgeProc = null;
    if (!proc) return;
    try {
      proc.stdout?.removeAllListeners();
      proc.stderr?.removeAllListeners();
      if (proc.exitCode === null && !proc.killed) {
        proc.kill('SIGTERM');
      }
    } catch {
      // Already exited
    }
  }

  _startFfmpegBridge(sdk, devicePath, targetWidth, targetHeight) {
    const frameBytes = targetWidth * targetHeight * 2; // yuyv422: 2 bytes/px
    const stride = targetWidth * 2;
    const args = [
      '-loglevel', 'error',
      '-fflags', 'nobuffer',
      '-flags', 'low_delay',
      '-f', 'v4l2',
      '-i', devicePath,
      '-vf', `scale=${targetWidth}:${targetHeight}`,
      '-pix_fmt', 'yuyv422',
      '-f', 'rawvideo',
      'pipe:1',
    ];

    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this._bridgeProc = proc;

    let stderrBuf = '';
    let carry = Buffer.alloc(0);
    let lastTsUs = 0;
    let frameCount = 0;

    proc.stderr.on('data', (chunk) => {
      if (stderrBuf.length < 1024) stderrBuf += chunk.toString('utf8');
    });

    proc.stdout.on('data', (chunk) => {
      if (!this.running || this.sdk !== sdk || this._stopping) return;
      carry = carry.length === 0 ? chunk : Buffer.concat([carry, chunk]);

      while (carry.length >= frameBytes) {
        const frame = carry.subarray(0, frameBytes);
        carry = carry.length === frameBytes ? Buffer.alloc(0) : carry.subarray(frameBytes);

        const nowUs = Number(process.hrtime.bigint() / 1000n);
        lastTsUs = nowUs > lastTsUs ? nowUs : lastTsUs + 1;
        try {
          sdk.sendFrame(frame, targetWidth, targetHeight, stride, PixelFormat.kYUYV, lastTsUs);
          frameCount += 1;
        } catch (err) {
          if (!this._stopping) {
            this.emit('error', { code: 7, message: err.message, retryable: true });
          }
          break;
        }
      }
    });

    proc.on('error', (err) => {
      if (this._stopping) return;
      this.emit('error', {
        code: 7,
        message:
          err.code === 'ENOENT'
            ? 'ffmpeg is required to bridge YU12 virtual cameras (like Iriun Webcam).'
            : `Camera bridge error: ${err.message}`,
        retryable: false,
      });
    });

    proc.on('close', (code) => {
      if (this._bridgeProc === proc) this._bridgeProc = null;
      if (this._stopping || !this.running) return;
      const detail = stderrBuf.trim();
      const msg =
        frameCount === 0
          ? `Camera bridge exited before receiving frames from ${devicePath}${detail ? `: ${detail}` : ' (is Iriun Webcam streaming?)'}`
          : `Camera bridge stopped unexpectedly (code ${code})${detail ? `: ${detail}` : ''}`;
      this.emit('error', { code: 7, message: msg, retryable: true });
    });
  }

  setPreviewEnabled(enabled) {
    this.previewEnabled = Boolean(enabled);
  }

  async start({
    cameraId = null,
    enableTelemetry = false,
    enableFace = true,
    enableEda = true,
    consentAccepted = false,
  } = {}) {
    if (!consentAccepted) {
      throw new Error('Explicit camera consent is required before starting a session.');
    }
    if (!this.hasApiKey()) {
      throw new Error('PRESAGE_API_KEY is missing in .env. Add your key and restart FocusPulse.');
    }
    if (this.running) {
      await this.stop();
    }

    this.enableTelemetry = Boolean(enableTelemetry);
    this.enableFace = Boolean(enableFace);
    this.enableEda = Boolean(enableEda);
    this._stopping = false;
    this._frameCounter = 0;
    this._fpsWindowStart = Date.now();
    this._lastFps = 0;

    const requestedMetrics = [...breathingMetrics, ...cardioMetrics];
    if (this.enableFace) requestedMetrics.push(...faceMetrics);
    if (this.enableEda) requestedMetrics.push(...edaMetrics);

    const sdk = new SmartSpectraSDK({
      apiKey: this.apiKey,
      requestedMetrics,
      enableTelemetry: this.enableTelemetry,
    });
    this.sdk = sdk;

    sdk.on('processingStatus', (statusCode) => {
      this.status = statusCode;
      this.emit('status', {
        code: statusCode,
        name: STATUS_NAMES[statusCode] || 'unknown',
      });
    });

    sdk.on('validationStatus', (code, timestampUs, hint) => {
      this.emit('validation', {
        code,
        timestampUs: Number(timestampUs),
        hint: hint || '',
        fps: this._lastFps,
      });
    });

    sdk.on('metrics', (buf, timestampUs) => {
      try {
        const decoded = decodeMetrics(buf);
        const pulse = latestMeasurement(decoded?.cardio?.pulseRate);
        const breath = latestMeasurement(decoded?.breathing?.rate);
        const hrv = latestHrv(decoded?.cardio?.hrv);
        const prq = latestMeasurement(decoded?.cardio?.pulseRespirationQuotient);
        const eda = latestMeasurement(decoded?.eda?.trace);

        const chestWave = extractTraceSlice(decoded?.breathing?.upperTrace, 24);
        const abdomenWave = extractTraceSlice(decoded?.breathing?.lowerTrace, 24);
        const pulseWave = extractTraceSlice(decoded?.cardio?.arterialPressureTrace, 28);
        const edaWave = extractTraceSlice(decoded?.eda?.trace, 24);

        // Chest vs Abdomen balance (0% = upper chest, 100% = abdominal)
        const chestE = computeEnergy(chestWave);
        const abdE = computeEnergy(abdomenWave);
        const abdomenRatio = chestE + abdE > 0.0001 ? Math.round((abdE / (chestE + abdE)) * 100) : null;

        const blink = latestDetection(decoded?.face?.blinking);
        const talking = latestDetection(decoded?.face?.talking);
        const expressions = latestExpressions(decoded?.face?.expression);

        const sample = {
          timestamp: Date.now(),
          sdkTimestampUs: Number(timestampUs),
          fps: this._lastFps,
          // Vitals
          pulseBpm: pulse && pulse.value > 0 ? Number(pulse.value.toFixed(1)) : null,
          pulseConfidence: pulse?.confidence ?? null,
          pulseStable: pulse?.stable ?? false,
          breathingRpm: breath && breath.value > 0 ? Number(breath.value.toFixed(1)) : null,
          breathConfidence: breath?.confidence ?? null,
          breathStable: breath?.stable ?? false,
          // HRV suite
          hrvMs: hrv?.rmssd ?? null,
          hrv,
          prq: prq && prq.value > 0 ? Number(prq.value.toFixed(2)) : null,
          // Waveforms
          chestWave,
          abdomenWave,
          abdomenRatio,
          pulseWave,
          // Face cues
          blinkingDetected: blink?.detected ?? null,
          talkingDetected: talking?.detected ?? null,
          expressions,
          // EDA proxy
          edaValue: eda ? Number(eda.value.toFixed(3)) : null,
          edaWave,
        };

        this.emit('metrics', sample);
      } catch (err) {
        console.warn('[SpectraService] Failed to decode metrics:', err.message);
      }
    });

    sdk.on('videoOutput', (buf, width, height, stride, pixelFormat) => {
      const now = Date.now();
      this._frameCounter += 1;
      if (now - this._fpsWindowStart >= 1000) {
        this._lastFps = Math.round((this._frameCounter * 1000) / (now - this._fpsWindowStart));
        this._frameCounter = 0;
        this._fpsWindowStart = now;
      }

      if (!this.previewEnabled || !this.running) return;
      if (now - this._lastFrameSentAt < 90) return;
      this._lastFrameSentAt = now;

      this.emit('frame', {
        buffer: Buffer.from(buf),
        width,
        height,
        stride,
        pixelFormat,
      });
    });

    sdk.on('error', (code, message, retryable) => {
      if (this._stopping && code === 1) return;
      this.emit('error', { code, message, retryable: Boolean(retryable) });
    });

    const cameras = this.listCameras();
    const resolvedId = cameraId || cameras[0]?.id || null;
    const probe = resolvedId ? probeV4l2Camera(resolvedId) : null;

    if (probe?.needsBridge) {
      const { width, height } = chooseBridgeSize(probe.width, probe.height);
      console.log(
        `[SpectraService] ${resolvedId} advertises [${probe.formats.join(', ')}] (no MJPEG/YUYV); bridging via ffmpeg -> useCustomInput (${width}x${height} yuyv422)`
      );
      this._inputMode = 'ffmpeg-bridge';
      sdk.useCustomInput();
      this.running = true;
      sdk.start();
      this._startFfmpegBridge(sdk, resolvedId, width, height);
      return this.getStatus();
    }

    this._inputMode = 'native';
    if (resolvedId) {
      sdk.useCamera(CameraSelection.byId(resolvedId), { width: 640, height: 480 });
    } else {
      sdk.useCamera(CameraSelection.default, { width: 640, height: 480 });
    }

    this.running = true;
    try {
      sdk.start();
    } catch (err) {
      // Fallback if v4l2-ctl wasn't available to pre-detect YU12/non-YUYV virtual cameras
      const isInputError = /input is unavailable/i.test(String(err?.message || ''));
      if (isInputError && process.platform === 'linux' && resolvedId?.startsWith('/dev/')) {
        const { width, height } = chooseBridgeSize(probe?.width || 1280, probe?.height || 720);
        console.warn(
          `[SpectraService] Native camera start failed for ${resolvedId}; retrying with ffmpeg bridge (${width}x${height} yuyv422)`
        );
        this._inputMode = 'ffmpeg-bridge';
        sdk.useCustomInput();
        sdk.start();
        this._startFfmpegBridge(sdk, resolvedId, width, height);
        return this.getStatus();
      }
      this.running = false;
      this.sdk = null;
      try {
        await sdk.destroy();
      } catch {
        // Ignore teardown error
      }
      throw err;
    }
    return this.getStatus();
  }

  async stop() {
    this._stopping = true;
    this.running = false;
    this._stopBridge();

    if (!this.sdk) {
      this._inputMode = 'native';
      this.status = ProcessingStatus.kIdle;
      this._stopping = false;
      return;
    }

    const sdk = this.sdk;
    this.sdk = null;

    try {
      await sdk.stopAsync();
    } catch {
      // Ignore state error if stopping mid-startup
    }
    try {
      await sdk.destroy();
    } catch {
      // Already destroyed
    }
    this._inputMode = 'native';
    this.status = ProcessingStatus.kIdle;
    this._stopping = false;
  }
}
