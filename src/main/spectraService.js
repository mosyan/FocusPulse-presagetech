/**
 * FocusPulse — SmartSpectra SDK Service (Main Process Only)
 *
 * Security & Privacy guarantees:
 *  - PRESAGE_API_KEY stays strictly inside the Electron main process.
 *  - Camera capture NEVER starts without explicit consentAccepted === true.
 *  - SmartSpectra SDK telemetry defaults to FALSE (explicit opt-in only).
 *  - Zero video recording or disk writes; videoOutput frames are forwarded
 *    only to the local renderer canvas when previewEnabled === true.
 */

import { EventEmitter } from 'node:events';
import {
  SmartSpectraSDK,
  CameraSelection,
  ProcessingStatus,
  breathingMetrics,
  cardioMetrics,
  decodeMetrics,
} from '@smartspectra/node-sdk';

const STATUS_NAMES = {
  [ProcessingStatus.kUninitialized]: 'uninitialized',
  [ProcessingStatus.kIdle]: 'idle',
  [ProcessingStatus.kStarting]: 'starting',
  [ProcessingStatus.kRunning]: 'running',
  [ProcessingStatus.kStopping]: 'stopping',
  [ProcessingStatus.kError]: 'error',
};

function latestMeasurement(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    if (!item) continue;
    if (typeof item.value === 'number' && Number.isFinite(item.value) && item.value > 0) {
      return {
        value: item.value,
        stable: Boolean(item.stable),
        confidence: typeof item.confidence === 'number' ? item.confidence : null,
      };
    }
    if (typeof item.rmssd === 'number' && Number.isFinite(item.rmssd) && item.rmssd > 0) {
      return {
        value: item.rmssd,
        stable: Boolean(item.stable),
        confidence: typeof item.confidence === 'number' ? item.confidence : null,
      };
    }
  }
  return null;
}

export class SpectraService extends EventEmitter {
  constructor(apiKey) {
    super();
    this.apiKey = (apiKey || '').trim();
    this.sdk = null;
    this.running = false;
    this.status = ProcessingStatus.kIdle;
    this.enableTelemetry = false;
    this.previewEnabled = true;
    this._lastFrameSentAt = 0;
    this._stopping = false;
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
      previewEnabled: this.previewEnabled,
    };
  }

  setPreviewEnabled(enabled) {
    this.previewEnabled = Boolean(enabled);
  }

  async start({ cameraId = null, enableTelemetry = false, consentAccepted = false } = {}) {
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
    this._stopping = false;

    const sdk = new SmartSpectraSDK({
      apiKey: this.apiKey,
      requestedMetrics: [...breathingMetrics, ...cardioMetrics],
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
      });
    });

    sdk.on('metrics', (buf, timestampUs) => {
      try {
        const decoded = decodeMetrics(buf);
        const pulse = latestMeasurement(decoded?.cardio?.pulseRate) || latestMeasurement(decoded?.pulse?.rate);
        const breath = latestMeasurement(decoded?.breathing?.rate);
        const hrvRaw =
          latestMeasurement(decoded?.cardio?.hrv) ||
          latestMeasurement(decoded?.cardio?.heartRateVariability) ||
          null;

        const sample = {
          timestamp: Date.now(),
          sdkTimestampUs: Number(timestampUs),
          pulseBpm: pulse ? Number(pulse.value.toFixed(1)) : null,
          pulseConfidence: pulse?.confidence ?? null,
          pulseStable: pulse?.stable ?? false,
          breathingRpm: breath ? Number(breath.value.toFixed(1)) : null,
          breathConfidence: breath?.confidence ?? null,
          breathStable: breath?.stable ?? false,
          hrvMs: hrvRaw ? Number(hrvRaw.value.toFixed(1)) : null,
        };

        if (sample.pulseBpm !== null || sample.breathingRpm !== null || sample.hrvMs !== null) {
          this.emit('metrics', sample);
        }
      } catch (err) {
        console.warn('[SpectraService] Failed to decode metrics:', err.message);
      }
    });

    sdk.on('videoOutput', (buf, width, height, stride, pixelFormat) => {
      if (!this.previewEnabled || !this.running) return;
      const now = Date.now();
      // Throttle preview frames to ~10 fps to keep Ivy Bridge CPU responsive
      if (now - this._lastFrameSentAt < 100) return;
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
      // Suppress transient kInvalidState emitted when stopping during kStarting
      if (this._stopping && code === 1) return;
      this.emit('error', { code, message, retryable: Boolean(retryable) });
    });

    const cameras = this.listCameras();
    if (cameraId) {
      sdk.useCamera(CameraSelection.byId(cameraId), { width: 640, height: 480 });
    } else if (cameras.length > 0) {
      sdk.useCamera(CameraSelection.byId(cameras[0].id), { width: 640, height: 480 });
    } else {
      sdk.useCamera(CameraSelection.default, { width: 640, height: 480 });
    }

    this.running = true;
    sdk.start();
    return this.getStatus();
  }

  async stop() {
    if (!this.sdk) {
      this.running = false;
      this.status = ProcessingStatus.kIdle;
      return;
    }

    const sdk = this.sdk;
    this.sdk = null;
    this.running = false;
    this._stopping = true;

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
    this.status = ProcessingStatus.kIdle;
    this._stopping = false;
  }
}
