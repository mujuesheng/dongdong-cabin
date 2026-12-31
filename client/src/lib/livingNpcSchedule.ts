// ============================================================================
// 《东东的小屋》 Organic Living-World NPC Schedule & Tavern Patron Engine
// ============================================================================
// Gives townfolk & 凌巽 (Lingxun / 0x) genuine, non-rigid autonomous lives:
//   • Driven by sky phase (`day` | `dusk` | `night`) + organic per-visit salt +
//     smooth 55-second mood drift (NOT stiff clockwork timetables!)
//   • Daytime: most residents wander outdoors enjoying ponds, farms, springs &
//     streets, while 1–2 easygoing locals might still pop into Windwhisper Tavern.
//   • Dusk & Night: townfolk organically gather inside Windwhisper Tavern to
//     drink honey cider, chat at oak tables, or warm up by the hearth — and
//     automatically vacate their outdoor spot so ZERO duplicate clones appear!
//   • 凌巽 (Lingxun) organically moves between:
//       1. `tavern_bar`   — sipping wind-mint ale at Windwhisper Tavern's oak bar
//       2. `tavern_board` — browsing commissions at the Tavern Bounty Board
//       3. `market`       — strolling the Night Market looking for good food
//       4. `pond` / `farm` / `hotspring` — enjoying outdoor scenery in the wilds!
// ============================================================================

import { EDITION } from './editionConfig';
import type { TownNpcId, TownNpcZone } from './townNpcs';
import type { Nb3ActionPose } from './nb3SpriteEngine';
import { loadTownSeason, type TownSeason } from './townSeason';
import {
  FRIEND_KEEPSAKES,
  getUnlockedFriendKeepsakeIds,
  type FriendBondId,
} from './friendBonding';
import {
  getActiveDailyFortuneBlessing,
  type DailyFortuneBlessingId,
} from './townGameplayLoop';
import {
  computeDungeonRunGrade,
  loadDungeonClearRecords,
  type DungeonRunGradeTier,
} from './dungeonClearRecords';

export type LivingSkyMode = 'day' | 'sunset' | 'night';

export type LivingTimePhase = 'dawn' | 'day' | 'sunset' | 'night' | 'late_night';

export type LivingWeatherKind = 'clear' | 'rain' | 'snow' | 'mist';

export interface PlayerWorldAchievements {
  readonly k404Cleared: boolean;
  readonly k404AnomaliesFound: number;
  readonly lighthouseCleared: boolean;
  readonly snowstormCleared: boolean;
  readonly ghostShipCleared: boolean;
  readonly dungeonClears: number;
  readonly dungeonHasBindingClear: boolean;
  readonly rareFishSpeciesCount: number;
  readonly hasEpicFish: boolean;
  readonly hasLegendaryFish: boolean;
  readonly legendaryFishName: string | null;
  readonly discoveredStarsCount: number;
  readonly farmHarvests: number;
  readonly hotSpringSoaks: number;
  readonly gachaSpins: number;
  /** Round 31–43 Live Milestone Telemetry */
  readonly hasCrownGiantFish: boolean;
  readonly crownGiantFishTotalCount: number;
  readonly crownGiantFishSpeciesCount: number;
  readonly unlockedKeepsakeIds: readonly FriendBondId[];
  readonly unlockedKeepsakeCount: number;
  readonly activeFortuneBlessingId: DailyFortuneBlessingId | null;
  readonly activeFortuneBlessingName: string | null;
  readonly activeFortuneBlessingShortLabel: string | null;
  readonly outerExploreCompletedZones: readonly string[];
  readonly outerExploreCompletedLabels: readonly string[];
  readonly outerExploreCompletedCount: number;
  readonly dungeonBestGrade: DungeonRunGradeTier | null;
  readonly hasDungeonSPlusClear: boolean;
  readonly hasDungeonSClear: boolean;
  readonly dungeonBestGradeReason: string | null;
}

export interface LivingDialogueContext {
  readonly skyMode: LivingSkyMode;
  readonly timePhase: LivingTimePhase;
  readonly season: TownSeason;
  readonly weather: LivingWeatherKind;
  readonly achievements: PlayerWorldAchievements;
}

export type LingxunLocation =
  | 'tavern_bar'
  | 'tavern_board'
  | 'market'
  | 'pond'
  | 'farm'
  | 'hotspring';

export type CuiCuiShaCabinRoom = 'living' | 'loft' | 'sunroom';

export type CuiCuiShaLocation =
  | 'cabin_living'
  | 'cabin_loft'
  | 'cabin_sunroom'
  | 'yard'
  | 'pond'
  | 'farm'
  | 'station'
  | 'hotspring'
  | 'market'
  | 'tavern_bar';

export type XiaoYuLocation =
  | 'aurora_town'
  | 'yard'
  | 'pond'
  | 'farm'
  | 'station'
  | 'hotspring'
  | 'market'
  | 'tavern_bar';

export type MingSuLocation =
  | 'ramen_shop'
  | 'yard'
  | 'pond'
  | 'farm'
  | 'station'
  | 'hotspring'
  | 'market';

export interface TavernDynamicPatron {
  id: string;
  /** Optional outdoor TownNpcId that vacates outdoors while drinking here */
  outdoorNpcId?: TownNpcId;
  /** Optional interior NPC id (`npc_ramian`, `npc_rf_cui`, etc.) that vacates its home shop while visiting here */
  interiorNpcId?: string;
  nb3SpriteId: string;
  name: string;
  shortName: string;
  emoji: string;
  title: string;
  accent: string;
  x: number;
  y: number;
  facing: 'left' | 'right';
  /** Visual pose inside tavern/shop (`sit_a` seated, `sit_b` seated eating/drinking, `hold_item` holding cup, `idle` standing) */
  pose: 'sit_a' | 'sit_b' | 'hold_item' | 'idle';
  activityLabel: string;
  drinkName: string;
  greeting: string;
  lines: readonly string[];
  dailyGiftCoins: number;
}

export interface LivingWorldSnapshot {
  /** Epoch index (drifts organically every ~55s) */
  epoch: number;
  /** Where 凌巽 (Lingxun) currently is right now */
  lingxunLocation: LingxunLocation;
  /** Human-readable status text for Lingxun's current activity */
  lingxunStatusLabel: string;
  /** Where 脆脆鲨 (CuiCuiSha — Dongdong's partner living in Dongdong's Cabin!) currently is right now */
  cuicuishaLocation: CuiCuiShaLocation;
  /** Human-readable status text for CuiCuiSha's current activity */
  cuicuishaStatusLabel: string;
  /** Where 东东 (Dongdong — inseparable from CuiCuiSha: wherever CuiCuiSha is, Dongdong is right beside him!) is right now */
  dongdongLocation: CuiCuiShaLocation;
  /** Human-readable status text for Dongdong's current activity */
  dongdongStatusLabel: string;
  /** Where 萧羽 (XiaoYu — frost-wing traveler roaming Aurora Snow Town & Dongdong's Town!) currently is */
  xiaoyuLocation: XiaoYuLocation;
  /** Human-readable status text for XiaoYu's current travel stop */
  xiaoyuStatusLabel: string;
  /** Where 溟溯 (MingSu — cloud-pattern wolf who loves strolling Dongdong's Town & eating at the Ramen Shop!) is */
  mingsuLocation: MingSuLocation;
  /** Human-readable status text for MingSu's current activity */
  mingsuStatusLabel: string;
  /** Outdoor town NPCs currently visiting Windwhisper Tavern (hide outdoors to prevent clones!) */
  npcsInTavern: ReadonlySet<TownNpcId>;
  /** Interior shop NPCs currently visiting Windwhisper Tavern (hide inside their shop/window to prevent clones!) */
  absentInteriorNpcs: ReadonlySet<string>;
  /** Full list of dynamic patrons currently inside Windwhisper Tavern (including Lingxun when inside) */
  tavernPatrons: readonly TavernDynamicPatron[];
  /** Full list of dynamic diners currently eating inside the Night Market Ramen Shop (e.g., 溟溯!) */
  ramenPatrons: readonly TavernDynamicPatron[];
  /** Live atmospheric & achievement context used for reactive greetings and world chatter */
  dialogueContext?: LivingDialogueContext;
}

// ============================================================================
// Safe Living-World Atmosphere & Player Achievement Reader (Zero Circular Deps)
// ============================================================================

const RARE_AND_ABOVE_FISH_IDS: ReadonlySet<string> = new Set([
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

const EPIC_FISH_IDS: ReadonlySet<string> = new Set([
  'rainbow_angelfish',
  'moonlight_jelly',
  'golden_arowana',
  'crimson_sakura_eel',
]);

function safeReadJson(key: string): unknown {
  if (typeof window === 'undefined') return null;
  try {
    const storage = window.localStorage;
    if (!storage) return null;
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function countUniqueStringEntries(value: unknown): number {
  if (!Array.isArray(value)) return 0;
  return new Set(
    value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
  ).size;
}

const DUNGEON_GRADE_ORDER: Readonly<Record<DungeonRunGradeTier, number>> = {
  B: 1,
  A: 2,
  S: 3,
  'S+': 4,
};

function readOuterExploreCompletions(): {
  zones: readonly string[];
  labels: readonly string[];
} {
  const zones: string[] = [];
  const labels: string[] = [];
  if (typeof window === 'undefined') {
    return { zones, labels };
  }
  try {
    if (!window.localStorage) {
      return { zones, labels };
    }
  } catch {
    return { zones, labels };
  }

  const standaloneSpecs: readonly {
    id: string;
    label: string;
    key: string;
    primaryField: 'discoveredIds' | 'visited';
    total: number;
  }[] = [
    {
      id: 'seaside',
      label: '潮汐海滨镇',
      key: 'dongdong_outer_explore_seaside_v1',
      primaryField: 'discoveredIds',
      total: 7,
    },
    {
      id: 'coral',
      label: '珊瑚环礁岛',
      key: 'dongdong_outer_explore_coral_v1',
      primaryField: 'discoveredIds',
      total: 7,
    },
    {
      id: 'maple',
      label: '赤枫古镇',
      key: 'dongdong_outer_explore_maple_v1',
      primaryField: 'visited',
      total: 6,
    },
    {
      id: 'aurora',
      label: '极光雪镇',
      key: 'dongdong_outer_explore_aurora_v1',
      primaryField: 'visited',
      total: 7,
    },
  ];

  for (const spec of standaloneSpecs) {
    try {
      const parsed = safeReadJson(spec.key) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== 'object') continue;
      const list = parsed[spec.primaryField] ?? parsed.discoveredIds ?? parsed.visited;
      if (countUniqueStringEntries(list) >= spec.total) {
        zones.push(spec.id);
        labels.push(spec.label);
      }
    } catch {
      // ignore corrupted outer explore key
    }
  }

  try {
    const hub = safeReadJson('dongdong_outer_explore_hub_v1') as Record<
      string,
      { visited?: unknown; discoveredIds?: unknown } | undefined
    > | null;
    if (hub && typeof hub === 'object') {
      const hubSpecs: readonly { id: 'school' | 'zhaosheng' | 'fortress'; label: string }[] = [
        { id: 'school', label: '绒谷第一学园' },
        { id: 'zhaosheng', label: '昭盛大厦' },
        { id: 'fortress', label: '雾岭老宅' },
      ];
      for (const h of hubSpecs) {
        const entry = hub[h.id];
        if (!entry || typeof entry !== 'object') continue;
        if (countUniqueStringEntries(entry.visited ?? entry.discoveredIds) >= 5) {
          zones.push(h.id);
          labels.push(h.label);
        }
      }
    }
  } catch {
    // ignore corrupted hub explore storage
  }

  return { zones, labels };
}

export function readPlayerWorldAchievements(): PlayerWorldAchievements {
  const k404 = safeReadJson('dongdong_anomaly_train_v1') as Record<string, unknown> | null;
  const k404Endings = Array.isArray(k404?.unlockedEndings) ? k404.unlockedEndings : [];
  const k404Cleared =
    k404?.clearedTrueEnding === true ||
    k404Endings.includes('dawn') ||
    k404Endings.includes('conductor') ||
    (typeof k404?.runsCleared === 'number' && k404.runsCleared > 0);
  const k404AnomaliesFound = Array.isArray(k404?.discoveredAnomalies)
    ? k404.discoveredAnomalies.length
    : 0;

  const lighthouse = safeReadJson('dongdong_lighthouse_mystery_v1') as Record<string, unknown> | null;
  const lighthouseCleared =
    lighthouse?.cleared === true ||
    (typeof lighthouse?.clearCount === 'number' && lighthouse.clearCount > 0);

  const snowstorm = safeReadJson('dongdong_snowstorm_manor_v1') as Record<string, unknown> | null;
  const snowstormCleared =
    snowstorm?.cleared === true ||
    (typeof snowstorm?.clearCount === 'number' && snowstorm.clearCount > 0);

  const ghostShip = safeReadJson('dongdong_ghost_ship_v1') as Record<string, unknown> | null;
  const ghostShipCleared =
    ghostShip?.cleared === true ||
    (typeof ghostShip?.clearCount === 'number' && ghostShip.clearCount > 0);

  const dungeonRaw = safeReadJson('dongdong_dungeon_clear_records_v1');
  const dungeonList = Array.isArray(dungeonRaw) ? dungeonRaw : [];
  let dungeonClears = dungeonList.length;
  let dungeonHasBindingClear = dungeonList.some(
    (rec) =>
      rec &&
      typeof rec === 'object' &&
      Array.isArray((rec as Record<string, unknown>).bindings) &&
      ((rec as Record<string, unknown>).bindings as unknown[]).length > 0
  );
  let dungeonBestGrade: DungeonRunGradeTier | null = null;
  let dungeonBestGradeReason: string | null = null;
  try {
    const records = loadDungeonClearRecords();
    if (records.length > dungeonClears) {
      dungeonClears = records.length;
    }
    let bestRank = 0;
    for (const rec of records) {
      if (Array.isArray(rec.bindings) && rec.bindings.length > 0) {
        dungeonHasBindingClear = true;
      }
      const graded = computeDungeonRunGrade(rec);
      const rank = DUNGEON_GRADE_ORDER[graded.grade] ?? 0;
      if (rank > bestRank) {
        bestRank = rank;
        dungeonBestGrade = graded.grade;
        dungeonBestGradeReason = graded.reason;
      }
    }
  } catch {
    dungeonBestGrade = null;
    dungeonBestGradeReason = null;
  }
  const hasDungeonSPlusClear = dungeonBestGrade === 'S+';
  const hasDungeonSClear = dungeonBestGrade === 'S+' || dungeonBestGrade === 'S';

  const meta = safeReadJson('dongdong_town_meta_v1') as Record<string, unknown> | null;
  const caughtFish =
    meta?.caughtFish && typeof meta.caughtFish === 'object' && !Array.isArray(meta.caughtFish)
      ? (meta.caughtFish as Record<string, unknown>)
      : {};
  let rareFishSpeciesCount = 0;
  let hasEpicFish = false;
  let hasLegendaryFish = false;
  let legendaryFishName: string | null = null;
  for (const [fishId, count] of Object.entries(caughtFish)) {
    if (typeof count !== 'number' || count <= 0) continue;
    if (RARE_AND_ABOVE_FISH_IDS.has(fishId)) rareFishSpeciesCount += 1;
    if (EPIC_FISH_IDS.has(fishId)) hasEpicFish = true;
    if (fishId === 'starry_kun_hatchling') {
      hasLegendaryFish = true;
      legendaryFishName = '传说·星穹鲲幼崽';
    } else if (fishId === 'abyssal_star_eel') {
      hasLegendaryFish = true;
      if (!legendaryFishName) legendaryFishName = '深渊星鳗';
    }
  }

  let crownGiantFishTotalCount = 0;
  let crownGiantFishSpeciesCount = 0;
  try {
    const crownMap =
      meta?.fishCrownCounts &&
      typeof meta.fishCrownCounts === 'object' &&
      !Array.isArray(meta.fishCrownCounts)
        ? (meta.fishCrownCounts as Record<string, unknown>)
        : {};
    for (const [fishId, count] of Object.entries(crownMap)) {
      if (fishId === '__proto__' || fishId === 'constructor' || fishId === 'prototype') continue;
      if (typeof count === 'number' && Number.isFinite(count) && count > 0) {
        const safeCount = Math.min(999_999_999, Math.floor(count));
        if (safeCount > 0) {
          crownGiantFishTotalCount = Math.min(
            Number.MAX_SAFE_INTEGER,
            crownGiantFishTotalCount + safeCount
          );
          crownGiantFishSpeciesCount += 1;
        }
      }
    }
  } catch {
    crownGiantFishTotalCount = 0;
    crownGiantFishSpeciesCount = 0;
  }
  const hasCrownGiantFish = crownGiantFishTotalCount > 0;

  let unlockedKeepsakeIds: FriendBondId[] = [];
  try {
    const ids = getUnlockedFriendKeepsakeIds();
    if (Array.isArray(ids)) {
      unlockedKeepsakeIds = ids;
    }
  } catch {
    unlockedKeepsakeIds = [];
  }
  const unlockedKeepsakeCount = unlockedKeepsakeIds.length;

  let activeFortuneBlessingId: DailyFortuneBlessingId | null = null;
  let activeFortuneBlessingName: string | null = null;
  let activeFortuneBlessingShortLabel: string | null = null;
  try {
    const blessing = getActiveDailyFortuneBlessing();
    if (blessing) {
      activeFortuneBlessingId = blessing.id;
      activeFortuneBlessingName = blessing.name;
      activeFortuneBlessingShortLabel = blessing.shortLabel;
    }
  } catch {
    activeFortuneBlessingId = null;
    activeFortuneBlessingName = null;
    activeFortuneBlessingShortLabel = null;
  }

  const outerExplore = readOuterExploreCompletions();

  const discoveredStarsCount = Array.isArray(meta?.discoveredStars) ? meta.discoveredStars.length : 0;
  const farmHarvests =
    typeof meta?.farmHarvests === 'number' && Number.isFinite(meta.farmHarvests)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(meta.farmHarvests)))
      : 0;
  const hotSpringSoaks =
    typeof meta?.hotSpringSoaks === 'number' && Number.isFinite(meta.hotSpringSoaks)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(meta.hotSpringSoaks)))
      : 0;
  const gachaSpins =
    typeof meta?.gachaSpins === 'number' && Number.isFinite(meta.gachaSpins)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(meta.gachaSpins)))
      : 0;

  return {
    k404Cleared,
    k404AnomaliesFound,
    lighthouseCleared,
    snowstormCleared,
    ghostShipCleared,
    dungeonClears,
    dungeonHasBindingClear,
    rareFishSpeciesCount,
    hasEpicFish,
    hasLegendaryFish,
    legendaryFishName,
    discoveredStarsCount,
    farmHarvests,
    hotSpringSoaks,
    gachaSpins,
    hasCrownGiantFish,
    crownGiantFishTotalCount,
    crownGiantFishSpeciesCount,
    unlockedKeepsakeIds,
    unlockedKeepsakeCount,
    activeFortuneBlessingId,
    activeFortuneBlessingName,
    activeFortuneBlessingShortLabel,
    outerExploreCompletedZones: outerExplore.zones,
    outerExploreCompletedLabels: outerExplore.labels,
    outerExploreCompletedCount: outerExplore.zones.length,
    dungeonBestGrade,
    hasDungeonSPlusClear,
    hasDungeonSClear,
    dungeonBestGradeReason,
  };
}

