/**
 * Steam / Electron Desktop Bridge for 《福瑞小镇》 (Furry Town).
 *
 * Bridges `window.furryTownDesktop` (exposed by `desktop/preload.cjs`) with
 * safe browser fallbacks so Web, Steam Preview, and Electron Steam builds
 * share one clean runtime API.
 */

import { EDITION, requestDesktopAppQuit } from './editionConfig';
import { invalidateGameSettingsCache } from './gameSettings';
import { invalidateCustomMuralCache } from './pixelMural';
import { getActiveSaveSlotMeta, hasAnyPopulatedSaveSlot } from './saveSlotManager';
import {
  applyCompactSyncData,
  exportCompactSyncCode,
  getLastApplyCompactSyncStatus,
  previewCompactSyncCode,
  reloadAllAudioPersistence,
} from './saveSyncCodec';
import { getAllAchievementStatuses } from './townAchievements';

export interface DesktopSteamRawStatus {
  isElectron?: boolean;
  steamConnected?: boolean;
  playerName?: string;
  appId?: number;
  fullscreen?: boolean;
}

export interface DesktopCloudSaveResult {
  ok: boolean;
  viaSteamCloud?: boolean;
  steamCloudAttempted?: boolean;
  steamCloudFailed?: boolean;
  path?: string;
  error?: string;
}

export interface DesktopCloudLoadResult {
  ok: boolean;
  content?: string | null;
  viaSteamCloud?: boolean;
  error?: string;
}

export interface DesktopAchievementResult {
  ok: boolean;
  steamConnected?: boolean;
  achievementId?: string;
}

export interface FurryTownDesktopAPI {
  isElectron?: boolean;
  platform?: string;
  quit?: () => void;
  toggleFullscreen?: () => Promise<boolean>;
  isFullscreen?: () => Promise<boolean>;
  isFullscreenSync?: () => boolean;
  getStatus?: () => Promise<DesktopSteamRawStatus>;
  getStatusSync?: () => DesktopSteamRawStatus;
  unlockAchievement?: (
    achievementId: string
  ) => Promise<DesktopAchievementResult | boolean>;
  setRichPresence?: (zoneLabel: string) => Promise<boolean> | void;
  cloudSave?: (
    filename: string,
    content: string
  ) => Promise<DesktopCloudSaveResult | boolean>;
  cloudLoad?: (
    filename: string
  ) => Promise<DesktopCloudLoadResult | string | null>;
  onFullscreenChange?: (cb: (fullscreen: boolean) => void) => () => void;
  onPrepareQuit?: (cb: () => void) => () => void;
  notifyQuitReady?: () => void;
}

declare global {
  interface Window {
    furryTownDesktop?: FurryTownDesktopAPI;
  }
}

export interface SteamBridgeStatus {
  isElectron: boolean;
  steamConnected: boolean;
  playerName: string;
  appId: number;
  cloudSyncedAt: number | null;
  fullscreen: boolean;
  modeLabel: string;
}

const CLOUD_SYNCED_AT_STORAGE_KEY = 'furry_town_cloud_synced_at_v1';
const CLOUD_SAVE_FILENAME = 'furry_town_cloud_v1.ddc';
const DEFAULT_DEV_APP_ID = 480;
const MAX_ACH_RETRIES = 2;
const ACH_RETRY_COOLDOWN_MS = 60_000;

const unlockedCache = new Set<string>();
const unlockingInFlight = new Set<string>();
const achievementFailureTracker = new Map<string, { failures: number; nextRetryAt: number }>();
let lastRichPresenceLabel = '';
let lastCloudSyncedAtCache: number | null = readStoredCloudSyncedAt();
let cloudOpInFlight = false;
let activeCloudOpPromise: Promise<unknown> | null = null;
let lastSteamCloudError: string | null = null;

export function getLastSteamCloudError(): string | null {
  return lastSteamCloudError;
}

const prepareQuitCallbacks = new Set<() => Promise<void> | void>();
let sharedPrepareQuitUnsub: (() => void) | null = null;
let prepareQuitDispatching = false;

function withIpcTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timer = null;
      reject(new Error(`IPC_TIMEOUT_${ms}MS`));
    }, ms);
  });
  return Promise.race([Promise.resolve(promise), timeoutPromise]).finally(() => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  });
}

function getDesktopApi(): FurryTownDesktopAPI | undefined {
  try {
    if (typeof window === 'undefined') return undefined;
    return window.furryTownDesktop;
  } catch {
    return undefined;
  }
}

