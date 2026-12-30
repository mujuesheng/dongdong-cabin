/**
 * Cross-device compact save sync codec for 《东东的小屋》.
 *
 * Format:
 *   - `DDC1-<8-HEX-CRC32>-<base64url>` — gzip-compressed UTF-8 JSON payload
 *     (uses native Web Streams `CompressionStream('gzip')` / `DecompressionStream('gzip')`)
 *   - `DDC0-<8-HEX-CRC32>-<base64url>` — uncompressed UTF-8 JSON payload fallback
 *     (100% compatible with browsers lacking CompressionStream)
 *
 * Strictly collects and restores only `dongdong_*` and `furry_town_*` localStorage keys.
 */

import { invalidateAnomalyTrainSaveCache } from './anomalyTrainData';
import { dungeonBgmEngine } from './dungeonBgm';
import { EDITION } from './editionConfig';
import { invalidateGameSettingsCache } from './gameSettings';
import { invalidateIndoorPropsStoryCache } from './hiResIndoorProps';
import { instanceAmbientAudio } from './instanceAmbientAudio';
import { invalidateLivingWorldSnapshotCache } from './livingNpcSchedule';
import { lyingFlatBgm } from './lyingFlatBgm';
import { invalidateMainStoryCache } from './mainStoryScript';
import { invalidateCustomMuralCache } from './pixelMural';
import { invalidateWorldLoreCache } from './storyArcs/worldLoreEggs';
import {
  DEVICE_CALIBRATED_PREF_KEYS,
  findCorruptedJsonEntries,
  isManagedSaveKey,
} from '../utils/saveIntegrity';
import {
  PASSIVE_BOOT_ONLY_KEYS,
  saveActiveSlotSnapshot,
  SLOT_PRESERVED_PREF_KEYS,
} from './saveSlotManager';
import { soundEngine } from './sound';
import { worldBgmEngine } from './worldBgm';

export const RELOAD_AUDIO_PREFS_EVENT = 'furrytown:reload-audio-prefs';

export function reloadAllAudioPersistence(): void {
  try {
    soundEngine.reloadPersistence();
  } catch {
    // Guard audio reload errors
  }
  try {
    worldBgmEngine.reloadPersistence();
  } catch {
    // Guard audio reload errors
  }
  try {
    dungeonBgmEngine.reloadPersistence();
  } catch {
    // Guard audio reload errors
  }
  try {
    lyingFlatBgm.reloadPersistence();
  } catch {
    // Guard audio reload errors
  }
  try {
    instanceAmbientAudio.reloadPersistence();
  } catch {
    // Guard audio reload errors
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent<{ directCalled: boolean }>(RELOAD_AUDIO_PREFS_EVENT, {
          detail: { directCalled: true },
        })
      );
    } catch {
      // Ignore environments without CustomEvent/dispatchEvent
    }
  }
}

const SYNC_APP_ID = 'dongdong-cabin';
const MAX_SYNC_CODE_CHARS = 4 * 1024 * 1024;
const MAX_SYNC_DECOMPRESSED_BYTES = 2 * 1024 * 1024;

const EXCLUDED_SECRET_KEYS: ReadonlySet<string> = new Set([
  'dongdong_demidovich_ai_cfg_v1',
]);

/**
 * Hardware/device-calibrated preferences that MUST NOT be exported in cross-device
 * sync codes and MUST NOT overwrite existing local values on import.
 */
export { DEVICE_CALIBRATED_PREF_KEYS };

const PRESERVED_IMPORT_PREF_KEYS: ReadonlySet<string> = new Set<string>([
  ...SLOT_PRESERVED_PREF_KEYS,
  ...DEVICE_CALIBRATED_PREF_KEYS,
  'furry_town_settings_v1',
  'furry_town_tracker_collapsed_v1',
  'furry_town_outdoor_show_tags_v1',
  'lying_flat_bgm_muted',
  'lying_flat_bgm_volume',
]);

export interface ApplyCompactSyncOptions {
  onWarning?: (warning: string) => void;
}

export interface ApplyCompactSyncStatus {
  restoredCount: number;
  slotPersisted: boolean;
  warning: string | null;
}