export function resolveLivingTimePhase(
  skyMode: LivingSkyMode,
  nowMs: number = Date.now()
): LivingTimePhase {
  const hour = new Date(nowMs).getHours();
  if (skyMode === 'sunset') return 'sunset';
  if (skyMode === 'night') {
    return hour >= 23 || hour < 5 ? 'late_night' : 'night';
  }
  return hour >= 5 && hour < 11 ? 'dawn' : 'day';
}

export function resolveLivingWeatherKind(
  season: TownSeason,
  skyMode: LivingSkyMode,
  nowMs: number = Date.now()
): LivingWeatherKind {
  if (season === 'winter') return 'snow';
  const weatherEpoch = Math.floor(nowMs / 180000) + manualShuffleBump;
  const roll = hash01(
    SESSION_SALT * 17 +
      weatherEpoch * 61 +
      (season === 'spring' ? 11 : season === 'summer' ? 29 : 47) +
      (skyMode === 'night' ? 7 : skyMode === 'sunset' ? 3 : 1)
  );
  const rainThreshold = season === 'spring' ? 0.30 : season === 'autumn' ? 0.28 : 0.24;
  if (roll < rainThreshold) return 'rain';
  const mistThreshold = skyMode === 'day' ? rainThreshold + 0.12 : rainThreshold + 0.24;
  if (roll < mistThreshold) return 'mist';
  return 'clear';
}

export function getLivingDialogueContext(
  skyMode: LivingSkyMode,
  nowMs: number = Date.now()
): LivingDialogueContext {
  const season = loadTownSeason();
  return {
    skyMode,
    timePhase: resolveLivingTimePhase(skyMode, nowMs),
    season,
    weather: resolveLivingWeatherKind(season, skyMode, nowMs),
    achievements: readPlayerWorldAchievements(),
  };
}

// Per-session random salt so every visit feels genuinely alive and unpredictable!
const SESSION_SALT = Math.floor(Math.random() * 100000);
let manualShuffleBump = 0;

// Short-TTL memoization cache for getLivingWorldSnapshot (prevents per-frame localStorage + JSON.parse storms)
const LIVING_SNAPSHOT_CACHE_TTL_MS = 4000;
interface LivingSnapshotCacheEntry {
  readonly skyMode: LivingSkyMode;
  readonly epoch: number;
  readonly shuffleBump: number;
  readonly cachedAtMs: number;
  readonly snapshot: LivingWorldSnapshot;
}
const livingSnapshotCache = new Map<LivingSkyMode, LivingSnapshotCacheEntry>();
let livingCacheListenersAttached = false;

export function invalidateLivingWorldSnapshotCache(): void {
  livingSnapshotCache.clear();
}

function ensureLivingCacheInvalidationListeners(): void {
  if (livingCacheListenersAttached || typeof window === 'undefined') return;
  livingCacheListenersAttached = true;
  const invalidate = () => {
    livingSnapshotCache.clear();
  };
  window.addEventListener('storage', invalidate);
  window.addEventListener('furrytown:save-slot-changed', invalidate);
  window.addEventListener('furrytown:main-story-changed', invalidate);
  window.addEventListener('dongdong:main-story-changed', invalidate);
  window.addEventListener('dongdong:season-changed', invalidate);
  window.addEventListener('dongdong:friend-bond-changed', invalidate);
  window.addEventListener('furrytown:gameplay-loop-changed', invalidate);
  window.addEventListener('dongdong:lighthouse-mystery-changed', invalidate);
  window.addEventListener('dongdong:ghost-ship-changed', invalidate);
  window.addEventListener('dongdong:maple-parade-changed', invalidate);
  window.addEventListener('dongdong:snowstorm-manor-changed', invalidate);
  window.addEventListener('dongdong:midnight-zoo-changed', invalidate);
  window.addEventListener('dongdong:anomaly-train-changed', invalidate);
  window.addEventListener('dongdong:cloud-observatory-changed', invalidate);
  window.addEventListener('dongdong:amber-museum-changed', invalidate);
  window.addEventListener('dongdong:midnight-cinema-changed', invalidate);
  window.addEventListener('dongdong:honey-mill-changed', invalidate);
}

export function bumpLivingWorldMood(): void {
  manualShuffleBump += 1;
  livingSnapshotCache.clear();
}

