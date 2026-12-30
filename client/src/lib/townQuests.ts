/**
 * Cozy Stardew-style Daily Guild Bounty Board system for 《东东的小屋》 / 《福瑞小镇》.
 *
 * Persists today's 4 deterministically-picked bounties, baseline counter
 * snapshots, claimed bounty IDs, and Grand Chest state in `localStorage`
 * under `'dongdong_daily_quests_v1'`, keyed by local calendar date `YYYY-MM-DD`.
 *
 * Rewards Honey Coins (蜜罐币) directly into the unified Town Wallet
 * via `addTownHoneyCoins()`, and synergizes with Xiao Yu's passive perk,
 * the Courtyard Golden Fountain, and the Daily Loop Streak & Combo system.
 */

import { loadExplorationProgress } from './character';
import { loadDungeonClearRecords } from './dungeonClearRecords';
import { getTodayFarmHarvestCount, loadFarmSave } from './farmState';
import { loadFriendBondState } from './friendBonding';
import { loadLyingFlatSave } from './lyingFlatTypes';
import { getTodayDateKey, loadPetBondState, loadPetTricksState } from './petBonding';
import { hasAnyPopulatedSaveSlot } from './saveSlotManager';
import { loadCookingState, loadKitchenMastery } from './townCooking';
import {
  getTownHoneyCoins,
  loadTownMeta,
  tryAddTownHoneyCoins,
} from './townEconomy';
import {
  SEAFOOD_RECIPE_IDS,
  getActiveFriendPerks,
  getDailyLoopStreakSummary,
  getProjectedDailyLoopStreakSummary,
  loadGameplayLoopState,
  recordDailyLoopPillar,
} from './townGameplayLoop';
import type { WorldZone } from './world';

// ---------------------------------------------------------------------------
// 1. Storage Constants & Public Types
// ---------------------------------------------------------------------------

export const DAILY_QUESTS_STORAGE_KEY = 'dongdong_daily_quests_v1';
export const DAILY_QUEST_COUNT = 4;
export const DAILY_GRAND_CHEST_REWARD = 60;

const PHOTO_ALBUM_STORAGE_KEY = 'dongdong_photo_album_v1';
const DAILY_ACTIVITY_REWARDS_STORAGE_KEY = 'dongdong_daily_activity_rewards_v1';
const ARCADE_PROGRESS_KEYS = [
  'dongdong_skyrunner3d_best_v1',
  'dongdong_rhythm_best_v1',
  'dongdong_breakout_best_v1',
  'dongdong_spooky_pacman_best_v1',
  'dongdong_furry2048_best_v1',
  'dongdong_neonsnake_best_v1',
  'dongdong_galaga_best_v1',
  'dongdong_tetris_best_v1',
  'dongdong_archery_best_v1',
  'dongdong_whack_best_v1',
  'dongdong_racer_best_v1',
  'dongdong_bubble_best_v1',
  'dongdong_gomoku_stats_v1',
  'dongdong_monopoly_best_v1',
  'dongdong_mahjong_best_v1',
  'dongdong_minesweeper_best_v1',
  'dongdong_anomaly_train_v1',
  'dongdong_blackjack_best_v1',
  'dongdong_landlord_stats_v1',
  'dongdong_liars_bar_stats_v1',
  'dongdong_memory_best_v1',
  'dongdong_pinball_best',
  'dongdong_cipher_vault_v1',
  'dongdong_csquiz_best_v1',
  'dongdong_demidovich_progress_v1',
  'dongdong_lc100_save_v1',
  'dongdong_gaokao_academy_v1',
] as const;

const EXPLORE_LANDMARK_ACTIVITY_IDS: ReadonlySet<string> = new Set([
  'seaside_latte',
  'coral_coconut',
  'maple_taiyaki',
  'aurora_cocoa',
  'observatory_wish',
]);

function isExploreLandmarkActivityId(activityId: string): boolean {
  return (
    EXPLORE_LANDMARK_ACTIVITY_IDS.has(activityId) ||
    activityId.startsWith('landmark_') ||
    (activityId.startsWith('story_') && activityId.endsWith('_checkin'))
  );
}

export type DailyQuestAction =
  | 'pet'
  | 'kitchen'
  | 'flower'
  | 'gacha'
  | 'fishing'
  | 'arcade'
  | 'photo';

export type DailyQuestMetricKey =
  | 'fishCaught'
  | 'farmHarvests'
  | 'petCare'
  | 'cookedDishes'
  | 'hotSpringSoaks'
  | 'gachaSpins'
  | 'flowerDiscoveries'
  | 'photoAlbum'
  | 'arcadeExplore'
  | 'dungeon';

export interface DailyQuestBaseline {
  fishCaught: number;
  farmHarvests: number;
  petCare: number;
  cookedDishes: number;
  hotSpringSoaks: number;
  gachaSpins: number;
  flowerDiscoveries: number;
  flowerBouquets: number;
  photoAlbumCount: number;
  latestPhotoCreatedAt: number;
  /** Optional cross-system baseline counters for enriched daily loop bounties. */
  seafoodCooked?: number;
  friendGifts?: number;
  dungeonClears?: number;
  equippedMealSnapshot?: number;
  explorationMarks?: number;
  discoveredStars?: number;
  dailyActivityCount?: number;
  arcadeRecordSignature?: number;
}

export interface DailyQuestDef {
  readonly id: string;
  readonly metric: DailyQuestMetricKey;
  readonly emoji: string;
  readonly title: string;
  readonly desc: string;
  readonly requester: string;
  readonly requesterEmoji: string;
  readonly target: number;
  readonly rewardCoins: number;
  readonly jumpZone: WorldZone;
  readonly jumpLabel: string;
  readonly openAction?: DailyQuestAction;
  readonly accentColor: string;
  readonly sealColor: string;
}

export interface DailyQuestStatus {
  readonly def: DailyQuestDef;
  readonly id: string;
  readonly progress: number;
  readonly target: number;
  readonly pct: number;
  readonly completed: boolean;
  readonly claimed: boolean;
  readonly claimable: boolean;
}