let lastApplyCompactSyncStatus: ApplyCompactSyncStatus = {
  restoredCount: 0,
  slotPersisted: true,
  warning: null,
};

export function getLastApplyCompactSyncStatus(): ApplyCompactSyncStatus {
  return { ...lastApplyCompactSyncStatus };
}

export type SyncCodeFormat = 'DDC1' | 'DDC0';

export interface ExportSyncCodeResult {
  code: string;
  keyCount: number;
  rawBytes: number;
  compactBytes: number;
  format: SyncCodeFormat;
  checksum: string;
}

export interface SyncCodePreviewResult {
  ok: boolean;
  error?: string;
  corruptedKeys?: string[];
  keyCount?: number;
  exportedAt?: number;
  data?: Record<string, string>;
  format?: SyncCodeFormat;
  checksum?: string;
  rawBytes?: number;
}

interface CompactSyncEnvelope {
  v: 1;
  a: typeof SYNC_APP_ID;
  t: number;
  d: Record<string, string>;
}

// ---------------------------------------------------------------------------
// IEEE 802.3 CRC32 (table-driven, deterministic across all JS runtimes)
// ---------------------------------------------------------------------------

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

function computeCrc32Hex(bytes: Uint8Array): string {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

// ---------------------------------------------------------------------------
// UTF-8 & Base64url helpers (chunked to avoid call-stack limits on large saves)
// ---------------------------------------------------------------------------

function encodeUtf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function toBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    let bin = '';
    for (let j = 0; j < slice.length; j++) {
      bin += String.fromCharCode(slice[j]);
    }
    parts.push(bin);
  }
  return btoa(parts.join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(b64url: string): Uint8Array | null {
  try {
    const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Native Gzip Compression / Decompression with graceful fallback
// ---------------------------------------------------------------------------

async function tryGzipCompress(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || typeof Blob === 'undefined' || typeof Response === 'undefined') {
    return null;
  }
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const stream = new Blob([copy]).stream().pipeThrough(new CompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function gzipDecompress(
  bytes: Uint8Array,
  maxBytes = MAX_SYNC_DECOMPRESSED_BYTES
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('DECOMPRESSION_UNSUPPORTED');
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel errors on aborted decompression stream
        }
        throw new Error('DECOMPRESSED_TOO_LARGE');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

// ---------------------------------------------------------------------------
// LocalStorage Scanner
// ---------------------------------------------------------------------------

function collectDongdongLocalStorage(): { data: Record<string, string>; keyCount: number } {
  const data: Record<string, string> = {};
  if (typeof window === 'undefined') {
    return { data, keyCount: 0 };
  }
  const keys: string[] = [];
  try {
    const storage = window.localStorage;
    if (!storage) {
      return { data, keyCount: 0 };
    }
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (
        key &&
        isManagedSaveKey(key) &&
        !EXCLUDED_SECRET_KEYS.has(key) &&
        !DEVICE_CALIBRATED_PREF_KEYS.has(key)
      ) {
        keys.push(key);
      }
    }
    keys.sort((a, b) => a.localeCompare(b));
    for (const key of keys) {
      const value = storage.getItem(key);
      if (value !== null) {
        data[key] = value;
      }
    }
  } catch {
    return { data: {}, keyCount: 0 };
  }
  return { data, keyCount: Object.keys(data).length };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Collects all `dongdong_*` and `furry_town_*` localStorage entries and encodes them into a
 * checksum-protected, compact cross-device sync code (`DDC1-...` gzip or
 * `DDC0-...` plain UTF-8 fallback).
 */
export async function exportCompactSyncCode(): Promise<ExportSyncCodeResult> {
  const { data, keyCount } = collectDongdongLocalStorage();
  const envelope: CompactSyncEnvelope = {
    v: 1,
    a: SYNC_APP_ID,
    t: Date.now(),
    d: data,
  };

  const jsonText = JSON.stringify(envelope);
  const rawUtf8 = encodeUtf8(jsonText);
  const rawBytes = rawUtf8.byteLength;

  const compressed = await tryGzipCompress(rawUtf8);
  const useGzip = compressed !== null && compressed.byteLength > 0;
  const format: SyncCodeFormat = useGzip ? 'DDC1' : 'DDC0';
  const payloadBytes = useGzip ? compressed : rawUtf8;

  const checksum = computeCrc32Hex(payloadBytes);
  const encodedBody = toBase64Url(payloadBytes);
  const code = `${format}-${checksum}-${encodedBody}`;

  return {
    code,
    keyCount,
    rawBytes,
    compactBytes: code.length,
    format,
    checksum,
  };
}

/**
 * Parses, verifies CRC32 checksum, decompresses (if `DDC1`), and validates a
 * pasted compact sync code without writing anything to `localStorage`.
 */
export async function previewCompactSyncCode(rawInput: string): Promise<SyncCodePreviewResult> {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: '请输入或粘贴完整的跨设备同步码（以 DDC1- 或 DDC0- 开头）。' };
  }
  const cleaned = rawInput.replace(/\s+/g, '');
  if (!cleaned) {
    return { ok: false, error: '请输入或粘贴完整的跨设备同步码（以 DDC1- 或 DDC0- 开头）。' };
  }
  if (cleaned.length > MAX_SYNC_CODE_CHARS) {
    return { ok: false, error: '同步码体积超出安全上限，已拦截解析以防止页面异常。' };
  }

  const match = /^(DDC[01])-([0-9a-fA-F]{8})-([A-Za-z0-9_-]+)$/.exec(cleaned);
  if (!match) {
    return {
      ok: false,
      error: '同步码格式无效：必须为 DDC1-<8位校验码>-<数据> 或 DDC0-<8位校验码>-<数据>。',
    };
  }

  const format = match[1] as SyncCodeFormat;
  const expectedChecksum = match[2].toUpperCase();
  const body = match[3];

  const payloadBytes = fromBase64Url(body);
  if (!payloadBytes || payloadBytes.byteLength === 0) {
    return { ok: false, error: '同步码 Base64url 数据段损坏，无法解码。' };
  }

  const actualChecksum = computeCrc32Hex(payloadBytes);
  if (actualChecksum !== expectedChecksum) {
    return {
      ok: false,
      error: `同步码 CRC32 校验未通过（期望 ${expectedChecksum}，实测 ${actualChecksum}），请确认复制完整未被截断。`,
    };
  }

  let utf8Bytes: Uint8Array;
  if (format === 'DDC1') {
    try {
      utf8Bytes = await gzipDecompress(payloadBytes, MAX_SYNC_DECOMPRESSED_BYTES);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'DECOMPRESSION_UNSUPPORTED') {
        return {
          ok: false,
          error: '当前浏览器不支持原生 gzip 解压（DecompressionStream），请更新浏览器或改用 JSON 备份文件导入。',
        };
      }
      if (msg === 'DECOMPRESSED_TOO_LARGE') {
        return {
          ok: false,
          error: '同步码解压后体积超出安全上限（2 MB），已拦截解析以防止异常数据导致页面崩溃。',
        };
      }
      return {
        ok: false,
        error: '同步码 gzip 解压失败，数据可能已损坏。',
      };
    }
  } else {
    if (payloadBytes.byteLength > MAX_SYNC_DECOMPRESSED_BYTES) {
      return {
        ok: false,
        error: '同步码数据体积超出安全上限（2 MB），已拦截解析以防止页面异常。',
      };
    }
    utf8Bytes = payloadBytes;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeUtf8(utf8Bytes));
  } catch {
    return { ok: false, error: '同步码内部 JSON 解析失败，内容已损坏。' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '同步码结构异常，缺少合法存档对象。' };
  }

  const rec = parsed as Record<string, unknown>;
  if (rec.v !== undefined && rec.v !== 1) {
    return { ok: false, error: '同步码版本不受支持，请升级应用后重试' };
  }
  const appId = rec.a ?? rec.app;
  if (appId !== SYNC_APP_ID) {
    return {
      ok: false,
      error: `同步码应用标识不匹配（非${EDITION.isPureGame ? '《福瑞小镇》' : '《东东的小屋》'}官方同步码）。`,
    };
  }

  const rawDict = rec.d ?? rec.data;
  if (!rawDict || typeof rawDict !== 'object' || Array.isArray(rawDict)) {
    return { ok: false, error: '同步码缺少有效的存档字典内容。' };
  }

  const safeData: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawDict as Record<string, unknown>)) {
    if (
      typeof k === 'string' &&
      isManagedSaveKey(k) &&
      !EXCLUDED_SECRET_KEYS.has(k) &&
      !DEVICE_CALIBRATED_PREF_KEYS.has(k) &&
      typeof v === 'string'
    ) {
      safeData[k] = v;
    }
  }

  const keyCount = Object.keys(safeData).length;
  if (keyCount === 0) {
    return {
      ok: false,
      error: EDITION.isPureGame
        ? '未检测到有效的福瑞小镇存档键，请确认同步码内容完整。'
        : '该同步码中不包含任何合法的 dongdong_* / furry_town_* 存档条目。',
    };
  }

  const corruptedKeys = findCorruptedJsonEntries(safeData);
  if (corruptedKeys.length > 0) {
    const previewList =
      corruptedKeys.length <= 3
        ? corruptedKeys.join('、')
        : `${corruptedKeys.slice(0, 3).join('、')} 等 ${corruptedKeys.length} 项`;
    return {
      ok: false,
      error: `同步码内部存档损坏：检测到 ${corruptedKeys.length} 项异常 JSON 条目（${previewList}），已拦截导入以保护当前存档。`,
      corruptedKeys,
    };
  }

  let exportedAt: number | undefined;
  if (typeof rec.t === 'number' && Number.isFinite(rec.t) && rec.t > 0) {
    exportedAt = rec.t;
  } else if (typeof rec.exportedAt === 'string') {
    const ts = Date.parse(rec.exportedAt);
    if (!Number.isNaN(ts)) exportedAt = ts;
  }

  return {
    ok: true,
    keyCount,
    exportedAt,
    data: safeData,
    format,
    checksum: actualChecksum,
    rawBytes: utf8Bytes.byteLength,
  };
}