function hash01(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

// Tavern seating / standing anchor spots (verified inside tavern_interior walkable/bar zones)
const TAVERN_SEATS = [
  { x: 186, y: 248, facing: 'right' as const, pose: 'hold_item' as const, area: '吧台左座' },
  { x: 256, y: 248, facing: 'left' as const, pose: 'hold_item' as const, area: '吧台右座' },
  { x: 158, y: 298, facing: 'right' as const, pose: 'sit_a' as const, area: '壁炉圆桌' },
  { x: 432, y: 298, facing: 'left' as const, pose: 'sit_a' as const, area: '中央橡木桌' },
  { x: 468, y: 274, facing: 'left' as const, pose: 'hold_item' as const, area: '窗边小酌席' },
] as const;

interface PatronCandidate {
  id: string;
  outdoorNpcId?: TownNpcId;
  interiorNpcId?: string;
  nb3SpriteId: string;
  name: string;
  shortName: string;
  emoji: string;
  title: string;
  accent: string;
  drinkName: string;
  dayWeight: number;
  duskWeight: number;
  nightWeight: number;
  dailyGiftCoins: number;
  greeting: string;
  lines: readonly string[];
}

const TAVERN_PATRON_POOL: readonly PatronCandidate[] = [
  {
    id: 'patron_bear_master',
    outdoorNpcId: 'bear_scrub_master',
    nb3SpriteId: 'town_bear_scrub_master',
    name: '大熊师傅',
    shortName: '大熊师傅',
    emoji: '◆',
    title: '樱花温泉搓澡师傅 · 酒馆麦芽汽水常客',
    accent: '#d97706',
    drinkName: '冰镇蜂蜜麦芽啤',
    dayWeight: 0.14,
    duskWeight: 0.58,
    nightWeight: 0.86,
    dailyGiftCoins: 8,
    greeting: '哈哈！白天给客人们搓完澡浑身冒热气，晚上必须来风语酒馆灌一大杯冰蜂蜜麦芽酒才够劲',
    lines: [
      '凌小龙调的这杯风薄荷蜂蜜麦芽，冰冰凉凉带点青柠香，比温泉冰牛奶还解乏！',
      '刚才听小龙聊他又在折腾什么好玩的小程序，咱虽然看不懂代码，但听着就觉得特厉害',
      '等我喝完这杯就回温泉看汤池温度，你也坐下歇会儿别老紧绷着～',
    ],
  },
  {
    id: 'patron_fox_adong',
    outdoorNpcId: 'fox_shopkeeper',
    nb3SpriteId: 'town_fox_shopkeeper',
    name: '阿东店长',
    shortName: '阿东',
    emoji: '◆',
    title: '小屋杂货店长 · 夜市微醺情报通',
    accent: '#fb923c',
    drinkName: '柑橘风铃果酒',
    dayWeight: 0.16,
    duskWeight: 0.52,
    nightWeight: 0.78,
    dailyGiftCoins: 8,
    greeting: '哟，你也来风语酒馆啦！忙完小屋杂货进货，我就爱溜来这儿喝杯柑橘果酒听听小曲儿',
    lines: [
      '风语酒馆晚上最热闹了，大熊师傅、老河狸还有雪豹零度经常不约而同凑一块儿聊天！',
      '听说凌巽平时看着随性，其实单刷委托效率高得离谱——法师只是挂名，真动起手来啥武器都能耍得虎虎生风',
      '酒馆右墙那块悬赏委托板每天都有新单子，顺手接一单就能赚蜜罐币喔！',
    ],
  },
  {
    id: 'patron_snowleopard',
    outdoorNpcId: 'snowleopard_gamer',
    nb3SpriteId: 'town_snowleopard_gamer',
    name: '电玩少年·零度',
    shortName: '零度',
    emoji: '◆',
    title: '夜市霓虹电玩高手 · 风语酒馆夜猫子',
    accent: '#38bdf8',
    drinkName: '蓝莓气旋特调',
    dayWeight: 0.22,
    duskWeight: 0.62,
    nightWeight: 0.88,
    dailyGiftCoins: 8,
    greeting: '刚好撞见～刚打完一局地牢速通，来风语酒馆点杯蓝莓气旋冰饮顺便找 0x 聊聊游戏攻略',
    lines: [
      `凌巽打游戏手感超稳，偶尔还会自己写点奇思妙想的小工具，${EDITION.hasStudyFeatures ? '计算机系' : '星穹工坊'}大佬就是不一样！`,
      '白天我多半在夜市外面溜达，天黑之后这间酒馆的暖光和壁炉才是我的快乐老家',
      '这杯蓝莓气旋加了薄荷碎冰，喝一口感觉连操作反应速度都能快 0.1 秒！',
    ],
  },
  {
    id: 'patron_beaver',
    outdoorNpcId: 'beaver_angler',
    nb3SpriteId: 'town_beaver_angler',
    name: '河狸钓翁·老木',
    shortName: '老木',
    emoji: '◆',
    title: '绒溪老钓客 · 橡木桌讲故事常客',
    accent: '#b45309',
    drinkName: '暖心姜汁苹果酒',
    dayWeight: 0.12,
    duskWeight: 0.54,
    nightWeight: 0.74,
    dailyGiftCoins: 8,
    greeting: '收竿啦收竿啦！水边入夜风凉，来风语酒馆烤着壁炉喝口热姜汁苹果酒，别提多舒坦了',
    lines: [
      '白天在绒溪鱼塘那头偶尔能碰见凌小龙吹风看水景，年轻人懂生活、不吵不闹的，我很喜欢。',
      '这酒馆的橡木吧台和悬梁雕花可都是实打实的好木料，坐在这儿听杯盏叮当声真治愈。',
    ],
  },
  {
    id: 'patron_otter',
    outdoorNpcId: 'otter_painter',
    nb3SpriteId: 'town_otter_painter',
    name: '水獭画师·团子',
    shortName: '团子',
    emoji: '◆',
    title: '水彩速写水獭 · 夜间灵感采集者',
    accent: '#0ea5e9',
    drinkName: '青柠风铃苏打',
    dayWeight: 0.18,
    duskWeight: 0.48,
    nightWeight: 0.66,
    dailyGiftCoins: 8,
    greeting: '嘘～我正在速写风语酒馆吊灯洒在酒杯上的暖金色高光呢，顺便蹭杯冰青柠苏打',
    lines: [
      '白天去河边画风景，晚上来酒馆画来来往往的微醺旅人——活生生的小镇最适合写生了！',
      '凌巽那头蓝金挑染的龙鬃在酒馆壁炉火光下特别出片，我偷偷在速写本里画了好几页',
    ],
  },
  {
    id: 'patron_ramian',
    interiorNpcId: 'npc_ramian',
    nb3SpriteId: 'town_ramian_bluepanda',
    name: '蓝熊猫·拉面',
    shortName: '拉面',
    emoji: '◆',
    title: '隔壁拉面馆主理人 · 串门蹭喝好友',
    accent: '#38bdf8',
    drinkName: '冰爽柚子气泡饮',
    dayWeight: 0.1,
    duskWeight: 0.36,
    nightWeight: 0.58,
    dailyGiftCoins: 10,
    greeting: '嘿！我趁汤锅小火慢炖的空档把摊位交给阿焰，溜过来找室友凌巽碰一杯～',
    lines: [
      '凌巽放假最爱到处探店找好吃的，每次他回来都能给我安利一堆新奇汤底灵感！',
      '等我喝完这杯柚子气泡饮就回隔壁拉面馆继续颠勺，待会儿来嗦碗热乎夜宵面呀',
    ],
  },
  {
    id: 'patron_rf_cui',
    interiorNpcId: 'npc_rf_cui',
    nb3SpriteId: 'town_rf_cuimingzhe',
    name: '魔导吟游狼·RF崔铭哲',
    shortName: 'RF崔铭哲',
    emoji: '◆',
    title: '星弦魔法铺主理人 · 偶来小酌的吟游诗人',
    accent: '#60a5fa',
    drinkName: '蓝莓星露热红酒',
    dayWeight: 0.08,
    duskWeight: 0.28,
    nightWeight: 0.48,
    dailyGiftCoins: 10,
    greeting: '刚好魔法铺今晚歇一会儿琴弦，过来风语酒馆点杯蓝莓星露热饮，顺便听听大家聊冒险趣事',
    lines: [
      '风语酒馆的壁炉声和吊灯风铃特别治愈，待会儿回魔法铺聚光灯舞台还能写进新歌里',
      '能和凌巽、拉面还有小镇的大家在酒馆偶遇小酌，这就是活生生的福瑞小镇最棒的时刻',
    ],
  },
];

export const XIAOYU_PROFILE = {
  id: 'npc_xiaoyu',
  nb3SpriteId: 'town_xiaoyu',
  name: '霜翼旅者·萧羽',
  shortName: '萧羽',
  emoji: '◆',
  title: `极光雪镇 & ${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}漫游旅客`,
  accent: '#7dd3fc',
  dailyGiftCoins: 10,
  auroraGreeting:
    '你好呀～极光雪镇的冰风吹在羽毛上特别清爽。我正沿着雪松湖边慢慢散步看极光呢，你也来这儿躲避喧嚣、喝杯热可可吗？',
  outdoorGreeting:
    `嗨～又在${EDITION.isPureGame ? '福瑞小镇' : '东东的小镇'}偶遇啦！我平时就在极光雪镇和${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}之间随心逛逛，这边烟火气暖烘烘的，和雪镇的静谧刚好互补`,
  tavernGreeting:
    '旅途中最舒服的事，就是在风语酒馆歇歇翅膀、点一杯冰薄荷温热可可～你也刚逛完夜市进来坐坐吗？',
  lines: [
    `我叫萧羽，是一只四处游历的霜翼旅客～没有固定落脚点，喜欢在极光雪镇看翡翠极光，也常飞来${EDITION.isPureGame ? '福瑞小镇' : '东东的小镇'}晒太阳逛市集`,
    `背后这对冰蓝渐变的羽毛翅膀最喜欢微凉的晚风，不过${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}的樱花温泉和暖黄灯笼也让我舍不得离开呢～`,
    '在魔法穿衣镜里切换成「霜翼幻兽·萧羽」，就能换上我的 7 套霜蓝羽翼装束（连帽卫衣、丹宁工装、星霜披风、格纹衬衫、雪花毛衣、星轨战甲和霜翼泳裤）一起去探险哦！',
    '旅途不必赶路，在极光雪镇听风雪、在绒溪鱼塘看水波、在夜市尝一口热腾腾的拉面，每一处都是好风景',
  ],
} as const;

export const MINGSU_PROFILE = {
  id: 'npc_mingsu',
  nb3SpriteId: 'town_mingsu',
  name: '流云狼·溟溯',
  shortName: '溟溯',
  emoji: '◆',
  title: '红M帽流云狼 · 小镇漫步家 & 拉面馆头号常客',
  accent: '#facc15',
  dailyGiftCoins: 12,
  ramenGreeting:
    '哟，你也来拉面馆啦！我刚点了一碗加叉烧溏心蛋的招牌豚骨拉面，顺便再来杯波霸奶茶——热呼呼嗦一口简直太香了！',
  outdoorGreeting:
    '嗨！我刚在小镇里慢悠悠晃荡吹风呢～走累了准备一会儿再去夜市拉面馆嗦一碗热汤面，要不要一块儿？',
  lines: [
    `喊我溟溯就好！平时最喜欢在${EDITION.isPureGame ? '福瑞小镇' : '东东的小镇'}四处闲逛看风景，逛饿了就直奔福瑞夜市的拉面馆加餐`,
    '拉面馆的招牌豚骨浓汤配上黑糖波霸珍珠奶茶，是我每次来夜市的必点套餐，店长拉面和主厨阿焰手艺一绝！',
    '头上这顶红色 M 字遮阳帽几乎是我出门标配——只有去樱花温泉换泳装泡汤时才会摘下来，露出额头正中的金白流云弯月纹',
    '在穿衣镜里选「流云狼·溟溯」，我的灰蓝樱花羽织、米杏冲锋金铃夹克、墨青流云魔导羽织、赛博战衣和温泉泳装等 7 套衣服全都能试穿哦！',
    '有空多来拉面馆或者小镇路上偶遇我呀，今天心情超好，请你一起沾沾金白流云的好运气',
  ],
} as const;

export const DONGDONG_PROFILE = {
  id: 'npc_dongdong',
  nb3SpriteId: 'town_dongdong',
  name: '橙色小狐狸·东东',
  shortName: '东东',
  emoji: '◆',
  title: `${EDITION.isPureGame ? '绒谷小屋' : '东东的小屋'}主人 · 与脆脆鲨形影不离`,
  accent: '#f59e0b',
  dailyGiftCoins: 15,
  livingGreeting:
    '欢迎来做客呀！我正跟脆脆鲨在客厅一起窝着听歌呢～额头上的四分休止符和耳边蓝音符今天也在跟着节奏闪哦！',
  loftGreeting:
    '嘿嘿，脆脆鲨在阁楼逛，我就寸步不离跟在旁边！要不要一起看书、打游戏或者去楼下听黑胶唱片？',
  sunroomGreeting:
    '和脆脆鲨在星穹观星展馆晒太阳超治愈～他去哪我就去哪，一步都不落下！',
  outdoorGreeting:
    '哈哈，在小镇里遇到我们俩啦！只要看到脆脆鲨，转头就能在旁边找到我——我们一直都是形影不离的搭档！',
  tavernGreeting:
    '陪脆脆鲨来风语酒馆小坐一会儿～他点海盐星蓝气泡饮，我点橙香音符苏打，坐一块儿聊聊天最舒服啦！',
  lines: [
    '我是这间小屋的主人东东！额头上的黑色四分休止符和耳朵上的蓝色十六分音符耳饰就是我的专属标志',
    '不管脆脆鲨是在小屋客厅、二楼阁楼、星穹展馆，还是去鱼塘、樱花温泉、夜市或风语酒馆，我都会乖乖跟在他身边形影不离～',
    '穿衣镜里选「橙色小狐狸·东东」就可以亲自操控我，米杏连帽卫衣、暖橙格纹、音符背带裤、星月乐谱斗篷、赛博音律战衣等 7 套皮肤全都能换！',
    '要是你自己切成了「东东」来玩，我就把舞台完完全全交给你，让你自己去跟脆脆鲨贴贴（绝对不出现两个东东分身哦）',
    `听完歌、泡完温泉、刷完地牢，随时回${EDITION.isPureGame ? '绒谷小屋' : '东东的小屋'}歇歇脚，这里永远亮着暖灯等你！`,
  ],
} as const;

export const CUICUISHA_PROFILE = {
  id: 'npc_cuicuisha',
  nb3SpriteId: 'town_cuicuisha',
  name: '深蓝狐狸·脆脆鲨',
  shortName: '脆脆鲨',
  emoji: '◆',
  title: `东东的专属对象 · ${EDITION.isPureGame ? '绒谷小屋' : '东东小屋'}常驻居民`,
  accent: '#38bdf8',
  dailyGiftCoins: 15,
  livingGreeting:
    '东东回来啦！我刚在客厅帮你把抱枕拍松软了，还留了温热的海盐牛奶～要不要一起窝沙发休息一会儿，或者带我出门逛逛小镇？',
  loftGreeting:
    '嘿嘿，我在二楼阁楼翻你收藏的小玩意呢～右耳的小蓝铃铛一晃就叮当响，过来贴贴嘛东东！',
  sunroomGreeting:
    '星穹观星展馆的采光真舒服呀！我正晒着太阳看窗外云朵发呆呢，待会儿要不要一起去海边或者温泉散散步？',
  outdoorGreeting:
    '哇，在小镇里也能刚好偶遇东东！我刚从家里溜达出来透透气，耳边护目镜和小铃铛都在发光呢～要不要一起走一段？',
  tavernGreeting:
    '东东！我溜来风语酒馆点了一杯海盐星蓝气泡特调，听大家聊天超热闹～喝完这杯就跟你一起回我们的小屋！',
  lines: [
    `住在${EDITION.isPureGame ? '绒谷小屋' : '东东的小屋'}每天都超安心～没事就在一楼客厅、二楼阁楼和星穹观星展馆来回串门，顺便等你回家贴贴`,
    '你看我左耳挂的反光护目镜、右耳的蓝白麻花绳和小蓝铃铛，还有鼻梁上的小创可贴，今天状态是不是满分呀～',
    '只要你切到穿衣镜里的「深蓝狐狸·脆脆鲨」，我 7 套衣服（复古格纹、鲨鲨背带、星海披风、冲浪卫衣、毛衣围巾、赛博战甲和浪花泳裤）都可以随时换着穿哦！',
    '白天我有时候在家等你，有时候会去庭院、鱼塘、樱花温泉或者夜市逛逛——要是逛夜市顺路，我还会偷偷给东东带份好吃的宵夜',
    '别看我叫脆脆鲨，其实是一只带着浪花大尾巴和粉色肉垫的深蓝小狐狸～只对东东一个人撒娇贴贴',
  ],
} as const;

export const LINGXUN_PROFILE = {
  id: 'npc_lingxun',
  nb3SpriteId: 'town_lingxun',
  name: '风系龙·凌巽 (0x)',
  shortName: '凌巽',
  emoji: '◆',
  title: EDITION.hasStudyFeatures
    ? '风系魔导 & 全武器冒险者 · 计算机系探索家'
    : '风系魔导 & 全武器冒险者 · 极客探索家',
  accent: '#38bdf8',
  dailyGiftCoins: 10,
  barGreeting:
    '哟，风语酒馆见。刚交完一单悬赏委托，正坐吧台喝杯冰风薄荷麦芽酒歇口气——要不要一起小酌一杯，或者顺手看看旁边委托板？',
  boardGreeting:
    '正好在翻委托板。虽说挂的是风系法师名号，但刀剑弓枪法杖我都用得顺手，挑个顺眼的悬赏赚点零花钱，回头再去逛吃探店',
  outdoorGreeting:
    '出来吹吹风、看看风景挺舒服的。平时写代码、做委托累了，我就喜欢在野外或者夜市慢慢转悠，听听歌顺便找找哪家店东西好吃',
  lines: [
    '喊我凌巽、凌小龙、小龙或者 0x 都行～聊音乐、唱歌、打游戏、美食探店或者自己做的好玩小项目我都很有兴趣',
    '职业栏写着风系法师，不过真遇到棘手委托时，剑戟长枪顺手抄起来就上——多会几手武器心里踏实',
    '空闲时候要么在野外吹风看风景，要么就来风语酒馆点杯酒发会儿呆，节奏舒服最重要。',
    '我平时比较看重彼此的分寸和距离感，大家轻松相处、一起聊点好玩的事或者去品尝美食就很开心啦',
    '对了，在魔法穿衣镜里选「风系龙·凌巽(0x)」就能直接切换成我，7 套衣服全都有，去地牢肉鸽试全武器超带感！',
  ],
} as const;

export const TAVERN_COMMISSIONS = [
  {
    id: 'comm_wind_breeze',
    title: '采集三缕夜市风铃余韵',
    rank: 'C 级轻松委托',
    reward: 18,
    poster: '凌巽 (0x)',
    flavor: '「听着风铃声调校风系共鸣水晶，顺手帮你把报酬结了。」',
  },
  {
    id: 'comm_weapon_polish',
    title: '地牢武器库手感试刀反馈',
    rank: 'B 级冒险委托',
    reward: 25,
    poster: '凌巽 (0x)',
    flavor: '「法师也得常保养近战武器——帮我测试几套连招配重吧。」',
  },
  {
    id: 'comm_food_scout',
    title: '福瑞夜市隐藏美食探店测评',
    rank: 'A 级吃货委托',
    reward: 22,
    poster: '凌巽 & 拉面',
    flavor: '「假期最大乐趣就是到处找好吃的！把今日推荐菜单带回来。」',
  },
  {
    id: 'comm_code_gadget',
    title: '调试酒馆点歌风鸣小装置',
    rank: 'S 级极客委托',
    reward: 30,
    poster: '0x 的小作坊',
    flavor: '「我自己做了个自动跟节拍闪烁的像素风灯，差最后一步联调！」',
  },
] as const;

// ============================================================================
// Context-Aware Living Dialogue Enrichment (Time / Weather / Season / Feats)
// ============================================================================

function mergeUniqueLines(
  priority: readonly (string | null | undefined)[],
  base: readonly string[]
): readonly string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of priority) {
    if (line && !seen.has(line)) {
      seen.add(line);
      out.push(line);
    }
  }
  for (const line of base) {
    if (line && !seen.has(line)) {
      seen.add(line);
      out.push(line);
    }
  }
  return out;
}

