/**
 * FocusPulse — Electron Main Process Entry Point
 *
 * Hardened BrowserWindow (contextIsolation, sandbox, nodeIntegration disabled).
 * Connects SpectraService (multi-modal SmartSpectra SDK) + BaselineEngine
 * to the Studio UI via explicit IPC handlers.
 */

import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';

import { BaselineEngine } from './baselineEngine.js';
import { SpectraService } from './spectraService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const spectra = new SpectraService(process.env.PRESAGE_API_KEY || '');
const baseline = new BaselineEngine({
  calibrationSeconds: 30,
  minCalibrationSamples: 5,
  windowSize: 10,
  driftBreathDeltaRpm: 2.5,
  driftPulseDeltaBpm: 8.0,
  minBlinkRpm: 7,
  eyeStrainEnabled: true,
  meetingSafe: true,
  nudgeCooldownMs: 180_000,
  sustainedDriftCount: 4,
  focusBlockMinutes: 25,
});

/** @type {BrowserWindow | null} */
let mainWindow = null;

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

spectra.on('metrics', (sample) => {
  const analysis = baseline.ingest(sample);
  send('focuspulse:metrics', { sample, analysis });
});

spectra.on('validation', (info) => send('focuspulse:validation', info));
spectra.on('status', (status) => send('focuspulse:status', status));
spectra.on('frame', (frame) => send('focuspulse:frame', frame));
spectra.on('error', (err) => {
  baseline.recordEvent('error', err.message || `SDK error ${err.code}`);
  send('focuspulse:error', err);
});

function summaryToCsv(summary) {
  const lines = [
    'timestamp,kind,message',
    ...(summary.events || []).map(
      (e) =>
        `${new Date(e.timestamp).toISOString()},${e.kind},"${String(e.message || '').replace(/"/g, '""')}"`
    ),
  ];
  return lines.join('\n') + '\n';
}

function registerIpc() {
  ipcMain.handle('focuspulse:getStatus', () => ({
    ...spectra.getStatus(),
    settings: baseline.getSettings(),
  }));

  ipcMain.handle('focuspulse:getSettings', () => baseline.getSettings());
  ipcMain.handle('focuspulse:updateSettings', (_evt, partial = {}) =>
    baseline.updateSettings(partial)
  );

  ipcMain.handle('focuspulse:startSession', async (_evt, options = {}) => {
    if (options.settings) baseline.updateSettings(options.settings);
    baseline.reset();
    return spectra.start({
      cameraId: typeof options.cameraId === 'string' ? options.cameraId : null,
      enableTelemetry: Boolean(options.enableTelemetry),
      enableFace: options.enableFace !== false,
      enableEda: options.enableEda !== false,
      consentAccepted: Boolean(options.consentAccepted),
    });
  });

  ipcMain.handle('focuspulse:stopSession', async () => {
    await spectra.stop();
    return {
      stopped: true,
      summary: baseline.getSummary(),
    };
  });

  ipcMain.handle('focuspulse:wipeSession', async () => {
    await spectra.stop();
    baseline.reset();
    return { wiped: true };
  });

  ipcMain.handle('focuspulse:setPreviewEnabled', (_evt, enabled) => {
    spectra.setPreviewEnabled(Boolean(enabled));
    return { previewEnabled: spectra.previewEnabled };
  });

  ipcMain.handle('focuspulse:startPacer', (_evt, kind = 'breathing') =>
    baseline.startResetPacer(Date.now(), kind === 'eye-rest' ? 'eye-rest' : 'breathing')
  );
  ipcMain.handle('focuspulse:completePacer', () => baseline.completeResetPacer());
  ipcMain.handle('focuspulse:getSummary', () => baseline.getSummary());

  ipcMain.handle('focuspulse:exportSummary', async (_evt, format = 'json') => {
    const summary = baseline.getSummary();
    const isCsv = format === 'csv';
    const ext = isCsv ? 'csv' : 'json';
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: `Export Anonymized FocusPulse Session (${ext.toUpperCase()})`,
      defaultPath: `focuspulse-session-${new Date().toISOString().slice(0, 10)}.${ext}`,
      filters: [{ name: `${ext.toUpperCase()} Files`, extensions: [ext] }],
    });
    if (canceled || !filePath) return { saved: false };
    const content = isCsv ? summaryToCsv(summary) : JSON.stringify(summary, null, 2);
    await fs.writeFile(filePath, content, 'utf8');
    return { saved: true, filePath, format: ext };
  });
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1260,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: '#070b11',
    title: 'FocusPulse — Calm Coding & Bio-Aware Studio',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', async () => {
  await spectra.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
