/**
 * Pure Save Backup Health & Integrity Helpers for 《东东的小屋 / 福瑞小镇》.
 *
 * Zero external dependencies and zero DOM/window references so this module runs
 * identically in both Browser (Vite) and Node test environments.
 */

export const SAVE_BACKUP_SCHEMA_V2 = 'furry-town-save-v2';
export const SAVE_BACKUP_APP_ID = 'dongdong-cabin';

/** Actual localStorage keys verified across client/src/lib/*.ts */
export const SAVE_INTEGRITY_KEYS = {
  LYING_FLAT_WALLET: 'dongdong_lying_flat_v1',
  LEGACY_HONEY_COINS: 'dongdong_town_honey_coins_v1',
  MAIN_STORY: 'furry_town_main_story_v1',
  FRIEND_BONDING: 'dongdong_friend_bonding_v1',
  DUNGEON_CLEARS: 'dongdong_dungeon_clear_records_v1',
  TOWN_META: 'dongdong_town_meta_v1',
  ARCADE_META: 'dongdong_arcade_meta_v1',
} as const;

const DANGEROUS_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

/**
 * Hardware/device-calibrated preferences that MUST NOT be exported in cross-device
 * sync codes or crash-rescue backups and MUST NOT overwrite existing local values on import.
 */
export const DEVICE_CALIBRATED_PREF_KEYS: ReadonlySet<string> = new Set([
  'dongdong_rhythm_offset_ms_v1',
  'dongdong_touch_controls_layout_v1',
  'dongdong_touch_controls_enabled_v1',
  'dongdong_dungeon_touch_pref_v1',
  'dongdong_dorm_touch_pref_v1',
  'dongdong_webgl2_prefs_v1',
  'dongdong_cmd_recent_v1',
]);

const FRIEND_BOND_MAX_XP = 260;

/** Canonical 29-game Arcade Hall roster IDs (kept local for zero-dep Node compatibility). */
const CANONICAL_ARCADE_IDS: ReadonlySet<string> = new Set([
  'dungeon', 'dorm', 'train', 'skyrunner3d', 'rhythm', 'breakout', 'pinball',
  'cipher', 'liarsBar', 'landlord', 'pacman', 'minesweeper', 'gomoku', 'furry2048',
  'neonsnake', 'memory', 'galaga', 'tetris', 'archery', 'monopoly', 'whack',
  'mahjong', 'racer', 'gaokao', 'csquiz', 'demidovich', 'leetcode100', 'blackjack', 'bubble',
]);

/** Canonical 16-species Fishing Codex IDs (kept local for zero-dep Node compatibility). */
const CANONICAL_FISH_IDS: ReadonlySet<string> = new Set([
  'brook_crucian',
  'sakura_tetra',
  'moss_loach',
  'honey_minnow',
  'silver_dace',
  'stardew_koi',
  'blue_moon_puffer',
  'emerald_bass',
  'coral_clownfish',
  'amber_trout',
  'rainbow_angelfish',
  'moonlight_jelly',
  'golden_arowana',
  'crimson_sakura_eel',
  'abyssal_star_eel',
  'starry_kun_hatchling',
]);

type CanonicalFriendId =
  | 'dongdong'
  | 'cuicuisha'
  | 'mingsu'
  | 'xiaoyu'
  | 'ramian'
  | 'rf_cui'
  | 'lingxun';

