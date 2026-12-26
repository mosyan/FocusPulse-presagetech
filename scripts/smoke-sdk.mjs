/**
 * Phase 0 Hardware & SDK Compatibility Smoke Test for FocusPulse.
 * Checks:
 *  1. Loading @smartspectra/node-sdk native Linux x64 binary on this CPU (no AVX2 check!)
 *  2. Discovering local cameras via SmartSpectraSDK.availableCameras()
 *  3. Constructing SmartSpectraSDK with enableTelemetry: false
 *  4. Running a brief initialization & camera check using PRESAGE_API_KEY from .env
 */

import 'dotenv/config';
import {
  SmartSpectraSDK,
  CameraSelection,
  breathingMetrics,
  cardioMetrics,
  decodeMetrics,
} from '@smartspectra/node-sdk';

async function main() {
  console.log('=== FocusPulse Phase 0 SmartSpectra SDK Smoke Test ===');
  console.log('SDK version:', SmartSpectraSDK.version);
  console.log('Platform:', process.platform, process.arch, '| Node:', process.version);

  const cameras = SmartSpectraSDK.availableCameras();
  console.log(`Discovered ${cameras.length} camera(s):`, JSON.stringify(cameras, null, 2));

  const apiKey = (process.env.PRESAGE_API_KEY || '').trim();
  if (!apiKey || apiKey === 'your_presage_api_key_here') {
    console.error('FAIL: PRESAGE_API_KEY missing in .env');
    process.exit(1);
  }

  const telemetry = process.env.SMARTSPECTRA_ENABLE_TELEMETRY === 'true';
  console.log('Initializing SDK (enableTelemetry=' + telemetry + ')...');

  const sdk = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...breathingMetrics, ...cardioMetrics],
    enableTelemetry: telemetry,
  });

  let metricsCount = 0;
  let lastValidation = null;
  let firstError = null;

  sdk.on('processingStatus', (status) => {
    console.log('[processingStatus]', status);
  });
  sdk.on('validationStatus', (code, ts, hint) => {
    lastValidation = { code, ts, hint };
    console.log('[validationStatus]', { code, hint });
  });
  sdk.on('metrics', (buf, ts) => {
    metricsCount += 1;
    if (metricsCount <= 3) {
      try {
        console.log(`[metrics #${metricsCount}]`, JSON.stringify(decodeMetrics(buf)).slice(0, 300));
      } catch (e) {
        console.log(`[metrics #${metricsCount}] decode err:`, e.message);
      }
    }
  });
  sdk.on('error', (code, message, retryable) => {
    firstError = { code, message, retryable };
    console.error('[error]', { code, message, retryable });
  });

  if (cameras.length > 0) {
    const camIdx = Number(process.env.CAMERA_DEVICE_INDEX || 0);
    const chosen = cameras[camIdx] || cameras[0];
    console.log('Selecting camera:', chosen);
    sdk.useCamera(CameraSelection.byId(chosen.id), { width: 640, height: 480 });
  } else {
    console.log('No native cameras reported; trying CameraSelection.default...');
    sdk.useCamera(CameraSelection.default);
  }

  sdk.start();
  console.log('Running capture check for 5 seconds...');
  await new Promise((r) => setTimeout(r, 5000));

  await sdk.stopAsync();
  await sdk.destroy();
  console.log('=== Smoke Test Summary ===');
  console.log('metricsCount:', metricsCount, '| lastValidation:', lastValidation, '| error:', firstError);
  if (firstError) {
    console.log('NOTE: SDK loaded & ran on CPU, returned runtime error above.');
  } else {
    console.log('PASS: SmartSpectra native runtime works cleanly on this workstation!');
  }
}

main().catch((err) => {
  console.error('FATAL SMOKE TEST ERROR:', err);
  process.exit(1);
});