export interface DailyQuestBoardState {
  readonly date: string;
  readonly quests: DailyQuestStatus[];
  readonly claimedIds: string[];
  readonly claimedAmounts?: Readonly<Record<string, number>>;
  readonly grandChestClaimed: boolean;
  readonly grandChestClaimedAmount?: number;
  readonly readyToClaimCount: number;
  readonly claimedCount: number;
  readonly allQuestsClaimed: boolean;
  readonly grandChestClaimable: boolean;
  readonly grandChestReward: number;
}

export interface ClaimDailyQuestResult {
  readonly ok: boolean;
  readonly reason?: 'not_found' | 'not_completed' | 'already_claimed' | 'storage_failed';
  readonly quest?: DailyQuestDef;
  readonly coinsEarned: number;
  readonly coinsTotal: number;
  readonly board: DailyQuestBoardState;
}

export interface ClaimDailyGrandChestResult {
  readonly ok: boolean;
  readonly reason?: 'incomplete_quests' | 'already_claimed' | 'storage_failed';
  readonly coinsEarned: number;
  readonly coinsTotal: number;
  readonly board: DailyQuestBoardState;
}

interface StoredDailyQuestRecord {
  date: string;
  questIds: string[];
  baseline: DailyQuestBaseline;
  claimedIds: string[];
  claimedAmounts?: Record<string, number>;
  grandChestClaimed: boolean;
  grandChestClaimedAmount?: number;
}

export interface DailyQuestBonusBreakdown {
  readonly friendPerkMult: number;
  readonly prosperityMult: number;
  readonly streakMult: number;
  readonly totalMult: number;
  readonly streakDays: number;
}

// ---------------------------------------------------------------------------
// 2. 12-Bounty Pool (4 Deterministically Selected Each Calendar Day)
// ---------------------------------------------------------------------------

export const DAILY_QUEST_POOL: readonly DailyQuestDef[] = [
  {
    id: 'bounty_fishing',
    metric: 'fishCaught',
    emoji: '◆',
    title: '绒溪湖畔鲜鱼悬赏',
    desc: '提竿前往绒溪鱼塘静候浮标点水，钓起 1 条活蹦乱跳的鲜鱼交差（鲜鱼还会自动入库像素厨房）。',
    requester: '老渔夫阿水',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 25,
    jumpZone: 'pond',
    jumpLabel: '绒溪鱼塘',
    openAction: 'fishing',
    accentColor: '#0284c7',
    sealColor: '#0369a1',
  },
  {
    id: 'bounty_farm',
    metric: 'farmHarvests',
    emoji: '◆',
    title: '田园晨露丰收令',
    desc: '趁着晨露照料像素农场，采收 2 份饱满成熟的当季作物装满丰收木篮。',
    requester: '稻草人管家',
    requesterEmoji: '',
    target: 2,
    rewardCoins: 25,
    jumpZone: 'farm',
    jumpLabel: '像素农场',
    accentColor: '#16a34a',
    sealColor: '#15803d',
  },
  {
    id: 'bounty_pet',
    metric: 'petCare',
    emoji: '◆',
    title: '暖心萌宠贴贴委托',
    desc: '停下脚步陪同行萌宠聊聊天，温柔梳毛或递上美味小零食 1 次。',
    requester: '萌宠护理师',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 20,
    jumpZone: 'living',
    jumpLabel: '萌宠互动',
    openAction: 'pet',
    accentColor: '#e11d48',
    sealColor: '#be123c',
  },
  {
    id: 'bounty_kitchen',
    metric: 'cookedDishes',
    emoji: '◆',
    title: '铜锅暖炉今日特供',
    desc: '回到小屋点亮铜锅暖炉，掌勺烹出 1 道热气腾腾的自制佳肴（可装盒带入地牢）。',
    requester: '蓝熊猫拉面馆·阿焰',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 25,
    jumpZone: 'living',
    jumpLabel: '像素厨房',
    openAction: 'kitchen',
    accentColor: '#ea580c',
    sealColor: '#c2410c',
  },
  {
    id: 'bounty_hotspring',
    metric: 'hotSpringSoaks',
    emoji: '◆',
    title: '樱花汤泉舒心小憩',
    desc: '循着落樱花瓣步入露天汤池，舒舒服服泡汤 1 次，洗去旅途尘霜。',
    requester: '温泉女将·红叶',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 20,
    jumpZone: 'hotspring',
    jumpLabel: '樱花温泉',
    accentColor: '#db2777',
    sealColor: '#9d174d',
  },
  {
    id: 'bounty_gacha',
    metric: 'gachaSpins',
    emoji: '◆',
    title: '风语酒馆欧气扭蛋',
    desc: '夜幕降临时逛逛福瑞夜市「风语酒馆」，去角落转动幸运扭蛋机 1 次试试手气。',
    requester: '酒馆扭蛋掌柜·叮当',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 30,
    jumpZone: 'tavern_interior',
    jumpLabel: '风语酒馆扭蛋机',
    openAction: 'gacha',
    accentColor: '#9333ea',
    sealColor: '#7e22ce',
  },
  {
    id: 'bounty_flower',
    metric: 'farmHarvests',
    emoji: '◆',
    title: '像素农场丰收手记',
    desc: '前往像素农场照料菜地，采收 1 份新鲜成熟的田园作物并记录今日丰收手记。',
    requester: '田园农艺师',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 25,
    jumpZone: 'farm',
    jumpLabel: '像素农场',
    accentColor: '#059669',
    sealColor: '#047857',
  },
  {
    id: 'bounty_photo',
    metric: 'photoAlbum',
    emoji: '◆',
    title: '小镇时光明信片',
    desc: '打开像素照相馆取景留念，把今日小镇的光影与奇遇定格成 1 张明信片。',
    requester: '游历摄影师',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 20,
    jumpZone: 'yard',
    jumpLabel: '像素照相馆',
    openAction: 'photo',
    accentColor: '#d97706',
    sealColor: '#b45309',
  },
  {
    id: 'bounty_seafood_kitchen',
    metric: 'cookedDishes',
    emoji: '◆',
    title: '鲜鱼入锅 · 渔灶连携',
    desc: '在像素厨房烹制 1 道海鲜料理（香煎鲫鱼 / 锦鲤寿司 / 温泉海鲜锅），或先钓鲜鱼再开火掌勺。',
    requester: '海味档主厨·拉面',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 35,
    jumpZone: 'living',
    jumpLabel: '像素厨房',
    openAction: 'kitchen',
    accentColor: '#0ea5e9',
    sealColor: '#0369a1',
  },
  {
    id: 'bounty_flower_bouquet_gift',
    metric: 'flowerDiscoveries',
    emoji: '◆',
    title: '田园手作赠友礼',
    desc: '在像素农场采收田园作物，或向任意小镇亲友递上暖茶、佳肴与好礼 1 次，增进羁绊。',
    requester: '暖心邮差·东东',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 30,
    jumpZone: 'farm',
    jumpLabel: '像素农场',
    accentColor: '#ec4899',
    sealColor: '#be185d',
  },
  {
    id: 'bounty_dungeon_bento',
    metric: 'dungeon',
    emoji: '◆',
    title: '行前便当 · 深渊整备',
    desc: '在厨房为地牢行囊备好一份战斗便当，或踏入星穹深渊完成 1 次首领讨伐与冒险出征。',
    requester: '深渊剑士·溟溯',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 35,
    jumpZone: 'dungeon',
    jumpLabel: '深渊地牢',
    accentColor: '#7c3aed',
    sealColor: '#5b21b6',
  },
  {
    id: 'bounty_arcade_explore',
    metric: 'arcadeExplore',
    emoji: '◆',
    title: '星穹游艺 · 外域巡游',
    desc: '去星穹游艺厅玩一局小游戏刷新纪录，或漫游外域、观星与庭院地标打卡 1 次。',
    requester: '街机冠主·脆脆鲨',
    requesterEmoji: '',
    target: 1,
    rewardCoins: 30,
    jumpZone: 'arcade',
    jumpLabel: '星穹游艺厅',
    openAction: 'arcade',
    accentColor: '#6366f1',
    sealColor: '#4338ca',
  },
] as const;

