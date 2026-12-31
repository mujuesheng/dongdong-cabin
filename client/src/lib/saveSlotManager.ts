/**
 * 3-Slot Save Manager for 《福瑞小镇》 (Furry Town).
 *
 * Stores slot pointer & snapshots outside the `dongdong_*` localStorage prefix
 * so swapping live `dongdong_*` keys between slots never overwrites slot metadata.
 */

import {
  DEFAULT_CHARACTER_NAMES,
  isSpeciesNicknameLocked,
  loadOrCreateCharacter,
  loadOrCreatePet,
  saveCharacter,
  savePet,
  updateSpeciesNickname,
  type CharacterConfig,
  type CharacterSpecies,
  type PetConfig,
} from './character';
import { invalidateAnomalyTrainSaveCache } from './anomalyTrainData';
import { loadDungeonClearRecords } from './dungeonClearRecords';
import { EDITION } from './editionConfig';
import { invalidateIndoorPropsStoryCache } from './hiResIndoorProps';
import { invalidateLivingWorldSnapshotCache } from './livingNpcSchedule';
import { invalidateMainStoryCache } from './mainStoryScript';
import { invalidateCustomMuralCache } from './pixelMural';
import { invalidateWorldLoreCache } from './storyArcs/worldLoreEggs';
import { getAchievementSummary, TOWN_ACHIEVEMENTS } from './townAchievements';
import { getTownHoneyCoins } from './townEconomy';

export type SaveSlotId = 1 | 2 | 3;

export interface SaveSlotSummary {
  slotId: SaveSlotId;
  empty: boolean;
  charName: string;
  species: string;
  honeyCoins: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  dungeonClears: number;
  updatedAt: number;
  keyCount: number;
  character?: CharacterConfig;
  pet?: PetConfig;
  persisted?: boolean;
}

interface StoredSaveSlotEnvelope {
  version: 1;
  updatedAt: number;
  data: Record<string, string>;
  meta: SaveSlotSummary;
}

const DONGDONG_KEY_PREFIX = 'dongdong_';
const ACTIVE_SLOT_STORAGE_KEY = 'furry_town_active_slot_v1';
const SLOT_IDS: readonly [SaveSlotId, SaveSlotId, SaveSlotId] = [1, 2, 3];

export const SLOT_EXTRA_KEYS = [
  'furry_town_gameplay_loop_v1',
  'furry_town_welcome_seen_v1',
  'furry_town_cameo_eggs_v1',
  'furry_town_friend_memories_v1',
  'furry_town_main_story_v1',
  'furry_town_side_quests_v1',
  'furry_town_world_lore_v1',
] as const;

/**
 * Global user/device preferences (audio, keybinds, touch controls, VN speed,
 * rendering/calibration, and AI API config) that MUST persist across save-slot
 * creation, switching, duplication, and deletion instead of being wiped or
 * overwritten per slot.
 */
export const SLOT_PRESERVED_PREF_KEYS = [
  // Audio & BGM preferences
  'dongdong_audio_prefs_v1',
  'dongdong_world_bgm_v1',
  'dongdong_jukebox_mode_v1',
  'dongdong_dungeon_bgm_muted',
  'dongdong_dungeon_bgm_vol',
  'dongdong_rf_bard_song_v1',
  // Keybinds & touch control preferences
  'dongdong_dungeon_keybinds_v1',
  'dongdong_dungeon_touch_pref_v1',
  'dongdong_dorm_touch_pref_v1',
  'dongdong_touch_controls_enabled_v1',
  'dongdong_touch_controls_layout_v1',
  // UI, feel, calibration, VN speed & rendering preferences
  'dongdong_vn_auto_speed_v1',
  'dongdong_webgl2_prefs_v1',
  'dongdong_dungeon_feel_v1',
  'dongdong_dungeon_bottombar_collapsed_v1',
  'dongdong_gacha_lighting_v1',
  'dongdong_monopoly_speed_v1',
  'dongdong_rhythm_offset_ms_v1',
  'dongdong_cmd_recent_v1',
  'dongdong_aquarium_theme_v1',
  // Personal blog / guestbook persistence (must not be wiped by save-slot switches)
  'dongdong_static_guestbook_v1',
  'dongdong_static_guestbook_likes_v1',
  'dongdong_local_guestbook_v1',
  'dongdong_guestbook_liked_v1',
  'dongdong_static_note_views_v1',
  // User AI provider / API key configuration
  'dongdong_demidovich_ai_cfg_v1',
] as const;