function buildDynamicPatronDialogue(
  patronId: string,
  baseGreeting: string,
  baseLines: readonly string[],
  ctx: LivingDialogueContext
): { greeting: string; lines: readonly string[] } {
  const { timePhase, season, weather, achievements: ach } = ctx;
  let greeting = baseGreeting;
  const extra: string[] = [];
  const primaryOuterZone = ach.outerExploreCompletedLabels[0] ?? '外域城镇';

  switch (patronId) {
    case 'npc_lingxun': {
      if (weather === 'rain') {
        greeting = '外面雨丝刚落下来，酒馆里正好听雨喝风薄荷麦芽。这种天气写代码或者发会儿呆，节奏都很对味';
      } else if (weather === 'snow') {
        greeting = '落雪天进酒馆，推门那阵冷风混着壁炉暖气挺舒服的。喝完这杯风薄荷麦芽，再去雪地里走走也不错';
      } else if (timePhase === 'late_night') {
        greeting = '这么晚还没睡？风语酒馆后半夜最清静，少了吵闹声，刚好适合边喝麦芽酒边理清脑子里的怪点子';
      } else if (timePhase === 'sunset') {
        greeting = '傍晚斜阳打在吧台橡木上挺好看的。刚清完一单顺手委托，坐下来缓口气，你今天逛得怎么样？';
      } else if (timePhase === 'dawn') {
        greeting = '早。趁人少来酒馆翻一眼今天的悬赏板，顺手喝杯低度风薄荷麦芽提提神——早起的风确实更清透些';
      }
      if (ach.hasDungeonSPlusClear) {
        extra.push(
          `刚在委托板边听说你打出了深渊地牢「S+ · 传奇无双」勋章（${ach.dungeonBestGradeReason ?? '巅峰无双战绩'}）？漂亮。这种操作精度和临场决策，放整个冒险工会里都够写进教科书了`
        );
      } else if (ach.hasDungeonSClear) {
        extra.push(
          '深渊地牢已经拿下 S 级精锐勋章了吧？出手干脆利落不拖泥带水，今晚吧台这杯冰风薄荷麦芽算我敬你'
        );
      } else if (ach.dungeonHasBindingClear) {
        extra.push('听说你开着自限束缚把像素地牢打穿了？硬核。连我平时都得挑顺手武器，这操作和容错率确实够稳');
      } else if (ach.dungeonClears > 0) {
        extra.push(`地牢已经通关 ${ach.dungeonClears} 次了吧？实战手感练出来了，回头有空聊聊不同武器的连招配重也挺有意思`);
      }
      if (ach.unlockedKeepsakeIds.includes('lingxun')) {
        extra.push(
          `那枚「${FRIEND_KEEPSAKES.lingxun.name}」戴着还顺手吧？平时我不爱客套，老友之间靠这声清脆风铃对暗号，比长篇寒暄舒服得多`
        );
      }
      if (ach.hasCrownGiantFish) {
        extra.push(
          `听说你连 ${ach.crownGiantFishTotalCount} 条带金冠的皇冠巨物都拽出水面了？收竿时机掐得这么准，连老木刚才在吧台都在夸你`
        );
      }
      if (ach.outerExploreCompletedCount > 0) {
        extra.push(
          `已经把「${primaryOuterZone}」在内共 ${ach.outerExploreCompletedCount} 处外域探索到 100% 了？这份地图覆盖率，比我写全路径遍历脚本还扎实`
        );
      }
      if (ach.k404Cleared) {
        extra.push('K404 午夜专列的事我也听说了。一堆互相矛盾的守则还能把真相摸透，感觉比熬夜 debug 状态机还考验定力');
      }
      if (ach.lighthouseCleared) {
        extra.push('海滨灯塔那套老钟表棱镜居然真被你修通了——昨晚在风里都能隐约瞥见远方的灯束，解谜思路挺利落');
      }
      if (season === 'autumn') {
        extra.push('秋天傍晚的风带着枫叶干爽味，走完一圈夜市再回酒馆小酌一杯，一年里就属这阵子最舒服');
      } else if (season === 'summer') {
        extra.push('仲夏夜闷热的时候，这杯加了碎冰的风薄荷麦芽就是最优解，喝完出门看萤火虫刚好');
      }
      break;
    }

    case 'npc_mingsu': {
      if (weather === 'snow') {
        greeting = '外面飘雪呢！这种天不冲进拉面馆嗦一碗滚烫的叉烧豚骨拉面简直对不起冬天——快坐，头汤正香！';
      } else if (weather === 'rain') {
        greeting = '下雨天和拉面馆就是绝配！听着檐角雨声吹着热气嗦面，再来杯温热黑糖波霸，浑身湿气一扫而空！';
      } else if (timePhase === 'late_night') {
        greeting = '深夜食堂时间到！这时候人少汤浓，阿焰刚熬好的骨汤挂在面条上最绝，你也被香味勾进来了吧？';
      } else if (timePhase === 'sunset') {
        greeting = '夕阳刚落山肚子就准时抗议了～趁夜市晚高峰前抢占吧台头号座位，招牌豚骨加双份叉烧安排上！';
      } else if (timePhase === 'dawn') {
        greeting = `早呀！别笑我一大早就来拉面馆报到——早汤鲜得很，吃饱了才有力气绕${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}慢悠悠晃一天！`;
      }
      if (ach.outerExploreCompletedCount > 0) {
        extra.push(
          `好家伙，连「${primaryOuterZone}」在内足足 ${ach.outerExploreCompletedCount} 处外域地标都被你 100% 摸透啦？比我戴着红 M 帽满世界巡风还利索，这碗叉烧溏心蛋拉面算为你接风！`
        );
      }
      if (ach.unlockedKeepsakeIds.includes('mingsu')) {
        extra.push(
          `哟，我送你的「${FRIEND_KEEPSAKES.mingsu.name}」还妥帖揣着呢？凭这件信物，拉面馆吧台最暖和的黄金座永远替你占着，今晚汤头管够！`
        );
      }
      if (ach.hasDungeonSPlusClear) {
        extra.push(
          '深渊地牢直接干出了「S+ · 传奇无双」勋章？够顶！这身法比流云掠过夜市屋檐还快，必须来碗双倍叉烧豚骨面配波霸庆功！'
        );
      } else if (ach.hasDungeonSClear) {
        extra.push(
          '听说你拿下深渊地牢 S 级精锐勋章啦？硬仗打得漂亮，快趁热把这碗浓汤拉面嗦干抹净回回元气！'
        );
      } else if (ach.dungeonClears > 0) {
        extra.push('听说你刚从像素地牢凯旋？打完硬仗必须用一碗滚烫豚骨拉面回满体力，今天这顿算我替你向拉面店长喊加面！');
      }
      if (ach.activeFortuneBlessingId === 'kitchen_hearth') {
        extra.push(
          `今天签运居然是「${ach.activeFortuneBlessingName}」？难怪刚掀帘进拉面馆就觉得这锅豚骨汤比平时还香三分，厨神运势直接拉满！`
        );
      } else if (ach.activeFortuneBlessingName) {
        extra.push(
          `听说你今日启了「${ach.activeFortuneBlessingName}」（${ach.activeFortuneBlessingShortLabel ?? '吉运加持'}）？趁好运当头多逛几圈，饿了随时来吧台找我碰碗！`
        );
      }
      if (ach.k404Cleared) {
        extra.push('居然真敢坐 K404 午夜专列还平安回来啦？够胆！压压惊别客气，热汤配波霸奶茶包治一切半夜惊魂');
      }
      if (ach.hasLegendaryFish) {
        extra.push(`连「${ach.legendaryFishName ?? '传说大鱼'}」都被你钓上来了？拉面刚才还开玩笑说想研究鱼骨汤底呢，放心，咱只敢画在菜单上瞻仰！`);
      }
      if (season === 'winter') {
        extra.push('冬天下雪出门红 M 帽檐都会沾一层白霜，还是进拉面馆摘帽嗦热面最过瘾！');
      } else if (season === 'summer') {
        extra.push('夏天热归热，吹着风扇吃热汤拉面再猛吸一口冰波霸奶茶，那种冰火反差才是终极享受～');
      }
      break;
    }

    case 'npc_cuicuisha': {
      if (weather === 'rain') {
        greeting = '东东！外面淅淅沥沥在下雨，我和东东溜进风语酒馆避避雨～点杯海盐星蓝气泡饮听雨声，好惬意呀！';
      } else if (weather === 'snow') {
        greeting = '雪花落进酒馆门口的暖光里好好看！手有点凉凉的，喝完这杯特调就跟东东牵手回暖呼呼的小屋吧～';
      } else if (timePhase === 'late_night') {
        greeting = '这么晚还在酒馆偶遇啦～壁炉火光暖烘烘的，右耳的小蓝铃铛都不敢晃太大声，怕吵到打盹的客人呢';
      } else if (timePhase === 'sunset') {
        greeting = '黄昏的光洒进酒馆窗格子超温柔！刚逛完街进来歇歇脚，要不要坐我们旁边一起聊今天的小镇见闻？';
      }
      if (ach.hasCrownGiantFish) {
        extra.push(
          `哇啊啊！！听说你拉上来了 ${ach.crownGiantFishTotalCount} 条金灿灿的皇冠巨物鱼获（集齐 ${ach.crownGiantFishSpeciesCount} 种鱼王金冠）！大尾巴比我还神气，必须给它星穹展馆最亮的一盏聚光灯！`
        );
      }
      if (ach.unlockedKeepsakeIds.includes('cuicuisha')) {
        extra.push(
          `嘿嘿，你身上那枚「${FRIEND_KEEPSAKES.cuicuisha.name}」一晃我就听见啦！不管是游艺厅冲榜还是逛风语酒馆，头号搭档位置永远只给你留着～`
        );
      }
      if (ach.activeFortuneBlessingId === 'arcade_luck') {
        extra.push(
          `今天签文开了「${ach.activeFortuneBlessingName}」！游艺厅结算额外加码，喝完这杯海盐气泡饮咱们快去把街机高分榜全刷成咱俩的名字！`
        );
      } else if (ach.activeFortuneBlessingName) {
        extra.push(
          `今天抽到了「${ach.activeFortuneBlessingName}」的好彩头呀！感觉右耳小蓝铃铛都在跟着沾喜气，今天做什么都会超顺利的～`
        );
      }
      if (ach.hasDungeonSPlusClear || ach.hasDungeonSClear) {
        extra.push(
          `连深渊地牢都拿下了 ${ach.dungeonBestGrade} 级勋章？！不愧是本大侠认证的王牌冒险搭档，这杯海盐星蓝特调必须跟你狠狠碰一杯！`
        );
      }
      if (ach.k404Cleared) {
        extra.push('听说你把 K404 午夜列车的谜团都解开啦？我之前听车站风声还有点紧张呢，平安回来太厉害了，必须夸夸！');
      }
      if (ach.hasLegendaryFish) {
        extra.push(`星穹观星展馆里好像多了「${ach.legendaryFishName ?? '传说鱼获'}」的记录！亮晶晶的像把星海装进玻璃缸里一样，超级好看！`);
      }
      if (ach.lighthouseCleared) {
        extra.push('海滨灯塔重新亮起来那天，我好像在窗边望见远方海面闪了一道金光，原来是你帮大家解开的谜题呀！');
      }
      break;
    }

    case 'npc_dongdong': {
      if (weather === 'rain') {
        greeting = '雨天来风语酒馆躲雨太对了！雨点敲着木窗像天然爵士鼓点，陪脆脆鲨喝杯橙香气泡饮刚好找找新歌灵感～';
      } else if (weather === 'snow') {
        greeting = '下雪天酒馆的吊灯显得特别暖！我和脆脆鲨刚从雪地里抖落一身碎雪进来，快过来一起烤烤壁炉吧！';
      } else if (timePhase === 'late_night') {
        greeting = '夜深啦，酒馆里只剩壁炉噼啪声和轻音乐～我和脆脆鲨待会儿就回家放一张舒缓黑胶，你也别熬太晚哦！';
      } else if (timePhase === 'sunset') {
        greeting = '傍晚的橘色晚霞配风语酒馆的暖灯刚好合拍！我和脆脆鲨刚点好特调，要不要一起来聊两句？';
      }
      if (ach.unlockedKeepsakeIds.includes('dongdong')) {
        extra.push(
          `每次看见你把「${FRIEND_KEEPSAKES.dongdong.name}」带在身边，我就觉得小屋留声机的 33 转旋律一直跟着咱们满小镇走呢～今晚回家放那张私藏 B 面黑胶好不好？`
        );
      }
      if (ach.activeFortuneBlessingName) {
        extra.push(
          `今天求到的「${ach.activeFortuneBlessingName}」（${ach.activeFortuneBlessingShortLabel ?? '今日吉运'}）正闪着好运呢！趁着运势这么合拍，我和脆脆鲨陪你把小镇逛个痛快～`
        );
      }
      if (ach.hasCrownGiantFish) {
        extra.push(
          `听大伙说你钓上了 ${ach.crownGiantFishTotalCount} 条破纪录的皇冠巨物鱼获！简直像在绒溪水面奏出一记最亮眼的强音符，太帅啦！`
        );
      }
      if (ach.outerExploreCompletedCount > 0) {
        extra.push(
          `你已经把「${primaryOuterZone}」等 ${ach.outerExploreCompletedCount} 处外域探索到 100% 啦！每一程旅途回忆都值得写成一首温暖民谣收进小屋歌单里呢～`
        );
      }
      if (ach.dungeonClears > 0) {
        extra.push(`听说你把像素地牢打通了！冒险回来随时回${EDITION.isPureGame ? '绒谷小屋' : '东东的小屋'}听唱片歇脚，英雄归来值得放一首最燃的胜利主题曲！`);
      }
      if (ach.k404Cleared || ach.lighthouseCleared) {
        extra.push('又是午夜列车又是海滨灯塔的，小镇的奇闻怪谈全被你一步步解开了——回头真该给你写进小屋纪念册里！');
      }
      break;
    }

    case 'npc_xiaoyu': {
      if (weather === 'snow') {
        greeting = '落雪的天气连风语酒馆门外都有点像极光雪镇了呢～不过这边壁炉更暖，捧一杯冰薄荷热可可刚好中和羽翼上的寒气';
      } else if (weather === 'rain') {
        greeting = '细雨沾在霜蓝羽毛上会沉甸甸的，所以先飞来风语酒馆避避雨、烘暖翅膀。听着檐下滴水喝热可可，倒也别有风味';
      } else if (timePhase === 'late_night') {
        greeting = '深夜的风语酒馆比极光雪镇多一分烟火暖意。歇够了我就顺着星夜气流滑翔回去，今晚的夜空很清朗呢';
      } else if (timePhase === 'sunset') {
        greeting = '夕阳染红云层的时候最适合收起翅膀落地歇脚～刚从高空俯瞰完小镇晚霞，进来喝杯热可可正好';
      }
      if (ach.hasDungeonSPlusClear) {
        extra.push(
          '听说你在深渊地牢斩获了「S+ · 传奇无双」勋章……能在那样险峻的秘境里守住锋芒与步伐，连极光下的风雪都会向你致敬呢'
        );
      } else if (ach.hasDungeonSClear) {
        extra.push(
          '恭喜你拿下深渊地牢 S 级勋章！能以如此从容的节奏闯过三层试炼，喝完这杯热可可真想听你讲讲那段精彩瞬间'
        );
      }
      if (ach.outerExploreCompletedZones.includes('aurora')) {
        extra.push(
          '你竟然把极光雪镇的每一处风景都 100% 走遍了呢……谢谢你愿意放慢脚步，和我一样珍惜那片翡翠极光下的静谧'
        );
      } else if (ach.outerExploreCompletedCount > 0) {
        extra.push(
          `听风声说你已经将「${primaryOuterZone}」等 ${ach.outerExploreCompletedCount} 处外域 100% 踏遍了呢，真正的旅人总能发现地图之外的温柔风景`
        );
      }
      if (ach.unlockedKeepsakeIds.includes('xiaoyu')) {
        extra.push(
          `见你还把「${FRIEND_KEEPSAKES.xiaoyu.name}」珍藏在身边，我心里便踏实了许多。无论飞去多远的云海，这抹微光总能指引我回到你所在的灯火处`
        );
      }
      if (ach.activeFortuneBlessingName) {
        extra.push(
          `今日求得的「${ach.activeFortuneBlessingName}」如同一缕温柔顺风，愿这份清朗好运陪你走过今天的小镇旅程`
        );
      }
      if (ach.snowstormCleared) {
        extra.push('暴风雪山庄那桩尘封旧案竟然被你厘清了……雪镇的旅人们都在传颂你的名字，连极光下那阵寒风都显得温柔了些');
      }
      if (ach.lighthouseCleared) {
        extra.push('前阵子夜航经过潮汐海滨，远远就看见古老灯塔的光柱重新划破海雾——那道光帮我省了不少辨认航向的力气呢');
      }
      if (season === 'winter') {
        extra.push('初雪季的小镇和我常驻的极光雪镇气味很像，清冽又干净，只是这里多了拉面香和壁炉松木味～');
      }
      break;
    }

    case 'patron_bear_master': {
      if (weather === 'snow') {
        greeting = '哈哈！下雪天泡雪见温泉再溜来酒馆灌一口蜂蜜麦芽，冰火两重天，大熊师傅活了半辈子就图这口痛快！';
      } else if (weather === 'rain') {
        greeting = '外头下雨湿气重，来壁炉边烤烤火喝杯麦芽酒最祛寒！明天去温泉师傅给你多加两瓢艾草汤料！';
      } else if (timePhase === 'late_night') {
        greeting = '夜深了还来碰一杯？行，大熊师傅陪你唠两句！不过可别喝太晚，明早筋骨发僵我还得给你使劲揉开呢！';
      } else if (timePhase === 'sunset') {
        greeting = '傍晚交完班最舒坦！刚给客人们搓完一轮背，趁晚霞还没落干净先来风语酒馆占个吧台位！';
      }
      if (ach.hasDungeonSPlusClear || ach.hasDungeonSClear) {
        extra.push(
          `哈哈！拿下深渊地牢 ${ach.dungeonBestGrade} 级勋章的大英雄驾到！高强度鏖战下来肩背肯定发紧，明儿去温泉师傅免费给你加一套深层熊掌推拿！`
        );
      } else if (ach.dungeonClears > 0) {
        extra.push('哟，瞧你这肩膀线条，刚在地牢里抡完家伙回来吧？下回进温泉师傅免费给你加钟松松斜方肌！');
      }
      if (ach.hotSpringSoaks >= 3) {
        extra.push(`算算你都来樱花温泉泡过 ${ach.hotSpringSoaks} 回了，妥妥的金牌老主顾！今晚这杯冰蜂蜜麦芽算大熊师傅敬你！`);
      }
      break;
    }

    case 'patron_fox_adong': {
      if (weather === 'rain') {
        greeting = '雨天客人不爱出门，反倒把风语酒馆挤得暖烘烘的——情报交换效率翻倍，你也来听听今天的小镇新鲜事？';
      } else if (weather === 'snow') {
        greeting = '下雪天街上脚步声都轻了，只有酒馆里叮叮当当最热闹。快坐，柑橘风铃果酒温着喝也别有一番香气！';
      } else if (timePhase === 'sunset') {
        greeting = '黄昏盘完小屋账本就溜出来透气啦！风语酒馆刚点起吊灯的这半小时，气氛最微醺、聊起天来最松弛';
      } else if (timePhase === 'late_night') {
        greeting = '嘘，后半夜酒馆里流传的小镇秘闻才是最保真的！刚听路过旅人讲了不少外域城镇的趣闻呢';
      }
      if (ach.unlockedKeepsakeCount > 0) {
        extra.push(
          `听说你已经珍藏了 ${ach.unlockedKeepsakeCount} 位亲友亲手相赠的 Lv.5 金色羁绊信物啦！全小镇能攒下这份深厚情谊的旅人可不多见，阿东敬你一杯！`
        );
      }
      if (ach.outerExploreCompletedCount > 0) {
        extra.push(
          `外域商旅都在传你把「${primaryOuterZone}」等 ${ach.outerExploreCompletedCount} 处地界 100% 走透了，杂货铺的旅行图册都该请你来做特约顾问咯！`
        );
      }
      if (ach.k404Cleared) {
        extra.push('全镇都在传你把 K404 午夜专列给摸透并破局了——连森林车站半夜的汽笛声听着都安稳不少，真有你的！');
      }
      if (ach.lighthouseCleared) {
        extra.push('海滨灯塔重燃的消息早就传回夜市啦！过路商旅都说现在夜航踏实多了，阿东替大伙儿敬你一杯柑橘果酒！');
      }
      if (ach.ghostShipCleared) {
        extra.push(`珊瑚环礁岛的幽灵船传说也让你给画上句号了？好家伙，咱们${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}现在名副其实出了位传奇探案家！`);
      }
      break;
    }

    case 'patron_snowleopard': {
      if (weather === 'snow') {
        greeting = '外头下雪了？雪豹被动技能直接触发！趁手感冰凉精准，喝完这杯蓝莓气旋就回街机厅冲一轮新纪录！';
      } else if (weather === 'rain') {
        greeting = '下雨天最适合名正言顺窝在室内刷街机和逛酒馆了！外头雨声当白噪音，连连击节奏都稳了三分';
      } else if (timePhase === 'late_night') {
        greeting = '零点后的酒馆才是夜猫子主场～刚和 0x 聊完像素地牢的帧数判定，来杯蓝莓气旋续命不？';
      } else if (timePhase === 'sunset') {
        greeting = '夕阳一落，夜市霓虹马上就要亮起来啦！提前在酒馆喝口冰饮润润手，今晚电玩城不刷出 S 级不回家';
      }
      if (ach.hasDungeonSPlusClear) {
        extra.push(
          '深渊地牢「S+ · 传奇无双」勋章直接拿下？！这手速和闪避帧精度简直是非人类级别，今晚这杯蓝莓气旋零度敬真正的大神！'
        );
      } else if (ach.hasDungeonSClear) {
        extra.push(
          '深渊地牢 S 级勋章到手了？这操作搁街机厅排行榜绝对能霸榜半年，回头跟我交流下哪套武器清房最快！'
        );
      } else if (ach.dungeonHasBindingClear) {
        extra.push('等下，你居然开着束缚把像素地牢打通了？！大神请受零度一拜，这操作搁街机厅排行榜绝对霸榜半年！');
      } else if (ach.dungeonClears > 0) {
        extra.push(`像素地牢都通关 ${ach.dungeonClears} 轮啦？难怪看你走位这么轻快，改天跟我交流下哪把武器清房最快！`);
      }
      if (ach.activeFortuneBlessingId === 'arcade_luck') {
        extra.push(
          `今天居然抽出了「${ach.activeFortuneBlessingName}」？！别坐着啦，喝完这口咱俩立刻回街机厅把结算蜜罐币加成吃满！`
        );
      }
      if (ach.k404Cleared) {
        extra.push('你把 K404 午夜列车推平了？那压迫感比恐怖解谜速通还刺激，今晚这杯蓝莓气旋算我请大佬！');
      }
      break;
    }

    case 'patron_beaver': {
      if (weather === 'rain') {
        greeting = '起雨喽！水边气压一低鱼口反而猛，不过老木这把老骨头怕受潮，收竿躲进酒馆喝口热姜汁苹果酒更稳妥';
      } else if (weather === 'snow') {
        greeting = '雪花落进溪水里滋滋化开，虽说好看，但握竿手僵得慌～还是酒馆壁炉配热姜汁苹果酒最懂老钓客！';
      } else if (timePhase === 'sunset') {
        greeting = '收竿收竿！夕阳斜照水面晃得浮标都看不清了，趁天色擦黑先来橡木桌暖暖手脚';
      } else if (timePhase === 'late_night') {
        greeting = '老木平时睡得早，今晚酒馆暖和、故事聊上头了才多坐了一会儿。小年轻也别夜钓太晚，小心受凉喽';
      }
      if (ach.hasCrownGiantFish) {
        extra.push(
          `哎哟不得了！你居然真从绒溪提起了 ${ach.crownGiantFishTotalCount} 条带金冠的皇冠巨物鱼获！老木钓了大半辈子鱼，今晚这杯热姜汁苹果酒必须敬你这号真钓神！`
        );
      }
      if (ach.activeFortuneBlessingId === 'fishing_tide') {
        extra.push(
          `今日签文带「${ach.activeFortuneBlessingName}」啊！难怪白天水里大鱼频频翻花，趁这股好水势甩竿绝对事半功倍！`
        );
      }
      if (ach.hasLegendaryFish) {
        extra.push(`听鱼塘那边传疯了，你居然真把「${ach.legendaryFishName ?? '传说大鱼'}」给拉出水了？！老木修了一辈子栈道都没见过几次，佩服佩服！`);
      } else if (ach.rareFishSpeciesCount >= 3) {
        extra.push(`你图鉴里少说也有 ${ach.rareFishSpeciesCount} 种稀罕鱼了吧？那沉住气听浮标的劲头，真有几分老钓翁的影子！`);
      }
      break;
    }

    case 'patron_otter': {
      if (weather === 'rain') {
        greeting = '下雨天水彩纸容易发潮起皱，干脆收起画架钻进风语酒馆画炭笔速写——雨滴顺着玻璃滑落的反光也超美！';
      } else if (weather === 'snow') {
        greeting = '雪天的冷蓝影调和酒馆里的暖琥珀灯光撞在一起，简直是教科书级的冷暖对比！我速写本都快画爆页啦';
      } else if (timePhase === 'sunset') {
        greeting = '刚才在河边抢画完黄金一小时的晚霞，颜料还没干透就跑来酒馆喝杯青柠苏打缓口气～';
      } else if (timePhase === 'late_night') {
        greeting = '深夜酒馆的吊灯明暗反差最迷人啦！我正在偷偷把壁炉火星子画进夜景水彩稿里呢';
      }
      if (ach.hasCrownGiantFish) {
        extra.push(
          '你钓起来的皇冠巨物鳞片光泽太震撼了！我已经在速写本里留了整整两页对开，就等着把那抹流光金画下来呢！'
        );
      }
      if (ach.outerExploreCompletedCount > 0) {
        extra.push(
          `你居然把「${primaryOuterZone}」等 ${ach.outerExploreCompletedCount} 处外域全部 100% 探索完啦？回头一定要把沿途最美的取景角度分享给团子写生呀！`
        );
      }
      if (ach.lighthouseCleared) {
        extra.push('海滨灯塔重新亮起的那一束光我早就想去写生了！听说是你解开了灯塔的秘密，回头画完第一张明信片送你！');
      }
      if (ach.hasLegendaryFish) {
        extra.push(`你钓到「${ach.legendaryFishName ?? '传说大鱼'}」的时候鳞片是不是泛着星光？拜托借我去展馆临摹两张色卡吧！`);
      }
      if (ach.discoveredStarsCount >= 3) {
        extra.push(`听说星穹展馆已经点亮了 ${ach.discoveredStarsCount} 座星座，连夜空配色灵感都跟着丰富起来啦！`);
      }
      break;
    }

    case 'patron_ramian': {
      if (weather === 'snow' || weather === 'rain') {
        greeting = '这种湿冷天气拉面馆生意直接爆单！趁阿焰顶住这一波，我溜来隔壁灌一口冰柚子气泡解解油烟味～';
      } else if (timePhase === 'late_night') {
        greeting = '刚熬完最后一锅夜宵高汤！把灶火拧到保温档，溜过来找凌巽碰杯喘口气，顺便听听酒馆的深夜歌单';
      } else if (timePhase === 'sunset') {
        greeting = '晚市开锅前偷闲十分钟！溟溯估计过会儿就要踩点来嗦面了，我先喝口柚子气泡给味觉清清零～';
      }
      if (ach.unlockedKeepsakeIds.includes('ramian')) {
        extra.push(
          `哟！揣着我送的「${FRIEND_KEEPSAKES.ramian.name}」来酒馆串门啦？待会儿回隔壁拉面馆，VIP 黄金座和十二时辰头汤随时给你留着，双倍叉烧安排上！`
        );
      }
      if (ach.activeFortuneBlessingId === 'kitchen_hearth') {
        extra.push(
          `哈哈今天签文开了「${ach.activeFortuneBlessingName}」对吧！难怪我在灶台前颠勺节奏丝滑了三成，今天出锅的料理保准香翻整条夜市街！`
        );
      } else if (ach.activeFortuneBlessingName) {
        extra.push(
          `今天求到「${ach.activeFortuneBlessingName}」的好签运啦？沾沾你的好运气，回头请你试喝我新调的限定柚子波霸！`
        );
      }
      if (ach.hasCrownGiantFish) {
        extra.push(
          '听说你钓上了稀世皇冠巨物？！连我这双厨师眼都看直了——放心，这么有排面的鱼王咱只供着鼓掌，绝不打鱼头汤的主意！'
        );
      }
      if (ach.hasDungeonSPlusClear || ach.hasDungeonSClear) {
        extra.push(
          `深渊地牢都拿下了 ${ach.dungeonBestGrade} 级勋章？！这爆发力比我大火爆炒还猛，打完硬仗回隔壁管够热汤和溏心蛋！`
        );
      } else if (ach.dungeonClears > 0) {
        extra.push('刚听说你地牢凯旋啦！硬核冒险完最耗碳水，等会儿回隔壁我给你多切两片厚切炙烤叉烧，管饱！');
      }
      if (ach.rareFishSpeciesCount >= 3) {
        extra.push('看你钓了那么多稀罕鱼，我都差点手痒想试一款海鲜清汤拉面了——放心，珍稀观赏鱼咱绝不下锅，哈哈！');
      }
      break;
    }

    case 'patron_rf_cui': {
      if (weather === 'rain') {
        greeting = '雨声落在酒馆屋檐上自带三拍子律动，最适合点杯蓝莓星露热红酒，在心底悄悄谱一段温柔的雨夜小调';
      } else if (weather === 'snow') {
        greeting = '冬雪寂静时，琴弦的泛音会比平日更清亮。来壁炉边暖暖指尖，待会儿回魔法铺还能为你弹一首雪夜咏叹调';
      } else if (timePhase === 'sunset') {
        greeting = '暮色四合的时刻总像舞台幕布缓缓拉开～趁魔法铺晚场演出前，过来风语酒馆小酌半杯润润嗓子';
      } else if (timePhase === 'late_night') {
        greeting = '深夜是吟游诗人灵感最丰沛的钟点。风铃、壁炉与杯中星露，每一声都像是夜色递来的押韵';
      }
      if (ach.unlockedKeepsakeIds.includes('rf_cui')) {
        extra.push(
          `你佩戴着「${FRIEND_KEEPSAKES.rf_cui.name}」推开酒馆门的那一刻，我怀里的星弦琴便轻轻泛起了 104.2MHz 的温暖和声——知音重逢，合该浮一大白`
        );
      }
      if (ach.activeFortuneBlessingName) {
        extra.push(
          `今日星象与签文共鸣出「${ach.activeFortuneBlessingName}」（${ach.activeFortuneBlessingShortLabel ?? '吉运微光'}），连杯中蓝莓星露都在折射细碎的幸运星芒呢`
        );
      }
      if (ach.outerExploreCompletedCount > 0) {
        extra.push(
          `听闻你已将「${primaryOuterZone}」等 ${ach.outerExploreCompletedCount} 处外域风物 100% 收入行纪，这般行吟诗人的壮游脚步，正适合写成新的星弦组曲`
        );
      }
      if (ach.hasDungeonSPlusClear || ach.hasDungeonSClear) {
        extra.push(
          `深渊秘境斩获 ${ach.dungeonBestGrade} 级荣耀勋章！如此凌厉又优雅的破局之姿，今晚魔法铺的聚光灯舞台务必为你加演一曲凯旋咏叹调`
        );
      }
      if (ach.lighthouseCleared) {
        extra.push('「海雾散尽，老灯塔重燃金光」——你解开海滨灯塔谜案的故事，已经被我谱进下一首星弦叙事诗的主歌里啦');
      }
      if (ach.k404Cleared) {
        extra.push('敢在午夜踏上 K404 列车又带着真相归来的旅人可不多见，这份胆识绝对配得上一曲带管风琴伴奏的史诗吟唱！');
      }
      if (ach.discoveredStarsCount >= 3) {
        extra.push(`星穹展馆已经点亮 ${ach.discoveredStarsCount} 座星辰了呢，星辉共鸣越强，我魔导琴上的蓝光就越明亮`);
      }
      break;
    }
  }

  return {
    greeting,
    lines: mergeUniqueLines(extra, baseLines),
  };
}

