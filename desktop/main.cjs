'use strict';

const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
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
/** @type {Set<string>} */
const unlockedAchievementCache = new Set();
let lastRichPresenceStatus = '';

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
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleaned || cleaned === '.' || cleaned === '..' || cleaned.startsWith('.')) {
    return 'furry_town_cloud_v1.ddc';
  }
  return cleaned;
}

function isSteamCloudEnabled() {
  if (!steamConnected || !steamClient || !steamClient.cloud) return false;
  const enabledForApp =
    typeof steamClient.cloud.isEnabledForApp === 'function'
      ? steamClient.cloud.isEnabledForApp()
      : true;
  const enabledForAccount =
    typeof steamClient.cloud.isEnabledForAccount === 'function'
      ? steamClient.cloud.isEnabledForAccount()
      : true;
  return Boolean(enabledForApp && enabledForAccount);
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
      if (isSteamCloudEnabled()) {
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
      if (isSteamCloudEnabled()) {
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
const WINDOW_VISIBLE_OVERLAP_MIN = 80;

/** @type {ReturnType<typeof setTimeout> | null} */
let saveStateTimer = null;

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function rectOverlapArea(a, b) {
  const overlapW = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const overlapH = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (overlapW <= 0 || overlapH <= 0) return { width: 0, height: 0 };
  return { width: overlapW, height: overlapH };
}

function clampWindowBounds(rawBounds) {
  if (
    !rawBounds ||
    typeof rawBounds !== 'object' ||
    !Number.isFinite(rawBounds.x) ||
    !Number.isFinite(rawBounds.y) ||
    !Number.isFinite(rawBounds.width) ||
    !Number.isFinite(rawBounds.height) ||
    rawBounds.width <= 0 ||
    rawBounds.height <= 0
  ) {
    return null;
  }

  const candidate = {
    x: Math.round(rawBounds.x),
    y: Math.round(rawBounds.y),
    width: Math.max(WINDOW_MIN_WIDTH, Math.round(rawBounds.width)),
    height: Math.max(WINDOW_MIN_HEIGHT, Math.round(rawBounds.height)),
  };

  const primaryDisplay = screen.getPrimaryDisplay();
  const primaryWorkArea = primaryDisplay && primaryDisplay.workArea ? primaryDisplay.workArea : null;
  if (!primaryWorkArea || primaryWorkArea.width <= 0 || primaryWorkArea.height <= 0) {
    return null;
  }

  const allDisplays =
    typeof screen.getAllDisplays === 'function' ? screen.getAllDisplays() : [primaryDisplay];

  // Ensure the saved window still visibly intersects at least one connected display
  // so multi-monitor disconnects can never leave the window stranded off-screen.
  const hasVisibleDisplay = allDisplays.some((disp) => {
    if (!disp || !disp.workArea) return false;
    const overlap = rectOverlapArea(candidate, disp.workArea);
    return (
      overlap.width >= Math.min(WINDOW_VISIBLE_OVERLAP_MIN, disp.workArea.width) &&
      overlap.height >= Math.min(WINDOW_VISIBLE_OVERLAP_MIN, disp.workArea.height)
    );
  });

  const matchedDisplay = hasVisibleDisplay ? screen.getDisplayMatching(candidate) : primaryDisplay;
  const workArea =
    matchedDisplay && matchedDisplay.workArea ? matchedDisplay.workArea : primaryWorkArea;

  const width = Math.min(Math.max(WINDOW_MIN_WIDTH, candidate.width), workArea.width);
  const height = Math.min(Math.max(WINDOW_MIN_HEIGHT, candidate.height), workArea.height);

  if (!hasVisibleDisplay) {
    return {
      x: Math.round(workArea.x + Math.max(0, (workArea.width - width) / 2)),
      y: Math.round(workArea.y + Math.max(0, (workArea.height - height) / 2)),
      width,
      height,
    };
  }

  const maxX = Math.max(workArea.x, workArea.x + workArea.width - width);
  const maxY = Math.max(workArea.y, workArea.y + workArea.height - height);
  const x = Math.max(workArea.x, Math.min(candidate.x, maxX));
  const y = Math.max(workArea.y, Math.min(candidate.y, maxY));
  return { x, y, width, height };
}

function loadWindowState() {
  const fallback = { bounds: null, isMaximized: false, isFullScreen: false };
  try {
    const statePath = getWindowStatePath();
    if (!fs.existsSync(statePath)) return fallback;
    const raw = fs.readFileSync(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;

    const rawBounds = parsed.bounds && typeof parsed.bounds === 'object' ? parsed.bounds : parsed;
    const clampedBounds = clampWindowBounds(rawBounds);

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
  if (!windowStateRestored) return;
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) return;
  if (saveStateTimer) {
    clearTimeout(saveStateTimer);
    saveStateTimer = null;
  }
  try {
    const isFullScreen = win.isFullScreen();
    const isMaximized = win.isMaximized();
    const rawBounds =
      typeof win.getNormalBounds === 'function' ? win.getNormalBounds() : win.getBounds();
    if (
      !rawBounds ||
      !Number.isFinite(rawBounds.x) ||
      !Number.isFinite(rawBounds.y) ||
      !Number.isFinite(rawBounds.width) ||
      !Number.isFinite(rawBounds.height) ||
      rawBounds.width < 100 ||
      rawBounds.height < 100 ||
      rawBounds.x <= -10000 ||
      rawBounds.y <= -10000
    ) {
      return;
    }
    const normalizedBounds = {
      x: Math.round(rawBounds.x),
      y: Math.round(rawBounds.y),
      width: Math.max(WINDOW_MIN_WIDTH, Math.round(rawBounds.width)),
      height: Math.max(WINDOW_MIN_HEIGHT, Math.round(rawBounds.height)),
    };
    const payload = {
      x: normalizedBounds.x,
      y: normalizedBounds.y,
      width: normalizedBounds.width,
      height: normalizedBounds.height,
      isMaximized,
      isFullScreen,
      bounds: normalizedBounds,
    };
    const statePath = getWindowStatePath();
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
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
let isAppQuitting = false;
let isShowingRecoveryDialog = false;
let windowStateRestored = false;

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
  if (!windowStateRestored) return;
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
  if (!win || win.isDestroyed()) return;
  const loader = devUrl ? win.loadURL(devUrl) : win.loadFile(resolveEntryHtmlPath());
  Promise.resolve(loader).catch((err) => {
    console.error('[FurryTown] Entry load promise rejected:', err);
  });
}

function createMainWindow() {
  allowWindowClose = false;
  prepareQuitInFlight = false;
  isShowingRecoveryDialog = false;
  windowStateRestored = false;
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
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      navigateOnDragDrop: false,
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
    windowStateRestored = true;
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

  // Bind F11 exclusively to native Electron window fullscreen toggle.
  // Do NOT intercept Alt+Enter so the web renderer's `.px-modal` fullscreen enhancer keeps it.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (
      input.type === 'keyDown' &&
      !input.isAutoRepeat &&
      input.key === 'F11' &&
      !input.control &&
      !input.alt &&
      !input.meta
    ) {
      event.preventDefault();
      toggleWindowFullscreen();
    }
  });

  // Block embedded <webview> attachment for defense-in-depth
  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  // Open external links in OS browser instead of spawning new Electron windows
  mainWindow.webContents.setWindowOpenHandler(({ url: externalUrl }) => {
    if (/^https?:\/\//i.test(externalUrl)) {
      void shell.openExternal(externalUrl).catch((err) => {
        console.warn('[FurryTown] shell.openExternal failed:', err);
      });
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

  const isAllowedFileNavigation = (parsedUrl) => {
    try {
      const entryHtmlPath = path.resolve(resolveEntryHtmlPath());
      const entryDir = path.dirname(entryHtmlPath);
      const targetPath = path.resolve(url.fileURLToPath(parsedUrl));
      const norm = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
      const normTarget = norm(targetPath);
      if (normTarget === norm(entryHtmlPath)) {
        return true;
      }
      const rel = path.relative(norm(entryDir), normTarget);
      return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
    } catch {
      return false;
    }
  };

  // Lock navigation to prevent unintended external page loads inside the game shell
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const currentUrl = mainWindow ? mainWindow.webContents.getURL() : '';
    let isAllowed = false;
    if (currentUrl && targetUrl === currentUrl) {
      isAllowed = true;
    } else {
      try {
        const parsed = new URL(targetUrl);
        if (parsed.protocol === 'file:') {
          isAllowed = isAllowedFileNavigation(parsed);
        } else if (
          allowedDevOrigin &&
          (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
          parsed.origin === allowedDevOrigin
        ) {
          isAllowed = true;
        }
      } catch {
        isAllowed = false;
      }
    }
    if (!isAllowed) {
      event.preventDefault();
      if (/^https?:\/\//i.test(targetUrl)) {
        void shell.openExternal(targetUrl).catch((err) => {
          console.warn('[FurryTown] shell.openExternal failed:', err);
        });
      }
    }
  });

  // Main-frame load failure recovery so Steam users never get stuck on a silent blank window
  mainWindow.webContents.on(
    'did-fail-load',
    async (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return; // Ignore subframes & ERR_ABORTED
      console.error(
        `[FurryTown] Main frame failed to load: code=${errorCode} (${errorDescription || 'LOAD_FAILED'}) url=${validatedURL || '<local>'}`
      );
      if (!mainWindow || mainWindow.isDestroyed() || isShowingRecoveryDialog) return;
      if (!mainWindow.isVisible()) {
        mainWindow.show();
      }

      isShowingRecoveryDialog = true;
      try {
        const { response } = await dialog.showMessageBox(mainWindow, {
          type: 'error',
          title: '福瑞小镇 · 画面载入失败',
          message: '游戏主页面未能正常加载，请尝试重新载入或在 Steam 中验证游戏文件完整性。',
          detail: `错误代码：${errorCode} (${errorDescription || 'LOAD_FAILED'})\n目标地址：${validatedURL || '本地离线资源'}`,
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
      } catch (err) {
        console.error('[FurryTown] Failed to present load-failure recovery dialog:', err);
        allowWindowClose = true;
        app.quit();
      } finally {
        isShowingRecoveryDialog = false;
      }
    }
  );

  // Renderer crash recovery dialog
  mainWindow.webContents.on('render-process-gone', async (_event, details) => {
    const reason = details && details.reason ? details.reason : 'unknown';
    const exitCode = details && typeof details.exitCode === 'number' ? details.exitCode : -1;
    console.error(`[FurryTown] Renderer process gone: reason=${reason} exitCode=${exitCode}`);
    if (reason === 'clean-exit') return;
    if (!mainWindow || mainWindow.isDestroyed() || isShowingRecoveryDialog) return;
    if (!mainWindow.isVisible()) {
      mainWindow.show();
    }

    isShowingRecoveryDialog = true;
    try {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'error',
        title: '福瑞小镇 · 画面意外中断',
        message: '游戏渲染进程刚刚意外中止，你的本地存档已受保护。',
        detail: `原因：${reason} (code ${exitCode})`,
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
    } catch (err) {
      console.error('[FurryTown] Failed to present crash recovery dialog:', err);
      allowWindowClose = true;
      app.quit();
    } finally {
      isShowingRecoveryDialog = false;
    }
  });

  mainWindow.on('unresponsive', () => {
    console.warn('[FurryTown] Main window renderer became unresponsive.');
  });
  mainWindow.on('responsive', () => {
    console.log('[FurryTown] Main window renderer recovered responsiveness.');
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
    isShowingRecoveryDialog = false;
    windowStateRestored = false;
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
    if (unlockedAchievementCache.has(id)) {
      return { ok: true, steamConnected: true, achievementId: id, alreadyUnlocked: true };
    }
    try {
      if (
        typeof steamClient.achievement.isActivated === 'function' &&
        steamClient.achievement.isActivated(id)
      ) {
        unlockedAchievementCache.add(id);
        return { ok: true, steamConnected: true, achievementId: id, alreadyUnlocked: true };
      }
      const ok = Boolean(steamClient.achievement.activate(id));
      if (ok) {
        unlockedAchievementCache.add(id);
      }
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
    if (label === lastRichPresenceStatus) {
      return true;
    }
    try {
      if (typeof steamClient.localplayer.setRichPresence === 'function') {
        steamClient.localplayer.setRichPresence('status', label);
        lastRichPresenceStatus = label;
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