const SLOT_EXTRA_KEY_SET: ReadonlySet<string> = new Set<string>(SLOT_EXTRA_KEYS);
const SLOT_PRESERVED_PREF_KEY_SET: ReadonlySet<string> = new Set<string>(SLOT_PRESERVED_PREF_KEYS);
export const PASSIVE_BOOT_ONLY_KEYS: ReadonlySet<string> = new Set<string>([
  'dongdong_seen_unlocked_ach_v1',
  'dongdong_menu_badge_dismissed_v1',
  'dongdong_town_season_v1',
  'dongdong_courtyard_hint_dismissed_v1',
]);

export function hasMeaningfulLegacySaveData(data: Record<string, string>): boolean {
  return Object.keys(data).some((key) => !PASSIVE_BOOT_ONLY_KEYS.has(key));
}

function isSlotManagedKey(key: string): boolean {
  if (SLOT_PRESERVED_PREF_KEY_SET.has(key)) return false;
  if (key.startsWith('dongdong_static_')) return false;
  return key.startsWith(DONGDONG_KEY_PREFIX) || SLOT_EXTRA_KEY_SET.has(key);
}

const CHAR_STORAGE_KEYS = [
  'dongdong_cabin_character_v1',
  'dongdong_world_character_v1',
] as const;

const PET_STORAGE_KEYS = [
  'dongdong_cabin_pet_v1',
  'dongdong_world_pet_v1',
] as const;

const LEGACY_HONEY_COINS_KEY = 'dongdong_town_honey_coins_v1';

function getSlotStorageKey(slotId: SaveSlotId): string {
  return `furry_town_slot_data_${slotId}_v1`;
}

function getSlotBackupStorageKey(slotId: SaveSlotId): string {
  return `furry_town_slot_backup_${slotId}_v1`;
}

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

function isValidSaveSlotId(id: unknown): id is SaveSlotId {
  return id === 1 || id === 2 || id === 3;
}

function normalizeSlotId(raw: string | null): SaveSlotId {
  if (raw === '2') return 2;
  if (raw === '3') return 3;
  return 1;
}

function setActiveSlotPointer(slotId: SaveSlotId): boolean {
  if (!isValidSaveSlotId(slotId) || !hasLocalStorage()) return false;
  try {
    window.localStorage.setItem(ACTIVE_SLOT_STORAGE_KEY, String(slotId));
    return true;
  } catch {
    return false;
  }
}

function collectLiveDongdongData(): Record<string, string> {
  const data: Record<string, string> = {};
  if (!hasLocalStorage()) return data;
  try {
    const storage = window.localStorage;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && isSlotManagedKey(key)) {
        keys.push(key);
      }
    }
    keys.sort((a, b) => a.localeCompare(b));
    for (const key of keys) {
      const val = storage.getItem(key);
      if (val !== null) {
        data[key] = val;
      }
    }
  } catch {
    return {};
  }
  return data;
}

function clearLiveDongdongData(): void {
  if (!hasLocalStorage()) return;
  try {
    const storage = window.localStorage;
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && isSlotManagedKey(key)) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  } finally {
    invalidateCustomMuralCache();
    invalidateAnomalyTrainSaveCache();
    invalidateMainStoryCache();
    invalidateWorldLoreCache();
    invalidateIndoorPropsStoryCache();
    invalidateLivingWorldSnapshotCache();
  }
}