const DAILY_QUEST_MAP: Readonly<Record<string, DailyQuestDef>> = Object.assign(
  Object.create(null) as Record<string, DailyQuestDef>,
  Object.fromEntries(DAILY_QUEST_POOL.map((q) => [q.id, q]))
);

// ---------------------------------------------------------------------------
// 3. Safe Counter Readers & Deterministic Daily Picker
// ---------------------------------------------------------------------------

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

interface PhotoAlbumSnapshot {
  count: number;
  latestCreatedAt: number;
  todayPhotoCount: number;
}

function readPhotoAlbumSnapshot(todayKey: string): PhotoAlbumSnapshot {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { count: 0, latestCreatedAt: 0, todayPhotoCount: 0 };
    }
    const raw = window.localStorage.getItem(PHOTO_ALBUM_STORAGE_KEY);
    if (!raw) {
      return { count: 0, latestCreatedAt: 0, todayPhotoCount: 0 };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { count: 0, latestCreatedAt: 0, todayPhotoCount: 0 };
    }

    let validCount = 0;
    let latestCreatedAt = 0;
    let todayPhotoCount = 0;
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as { id?: unknown; imageDataUrl?: unknown; createdAt?: unknown };
      if (
        typeof rec.id !== 'string' ||
        rec.id.trim().length === 0 ||
        typeof rec.imageDataUrl !== 'string' ||
        rec.imageDataUrl.trim().length === 0
      ) {
        continue;
      }
      validCount += 1;
      const createdAt = toSafeNonNegInt(rec.createdAt, 0);
      if (createdAt > latestCreatedAt) {
        latestCreatedAt = createdAt;
      }
      if (createdAt > 0) {
        const photoDate = new Date(createdAt);
        if (Number.isFinite(photoDate.getTime()) && getTodayDateKey(photoDate) === todayKey) {
          todayPhotoCount += 1;
        }
      }
    }

    return {
      count: validCount,
      latestCreatedAt,
      todayPhotoCount,
    };
  } catch {
    return { count: 0, latestCreatedAt: 0, todayPhotoCount: 0 };
  }
}

function isValidCalendarDateKey(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const maxYear = new Date().getFullYear() + 1;
  if (y < 2000 || y > maxYear || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function readDailyActivityCountById(todayKey: string, activityId: string): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(DAILY_ACTIVITY_REWARDS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as {
      date?: unknown;
      counts?: Record<string, unknown>;
    } | null;
    if (
      !parsed ||
      !isValidCalendarDateKey(parsed.date) ||
      parsed.date < todayKey ||
      !parsed.counts ||
      typeof parsed.counts !== 'object' ||
      Array.isArray(parsed.counts)
    ) {
      return 0;
    }
    if (!Object.prototype.hasOwnProperty.call(parsed.counts, activityId)) {
      return 0;
    }
    return toSafeNonNegInt(parsed.counts[activityId], 0);
  } catch {
    return 0;
  }
}

function readDailyActivityCount(todayKey: string): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(DAILY_ACTIVITY_REWARDS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as {
      date?: unknown;
      counts?: Record<string, unknown>;
    } | null;
    if (
      !parsed ||
      !isValidCalendarDateKey(parsed.date) ||
      parsed.date < todayKey ||
      !parsed.counts ||
      typeof parsed.counts !== 'object' ||
      Array.isArray(parsed.counts)
    ) {
      return 0;
    }
    let total = 0;
    for (const [activityId, val] of Object.entries(parsed.counts)) {
      if (!isExploreLandmarkActivityId(activityId)) continue;
      total += toSafeNonNegInt(val, 0);
    }
    return total;
  } catch {
    return 0;
  }
}

function readArcadeRecordSignature(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    let total = 0;
    for (const key of ARCADE_PROGRESS_KEYS) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      // Add key length + deterministic character sum so any new or improved score shifts signature
      total += 1;
      for (let i = 0; i < raw.length; i += 1) {
        total = (total + raw.charCodeAt(i)) % 1_000_000_000;
      }
    }
    // Fold only dorm gameplay counters (wins & bestWave), ignoring honeyCoins so wallet changes
    // never falsely trigger arcade bounty completion.
    const dormSave = loadLyingFlatSave();
    const dormWins = toSafeNonNegInt(dormSave.wins, 0);
    const dormBestWave = toSafeNonNegInt(dormSave.bestWave, 0);
    total = (total + dormWins * 97 + dormBestWave * 31) % 1_000_000_000;
    return total;
  } catch {
    return 0;
  }
}