function readStoredCloudSyncedAt(): number | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(CLOUD_SYNCED_AT_STORAGE_KEY);
    if (!raw) return null;
    const ts = Number(raw);
    return Number.isFinite(ts) && ts > 0 ? ts : null;
  } catch {
    return null;
  }
}

function writeStoredCloudSyncedAt(ts: number): void {
  if (!Number.isFinite(ts) || ts <= 0) return;
  lastCloudSyncedAtCache = ts;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CLOUD_SYNCED_AT_STORAGE_KEY, String(ts));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function isAppFullscreen(): boolean {
  const api = getDesktopApi();
  if (typeof api?.isFullscreenSync === 'function') {
    try {
      return Boolean(api.isFullscreenSync());
    } catch {
      // Fall through to DOM check
    }
  }
  try {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      return true;
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return Boolean(window.matchMedia('(display-mode: fullscreen)')?.matches);
    }
  } catch {
    // Ignore DOM access errors in non-browser runtimes
  }
  return false;
}

export function getSteamBridgeStatus(): SteamBridgeStatus {
  const api = getDesktopApi();
  const isElectron = Boolean(api && (api.isElectron ?? true));

  if (isElectron && typeof api?.getStatusSync === 'function') {
    try {
      const raw = api.getStatusSync();
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const steamConnected = raw.steamConnected === true;
        const playerName =
          typeof raw.playerName === 'string' && raw.playerName.trim()
            ? raw.playerName.trim()
            : steamConnected
            ? 'Steam 旅人'
            : '离线旅人';
        const appId =
          typeof raw.appId === 'number' && Number.isFinite(raw.appId) && raw.appId >= 0
            ? Math.floor(raw.appId)
            : DEFAULT_DEV_APP_ID;
        const fs =
          typeof raw.fullscreen === 'boolean' ? raw.fullscreen : isAppFullscreen();

        return {
          isElectron: true,
          steamConnected,
          playerName,
          appId,
          cloudSyncedAt: lastCloudSyncedAtCache,
          fullscreen: fs,
          modeLabel: steamConnected ? 'Steam 桌面版 · 已连接' : '桌面版 · 离线模式',
        };
      }
    } catch {
      // Fallback to basic Electron offline status
    }
  }

  const fullscreen = isAppFullscreen();

  if (isElectron) {
    return {
      isElectron: true,
      steamConnected: false,
      playerName: '离线旅人',
      appId: DEFAULT_DEV_APP_ID,
      cloudSyncedAt: lastCloudSyncedAtCache,
      fullscreen,
      modeLabel: '桌面版 · 离线模式',
    };
  }

  return {
    isElectron: false,
    steamConnected: false,
    playerName: '浏览器旅人',
    appId: DEFAULT_DEV_APP_ID,
    cloudSyncedAt: lastCloudSyncedAtCache,
    fullscreen,
    modeLabel: EDITION.isSteam ? 'Steam 预览 · 浏览器' : '浏览器模式',
  };
}

/**
 * Reads all unlocked global achievements and pushes them (`FT_ACH_<ID>`)
 * to the Electron/Steam bridge (deduplicated per session via `unlockedCache`).
 */
