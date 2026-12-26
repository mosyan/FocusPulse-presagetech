/**
 * FocusPulse — Hardened Context-Isolated Preload Bridge
 *
 * Renderer has zero direct access to Node.js, fs, env vars, or PRESAGE_API_KEY.
 * Only explicit, validated IPC methods are exposed on window.focusPulse.
 */

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('focusPulse', {
  getStatus: () => ipcRenderer.invoke('focuspulse:getStatus'),
  getSettings: () => ipcRenderer.invoke('focuspulse:getSettings'),
  updateSettings: (partial) => ipcRenderer.invoke('focuspulse:updateSettings', partial),
  startSession: (options) => ipcRenderer.invoke('focuspulse:startSession', options),
  stopSession: () => ipcRenderer.invoke('focuspulse:stopSession'),
  wipeSession: () => ipcRenderer.invoke('focuspulse:wipeSession'),
  setPreviewEnabled: (enabled) => ipcRenderer.invoke('focuspulse:setPreviewEnabled', enabled),
  startPacer: (kind) => ipcRenderer.invoke('focuspulse:startPacer', kind),
  completePacer: () => ipcRenderer.invoke('focuspulse:completePacer'),
  getSummary: () => ipcRenderer.invoke('focuspulse:getSummary'),
  exportSummary: (format) => ipcRenderer.invoke('focuspulse:exportSummary', format),

  onMetrics: (cb) => subscribe('focuspulse:metrics', cb),
  onValidation: (cb) => subscribe('focuspulse:validation', cb),
  onStatus: (cb) => subscribe('focuspulse:status', cb),
  onFrame: (cb) => subscribe('focuspulse:frame', cb),
  onError: (cb) => subscribe('focuspulse:error', cb),
});