function resolveCabinRoomGreeting(
  who: 'cuicuisha' | 'dongdong',
  room: CuiCuiShaCabinRoom,
  ctx?: LivingDialogueContext
): string {
  const base =
    who === 'cuicuisha'
      ? room === 'living'
        ? CUICUISHA_PROFILE.livingGreeting
        : room === 'loft'
          ? CUICUISHA_PROFILE.loftGreeting
          : CUICUISHA_PROFILE.sunroomGreeting
      : room === 'living'
        ? DONGDONG_PROFILE.livingGreeting
        : room === 'loft'
          ? DONGDONG_PROFILE.loftGreeting
          : DONGDONG_PROFILE.sunroomGreeting;

  if (!ctx) return base;
  const { weather, timePhase, season, achievements: ach } = ctx;

  if (who === 'cuicuisha') {
    if (room === 'sunroom' && ach.hasCrownGiantFish) {
      return `星穹观星展馆今天简直像海底皇宫！你钓上来的 ${ach.crownGiantFishTotalCount} 条皇冠巨物摆在玻璃光影里闪得我护目镜都在反光，快来一起看！`;
    }
    if (room === 'sunroom' && ach.hasLegendaryFish) {
      return `星穹观星展馆今天闪闪发亮呢！你钓回来的「${ach.legendaryFishName ?? '传说鱼获'}」摆在光影里超梦幻，快来跟我一起看！`;
    }
    if (room === 'living' && ach.unlockedKeepsakeIds.includes('cuicuisha')) {
      return `右耳小蓝铃铛一响就知道你带着「${FRIEND_KEEPSAKES.cuicuisha.name}」回家啦！抱枕已经拍得软呼呼的，快过来跟脆脆鲨贴贴！`;
    }
    if (room === 'loft' && ach.activeFortuneBlessingId === 'arcade_luck') {
      return `今天签文开了「${ach.activeFortuneBlessingName}」耶！我在阁楼把游戏手柄都擦亮啦，待会儿一起冲去游艺厅刷榜吧！`;
    }
    if (weather === 'rain') {
      if (room === 'living') return '外面下起雨啦，还好我们窝在干爽暖和的一楼客厅～我把海盐热牛奶温好了，快过来一起听雨贴贴！';
      if (room === 'loft') return '雨滴敲在二楼阁楼斜屋顶上沙沙响，超助眠！要不要一起在阁楼翻书或者打两局小游戏？';
      return '雨丝顺着星穹展馆的玻璃顶滑下来，像一串串水晶珠子！坐在屋里看雨景一点都不会淋湿护目镜～';
    }
    if (weather === 'snow') {
      if (room === 'living') return '窗外飘雪啦东东！我早早把客厅暖灯和抱枕都烘得软乎乎的，进门先让我抱一下暖暖爪子嘛～';
      if (room === 'loft') return '下雪天的二楼阁楼特别安静，右耳的小蓝铃铛一响就像圣诞童话一样！快上来陪我逛逛收藏品！';
      return '从星穹展馆往外看漫天初雪太绝了！屋里暖融融的、窗外雪花慢慢飘，真想一直和你这样待下去～';
    }
    if (timePhase === 'late_night') {
      return room === 'living'
        ? '这么晚才回来呀东东～客厅留着一盏小夜灯等你呢，忙完就别折腾了，快窝沙发歇会儿吧！'
        : base;
    }
    if (timePhase === 'sunset') {
      return room === 'sunroom'
        ? '夕阳把整个星穹观星展馆染成了蜜糖金色！我刚才一直在等东东回来一起看这片晚霞呢～'
        : base;
    }
    if (season === 'autumn' && room === 'living') {
      return '秋风起啦，我刚把客厅的软毯铺好～空气里带着院子飘进来的枫叶味，回来歇脚正舒服！';
    }
    return base;
  }

  // Dongdong
  if (room === 'living' && ach.unlockedKeepsakeIds.includes('dongdong')) {
    return `你带着「${FRIEND_KEEPSAKES.dongdong.name}」回小屋啦！客厅留声机刚好转到最暖和的 B 面旋律，快跟脆脆鲨一起坐下喝杯柑橘热茶吧～`;
  }
  if (room === 'living' && ach.activeFortuneBlessingName) {
    return `听说你今天求到了「${ach.activeFortuneBlessingName}」（${ach.activeFortuneBlessingShortLabel ?? '今日吉运'}）！趁着吉运正旺，我和脆脆鲨在客厅备好了热茶，随时陪你出门逛小镇～`;
  }
  if (room === 'sunroom' && ach.discoveredStarsCount >= 3) {
    return `星穹展馆已经点亮 ${ach.discoveredStarsCount} 座星座啦！我和脆脆鲨正数着星图哼曲子，要不要一起来听？`;
  }
  if (weather === 'rain') {
    if (room === 'living') return '下雨天和黑胶唱片简直是绝配！我挑了张温暖的雨声爵士碟，正跟脆脆鲨在客厅泡热茶等你呢～';
    if (room === 'loft') return '雨点打在阁楼天窗上自带节拍器效果～我和脆脆鲨在楼上听雨发呆，你也一起来歇会儿吧！';
    return '隔着星穹展馆的玻璃听雨好治愈，我和脆脆鲨一步都不想挪窝啦，要不要一起喝杯暖茶？';
  }
  if (weather === 'snow') {
    if (room === 'living') return `外面飘雪啦！${EDITION.isPureGame ? '绒谷小屋' : '东东的小屋'}暖气和黑胶唱片都开好了，快进来烤烤手，我和脆脆鲨给你留了热饮～`;
    if (room === 'loft') return '雪夜的二楼阁楼像秘密基地一样安心～我和脆脆鲨在整理唱片和游戏卡带，快一起上来玩！';
    return '雪花落在星穹展馆玻璃顶上亮晶晶的！配着屋里的暖光，感觉随时都能写出一段冬日旋律呢～';
  }
  if (timePhase === 'late_night') {
    return room === 'living'
      ? '夜深啦，黑胶唱机换成了轻柔的晚安曲～我和脆脆鲨在客厅等你回来，忙完冒险就好好休息吧！'
      : base;
  }
  if (timePhase === 'sunset') {
    return room === 'sunroom'
      ? '黄昏的暖光照进星穹展馆，连耳边的蓝色十六分音符都在反光呢！陪脆脆鲨晒着落日余晖真舒服～'
      : base;
  }
  return base;
}