function readLiveCounters(todayKey: string, now: Date = new Date()): {
  baseline: DailyQuestBaseline;
  todayBrushedAlready: boolean;
  todayPhotoCount: number;
  todayLoopPillars: readonly string[];
} {
  const townMeta = loadTownMeta();
  const farmSave = loadFarmSave();
  const petBond = loadPetBondState();
  const petTricks = loadPetTricksState();
  const cooking = loadCookingState();
  const photo = readPhotoAlbumSnapshot(todayKey);
  const friendBond = loadFriendBondState();
  const dungeonClears = loadDungeonClearRecords().length;
  const explorationMarks = loadExplorationProgress().length;
  const loopState = loadGameplayLoopState();
  const loopSummary = getDailyLoopStreakSummary(now);

  const fishCaught = Object.values(townMeta.caughtFish).reduce(
    (sum, n) => sum + toSafeNonNegInt(n, 0),
    0
  );
  const farmHarvests = Math.max(
    toSafeNonNegInt(townMeta.farmHarvests, 0),
    toSafeNonNegInt(farmSave.totalHarvested, 0)
  );
  const petCare =
    toSafeNonNegInt(petBond.brushesCount, 0) +
    toSafeNonNegInt(petBond.feedsCount, 0) +
    toSafeNonNegInt(petBond.playsCount, 0);
  const cookedDishes = toSafeNonNegInt(cooking.totalCooked, 0);
  let seafoodCooked = 0;
  for (const rid of SEAFOOD_RECIPE_IDS) {
    seafoodCooked += toSafeNonNegInt(cooking.cookedCounts[rid], 0);
  }
  const friendGifts = Object.values(friendBond).reduce(
    (sum, rec) => sum + toSafeNonNegInt(rec?.giftsGiven, 0),
    0
  );
  const hotSpringSoaks = toSafeNonNegInt(townMeta.hotSpringSoaks, 0);
  const gachaSpins = toSafeNonNegInt(townMeta.gachaSpins, 0);
  const flowerDiscoveries = 0;
  const flowerBouquets = 0;
  const discoveredStars = Array.isArray(townMeta.discoveredStars)
    ? townMeta.discoveredStars.length
    : 0;
  const equippedMealSnapshot = Math.max(
    toSafeNonNegInt(loopState.mealsEquippedCount, 0),
    loopState.equippedMealBuffId !== null ? 1 : 0
  );
  const dailyActivityCount = readDailyActivityCount(todayKey);
  const arcadeRecordSignature = readArcadeRecordSignature();

  return {
    baseline: {
      fishCaught,
      farmHarvests,
      petCare,
      cookedDishes,
      hotSpringSoaks,
      gachaSpins,
      flowerDiscoveries,
      flowerBouquets,
      photoAlbumCount: photo.count,
      latestPhotoCreatedAt: photo.latestCreatedAt,
      seafoodCooked,
      friendGifts,
      dungeonClears,
      equippedMealSnapshot,
      explorationMarks,
      discoveredStars,
      dailyActivityCount,
      arcadeRecordSignature,
    },
    todayBrushedAlready:
      petBond.lastFreeBrushDate === todayKey ||
      petBond.lastBrushDate === todayKey ||
      petBond.lastCareDate === todayKey ||
      Object.values(petTricks.lastPracticedDateByTrick).some((d) => d === todayKey),
    todayPhotoCount: photo.todayPhotoCount,
    todayLoopPillars: loopSummary.todayPillars,
  };
}

/**
 * Deterministic 32-bit FNV-1a hash from calendar date key (`YYYY-MM-DD`).
 */
function hashDateKey(dateKey: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG seeded from `hashDateKey(dateKey)`.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically picks 4 unique bounty IDs for the given `YYYY-MM-DD` date,
 * preferring 4 distinct metric badges so daily slips span varied town activities.
 */
export function pickDailyQuestIdsForDate(dateKey: string): string[] {
  const safeDateKey =
    typeof dateKey === 'string' && dateKey.trim() ? dateKey : getTodayDateKey();
  const rng = createSeededRng(hashDateKey(`dongdong_bounty_${safeDateKey}`));
  const pool = [...DAILY_QUEST_POOL];

  // Fisher-Yates shuffle driven by seeded PRNG
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }

  const picked: string[] = [];
  const usedMetrics = new Set<DailyQuestMetricKey>();

  for (const def of pool) {
    if (picked.length >= DAILY_QUEST_COUNT) break;
    if (!usedMetrics.has(def.metric)) {
      usedMetrics.add(def.metric);
      picked.push(def.id);
    }
  }

  for (const def of pool) {
    if (picked.length >= DAILY_QUEST_COUNT) break;
    if (!picked.includes(def.id)) {
      picked.push(def.id);
    }
  }

  return picked;
}

// ---------------------------------------------------------------------------
// 4. Persistence & Sanitization
// ---------------------------------------------------------------------------

