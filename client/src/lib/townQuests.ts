/**
 * Cozy Stardew-style Daily Guild Bounty Board system for 《东东的小屋》.
 *
 * Persists today's 4 deterministically-picked bounties, baseline counter
 * snapshots, claimed bounty IDs, and Grand Chest state in `localStorage`
 * under `'dongdong_daily_quests_v1'`, keyed by local calendar date `YYYY-MM-DD`.
 *
 * Rewards Honey Coins (`🍯 蜜罐币`) directly into the unified Town Wallet
 * via `addTownHoneyCoins()`.
 */

import { loadFarmSave } from './farmState';
import { loadFlowerGarden } from './flowerGarden';
import { getTodayDateKey, loadPetBondState } from './petBonding';
import { loadCookingState } from './townCooking';
import {
  addTownHoneyCoins,
  getTownHoneyCoins,
  loadTownMeta,
} from './townEconomy';
import { getActiveFriendPerks } from './townGameplayLoop';
import type { WorldZone } from './world';

// ---------------------------------------------------------------------------
// 1. Storage Constants & Public Types
// ---------------------------------------------------------------------------

export const DAILY_QUESTS_STORAGE_KEY = 'dongdong_daily_quests_v1';
export const DAILY_QUEST_COUNT = 4;
export const DAILY_GRAND_CHEST_REWARD = 60;

const PHOTO_ALBUM_STORAGE_KEY = 'dongdong_photo_album_v1';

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
  | 'photoAlbum';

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
  readonly grandChestClaimed: boolean;
  readonly readyToClaimCount: number;
  readonly claimedCount: number;
  readonly allQuestsClaimed: boolean;
  readonly grandChestClaimable: boolean;
  readonly grandChestReward: number;
}

export interface ClaimDailyQuestResult {
  readonly ok: boolean;
  readonly reason?: 'not_found' | 'not_completed' | 'already_claimed';
  readonly quest?: DailyQuestDef;
  readonly coinsEarned: number;
  readonly coinsTotal: number;
  readonly board: DailyQuestBoardState;
}

export interface ClaimDailyGrandChestResult {
  readonly ok: boolean;
  readonly reason?: 'incomplete_quests' | 'already_claimed';
  readonly coinsEarned: number;
  readonly coinsTotal: number;
  readonly board: DailyQuestBoardState;
}

interface StoredDailyQuestRecord {
  date: string;
  questIds: string[];
  baseline: DailyQuestBaseline;
  claimedIds: string[];
  grandChestClaimed: boolean;
}

// ---------------------------------------------------------------------------
// 2. 8-Bounty Pool (4 Deterministically Selected Each Calendar Day)
// ---------------------------------------------------------------------------

