'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, screen, shell } = require('electron');

// ---------------------------------------------------------------------------
// 0. Single-Instance Lock (MUST execute before Steamworks SDK init)
// ---------------------------------------------------------------------------

if (process.platform === 'win32') {
  app.setAppUserModelId('com.furrytown.game');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.exit(0);
}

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
// 2. Local Cloud-Fallback Storage Helpers (Atomic Write + .bak Recovery)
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

  // Always keep an atomic local backup under userData/saves/ (.bak rotation + .tmp rename)
  try {
    const fallbackPath = getFallbackSavePath(safeName);
    const bakPath = `${fallbackPath}.bak`;
    const tmpPath = `${fallbackPath}.tmp`;
    if (fs.existsSync(fallbackPath)) {
      try {
        fs.copyFileSync(fallbackPath, bakPath);
      } catch (bakErr) {
        console.warn('[FurryTown] Failed to rotate .bak cloud save:', bakErr);
      }
    }
    fs.writeFileSync(tmpPath, text, 'utf8');
    fs.renameSync(tmpPath, fallbackPath);
    return { ok: true, viaSteamCloud, path: fallbackPath };
  } catch (err) {
    const error = err && err.message ? err.message : String(err);
    if (viaSteamCloud) {
      return { ok: true, viaSteamCloud: true };
    }
    return { ok: false, viaSteamCloud: false, error };
  }
}