function applyDongdongDataToLive(
  data: Record<string, string>,
  options?: { clearExisting?: boolean }
): boolean {
  if (!hasLocalStorage()) return false;
  let storage: Storage;
  const previousSnapshot = new Map<string, string>();
  try {
    storage = window.localStorage;
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && isSlotManagedKey(key)) {
        const val = storage.getItem(key);
        if (val !== null) {
          previousSnapshot.set(key, val);
        }
      }
    }
  } catch {
    return false;
  }

  const entriesToWrite: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(data)) {
    if (isSlotManagedKey(key) && typeof value === 'string') {
      entriesToWrite.push([key, value]);
    }
  }

  const writtenKeys: string[] = [];
  try {
    if (options?.clearExisting) {
      for (const existingKey of previousSnapshot.keys()) {
        storage.removeItem(existingKey);
      }
    }
    for (const [key, value] of entriesToWrite) {
      storage.setItem(key, value);
      writtenKeys.push(key);
    }
    return true;
  } catch {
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
    return false;
  } finally {
    invalidateCustomMuralCache();
    invalidateAnomalyTrainSaveCache();
    invalidateMainStoryCache();
    invalidateWorldLoreCache();
    invalidateIndoorPropsStoryCache();
    invalidateLivingWorldSnapshotCache();
  }
}

function createEmptySlotSummary(slotId: SaveSlotId): SaveSlotSummary {
  return {
    slotId,
    empty: true,
    charName: '',
    species: '',
    honeyCoins: 0,
    achievementsUnlocked: 0,
    achievementsTotal: TOWN_ACHIEVEMENTS.length,
    dungeonClears: 0,
    updatedAt: 0,
    keyCount: 0,
  };
}

function parseJsonSafe<T>(raw: string | undefined): T | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as T;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function extractCharacterFromData(data: Record<string, string>): CharacterConfig | undefined {
  for (const key of CHAR_STORAGE_KEYS) {
    const parsed = parseJsonSafe<CharacterConfig>(data[key]);
    if (parsed && typeof parsed.species === 'string') {
      return parsed;
    }
  }
  return undefined;
}

function extractPetFromData(data: Record<string, string>): PetConfig | undefined {
  for (const key of PET_STORAGE_KEYS) {
    const parsed = parseJsonSafe<PetConfig>(data[key]);
    if (parsed && typeof parsed.species === 'string') {
      return parsed;
    }
  }
  return undefined;
}

function parseHoneyCoinsFromData(data: Record<string, string>): number | undefined {
  const lyingFlat = parseJsonSafe<{ honeyCoins?: unknown }>(data['dongdong_lying_flat_v1']);
  if (
    lyingFlat &&
    typeof lyingFlat.honeyCoins === 'number' &&
    Number.isFinite(lyingFlat.honeyCoins) &&
    lyingFlat.honeyCoins >= 0
  ) {
    return Math.floor(lyingFlat.honeyCoins);
  }
  const legacyRaw = data[LEGACY_HONEY_COINS_KEY];
  if (legacyRaw !== undefined) {
    const trimmed = legacyRaw.trim();
    if (trimmed.length > 0) {
      const n = Number(trimmed);
      if (Number.isFinite(n) && n >= 0) return Math.floor(n);
    }
  }
  return undefined;
}

function extractHoneyCoinsFromData(data: Record<string, string>): number {
  return parseHoneyCoinsFromData(data) ?? 0;
}

function readLiveHoneyCoins(data: Record<string, string>): number {
  const fromData = parseHoneyCoinsFromData(data);
  if (fromData !== undefined) {
    return fromData;
  }
  try {
    const unified = getTownHoneyCoins();
    if (Number.isFinite(unified) && unified >= 0) {
      return Math.floor(unified);
    }
  } catch {
    // Fallback below
  }
  return 0;
}

function buildSummaryFromLive(
  slotId: SaveSlotId,
  data: Record<string, string>,
  updatedAt: number
): SaveSlotSummary {
  const keyCount = Object.keys(data).length;
  if (keyCount === 0) {
    return createEmptySlotSummary(slotId);
  }

  const character = extractCharacterFromData(data);
  const pet = extractPetFromData(data);

  const fallbackSpecies = EDITION.isPureGame ? 'fox' : 'dongdong';
  const fallbackCharName = EDITION.isPureGame ? '阿绒' : '东东';
  const species =
    typeof character?.species === 'string' &&
    Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, character.species)
      ? character.species
      : fallbackSpecies;
  const defaultSpeciesName = Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, species)
    ? DEFAULT_CHARACTER_NAMES[species as CharacterSpecies]
    : fallbackCharName;
  const charName =
    (typeof character?.nickname === 'string' ? character.nickname.trim() : '') ||
    defaultSpeciesName;

  const honeyCoins = readLiveHoneyCoins(data);

  let achievementsUnlocked = 0;
  let achievementsTotal = TOWN_ACHIEVEMENTS.length;
  try {
    const ach = getAchievementSummary();
    achievementsUnlocked = ach.unlocked;
    achievementsTotal = ach.total;
  } catch {
    // Keep defaults
  }

  let dungeonClears = 0;
  try {
    dungeonClears = loadDungeonClearRecords().length;
  } catch {
    dungeonClears = 0;
  }

  return {
    slotId,
    empty: false,
    charName,
    species,
    honeyCoins,
    achievementsUnlocked,
    achievementsTotal,
    dungeonClears,
    updatedAt,
    keyCount,
    ...(character ? { character } : {}),
    ...(pet ? { pet } : {}),
  };
}