/**
 * Computes the current living-world NPC snapshot.
 * Drifts organically every 55 seconds (plus session salt & manual reshuffles),
 * guaranteeing zero duplicate clones between outdoor zones and Windwhisper Tavern!
 */
export function getLivingWorldSnapshot(skyMode: LivingSkyMode, nowMs: number = Date.now()): LivingWorldSnapshot {
  ensureLivingCacheInvalidationListeners();
  const safeNowMs = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const epoch = Math.floor(safeNowMs / 55000) + manualShuffleBump;
  const cached = livingSnapshotCache.get(skyMode);
  if (
    cached &&
    cached.epoch === epoch &&
    cached.shuffleBump === manualShuffleBump &&
    Math.abs(safeNowMs - cached.cachedAtMs) < LIVING_SNAPSHOT_CACHE_TTL_MS
  ) {
    return cached.snapshot;
  }

  const baseSeed = SESSION_SALT * 31 + epoch * 97 + (skyMode === 'night' ? 701 : skyMode === 'sunset' ? 353 : 109);
  const dialogueContext = getLivingDialogueContext(skyMode, safeNowMs);

  // 1. Roll Lingxun's living activity organically (he moves between Tavern Bar, Bounty Board, Market & Outdoor Scenery!)
  const lxRoll = hash01(baseSeed + 17);
  let lingxunLocation: LingxunLocation;
  if (skyMode === 'night') {
    // At night, Lingxun loves unwinding in Windwhisper Tavern (bar or bounty board), occasionally strolling the lantern market!
    if (lxRoll < 0.44) lingxunLocation = 'tavern_bar';
    else if (lxRoll < 0.74) lingxunLocation = 'tavern_board';
    else if (lxRoll < 0.90) lingxunLocation = 'market';
    else lingxunLocation = 'hotspring';
  } else if (skyMode === 'sunset') {
    if (lxRoll < 0.34) lingxunLocation = 'tavern_bar';
    else if (lxRoll < 0.62) lingxunLocation = 'tavern_board';
    else if (lxRoll < 0.80) lingxunLocation = 'market';
    else lingxunLocation = 'pond';
  } else {
    // Daytime: loves scenic wilds (pond/farm/hotspring) & browsing commissions or grabbing an afternoon drink!
    if (lxRoll < 0.28) lingxunLocation = 'tavern_board';
    else if (lxRoll < 0.50) lingxunLocation = 'tavern_bar';
    else if (lxRoll < 0.68) lingxunLocation = 'pond';
    else if (lxRoll < 0.82) lingxunLocation = 'farm';
    else if (lxRoll < 0.92) lingxunLocation = 'hotspring';
    else lingxunLocation = 'market';
  }

  const lingxunStatusMap: Record<LingxunLocation, string> = {
    tavern_bar: '凌巽正在风语酒馆吧台小酌',
    tavern_board: '凌巽正在风语酒馆看委托板',
    market: '凌巽正在福瑞夜市闲逛觅食',
    pond: '凌巽正在绒溪鱼塘吹风看风景',
    farm: '凌巽正在像素农场看风车吹风',
    hotspring: '凌巽正在樱花温泉散步看山景',
  };

  // 1b. Roll 脆脆鲨's living location organically:
  //     ~54% cozy inside Dongdong's Cabin (living / loft / sunroom — his home!),
  //     ~46% strolling around Dongdong's Town (yard / pond / farm / station / hotspring / market / tavern_bar)!
  //     Strictly ONE location at any given moment (ZERO clones!).
  const csRoll = hash01(baseSeed + 233);
  let cuicuishaLocation: CuiCuiShaLocation;
  if (skyMode === 'night') {
    // Cozy night: loves being home in Dongdong's Cabin, or strolling the lantern market / hotspring / tavern!
    if (csRoll < 0.28) cuicuishaLocation = 'cabin_living';
    else if (csRoll < 0.46) cuicuishaLocation = 'cabin_loft';
    else if (csRoll < 0.62) cuicuishaLocation = 'cabin_sunroom';
    else if (csRoll < 0.74) cuicuishaLocation = 'market';
    else if (csRoll < 0.85) cuicuishaLocation = 'hotspring';
    else if (csRoll < 0.93) cuicuishaLocation = 'tavern_bar';
    else cuicuishaLocation = 'yard';
  } else if (skyMode === 'sunset') {
    if (csRoll < 0.24) cuicuishaLocation = 'cabin_living';
    else if (csRoll < 0.38) cuicuishaLocation = 'cabin_sunroom';
    else if (csRoll < 0.50) cuicuishaLocation = 'cabin_loft';
    else if (csRoll < 0.64) cuicuishaLocation = 'yard';
    else if (csRoll < 0.76) cuicuishaLocation = 'pond';
    else if (csRoll < 0.88) cuicuishaLocation = 'hotspring';
    else if (csRoll < 0.95) cuicuishaLocation = 'market';
    else cuicuishaLocation = 'tavern_bar';
  } else {
    // Daytime: splits warmly between chilling across the 3 cabin rooms & wandering all over town!
    if (csRoll < 0.22) cuicuishaLocation = 'cabin_living';
    else if (csRoll < 0.36) cuicuishaLocation = 'cabin_loft';
    else if (csRoll < 0.50) cuicuishaLocation = 'cabin_sunroom';
    else if (csRoll < 0.63) cuicuishaLocation = 'yard';
    else if (csRoll < 0.74) cuicuishaLocation = 'pond';
    else if (csRoll < 0.83) cuicuishaLocation = 'farm';
    else if (csRoll < 0.91) cuicuishaLocation = 'station';
    else if (csRoll < 0.96) cuicuishaLocation = 'hotspring';
    else cuicuishaLocation = 'market';
  }

  const cabinBrand = EDITION.isPureGame ? '绒谷小屋' : '东东小屋';
  const cuicuishaStatusMap: Record<CuiCuiShaLocation, string> = {
    cabin_living: `脆脆鲨正在${cabinBrand}·一楼客厅等你回家`,
    cabin_loft: `脆脆鲨正在${cabinBrand}·二楼阁楼闲逛`,
    cabin_sunroom: `脆脆鲨正在${cabinBrand}·星穹观星展馆发呆`,
    yard: `脆脆鲨正在${cabinBrand}门前庭院散步`,
    pond: '脆脆鲨正在绒溪鱼塘边吹风看涟漪',
    farm: '脆脆鲨正在像素农场闲逛看风车',
    station: '脆脆鲨正在森林车站广场散步',
    hotspring: '脆脆鲨正在樱花温泉边吹风喝牛奶',
    market: '脆脆鲨正在福瑞夜市给东东挑夜宵',
    tavern_bar: '脆脆鲨正在风语酒馆喝海盐气泡饮',
  };

  // 1b-2. 东东 (Dongdong) is strictly inseparable from 脆脆鲨 — wherever 脆脆鲨 is, 东东 is right beside him!
  const dongdongLocation: CuiCuiShaLocation = cuicuishaLocation;
  const dongdongStatusMap: Record<CuiCuiShaLocation, string> = {
    cabin_living: '东东正陪脆脆鲨在一楼客厅听歌贴贴',
    cabin_loft: '东东正陪脆脆鲨在二楼阁楼闲逛',
    cabin_sunroom: '东东正陪脆脆鲨在星穹观星展馆晒太阳',
    yard: '东东正跟脆脆鲨在小屋庭院并肩散步',
    pond: '东东正陪脆脆鲨在绒溪鱼塘边吹风',
    farm: '东东正陪脆脆鲨在像素农场逛风车',
    station: '东东正陪脆脆鲨在森林车站广场散步',
    hotspring: '东东正陪脆脆鲨在樱花温泉边泡汤喝奶',
    market: '东东正陪脆脆鲨在福瑞夜市逛吃挑夜宵',
    tavern_bar: '东东正陪脆脆鲨在风语酒馆同桌小酌',
  };

  // 1c. Roll 萧羽's living traveler location organically between 极光雪镇 (`aurora_town`) & 东东的小镇!
  //     Strictly ONE location at any given moment (ZERO clones!).
  const xyRoll = hash01(baseSeed + 509);
  let xiaoyuLocation: XiaoYuLocation;
  if (skyMode === 'night') {
    // At night, loves watching the northern lights in Aurora Snow Town, or unwinding in Market / Hotspring / Tavern!
    if (xyRoll < 0.48) xiaoyuLocation = 'aurora_town';
    else if (xyRoll < 0.64) xiaoyuLocation = 'hotspring';
    else if (xyRoll < 0.78) xiaoyuLocation = 'market';
    else if (xyRoll < 0.90) xiaoyuLocation = 'tavern_bar';
    else xiaoyuLocation = 'station';
  } else if (skyMode === 'sunset') {
    if (xyRoll < 0.44) xiaoyuLocation = 'aurora_town';
    else if (xyRoll < 0.58) xiaoyuLocation = 'pond';
    else if (xyRoll < 0.72) xiaoyuLocation = 'station';
    else if (xyRoll < 0.84) xiaoyuLocation = 'hotspring';
    else if (xyRoll < 0.94) xiaoyuLocation = 'market';
    else xiaoyuLocation = 'tavern_bar';
  } else {
    // Daytime: splits freely between Aurora Snow Town & scenic stops across Dongdong's Town!
    if (xyRoll < 0.42) xiaoyuLocation = 'aurora_town';
    else if (xyRoll < 0.54) xiaoyuLocation = 'station';
    else if (xyRoll < 0.66) xiaoyuLocation = 'yard';
    else if (xyRoll < 0.78) xiaoyuLocation = 'pond';
    else if (xyRoll < 0.88) xiaoyuLocation = 'farm';
    else if (xyRoll < 0.95) xiaoyuLocation = 'hotspring';
    else xiaoyuLocation = 'market';
  }

  const xiaoyuStatusMap: Record<XiaoYuLocation, string> = {
    aurora_town: '萧羽正在极光雪镇漫步赏雪看极光',
    yard: `萧羽正途经${cabinBrand}门前庭院散步`,
    pond: '萧羽正在绒溪鱼塘边吹风休息',
    farm: '萧羽正在像素农场看风车云影',
    station: '萧羽正在森林车站准备下一段旅程',
    hotspring: '萧羽正在樱花温泉赏花舒展羽翼',
    market: '萧羽正在福瑞夜市闲逛打卡',
    tavern_bar: '萧羽正在风语酒馆小憩歇脚',
  };

  // 1d. Roll 溟溯's living schedule organically:
  //     Loves strolling around Dongdong's Town & frequently pops into the Ramen Shop to eat hot ramen!
  //     Strictly ONE location at any given moment (ZERO clones!).
  const msRoll = hash01(baseSeed + 719);
  let mingsuLocation: MingSuLocation;
  if (skyMode === 'night') {
    if (msRoll < 0.50) mingsuLocation = 'ramen_shop';
    else if (msRoll < 0.66) mingsuLocation = 'market';
    else if (msRoll < 0.80) mingsuLocation = 'hotspring';
    else if (msRoll < 0.90) mingsuLocation = 'station';
    else mingsuLocation = 'yard';
  } else if (skyMode === 'sunset') {
    if (msRoll < 0.44) mingsuLocation = 'ramen_shop';
    else if (msRoll < 0.58) mingsuLocation = 'market';
    else if (msRoll < 0.70) mingsuLocation = 'pond';
    else if (msRoll < 0.80) mingsuLocation = 'yard';
    else if (msRoll < 0.90) mingsuLocation = 'hotspring';
    else mingsuLocation = 'station';
  } else {
    if (msRoll < 0.36) mingsuLocation = 'ramen_shop';
    else if (msRoll < 0.50) mingsuLocation = 'yard';
    else if (msRoll < 0.62) mingsuLocation = 'pond';
    else if (msRoll < 0.74) mingsuLocation = 'farm';
    else if (msRoll < 0.84) mingsuLocation = 'station';
    else if (msRoll < 0.92) mingsuLocation = 'hotspring';
    else mingsuLocation = 'market';
  }

  const mingsuStatusMap: Record<MingSuLocation, string> = {
    ramen_shop: '溟溯正在福瑞夜市拉面馆吧台嗦豚骨拉面',
    yard: `溟溯正在${cabinBrand}庭院附近悠闲散步`,
    pond: '溟溯正在绒溪鱼塘边吹风看涟漪',
    farm: '溟溯正在像素农场闲逛溜达',
    station: '溟溯正在森林车站广场散步看风景',
    hotspring: '溟溯正在樱花温泉附近散步歇脚',
    market: '溟溯正在福瑞夜市逛吃，准备去拉面馆加餐',
  };

  // 2. Build dynamic Windwhisper Tavern & Ramen Shop patrons (organic, weighted by day/dusk/night)
  const npcsInTavern = new Set<TownNpcId>();
  const absentInteriorNpcs = new Set<string>();
  const tavernPatrons: TavernDynamicPatron[] = [];
  const ramenPatrons: TavernDynamicPatron[] = [];

  if (mingsuLocation === 'ramen_shop') {
    const msDlg = buildDynamicPatronDialogue(
      MINGSU_PROFILE.id,
      MINGSU_PROFILE.ramenGreeting,
      MINGSU_PROFILE.lines,
      dialogueContext
    );
    ramenPatrons.push({
      id: MINGSU_PROFILE.id,
      nb3SpriteId: MINGSU_PROFILE.nb3SpriteId,
      name: MINGSU_PROFILE.name,
      shortName: MINGSU_PROFILE.shortName,
      emoji: MINGSU_PROFILE.emoji,
      title: MINGSU_PROFILE.title,
      accent: MINGSU_PROFILE.accent,
      x: 224,
      y: 268,
      facing: 'left',
      pose: 'hold_item',
      activityLabel: '吧台嗦叉烧豚骨拉面 + 波霸奶茶',
      drinkName: '招牌叉烧豚骨拉面',
      greeting: msDlg.greeting,
      lines: msDlg.lines,
      dailyGiftCoins: MINGSU_PROFILE.dailyGiftCoins,
    });
  }

  // Place Lingxun inside tavern if his current living activity is tavern_bar or tavern_board
  if (lingxunLocation === 'tavern_bar') {
    const lxDlg = buildDynamicPatronDialogue(
      LINGXUN_PROFILE.id,
      LINGXUN_PROFILE.barGreeting,
      LINGXUN_PROFILE.lines,
      dialogueContext
    );
    tavernPatrons.push({
      id: LINGXUN_PROFILE.id,
      nb3SpriteId: LINGXUN_PROFILE.nb3SpriteId,
      name: LINGXUN_PROFILE.name,
      shortName: LINGXUN_PROFILE.shortName,
      emoji: LINGXUN_PROFILE.emoji,
      title: LINGXUN_PROFILE.title,
      accent: LINGXUN_PROFILE.accent,
      x: 292,
      y: 250,
      facing: 'left',
      pose: 'hold_item',
      activityLabel: '吧台品饮风薄荷麦芽酒',
      drinkName: '风薄荷麦芽酒',
      greeting: lxDlg.greeting,
      lines: lxDlg.lines,
      dailyGiftCoins: LINGXUN_PROFILE.dailyGiftCoins,
    });
  } else if (lingxunLocation === 'tavern_board') {
    const lxBoardDlg = buildDynamicPatronDialogue(
      LINGXUN_PROFILE.id,
      LINGXUN_PROFILE.boardGreeting,
      LINGXUN_PROFILE.lines,
      dialogueContext
    );
    tavernPatrons.push({
      id: LINGXUN_PROFILE.id,
      nb3SpriteId: LINGXUN_PROFILE.nb3SpriteId,
      name: LINGXUN_PROFILE.name,
      shortName: LINGXUN_PROFILE.shortName,
      emoji: LINGXUN_PROFILE.emoji,
      title: LINGXUN_PROFILE.title,
      accent: LINGXUN_PROFILE.accent,
      x: 526,
      y: 254,
      facing: 'right',
      pose: 'idle',
      activityLabel: '端详委托悬赏板',
      drinkName: '风薄荷麦芽酒',
      greeting: lxBoardDlg.greeting,
      lines: lxBoardDlg.lines,
      dailyGiftCoins: LINGXUN_PROFILE.dailyGiftCoins,
    });
  }

  // Place 脆脆鲨 inside Windwhisper Tavern whenever his living schedule brings him here!
  if (cuicuishaLocation === 'tavern_bar') {
    const csDlg = buildDynamicPatronDialogue(
      CUICUISHA_PROFILE.id,
      CUICUISHA_PROFILE.tavernGreeting,
      CUICUISHA_PROFILE.lines,
      dialogueContext
    );
    tavernPatrons.push({
      id: CUICUISHA_PROFILE.id,
      nb3SpriteId: CUICUISHA_PROFILE.nb3SpriteId,
      name: CUICUISHA_PROFILE.name,
      shortName: CUICUISHA_PROFILE.shortName,
      emoji: CUICUISHA_PROFILE.emoji,
      title: CUICUISHA_PROFILE.title,
      accent: CUICUISHA_PROFILE.accent,
      x: 222,
      y: 286,
      facing: 'right',
      pose: 'hold_item',
      activityLabel: '啜饮海盐星蓝气泡特调',
      drinkName: '海盐星蓝气泡特调',
      greeting: csDlg.greeting,
      lines: csDlg.lines,
      dailyGiftCoins: CUICUISHA_PROFILE.dailyGiftCoins,
    });
    // 东东 is inseparable from 脆脆鲨 — sits/stands right beside him facing him!
    const ddDlg = buildDynamicPatronDialogue(
      DONGDONG_PROFILE.id,
      DONGDONG_PROFILE.tavernGreeting,
      DONGDONG_PROFILE.lines,
      dialogueContext
    );
    tavernPatrons.push({
      id: DONGDONG_PROFILE.id,
      nb3SpriteId: DONGDONG_PROFILE.nb3SpriteId,
      name: DONGDONG_PROFILE.name,
      shortName: DONGDONG_PROFILE.shortName,
      emoji: DONGDONG_PROFILE.emoji,
      title: DONGDONG_PROFILE.title,
      accent: DONGDONG_PROFILE.accent,
      x: 254,
      y: 288,
      facing: 'left',
      pose: 'hold_item',
      activityLabel: '陪脆脆鲨喝橙香音符气泡饮',
      drinkName: '橙香音符气泡饮',
      greeting: ddDlg.greeting,
      lines: ddDlg.lines,
      dailyGiftCoins: DONGDONG_PROFILE.dailyGiftCoins,
    });
  }

  // Place 萧羽 inside Windwhisper Tavern whenever his travel schedule stops here!
  if (xiaoyuLocation === 'tavern_bar') {
    const xyDlg = buildDynamicPatronDialogue(
      XIAOYU_PROFILE.id,
      XIAOYU_PROFILE.tavernGreeting,
      XIAOYU_PROFILE.lines,
      dialogueContext
    );
    tavernPatrons.push({
      id: XIAOYU_PROFILE.id,
      nb3SpriteId: XIAOYU_PROFILE.nb3SpriteId,
      name: XIAOYU_PROFILE.name,
      shortName: XIAOYU_PROFILE.shortName,
      emoji: XIAOYU_PROFILE.emoji,
      title: XIAOYU_PROFILE.title,
      accent: XIAOYU_PROFILE.accent,
      x: 498,
      y: 266,
      facing: 'left',
      pose: 'hold_item',
      activityLabel: '啜饮极光冰薄荷热可可',
      drinkName: '极光冰薄荷热可可',
      greeting: xyDlg.greeting,
      lines: xyDlg.lines,
      dailyGiftCoins: XIAOYU_PROFILE.dailyGiftCoins,
    });
  }

  // Pick 1–4 townfolk organically based on time-of-day weights
  const targetMin = skyMode === 'night' ? 3 : skyMode === 'sunset' ? 2 : 1;
  const targetMax = skyMode === 'night' ? 4 : skyMode === 'sunset' ? 3 : 2;
  const scored = TAVERN_PATRON_POOL.map((p, idx) => {
    const w = skyMode === 'night' ? p.nightWeight : skyMode === 'sunset' ? p.duskWeight : p.dayWeight;
    const r = hash01(baseSeed + (idx + 1) * 131);
    return { p, score: w + r * 0.45, passed: r < w };
  }).sort((a, b) => b.score - a.score);

  const chosen: PatronCandidate[] = [];
  for (const item of scored) {
    if (chosen.length >= targetMax) break;
    if (item.passed || chosen.length < targetMin) {
      chosen.push(item.p);
    }
  }

  // Assign each chosen patron a distinct cozy seat / bar spot inside the tavern
  const seatIndices = [0, 1, 2, 3, 4].sort(
    (a, b) => hash01(baseSeed + a * 53) - hash01(baseSeed + b * 53)
  );
  chosen.forEach((patron, i) => {
    const seat = TAVERN_SEATS[seatIndices[i % seatIndices.length]]!;
    if (patron.outdoorNpcId) {
      npcsInTavern.add(patron.outdoorNpcId);
    }
    if (patron.interiorNpcId) {
      absentInteriorNpcs.add(patron.interiorNpcId);
    }
    const patronDlg = buildDynamicPatronDialogue(
      patron.id,
      patron.greeting,
      patron.lines,
      dialogueContext
    );
    tavernPatrons.push({
      id: patron.id,
      outdoorNpcId: patron.outdoorNpcId,
      interiorNpcId: patron.interiorNpcId,
      nb3SpriteId: patron.nb3SpriteId,
      name: patron.name,
      shortName: patron.shortName,
      emoji: patron.emoji,
      title: patron.title,
      accent: patron.accent,
      x: seat.x,
      y: seat.y,
      facing: seat.facing,
      pose: seat.pose,
      activityLabel: `${seat.area} · ${patron.drinkName}`,
      drinkName: patron.drinkName,
      greeting: patronDlg.greeting,
      lines: patronDlg.lines,
      dailyGiftCoins: patron.dailyGiftCoins,
    });
  });

  const snapshot: LivingWorldSnapshot = {
    epoch,
    lingxunLocation,
    lingxunStatusLabel: lingxunStatusMap[lingxunLocation],
    cuicuishaLocation,
    cuicuishaStatusLabel: cuicuishaStatusMap[cuicuishaLocation],
    dongdongLocation,
    dongdongStatusLabel: dongdongStatusMap[dongdongLocation],
    xiaoyuLocation,
    xiaoyuStatusLabel: xiaoyuStatusMap[xiaoyuLocation],
    mingsuLocation,
    mingsuStatusLabel: mingsuStatusMap[mingsuLocation],
    npcsInTavern,
    absentInteriorNpcs,
    tavernPatrons,
    ramenPatrons,
    dialogueContext,
  };
  livingSnapshotCache.set(skyMode, {
    skyMode,
    epoch,
    shuffleBump: manualShuffleBump,
    cachedAtMs: safeNowMs,
    snapshot,
  });
  return snapshot;
}

