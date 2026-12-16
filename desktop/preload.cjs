'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Exposes a minimal, context-isolated desktop & Steam bridge to the renderer
 * on `window.furryTownDesktop` (consumed by `client/src/lib/steamBridge.ts`).
 */
contextBridge.exposeInMainWorld('furryTownDesktop', {
  isElectron: true,
  platform: process.platform,

  quit: () => {
    ipcRenderer.send('desktop:quit');
  },

  toggleFullscreen: () => ipcRenderer.invoke('desktop:toggleFullscreen'),
  isFullscreen: () => ipcRenderer.invoke('desktop:isFullscreen'),
  isFullscreenSync: () => Boolean(ipcRenderer.sendSync('desktop:isFullscreenSync')),

  getStatus: () => ipcRenderer.invoke('steam:getStatus'),
  getStatusSync: () => ipcRenderer.sendSync('steam:getStatusSync'),

  unlockAchievement: (achievementId) =>
    ipcRenderer.invoke('steam:unlockAchievement', String(achievementId ?? '')),

  setRichPresence: (zoneLabel) =>
    ipcRenderer.invoke('steam:setRichPresence', String(zoneLabel ?? '')),

  cloudSave: (filename, content) =>
    ipcRenderer.invoke('steam:cloudSave', String(filename ?? ''), String(content ?? '')),

  cloudLoad: (filename) =>
    ipcRenderer.invoke('steam:cloudLoad', String(filename ?? '')),
});