export async function syncAchievementsToSteam(): Promise<{
  pushed: number;
  steamConnected: boolean;
}> {
  const status = getSteamBridgeStatus();
  const api = getDesktopApi();

  if (!api || typeof api.unlockAchievement !== 'function') {
    return { pushed: 0, steamConnected: false };
  }

  // In offline desktop mode, skip IPC loop cleanly instead of spamming main process
  if (typeof api.getStatusSync === 'function' && !status.steamConnected) {
    return { pushed: 0, steamConnected: false };
  }

  let statuses: ReturnType<typeof getAllAchievementStatuses> = [];
  try {
    statuses = getAllAchievementStatuses();
  } catch {
    return { pushed: 0, steamConnected: status.steamConnected };
  }

  let pushed = 0;
  let connected = status.steamConnected;

  for (const st of statuses) {
    if (!st || !st.unlocked) continue;
    const rawId = typeof st.def?.id === 'string' ? st.def.id.trim() : '';
    if (!rawId) continue;
    const steamAchId = `FT_ACH_${rawId.toUpperCase()}`;
    if (unlockedCache.has(steamAchId) || unlockingInFlight.has(steamAchId)) continue;

    const failState = achievementFailureTracker.get(steamAchId);
    if (
      failState &&
      (failState.failures >= MAX_ACH_RETRIES || Date.now() < failState.nextRetryAt)
    ) {
      continue;
    }

    unlockingInFlight.add(steamAchId);
    try {
      const res = await withIpcTimeout(api.unlockAchievement(steamAchId), 3000);
      if (res && typeof res === 'object' && res.steamConnected === false) {
        connected = false;
        break;
      }
      const ok = typeof res === 'boolean' ? res : Boolean(res && res.ok);
      if (ok) {
        achievementFailureTracker.delete(steamAchId);
        unlockedCache.add(steamAchId);
        pushed += 1;
      } else {
        const prev = achievementFailureTracker.get(steamAchId);
        achievementFailureTracker.set(steamAchId, {
          failures: (prev?.failures ?? 0) + 1,
          nextRetryAt: Date.now() + ACH_RETRY_COOLDOWN_MS,
        });
      }
    } catch {
      const prev = achievementFailureTracker.get(steamAchId);
      achievementFailureTracker.set(steamAchId, {
        failures: (prev?.failures ?? 0) + 1,
        nextRetryAt: Date.now() + ACH_RETRY_COOLDOWN_MS,
      });
    } finally {
      unlockingInFlight.delete(steamAchId);
    }
  }

  return {
    pushed,
    steamConnected: connected,
  };
}

/**
 * Updates Steam Rich Presence status label (no-op outside Electron/Steam).
 */
export function updateSteamRichPresence(zoneLabel: string): void {
  const api = getDesktopApi();
  if (!api || typeof api.setRichPresence !== 'function') return;
  if (typeof api.getStatusSync === 'function' && !getSteamBridgeStatus().steamConnected) {
    return;
  }
  const label = typeof zoneLabel === 'string' ? zoneLabel.trim() : '';
  if (!label || label === lastRichPresenceLabel) return;
  lastRichPresenceLabel = label;
  try {
    const maybePromise = api.setRichPresence(label);
    if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
      void (maybePromise as Promise<unknown>)
        .then((res) => {
          if (res === false && lastRichPresenceLabel === label) {
            lastRichPresenceLabel = '';
          }
        })
        .catch(() => {
          if (lastRichPresenceLabel === label) {
            lastRichPresenceLabel = '';
          }
        });
    }
  } catch {
    if (lastRichPresenceLabel === label) {
      lastRichPresenceLabel = '';
    }
  }
}

export interface PushSteamCloudOptions {
  waitForInFlight?: boolean;
  forceEmpty?: boolean;
  timeoutMs?: number;
}

const DEFAULT_CLOUD_SAVE_TIMEOUT_MS = 5000;
const QUIT_CLOUD_SAVE_TIMEOUT_MS = 2200;

/**
 * Exports a compact CRC32-verified sync code from `saveSyncCodec.ts` and writes
 * it via Electron's `cloudSave` bridge (Steam Cloud or local `userData/saves/`).
 */