/**
 * Checks whether 溟溯 is currently strolling in a given outdoor town zone,
 * returning safe collision-free 2D roaming bounds!
 */
export function getMingSuOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  if (snapshot.mingsuLocation !== zone) return null;
  switch (zone) {
    case 'yard':
      return { homeX: 196, y: 304, minX: 120, maxX: 480, minY: 274, maxY: 334 };
    case 'pond':
      return { homeX: 432, y: 326, minX: 130, maxX: 490, minY: 316, maxY: 342 };
    case 'farm':
      return { homeX: 440, y: 300, minX: 140, maxX: 448, minY: 276, maxY: 304 };
    case 'station':
      return { homeX: 392, y: 298, minX: 130, maxX: 480, minY: 274, maxY: 332 };
    case 'hotspring':
      return { homeX: 162, y: 314, minX: 90, maxX: 430, minY: 298, maxY: 338 };
    case 'market':
      return { homeX: 124, y: 312, minX: 120, maxX: 422, minY: 268, maxY: 334 };
    default:
      return null;
  }
}

/**
 * Checks whether 萧羽 is currently traveling through a given outdoor zone of Dongdong's Town,
 * returning safe collision-free 2D roaming bounds!
 */
export function getXiaoYuOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  if (snapshot.xiaoyuLocation !== zone) return null;
  switch (zone) {
    case 'yard':
      return { homeX: 412, y: 298, minX: 160, maxX: 500, minY: 274, maxY: 334 };
    case 'pond':
      return { homeX: 292, y: 326, minX: 120, maxX: 460, minY: 316, maxY: 342 };
    case 'farm':
      return { homeX: 376, y: 304, minX: 160, maxX: 448, minY: 276, maxY: 304 };
    case 'station':
      return { homeX: 244, y: 298, minX: 130, maxX: 460, minY: 274, maxY: 332 };
    case 'hotspring':
      return { homeX: 150, y: 316, minX: 100, maxX: 420, minY: 298, maxY: 338 };
    case 'market':
      return { homeX: 368, y: 318, minX: 150, maxX: 422, minY: 268, maxY: 334 };
    default:
      return null;
  }
}

