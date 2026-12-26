/**
 * FocusPulse — Electron Main Process Entry Point
 *
 * Hardened BrowserWindow (contextIsolation, sandbox, nodeIntegration disabled).
 * Connects SpectraService (main-process SmartSpectra SDK) + BaselineEngine
 * to the accessible renderer UI via explicit IPC handlers.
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
  nudgeCooldownMs: 180_000,
  sustainedDriftCount: 4,
});

/** @type {BrowserWindow | null} */
let mainWindow = null;

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

// Forward derived telemetry + baseline state updates to renderer
spectra.on('metrics', (sample) => {
  const analysis = baseline.ingest(sample);
  send('focuspulse:metrics', { sample, analysis });
});

spectra.on('validation', (info) => send('focuspulse:validation', info));
spectra.on('status', (status) => send('focuspulse:status', status));
spectra.on('frame', (frame) => send('focuspulse:frame', frame));
spectra.on('error', (err) => send('focuspulse:error', err));

function registerIpc() {
  ipcMain.handle('focuspulse:getStatus', () => spectra.getStatus());

  ipcMain.handle('focuspulse:startSession', async (_evt, options = {}) => {
    baseline.reset();
    return spectra.start({
      cameraId: typeof options.cameraId === 'string' ? options.cameraId : null,
      enableTelemetry: Boolean(options.enableTelemetry),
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

  ipcMain.handle('focuspulse:startPacer', () => baseline.startResetPacer());
  ipcMain.handle('focuspulse:completePacer', () => baseline.completeResetPacer());
  ipcMain.handle('focuspulse:getSummary', () => baseline.getSummary());

  ipcMain.handle('focuspulse:exportSummary', async () => {
    const summary = baseline.getSummary();
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Anonymized FocusPulse Session Summary',
      defaultPath: `focuspulse-summary-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });
    if (canceled || !filePath) return { saved: false };
    await fs.writeFile(filePath, JSON.stringify(summary, null, 2), 'utf8');
    return { saved: true, filePath };
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#0b1117',
    title: 'FocusPulse — Calm Coding & Strain-Aware Break Guard',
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