function createFreshDailyRecord(todayKey: string, now: Date = new Date()): StoredDailyQuestRecord {
  const { baseline, todayBrushedAlready, todayPhotoCount, todayLoopPillars } =
    readLiveCounters(todayKey, now);
  const todayHotSpringSoaks = readDailyActivityCountById(todayKey, 'hotspring_soak');
  const todayFarmHarvests = getTodayFarmHarvestCount(now.getTime());
  const townMeta = loadTownMeta();
  const loopState = loadGameplayLoopState();
  const kitchenMastery = loadKitchenMastery();

  let todaySeafoodCooked = 0;
  for (const rid of SEAFOOD_RECIPE_IDS) {
    const rec = kitchenMastery[rid];
    if (rec && rec.lastCookedAt > 0) {
      const cookedDate = new Date(rec.lastCookedAt);
      if (Number.isFinite(cookedDate.getTime()) && getTodayDateKey(cookedDate) === todayKey) {
        todaySeafoodCooked += 1;
      }
    }
  }
  const todayGachaSpins =
    townMeta.lastGachaSpinDate === todayKey
      ? toSafeNonNegInt(townMeta.dailyGachaSpins, 0)
      : 0;
  const hasEquippedBentoToday =
    loopState.lastMealEquippedDate === todayKey ||
    (loopState.equippedMealBuffId !== null && !loopState.lastMealEquippedDate);

  // Credit actions already completed earlier today before the board was opened
  const adjustedBaseline: DailyQuestBaseline = {
    ...baseline,
    fishCaught: todayLoopPillars.includes('fishing')
      ? Math.max(0, baseline.fishCaught - 1)
      : baseline.fishCaught,
    farmHarvests:
      todayFarmHarvests > 0
        ? Math.max(0, baseline.farmHarvests - todayFarmHarvests)
        : baseline.farmHarvests,
    cookedDishes: todayLoopPillars.includes('cooking')
      ? Math.max(0, baseline.cookedDishes - 1)
      : baseline.cookedDishes,
    seafoodCooked:
      todaySeafoodCooked > 0
        ? Math.max(0, (baseline.seafoodCooked ?? 0) - todaySeafoodCooked)
        : baseline.seafoodCooked,
    gachaSpins:
      todayGachaSpins > 0
        ? Math.max(0, baseline.gachaSpins - todayGachaSpins)
        : baseline.gachaSpins,
    equippedMealSnapshot: hasEquippedBentoToday
      ? Math.max(0, (baseline.equippedMealSnapshot ?? 0) - 1)
      : baseline.equippedMealSnapshot,
    dailyActivityCount: 0,
    hotSpringSoaks:
      todayHotSpringSoaks > 0
        ? Math.max(0, baseline.hotSpringSoaks - todayHotSpringSoaks)
        : baseline.hotSpringSoaks,
    petCare: todayBrushedAlready
      ? Math.max(0, baseline.petCare - 1)
      : baseline.petCare,
    photoAlbumCount:
      todayPhotoCount > 0
        ? Math.max(0, baseline.photoAlbumCount - todayPhotoCount)
        : baseline.photoAlbumCount,
  };

  return {
    date: todayKey,
    questIds: pickDailyQuestIdsForDate(todayKey),
    baseline: adjustedBaseline,
    claimedIds: [],
    claimedAmounts: {},
    grandChestClaimed: false,
  };
}

function sanitizeBaseline(
  raw: unknown,
  fallback: DailyQuestBaseline
): DailyQuestBaseline {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const obj = raw as Record<string, unknown>;
  return {
    fishCaught: toSafeNonNegInt(obj.fishCaught, fallback.fishCaught),
    farmHarvests: toSafeNonNegInt(obj.farmHarvests, fallback.farmHarvests),
    petCare: toSafeNonNegInt(obj.petCare, fallback.petCare),
    cookedDishes: toSafeNonNegInt(obj.cookedDishes, fallback.cookedDishes),
    hotSpringSoaks: toSafeNonNegInt(obj.hotSpringSoaks, fallback.hotSpringSoaks),
    gachaSpins: toSafeNonNegInt(obj.gachaSpins, fallback.gachaSpins),
    flowerDiscoveries: toSafeNonNegInt(
      obj.flowerDiscoveries,
      fallback.flowerDiscoveries
    ),
    flowerBouquets: toSafeNonNegInt(obj.flowerBouquets, fallback.flowerBouquets),
    photoAlbumCount: toSafeNonNegInt(
      obj.photoAlbumCount,
      fallback.photoAlbumCount
    ),
    latestPhotoCreatedAt: toSafeNonNegInt(
      obj.latestPhotoCreatedAt,
      fallback.latestPhotoCreatedAt
    ),
    seafoodCooked: toSafeNonNegInt(obj.seafoodCooked, fallback.seafoodCooked ?? 0),
    friendGifts: toSafeNonNegInt(obj.friendGifts, fallback.friendGifts ?? 0),
    dungeonClears: toSafeNonNegInt(obj.dungeonClears, fallback.dungeonClears ?? 0),
    equippedMealSnapshot: toSafeNonNegInt(
      obj.equippedMealSnapshot,
      fallback.equippedMealSnapshot ?? 0
    ),
    explorationMarks: toSafeNonNegInt(
      obj.explorationMarks,
      fallback.explorationMarks ?? 0
    ),
    discoveredStars: toSafeNonNegInt(
      obj.discoveredStars,
      fallback.discoveredStars ?? 0
    ),
    dailyActivityCount: toSafeNonNegInt(
      obj.dailyActivityCount,
      fallback.dailyActivityCount ?? 0
    ),
    arcadeRecordSignature: toSafeNonNegInt(
      obj.arcadeRecordSignature,
      fallback.arcadeRecordSignature ?? 0
    ),
  };
}

function saveDailyRecord(record: StoredDailyQuestRecord): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(
      DAILY_QUESTS_STORAGE_KEY,
      JSON.stringify(record)
    );
    return true;
  } catch {
    // Gracefully ignore storage quota / private-browsing failures.
    return false;
  }
}