export async function pushSteamCloudBackup(
  opts?: PushSteamCloudOptions
): Promise<boolean> {
  const startedAt = Date.now();
  const totalBudgetMs =
    typeof opts?.timeoutMs === 'number' &&
    Number.isFinite(opts.timeoutMs) &&
    opts.timeoutMs > 0
      ? Math.max(100, Math.floor(opts.timeoutMs))
      : prepareQuitDispatching
      ? QUIT_CLOUD_SAVE_TIMEOUT_MS
      : DEFAULT_CLOUD_SAVE_TIMEOUT_MS;
  const getRemainingBudgetMs = () => totalBudgetMs - (Date.now() - startedAt);

  const shouldWait = Boolean(opts?.waitForInFlight || prepareQuitDispatching);
  let waitAttempts = 0;
  while (cloudOpInFlight && shouldWait && activeCloudOpPromise && waitAttempts < 3) {
    const remaining = getRemainingBudgetMs();
    if (remaining <= 0) {
      lastSteamCloudError = `IPC_TIMEOUT_${totalBudgetMs}MS`;
      return false;
    }
    waitAttempts += 1;
    try {
      await withIpcTimeout(activeCloudOpPromise, remaining);
    } catch {
      if (getRemainingBudgetMs() <= 0) {
        lastSteamCloudError = `IPC_TIMEOUT_${totalBudgetMs}MS`;
        return false;
      }
      // Ignore prior op failure so final backup can still proceed
    }
  }
  if (cloudOpInFlight) {
    lastSteamCloudError =
      getRemainingBudgetMs() <= 0 ? `IPC_TIMEOUT_${totalBudgetMs}MS` : 'IN_FLIGHT';
    return false;
  }

  const api = getDesktopApi();
  if (!api || typeof api.cloudSave !== 'function') {
    lastSteamCloudError = 'NOT_ELECTRON';
    return false;
  }

  // Note: exportCompactSyncCode only exports the active slot's live keys (excluding slot envelopes),
  // so both getActiveSaveSlotMeta().empty AND !hasAnyPopulatedSaveSlot() must block overwriting Steam Cloud.
  const allowEmpty = Boolean(opts?.forceEmpty) && !prepareQuitDispatching;
  if (!allowEmpty && (getActiveSaveSlotMeta().empty || !hasAnyPopulatedSaveSlot())) {
    lastSteamCloudError = 'EMPTY_INSTALL';
    return false;
  }

  cloudOpInFlight = true;
  lastSteamCloudError = null;
  let opPromise!: Promise<boolean>;
  opPromise = (async () => {
    try {
      const exportBudgetMs = getRemainingBudgetMs();
      if (exportBudgetMs <= 0) {
        lastSteamCloudError = `IPC_TIMEOUT_${totalBudgetMs}MS`;
        return false;
      }
      const { code, keyCount } = await withIpcTimeout(exportCompactSyncCode(), exportBudgetMs);
      if (!code || (!allowEmpty && keyCount === 0)) {
        lastSteamCloudError = 'EMPTY_INSTALL';
        return false;
      }
      const ipcBudgetMs = getRemainingBudgetMs();
      if (ipcBudgetMs <= 0) {
        lastSteamCloudError = `IPC_TIMEOUT_${totalBudgetMs}MS`;
        return false;
      }
      const res = await withIpcTimeout(api.cloudSave!(CLOUD_SAVE_FILENAME, code), ipcBudgetMs);
      const status = getSteamBridgeStatus();
      const resObj = res && typeof res === 'object' ? res : null;
      const ok = typeof res === 'boolean' ? res : Boolean(resObj && resObj.ok);
      if (ok) {
        const steamCloudFallback = Boolean(
          resObj &&
            (resObj.steamCloudFailed ||
              (status.steamConnected && !resObj.viaSteamCloud))
        );
        if (steamCloudFallback) {
          lastSteamCloudError = 'STEAM_CLOUD_FALLBACK_LOCAL';
          return false;
        }
        lastSteamCloudError = null;
        writeStoredCloudSyncedAt(Date.now());
        return true;
      }
      const errCode =
        resObj && typeof resObj.error === 'string' && resObj.error.trim()
          ? resObj.error.trim()
          : 'WRITE_FAILED';
      lastSteamCloudError = errCode;
      return false;
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      lastSteamCloudError = msg.startsWith('IPC_TIMEOUT_') ? msg : 'WRITE_FAILED';
      return false;
    } finally {
      cloudOpInFlight = false;
      if (activeCloudOpPromise === opPromise) {
        activeCloudOpPromise = null;
      }
    }
  })();
  activeCloudOpPromise = opPromise;
  return opPromise;
}

export interface SteamCloudPullResult {
  ok: boolean;
  message: string;
  keyCount?: number;
  exportedAt?: number;
  viaSteamCloud?: boolean;
}

/**
 * Loads the cloud backup file (`furry_town_cloud_v1.ddc`) via Electron's `cloudLoad`
 * bridge (Steam Cloud or local `userData/saves/`), validates its CRC32 checksum via
 * `previewCompactSyncCode()`, and atomically applies it with `applyCompactSyncData()`.
 */