function parseSlotEnvelopeRaw(slotId: SaveSlotId, raw: string | null): StoredSaveSlotEnvelope | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const env = parsed as Partial<StoredSaveSlotEnvelope>;
    if (!env.data || typeof env.data !== 'object' || Array.isArray(env.data)) {
      return null;
    }

    const cleanData: Record<string, string> = {};
    for (const [k, v] of Object.entries(env.data as Record<string, unknown>)) {
      if (isSlotManagedKey(k) && typeof v === 'string') {
        cleanData[k] = v;
      }
    }

    const keyCount = Object.keys(cleanData).length;
    if (keyCount === 0) return null;

    const updatedAt =
      typeof env.updatedAt === 'number' && Number.isFinite(env.updatedAt) && env.updatedAt > 0
        ? env.updatedAt
        : Date.now();

    const rawMeta =
      env.meta && typeof env.meta === 'object' && !Array.isArray(env.meta)
        ? env.meta
        : undefined;
    const isValidSpecies = (s: unknown): s is CharacterSpecies =>
      typeof s === 'string' &&
      Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, s);
    const rawCharacter =
      rawMeta?.character &&
      typeof rawMeta.character === 'object' &&
      !Array.isArray(rawMeta.character) &&
      isValidSpecies(rawMeta.character.species)
        ? rawMeta.character
        : undefined;
    const rawPet =
      rawMeta?.pet &&
      typeof rawMeta.pet === 'object' &&
      !Array.isArray(rawMeta.pet) &&
      typeof rawMeta.pet.species === 'string' &&
      rawMeta.pet.species.trim().length > 0
        ? rawMeta.pet
        : undefined;
    const character = rawCharacter ?? extractCharacterFromData(cleanData);
    const pet = rawPet ?? extractPetFromData(cleanData);
    const fallbackSpecies = EDITION.isPureGame ? 'fox' : 'dongdong';
    const fallbackCharName = EDITION.isPureGame ? '阿绒' : '东东';
    const species =
      (isValidSpecies(rawMeta?.species) ? rawMeta.species : '') ||
      (isValidSpecies(character?.species) ? character.species : '') ||
      fallbackSpecies;
    const defaultSpeciesName = Object.prototype.hasOwnProperty.call(
      DEFAULT_CHARACTER_NAMES,
      species
    )
      ? DEFAULT_CHARACTER_NAMES[species as CharacterSpecies]
      : fallbackCharName;
    const charName =
      (typeof rawMeta?.charName === 'string' ? rawMeta.charName.trim() : '') ||
      (typeof character?.nickname === 'string' ? character.nickname.trim() : '') ||
      defaultSpeciesName;

    const meta: SaveSlotSummary = {
      slotId,
      empty: false,
      charName,
      species,
      honeyCoins:
        typeof rawMeta?.honeyCoins === 'number' && Number.isFinite(rawMeta.honeyCoins)
          ? Math.max(0, Math.floor(rawMeta.honeyCoins))
          : extractHoneyCoinsFromData(cleanData),
      achievementsUnlocked:
        typeof rawMeta?.achievementsUnlocked === 'number' &&
        Number.isFinite(rawMeta.achievementsUnlocked)
          ? Math.max(0, Math.floor(rawMeta.achievementsUnlocked))
          : 0,
      achievementsTotal:
        typeof rawMeta?.achievementsTotal === 'number' &&
        Number.isFinite(rawMeta.achievementsTotal) &&
        rawMeta.achievementsTotal > 0
          ? Math.floor(rawMeta.achievementsTotal)
          : TOWN_ACHIEVEMENTS.length,
      dungeonClears:
        typeof rawMeta?.dungeonClears === 'number' && Number.isFinite(rawMeta.dungeonClears)
          ? Math.max(0, Math.floor(rawMeta.dungeonClears))
          : 0,
      updatedAt,
      keyCount,
      ...(character ? { character } : {}),
      ...(pet ? { pet } : {}),
    };

    return {
      version: 1,
      updatedAt,
      data: cleanData,
      meta,
    };
  } catch {
    return null;
  }
}