function loadOrCreateTodayRecord(
  todayKey: string,
  now: Date = new Date(),
  readOnly = false
): StoredDailyQuestRecord {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createFreshDailyRecord(todayKey, now);
    }
    const raw = window.localStorage.getItem(DAILY_QUESTS_STORAGE_KEY);
    if (!raw) {
      const fresh = createFreshDailyRecord(todayKey, now);
      if (!readOnly) {
        saveDailyRecord(fresh);
      }
      return fresh;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const fresh = createFreshDailyRecord(todayKey, now);
      if (!readOnly) {
        saveDailyRecord(fresh);
      }
      return fresh;
    }

    const obj = parsed as Record<string, unknown>;
    const rawStoredDate = typeof obj.date === 'string' ? obj.date : '';
    const isActiveDate =
      isValidCalendarDateKey(rawStoredDate) && rawStoredDate >= todayKey;
    if (!isActiveDate) {
      const fresh = createFreshDailyRecord(todayKey, now);
      if (!readOnly) {
        saveDailyRecord(fresh);
      }
      return fresh;
    }

    const activeDate = rawStoredDate;
    const deterministicIds = pickDailyQuestIdsForDate(activeDate);
    const validQuestIds = Array.isArray(obj.questIds)
      ? Array.from(
          new Set(
            obj.questIds.filter(
              (id): id is string =>
                typeof id === 'string' &&
                Object.prototype.hasOwnProperty.call(DAILY_QUEST_MAP, id)
            )
          )
        )
      : [];
    const questIds =
      validQuestIds.length === DAILY_QUEST_COUNT
        ? validQuestIds
        : deterministicIds;

    const liveFallback = readLiveCounters(todayKey, now).baseline;
    const baseline = sanitizeBaseline(obj.baseline, liveFallback);

    const questIdSet = new Set(questIds);
    const claimedIds = Array.isArray(obj.claimedIds)
      ? Array.from(
          new Set(
            obj.claimedIds.filter(
              (id): id is string => typeof id === 'string' && questIdSet.has(id)
            )
          )
        )
      : [];

    const claimedAmounts: Record<string, number> = {};
    if (
      obj.claimedAmounts &&
      typeof obj.claimedAmounts === 'object' &&
      !Array.isArray(obj.claimedAmounts)
    ) {
      for (const [k, v] of Object.entries(
        obj.claimedAmounts as Record<string, unknown>
      )) {
        if (
          questIdSet.has(k) &&
          typeof v === 'number' &&
          Number.isFinite(v) &&
          v > 0
        ) {
          claimedAmounts[k] = Math.floor(v);
        }
      }
    }

    const grandChestClaimed =
      Object.prototype.hasOwnProperty.call(obj, 'grandChestClaimed') &&
      obj.grandChestClaimed === true &&
      claimedIds.length >= DAILY_QUEST_COUNT;

    const grandChestClaimedAmount =
      grandChestClaimed &&
      typeof obj.grandChestClaimedAmount === 'number' &&
      Number.isFinite(obj.grandChestClaimedAmount) &&
      obj.grandChestClaimedAmount > 0
        ? Math.floor(obj.grandChestClaimedAmount)
        : undefined;

    return {
      date: activeDate,
      questIds,
      baseline,
      claimedIds,
      claimedAmounts,
      grandChestClaimed,
      ...(grandChestClaimedAmount !== undefined
        ? { grandChestClaimedAmount }
        : {}),
    };
  } catch {
    const fresh = createFreshDailyRecord(todayKey, now);
    if (!readOnly) {
      saveDailyRecord(fresh);
    }
    return fresh;
  }
}

// ---------------------------------------------------------------------------
// 5. Progress Calculation & Public API
// ---------------------------------------------------------------------------

/** Returns the active multiplier breakdown for Daily Quest & Grand Chest Honey Coin payouts. */
export function getDailyQuestBonusBreakdown(
  now: Date = new Date()
): DailyQuestBonusBreakdown {
  const friendPerkMult = getActiveFriendPerks().dailyQuestRewardMult;
  const loopSummary = getProjectedDailyLoopStreakSummary('daily_quest', now);
  const prosperityMult = loopSummary.prosperityDailyMult;
  const streakMult = loopSummary.streakBonusMult;
  const totalMult = Number((friendPerkMult * prosperityMult * streakMult).toFixed(4));
  return {
    friendPerkMult,
    prosperityMult,
    streakMult,
    totalMult,
    streakDays: loopSummary.streakDays,
  };
}