export async function pullSteamCloudBackup(): Promise<SteamCloudPullResult> {
  if (cloudOpInFlight) {
    lastSteamCloudError = 'IN_FLIGHT';
    return {
      ok: false,
      message: '云存档同步正在进行中，请稍候',
    };
  }
  const api = getDesktopApi();
  if (!api || typeof api.cloudLoad !== 'function') {
    lastSteamCloudError = 'NOT_ELECTRON';
    return {
      ok: false,
      message: '当前为浏览器模式，请使用「跨设备同步码」导入存档',
    };
  }

  cloudOpInFlight = true;
  lastSteamCloudError = null;
  let opPromise!: Promise<SteamCloudPullResult>;
  opPromise = (async () => {
    try {
      const res = await withIpcTimeout(api.cloudLoad!(CLOUD_SAVE_FILENAME), 5000);
      let rawContent = '';
      let viaSteamCloud = false;

      if (typeof res === 'string') {
        rawContent = res.trim();
      } else if (res && typeof res === 'object') {
        viaSteamCloud = Boolean(res.viaSteamCloud);
        if (!res.ok && typeof res.error === 'string' && res.error.trim()) {
          lastSteamCloudError = res.error.trim();
          return {
            ok: false,
            message: `读取云端存档失败（${res.error.trim()}），本地原有存档已完整保留`,
          };
        }
        if (res.ok && typeof res.content === 'string') {
          rawContent = res.content.trim();
        }
      }

      if (!rawContent) {
        return {
          ok: false,
          message: '云端或本地备份目录中暂无可拉取的存档',
        };
      }

      const preview = await previewCompactSyncCode(rawContent);
      if (!preview.ok || !preview.data) {
        lastSteamCloudError = 'INVALID_SYNC_CODE';
        return {
          ok: false,
          message: preview.error || '云端存档校验未通过，已取消覆盖以保护本地进度',
        };
      }

      let slotWarning: string | null = null;
      const keyCount = applyCompactSyncData(preview.data, {
        onWarning: (w) => {
          slotWarning = w;
        },
      });
      if (keyCount <= 0) {
        const applyStatus = getLastApplyCompactSyncStatus();
        if (applyStatus.slotPersisted && !applyStatus.warning) {
          lastSteamCloudError = null;
          return {
            ok: false,
            message: '云端存档仅包含本机已配置的全局/设备偏好项，已保留本地设置且未改动现有存档',
          };
        }
        lastSteamCloudError = 'WRITE_FAILED';
        return {
          ok: false,
          message: applyStatus.warning || '本地存储不可用，未能恢复云端存档',
        };
      }
      invalidateGameSettingsCache();
      invalidateCustomMuralCache();
      reloadAllAudioPersistence();
      writeStoredCloudSyncedAt(Date.now());
      lastSteamCloudError = null;
      const baseMessage = viaSteamCloud
        ? `已从 Steam Cloud 拉取并恢复 ${keyCount} 项存档`
        : `已从桌面云备份恢复 ${keyCount} 项存档`;
      return {
        ok: true,
        message: slotWarning ? `${baseMessage}（${slotWarning}）` : baseMessage,
        keyCount,
        exportedAt: preview.exportedAt,
        viaSteamCloud,
      };
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message.trim() : '';
      if (msg.startsWith('IPC_TIMEOUT_') || /^[A-Z][A-Z0-9_]{2,63}$/.test(msg)) {
        lastSteamCloudError = msg;
      } else if (!lastSteamCloudError) {
        lastSteamCloudError = 'WRITE_FAILED';
      }
      return {
        ok: false,
        message: msg.startsWith('IPC_TIMEOUT_')
          ? '读取云端存档超时，本地原有存档已完整保留'
          : '拉取或写入云端存档失败，本地原有存档已完整保留',
      };
    } finally {
      cloudOpInFlight = false;
      if (activeCloudOpPromise === opPromise) {
        activeCloudOpPromise = null;
      }
    }
  })();
  activeCloudOpPromise = opPromise;
  return opPromise;
}

/**
 * Subscribes to native Electron fullscreen transitions (`enter-full-screen` /
 * `leave-full-screen`) and browser `fullscreenchange` events in one clean hook.
 */