export const DAILY_QUEST_POOL: readonly DailyQuestDef[] = [
  {
    id: 'bounty_fishing',
    metric: 'fishCaught',
    emoji: '🎣',
    title: '绒溪湖畔鲜鱼悬赏',
    desc: '前往绒溪鱼塘挥竿垂钓，成功钓起 1 条像素小鱼交差。',
    requester: '老渔夫阿水',
    requesterEmoji: '🦦',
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
    emoji: '🌾',
    title: '田园晨露丰收令',
    desc: '在像素农场照料菜地并采收 2 份成熟作物，装满丰收木篮。',
    requester: '稻草人管家',
    requesterEmoji: '🧑‍🌾',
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
    emoji: '🐾',
    title: '暖心萌宠贴贴委托',
    desc: '陪伴你的同行小伙伴，温柔梳毛或投喂美味小零食 1 次。',
    requester: '萌宠护理师',
    requesterEmoji: '🐶',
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
    emoji: '🍳',
    title: '铜锅暖炉今日特供',
    desc: '走进像素厨房点燃暖炉，亲手烹饪出 1 道香气四溢的料理。',
    requester: '狐狸拉面主厨',
    requesterEmoji: '🦊',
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
    emoji: '♨️',
    title: '樱花汤泉舒心小憩',
    desc: '漫步前往露天樱花温泉泡汤放松 1 次，洗去整日疲惫。',
    requester: '汤泉鸭掌柜',
    requesterEmoji: '🦆',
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
    emoji: '🏮',
    title: '风语酒馆欧气扭蛋',
    desc: '去热闹的福瑞夜市「风语酒馆」逛一逛，在酒馆角落转动幸运扭蛋机 1 次碰碰好运。',
    requester: '酒馆扭蛋掌柜·叮当',
    requesterEmoji: '🦝',
    target: 1,
    rewardCoins: 30,
    jumpZone: 'market',
    jumpLabel: '风语酒馆扭蛋机',
    openAction: 'gacha',
    accentColor: '#9333ea',
    sealColor: '#7e22ce',
  },
  {
    id: 'bounty_flower',
    metric: 'flowerDiscoveries',
    emoji: '🌺',
    title: '阳光花房育种手记',
    desc: '在阳光花房培育解锁 1 种新花卉，或采摘制作 1 束鲜花束。',
    requester: '温室花艺师',
    requesterEmoji: '🐰',
    target: 1,
    rewardCoins: 25,
    jumpZone: 'sunroom',
    jumpLabel: '阳光花房',
    openAction: 'flower',
    accentColor: '#059669',
    sealColor: '#047857',
  },
  {
    id: 'bounty_photo',
    metric: 'photoAlbum',
    emoji: '📸',
    title: '小镇时光明信片',
    desc: '打开像素照相馆，为今天的冒险定格并收藏 1 张纪念照。',
    requester: '游历摄影师',
    requesterEmoji: '🐱',
    target: 1,
    rewardCoins: 20,
    jumpZone: 'yard',
    jumpLabel: '像素照相馆',
    openAction: 'photo',
    accentColor: '#d97706',
    sealColor: '#b45309',
  },
] as const;

const DAILY_QUEST_MAP: Readonly<Record<string, DailyQuestDef>> =
  Object.fromEntries(DAILY_QUEST_POOL.map((q) => [q.id, q]));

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

    let latestCreatedAt = 0;
    let todayPhotoCount = 0;
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const createdAt = toSafeNonNegInt(
        (item as { createdAt?: unknown }).createdAt,
        0
      );
      if (createdAt > latestCreatedAt) {
        latestCreatedAt = createdAt;
      }
      if (createdAt > 0 && getTodayDateKey(new Date(createdAt)) === todayKey) {
        todayPhotoCount += 1;
      }
    }

    return {
      count: parsed.length,
      latestCreatedAt,
      todayPhotoCount,
    };
  } catch {
    return { count: 0, latestCreatedAt: 0, todayPhotoCount: 0 };
  }
}

function readLiveCounters(todayKey: string): {
  baseline: DailyQuestBaseline;
  todayBrushedAlready: boolean;
  todayPhotoCount: number;
} {
  const townMeta = loadTownMeta();
  const farmSave = loadFarmSave();
  const petBond = loadPetBondState();
  const cooking = loadCookingState();
  const garden = loadFlowerGarden();
  const photo = readPhotoAlbumSnapshot(todayKey);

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
    toSafeNonNegInt(petBond.feedsCount, 0);
  const cookedDishes = toSafeNonNegInt(cooking.totalCooked, 0);
  const hotSpringSoaks = toSafeNonNegInt(townMeta.hotSpringSoaks, 0);
  const gachaSpins = toSafeNonNegInt(townMeta.gachaSpins, 0);
  const flowerDiscoveries = garden.discovered.length;
  const flowerBouquets = toSafeNonNegInt(garden.bouquetsCrafted, 0);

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
    },
    todayBrushedAlready: petBond.lastFreeBrushDate === todayKey,
    todayPhotoCount: photo.todayPhotoCount,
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
 * Deterministically picks 4 unique bounty IDs for the given `YYYY-MM-DD` date.
 */