function computeQuestDelta(
  def: DailyQuestDef,
  baseline: DailyQuestBaseline,
  live: DailyQuestBaseline,
  todayLoopPillars: readonly string[] = []
): number {
  if (def.id === 'bounty_seafood_kitchen') {
    const seafoodDelta = Math.max(
      0,
      (live.seafoodCooked ?? 0) - (baseline.seafoodCooked ?? 0)
    );
    const fishAndCookCombo =
      live.fishCaught - baseline.fishCaught > 0 &&
      live.cookedDishes - baseline.cookedDishes > 0
        ? 1
        : 0;
    return Math.max(seafoodDelta, fishAndCookCombo);
  }

  if (def.id === 'bounty_flower_bouquet_gift') {
    const giftDelta = Math.max(
      0,
      (live.friendGifts ?? 0) - (baseline.friendGifts ?? 0)
    );
    const farmDelta = Math.max(0, live.farmHarvests - baseline.farmHarvests);
    const friendGiftPillar = todayLoopPillars.includes('friend_gift') ? 1 : 0;
    return Math.max(giftDelta, farmDelta, friendGiftPillar);
  }

  if (def.id === 'bounty_dungeon_bento') {
    const clearDelta = Math.max(
      0,
      (live.dungeonClears ?? 0) - (baseline.dungeonClears ?? 0)
    );
    const mealEquippedNow =
      (live.equippedMealSnapshot ?? 0) > (baseline.equippedMealSnapshot ?? 0)
        ? 1
        : 0;
    const dungeonPillarToday = todayLoopPillars.includes('dungeon') ? 1 : 0;
    return Math.max(clearDelta, mealEquippedNow, dungeonPillarToday);
  }

  if (def.id === 'bounty_arcade_explore') {
    const arcadeDelta =
      (live.arcadeRecordSignature ?? 0) !== (baseline.arcadeRecordSignature ?? 0)
        ? 1
        : 0;
    const exploreDelta = Math.max(
      0,
      (live.explorationMarks ?? 0) - (baseline.explorationMarks ?? 0)
    );
    const starDelta = Math.max(
      0,
      (live.discoveredStars ?? 0) - (baseline.discoveredStars ?? 0)
    );
    const landmarkDelta = Math.max(
      0,
      (live.dailyActivityCount ?? 0) - (baseline.dailyActivityCount ?? 0)
    );
    const loopPillarToday =
      todayLoopPillars.includes('arcade') || todayLoopPillars.includes('explore')
        ? 1
        : 0;
    return Math.max(
      arcadeDelta,
      exploreDelta,
      starDelta,
      landmarkDelta,
      loopPillarToday
    );
  }

  switch (def.metric) {
    case 'fishCaught':
      return Math.max(0, live.fishCaught - baseline.fishCaught);
    case 'farmHarvests':
      return Math.max(0, live.farmHarvests - baseline.farmHarvests);
    case 'petCare':
      return Math.max(0, live.petCare - baseline.petCare);
    case 'cookedDishes':
      return Math.max(0, live.cookedDishes - baseline.cookedDishes);
    case 'hotSpringSoaks':
      return Math.max(0, live.hotSpringSoaks - baseline.hotSpringSoaks);
    case 'gachaSpins':
      return Math.max(0, live.gachaSpins - baseline.gachaSpins);
    case 'flowerDiscoveries': {
      const farmDelta = Math.max(0, live.farmHarvests - baseline.farmHarvests);
      const farmPillar = todayLoopPillars.includes('flower') ? 1 : 0;
      return Math.max(farmDelta, farmPillar);
    }
    case 'photoAlbum': {
      const countDelta = Math.max(
        0,
        live.photoAlbumCount - baseline.photoAlbumCount
      );
      const newerSnapshotTaken =
        live.latestPhotoCreatedAt > baseline.latestPhotoCreatedAt ? 1 : 0;
      return Math.max(countDelta, newerSnapshotTaken);
    }
    case 'dungeon': {
      const clearDelta = Math.max(
        0,
        (live.dungeonClears ?? 0) - (baseline.dungeonClears ?? 0)
      );
      const mealEquippedNow =
        (live.equippedMealSnapshot ?? 0) > (baseline.equippedMealSnapshot ?? 0)
          ? 1
          : 0;
      const dungeonPillarToday = todayLoopPillars.includes('dungeon') ? 1 : 0;
      return Math.max(clearDelta, mealEquippedNow, dungeonPillarToday);
    }
    case 'arcadeExplore': {
      const arcadeDelta =
        (live.arcadeRecordSignature ?? 0) !== (baseline.arcadeRecordSignature ?? 0)
          ? 1
          : 0;
      const exploreDelta = Math.max(
        0,
        (live.explorationMarks ?? 0) - (baseline.explorationMarks ?? 0)
      );
      const starDelta = Math.max(
        0,
        (live.discoveredStars ?? 0) - (baseline.discoveredStars ?? 0)
      );
      const landmarkDelta = Math.max(
        0,
        (live.dailyActivityCount ?? 0) - (baseline.dailyActivityCount ?? 0)
      );
      const loopPillarToday =
        todayLoopPillars.includes('arcade') || todayLoopPillars.includes('explore')
          ? 1
          : 0;
      return Math.max(
        arcadeDelta,
        exploreDelta,
        starDelta,
        landmarkDelta,
        loopPillarToday
      );
    }
  }
}

function buildBoardState(
  record: StoredDailyQuestRecord,
  live: DailyQuestBaseline,
  todayLoopPillars: readonly string[] = [],
  now: Date = new Date()
): DailyQuestBoardState {
  const claimedSet = new Set(record.claimedIds);
  const claimedAmounts: Record<string, number> = { ...(record.claimedAmounts ?? {}) };
  const rewardMult = getDailyQuestBonusBreakdown(now).totalMult;

  const quests: DailyQuestStatus[] = record.questIds
    .map((id) =>
      Object.prototype.hasOwnProperty.call(DAILY_QUEST_MAP, id)
        ? DAILY_QUEST_MAP[id]
        : undefined
    )
    .filter((def): def is DailyQuestDef => Boolean(def))
    .map((baseDef) => {
      const claimed = claimedSet.has(baseDef.id);
      const lockedAmount = claimed ? claimedAmounts[baseDef.id] : undefined;
      const effectiveRewardCoins =
        typeof lockedAmount === 'number' && lockedAmount > 0
          ? lockedAmount
          : rewardMult > 1
            ? Math.round(baseDef.rewardCoins * rewardMult)
            : baseDef.rewardCoins;
      const def: DailyQuestDef =
        effectiveRewardCoins !== baseDef.rewardCoins
          ? { ...baseDef, rewardCoins: effectiveRewardCoins }
          : baseDef;
      const rawDelta = computeQuestDelta(def, record.baseline, live, todayLoopPillars);
      const progress = claimed
        ? def.target
        : Math.min(def.target, Math.max(0, rawDelta));
      const completed = claimed || rawDelta >= def.target;
      const claimable = completed && !claimed;
      const pct =
        def.target > 0
          ? Math.min(100, Math.round((progress / def.target) * 100))
          : 100;

      return {
        def,
        id: def.id,
        progress,
        target: def.target,
        pct,
        completed,
        claimed,
        claimable,
      };
    });

  const claimedCount = quests.filter((q) => q.claimed).length;
  const allQuestsClaimed =
    quests.length > 0 && claimedCount === quests.length;
  const grandChestClaimable = allQuestsClaimed && !record.grandChestClaimed;
  const claimableQuestsCount = quests.filter((q) => q.claimable).length;
  const readyToClaimCount =
    claimableQuestsCount + (grandChestClaimable ? 1 : 0);
  const grandChestReward =
    record.grandChestClaimed &&
    typeof record.grandChestClaimedAmount === 'number' &&
    record.grandChestClaimedAmount > 0
      ? record.grandChestClaimedAmount
      : Math.round(DAILY_GRAND_CHEST_REWARD * rewardMult);

  return {
    date: record.date,
    quests,
    claimedIds: [...record.claimedIds],
    claimedAmounts,
    grandChestClaimed: record.grandChestClaimed,
    ...(record.grandChestClaimedAmount !== undefined
      ? { grandChestClaimedAmount: record.grandChestClaimedAmount }
      : {}),
    readyToClaimCount,
    claimedCount,
    allQuestsClaimed,
    grandChestClaimable,
    grandChestReward,
  };
}

/**
 * Loads today's Daily Guild Bounty Board state, automatically rolling over
 * and snapshotting baselines whenever a new local calendar day begins.
 */
export function loadDailyQuestBoard(
  now: Date = new Date()
): DailyQuestBoardState {
  const todayKey = getTodayDateKey(now);
  const record = loadOrCreateTodayRecord(todayKey, now);
  const { baseline: live, todayLoopPillars } = readLiveCounters(todayKey, now);
  return buildBoardState(record, live, todayLoopPillars, now);
}