const FRIEND_ALIAS_MAP: Readonly<Record<string, CanonicalFriendId>> = {
  dongdong: 'dongdong',
  npc_dongdong: 'dongdong',
  town_dongdong: 'dongdong',
  player_dongdong: 'dongdong',
  cabin_dongdong: 'dongdong',
  patron_dongdong: 'dongdong',

  cuicuisha: 'cuicuisha',
  npc_cuicuisha: 'cuicuisha',
  town_cuicuisha: 'cuicuisha',
  player_cuicuisha: 'cuicuisha',
  cabin_cuicuisha: 'cuicuisha',
  patron_cuicuisha: 'cuicuisha',

  mingsu: 'mingsu',
  npc_mingsu: 'mingsu',
  town_mingsu: 'mingsu',
  player_mingsu: 'mingsu',
  cabin_mingsu: 'mingsu',
  patron_mingsu: 'mingsu',

  xiaoyu: 'xiaoyu',
  npc_xiaoyu: 'xiaoyu',
  town_xiaoyu: 'xiaoyu',
  player_xiaoyu: 'xiaoyu',
  outer_xiaoyu: 'xiaoyu',
  cabin_xiaoyu: 'xiaoyu',
  patron_xiaoyu: 'xiaoyu',

  ramian: 'ramian',
  npc_ramian: 'ramian',
  patron_ramian: 'ramian',
  town_ramian_bluepanda: 'ramian',
  town_ramian: 'ramian',
  player_ramian: 'ramian',
  'ramian-blue-panda': 'ramian',

  rf_cui: 'rf_cui',
  npc_rf_cui: 'rf_cui',
  patron_rf_cui: 'rf_cui',
  town_rf_cuimingzhe: 'rf_cui',
  town_rf_cui: 'rf_cui',
  player_rf_cui: 'rf_cui',
  rf_cuimingzhe: 'rf_cui',
  'rf-cui': 'rf_cui',

  lingxun: 'lingxun',
  npc_lingxun: 'lingxun',
  town_lingxun: 'lingxun',
  player_lingxun: 'lingxun',
  cabin_lingxun: 'lingxun',
  patron_lingxun: 'lingxun',
  '0x': 'lingxun',
};

export interface SaveContentSummary {
  entryCount: number;
  coins: number;
  storyActs: number;
  keepsakes: number;
  dungeonClears: number;
  fishCrowns: number;
  arcadeStars: number;
}

export type SaveChecksumStatus = 'verified' | 'legacy' | 'mismatch';

export interface SaveBackupEnvelopeV2 {
  schema: typeof SAVE_BACKUP_SCHEMA_V2;
  version: 2;
  app: typeof SAVE_BACKUP_APP_ID;
  exportedAt: string;
  checksum: string;
  data: Record<string, string>;
}

export type SaveBackupValidationResult =
  | {
      ok: true;
      entries: Record<string, string>;
      summary: SaveContentSummary;
      checksumStatus: SaveChecksumStatus;
      checksum?: string;
      expectedChecksum?: string;
      exportedAt?: string;
      version?: number;
      ignoredCount: number;
    }
  | {
      ok: false;
      error: string;
      corruptedKeys?: string[];
    };

export function isDangerousSaveKey(key: string): boolean {
  return DANGEROUS_KEYS.has(key);
}

export function isManagedSaveKey(key: string): boolean {
  if (isDangerousSaveKey(key)) return false;
  if (
    key === 'dongdong_demidovich_ai_cfg_v1' ||
    key.startsWith('dongdong_static_') ||
    key.startsWith('furry_town_slot_data_') ||
    key.startsWith('furry_town_slot_backup_') ||
    key === 'furry_town_active_slot_v1' ||
    key === 'furry_town_preview_target_v1' ||
    key === 'furry_town_cloud_synced_at_v1'
  ) {
    return false;
  }
  return (
    key.startsWith('dongdong_') ||
    key.startsWith('furry_town_') ||
    key.startsWith('lying_flat_bgm_')
  );
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function findDangerousOwnKey(obj: Record<string, unknown>): string | null {
  for (const key of Object.keys(obj)) {
    if (isDangerousSaveKey(key)) {
      return key;
    }
  }
  return null;
}

function safeJsonParse(raw: string | undefined): unknown {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function toSafeNonNegInt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value)));
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length > 0) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(parsed)));
      }
    }
  }
  return 0;
}

function fnv1aUpdateString(hash: number, text: string): number {
  let h = hash;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h ^= code & 0xff;
    h = Math.imul(h, 0x01000193);
    if (code > 0xff) {
      h ^= (code >>> 8) & 0xff;
      h = Math.imul(h, 0x01000193);
    }
  }
  return h >>> 0;
}