export function pickDailyQuestIdsForDate(dateKey: string): string[] {
  const rng = createSeededRng(hashDateKey(`dongdong_bounty_${dateKey}`));
  const poolIds = DAILY_QUEST_POOL.map((q) => q.id);

  // Fisher-Yates shuffle driven by seeded PRNG
  for (let i = poolIds.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = poolIds[i];
    poolIds[i] = poolIds[j];
    poolIds[j] = tmp;
  }

  return poolIds.slice(0, DAILY_QUEST_COUNT);
}

// ---------------------------------------------------------------------------
// 4. Persistence & Sanitization
// ---------------------------------------------------------------------------

function createFreshDailyRecord(todayKey: string): StoredDailyQuestRecord {
  const { baseline, todayBrushedAlready, todayPhotoCount } =
    readLiveCounters(todayKey);

  // Credit actions already completed earlier today before the board was opened
  const adjustedBaseline: DailyQuestBaseline = {
    ...baseline,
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
    grandChestClaimed: false,
  };
}

function sanitizeBaseline(
  raw: unknown,
  fallback: DailyQuestBaseline
): DailyQuestBaseline {
  if (!raw || typeof raw !== 'object') return fallback;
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
  };
}

function saveDailyRecord(record: StoredDailyQuestRecord): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      DAILY_QUESTS_STORAGE_KEY,
      JSON.stringify(record)
    );
  } catch {
    // Gracefully ignore storage quota / private-browsing failures.
  }
}

function loadOrCreateTodayRecord(todayKey: string): StoredDailyQuestRecord {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createFreshDailyRecord(todayKey);
    }
    const raw = window.localStorage.getItem(DAILY_QUESTS_STORAGE_KEY);
    if (!raw) {
      const fresh = createFreshDailyRecord(todayKey);
      saveDailyRecord(fresh);
      return fresh;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      const fresh = createFreshDailyRecord(todayKey);
      saveDailyRecord(fresh);
      return fresh;
    }

    const obj = parsed as Record<string, unknown>;
    if (obj.date !== todayKey) {
      const fresh = createFreshDailyRecord(todayKey);
      saveDailyRecord(fresh);
      return fresh;
    }

    const deterministicIds = pickDailyQuestIdsForDate(todayKey);
    const validQuestIds = Array.isArray(obj.questIds)
      ? Array.from(
          new Set(
            obj.questIds.filter(
              (id): id is string =>
                typeof id === 'string' && Boolean(DAILY_QUEST_MAP[id])
            )
          )
        )
      : [];
    const questIds =
      validQuestIds.length === DAILY_QUEST_COUNT
        ? validQuestIds
        : deterministicIds;

    const liveFallback = readLiveCounters(todayKey).baseline;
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

    const grandChestClaimed =
      Boolean(obj.grandChestClaimed) &&
      claimedIds.length >= DAILY_QUEST_COUNT;

    return {
      date: todayKey,
      questIds,
      baseline,
      claimedIds,
      grandChestClaimed,
    };
  } catch {
    const fresh = createFreshDailyRecord(todayKey);
    saveDailyRecord(fresh);
    return fresh;
  }
}

// ---------------------------------------------------------------------------
// 5. Progress Calculation & Public API
// ---------------------------------------------------------------------------

function computeQuestDelta(
  def: DailyQuestDef,
  baseline: DailyQuestBaseline,
  live: DailyQuestBaseline
): number {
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
      const discoveryDelta = Math.max(
        0,
        live.flowerDiscoveries - baseline.flowerDiscoveries
      );
      const bouquetDelta = Math.max(
        0,
        live.flowerBouquets - baseline.flowerBouquets
      );
      return discoveryDelta + bouquetDelta;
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
  }
}