/**
 * Claims an individual completed daily bounty and deposits its Honey Coins
 * (`+20` to `+35 蜜罐币`, scaled by friend perks, fountain & streak) into the
 * unified Town Wallet via `addTownHoneyCoins()`.
 */
export function claimDailyQuest(
  questId: string,
  now: Date = new Date()
): ClaimDailyQuestResult {
  const todayKey = getTodayDateKey(now);
  const record = loadOrCreateTodayRecord(todayKey, now);
  const { baseline: live, todayLoopPillars } = readLiveCounters(todayKey, now);
  const currentBoard = buildBoardState(record, live, todayLoopPillars, now);

  const targetQuest = currentBoard.quests.find((q) => q.id === questId);
  if (!targetQuest) {
    return {
      ok: false,
      reason: 'not_found',
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      board: currentBoard,
    };
  }

  if (targetQuest.claimed) {
    return {
      ok: false,
      reason: 'already_claimed',
      quest: targetQuest.def,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      board: currentBoard,
    };
  }

  if (!targetQuest.completed) {
    return {
      ok: false,
      reason: 'not_completed',
      quest: targetQuest.def,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      board: currentBoard,
    };
  }

  const friendPerkMult = getActiveFriendPerks().dailyQuestRewardMult;
  const projectedLoopSummary = getProjectedDailyLoopStreakSummary('daily_quest', now);
  const rewardMult = Number(
    (
      friendPerkMult *
      projectedLoopSummary.prosperityDailyMult *
      projectedLoopSummary.streakBonusMult
    ).toFixed(4)
  );
  const baseReward =
    (Object.prototype.hasOwnProperty.call(DAILY_QUEST_MAP, targetQuest.id)
      ? DAILY_QUEST_MAP[targetQuest.id]?.rewardCoins
      : undefined) ?? targetQuest.def.rewardCoins;
  const coinsEarned = Math.round(baseReward * rewardMult);

  const nextRecord: StoredDailyQuestRecord = {
    ...record,
    claimedIds: [...record.claimedIds, targetQuest.id],
    claimedAmounts: {
      ...(record.claimedAmounts ?? {}),
      [targetQuest.id]: coinsEarned,
    },
  };
  if (!saveDailyRecord(nextRecord)) {
    return {
      ok: false,
      reason: 'storage_failed',
      quest: targetQuest.def,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      board: currentBoard,
    };
  }

  const credit = tryAddTownHoneyCoins(coinsEarned, { skipArcadeMultiplier: true });
  if (!credit.ok) {
    saveDailyRecord(record);
    return {
      ok: false,
      reason: 'storage_failed',
      quest: targetQuest.def,
      coinsEarned: 0,
      coinsTotal: credit.coins,
      board: currentBoard,
    };
  }
  const updatedSummary = recordDailyLoopPillar('daily_quest', now);
  const nextBoard = buildBoardState(nextRecord, live, updatedSummary.todayPillars, now);

  return {
    ok: true,
    quest: targetQuest.def,
    coinsEarned: credit.appliedDelta,
    coinsTotal: credit.coins,
    board: nextBoard,
  };
}

/**
 * Claims the Daily Grand Slam Chest (今日全勤大满贯宝箱, `+60 蜜罐币` base)
 * once all 4 daily bounties have been claimed for today.
 */
export function claimDailyGrandChest(
  now: Date = new Date()
): ClaimDailyGrandChestResult {
  const todayKey = getTodayDateKey(now);
  const record = loadOrCreateTodayRecord(todayKey, now);
  const { baseline: live, todayLoopPillars } = readLiveCounters(todayKey, now);
  const currentBoard = buildBoardState(record, live, todayLoopPillars, now);

  if (currentBoard.grandChestClaimed) {
    return {
      ok: false,
      reason: 'already_claimed',
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      board: currentBoard,
    };
  }

  if (!currentBoard.allQuestsClaimed) {
    return {
      ok: false,
      reason: 'incomplete_quests',
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      board: currentBoard,
    };
  }

  const coinsEarned = Math.round(
    DAILY_GRAND_CHEST_REWARD * getDailyQuestBonusBreakdown(now).totalMult
  );
  const nextRecord: StoredDailyQuestRecord = {
    ...record,
    grandChestClaimed: true,
    grandChestClaimedAmount: coinsEarned,
  };
  if (!saveDailyRecord(nextRecord)) {
    return {
      ok: false,
      reason: 'storage_failed',
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      board: currentBoard,
    };
  }

  const credit = tryAddTownHoneyCoins(coinsEarned, { skipArcadeMultiplier: true });
  if (!credit.ok) {
    saveDailyRecord(record);
    return {
      ok: false,
      reason: 'storage_failed',
      coinsEarned: 0,
      coinsTotal: credit.coins,
      board: currentBoard,
    };
  }
  const updatedSummary = recordDailyLoopPillar('daily_quest', now);
  const nextBoard = buildBoardState(nextRecord, live, updatedSummary.todayPillars, now);

  return {
    ok: true,
    coinsEarned: credit.appliedDelta,
    coinsTotal: credit.coins,
    board: nextBoard,
  };
}

/**
 * Returns the total number of rewards ready to claim right now
 * (completed unclaimed bounties + Grand Chest if eligible),
 * ideal for subtle HUD badge indicators.
 */
export function getDailyQuestReadyCount(now: Date = new Date()): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return 0;
    }
    const raw = window.localStorage.getItem(DAILY_QUESTS_STORAGE_KEY);
    if (!raw && !hasAnyPopulatedSaveSlot()) {
      return 0;
    }
  } catch {
    return 0;
  }
  const todayKey = getTodayDateKey(now);
  const record = loadOrCreateTodayRecord(todayKey, now, true);
  const { baseline: live, todayLoopPillars } = readLiveCounters(todayKey, now);
  return (
    buildBoardState(record, live, todayLoopPillars, now).readyToClaimCount +
    getDailyLoopStreakSummary(now).claimableTiers.length
  );
}
