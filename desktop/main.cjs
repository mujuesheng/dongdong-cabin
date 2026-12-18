'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');

// ---------------------------------------------------------------------------
// 1. Optional Steamworks SDK Bootstrap (Graceful Offline Fallback)
// ---------------------------------------------------------------------------

const DEFAULT_STEAM_APP_ID = 480; // Spacewar dev AppID
const resolvedAppId = (() => {
  const parsed = Number.parseInt(String(process.env.STEAM_APP_ID || ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_STEAM_APP_ID;
})();

let steamClient = null;
let steamConnected = false;
let steamPlayerName = '离线旅人';

function initSteamworks() {
  try {
    // Optional native dependency — app runs cleanly even if not installed or Steam is closed
    const steamworks = require('steamworks.js');
    if (typeof steamworks.electronEnableSteamOverlay === 'function') {
      try {
        steamworks.electronEnableSteamOverlay();
      } catch {
        // Ignore overlay hook errors in headless/dev environments
      }
    }
    steamClient = steamworks.init(resolvedAppId);
    steamConnected = Boolean(steamClient);
    if (steamConnected && steamClient.localplayer && typeof steamClient.localplayer.getName === 'function') {
      const name = steamClient.localplayer.getName();
      if (typeof name === 'string' && name.trim()) {
        steamPlayerName = name.trim();
      } else {
        steamPlayerName = 'Steam 旅人';
      }
    }
    console.log(`[FurryTown] Steamworks connected (AppID=${resolvedAppId}, Player=${steamPlayerName})`);
  } catch (err) {
    steamClient = null;
    steamConnected = false;
    steamPlayerName = '离线旅人';
    const message = err && err.message ? err.message : String(err);
    console.log(`[FurryTown] Running in offline desktop mode (Steamworks unavailable: ${message})`);
  }
}

initSteamworks();

// ---------------------------------------------------------------------------
// 2. Local Cloud-Fallback Storage Helpers
// ---------------------------------------------------------------------------

function sanitizeSaveFilename(filename) {
  const raw = typeof filename === 'string' ? filename.trim() : '';
  const base = path.basename(raw || 'furry_town_cloud_v1.ddc');
  return base.replace(/[^a-zA-Z0-9._-]/g, '_') || 'furry_town_cloud_v1.ddc';
}

function getFallbackSavePath(filename) {
  const savesDir = path.join(app.getPath('userData'), 'saves');
  fs.mkdirSync(savesDir, { recursive: true });
  return path.join(savesDir, sanitizeSaveFilename(filename));
}

function writeCloudSave(filename, content) {
  const safeName = sanitizeSaveFilename(filename);
  const text = typeof content === 'string' ? content : String(content ?? '');
  let viaSteamCloud = false;

  if (steamConnected && steamClient && steamClient.cloud && typeof steamClient.cloud.writeFile === 'function') {
    try {
      const enabled =
        typeof steamClient.cloud.isEnabledForApp === 'function'
          ? steamClient.cloud.isEnabledForApp()
          : true;
      if (enabled) {
        viaSteamCloud = Boolean(steamClient.cloud.writeFile(safeName, text));
      }
    } catch (err) {
      console.warn('[FurryTown] Steam Cloud writeFile failed, using local fallback:', err);
      viaSteamCloud = false;
    }
  }

  // Always keep a local backup under userData/saves/ for offline reliability
  try {
    const fallbackPath = getFallbackSavePath(safeName);
    fs.writeFileSync(fallbackPath, text, 'utf8');
    return { ok: true, viaSteamCloud, path: fallbackPath };
  } catch (err) {
    const error = err && err.message ? err.message : String(err);
    if (viaSteamCloud) {
      return { ok: true, viaSteamCloud: true };
    }
    return { ok: false, viaSteamCloud: false, error };
  }
}

function readCloudSave(filename) {
  const safeName = sanitizeSaveFilename(filename);

  if (steamConnected && steamClient && steamClient.cloud && typeof steamClient.cloud.readFile === 'function') {
    try {
      const exists =
        typeof steamClient.cloud.fileExists === 'function'
          ? steamClient.cloud.fileExists(safeName)
          : true;
      if (exists) {
        const content = steamClient.cloud.readFile(safeName);
        if (typeof content === 'string' && content.length > 0) {
          return { ok: true, content, viaSteamCloud: true };
        }
      }
    } catch (err) {
      console.warn('[FurryTown] Steam Cloud readFile failed, trying local fallback:', err);
    }
  }

  try {
    const fallbackPath = getFallbackSavePath(safeName);
    if (!fs.existsSync(fallbackPath)) {
      return { ok: false, content: null, viaSteamCloud: false };
    }
    const content = fs.readFileSync(fallbackPath, 'utf8');
    return { ok: true, content, viaSteamCloud: false };
  } catch (err) {
    return {
      ok: false,
      content: null,
      viaSteamCloud: false,
      error: err && err.message ? err.message : String(err),
    };
  }
}

// ---------------------------------------------------------------------------
// 3. Main Window Creation & Entry Resolution
// ---------------------------------------------------------------------------

/** @type {BrowserWindow | null} */
let mainWindow = null;

function resolveEntryHtmlPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'dist-steam', 'index.html'),
    path.join(__dirname, 'dist-steam', 'index.html'),
    path.join(__dirname, '..', 'client', 'dist-steam', 'index.html'),
    path.join(__dirname, '..', 'client', 'dist', 'index.html'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return path.join(__dirname, '..', 'client', 'dist-steam', 'index.html');
}

function resolveAppIconPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'dist-steam', 'icons', 'icon-512.png'),
    path.join(__dirname, 'dist-steam', 'icons', 'icon-512.png'),
    path.join(__dirname, '..', 'client', 'dist-steam', 'icons', 'icon-512.png'),
    path.join(__dirname, '..', 'client', 'public', 'icons', 'icon-512.png'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function buildSteamStatusPayload() {
  return {
    isElectron: true,
    steamConnected,
    playerName: steamPlayerName,
    appId: resolvedAppId,
    fullscreen: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()),
  };
}

function toggleWindowFullscreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
}

function createMainWindow() {
  const iconPath = resolveAppIconPath();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    center: true,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#1a120b',
    title: '福瑞小镇 · Furry Town',
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.setMenuBarVisibility(false);

  // Bind F11 and Alt+Enter to toggle fullscreen cleanly
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && !input.isAutoRepeat) {
      if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
        event.preventDefault();
        toggleWindowFullscreen();
      }
    }
  });

  // Open external links in OS browser instead of spawning new Electron windows
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = (process.env.FURRY_TOWN_URL || '').trim();
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    const entryHtml = resolveEntryHtmlPath();
    void mainWindow.loadFile(entryHtml);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// 4. IPC Bridge Handlers
// ---------------------------------------------------------------------------

function registerIpcHandlers() {
  ipcMain.on('desktop:quit', () => {
    app.quit();
  });
  ipcMain.handle('desktop:quit', () => {
    app.quit();
    return true;
  });

  ipcMain.handle('desktop:toggleFullscreen', () => {
    return toggleWindowFullscreen();
  });

  ipcMain.handle('desktop:isFullscreen', () => {
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen());
  });
  ipcMain.on('desktop:isFullscreenSync', (event) => {
    event.returnValue = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen());
  });

  ipcMain.handle('steam:getStatus', () => {
    return buildSteamStatusPayload();
  });
  ipcMain.on('steam:getStatusSync', (event) => {
    event.returnValue = buildSteamStatusPayload();
  });

  ipcMain.handle('steam:unlockAchievement', (_event, achievementId) => {
    const id = typeof achievementId === 'string' ? achievementId.trim() : '';
    if (!id) {
      return { ok: false, steamConnected, achievementId: '' };
    }
    if (!steamConnected || !steamClient || !steamClient.achievement) {
      return { ok: false, steamConnected: false, achievementId: id };
    }
    try {
      const ok = Boolean(steamClient.achievement.activate(id));
      return { ok, steamConnected: true, achievementId: id };
    } catch (err) {
      console.warn(`[FurryTown] Failed to unlock Steam achievement "${id}":`, err);
      return { ok: false, steamConnected: true, achievementId: id };
    }
  });

  ipcMain.handle('steam:setRichPresence', (_event, zoneLabel) => {
    const label = typeof zoneLabel === 'string' ? zoneLabel.trim() : '';
    if (!label || !steamConnected || !steamClient || !steamClient.localplayer) {
      return false;
    }
    try {
      if (typeof steamClient.localplayer.setRichPresence === 'function') {
        steamClient.localplayer.setRichPresence('status', label);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });

  ipcMain.handle('steam:cloudSave', (_event, filename, content) => {
    return writeCloudSave(filename, content);
  });

  ipcMain.handle('steam:cloudLoad', (_event, filename) => {
    return readCloudSave(filename);
  });
}

// ---------------------------------------------------------------------------
// 5. App Lifecycle
// ---------------------------------------------------------------------------

if (process.platform === 'win32') {
  app.setAppUserModelId('com.furrytown.game');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpcHandlers();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