function buildBoardState(
  record: StoredDailyQuestRecord,
  live: DailyQuestBaseline
): DailyQuestBoardState {
  const claimedSet = new Set(record.claimedIds);
  const rewardMult = getActiveFriendPerks().dailyQuestRewardMult;

  const quests: DailyQuestStatus[] = record.questIds
    .map((id) => DAILY_QUEST_MAP[id])
    .filter((def): def is DailyQuestDef => Boolean(def))
    .map((baseDef) => {
      const def: DailyQuestDef =
        rewardMult > 1
          ? { ...baseDef, rewardCoins: Math.round(baseDef.rewardCoins * rewardMult) }
          : baseDef;
      const claimed = claimedSet.has(def.id);
      const rawDelta = computeQuestDelta(def, record.baseline, live);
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

  return {
    date: record.date,
    quests,
    claimedIds: [...record.claimedIds],
    grandChestClaimed: record.grandChestClaimed,
    readyToClaimCount,
    claimedCount,
    allQuestsClaimed,
    grandChestClaimable,
    grandChestReward: Math.round(DAILY_GRAND_CHEST_REWARD * rewardMult),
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
  const record = loadOrCreateTodayRecord(todayKey);
  const { baseline: live } = readLiveCounters(todayKey);
  return buildBoardState(record, live);
}

/**
 * Claims an individual completed daily bounty and deposits its Honey Coins
 * (`+20` to `+30 🍯`) into the unified Town Wallet via `addTownHoneyCoins()`.
 */
export function claimDailyQuest(
  questId: string,
  now: Date = new Date()
): ClaimDailyQuestResult {
  const todayKey = getTodayDateKey(now);
  const record = loadOrCreateTodayRecord(todayKey);
  const { baseline: live } = readLiveCounters(todayKey);
  const currentBoard = buildBoardState(record, live);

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

  const nextRecord: StoredDailyQuestRecord = {
    ...record,
    claimedIds: [...record.claimedIds, targetQuest.id],
  };
  saveDailyRecord(nextRecord);

  const baseReward = DAILY_QUEST_MAP[targetQuest.id]?.rewardCoins ?? targetQuest.def.rewardCoins;
  const coinsEarned = Math.round(
    baseReward * getActiveFriendPerks().dailyQuestRewardMult
  );
  const coinsTotal = addTownHoneyCoins(coinsEarned);
  const nextBoard = buildBoardState(nextRecord, live);

  return {
    ok: true,
    quest: targetQuest.def,
    coinsEarned,
    coinsTotal,
    board: nextBoard,
  };
}

/**
 * Claims the Daily Grand Slam Chest (`👑 今日全勤大满贯宝箱`, `+60 🍯`)
 * once all 4 daily bounties have been claimed for today.
 */
export function claimDailyGrandChest(
  now: Date = new Date()
): ClaimDailyGrandChestResult {
  const todayKey = getTodayDateKey(now);
  const record = loadOrCreateTodayRecord(todayKey);
  const { baseline: live } = readLiveCounters(todayKey);
  const currentBoard = buildBoardState(record, live);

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

  const nextRecord: StoredDailyQuestRecord = {
    ...record,
    grandChestClaimed: true,
  };
  saveDailyRecord(nextRecord);

  const coinsEarned = Math.round(
    DAILY_GRAND_CHEST_REWARD * getActiveFriendPerks().dailyQuestRewardMult
  );
  const coinsTotal = addTownHoneyCoins(coinsEarned);
  const nextBoard = buildBoardState(nextRecord, live);

  return {
    ok: true,
    coinsEarned,
    coinsTotal,
    board: nextBoard,
  };
}

/**
 * Returns the total number of rewards ready to claim right now
 * (completed unclaimed bounties + Grand Chest if eligible),
 * ideal for subtle HUD badge indicators.
 */
export function getDailyQuestReadyCount(now: Date = new Date()): number {
  return loadDailyQuestBoard(now).readyToClaimCount;
}
