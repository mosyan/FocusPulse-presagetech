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
  startSession: (options) => ipcRenderer.invoke('focuspulse:startSession', options),
  stopSession: () => ipcRenderer.invoke('focuspulse:stopSession'),
  wipeSession: () => ipcRenderer.invoke('focuspulse:wipeSession'),
  setPreviewEnabled: (enabled) => ipcRenderer.invoke('focuspulse:setPreviewEnabled', enabled),
  startPacer: () => ipcRenderer.invoke('focuspulse:startPacer'),
  completePacer: () => ipcRenderer.invoke('focuspulse:completePacer'),
  getSummary: () => ipcRenderer.invoke('focuspulse:getSummary'),
  exportSummary: () => ipcRenderer.invoke('focuspulse:exportSummary'),

  onMetrics: (cb) => subscribe('focuspulse:metrics', cb),
  onValidation: (cb) => subscribe('focuspulse:validation', cb),
  onStatus: (cb) => subscribe('focuspulse:status', cb),
  onFrame: (cb) => subscribe('focuspulse:frame', cb),
  onError: (cb) => subscribe('focuspulse:error', cb),
});