/**
 * Deterministic 32-bit FNV-1a hex digest over sorted key-value pairs.
 * Prefix-safe (`keyLen:key=valLen:val\0`) and full UTF-16 code unit fidelity.
 */
export function computeSaveChecksum(entries: Record<string, string>): string {
  if (!isPlainRecord(entries)) {
    return (0x811c9dc5 >>> 0).toString(16).padStart(8, '0');
  }
  const keys = Object.keys(entries)
    .filter((k) => !isDangerousSaveKey(k))
    .sort();
  let hash = 0x811c9dc5;
  for (const key of keys) {
    const val = entries[key];
    if (typeof val !== 'string') continue;
    hash = fnv1aUpdateString(hash, `${key.length}:${key}=${val.length}:${val}\0`);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Builds a v2 save backup JSON envelope that remains 100% backward compatible
 * with v1 importers (`app: 'dongdong-cabin'` + `data` map) while embedding
 * `schema: 'furry-town-save-v2'`, `version: 2`, `exportedAt`, and `checksum`.
 */
export function buildSaveBackupEnvelope(
  entries: Record<string, string>,
  exportedAt: string = new Date().toISOString()
): string {
  const safeEntries = isPlainRecord(entries) ? entries : {};
  const sortedData: Record<string, string> = {};
  const keys = Object.keys(safeEntries)
    .filter((k) => !isDangerousSaveKey(k))
    .sort();
  for (const key of keys) {
    const value = safeEntries[key];
    if (typeof value === 'string') {
      sortedData[key] = value;
    }
  }

  const checksum = computeSaveChecksum(sortedData);
  const envelope: SaveBackupEnvelopeV2 = {
    schema: SAVE_BACKUP_SCHEMA_V2,
    version: 2,
    app: SAVE_BACKUP_APP_ID,
    exportedAt,
    checksum,
    data: sortedData,
  };

  return JSON.stringify(envelope, null, 2);
}

type StructuredSaveShape = 'object' | 'array' | 'array-or-object' | 'number-or-object';

const STRUCTURED_SAVE_KEY_SHAPES: Readonly<Record<string, StructuredSaveShape>> = {
  [SAVE_INTEGRITY_KEYS.LYING_FLAT_WALLET]: 'object',
  [SAVE_INTEGRITY_KEYS.MAIN_STORY]: 'object',
  [SAVE_INTEGRITY_KEYS.FRIEND_BONDING]: 'object',
  [SAVE_INTEGRITY_KEYS.DUNGEON_CLEARS]: 'array',
  [SAVE_INTEGRITY_KEYS.TOWN_META]: 'object',
  [SAVE_INTEGRITY_KEYS.ARCADE_META]: 'object',
  dongdong_farm_v1: 'object',
  dongdong_cooking_v1: 'object',
  furry_town_gameplay_loop_v1: 'object',
  dongdong_cabin_character_v1: 'object',
  dongdong_cabin_pet_v1: 'object',
  furry_town_side_quests_v1: 'object',
  furry_town_world_lore_v1: 'object',
  dongdong_hollow_save_v1: 'object',
  dongdong_pet_bond_v1: 'object',
  dongdong_cabin_decor_v2: 'object',
  // Cycle 15-24 structured progression & collection save keys
  dongdong_hall_of_gods_v1: 'object',
  dongdong_boss_rush_clears_v1: 'number-or-object',
  dongdong_endless_tower_best_v1: 'number-or-object',
  dongdong_lying_flat_map_mastery_v1: 'object',
  dongdong_daily_fortune_v1: 'object',
  dongdong_daily_quests_v1: 'object',
  dongdong_claimed_ach_v1: 'array',
  dongdong_treasure_hunt_v1: 'object',
  dongdong_photo_album_v1: 'array',
  dongdong_kitchen_mastery_v1: 'object',
  dongdong_story_bookmarks_v1: 'array-or-object',
  furry_town_cameo_eggs_v1: 'object',
  furry_town_friend_memories_v1: 'object',
  dongdong_dungeon_relics_v1: 'array',
  dongdong_dungeon_selected_bindings_v1: 'array',
  dongdong_liars_bar_stats_v1: 'object',
  // Cycle 38 structured save key coverage
  dongdong_anomaly_train_v1: 'object',
  dongdong_lighthouse_mystery_v1: 'object',
  dongdong_snowstorm_manor_v1: 'object',
  dongdong_maple_parade_v1: 'object',
  dongdong_midnight_zoo_v1: 'object',
  dongdong_ghost_ship_v1: 'object',
  dongdong_cloud_observatory_v1: 'object',
  dongdong_amber_museum_v1: 'object',
  dongdong_midnight_cinema_v1: 'object',
  dongdong_honey_mill_v1: 'object',
  dongdong_horror_death_codex_v1: 'array',
  dongdong_horror_deaths_seen_v1: 'array',
  dongdong_story_theater_save_v1: 'object',
  dongdong_seaside_save_v1: 'object',
  dongdong_hollow_active_run_v1: 'object',
  dongdong_custom_mural_v1: 'array',
  dongdong_pet_tricks_v1: 'object',
  dongdong_musicbox_v1: 'object',
  dongdong_character_wardrobe_slots_v1: 'array',
  dongdong_cabin_explore_v1: 'array',
  furry_town_settings_v1: 'object',
  // Cycle 44 structured save key coverage (Study Suite & Town/World/Outer Explore)
  dongdong_gaokao_academy_v1: 'object',
  dongdong_demidovich_progress_v1: 'object',
  dongdong_lc100_save_v1: 'object',
  dongdong_csquiz_best_v1: 'object',
  dongdong_pomodoro_v1: 'object',
  dongdong_pomodoro_stats_v1: 'object',
  dongdong_daily_activity_rewards_v1: 'object',
  dongdong_interior_npc_gift_v1: 'object',
  dongdong_world_character_v1: 'object',
  dongdong_world_pet_v1: 'object',
  dongdong_aurora_town_v1: 'object',
  dongdong_coral_island_v1: 'object',
  dongdong_maple_town_v1: 'object',
  dongdong_outer_explore_seaside_v1: 'object',
  dongdong_outer_explore_coral_v1: 'object',
  dongdong_outer_explore_maple_v1: 'object',
  dongdong_outer_explore_aurora_v1: 'object',
  dongdong_outer_explore_hub_v1: 'object',
  dongdong_rf_magic_shop_v1: 'object',
  // Cycle 62 structured save key coverage (Arcade, Minigames, Prefs, Tracking; AI config excluded)
  dongdong_archery_best_v1: 'object',
  dongdong_blackjack_best_v1: 'object',
  dongdong_breakout_best_v1: 'object',
  dongdong_bubble_best_v1: 'object',
  dongdong_cipher_vault_v1: 'object',
  dongdong_furry2048_best_v1: 'object',
  dongdong_galaga_best_v1: 'object',
  dongdong_gomoku_stats_v1: 'object',
  dongdong_landlord_stats_v1: 'object',
  dongdong_mahjong_best_v1: 'object',
  dongdong_memory_best_v1: 'object',
  dongdong_minesweeper_best_v1: 'object',
  dongdong_monopoly_best_v1: 'object',
  dongdong_neonsnake_best_v1: 'object',
  dongdong_racer_best_v1: 'object',
  dongdong_rhythm_best_v1: 'object',
  dongdong_tetris_best_v1: 'object',
  dongdong_whack_best_v1: 'object',
  dongdong_aquarium_daily_feed_v1: 'object',
  dongdong_tavern_comm_v1: 'object',
  dongdong_audio_prefs_v1: 'object',
  dongdong_dungeon_keybinds_v1: 'object',
  dongdong_skyrunner3d_best_v1: 'number-or-object',
  dongdong_pinball_best: 'number-or-object',
  dongdong_spooky_pacman_best_v1: 'number-or-object',
  dongdong_k404_completed_minigames_v1: 'array',
  dongdong_seen_unlocked_ach_v1: 'array',
  dongdong_local_guestbook_v1: 'array',
  // Cycle 70 structured save key coverage (UI/audio/feel/layout/recent/guestbook JSON keys; AI config excluded)
  dongdong_dungeon_feel_v1: 'object',
  dongdong_webgl2_prefs_v1: 'object',
  dongdong_touch_controls_layout_v1: 'object',
  dongdong_world_bgm_v1: 'object',
  dongdong_menu_badge_dismissed_v1: 'object',
  dongdong_cmd_recent_v1: 'array',
  dongdong_guestbook_liked_v1: 'array',
};

/**
 * Scans managed entries for corrupted values:
 * - For known structured save keys, validates `JSON.parse` AND expected non-null
 *   object/array/numeric shape regardless of whether the raw string starts with `{` or `[`.
 * - For `LEGACY_HONEY_COINS`, validates that it parses as a finite non-negative number
 *   or valid JSON value.
 * - For all other keys, validates any value starting with `{` or `[`.
 */
export function findCorruptedJsonEntries(entries: Record<string, string>): string[] {
  const corrupted: string[] = [];
  if (!isPlainRecord(entries)) return corrupted;
  for (const key of Object.keys(entries).sort()) {
    if (isDangerousSaveKey(key)) continue;
    const raw = entries[key];
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    const expectedShape = Object.prototype.hasOwnProperty.call(STRUCTURED_SAVE_KEY_SHAPES, key)
      ? STRUCTURED_SAVE_KEY_SHAPES[key]
      : undefined;
    if (expectedShape) {
      if (trimmed.length === 0) {
        corrupted.push(key);
        continue;
      }
      try {
        const parsed: unknown = JSON.parse(trimmed);
        const validShape =
          expectedShape === 'array'
            ? Array.isArray(parsed)
            : expectedShape === 'object'
              ? isPlainRecord(parsed)
              : expectedShape === 'array-or-object'
                ? Array.isArray(parsed) || isPlainRecord(parsed)
                : (typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 0) ||
                  isPlainRecord(parsed);
        if (!validShape) {
          corrupted.push(key);
        }
      } catch {
        corrupted.push(key);
      }
      continue;
    }
    if (key === SAVE_INTEGRITY_KEYS.LEGACY_HONEY_COINS) {
      if (trimmed.length === 0) {
        corrupted.push(key);
        continue;
      }
      const asNum = Number(trimmed);
      if (!Number.isFinite(asNum) || asNum < 0) {
        try {
          const parsed: unknown = JSON.parse(trimmed);
          if (
            !(typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 0) &&
            !isPlainRecord(parsed)
          ) {
            corrupted.push(key);
          }
        } catch {
          corrupted.push(key);
        }
      }
      continue;
    }
    if (
      (trimmed.startsWith('{') && trimmed.length > 0) ||
      (trimmed.startsWith('[') && trimmed.length > 0)
    ) {
      try {
        JSON.parse(trimmed);
      } catch {
        corrupted.push(key);
      }
    }
  }
  return corrupted;
}

/**
 * Safely summarizes key progression milestones from a save entry dictionary.
 * Never throws on missing keys or corrupted JSON values.
 */
export function summarizeSaveEntries(
  entries: Record<string, string>
): SaveContentSummary {
  const empty: SaveContentSummary = {
    entryCount: 0,
    coins: 0,
    storyActs: 0,
    keepsakes: 0,
    dungeonClears: 0,
    fishCrowns: 0,
    arcadeStars: 0,
  };

  if (!isPlainRecord(entries)) {
    return empty;
  }

  let entryCount = 0;
  for (const [k, v] of Object.entries(entries)) {
    if (!isDangerousSaveKey(k) && typeof v === 'string') {
      entryCount += 1;
    }
  }

  // 1. Honey Coins (primary: dongdong_lying_flat_v1.honeyCoins; fallback: legacy coin key)
  let coins = 0;
  const lyingFlatParsed = safeJsonParse(entries[SAVE_INTEGRITY_KEYS.LYING_FLAT_WALLET]);
  if (isPlainRecord(lyingFlatParsed) && lyingFlatParsed.honeyCoins !== undefined) {
    coins = toSafeNonNegInt(lyingFlatParsed.honeyCoins);
  } else if (typeof entries[SAVE_INTEGRITY_KEYS.LEGACY_HONEY_COINS] === 'string') {
    const legacyRaw = entries[SAVE_INTEGRITY_KEYS.LEGACY_HONEY_COINS];
    const legacyParsed = safeJsonParse(legacyRaw);
    coins = toSafeNonNegInt(legacyParsed ?? legacyRaw);
  }

  // 2. Main Story completed acts/nodes (furry_town_main_story_v1)
  let storyActs = 0;
  const storyParsed = safeJsonParse(entries[SAVE_INTEGRITY_KEYS.MAIN_STORY]);
  if (isPlainRecord(storyParsed)) {
    if (Array.isArray(storyParsed.completedNodeIds)) {
      const uniqueNodes = new Set<string>();
      for (const item of storyParsed.completedNodeIds) {
        if (typeof item === 'string' && item.trim().length > 0) {
          uniqueNodes.add(item.trim());
        }
      }
      storyActs = uniqueNodes.size;
    } else if (Array.isArray(storyParsed.watchedActs)) {
      const uniqueActs = new Set<string>();
      for (const item of storyParsed.watchedActs) {
        if (
          (typeof item === 'number' && Number.isFinite(item)) ||
          (typeof item === 'string' && item.trim().length > 0)
        ) {
          uniqueActs.add(String(item));
        }
      }
      storyActs = uniqueActs.size;
    }
  }

  // 3. Friend Keepsakes (dongdong_friend_bonding_v1 — canonical friends reaching Lv.5 xp >= 260)
  let keepsakes = 0;
  const bondParsed = safeJsonParse(entries[SAVE_INTEGRITY_KEYS.FRIEND_BONDING]);
  if (isPlainRecord(bondParsed)) {
    const maxXpByFriend = new Map<CanonicalFriendId, number>();
    for (const [rawId, progress] of Object.entries(bondParsed)) {
      const normalizedId = rawId.trim().toLowerCase();
      const canonical = Object.prototype.hasOwnProperty.call(FRIEND_ALIAS_MAP, normalizedId)
        ? FRIEND_ALIAS_MAP[normalizedId]
        : undefined;
      if (!canonical || !isPlainRecord(progress)) continue;
      const xp = toSafeNonNegInt(progress.xp);
      const prev = maxXpByFriend.get(canonical) ?? 0;
      if (xp > prev) {
        maxXpByFriend.set(canonical, xp);
      }
    }
    for (const xp of maxXpByFriend.values()) {
      if (xp >= FRIEND_BOND_MAX_XP) {
        keepsakes += 1;
      }
    }
  }

  // 4. Dungeon Clears (dongdong_dungeon_clear_records_v1 — array of clear records)
  let dungeonClears = 0;
  const dungeonParsed = safeJsonParse(entries[SAVE_INTEGRITY_KEYS.DUNGEON_CLEARS]);
  if (Array.isArray(dungeonParsed)) {
    for (const item of dungeonParsed) {
      if (isPlainRecord(item)) {
        dungeonClears += 1;
      }
    }
  }

  // 5. Crown Fish Records (dongdong_town_meta_v1.fishCrownCounts — total crown catches)
  let fishCrowns = 0;
  const townMetaParsed = safeJsonParse(entries[SAVE_INTEGRITY_KEYS.TOWN_META]);
  if (isPlainRecord(townMetaParsed) && isPlainRecord(townMetaParsed.fishCrownCounts)) {
    for (const [fishId, count] of Object.entries(townMetaParsed.fishCrownCounts)) {
      if (isDangerousSaveKey(fishId) || !CANONICAL_FISH_IDS.has(fishId)) continue;
      fishCrowns = Math.min(Number.MAX_SAFE_INTEGER, fishCrowns + toSafeNonNegInt(count));
    }
  }

  // 6. Arcade Mastery Stars (dongdong_arcade_meta_v1.playedCounts -> 0..3 stars per canonical game)
  let arcadeStars = 0;
  const arcadeParsed = safeJsonParse(entries[SAVE_INTEGRITY_KEYS.ARCADE_META]);
  if (isPlainRecord(arcadeParsed) && isPlainRecord(arcadeParsed.playedCounts)) {
    for (const [gameId, rawCount] of Object.entries(arcadeParsed.playedCounts)) {
      if (!CANONICAL_ARCADE_IDS.has(gameId)) continue;
      const playCount = toSafeNonNegInt(rawCount);
      if (playCount >= 8) {
        arcadeStars += 3;
      } else if (playCount >= 3) {
        arcadeStars += 2;
      } else if (playCount >= 1) {
        arcadeStars += 1;
      }
    }
  }

  return {
    entryCount,
    coins,
    storyActs,
    keepsakes,
    dungeonClears,
    fishCrowns,
    arcadeStars,
  };
}

/**
 * Strictly validates a save backup JSON string (supporting both v2 checksummed
 * envelopes and legacy v1 backups). Rejects malformed JSON, non-objects,
 * empty saves, dangerous keys (`__proto__`, `constructor`, `prototype`),
 * and non-string entry values.
 */
export function validateSaveBackupJson(rawText: string): SaveBackupValidationResult {
  if (typeof rawText !== 'string') {
    return { ok: false, error: '存档输入类型无效，请提供 JSON 文本或备份文件。' };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: '存档内容为空，请先选择 JSON 文件或粘贴完整的备份代码。',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error: 'JSON 格式解析失败，文件可能已截断或语法损坏，已拦截导入以保护当前存档。',
    };
  }

  if (!isPlainRecord(parsed)) {
    return {
      ok: false,
      error: '存档根节点格式无效，必须为标准 JSON 对象。',
    };
  }

  const rootDanger = findDangerousOwnKey(parsed);
  if (rootDanger) {
    return {
      ok: false,
      error: `安全拦截：存档根节点包含危险保留键 "${rootDanger}"，已拒绝导入。`,
    };
  }

  const hasValidSchema = parsed.schema === SAVE_BACKUP_SCHEMA_V2;
  const hasValidApp = parsed.app === SAVE_BACKUP_APP_ID;

  if (parsed.schema !== undefined && !hasValidSchema) {
    return {
      ok: false,
      error: `不支持的存档格式标识 schema="${String(parsed.schema)}"，请确认来自官方导出。`,
    };
  }

  if (parsed.app !== undefined && !hasValidApp) {
    return {
      ok: false,
      error: `存档校验失败：app 字段必须为 "${SAVE_BACKUP_APP_ID}"，当前文件不是官方存档备份。`,
    };
  }

  if (!hasValidSchema && !hasValidApp) {
    return {
      ok: false,
      error: '无法识别该 JSON 文件：缺少官方存档标识（schema 或 app），已取消导入。',
    };
  }

  if (parsed.version !== undefined) {
    if (typeof parsed.version !== 'number' || !Number.isFinite(parsed.version)) {
      return {
        ok: false,
        error: '存档校验失败：version 版本字段格式异常。',
      };
    }
    if (parsed.version !== 1 && parsed.version !== 2) {
      return {
        ok: false,
        error: `存档校验失败：不支持的存档版本 version=${parsed.version}，请升级应用或确认来自官方导出。`,
      };
    }
    if (hasValidSchema && parsed.version !== 2) {
      return {
        ok: false,
        error: `存档校验失败：v2 存档格式不支持 version=${parsed.version}。`,
      };
    }
  }

  // Support both `data` (legacy v1 & v2 canonical) and `entries` (v2 alias)
  const hasEntriesField = Object.prototype.hasOwnProperty.call(parsed, 'entries');
  const hasDataField = Object.prototype.hasOwnProperty.call(parsed, 'data');
  const rawContainer = hasDataField ? parsed.data : hasEntriesField ? parsed.entries : undefined;

  if (!isPlainRecord(rawContainer)) {
    return {
      ok: false,
      error: '存档校验失败：缺少有效的存档数据字典对象（data / entries）。',
    };
  }

  // If both fields are present, verify the secondary container is also safe
  if (hasDataField && hasEntriesField) {
    if (!isPlainRecord(parsed.entries)) {
      return {
        ok: false,
        error: '存档校验失败：entries 字段格式无效。',
      };
    }
    const secDanger = findDangerousOwnKey(parsed.entries);
    if (secDanger) {
      return {
        ok: false,
        error: `安全拦截：存档条目包含危险保留键 "${secDanger}"，已拒绝导入。`,
      };
    }
  }

  const containerDanger = findDangerousOwnKey(rawContainer);
  if (containerDanger) {
    return {
      ok: false,
      error: `安全拦截：存档条目包含危险保留键 "${containerDanger}"，已拒绝导入。`,
    };
  }

  const rawStringEntries: Record<string, string> = {};
  const managedEntries: Record<string, string> = {};
  let ignoredCount = 0;

  for (const key of Object.keys(rawContainer)) {
    const val = rawContainer[key];
    if (typeof val !== 'string') {
      return {
        ok: false,
        error: `存档条目 "${key}" 的值不是字符串类型（检测到 ${val === null ? 'null' : typeof val}），已拒绝导入以防存档损坏。`,
      };
    }
    rawStringEntries[key] = val;
    if (isManagedSaveKey(key)) {
      managedEntries[key] = val;
    } else {
      ignoredCount += 1;
    }
  }

  if (Object.keys(managedEntries).length === 0) {
    return {
      ok: false,
      error: '该备份文件为空或不含任何合法的 dongdong_* / furry_town_* 存档条目，已取消写入以保护当前进度。',
    };
  }

  const corruptedKeys = findCorruptedJsonEntries(managedEntries);
  if (corruptedKeys.length > 0) {
    const previewList =
      corruptedKeys.length <= 3
        ? corruptedKeys.join('、')
        : `${corruptedKeys.slice(0, 3).join('、')} 等 ${corruptedKeys.length} 项`;
    return {
      ok: false,
      error: `存档内容校验失败：检测到 ${corruptedKeys.length} 项损坏或结构异常的 JSON 条目（${previewList}），已拒绝导入以保护当前存档。`,
      corruptedKeys,
    };
  }

  const computedChecksum = computeSaveChecksum(rawStringEntries);
  let checksumStatus: SaveChecksumStatus;
  let embeddedChecksum: string | undefined;

  if (parsed.checksum !== undefined) {
    if (typeof parsed.checksum === 'string' && parsed.checksum.trim().length > 0) {
      embeddedChecksum = parsed.checksum.trim().toLowerCase();
      checksumStatus = embeddedChecksum === computedChecksum ? 'verified' : 'mismatch';
    } else {
      checksumStatus = 'mismatch';
    }
  } else if (hasValidSchema) {
    // v2 schema explicitly expects a checksum; missing checksum triggers a warning
    checksumStatus = 'mismatch';
  } else {
    checksumStatus = 'legacy';
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' && parsed.exportedAt.trim().length > 0
      ? parsed.exportedAt
      : undefined;
  const version = typeof parsed.version === 'number' ? parsed.version : undefined;

  return {
    ok: true,
    entries: managedEntries,
    summary: summarizeSaveEntries(managedEntries),
    checksumStatus,
    ...(embeddedChecksum ? { checksum: embeddedChecksum } : {}),
    expectedChecksum: computedChecksum,
    ...(exportedAt ? { exportedAt } : {}),
    ...(version !== undefined ? { version } : {}),
    ignoredCount,
  };
}