/**
 * Checks whether 脆脆鲨 is currently strolling inside one of Dongdong's Cabin's 3 rooms,
 * returning safe walkable 2D roaming bounds & cozy greeting for that room!
 */
export function getCuiCuiShaCabinRoomPlacement(
  room: CuiCuiShaCabinRoom,
  snapshot: LivingWorldSnapshot
): {
  homeX: number;
  y: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  greeting: string;
} | null {
  if (room === 'living' && snapshot.cuicuishaLocation === 'cabin_living') {
    return {
      homeX: 344,
      y: 274,
      minX: 140,
      maxX: 486,
      minY: 236,
      maxY: 318,
      greeting: resolveCabinRoomGreeting('cuicuisha', 'living', snapshot.dialogueContext),
    };
  }
  if (room === 'loft' && snapshot.cuicuishaLocation === 'cabin_loft') {
    return {
      homeX: 324,
      y: 274,
      minX: 132,
      maxX: 492,
      minY: 236,
      maxY: 318,
      greeting: resolveCabinRoomGreeting('cuicuisha', 'loft', snapshot.dialogueContext),
    };
  }
  if (room === 'sunroom' && snapshot.cuicuishaLocation === 'cabin_sunroom') {
    return {
      homeX: 332,
      y: 276,
      minX: 136,
      maxX: 490,
      minY: 238,
      maxY: 318,
      greeting: resolveCabinRoomGreeting('cuicuisha', 'sunroom', snapshot.dialogueContext),
    };
  }
  return null;
}

/**
 * Checks whether 脆脆鲨 is currently strolling in a given outdoor town zone,
 * returning safe collision-free 2D roaming bounds!
 */
export function getCuiCuiShaOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  if (snapshot.cuicuishaLocation !== zone) return null;
  switch (zone) {
    case 'yard':
      return { homeX: 244, y: 286, minX: 170, maxX: 430, minY: 274, maxY: 306 };
    case 'pond':
      return { homeX: 356, y: 326, minX: 130, maxX: 470, minY: 316, maxY: 342 };
    case 'farm':
      return { homeX: 206, y: 298, minX: 140, maxX: 410, minY: 276, maxY: 304 };
    case 'station':
      return { homeX: 194, y: 314, minX: 150, maxX: 470, minY: 274, maxY: 332 };
    case 'hotspring':
      return { homeX: 336, y: 314, minX: 110, maxX: 430, minY: 298, maxY: 338 };
    case 'market':
      return { homeX: 198, y: 318, minX: 130, maxX: 386, minY: 268, maxY: 334 };
    default:
      return null;
  }
}

/**
 * Checks whether 东东 is currently inside one of Dongdong's Cabin's 3 rooms —
 * strictly tethered to 脆脆鲨's exact room (`dongdongLocation === cuicuishaLocation`)!
 */
export function getDongdongCabinRoomPlacement(
  room: CuiCuiShaCabinRoom,
  snapshot: LivingWorldSnapshot
): {
  homeX: number;
  y: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  greeting: string;
} | null {
  const cs = getCuiCuiShaCabinRoomPlacement(room, snapshot);
  if (!cs) return null;
  const greeting = resolveCabinRoomGreeting('dongdong', room, snapshot.dialogueContext);
  return {
    ...cs,
    homeX: Math.min(cs.maxX, cs.homeX + 36),
    y: Math.min(cs.maxY, cs.y + 4),
    greeting,
  };
}

/**
 * Checks whether 东东 is currently in a given outdoor town zone —
 * strictly tethered to 脆脆鲨's exact outdoor zone!
 */
export function getDongdongOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  const cs = getCuiCuiShaOutdoorRoamPlacement(zone, snapshot);
  if (!cs) return null;
  return {
    ...cs,
    homeX: Math.min(cs.maxX, cs.homeX + 36),
    y: Math.min(cs.maxY, cs.y + 4),
  };
}

/**
 * Helper to check whether Lingxun is currently strolling in a given outdoor zone,
 * returning safe collision-free 2D roaming bounds for that scenic zone!
 */
export function getLingxunOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  if (snapshot.lingxunLocation !== zone) return null;
  switch (zone) {
    case 'market':
      return { homeX: 372, y: 318, minX: 160, maxX: 422, minY: 266, maxY: 334 };
    case 'pond':
      return { homeX: 236, y: 326, minX: 110, maxX: 390, minY: 316, maxY: 342 };
    case 'farm':
      return { homeX: 416, y: 294, minX: 368, maxX: 448, minY: 276, maxY: 304 };
    case 'hotspring':
      return { homeX: 298, y: 324, minX: 90, maxX: 340, minY: 298, maxY: 338 };
    default:
      return null;
  }
}

export function resolveTavernPatronActionPose(pose: TavernDynamicPatron['pose']): Nb3ActionPose | null {
  if (pose === 'sit_a') return 'sit_a';
  if (pose === 'sit_b') return 'sit_b';
  if (pose === 'hold_item') return 'hold_item';
  return null;
}
