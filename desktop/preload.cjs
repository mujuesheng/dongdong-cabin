'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const toSafeString = (val) => (typeof val === 'string' ? val : '');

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
  isFullscreenSync: () => {
    try {
      return Boolean(ipcRenderer.sendSync('desktop:isFullscreenSync'));
    } catch {
      return false;
    }
  },

  getStatus: () => ipcRenderer.invoke('steam:getStatus'),
  getStatusSync: () => {
    try {
      return ipcRenderer.sendSync('steam:getStatusSync');
    } catch {
      return {
        isElectron: true,
        steamConnected: false,
        playerName: '离线旅人',
        appId: 480,
        fullscreen: false,
      };
    }
  },

  unlockAchievement: (achievementId) =>
    ipcRenderer.invoke('steam:unlockAchievement', toSafeString(achievementId).trim()),

  setRichPresence: (zoneLabel) =>
    ipcRenderer.invoke('steam:setRichPresence', toSafeString(zoneLabel).trim()),

  cloudSave: (filename, content) =>
    ipcRenderer.invoke('steam:cloudSave', toSafeString(filename), toSafeString(content)),

  cloudLoad: (filename) =>
    ipcRenderer.invoke('steam:cloudLoad', toSafeString(filename)),

  onFullscreenChange: (cb) => {
    if (typeof cb !== 'function') return () => {};
    let disposed = false;
    const listener = (_event, isFs) => {
      try {
        cb(Boolean(isFs));
      } catch {
        // Ignore renderer callback errors
      }
    };
    ipcRenderer.on('desktop:fullscreenChanged', listener);
    return () => {
      if (disposed) return;
      disposed = true;
      ipcRenderer.removeListener('desktop:fullscreenChanged', listener);
    };
  },

  onPrepareQuit: (cb) => {
    if (typeof cb !== 'function') return () => {};
    let disposed = false;
    const listener = () => {
      try {
        cb();
      } catch {
        // Ignore renderer callback errors
      }
    };
    ipcRenderer.on('desktop:prepareQuit', listener);
    return () => {
      if (disposed) return;
      disposed = true;
      ipcRenderer.removeListener('desktop:prepareQuit', listener);
    };
  },

  notifyQuitReady: () => {
    ipcRenderer.send('desktop:quitReady');
  },
});