export function subscribeDesktopFullscreenChange(
  cb: (fullscreen: boolean) => void
): () => void {
  if (typeof cb !== 'function') return () => {};
  const cleanups: Array<() => void> = [];
  const api = getDesktopApi();

  if (typeof api?.onFullscreenChange === 'function') {
    try {
      const unsub = api.onFullscreenChange((fs) => {
        try {
          cb(Boolean(fs));
        } catch {
          // Ignore callback errors
        }
      });
      if (typeof unsub === 'function') {
        cleanups.push(unsub);
      }
    } catch {
      // Ignore IPC listener errors
    }
  }

  try {
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onDomFs = () => {
        try {
          cb(isAppFullscreen());
        } catch {
          // Ignore callback errors
        }
      };
      document.addEventListener('fullscreenchange', onDomFs);
      cleanups.push(() => {
        try {
          document.removeEventListener('fullscreenchange', onDomFs);
        } catch {
          // Ignore cleanup errors
        }
      });
    }
  } catch {
    // Ignore DOM listener errors in non-browser runtimes
  }

  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(display-mode: fullscreen)');
      if (mql) {
        const onDisplayModeChange = () => {
          try {
            cb(isAppFullscreen());
          } catch {
            // Ignore callback errors
          }
        };
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', onDisplayModeChange);
          cleanups.push(() => {
            try {
              mql.removeEventListener('change', onDisplayModeChange);
            } catch {
              // Ignore cleanup errors
            }
          });
        } else if (typeof mql.addListener === 'function') {
          mql.addListener(onDisplayModeChange);
          cleanups.push(() => {
            try {
              mql.removeListener(onDisplayModeChange);
            } catch {
              // Ignore cleanup errors
            }
          });
        }
      }
    }
  } catch {
    // Ignore matchMedia listener errors in non-browser runtimes
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

/**
 * Registers a pre-quit hook invoked by Electron's `mainWindow.on('close')`
 * interceptor before shutdown. Automatically signals `notifyQuitReady()` once
 * the async callback settles.
 */
function ensureSharedPrepareQuitListener(api: FurryTownDesktopAPI): boolean {
  if (sharedPrepareQuitUnsub) return true;
  if (typeof api.onPrepareQuit !== 'function') return false;
  try {
    const unsub = api.onPrepareQuit(() => {
      if (prepareQuitDispatching) return;
      if (prepareQuitCallbacks.size === 0) {
        try {
          getDesktopApi()?.notifyQuitReady?.();
        } catch {
          // Ignore IPC errors
        }
        return;
      }
      prepareQuitDispatching = true;
      const hooks = Array.from(prepareQuitCallbacks);
      Promise.allSettled(
        hooks.map((fn) =>
          Promise.resolve().then(() => fn())
        )
      )
        .catch(() => {
          // Never stall shutdown on flush errors
        })
        .finally(() => {
          prepareQuitDispatching = false;
          try {
            getDesktopApi()?.notifyQuitReady?.();
          } catch {
            // Ignore IPC errors
          }
        });
    });
    sharedPrepareQuitUnsub = typeof unsub === 'function' ? unsub : () => {};
    return true;
  } catch {
    return false;
  }
}

const initialDesktopApi = getDesktopApi();
if (initialDesktopApi && typeof initialDesktopApi.onPrepareQuit === 'function') {
  ensureSharedPrepareQuitListener(initialDesktopApi);
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    sharedPrepareQuitUnsub?.();
    sharedPrepareQuitUnsub = null;
    prepareQuitCallbacks.clear();
  });
}

export function onDesktopPrepareQuit(
  cb: () => Promise<void> | void
): () => void {
  if (typeof cb !== 'function') return () => {};
  const api = getDesktopApi();
  if (!api || typeof api.onPrepareQuit !== 'function') {
    return () => {};
  }
  if (!ensureSharedPrepareQuitListener(api)) {
    return () => {};
  }

  prepareQuitCallbacks.add(cb);
  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    prepareQuitCallbacks.delete(cb);
  };
}

/**
 * Toggles fullscreen via Electron IPC when running in desktop shell,
 * or browser Fullscreen API otherwise. Returns the new fullscreen state.
 */
export async function toggleAppFullscreen(): Promise<boolean> {
  const api = getDesktopApi();
  if (typeof api?.toggleFullscreen === 'function') {
    try {
      const next = await withIpcTimeout(api.toggleFullscreen(), 2500);
      return Boolean(next);
    } catch {
      return isAppFullscreen();
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    if (document.fullscreenElement) {
      if (typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      }
      return false;
    }
    if (typeof document.documentElement?.requestFullscreen === 'function') {
      await document.documentElement.requestFullscreen();
      return true;
    }
    return false;
  } catch {
    try {
      return Boolean(document.fullscreenElement);
    } catch {
      return false;
    }
  }
}

/**
 * Cleanly exits the Electron desktop application if available.
 */
export function quitDesktopGame(): boolean {
  const api = getDesktopApi();
  if (typeof api?.quit === 'function') {
    try {
      api.quit();
      return true;
    } catch {
      return false;
    }
  }
  try {
    return requestDesktopAppQuit();
  } catch {
    return false;
  }
}