function readSlotEnvelope(slotId: SaveSlotId): StoredSaveSlotEnvelope | null {
  if (!hasLocalStorage()) return null;
  try {
    const primaryRaw = window.localStorage.getItem(getSlotStorageKey(slotId));
    const primary = parseSlotEnvelopeRaw(slotId, primaryRaw);
    if (primary) return primary;

    const backupRaw = window.localStorage.getItem(getSlotBackupStorageKey(slotId));
    return parseSlotEnvelopeRaw(slotId, backupRaw);
  } catch {
    return null;
  }
}

function writeSlotEnvelope(slotId: SaveSlotId, envelope: StoredSaveSlotEnvelope): boolean {
  if (!hasLocalStorage()) return false;
  const primaryKey = getSlotStorageKey(slotId);
  const backupKey = getSlotBackupStorageKey(slotId);
  let serialized: string;
  try {
    serialized = JSON.stringify(envelope);
  } catch {
    return false;
  }
  try {
    const prevRaw = window.localStorage.getItem(primaryKey);
    if (prevRaw && parseSlotEnvelopeRaw(slotId, prevRaw) !== null) {
      try {
        window.localStorage.setItem(backupKey, prevRaw);
      } catch {
        // Ignore quota errors on backup rotation so primary save can still proceed
      }
    }
    window.localStorage.setItem(primaryKey, serialized);
    return true;
  } catch {
    // On QuotaExceededError or write failure, clear backupKey and retry primaryKey once
    try {
      window.localStorage.removeItem(backupKey);
      window.localStorage.setItem(primaryKey, serialized);
      return true;
    } catch {
      return false;
    }
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function getActiveSlotId(): SaveSlotId {
  if (!hasLocalStorage()) return 1;
  try {
    return normalizeSlotId(window.localStorage.getItem(ACTIVE_SLOT_STORAGE_KEY));
  } catch {
    return 1;
  }
}

export function hasAnyPopulatedSaveSlot(): boolean {
  if (!hasLocalStorage()) return false;
  return SLOT_IDS.some((id) => readSlotEnvelope(id) !== null);
}

export function getActiveSaveSlotMeta(): SaveSlotSummary {
  const slotId = getActiveSlotId();
  return readSlotEnvelope(slotId)?.meta ?? createEmptySlotSummary(slotId);
}

/**
 * On first boot, if no slot has data yet AND `localStorage` already has live
 * `dongdong_*` keys, automatically snapshot them into Slot 1 and set active slot = 1
 * for zero-data-loss migration from single-save mode.
 */
export function ensureSlotsInitialized(): void {
  if (!hasLocalStorage()) return;
  const anySlotHasData = SLOT_IDS.some((id) => readSlotEnvelope(id) !== null);
  if (anySlotHasData) return;

  const liveData = collectLiveDongdongData();
  if (hasMeaningfulLegacySaveData(liveData)) {
    setActiveSlotPointer(1);
    const updatedAt = Date.now();
    const meta = buildSummaryFromLive(1, liveData, updatedAt);
    writeSlotEnvelope(1, {
      version: 1,
      updatedAt,
      data: liveData,
      meta,
    });
  }
}

/**
 * Captures all current live `dongdong_*` keys in `localStorage` into the active slot,
 * refreshes its metadata, and returns the updated summary.
 */
export function saveActiveSlotSnapshot(options?: { allowCreateIfEmpty?: boolean }): SaveSlotSummary {
  const slotId = getActiveSlotId();
  if (!hasLocalStorage()) {
    return { ...createEmptySlotSummary(slotId), persisted: false };
  }

  const existingEnvelope = readSlotEnvelope(slotId);
  // Never resurrect a deleted/empty slot passively unless explicitly creating/saving a run
  if (!options?.allowCreateIfEmpty && existingEnvelope === null) {
    return { ...createEmptySlotSummary(slotId), persisted: false };
  }

  const liveData = collectLiveDongdongData();
  if (Object.keys(liveData).length === 0) {
    return { ...createEmptySlotSummary(slotId), persisted: false };
  }
  // Always require meaningful save data so passive boot-only keys can never
  // overwrite an intact slot envelope or ghost-resurrect a deleted slot.
  if (!hasMeaningfulLegacySaveData(liveData)) {
    return { ...createEmptySlotSummary(slotId), persisted: false };
  }

  const updatedAt = Date.now();
  const meta = buildSummaryFromLive(slotId, liveData, updatedAt);
  const persisted = writeSlotEnvelope(slotId, {
    version: 1,
    updatedAt,
    data: liveData,
    meta,
  });
  return { ...meta, persisted };
}

/**
 * Ensures slots are initialized and the active slot snapshot is fresh (unless `readOnly: true`),
 * then returns summaries for slots 1, 2, and 3.
 */
export function listSaveSlots(options?: {
  readOnly?: boolean;
}): [SaveSlotSummary, SaveSlotSummary, SaveSlotSummary] {
  if (!options?.readOnly) {
    ensureSlotsInitialized();
    const activeSlot = getActiveSlotId();
    if (readSlotEnvelope(activeSlot) !== null) {
      const liveData = collectLiveDongdongData();
      if (hasMeaningfulLegacySaveData(liveData)) {
        saveActiveSlotSnapshot();
      }
    }
  }

  const s1 = readSlotEnvelope(1)?.meta ?? createEmptySlotSummary(1);
  const s2 = readSlotEnvelope(2)?.meta ?? createEmptySlotSummary(2);
  const s3 = readSlotEnvelope(3)?.meta ?? createEmptySlotSummary(3);
  return [s1, s2, s3];
}

/**
 * Persists current live `dongdong_*` keys into the currently active slot (unless
 * empty/deleted), clears live `dongdong_*` keys, restores target slot's keys,
 * updates the active slot pointer, and returns the target slot summary.
 */
export function switchToSaveSlot(slotId: SaveSlotId): SaveSlotSummary {
  if (!isValidSaveSlotId(slotId)) {
    const currentSlot = getActiveSlotId();
    const currentMeta = readSlotEnvelope(currentSlot)?.meta ?? createEmptySlotSummary(currentSlot);
    return { ...currentMeta, persisted: false };
  }
  ensureSlotsInitialized();
  const currentSlot = getActiveSlotId();
  const liveData = collectLiveDongdongData();
  const hasLiveData = hasMeaningfulLegacySaveData(liveData);

  if (currentSlot === slotId) {
    if (hasLiveData) {
      return saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
    }
    const existing = readSlotEnvelope(slotId);
    if (existing) {
      const applied = applyDongdongDataToLive(existing.data, { clearExisting: true });
      if (!applied) {
        return { ...existing.meta, persisted: false };
      }
      const refreshedMeta = buildSummaryFromLive(slotId, existing.data, existing.updatedAt);
      const metaUpdated = writeSlotEnvelope(slotId, {
        version: 1,
        updatedAt: existing.updatedAt,
        data: existing.data,
        meta: refreshedMeta,
      });
      return { ...(metaUpdated ? refreshedMeta : existing.meta), persisted: true };
    }
    return createEmptySlotSummary(slotId);
  }

  // Save previous active slot whenever meaningful live gameplay data exists
  // (even if the outgoing slot envelope was still empty/uninitialized)
  if (hasLiveData) {
    const outgoingSnap = saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
    if (outgoingSnap.persisted === false) {
      return outgoingSnap;
    }
  }

  const targetEnvelope = readSlotEnvelope(slotId);
  if (!targetEnvelope) {
    if (!setActiveSlotPointer(slotId)) {
      return { ...createEmptySlotSummary(slotId), persisted: false };
    }
    clearLiveDongdongData();
    return createEmptySlotSummary(slotId);
  }

  const applied = applyDongdongDataToLive(targetEnvelope.data, { clearExisting: true });
  if (!applied) {
    const prevMeta = readSlotEnvelope(currentSlot)?.meta ?? createEmptySlotSummary(currentSlot);
    return { ...prevMeta, persisted: false };
  }
  if (!setActiveSlotPointer(slotId)) {
    const prevEnvelope = readSlotEnvelope(currentSlot);
    if (prevEnvelope) {
      applyDongdongDataToLive(prevEnvelope.data, { clearExisting: true });
    } else {
      clearLiveDongdongData();
    }
    const prevMeta = prevEnvelope?.meta ?? createEmptySlotSummary(currentSlot);
    return { ...prevMeta, persisted: false };
  }

  const refreshedMeta = buildSummaryFromLive(
    slotId,
    targetEnvelope.data,
    targetEnvelope.updatedAt
  );
  const metaUpdated = writeSlotEnvelope(slotId, {
    version: 1,
    updatedAt: targetEnvelope.updatedAt,
    data: targetEnvelope.data,
    meta: refreshedMeta,
  });
  return { ...(metaUpdated ? refreshedMeta : targetEnvelope.meta), persisted: true };
}

/**
 * Creates a brand-new save inside `slotId`:
 * saves previous active slot first (if different and non-empty), switches active slot,
 * clears all `dongdong_*` keys, initializes a fresh default character (with optional
 * custom name) and pet, snapshots into `slotId`, and returns the new summary.
 */
export function createNewSaveInSlot(
  slotId: SaveSlotId,
  initialName?: string
): SaveSlotSummary {
  if (!isValidSaveSlotId(slotId)) {
    const currentSlot = getActiveSlotId();
    const currentMeta = readSlotEnvelope(currentSlot)?.meta ?? createEmptySlotSummary(currentSlot);
    return { ...currentMeta, persisted: false };
  }
  ensureSlotsInitialized();
  const prevSlot = getActiveSlotId();
  const prevLiveData = collectLiveDongdongData();
  const hasLiveData = hasMeaningfulLegacySaveData(prevLiveData);
  if (prevSlot !== slotId && hasLiveData) {
    const outgoingSnap = saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
    if (outgoingSnap.persisted === false) {
      return outgoingSnap;
    }
  }

  if (!setActiveSlotPointer(slotId)) {
    return { ...createEmptySlotSummary(slotId), persisted: false };
  }
  clearLiveDongdongData();

  let character = loadOrCreateCharacter();
  const trimmedName = typeof initialName === 'string' ? initialName.trim() : '';
  if (trimmedName) {
    if (isSpeciesNicknameLocked(character.species) && trimmedName !== character.nickname) {
      // Switch to customizable fox species so the player's custom name is preserved cleanly
      character = updateSpeciesNickname(
        {
          ...character,
          species: 'fox',
          hairColor: '#ea580c',
          skinColor: '#fff7ed',
        },
        trimmedName
      );
    } else {
      character = updateSpeciesNickname(character, trimmedName);
    }
  }
  saveCharacter(character);

  const pet = loadOrCreatePet();
  savePet(pet);

  const snap = saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
  if (snap.persisted === false) {
    setActiveSlotPointer(prevSlot);
    if (Object.keys(prevLiveData).length > 0) {
      applyDongdongDataToLive(prevLiveData, { clearExisting: true });
    } else {
      clearLiveDongdongData();
    }
    return snap;
  }

  return snap;
}

/**
 * Copies a snapshot from `fromSlot` to `toSlot` (updating `updatedAt`).
 * If `toSlot` is currently active, also applies the copied keys to live `dongdong_*`.
 */
export function duplicateSaveSlot(
  fromSlot: SaveSlotId,
  toSlot: SaveSlotId
): SaveSlotSummary | null {
  if (!isValidSaveSlotId(fromSlot) || !isValidSaveSlotId(toSlot)) {
    return null;
  }
  ensureSlotsInitialized();
  const activeSlot = getActiveSlotId();

  if (fromSlot === activeSlot && hasMeaningfulLegacySaveData(collectLiveDongdongData())) {
    const snap = saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
    if (!snap || snap.persisted === false) {
      return null;
    }
  }

  const source = readSlotEnvelope(fromSlot);
  if (!source) {
    return null;
  }

  if (fromSlot === toSlot) {
    return source.meta;
  }

  const updatedAt = Date.now();
  const clonedData: Record<string, string> = { ...source.data };
  const clonedMeta: SaveSlotSummary = {
    ...source.meta,
    slotId: toSlot,
    empty: false,
    updatedAt,
    keyCount: Object.keys(clonedData).length,
    ...(source.meta.character ? { character: { ...source.meta.character } } : {}),
    ...(source.meta.pet ? { pet: { ...source.meta.pet } } : {}),
  };

  const targetPrimaryKey = getSlotStorageKey(toSlot);
  const targetBackupKey = getSlotBackupStorageKey(toSlot);
  let prevTargetPrimaryRaw: string | null = null;
  let prevTargetBackupRaw: string | null = null;
  if (hasLocalStorage()) {
    try {
      prevTargetPrimaryRaw = window.localStorage.getItem(targetPrimaryKey);
      prevTargetBackupRaw = window.localStorage.getItem(targetBackupKey);
    } catch {
      // Ignore storage read errors
    }
  }

  const wrote = writeSlotEnvelope(toSlot, {
    version: 1,
    updatedAt,
    data: clonedData,
    meta: clonedMeta,
  });
  if (!wrote) {
    return null;
  }

  let applied = true;
  if (toSlot === activeSlot) {
    applied = applyDongdongDataToLive(clonedData, { clearExisting: true });
    if (!applied) {
      if (hasLocalStorage()) {
        try {
          if (prevTargetPrimaryRaw !== null) {
            window.localStorage.setItem(targetPrimaryKey, prevTargetPrimaryRaw);
          } else {
            window.localStorage.removeItem(targetPrimaryKey);
          }
        } catch {
          // Best-effort rollback of target slot primary envelope
        }
        try {
          if (prevTargetBackupRaw !== null) {
            window.localStorage.setItem(targetBackupKey, prevTargetBackupRaw);
          } else {
            window.localStorage.removeItem(targetBackupKey);
          }
        } catch {
          // Best-effort rollback of target slot backup envelope
        }
      }
      return { ...clonedMeta, persisted: false };
    }
  }

  return { ...clonedMeta, persisted: applied };
}

/**
 * Removes `furry_town_slot_data_<slotId>_v1`. If `slotId` is currently active,
 * clears live `dongdong_*` keys so the slot stays cleanly empty until the user
 * creates a new save or switches to another slot. When promoting a fallback
 * populated slot, advances the active slot pointer before writing live keys
 * (matching `switchToSaveSlot` so other tabs never observe Slot B's keys under
 * Slot A's pointer) and atomically rolls back both live data and the pointer on
 * any write/quota failure so intact slots are never overwritten.
 */
export function deleteSaveSlot(slotId: SaveSlotId): boolean {
  if (!isValidSaveSlotId(slotId) || !hasLocalStorage()) return false;
  try {
    window.localStorage.removeItem(getSlotStorageKey(slotId));
    window.localStorage.removeItem(getSlotBackupStorageKey(slotId));
  } catch {
    return false;
  }

  if (getActiveSlotId() === slotId) {
    clearLiveDongdongData();
    // Advance ACTIVE_SLOT_STORAGE_KEY before applying candidateId's live keys so
    // another tab never observes candidateId's `dongdong_*` keys under slotId's
    // pointer; roll back both live keys and the pointer if live writes fail.
    for (const candidateId of SLOT_IDS) {
      if (candidateId === slotId) continue;
      const fallbackEnv = readSlotEnvelope(candidateId);
      if (!fallbackEnv) continue;
      if (!setActiveSlotPointer(candidateId)) {
        clearLiveDongdongData();
        return false;
      }
      let applied = false;
      try {
        applied = applyDongdongDataToLive(fallbackEnv.data, { clearExisting: true });
      } catch {
        applied = false;
      }
      if (!applied) {
        clearLiveDongdongData();
        setActiveSlotPointer(slotId);
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn(
            `[saveSlotManager] Failed to apply fallback slot ${candidateId} after deleting slot ${slotId}; preserving active pointer on empty slot ${slotId} to protect slot ${candidateId}.`
          );
        }
        return false;
      }
      break;
    }
  }

  return true;
}