function invalidateAllSyncedCaches(): void {
  invalidateCustomMuralCache();
  invalidateGameSettingsCache();
  invalidateAnomalyTrainSaveCache();
  invalidateMainStoryCache();
  invalidateWorldLoreCache();
  invalidateIndoorPropsStoryCache();
  invalidateLivingWorldSnapshotCache();
  reloadAllAudioPersistence();
}

/**
 * Safely writes validated `dongdong_*` and `furry_town_*` entries into `localStorage`.
 * Snapshots existing managed keys in memory first and rolls back atomically on failure
 * (such as a mid-loop QuotaExceededError). Returns the exact number of restored keys.
 */
export function applyCompactSyncData(
  data: Record<string, string>,
  options?: ApplyCompactSyncOptions
): number {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    lastApplyCompactSyncStatus = {
      restoredCount: 0,
      slotPersisted: false,
      warning: '无效的跨设备同步存档数据，未能恢复。',
    };
    return 0;
  }
  let storage: Storage | null = null;
  if (typeof window !== 'undefined') {
    try {
      storage = window.localStorage ?? null;
    } catch {
      storage = null;
    }
  }
  if (!storage) {
    lastApplyCompactSyncStatus = {
      restoredCount: 0,
      slotPersisted: false,
      warning: '本地存储不可用，未能恢复跨设备同步存档。',
    };
    return 0;
  }
  const entriesToWrite: Array<[string, string]> = [];
  const previousSnapshot = new Map<string, string>();
  let hasMeaningfulGameplayData = false;
  try {
    const validEntries: Array<[string, string]> = [];
    for (const [key, value] of Object.entries(data)) {
      if (
        isManagedSaveKey(key) &&
        !EXCLUDED_SECRET_KEYS.has(key) &&
        !DEVICE_CALIBRATED_PREF_KEYS.has(key) &&
        typeof value === 'string'
      ) {
        validEntries.push([key, value]);
      }
    }
    hasMeaningfulGameplayData = validEntries.some(
      ([key]) => !PRESERVED_IMPORT_PREF_KEYS.has(key) && !PASSIVE_BOOT_ONLY_KEYS.has(key)
    );
    for (const [key, value] of validEntries) {
      // Never overwrite existing local device/audio/keybind/settings/guestbook preferences on import
      if (PRESERVED_IMPORT_PREF_KEYS.has(key) && storage.getItem(key) !== null) {
        continue;
      }
      // If incoming payload has no meaningful gameplay keys, only fill missing passive boot keys
      if (!hasMeaningfulGameplayData && PASSIVE_BOOT_ONLY_KEYS.has(key) && storage.getItem(key) !== null) {
        continue;
      }
      entriesToWrite.push([key, value]);
    }
    if (entriesToWrite.length === 0) {
      lastApplyCompactSyncStatus = {
        restoredCount: 0,
        slotPersisted: true,
        warning: null,
      };
      return 0;
    }

    for (let i = 0; i < storage.length; i += 1) {
      const existingKey = storage.key(i);
      if (existingKey && isManagedSaveKey(existingKey) && !EXCLUDED_SECRET_KEYS.has(existingKey)) {
        const existingValue = storage.getItem(existingKey);
        if (existingValue !== null) {
          previousSnapshot.set(existingKey, existingValue);
        }
      }
    }
  } catch {
    lastApplyCompactSyncStatus = {
      restoredCount: 0,
      slotPersisted: false,
      warning: '本地存储不可用，未能恢复跨设备同步存档。',
    };
    return 0;
  }

  const incomingKeySet = new Set(entriesToWrite.map(([key]) => key));

  const writtenKeys: string[] = [];
  try {
    if (hasMeaningfulGameplayData) {
      for (const existingKey of previousSnapshot.keys()) {
        if (!incomingKeySet.has(existingKey) && !PRESERVED_IMPORT_PREF_KEYS.has(existingKey)) {
          storage.removeItem(existingKey);
        }
      }
    }
    for (const [key, value] of entriesToWrite) {
      storage.setItem(key, value);
      writtenKeys.push(key);
    }
    invalidateAllSyncedCaches();
    let slotPersisted = true;
    let slotWarning: string | null = null;
    if (hasMeaningfulGameplayData) {
      try {
        const snap = saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
        if (snap.persisted === false) {
          slotPersisted = false;
          slotWarning =
            '存档已写入实时存储，但活动槽位快照持久化失败（可能存储空间不足），请清理浏览器空间后再切换存档槽。';
        }
      } catch {
        slotPersisted = false;
        slotWarning =
          '存档已写入实时存储，但活动槽位快照持久化异常，请清理浏览器空间后再切换存档槽。';
      }
    }
    lastApplyCompactSyncStatus = {
      restoredCount: writtenKeys.length,
      slotPersisted,
      warning: slotWarning,
    };
    if (slotWarning) {
      options?.onWarning?.(slotWarning);
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn(`[saveSyncCodec] ${slotWarning}`);
      }
    }
    return writtenKeys.length;
  } catch (err) {
    for (const key of writtenKeys) {
      try {
        storage.removeItem(key);
      } catch {
        // Best-effort rollback
      }
    }
    for (const [key, prevVal] of previousSnapshot.entries()) {
      try {
        storage.setItem(key, prevVal);
      } catch {
        // Best-effort rollback
      }
    }
    try {
      invalidateAllSyncedCaches();
    } catch {
      // Best-effort cache invalidation after rollback
    }
    lastApplyCompactSyncStatus = {
      restoredCount: 0,
      slotPersisted: false,
      warning: '跨设备同步存档写入失败，已自动回滚到原有本地存档。',
    };
    throw err;
  }
}

export function applyCompactSyncDataDetailed(
  data: Record<string, string>,
  options?: ApplyCompactSyncOptions
): ApplyCompactSyncStatus {
  try {
    applyCompactSyncData(data, options);
  } catch {
    // Rollback status already recorded in lastApplyCompactSyncStatus
  }
  return getLastApplyCompactSyncStatus();
}