function readLocalFileNonEmpty(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return typeof content === 'string' && content.trim().length > 0 ? content : null;
  } catch {
    return null;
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
    const primary = readLocalFileNonEmpty(fallbackPath);
    if (primary !== null) {
      return { ok: true, content: primary, viaSteamCloud: false };
    }
    const bakContent = readLocalFileNonEmpty(`${fallbackPath}.bak`);
    if (bakContent !== null) {
      console.warn('[FurryTown] Recovered local cloud save from .bak fallback');
      return { ok: true, content: bakContent, viaSteamCloud: false };
    }
    return { ok: false, content: null, viaSteamCloud: false };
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
// 3. Window State Persistence (Clamped to Display WorkArea)
// ---------------------------------------------------------------------------

const WINDOW_MIN_WIDTH = 960;
const WINDOW_MIN_HEIGHT = 540;
const WINDOW_DEFAULT_WIDTH = 1280;
const WINDOW_DEFAULT_HEIGHT = 720;

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  const fallback = { bounds: null, isMaximized: false, isFullScreen: false };
  try {
    const statePath = getWindowStatePath();
    if (!fs.existsSync(statePath)) return fallback;
    const raw = fs.readFileSync(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;

    let clampedBounds = null;
    const b = parsed.bounds;
    if (
      b &&
      typeof b === 'object' &&
      Number.isFinite(b.x) &&
      Number.isFinite(b.y) &&
      Number.isFinite(b.width) &&
      Number.isFinite(b.height)
    ) {
      const candidate = {
        x: Math.round(b.x),
        y: Math.round(b.y),
        width: Math.max(WINDOW_MIN_WIDTH, Math.round(b.width)),
        height: Math.max(WINDOW_MIN_HEIGHT, Math.round(b.height)),
      };
      const display = screen.getDisplayMatching(candidate);
      const workArea = display ? display.workArea : screen.getPrimaryDisplay().workArea;
      const width = Math.max(WINDOW_MIN_WIDTH, Math.min(candidate.width, workArea.width));
      const height = Math.max(WINDOW_MIN_HEIGHT, Math.min(candidate.height, workArea.height));
      const maxX = Math.max(workArea.x, workArea.x + workArea.width - width);
      const maxY = Math.max(workArea.y, workArea.y + workArea.height - height);
      const x = Math.max(workArea.x, Math.min(candidate.x, maxX));
      const y = Math.max(workArea.y, Math.min(candidate.y, maxY));
      clampedBounds = { x, y, width, height };
    }

    return {
      bounds: clampedBounds,
      isMaximized: Boolean(parsed.isMaximized),
      isFullScreen: Boolean(parsed.isFullScreen),
    };
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isFullScreen = win.isFullScreen();
    const isMaximized = win.isMaximized();
    const bounds =
      typeof win.getNormalBounds === 'function' ? win.getNormalBounds() : win.getBounds();
    const payload = {
      bounds: {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.max(WINDOW_MIN_WIDTH, Math.round(bounds.width)),
        height: Math.max(WINDOW_MIN_HEIGHT, Math.round(bounds.height)),
      },
      isMaximized,
      isFullScreen,
    };
    const statePath = getWindowStatePath();
    const tmpPath = `${statePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, statePath);
  } catch {
    // Ignore persistence failures
  }
}

// ---------------------------------------------------------------------------
// 4. Main Window Creation, Crash Recovery & Pre-Quit Coordination
// ---------------------------------------------------------------------------

/** @type {BrowserWindow | null} */
let mainWindow = null;
let allowWindowClose = false;
let prepareQuitInFlight = false;
/** @type {ReturnType<typeof setTimeout> | null} */
let prepareQuitTimer = null;
/** @type {ReturnType<typeof setTimeout> | null} */
let saveStateTimer = null;
let isAppQuitting = false;

const PREPARE_QUIT_TIMEOUT_MS = 1500;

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

function scheduleSaveWindowState() {
  if (saveStateTimer) {
    clearTimeout(saveStateTimer);
  }
  saveStateTimer = setTimeout(() => {
    saveStateTimer = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      saveWindowState(mainWindow);
    }
  }, 250);
}

function finalizeWindowClose() {
  if (prepareQuitTimer) {
    clearTimeout(prepareQuitTimer);
    prepareQuitTimer = null;
  }
  prepareQuitInFlight = false;
  allowWindowClose = true;
  if (mainWindow && !mainWindow.isDestroyed()) {
    saveWindowState(mainWindow);
    mainWindow.close();
  }
  if (isAppQuitting && process.platform === 'darwin') {
    app.quit();
  }
}

function loadEntryIntoWindow(win, devUrl) {
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    const entryHtml = resolveEntryHtmlPath();
    void win.loadFile(entryHtml);
  }
}

function createMainWindow() {
  allowWindowClose = false;
  prepareQuitInFlight = false;
  if (prepareQuitTimer) {
    clearTimeout(prepareQuitTimer);
    prepareQuitTimer = null;
  }

  const iconPath = resolveAppIconPath();
  const savedState = loadWindowState();
  const boundsOpts = savedState.bounds
    ? {
        x: savedState.bounds.x,
        y: savedState.bounds.y,
        width: savedState.bounds.width,
        height: savedState.bounds.height,
      }
    : {
        width: WINDOW_DEFAULT_WIDTH,
        height: WINDOW_DEFAULT_HEIGHT,
        center: true,
      };

  mainWindow = new BrowserWindow({
    ...boundsOpts,
    minWidth: WINDOW_MIN_WIDTH,
    minHeight: WINDOW_MIN_HEIGHT,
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
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (savedState.isMaximized && !savedState.isFullScreen) {
      mainWindow.maximize();
    }
    if (savedState.isFullScreen) {
      mainWindow.setFullScreen(true);
    }
    mainWindow.show();
  });

  mainWindow.setMenuBarVisibility(false);

  // Persist window bounds/state & broadcast native fullscreen changes to renderer
  mainWindow.on('resize', scheduleSaveWindowState);
  mainWindow.on('move', scheduleSaveWindowState);
  mainWindow.on('maximize', scheduleSaveWindowState);
  mainWindow.on('unmaximize', scheduleSaveWindowState);
  mainWindow.on('enter-full-screen', () => {
    scheduleSaveWindowState();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:fullscreenChanged', true);
    }
  });
  mainWindow.on('leave-full-screen', () => {
    scheduleSaveWindowState();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:fullscreenChanged', false);
    }
  });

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
  const allowedDevOrigin = (() => {
    if (!devUrl) return '';
    try {
      return new URL(devUrl).origin;
    } catch {
      return '';
    }
  })();

  // Lock navigation to prevent unintended external page loads inside the game shell
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const currentUrl = mainWindow ? mainWindow.webContents.getURL() : '';
    const isAllowed =
      targetUrl.startsWith('file://') ||
      (allowedDevOrigin && targetUrl.startsWith(allowedDevOrigin)) ||
      (currentUrl && targetUrl === currentUrl);
    if (!isAllowed) {
      event.preventDefault();
      if (/^https?:\/\//i.test(targetUrl)) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  // Renderer crash recovery dialog
  mainWindow.webContents.on('render-process-gone', async (_event, details) => {
    console.error(
      `[FurryTown] Renderer process gone: reason=${details.reason} exitCode=${details.exitCode}`
    );
    if (details.reason === 'clean-exit') return;
    if (!mainWindow || mainWindow.isDestroyed()) return;

    try {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'error',
        title: '福瑞小镇 · 画面意外中断',
        message: '游戏渲染进程刚刚意外中止，你的本地存档已受保护。',
        detail: `原因：${details.reason} (code ${details.exitCode})`,
        buttons: ['重新载入', '退出'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0 && mainWindow && !mainWindow.isDestroyed()) {
        loadEntryIntoWindow(mainWindow, devUrl);
      } else {
        allowWindowClose = true;
        app.quit();
      }
    } catch {
      allowWindowClose = true;
      app.quit();
    }
  });

  // Intercept window close once to let renderer flush active slot & Steam Cloud backup
  mainWindow.on('close', (event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      saveWindowState(mainWindow);
    }
    if (allowWindowClose) return;
    event.preventDefault();
    if (prepareQuitInFlight) return;
    prepareQuitInFlight = true;

    if (
      !mainWindow ||
      mainWindow.isDestroyed() ||
      mainWindow.webContents.isDestroyed() ||
      mainWindow.webContents.isCrashed()
    ) {
      finalizeWindowClose();
      return;
    }

    prepareQuitTimer = setTimeout(() => {
      finalizeWindowClose();
    }, PREPARE_QUIT_TIMEOUT_MS);

    try {
      mainWindow.webContents.send('desktop:prepareQuit');
    } catch {
      finalizeWindowClose();
    }
  });

  loadEntryIntoWindow(mainWindow, devUrl);

  mainWindow.on('closed', () => {
    if (saveStateTimer) {
      clearTimeout(saveStateTimer);
      saveStateTimer = null;
    }
    if (prepareQuitTimer) {
      clearTimeout(prepareQuitTimer);
      prepareQuitTimer = null;
    }
    prepareQuitInFlight = false;
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// 5. IPC Bridge Handlers
// ---------------------------------------------------------------------------

function registerIpcHandlers() {
  ipcMain.on('desktop:quit', () => {
    app.quit();
  });
  ipcMain.handle('desktop:quit', () => {
    app.quit();
    return true;
  });
  ipcMain.on('desktop:quitReady', () => {
    if (prepareQuitInFlight) {
      finalizeWindowClose();
    }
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
// 6. App Lifecycle & GPU/Child Process Diagnostics
// ---------------------------------------------------------------------------

app.on('child-process-gone', (_event, details) => {
  const procType = details && details.type ? details.type : 'unknown';
  const reason = details && details.reason ? details.reason : 'unknown';
  const exitCode = details && typeof details.exitCode === 'number' ? details.exitCode : -1;
  if (procType === 'GPU') {
    console.warn(`[FurryTown] GPU child process gone (reason=${reason}, exitCode=${exitCode}); Electron will attempt recovery.`);
  } else {
    console.warn(`[FurryTown] Child process gone (type=${procType}, reason=${reason}, exitCode=${exitCode})`);
  }
});

app.on('before-quit', () => {
  isAppQuitting = true;
});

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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
