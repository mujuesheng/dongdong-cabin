/**
 * Steam / Electron Desktop Bridge for 《福瑞小镇》 (Furry Town).
 *
 * Bridges `window.furryTownDesktop` (exposed by `desktop/preload.cjs`) with
 * safe browser fallbacks so Web, Steam Preview, and Electron Steam builds
 * share one clean runtime API.
 */

import { EDITION, requestDesktopAppQuit } from './editionConfig';
import { exportCompactSyncCode } from './saveSyncCodec';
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

const pushedAchievementIds = new Set<string>();
let lastCloudSyncedAtCache: number | null = readStoredCloudSyncedAt();

function getDesktopApi(): FurryTownDesktopAPI | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.furryTownDesktop;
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
  if (typeof document !== 'undefined') {
    return Boolean(document.fullscreenElement);
  }
  return false;
}

export function getSteamBridgeStatus(): SteamBridgeStatus {
  const api = getDesktopApi();
  const isElectron = Boolean(api && (api.isElectron ?? true));
  const fullscreen = isAppFullscreen();

  if (isElectron && typeof api?.getStatusSync === 'function') {
    try {
      const raw = api.getStatusSync();
      const steamConnected = Boolean(raw?.steamConnected);
      const playerName =
        typeof raw?.playerName === 'string' && raw.playerName.trim()
          ? raw.playerName.trim()
          : steamConnected
          ? 'Steam 旅人'
          : '离线旅人';
      const appId =
        typeof raw?.appId === 'number' && Number.isFinite(raw.appId) && raw.appId > 0
          ? Math.floor(raw.appId)
          : DEFAULT_DEV_APP_ID;
      const fs = typeof raw?.fullscreen === 'boolean' ? raw.fullscreen : fullscreen;

      return {
        isElectron: true,
        steamConnected,
        playerName,
        appId,
        cloudSyncedAt: lastCloudSyncedAtCache,
        fullscreen: fs,
        modeLabel: steamConnected ? 'Steam 桌面版 · 已连接' : '桌面版 · 离线模式',
      };
    } catch {
      // Fallback to basic Electron offline status
    }
  }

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
 * to the Electron/Steam bridge (deduplicated per session).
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

  const statuses = getAllAchievementStatuses();
  let pushed = 0;

  for (const st of statuses) {
    if (!st.unlocked) continue;
    const steamAchId = `FT_ACH_${st.def.id.toUpperCase()}`;
    if (pushedAchievementIds.has(steamAchId)) continue;

    try {
      const res = await api.unlockAchievement(steamAchId);
      const ok = typeof res === 'boolean' ? res : Boolean(res && res.ok);
      if (ok) {
        pushedAchievementIds.add(steamAchId);
        pushed += 1;
      }
    } catch {
      // Never block gameplay if Steam IPC fails
    }
  }

  return {
    pushed,
    steamConnected: status.steamConnected,
  };
}

/**
 * Updates Steam Rich Presence status label (no-op outside Electron/Steam).
 */
export function updateSteamRichPresence(zoneLabel: string): void {
  const api = getDesktopApi();
  if (!api || typeof api.setRichPresence !== 'function') return;
  const label = zoneLabel.trim();
  if (!label) return;
  try {
    const maybePromise = api.setRichPresence(label);
    if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
      void (maybePromise as Promise<unknown>).catch(() => {
        // Ignore IPC errors
      });
    }
  } catch {
    // Ignore errors
  }
}

/**
 * Exports a compact CRC32-verified sync code from `saveSyncCodec.ts` and writes
 * it via Electron's `cloudSave` bridge (Steam Cloud or local `userData/saves/`).
 */
export async function pushSteamCloudBackup(): Promise<boolean> {
  const api = getDesktopApi();
  if (!api || typeof api.cloudSave !== 'function') {
    return false;
  }

  try {
    const { code } = await exportCompactSyncCode();
    if (!code) return false;
    const res = await api.cloudSave(CLOUD_SAVE_FILENAME, code);
    const ok = typeof res === 'boolean' ? res : Boolean(res && res.ok);
    if (ok) {
      writeStoredCloudSyncedAt(Date.now());
    }
    return ok;
  } catch {
    return false;
  }
}

/**
 * Toggles fullscreen via Electron IPC when running in desktop shell,
 * or browser Fullscreen API otherwise. Returns the new fullscreen state.
 */
export async function toggleAppFullscreen(): Promise<boolean> {
  const api = getDesktopApi();
  if (typeof api?.toggleFullscreen === 'function') {
    try {
      const next = await api.toggleFullscreen();
      return Boolean(next);
    } catch {
      return isAppFullscreen();
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return false;
    }
    await document.documentElement.requestFullscreen();
    return true;
  } catch {
    return Boolean(document.fullscreenElement);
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
  return requestDesktopAppQuit();
}
