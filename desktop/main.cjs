'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const zlib = require('node:zlib');
const { app, BrowserWindow, dialog, ipcMain, Menu, protocol, screen, session, shell } = require('electron');

const APP_PROTOCOL_SCHEME = 'app';
const APP_PROTOCOL_HOST = 'furry-town';
const APP_PROTOCOL_ORIGIN = `${APP_PROTOCOL_SCHEME}://${APP_PROTOCOL_HOST}`;

function isAppOriginUrl(parsed) {
  return Boolean(
    parsed &&
      parsed.protocol === `${APP_PROTOCOL_SCHEME}:` &&
      parsed.hostname.toLowerCase() === APP_PROTOCOL_HOST &&
      !parsed.port &&
      !parsed.username &&
      !parsed.password
  );
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

// ---------------------------------------------------------------------------
// 0. Single-Instance Lock (MUST execute before Steamworks SDK init)
// ---------------------------------------------------------------------------

if (process.platform === 'win32') {
  app.setAppUserModelId('com.furrytown.game');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.exit(0);
  return;
}

// ---------------------------------------------------------------------------
// 1. Optional Steamworks SDK Bootstrap (Graceful Offline Fallback)
// ---------------------------------------------------------------------------

const DEFAULT_STEAM_APP_ID = 480; // Spacewar dev AppID

function parseExplicitSteamAppId() {
  const candidates = [
    process.env.STEAM_APP_ID,
    process.env.SteamAppId,
    process.env.SteamGameId,
  ];
  for (const raw of candidates) {
    const trimmed = String(raw || '').trim();
    if (!/^\d+$/.test(trimmed)) continue;
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

const explicitSteamAppId = parseExplicitSteamAppId();
let resolvedAppId = explicitSteamAppId ?? (app.isPackaged ? 0 : DEFAULT_STEAM_APP_ID);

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
    if (explicitSteamAppId !== null) {
      steamClient = steamworks.init(explicitSteamAppId);
    } else if (app.isPackaged) {
      // In packaged SteamPipe builds without an explicit env override, let Steamworks
      // resolve the AppID from Steam's launch context or steam_appid.txt instead of 480.
      steamClient = steamworks.init();
    } else {
      steamClient = steamworks.init(DEFAULT_STEAM_APP_ID);
    }
    steamConnected = Boolean(steamClient);
    if (steamConnected && steamClient.utils && typeof steamClient.utils.getAppId === 'function') {
      try {
        const liveAppId = steamClient.utils.getAppId();
        if (typeof liveAppId === 'number' && Number.isFinite(liveAppId) && Number.isInteger(liveAppId) && liveAppId > 0) {
          resolvedAppId = liveAppId;
        }
      } catch {
        // Ignore utils.getAppId errors in mock/dev environments
      }
    }
    if (steamConnected && typeof steamworks.electronEnableSteamOverlay === 'function') {
      try {
        steamworks.electronEnableSteamOverlay();
      } catch {
        // Ignore overlay hook errors in headless/dev environments
      }
    }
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

if (gotSingleInstanceLock) {
  initSteamworks();
}

// ---------------------------------------------------------------------------
// 2. Local Cloud-Fallback Storage Helpers (Atomic Write + .bak Recovery)
// ---------------------------------------------------------------------------

const DEFAULT_CLOUD_SAVE_FILENAME = 'furry_town_cloud_v1.ddc';
const MAX_CLOUD_SAVE_BYTES = 4 * 1024 * 1024;
const MAX_SYNC_DECOMPRESSED_BYTES = 2 * 1024 * 1024;
const WINDOWS_RESERVED_FILENAME_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
const FORBIDDEN_SAVE_EXT_RE = /\.(tmp|bak)$/i;
const ACHIEVEMENT_ID_RE = /^[A-Za-z0-9_.-]{1,128}$/;

// IEEE 802.3 CRC32 table matching client/src/lib/saveSyncCodec.ts
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32Hex(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

function decodeSyncCodePayload(text) {
  if (typeof text !== 'string' || text.includes('\0')) return null;
  const cleaned = text.replace(/\s+/g, '');
  const match = /^(DDC[01])-([0-9a-fA-F]{8})-([A-Za-z0-9_-]+)$/.exec(cleaned);
  if (!match) return null;
  const format = match[1];
  const expectedChecksum = match[2].toUpperCase();
  const body = match[3];
  if (body.length % 4 === 1) return null;
  try {
    const normalized = body.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const payloadBytes = Buffer.from(normalized + '='.repeat(padLen), 'base64');
    if (!payloadBytes || payloadBytes.length === 0) return null;
    if (computeCrc32Hex(payloadBytes) !== expectedChecksum) return null;
    return { format, payloadBytes };
  } catch {
    return null;
  }
}

function isValidSyncCodeFormat(text) {
  return decodeSyncCodePayload(text) !== null;
}

function decodeValidatedSyncEnvelope(text) {
  if (!isValidSyncCodeFormat(text)) return null;
  const decoded = decodeSyncCodePayload(text);
  if (!decoded) return null;
  try {
    let utf8Buffer;
    if (decoded.format === 'DDC1') {
      utf8Buffer = zlib.gunzipSync(decoded.payloadBytes, {
        maxOutputLength: MAX_SYNC_DECOMPRESSED_BYTES,
      });
    } else {
      if (decoded.payloadBytes.length > MAX_SYNC_DECOMPRESSED_BYTES) return null;
      utf8Buffer = decoded.payloadBytes;
    }
    const parsed = JSON.parse(utf8Buffer.toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (parsed.v !== undefined && parsed.v !== 1) return null;
    const appId = parsed.a ?? parsed.app;
    if (appId !== 'dongdong-cabin') return null;
    const data = parsed.d ?? parsed.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractSyncCodeTimestamp(textOrEnvelope) {
  const parsed =
    textOrEnvelope && typeof textOrEnvelope === 'object'
      ? textOrEnvelope
      : decodeValidatedSyncEnvelope(textOrEnvelope);
  if (!parsed) return null;
  if (typeof parsed.t === 'number' && Number.isFinite(parsed.t) && parsed.t > 0) {
    return parsed.t;
  }
  if (typeof parsed.exportedAt === 'string') {
    const ts = Date.parse(parsed.exportedAt);
    if (Number.isFinite(ts) && ts > 0) return ts;
  }
  return null;
}

function sanitizeSaveFilename(filename) {
  const raw = typeof filename === 'string' ? filename.trim() : '';
  const base = path.basename(raw || DEFAULT_CLOUD_SAVE_FILENAME);
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  if (
    !cleaned ||
    cleaned.length > 96 ||
    cleaned === '.' ||
    cleaned === '..' ||
    cleaned.startsWith('.') ||
    cleaned.endsWith('.') ||
    WINDOWS_RESERVED_FILENAME_RE.test(cleaned) ||
    FORBIDDEN_SAVE_EXT_RE.test(cleaned)
  ) {
    return DEFAULT_CLOUD_SAVE_FILENAME;
  }
  return cleaned;
}

function sanitizeRichPresenceLabel(rawLabel) {
  if (typeof rawLabel !== 'string') return '';
  const cleaned = rawLabel.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) return '';
  if (Buffer.byteLength(cleaned, 'utf8') <= 256) return cleaned;
  let out = '';
  let usedBytes = 0;
  for (const ch of cleaned) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    if (usedBytes + chBytes > 256) break;
    out += ch;
    usedBytes += chBytes;
  }
  return out.trim();
}

const LOOPBACK_DEV_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
let activeAllowedDevOrigin = '';

function resolveAllowedDevUrl() {
  if (app.isPackaged) return '';
  const raw = (process.env.FURRY_TOWN_URL || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      console.warn(`[FurryTown] Ignoring FURRY_TOWN_URL with unsupported protocol: ${parsed.protocol}`);
      return '';
    }
    if (!LOOPBACK_DEV_HOSTNAMES.has(parsed.hostname.toLowerCase())) {
      console.warn(`[FurryTown] Ignoring non-loopback FURRY_TOWN_URL hostname: ${parsed.hostname}`);
      return '';
    }
    return parsed.href;
  } catch {
    console.warn('[FurryTown] Ignoring invalid FURRY_TOWN_URL value.');
    return '';
  }
}

function getAllowedDevOrigin(devUrl = resolveAllowedDevUrl()) {
  if (!devUrl || app.isPackaged) return '';
  try {
    return new URL(devUrl).origin;
  } catch {
    return '';
  }
}

function isAllowedNavigationUrl(targetUrl, allowedDevOrigin = activeAllowedDevOrigin || getAllowedDevOrigin()) {
  if (typeof targetUrl !== 'string' || !targetUrl) return false;
  try {
    const parsed = new URL(targetUrl);
    if (isAppOriginUrl(parsed)) {
      return true;
    }
    if (
      !app.isPackaged &&
      allowedDevOrigin &&
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      LOOPBACK_DEV_HOSTNAMES.has(parsed.hostname.toLowerCase()) &&
      parsed.origin === allowedDevOrigin
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function isTrustedIpcEvent(event) {
  if (!event || !mainWindow || mainWindow.isDestroyed()) return false;
  const wc = mainWindow.webContents;
  if (!wc || wc.isDestroyed()) return false;
  if (event.sender !== wc || event.senderFrame !== wc.mainFrame) return false;
  return (
    typeof event.senderFrame?.url === 'string' &&
    isAllowedNavigationUrl(event.senderFrame.url)
  );
}

function openSafeExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0 || rawUrl.length > 2048) {
    return;
  }
  if (/[\u0000-\u001f\u007f]/.test(rawUrl)) {
    return;
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return;
  }
  if (!parsed.hostname) {
    return;
  }
  if (/[\u0000-\u001f\u007f]/.test(parsed.href)) {
    return;
  }
  void shell.openExternal(parsed.href).catch((err) => {
    console.warn('[FurryTown] shell.openExternal failed:', err);
  });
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

const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

function renameSyncWithRetry(src, dest, maxRetries = 4) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      fs.renameSync(src, dest);
      return;
    } catch (err) {
      lastErr = err;
      const code = err && typeof err.code === 'string' ? err.code : '';
      if (!RETRYABLE_RENAME_CODES.has(code) || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 25 * (attempt + 1);
      try {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delayMs);
      } catch {
        const deadline = Date.now() + delayMs;
        while (Date.now() < deadline) {
          // Fallback brief pause when SharedArrayBuffer is unavailable
        }
      }
    }
  }
  throw lastErr;
}

function getFallbackSavePath(filename) {
  const savesDir = path.join(app.getPath('userData'), 'saves');
  fs.mkdirSync(savesDir, { recursive: true });
  return path.join(savesDir, sanitizeSaveFilename(filename));
}

function makeUniqueTempPath(basePath) {
  const nonce = crypto.randomBytes(6).toString('hex');
  return `${basePath}.${process.pid}.${nonce}.tmp`;
}

function writeCloudSave(filename, content) {
  const safeName = sanitizeSaveFilename(filename);
  if (typeof content !== 'string') {
    return {
      ok: false,
      viaSteamCloud: false,
      steamCloudAttempted: false,
      steamCloudFailed: false,
      error: 'INVALID_SYNC_CODE',
    };
  }
  const text = content;
  if (text.length > MAX_CLOUD_SAVE_BYTES || Buffer.byteLength(text, 'utf8') > MAX_CLOUD_SAVE_BYTES) {
    return {
      ok: false,
      viaSteamCloud: false,
      steamCloudAttempted: false,
      steamCloudFailed: false,
      error: 'PAYLOAD_TOO_LARGE',
    };
  }
  if (decodeValidatedSyncEnvelope(text) === null) {
    return {
      ok: false,
      viaSteamCloud: false,
      steamCloudAttempted: false,
      steamCloudFailed: false,
      error: 'INVALID_SYNC_CODE',
    };
  }
  let viaSteamCloud = false;
  let steamCloudAttempted = false;
  let steamCloudFailed = false;

  if (steamConnected && steamClient && steamClient.cloud && typeof steamClient.cloud.writeFile === 'function') {
    try {
      if (isSteamCloudEnabled()) {
        steamCloudAttempted = true;
        viaSteamCloud = Boolean(steamClient.cloud.writeFile(safeName, text));
        if (!viaSteamCloud) {
          steamCloudFailed = true;
          console.warn('[FurryTown] Steam Cloud writeFile returned false, writing local fallback');
        }
      }
    } catch (err) {
      console.warn('[FurryTown] Steam Cloud writeFile failed, using local fallback:', err);
      viaSteamCloud = false;
      steamCloudAttempted = true;
      steamCloudFailed = true;
    }
  }

  // Always keep an atomic local backup under userData/saves/ (.bak rotation + unique .tmp rename)
  let tmpPath = '';
  try {
    const fallbackPath = getFallbackSavePath(safeName);
    const bakPath = `${fallbackPath}.bak`;
    const existingContent = readLocalFileNonEmpty(fallbackPath);
    if (existingContent !== null && decodeValidatedSyncEnvelope(existingContent) !== null) {
      const bakTmpPath = makeUniqueTempPath(bakPath);
      try {
        fs.writeFileSync(bakTmpPath, existingContent, { encoding: 'utf8', flag: 'wx' });
        renameSyncWithRetry(bakTmpPath, bakPath);
      } catch (bakErr) {
        try {
          fs.unlinkSync(bakTmpPath);
        } catch {
          // Ignore orphan .bak.tmp cleanup errors
        }
        console.warn('[FurryTown] Failed to rotate .bak cloud save:', bakErr);
      }
    }
    tmpPath = makeUniqueTempPath(fallbackPath);
    fs.writeFileSync(tmpPath, text, { encoding: 'utf8', flag: 'wx' });
    renameSyncWithRetry(tmpPath, fallbackPath);
    return {
      ok: true,
      viaSteamCloud,
      steamCloudAttempted,
      steamCloudFailed,
      path: fallbackPath,
    };
  } catch (err) {
    if (tmpPath) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Ignore orphan .tmp cleanup errors
      }
    }
    const error = err && err.message ? err.message : String(err);
    if (viaSteamCloud) {
      return {
        ok: true,
        viaSteamCloud: true,
        steamCloudAttempted,
        steamCloudFailed: false,
      };
    }
    return {
      ok: false,
      viaSteamCloud: false,
      steamCloudAttempted,
      steamCloudFailed,
      error,
    };
  }
}

function readLocalFileNonEmpty(filePath) {
  try {
    const stat = fs.lstatSync(filePath);
    if (stat.isSymbolicLink() || !stat.isFile() || stat.size <= 0 || stat.size > MAX_CLOUD_SAVE_BYTES) {
      return null;
    }
    const content = fs.readFileSync(filePath, 'utf8');
    return typeof content === 'string' && content.trim().length > 0 ? content : null;
  } catch {
    return null;
  }
}

function readCloudSave(filename) {
  const safeName = sanitizeSaveFilename(filename);
  let steamContent = null;
  let steamEnvelope = null;
  let localContent = null;
  let localEnvelope = null;
  let localReadError = '';

  if (steamConnected && steamClient && steamClient.cloud && typeof steamClient.cloud.readFile === 'function') {
    try {
      if (isSteamCloudEnabled()) {
        const exists =
          typeof steamClient.cloud.fileExists === 'function'
            ? steamClient.cloud.fileExists(safeName)
            : true;
        if (exists) {
          const content = steamClient.cloud.readFile(safeName);
          const validatedSteamEnvelope =
            typeof content === 'string' &&
            content.length <= MAX_CLOUD_SAVE_BYTES &&
            Buffer.byteLength(content, 'utf8') <= MAX_CLOUD_SAVE_BYTES
              ? decodeValidatedSyncEnvelope(content)
              : null;
          if (validatedSteamEnvelope !== null) {
            steamContent = content;
            steamEnvelope = validatedSteamEnvelope;
          } else if (typeof content === 'string' && content.length > 0) {
            console.warn(
              '[FurryTown] Steam Cloud save failed size/format/CRC32/envelope validation, trying local fallback'
            );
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
    const primaryEnvelope = primary !== null ? decodeValidatedSyncEnvelope(primary) : null;
    if (primary !== null && primaryEnvelope !== null) {
      localContent = primary;
      localEnvelope = primaryEnvelope;
    } else {
      if (primary !== null) {
        console.warn(
          '[FurryTown] Local primary cloud save failed format/CRC32/envelope validation, trying .bak fallback'
        );
      }
      const bakContent = readLocalFileNonEmpty(`${fallbackPath}.bak`);
      const bakEnvelope = bakContent !== null ? decodeValidatedSyncEnvelope(bakContent) : null;
      if (bakContent !== null && bakEnvelope !== null) {
        console.warn('[FurryTown] Recovered local cloud save from .bak fallback');
        localContent = bakContent;
        localEnvelope = bakEnvelope;
      }
    }
  } catch (err) {
    localReadError = err && err.message ? err.message : String(err);
  }

  if (steamContent !== null && localContent !== null) {
    const steamTs = extractSyncCodeTimestamp(steamEnvelope || steamContent);
    const localTs = extractSyncCodeTimestamp(localEnvelope || localContent);
    if (localTs !== null && (steamTs === null || localTs > steamTs)) {
      console.warn(
        `[FurryTown] Local fallback save (t=${localTs}) is newer than Steam Cloud save (t=${steamTs}); preferring local fallback`
      );
      return { ok: true, content: localContent, viaSteamCloud: false };
    }
    return { ok: true, content: steamContent, viaSteamCloud: true };
  }

  if (steamContent !== null) {
    return { ok: true, content: steamContent, viaSteamCloud: true };
  }

  if (localContent !== null) {
    return { ok: true, content: localContent, viaSteamCloud: false };
  }

  return localReadError
    ? { ok: false, content: null, viaSteamCloud: false, error: localReadError }
    : { ok: false, content: null, viaSteamCloud: false };
}

// ---------------------------------------------------------------------------
// 3. Window State Persistence (Clamped to Display WorkArea)
// ---------------------------------------------------------------------------

const WINDOW_MIN_WIDTH = 960;
const WINDOW_MIN_HEIGHT = 540;
const WINDOW_DEFAULT_WIDTH = 1280;
const WINDOW_DEFAULT_HEIGHT = 720;
const WINDOW_VISIBLE_OVERLAP_MIN = 80;
const WINDOW_BOUND_COORD_LIMIT = 100000;
const WINDOW_BOUND_SIZE_LIMIT = 100000;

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
    rawBounds.x < -WINDOW_BOUND_COORD_LIMIT ||
    rawBounds.x > WINDOW_BOUND_COORD_LIMIT ||
    rawBounds.y < -WINDOW_BOUND_COORD_LIMIT ||
    rawBounds.y > WINDOW_BOUND_COORD_LIMIT ||
    rawBounds.width <= 0 ||
    rawBounds.width > WINDOW_BOUND_SIZE_LIMIT ||
    rawBounds.height <= 0 ||
    rawBounds.height > WINDOW_BOUND_SIZE_LIMIT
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
    const stat = fs.lstatSync(statePath);
    if (stat.isSymbolicLink() || !stat.isFile() || stat.size > 64 * 1024) {
      return fallback;
    }
    const raw = fs.readFileSync(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;

    const rawBounds = parsed.bounds && typeof parsed.bounds === 'object' ? parsed.bounds : parsed;
    const clampedBounds = clampWindowBounds(rawBounds);

    return {
      bounds: clampedBounds,
      isMaximized: parsed.isMaximized === true,
      isFullScreen: parsed.isFullScreen === true,
    };
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!windowStateRestored) return;
  if (!win || win.isDestroyed()) return;
  if (saveStateTimer) {
    clearTimeout(saveStateTimer);
    saveStateTimer = null;
  }
  if (win.isMinimized()) return;
  let tmpPath = '';
  try {
    const nativeFullScreen = win.isFullScreen();
    if (nativeFullScreen && restoringFullScreenUntil > 0) {
      restoringFullScreenUntil = 0;
    } else if (restoringFullScreenUntil > 0 && Date.now() >= restoringFullScreenUntil) {
      restoringFullScreenUntil = 0;
    }
    const isFullScreen =
      nativeFullScreen ||
      (restoringFullScreenUntil > 0 && Date.now() < restoringFullScreenUntil);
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
    tmpPath = makeUniqueTempPath(statePath);
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', flag: 'wx' });
    renameSyncWithRetry(tmpPath, statePath);
  } catch {
    if (tmpPath) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Ignore orphan .tmp cleanup errors
      }
    }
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
let restoringFullScreenUntil = 0;
let rendererLoaded = false;

const PREPARE_QUIT_TIMEOUT_MS = 3000;
const APP_HTML_CSP =
  "default-src 'self' app: data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' app: data: blob:; media-src 'self' app: data: blob:; font-src 'self' app: data:; connect-src 'self' app: data: blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; frame-src 'none'; form-action 'self'";
const APP_SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

function resolveEntryHtmlPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'dist-steam', 'index.html'),
    path.join(__dirname, 'dist-steam', 'index.html'),
    path.join(__dirname, '..', 'client', 'dist-steam', 'index.html'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return path.join(__dirname, '..', 'client', 'dist-steam', 'index.html');
}

function resolveDistSteamDir() {
  return path.dirname(path.resolve(resolveEntryHtmlPath()));
}

const CONTENT_TYPES = Object.freeze(
  Object.assign(Object.create(null), {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.webm': 'video/webm',
    '.mp4': 'video/mp4',
    '.wasm': 'application/wasm',
    '.md': 'text/markdown; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
  })
);

function isPathOutsideBase(rel) {
  return !rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel);
}

function parseSingleByteRange(rangeHeader, fileSize) {
  if (typeof rangeHeader !== 'string') return null;
  const trimmed = rangeHeader.trim();
  if (!/^bytes=/i.test(trimmed)) return { unsupported: true };
  const spec = trimmed.slice(6).trim();
  if (spec.includes(',')) return { unsupported: true };
  const match = /^(\d*)-(\d*)$/.exec(spec);
  if (!match) return { invalid: true };
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return { invalid: true };
  if (fileSize <= 0) return { invalid: true };

  if (!startStr) {
    const suffix = Number.parseInt(endStr, 10);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return { invalid: true };
    const start = Math.max(0, fileSize - suffix);
    return { start, end: fileSize - 1 };
  }

  const start = Number.parseInt(startStr, 10);
  if (!Number.isSafeInteger(start) || start < 0 || start >= fileSize) {
    return { invalid: true };
  }

  if (!endStr) {
    return { start, end: fileSize - 1 };
  }

  const rawEnd = Number.parseInt(endStr, 10);
  if (!Number.isSafeInteger(rawEnd) || rawEnd < start) {
    return { invalid: true };
  }
  return { start, end: Math.min(rawEnd, fileSize - 1) };
}

function registerAppProtocolHandler() {
  let distSteamDir = resolveDistSteamDir();
  let realDistSteamDir = '';
  let realDistSteamDirConfirmed = false;
  const ensureRealDistSteamDir = () => {
    if (realDistSteamDirConfirmed) {
      return realDistSteamDir;
    }
    distSteamDir = resolveDistSteamDir();
    try {
      realDistSteamDir = fs.realpathSync(distSteamDir);
      realDistSteamDirConfirmed = true;
      return realDistSteamDir;
    } catch {
      return '';
    }
  };
  const norm = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const nosniffHeaders = { 'X-Content-Type-Options': 'nosniff' };

  protocol.handle(APP_PROTOCOL_SCHEME, async (request) => {
    let isDocumentRequest = request.destination === 'document';
    const failRequest = (status, body) =>
      isDocumentRequest
        ? Response.error()
        : new Response(body, { status, headers: nosniffHeaders });

    try {
      const method = (request.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        return new Response('Method Not Allowed', {
          status: 405,
          headers: { Allow: 'GET, HEAD', ...nosniffHeaders },
        });
      }

      const parsed = new URL(request.url);
      if (!isAppOriginUrl(parsed)) {
        return failRequest(403, 'Forbidden');
      }

      let decodedPath;
      try {
        decodedPath = decodeURIComponent(parsed.pathname);
      } catch {
        return failRequest(403, 'Forbidden');
      }

      if (decodedPath.includes('\0') || decodedPath.includes('\\') || decodedPath.includes(':')) {
        return failRequest(403, 'Forbidden');
      }

      let relPath = decodedPath.replace(/^\/+/, '');
      if (!relPath) {
        relPath = 'index.html';
      }
      if (relPath === 'index.html') {
        isDocumentRequest = true;
      }

      const currentRealDistDir = ensureRealDistSteamDir();
      const resolved = path.resolve(distSteamDir, relPath);
      const relFromDist = path.relative(norm(distSteamDir), norm(resolved));
      if (isPathOutsideBase(relFromDist)) {
        return failRequest(403, 'Forbidden');
      }

      if (!currentRealDistDir || !fs.existsSync(resolved)) {
        return failRequest(404, 'Not Found');
      }

      const realResolved = fs.realpathSync(resolved);
      const realRel = path.relative(norm(currentRealDistDir), norm(realResolved));
      if (isPathOutsideBase(realRel)) {
        return failRequest(403, 'Forbidden');
      }

      const stat = await fs.promises.stat(realResolved);
      if (!stat.isFile()) {
        return failRequest(404, 'Not Found');
      }
      await fs.promises.access(realResolved, fs.constants.R_OK);

      const ext = path.extname(realResolved).toLowerCase();
      const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';
      const fileSize = stat.size;
      const baseHeaders = {
        'Accept-Ranges': 'bytes',
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        ...(ext === '.html'
          ? { 'Content-Security-Policy': APP_HTML_CSP }
          : ext === '.svg'
            ? { 'Content-Security-Policy': APP_SVG_CSP }
            : {}),
      };
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const parsedRange = parseSingleByteRange(rangeHeader, fileSize);
        if (parsedRange && !parsedRange.unsupported) {
          if (parsedRange.invalid) {
            return new Response(null, {
              status: 416,
              headers: {
                'Accept-Ranges': 'bytes',
                'Content-Range': `bytes */${fileSize}`,
                'X-Content-Type-Options': 'nosniff',
              },
            });
          }
          const { start, end } = parsedRange;
          const headers = {
            ...baseHeaders,
            'Content-Length': String(end - start + 1),
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          };
          if (method === 'HEAD') {
            return new Response(null, { status: 206, headers });
          }
          return new Response(Readable.toWeb(fs.createReadStream(realResolved, { start, end })), {
            status: 206,
            headers,
          });
        }
      }

      const headers = {
        ...baseHeaders,
        'Content-Length': String(fileSize),
      };
      if (method === 'HEAD') {
        return new Response(null, { status: 200, headers });
      }
      return new Response(Readable.toWeb(fs.createReadStream(realResolved)), {
        status: 200,
        headers,
      });
    } catch {
      return failRequest(404, 'Not Found');
    }
  });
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
  rendererLoaded = false;
  const safeDevUrl = !app.isPackaged && devUrl ? devUrl : '';
  const targetUrl = safeDevUrl || `${APP_PROTOCOL_ORIGIN}/index.html`;
  const loader = win.loadURL(targetUrl);
  Promise.resolve(loader).catch((err) => {
    console.error('[FurryTown] Entry load promise rejected:', err);
  });
}

function createMainWindow() {
  allowWindowClose = false;
  isAppQuitting = false;
  prepareQuitInFlight = false;
  isShowingRecoveryDialog = false;
  windowStateRestored = false;
  restoringFullScreenUntil = 0;
  rendererLoaded = false;
  if (prepareQuitTimer) {
    clearTimeout(prepareQuitTimer);
    prepareQuitTimer = null;
  }

  const iconPath = resolveAppIconPath();
  const savedState = loadWindowState();
  const matchedDisplay = savedState.bounds
    ? screen.getDisplayMatching(savedState.bounds)
    : screen.getPrimaryDisplay();
  const workArea =
    (matchedDisplay && matchedDisplay.workArea) ||
    (screen.getPrimaryDisplay() && screen.getPrimaryDisplay().workArea) ||
    null;
  const minWidth =
    workArea && workArea.width > 0
      ? Math.min(WINDOW_MIN_WIDTH, workArea.width)
      : WINDOW_MIN_WIDTH;
  const minHeight =
    workArea && workArea.height > 0
      ? Math.min(WINDOW_MIN_HEIGHT, workArea.height)
      : WINDOW_MIN_HEIGHT;
  const boundsOpts = savedState.bounds
    ? {
        x: savedState.bounds.x,
        y: savedState.bounds.y,
        width: savedState.bounds.width,
        height: savedState.bounds.height,
      }
    : {
        width:
          workArea && workArea.width > 0
            ? Math.min(WINDOW_DEFAULT_WIDTH, workArea.width)
            : WINDOW_DEFAULT_WIDTH,
        height:
          workArea && workArea.height > 0
            ? Math.min(WINDOW_DEFAULT_HEIGHT, workArea.height)
            : WINDOW_DEFAULT_HEIGHT,
        center: true,
      };

  mainWindow = new BrowserWindow({
    ...boundsOpts,
    minWidth,
    minHeight,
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
      devTools: !app.isPackaged,
    },
  });

  const restoreWindowPresentation = () => {
    if (!mainWindow || mainWindow.isDestroyed() || windowStateRestored) return;
    if (savedState.bounds) {
      mainWindow.setBounds(savedState.bounds);
    }
    if (!mainWindow.isVisible()) {
      mainWindow.show();
    }
    if (savedState.isMaximized) {
      mainWindow.maximize();
    }
    if (savedState.isFullScreen) {
      restoringFullScreenUntil = Date.now() + 1200;
      mainWindow.setFullScreen(true);
    }
    windowStateRestored = true;
  };

  mainWindow.once('ready-to-show', () => {
    restoreWindowPresentation();
  });

  mainWindow.webContents.on('did-start-navigation', (event, _url, isInPlace, isMainFrame) => {
    const inPlace =
      typeof isInPlace === 'boolean' ? isInPlace : Boolean(event && event.isInPlace);
    const mainFrame =
      typeof isMainFrame === 'boolean' ? isMainFrame : Boolean(event && event.isMainFrame);
    if (mainFrame && !inPlace) {
      rendererLoaded = false;
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    rendererLoaded = true;
    if (!windowStateRestored) {
      restoreWindowPresentation();
    }
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()) {
      mainWindow.webContents.send('desktop:fullscreenChanged', true);
    }
  });

  mainWindow.setMenuBarVisibility(false);

  // Persist window bounds/state & broadcast native fullscreen changes to renderer
  mainWindow.on('resize', scheduleSaveWindowState);
  mainWindow.on('move', scheduleSaveWindowState);
  mainWindow.on('maximize', scheduleSaveWindowState);
  mainWindow.on('unmaximize', scheduleSaveWindowState);
  mainWindow.on('enter-full-screen', () => {
    restoringFullScreenUntil = 0;
    scheduleSaveWindowState();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:fullscreenChanged', true);
    }
  });
  mainWindow.on('leave-full-screen', () => {
    restoringFullScreenUntil = 0;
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
      !input.meta &&
      !input.shift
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
    openSafeExternalUrl(externalUrl);
    return { action: 'deny' };
  });

  const devUrl = resolveAllowedDevUrl();
  const allowedDevOrigin = getAllowedDevOrigin(devUrl);
  activeAllowedDevOrigin = allowedDevOrigin;

  // Lock navigation, subframe navigation & redirects to prevent unintended external or file:// page loads inside the game shell
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedNavigationUrl(targetUrl, allowedDevOrigin)) {
      event.preventDefault();
      openSafeExternalUrl(targetUrl);
    }
  });

  mainWindow.webContents.on('will-frame-navigate', (event, targetUrl) => {
    const navUrl =
      typeof targetUrl === 'string'
        ? targetUrl
        : event && typeof event.url === 'string'
          ? event.url
          : '';
    if (!isAllowedNavigationUrl(navUrl, allowedDevOrigin)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('will-redirect', (event, targetUrl, _isInPlace, isMainFrame) => {
    const redirectUrl =
      typeof targetUrl === 'string'
        ? targetUrl
        : event && typeof event.url === 'string'
          ? event.url
          : '';
    const mainFrame =
      typeof isMainFrame === 'boolean'
        ? isMainFrame
        : Boolean(event && event.isMainFrame);
    if (!isAllowedNavigationUrl(redirectUrl, allowedDevOrigin)) {
      event.preventDefault();
      if (mainFrame) {
        openSafeExternalUrl(redirectUrl);
      }
    }
  });

  // Main-frame load failure recovery so Steam users never get stuck on a silent blank window
  mainWindow.webContents.on(
    'did-fail-load',
    async (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (allowWindowClose) return;
      if (prepareQuitInFlight) {
        finalizeWindowClose();
        return;
      }
      if (isAppQuitting) return;
      if (!isMainFrame || errorCode === -3) return; // Ignore subframes & ERR_ABORTED
      rendererLoaded = false;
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
    if (allowWindowClose) return;
    if (prepareQuitInFlight) {
      finalizeWindowClose();
      return;
    }
    if (isAppQuitting) return;
    rendererLoaded = false;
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
      !rendererLoaded ||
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
    restoringFullScreenUntil = 0;
    rendererLoaded = false;
    activeAllowedDevOrigin = '';
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// 5. IPC Bridge Handlers
// ---------------------------------------------------------------------------

function registerIpcHandlers() {
  ipcMain.on('desktop:quit', (event) => {
    if (!isTrustedIpcEvent(event)) return;
    app.quit();
  });
  ipcMain.on('desktop:quitReady', (event) => {
    if (!isTrustedIpcEvent(event)) return;
    if (prepareQuitInFlight) {
      finalizeWindowClose();
    }
  });

  ipcMain.handle('desktop:toggleFullscreen', (event) => {
    if (!isTrustedIpcEvent(event)) return false;
    return toggleWindowFullscreen();
  });

  ipcMain.handle('desktop:isFullscreen', (event) => {
    if (!isTrustedIpcEvent(event)) return false;
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen());
  });
  ipcMain.on('desktop:isFullscreenSync', (event) => {
    if (!isTrustedIpcEvent(event)) {
      event.returnValue = false;
      return;
    }
    event.returnValue = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen());
  });

  ipcMain.handle('steam:getStatus', (event) => {
    if (!isTrustedIpcEvent(event)) return null;
    return buildSteamStatusPayload();
  });
  ipcMain.on('steam:getStatusSync', (event) => {
    if (!isTrustedIpcEvent(event)) {
      event.returnValue = null;
      return;
    }
    event.returnValue = buildSteamStatusPayload();
  });

  ipcMain.handle('steam:unlockAchievement', (event, achievementId) => {
    if (!isTrustedIpcEvent(event)) {
      return { ok: false, steamConnected: false, achievementId: '' };
    }
    const id = typeof achievementId === 'string' ? achievementId.trim() : '';
    if (!id || !ACHIEVEMENT_ID_RE.test(id)) {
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

  ipcMain.handle('steam:setRichPresence', (event, zoneLabel) => {
    if (!isTrustedIpcEvent(event)) return false;
    const label = sanitizeRichPresenceLabel(zoneLabel);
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

  ipcMain.handle('steam:cloudSave', (event, filename, content) => {
    if (!isTrustedIpcEvent(event)) {
      return { ok: false, viaSteamCloud: false, error: 'UNTRUSTED_IPC_SENDER' };
    }
    return writeCloudSave(filename, content);
  });

  ipcMain.handle('steam:cloudLoad', (event, filename) => {
    if (!isTrustedIpcEvent(event)) {
      return { ok: false, content: null, viaSteamCloud: false, error: 'UNTRUSTED_IPC_SENDER' };
    }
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

process.on('uncaughtException', (err) => {
  try {
    console.error('[FurryTown] Uncaught exception in main process:', err);
  } catch {
    // Ignore logging errors
  }
});

process.on('unhandledRejection', (reason) => {
  try {
    console.error('[FurryTown] Unhandled promise rejection in main process:', reason);
  } catch {
    // Ignore logging errors
  }
});

if (gotSingleInstanceLock) {
  app
    .whenReady()
    .then(() => {
      if (session && session.defaultSession) {
        const ALLOWED_SESSION_PERMISSIONS = new Set(['fullscreen', 'clipboard-sanitized-write']);
        session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
          const isMain = Boolean(
            mainWindow && !mainWindow.isDestroyed() && wc === mainWindow.webContents
          );
          const requestingUrl =
            (details && typeof details.requestingUrl === 'string' && details.requestingUrl) ||
            (wc && typeof wc.getURL === 'function' ? wc.getURL() : '');
          cb(
            isMain &&
              ALLOWED_SESSION_PERMISSIONS.has(permission) &&
              isAllowedNavigationUrl(requestingUrl)
          );
        });
        session.defaultSession.setPermissionCheckHandler(
          (webContents, permission, requestingOrigin, details) => {
            if (!ALLOWED_SESSION_PERMISSIONS.has(permission)) return false;
            if (!mainWindow || mainWindow.isDestroyed()) return false;
            if (webContents && webContents !== mainWindow.webContents) {
              return false;
            }
            const origin =
              (typeof requestingOrigin === 'string' && requestingOrigin) ||
              (details && typeof details.securityOrigin === 'string' && details.securityOrigin) ||
              (webContents && typeof webContents.getURL === 'function' ? webContents.getURL() : '');
            return Boolean(origin) && isAllowedNavigationUrl(origin);
          }
        );
      }
      if (process.platform === 'darwin') {
        Menu.setApplicationMenu(
          Menu.buildFromTemplate([
            {
              label: app.name,
              submenu: [{ role: 'quit' }],
            },
            {
              label: 'Edit',
              submenu: [
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' },
              ],
            },
          ])
        );
      } else {
        Menu.setApplicationMenu(null);
      }
      registerAppProtocolHandler();
      registerIpcHandlers();
      createMainWindow();

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          createMainWindow();
        }
      });
    })
    .catch((err) => {
      console.error('[FurryTown] Failed during app.whenReady bootstrap:', err);
    });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
