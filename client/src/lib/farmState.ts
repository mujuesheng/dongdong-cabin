/**
 * Persistent 6-plot Pixel Farm state & Auto-Sprinkler engine for 《东东的小屋》.
 *
 * Persists farm plots, selected replant seed, sprinkler upgrade, and harvest
 * tally in `localStorage` under `dongdong_farm_v1`, while syncing all seed
 * purchases, crop sales, and sprinkler upgrades with the unified Town Honey
 * Coin wallet (`townEconomy.ts`).
 */

import {
  FARM_CROPS,
  type FarmCropDef,
  getFarmCropById,
  getTownHoneyCoins,
  isValidCalendarDateKey,
  loadTownMeta,
  saveTownMeta,
  tryAddTownHoneyCoins,
} from './townEconomy';
import {
  addFreshCropStock,
  getActiveFriendPerks,
  getFreshCropStock,
  loadGameplayLoopState,
  recordDailyLoopPillar,
} from './townGameplayLoop';
import { getPetBondBonus } from './petBonding';
import { loadTownSeason } from './townSeason';

function getFarmYieldMultiplier(): number {
  const friendMult = getActiveFriendPerks().farmYieldMult;
  const fountainMult = loadGameplayLoopState().builtProjects.includes('golden_fountain') ? 1.1 : 1;
  return friendMult * fountainMult;
}

export const FARM_STORAGE_KEY = 'dongdong_farm_v1';
export const FARM_PLOT_COUNT = 6;
export const SPRINKLER_COST = 45;
export const SPRINKLER_INTERVAL_MS = 30 * 1000;
/**
 * 作物按 `growthSteps` (2/3/4) 差异化真实生长周期（2 个可见成长阶段 0->1->2）：
 * - 快熟作物 (`growthSteps: 2`, 甜草莓/胡萝卜)：每阶段 2h -> 4h 成熟（洒水器约 2h40m）
 * - 中速作物 (`growthSteps: 3`, 向日葵/月光蓝莓)：每阶段 3h -> 6h 成熟（洒水器 4h）
 * - 过夜高利作物 (`growthSteps: 4`, 金南瓜/彩虹萝卜)：每阶段 4h -> 8h 成熟（洒水器约 5h20m）
 */
export const FARM_STAGE_DURATION_MS = 2 * 60 * 60 * 1000;
export const FARM_BATCH_DURATION_MS = FARM_STAGE_DURATION_MS * 2;
export const FARM_STAGE_FAST_DURATION_MS = Math.round(FARM_STAGE_DURATION_MS / 1.5);
/** 手动给未成熟菜地浇水每次可加速 30 分钟（每阶段限 1 次，防止连点刷钱） */
export const MANUAL_WATER_BOOST_MS = 30 * 60 * 1000;
/** 离线最长补算 72 小时（约 9 批完整收成） */
export const AUTO_FARM_MAX_OFFLINE_MS = 72 * 60 * 60 * 1000;
export const DEFAULT_STARTER_CROP_ID = 'sweet_strawberry';

export type FarmStage = 0 | 1 | 2;
export type CropId = string;

export interface FarmPlotState {
  cropId: string;
  stage: FarmStage;
  wateredAt: number;
  /** 记录本阶段是否已经手动浇水加速过（避免无限点击跳过 8 小时成长周期） */
  manualBoostedStage?: number;
  /** 记录本茬作物是否曾被手动浇水滋润（成熟收获时提升星辉品质概率） */
  wasWatered?: boolean;
  /** Actual Honey Coins paid to plant this seedling (0 for default/free starter seeds). */
  paidSeedCost?: number;
}

export interface FarmSaveState {
  plots: FarmPlotState[];
  selectedSeedId: string;
  hasSprinkler: boolean;
  totalHarvested: number;
  lastSprinklerTickAt?: number;
  /** 一键全自动托管开关：自动浇水、收获、售卖与补种（支持跨场景与离线躺赚） */
  autoManaged: boolean;
  /** 托管累计净赚蜜罐币 */
  autoEarnedCoins: number;
  /** 托管累计自动收获次数 */
  autoHarvestedCount: number;
  /** 上次托管结算时间戳 */
  lastAutoTickAt?: number;
  /** 最近一次实际收获作物的本地日期 (`YYYY-MM-DD`) */
  dailyHarvestDate?: string;
  /** `dailyHarvestDate` 当日累计实际收获作物块数 */
  dailyHarvestCount?: number;
}

export type FarmState = FarmSaveState;

export interface AutoFarmEvent {
  type: 'watered' | 'harvested';
  plotIndex: number;
  crop: FarmCropDef;
  replantedCrop?: FarmCropDef;
  coinsEarned: number;
  seedCostSpent: number;
  netCoins: number;
}

export interface AutoFarmTickResult {
  state: FarmSaveState;
  ticked: boolean;
  stepsRun: number;
  wateredCount: number;
  harvestedCount: number;
  netCoinsDelta: number;
  coinsTotal: number;
  offlineSettled: boolean;
  freshCropsAdded?: number;
  events: AutoFarmEvent[];
}

export interface BuySprinklerResult {
  ok: boolean;
  alreadyOwned: boolean;
  insufficientCoins: boolean;
  cost: number;
  coinsLeft: number;
  state: FarmSaveState;
}

export interface FarmPlotInteractResult {
  action: 'watered' | 'boosted' | 'already_watered' | 'harvested' | 'invalid';
  plotIndex: number;
  state: FarmSaveState;
  plot: FarmPlotState;
  crop: FarmCropDef;
  harvestedCrop?: FarmCropDef;
  replantedCrop?: FarmCropDef;
  usedFreeStarter?: boolean;
  remainingToMatureMs?: number;
  coinsEarned: number;
  seedCostSpent: number;
  netCoins: number;
  coinsTotal: number;
  isStarQuality?: boolean;
  freshCropsAdded?: number;
}

export interface BatchHarvestFarmResult {
  ok: boolean;
  harvestedCount: number;
  starCount: number;
  totalCoins: number;
  seedCostSpent: number;
  netCoins: number;
  freshCropsAdded: number;
  state: FarmState;
  message: string;
}

export interface BatchPlantFarmResult {
  ok: boolean;
  plantedCount: number;
  totalCost: number;
  /** Honey Coins refunded from overwritten paid Stage-0 seedlings. */
  refundedCoins?: number;
  /** Net Honey Coin delta spent (>0 spent, <0 net refunded to wallet). */
  netCost?: number;
  state: FarmState;
  message: string;
}

export interface BatchWaterFarmResult {
  ok: boolean;
  wateredCount: number;
  state: FarmState;
  message: string;
}

export interface SprinklerTickResult {
  state: FarmSaveState;
  ticked: boolean;
  plotIndex?: number;
  plot?: FarmPlotState;
  crop?: FarmCropDef;
}

const CROP_ID_ALIASES: Readonly<Record<string, string>> = {
  strawberry: 'sweet_strawberry',
  carrot: 'crunchy_carrot',
  pumpkin: 'golden_pumpkin',
  blueberry: 'moon_blueberry',
  radish: 'rainbow_radish',
};

const DEFAULT_PLOT_LAYOUT: ReadonlyArray<{ cropId: string; stage: FarmStage }> = [
  { cropId: 'sweet_strawberry', stage: 2 },
  { cropId: 'sunflower', stage: 1 },
  { cropId: 'crunchy_carrot', stage: 2 },
  { cropId: 'sweet_strawberry', stage: 0 },
  { cropId: 'sunflower', stage: 1 },
  { cropId: 'crunchy_carrot', stage: 2 },
];

function toSafeTimestamp(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function toSafeStage(value: unknown, fallback: FarmStage = 0): FarmStage {
  if (value === 0 || value === 1 || value === 2) return value;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const clamped = Math.max(0, Math.min(2, Math.floor(value)));
    return clamped as FarmStage;
  }
  return fallback;
}

function getFarmLocalDateKey(nowMs: number = Date.now()): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const d = new Date(safeMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function advanceDailyHarvestFields(
  cur: FarmSaveState,
  harvestedCount: number,
  nowMs: number = Date.now()
): { dailyHarvestDate?: string; dailyHarvestCount?: number } {
  if (harvestedCount <= 0) {
    return {
      ...(cur.dailyHarvestDate ? { dailyHarvestDate: cur.dailyHarvestDate } : {}),
      ...(cur.dailyHarvestCount !== undefined ? { dailyHarvestCount: cur.dailyHarvestCount } : {}),
    };
  }
  const todayKey = getFarmLocalDateKey(nowMs);
  const prevCount = cur.dailyHarvestDate === todayKey ? (cur.dailyHarvestCount ?? 0) : 0;
  return {
    dailyHarvestDate: todayKey,
    dailyHarvestCount: prevCount + harvestedCount,
  };
}

/**
 * Normalizes a crop ID (including friendly short aliases such as `'strawberry'`)
 * into a canonical `FARM_CROPS` ID. Falls back to `'sweet_strawberry'`.
 */
export function normalizeFarmCropId(cropId?: string | null): string {
  if (typeof cropId === 'string' && cropId.trim().length > 0) {
    const trimmed = cropId.trim();
    const canonical = Object.prototype.hasOwnProperty.call(CROP_ID_ALIASES, trimmed)
      ? CROP_ID_ALIASES[trimmed]
      : trimmed;
    if (getFarmCropById(canonical)) {
      return canonical;
    }
  }
  return FARM_CROPS[0]?.id ?? DEFAULT_STARTER_CROP_ID;
}

/**
 * Resolves a crop ID into its strongly-typed `FarmCropDef`, falling back to
 * the starter crop (`甜草莓`) if unrecognized.
 */
export function resolveFarmCrop(cropId?: string | null): FarmCropDef {
  const canonicalId = normalizeFarmCropId(cropId);
  return getFarmCropById(canonicalId) ?? FARM_CROPS[0];
}

export function createDefaultFarmSave(): FarmSaveState {
  return {
    plots: DEFAULT_PLOT_LAYOUT.map((entry) => ({
      cropId: entry.cropId,
      stage: entry.stage,
      wateredAt: 0,
      paidSeedCost: 0,
    })),
    selectedSeedId: DEFAULT_STARTER_CROP_ID,
    hasSprinkler: false,
    totalHarvested: 0,
    autoManaged: false,
    autoEarnedCoins: 0,
    autoHarvestedCount: 0,
  };
}

function sanitizeFarmSave(raw: unknown): FarmSaveState {
  const fallback = createDefaultFarmSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;

  const obj = raw as Record<string, unknown>;
  const rawPlots = Array.isArray(obj.plots) ? obj.plots : [];

  const plots: FarmPlotState[] = Array.from({ length: FARM_PLOT_COUNT }, (_, idx) => {
    const item = rawPlots[idx];
    const defaultPlot = fallback.plots[idx];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ...defaultPlot };
    }
    const plotObj = item as Record<string, unknown>;
    const stage = toSafeStage(plotObj.stage, defaultPlot.stage);
    const rawWateredAt = toSafeTimestamp(plotObj.wateredAt, 0);
    const sanitizedPlot: FarmPlotState = {
      cropId: normalizeFarmCropId(typeof plotObj.cropId === 'string' ? plotObj.cropId : defaultPlot.cropId),
      stage,
      wateredAt: stage < 2 && rawWateredAt === 0 ? Date.now() : rawWateredAt,
    };
    if (typeof plotObj.manualBoostedStage === 'number' && Number.isFinite(plotObj.manualBoostedStage)) {
      sanitizedPlot.manualBoostedStage = Math.floor(plotObj.manualBoostedStage);
    }
    if (plotObj.wasWatered === true) {
      sanitizedPlot.wasWatered = true;
    }
    if (typeof plotObj.paidSeedCost === 'number' && Number.isFinite(plotObj.paidSeedCost)) {
      sanitizedPlot.paidSeedCost = Math.max(0, Math.floor(plotObj.paidSeedCost));
    }
    return sanitizedPlot;
  });

  const selectedSeedId = normalizeFarmCropId(
    typeof obj.selectedSeedId === 'string' ? obj.selectedSeedId : fallback.selectedSeedId
  );
  const hasSprinkler =
    Object.prototype.hasOwnProperty.call(obj, 'hasSprinkler') && obj.hasSprinkler === true;
  const totalHarvested = toSafeTimestamp(obj.totalHarvested, 0);
  const autoManaged =
    Object.prototype.hasOwnProperty.call(obj, 'autoManaged') && obj.autoManaged === true;
  const autoEarnedCoins = toSafeTimestamp(obj.autoEarnedCoins, 0);
  const autoHarvestedCount = toSafeTimestamp(obj.autoHarvestedCount, 0);

  const sanitized: FarmSaveState = {
    plots,
    selectedSeedId,
    hasSprinkler,
    totalHarvested,
    autoManaged,
    autoEarnedCoins,
    autoHarvestedCount,
  };

  if (typeof obj.lastSprinklerTickAt === 'number' && Number.isFinite(obj.lastSprinklerTickAt)) {
    sanitized.lastSprinklerTickAt = Math.max(0, Math.floor(obj.lastSprinklerTickAt));
  }
  if (typeof obj.lastAutoTickAt === 'number' && Number.isFinite(obj.lastAutoTickAt)) {
    sanitized.lastAutoTickAt = Math.max(0, Math.floor(obj.lastAutoTickAt));
  }
  if (isValidCalendarDateKey(obj.dailyHarvestDate)) {
    sanitized.dailyHarvestDate = obj.dailyHarvestDate;
  }
  if (typeof obj.dailyHarvestCount === 'number' && Number.isFinite(obj.dailyHarvestCount)) {
    sanitized.dailyHarvestCount = Math.max(0, Math.floor(obj.dailyHarvestCount));
  }

  return sanitized;
}

/**
 * Returns the persisted number of farm crops actually harvested on the local calendar date of `nowMs`.
 */
export function getTodayFarmHarvestCount(nowMs: number = Date.now()): number {
  const state = loadFarmSave();
  const todayKey = getFarmLocalDateKey(nowMs);
  if (state.dailyHarvestDate !== todayKey) return 0;
  return typeof state.dailyHarvestCount === 'number' && Number.isFinite(state.dailyHarvestCount)
    ? Math.max(0, Math.floor(state.dailyHarvestCount))
    : 0;
}

/**
 * Loads the persistent 6-plot Pixel Farm state from `localStorage` (`dongdong_farm_v1`).
 */
export function loadFarmSave(): FarmSaveState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultFarmSave();
    }
    const raw = window.localStorage.getItem(FARM_STORAGE_KEY);
    if (!raw) {
      return createDefaultFarmSave();
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeFarmSave(parsed);
  } catch {
    return createDefaultFarmSave();
  }
}

/**
 * Sanitizes and attempts to persist the Pixel Farm state to `localStorage` (`dongdong_farm_v1`).
 * Returns `{ ok: false, state: sanitized }` if `localStorage` is unavailable or `setItem` throws.
 */
export function trySaveFarmSave(st: FarmSaveState): { ok: boolean; state: FarmSaveState } {
  const sanitized = sanitizeFarmSave(st);
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, state: sanitized };
    }
    window.localStorage.setItem(FARM_STORAGE_KEY, JSON.stringify(sanitized));
    return { ok: true, state: sanitized };
  } catch {
    return { ok: false, state: sanitized };
  }
}

/**
 * Sanitizes and persists the Pixel Farm state to `localStorage` (`dongdong_farm_v1`).
 */
export function saveFarmSave(st: FarmSaveState): FarmSaveState {
  return trySaveFarmSave(st).state;
}

/**
 * Selects which crop seed will be automatically replanted after future harvests.
 */
export function selectFarmSeed(cropId: string): FarmSaveState {
  const current = loadFarmSave();
  const next: FarmSaveState = {
    ...current,
    selectedSeedId: normalizeFarmCropId(cropId),
  };
  return saveFarmSave(next);
}

/**
 * Purchases the permanent Auto-Sprinkler upgrade for `SPRINKLER_COST` (45) Honey Coins.
 */
export function buyAutoSprinkler(): BuySprinklerResult {
  const current = loadFarmSave();
  const currentCoins = getTownHoneyCoins();

  if (current.hasSprinkler) {
    return {
      ok: true,
      alreadyOwned: true,
      insufficientCoins: false,
      cost: 0,
      coinsLeft: currentCoins,
      state: current,
    };
  }

  if (currentCoins < SPRINKLER_COST) {
    return {
      ok: false,
      alreadyOwned: false,
      insufficientCoins: true,
      cost: SPRINKLER_COST,
      coinsLeft: currentCoins,
      state: current,
    };
  }

  const saveRes = trySaveFarmSave({
    ...current,
    hasSprinkler: true,
    lastSprinklerTickAt: Date.now(),
  });
  if (!saveRes.ok) {
    return {
      ok: false,
      alreadyOwned: false,
      insufficientCoins: false,
      cost: SPRINKLER_COST,
      coinsLeft: currentCoins,
      state: current,
    };
  }
  const spendRes = tryAddTownHoneyCoins(-SPRINKLER_COST);
  if (!spendRes.ok) {
    trySaveFarmSave(current);
    return {
      ok: false,
      alreadyOwned: false,
      insufficientCoins: false,
      cost: SPRINKLER_COST,
      coinsLeft: spendRes.coins,
      state: current,
    };
  }
  const coinsLeft = spendRes.coins;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('dongdong:achievement-check'));
  }

  return {
    ok: true,
    alreadyOwned: false,
    insufficientCoins: false,
    cost: SPRINKLER_COST,
    coinsLeft,
    state: saveRes.state,
  };
}

/**
 * Returns the per-stage growth duration scaled by `crop.growthSteps / 2`:
 * - `growthSteps: 2` -> `2h/stage` (`4h` full batch; `~2h40m` with sprinkler 1.5x)
 * - `growthSteps: 3` -> `3h/stage` (`6h` full batch; `4h` with sprinkler 1.5x)
 * - `growthSteps: 4` -> `4h/stage` (`8h` full batch; `~5h20m` with sprinkler 1.5x)
 */
export function getFarmStageDurationMs(
  hasSprinkler: boolean,
  cropIdOrCrop?: string | FarmCropDef
): number {
  const baseStageMs = hasSprinkler ? FARM_STAGE_FAST_DURATION_MS : FARM_STAGE_DURATION_MS;
  if (!cropIdOrCrop) return baseStageMs;
  const crop = typeof cropIdOrCrop === 'string' ? resolveFarmCrop(cropIdOrCrop) : cropIdOrCrop;
  const steps = Math.max(2, Math.floor(crop.growthSteps || 2));
  return Math.round(baseStageMs * (steps / 2));
}

/**
 * Returns the full batch maturation duration (2 visible stages) for a specific crop.
 */
export function getCropBatchDurationMs(
  cropIdOrCrop: string | FarmCropDef,
  hasSprinkler: boolean
): number {
  return getFarmStageDurationMs(hasSprinkler, cropIdOrCrop) * 2;
}

/**
 * Computes remaining milliseconds until a specific plot reaches maturity (`stage === 2`).
 */
export function getPlotRemainingMs(
  plot: FarmPlotState,
  hasSprinkler: boolean,
  nowMs: number = Date.now()
): number {
  const safeStage =
    typeof plot.stage === 'number' && Number.isFinite(plot.stage)
      ? Math.max(0, Math.floor(plot.stage))
      : 0;
  if (safeStage >= 2) return 0;
  const safeNowMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const stageMs = getFarmStageDurationMs(hasSprinkler, plot.cropId);
  const startedAt =
    typeof plot.wateredAt === 'number' &&
    Number.isFinite(plot.wateredAt) &&
    plot.wateredAt > 0
      ? plot.wateredAt
      : safeNowMs;
  const elapsedInStage = Math.max(0, safeNowMs - startedAt);
  const remainingThisStage = Math.max(0, stageMs - elapsedInStage);
  const futureStages = Math.max(0, 1 - safeStage);
  return remainingThisStage + futureStages * stageMs;
}

export function formatDurationZh(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 60_000) return '不到 1 分钟';
  const safe = Math.max(0, Math.floor(ms));
  if (safe <= 60_000) return '不到 1 分钟';
  const totalMins = Math.ceil(safe / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours <= 0) return `${mins}分`;
  if (mins === 0) return `${hours}小时`;
  return `${hours}小时${mins}分`;
}

export interface FarmGrowthSummary {
  readyCount: number;
  earliestMatureMs: number;
  shortLabel: string;
}

export function getFarmGrowthSummary(
  state: FarmSaveState,
  nowMs: number = Date.now()
): FarmGrowthSummary {
  let readyCount = 0;
  let earliest = Number.POSITIVE_INFINITY;
  for (const plot of state.plots) {
    if (plot.stage >= 2) {
      readyCount += 1;
      earliest = 0;
    } else {
      const rem = getPlotRemainingMs(plot, state.hasSprinkler, nowMs);
      if (rem < earliest) earliest = rem;
    }
  }
  const safeEarliest = Number.isFinite(earliest) ? earliest : 0;
  const shortLabel =
    readyCount > 0
      ?` ${readyCount}块已成熟`
      : `~ ${formatDurationZh(safeEarliest)}后熟`;
  return { readyCount, earliestMatureMs: safeEarliest, shortLabel };
}

type AlmanacSeasonKey = 'spring' | 'summer' | 'autumn' | 'winter';

const CROP_SEASON_BONUSES: Readonly<
  Record<string, Readonly<Partial<Record<AlmanacSeasonKey, string>>>>
> = {
  sweet_strawberry: {
    spring: '当季加成 · 春日鲜甜 (+8%星辉)',
    summer: '当季加成 · 盛夏蜜果 (+8%星辉)',
  },
  crunchy_carrot: {
    spring: '当季加成 · 春泥脆嫩 (+8%星辉)',
    autumn: '当季加成 · 秋实甘脆 (+8%星辉)',
  },
  sunflower: {
    summer: '当季加成 · 仲夏盛阳 (+8%星辉)',
  },
  golden_pumpkin: {
    autumn: '当季加成 · 金秋丰收 (+8%星辉)',
  },
  moon_blueberry: {
    winter: '当季加成 · 初雪星辉 (+8%星辉)',
  },
  rainbow_radish: {
    winter: '当季加成 · 冬霜灵根 (+8%星辉)',
  },
};

function normalizeAlmanacSeasonKey(season?: string): AlmanacSeasonKey | null {
  if (typeof season !== 'string') return null;
  const trimmed = season.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed === 'spring' || trimmed.includes('春')) return 'spring';
  if (trimmed === 'summer' || trimmed.includes('夏')) return 'summer';
  if (trimmed === 'autumn' || trimmed === 'fall' || trimmed.includes('秋')) return 'autumn';
  if (trimmed === 'winter' || trimmed.includes('冬')) return 'winter';
  return null;
}

function isCropInSeason(cropId: string, season?: string): boolean {
  const canonicalId = normalizeFarmCropId(cropId);
  const seasonKey = normalizeAlmanacSeasonKey(season ?? loadTownSeason());
  if (!seasonKey) return false;
  return Boolean(CROP_SEASON_BONUSES[canonicalId]?.[seasonKey]);
}

function getLingxunStarCropBoost(): number {
  try {
    const lingxun = getActiveFriendPerks().details.find(
      (d) => d.perk.friendId === 'lingxun'
    );
    if (!lingxun) return 0;
    return lingxun.tier === 2 ? 0.35 : lingxun.tier === 1 ? 0.15 : 0;
  } catch {
    return 0;
  }
}

function dispatchFarmAchievementCheck(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } catch {
      // ignore post-write event dispatch errors
    }
  }
}

function rollStarQualityCrop(plot: FarmPlotState, hasSprinkler: boolean): boolean {
  const watered = Boolean(plot.wasWatered || plot.manualBoostedStage !== undefined);
  const inSeason = isCropInSeason(plot.cropId);
  let petLuck = 0;
  try {
    petLuck = Math.max(0, getPetBondBonus().bonusPercent / 100);
  } catch {
    petLuck = 0;
  }
  const lingxunBoost = getLingxunStarCropBoost();
  const starChance = Math.min(
    0.95,
    0.2 +
      (watered || hasSprinkler ? 0.12 : 0) +
      (inSeason ? 0.08 : 0) +
      petLuck * 0.5 +
      lingxunBoost
  );
  return Math.random() < starChance;
}

/**
 * Interacts with one of the 6 Pixel Farm plots (`idx` in `0..5`):
 * - If `stage < 2`: first checks if real-time 4h/stage growth already advanced it;
 *   otherwise grants a cozy one-time manual watering boost (-30 min) per stage so
 *   players stay engaged without bypassing the 8-hour batch cycle!
 * - If `stage === 2`: harvests the mature crop for `crop.sellCoins` Honey Coins via
 *   `recordFarmHarvest(crop.id)`, then automatically replants `selectedSeedId` at `stage 0`.
 */
export function interactFarmPlot(idx: number): FarmPlotInteractResult {
  // First settle any elapsed real-time growth so mature crops are harvestable right away
  const synced = tickFarmGrowthOnly(Date.now());
  const current = synced.state;
  const now = Date.now();

  if (!Number.isInteger(idx) || idx < 0 || idx >= FARM_PLOT_COUNT) {
    const fallbackPlot = current.plots[0];
    return {
      action: 'invalid',
      plotIndex: -1,
      state: current,
      plot: fallbackPlot,
      crop: resolveFarmCrop(fallbackPlot.cropId),
      coinsEarned: 0,
      seedCostSpent: 0,
      netCoins: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }

  const plot = current.plots[idx];
  const crop = resolveFarmCrop(plot.cropId);
  const stageMs = getFarmStageDurationMs(current.hasSprinkler, crop);

  // Unripe plot: allow one manual watering boost (-30 min) per growth stage
  if (plot.stage < 2) {
    const alreadyBoosted = plot.manualBoostedStage === plot.stage;
    if (alreadyBoosted) {
      const remMs = getPlotRemainingMs(plot, current.hasSprinkler, now);
      return {
        action: 'already_watered',
        plotIndex: idx,
        state: current,
        plot,
        crop,
        remainingToMatureMs: remMs,
        coinsEarned: 0,
        seedCostSpent: 0,
        netCoins: 0,
        coinsTotal: getTownHoneyCoins(),
      };
    }

    const baseStartedAt = plot.wateredAt > 0 ? plot.wateredAt : now;
    const boostedStartedAt = Math.max(0, baseStartedAt - MANUAL_WATER_BOOST_MS);
    const elapsed = now - boostedStartedAt;
    let nextStage: FarmStage = plot.stage;
    let nextWateredAt = boostedStartedAt;
    let nextManualBoost: number | undefined = plot.stage;
    let action: FarmPlotInteractResult['action'] = 'boosted';

    if (elapsed >= stageMs) {
      nextStage = (plot.stage + 1) as FarmStage;
      nextWateredAt = Math.min(now, boostedStartedAt + stageMs);
      nextManualBoost = undefined;
      action = 'watered';
    }

    const nextPlot: FarmPlotState = {
      cropId: crop.id,
      stage: nextStage,
      wateredAt: nextWateredAt,
      ...(nextManualBoost !== undefined ? { manualBoostedStage: nextManualBoost } : {}),
      ...(plot.paidSeedCost !== undefined ? { paidSeedCost: plot.paidSeedCost } : {}),
      wasWatered: true,
    };
    const nextPlots = current.plots.map((p, i) => (i === idx ? nextPlot : p));
    const saveRes = trySaveFarmSave({
      ...current,
      plots: nextPlots,
    });
    if (!saveRes.ok) {
      return {
        action: 'invalid',
        plotIndex: idx,
        state: current,
        plot,
        crop,
        coinsEarned: 0,
        seedCostSpent: 0,
        netCoins: 0,
        coinsTotal: getTownHoneyCoins(),
      };
    }
    recordDailyLoopPillar('flower');
    const nextState = saveRes.state;

    return {
      action,
      plotIndex: idx,
      state: nextState,
      plot: nextPlot,
      crop,
      remainingToMatureMs: getPlotRemainingMs(nextPlot, nextState.hasSprinkler, now),
      coinsEarned: 0,
      seedCostSpent: 0,
      netCoins: 0,
      coinsTotal: getTownHoneyCoins(),
    };
  }

  // Harvest mature crop (stage === 2) with 东东 bond perk, 庭院星辉喷泉 & ◆ 星辉品质 multipliers
  const yieldMult = getFarmYieldMultiplier();
  const baseCoins = Math.round(crop.sellCoins * yieldMult);
  const isStarQuality = rollStarQualityCrop(plot, current.hasSprinkler);
  const finalSellCoins = isStarQuality ? Math.round(baseCoins * 1.5) : baseCoins;
  const bonusCoins = Math.max(0, finalSellCoins - crop.sellCoins);
  const freshCropsPlanned = isStarQuality ? 2 : 1;

  // Predict post-harvest balance so we can persist the reset plot BEFORE granting coins/crops
  const coinsBefore = getTownHoneyCoins();
  const expectedHarvestCoins = crop.sellCoins + bonusCoins;
  const predictedCoinsAfterHarvest = coinsBefore + expectedHarvestCoins;

  // Auto-replant selected seed if affordable; otherwise plant free starter strawberry
  const desiredSeed = resolveFarmCrop(current.selectedSeedId);
  const starterCrop = resolveFarmCrop(DEFAULT_STARTER_CROP_ID);

  let replantedCrop: FarmCropDef;
  let seedCostSpent = 0;
  let usedFreeStarter = false;

  if (predictedCoinsAfterHarvest >= desiredSeed.seedCost) {
    replantedCrop = desiredSeed;
    seedCostSpent = desiredSeed.seedCost;
  } else {
    replantedCrop = starterCrop;
    seedCostSpent = 0;
    usedFreeStarter = true;
  }

  const nextPlot: FarmPlotState = {
    cropId: replantedCrop.id,
    stage: 0,
    wateredAt: now,
    paidSeedCost: seedCostSpent,
  };
  const nextPlots = current.plots.map((p, i) => (i === idx ? nextPlot : p));
  const saveRes = trySaveFarmSave({
    ...current,
    plots: nextPlots,
    totalHarvested: current.totalHarvested + 1,
    ...advanceDailyHarvestFields(current, 1, now),
  });
  if (!saveRes.ok) {
    return {
      action: 'invalid',
      plotIndex: idx,
      state: current,
      plot,
      crop,
      coinsEarned: 0,
      seedCostSpent: 0,
      netCoins: 0,
      coinsTotal: coinsBefore,
    };
  }

  const prevMeta = loadTownMeta();
  if (!saveTownMeta({ ...prevMeta, farmHarvests: prevMeta.farmHarvests + 1 })) {
    trySaveFarmSave(current);
    return {
      action: 'invalid',
      plotIndex: idx,
      state: current,
      plot,
      crop,
      coinsEarned: 0,
      seedCostSpent: 0,
      netCoins: 0,
      coinsTotal: coinsBefore,
    };
  }

  const coinsEarned = expectedHarvestCoins;
  const netDelta = coinsEarned - seedCostSpent;
  let coinsTotal = coinsBefore;
  if (netDelta !== 0) {
    const walletRes = tryAddTownHoneyCoins(netDelta, { skipArcadeMultiplier: true });
    if (!walletRes.ok) {
      saveTownMeta(prevMeta);
      trySaveFarmSave(current);
      return {
        action: 'invalid',
        plotIndex: idx,
        state: current,
        plot,
        crop,
        coinsEarned: 0,
        seedCostSpent: 0,
        netCoins: 0,
        coinsTotal: walletRes.coins,
      };
    }
    coinsTotal = walletRes.coins;
  }
  const freshBefore = getFreshCropStock();
  const freshAfter = addFreshCropStock(freshCropsPlanned);
  const actualFreshCropsAdded = Math.max(0, freshAfter - freshBefore);
  dispatchFarmAchievementCheck();

  return {
    action: 'harvested',
    plotIndex: idx,
    state: saveRes.state,
    plot: nextPlot,
    crop,
    harvestedCrop: crop,
    replantedCrop,
    usedFreeStarter,
    remainingToMatureMs: getPlotRemainingMs(nextPlot, saveRes.state.hasSprinkler, now),
    coinsEarned,
    seedCostSpent,
    netCoins: coinsEarned - seedCostSpent,
    coinsTotal,
    isStarQuality,
    freshCropsAdded: actualFreshCropsAdded,
  };
}

/**
 * 1-Click Batch Harvest: settles elapsed growth, harvests all mature (`stage >= 2`) plots
 * with Star-Quality (`◆ 星辉品质`) rolls, grants Honey Coins + Fresh Crop Stock, and replants.
 */
export function harvestAllMaturePlots(now: number = Date.now()): BatchHarvestFarmResult {
  const safeNow = Number.isFinite(now) ? Math.max(0, Math.floor(now)) : Date.now();
  const synced = tickFarmGrowthOnly(safeNow);
  const current = synced.state;

  const hasAnyMature = current.plots.some((p) => p.stage >= 2);
  if (!hasAnyMature) {
    return {
      ok: false,
      harvestedCount: 0,
      starCount: 0,
      totalCoins: 0,
      seedCostSpent: 0,
      netCoins: 0,
      freshCropsAdded: 0,
      state: current,
      message: '当前还没有成熟的作物可收获。',
    };
  }

  const yieldMult = getFarmYieldMultiplier();
  const desiredSeed = resolveFarmCrop(current.selectedSeedId);
  const starterCrop = resolveFarmCrop(DEFAULT_STARTER_CROP_ID);

  let harvestedCount = 0;
  let starCount = 0;
  let totalCoins = 0;
  let freshCropsPlanned = 0;
  let simCoins = getTownHoneyCoins();
  const pendingHarvests: Array<{ cropId: string; bonusCoins: number; seedCostSpent: number }> = [];

  const nextPlots: FarmPlotState[] = current.plots.map((plot) => {
    if (plot.stage < 2) return plot;

    const crop = resolveFarmCrop(plot.cropId);
    const baseCoins = Math.round(crop.sellCoins * yieldMult);
    const isStarQuality = rollStarQualityCrop(plot, current.hasSprinkler);
    const finalSellCoins = isStarQuality ? Math.round(baseCoins * 1.5) : baseCoins;
    const bonusCoins = Math.max(0, finalSellCoins - crop.sellCoins);
    const expectedCoins = crop.sellCoins + bonusCoins;

    harvestedCount += 1;
    if (isStarQuality) starCount += 1;
    freshCropsPlanned += isStarQuality ? 2 : 1;
    simCoins += expectedCoins;

    let replantedCrop: FarmCropDef;
    let paidSeedCost = 0;
    if (simCoins >= desiredSeed.seedCost) {
      replantedCrop = desiredSeed;
      paidSeedCost = desiredSeed.seedCost;
      simCoins -= paidSeedCost;
    } else {
      replantedCrop = starterCrop;
      paidSeedCost = 0;
    }

    pendingHarvests.push({
      cropId: crop.id,
      bonusCoins,
      seedCostSpent: paidSeedCost,
    });

    return {
      cropId: replantedCrop.id,
      stage: 0 as FarmStage,
      wateredAt: safeNow,
      paidSeedCost,
    };
  });

  const saveRes = trySaveFarmSave({
    ...current,
    plots: nextPlots,
    totalHarvested: current.totalHarvested + harvestedCount,
    ...advanceDailyHarvestFields(current, harvestedCount, safeNow),
  });
  if (!saveRes.ok) {
    return {
      ok: false,
      harvestedCount: 0,
      starCount: 0,
      totalCoins: 0,
      seedCostSpent: 0,
      netCoins: 0,
      freshCropsAdded: 0,
      state: current,
      message: '农场存档写入失败，请稍后重试。',
    };
  }

  let totalSeedCostSpent = 0;
  for (const item of pendingHarvests) {
    const cropDef = resolveFarmCrop(item.cropId);
    totalCoins += cropDef.sellCoins + item.bonusCoins;
    totalSeedCostSpent += item.seedCostSpent;
  }
  const netCoins = totalCoins - totalSeedCostSpent;

  const prevMeta = loadTownMeta();
  if (!saveTownMeta({ ...prevMeta, farmHarvests: prevMeta.farmHarvests + harvestedCount })) {
    trySaveFarmSave(current);
    return {
      ok: false,
      harvestedCount: 0,
      starCount: 0,
      totalCoins: 0,
      seedCostSpent: 0,
      netCoins: 0,
      freshCropsAdded: 0,
      state: current,
      message: '农场存档写入失败，请稍后重试。',
    };
  }

  if (netCoins !== 0) {
    const walletRes = tryAddTownHoneyCoins(netCoins, { skipArcadeMultiplier: true });
    if (!walletRes.ok) {
      saveTownMeta(prevMeta);
      trySaveFarmSave(current);
      return {
        ok: false,
        harvestedCount: 0,
        starCount: 0,
        totalCoins: 0,
        seedCostSpent: 0,
        netCoins: 0,
        freshCropsAdded: 0,
        state: current,
        message: '蜜罐币钱包存档写入失败，请稍后重试。',
      };
    }
  }

  let freshCropsAdded = 0;
  if (freshCropsPlanned > 0) {
    const before = getFreshCropStock();
    const after = addFreshCropStock(freshCropsPlanned);
    freshCropsAdded = Math.max(0, after - before);
  }
  dispatchFarmAchievementCheck();

  const coinSummary =
    totalSeedCostSpent > 0
      ? `售得 +${totalCoins} 蜜罐币（补种 -${totalSeedCostSpent}，净 ${netCoins >= 0 ? '+' : ''}${netCoins} 币）`
      : `获得 +${totalCoins} 蜜罐币`;
  const freshCropSuffix = freshCropsAdded > 0 ? `、鲜菜食材 +${freshCropsAdded}` : '';
  const message =
    starCount > 0
      ? `一键丰收 ${harvestedCount} 块作物（含 ${starCount} 份 ◆ 星辉品质），${coinSummary}${freshCropSuffix}！`
      : `一键丰收 ${harvestedCount} 块作物，${coinSummary}${freshCropSuffix}！`;

  return {
    ok: true,
    harvestedCount,
    starCount,
    totalCoins,
    seedCostSpent: totalSeedCostSpent,
    netCoins,
    freshCropsAdded,
    state: saveRes.state,
    message,
  };
}

/**
 * 1-Click Batch Plant: switches selected seed to `cropId` and plants it into all eligible
 * seedling (`stage === 0` with a different crop) plots within the player's Honey Coin budget.
 */
export function plantAllEmptyPlots(cropId: CropId, now: number = Date.now()): BatchPlantFarmResult {
  const safeNow = Number.isFinite(now) ? Math.max(0, Math.floor(now)) : Date.now();
  const synced = tickFarmGrowthOnly(safeNow);
  const current = synced.state;
  const targetCrop = resolveFarmCrop(cropId);

  const eligibleIndices: number[] = [];
  for (let i = 0; i < current.plots.length; i += 1) {
    const plot = current.plots[i];
    if (plot.stage === 0 && normalizeFarmCropId(plot.cropId) !== targetCrop.id) {
      eligibleIndices.push(i);
    }
  }

  if (eligibleIndices.length === 0) {
    const updatedSelection =
      current.selectedSeedId !== targetCrop.id
        ? saveFarmSave({ ...current, selectedSeedId: targetCrop.id })
        : current;
    return {
      ok: false,
      plantedCount: 0,
      totalCost: 0,
      state: updatedSelection,
      message: `当前没有可替换播种的新苗田块（已切换默认补种为「${targetCrop.name}」）。`,
    };
  }

  const refundByIndex = new Map<number, number>();
  for (const idx of eligibleIndices) {
    const plot = current.plots[idx];
    const prevCrop = resolveFarmCrop(plot.cropId);
    refundByIndex.set(idx, Math.max(0, Math.min(prevCrop.seedCost, plot.paidSeedCost ?? 0)));
  }

  // Sort eligible plots by descending refund so high-refund plots replenish budget first
  const sortedEligibleIndices = [...eligibleIndices].sort((a, b) => {
    const diff = (refundByIndex.get(b) ?? 0) - (refundByIndex.get(a) ?? 0);
    return diff !== 0 ? diff : a - b;
  });

  let availableCoins = getTownHoneyCoins();
  const fundedIndices = new Set<number>();
  let plantedCount = 0;
  let totalRefunded = 0;
  let netCostDelta = 0;

  for (const idx of sortedEligibleIndices) {
    const refund = refundByIndex.get(idx) ?? 0;
    const netPlotCost = targetCrop.seedCost - refund;
    if (availableCoins + refund < targetCrop.seedCost) continue;
    availableCoins = availableCoins + refund - targetCrop.seedCost;
    totalRefunded += refund;
    netCostDelta += netPlotCost;
    plantedCount += 1;
    fundedIndices.add(idx);
  }

  const nextPlots: FarmPlotState[] = current.plots.map((plot, idx) => {
    if (!fundedIndices.has(idx)) return plot;
    return {
      cropId: targetCrop.id,
      stage: 0 as FarmStage,
      wateredAt: safeNow,
      paidSeedCost: targetCrop.seedCost,
    };
  });

  if (plantedCount === 0) {
    return {
      ok: false,
      plantedCount: 0,
      totalCost: 0,
      refundedCoins: 0,
      netCost: 0,
      state: current,
      message: `蜜罐币不足，购买「${targetCrop.name}」种子需要 ${targetCrop.seedCost} 蜜罐币。`,
    };
  }

  const saveRes = trySaveFarmSave({
    ...current,
    selectedSeedId: targetCrop.id,
    plots: nextPlots,
  });
  if (!saveRes.ok) {
    return {
      ok: false,
      plantedCount: 0,
      totalCost: 0,
      refundedCoins: 0,
      netCost: 0,
      state: current,
      message: '农场存档写入失败，请稍后重试。',
    };
  }

  if (netCostDelta > 0) {
    const spendRes = tryAddTownHoneyCoins(-netCostDelta, { skipArcadeMultiplier: true });
    if (!spendRes.ok) {
      trySaveFarmSave(current);
      return {
        ok: false,
        plantedCount: 0,
        totalCost: 0,
        refundedCoins: 0,
        netCost: 0,
        state: current,
        message: '蜜罐币钱包存档写入失败，已取消本次播种，请稍后重试。',
      };
    }
  } else if (netCostDelta < 0) {
    const refundRes = tryAddTownHoneyCoins(-netCostDelta, { skipArcadeMultiplier: true });
    if (!refundRes.ok) {
      trySaveFarmSave(current);
      return {
        ok: false,
        plantedCount: 0,
        totalCost: 0,
        refundedCoins: 0,
        netCost: 0,
        state: current,
        message: '蜜罐币钱包存档写入失败，已取消本次播种，请稍后重试。',
      };
    }
  }

  const nextState = saveRes.state;

  const totalCost = Math.max(0, netCostDelta);
  const partial = plantedCount < eligibleIndices.length;
  let costSummary: string;
  if (netCostDelta < 0) {
    costSummary = `退还旧苗差价 +${Math.abs(netCostDelta)} 蜜罐币`;
  } else if (totalRefunded > 0) {
    costSummary = `退还旧苗 ${totalRefunded} 币，净消耗 ${netCostDelta} 蜜罐币`;
  } else if (netCostDelta > 0) {
    costSummary = `消耗 ${netCostDelta} 蜜罐币`;
  } else {
    costSummary = '免费种子';
  }
  const message = partial
    ? `已播下 ${plantedCount} 块「${targetCrop.name}」（${costSummary}），其余新苗田块蜜罐币不足。`
    : `已一键播下 ${plantedCount} 块「${targetCrop.name}」（${costSummary}）。`;

  return {
    ok: plantedCount > 0,
    plantedCount,
    totalCost,
    refundedCoins: totalRefunded,
    netCost: netCostDelta,
    state: nextState,
    message,
  };
}

/**
 * 1-Click Batch Water: waters all unripe (`stage < 2`) plots that have not yet received
 * this stage's manual watering boost (-30 min growth & Star-Quality harvest chance bonus).
 */
export function waterAllFarmPlots(now: number = Date.now()): BatchWaterFarmResult {
  const safeNow = Number.isFinite(now) ? Math.max(0, Math.floor(now)) : Date.now();
  const synced = tickFarmGrowthOnly(safeNow);
  const current = synced.state;

  let wateredCount = 0;
  const nextPlots: FarmPlotState[] = current.plots.map((plot) => {
    if (plot.stage >= 2) return plot;
    if (plot.manualBoostedStage === plot.stage) return plot;

    const crop = resolveFarmCrop(plot.cropId);
    const stageMs = getFarmStageDurationMs(current.hasSprinkler, crop);
    const baseStartedAt = plot.wateredAt > 0 ? plot.wateredAt : safeNow;
    const boostedStartedAt = Math.max(0, baseStartedAt - MANUAL_WATER_BOOST_MS);
    const elapsed = safeNow - boostedStartedAt;

    let nextStage: FarmStage = plot.stage;
    let nextWateredAt = boostedStartedAt;
    let nextManualBoost: number | undefined = plot.stage;

    if (elapsed >= stageMs) {
      nextStage = (plot.stage + 1) as FarmStage;
      nextWateredAt = Math.min(safeNow, boostedStartedAt + stageMs);
      nextManualBoost = undefined;
    }

    wateredCount += 1;
    return {
      cropId: crop.id,
      stage: nextStage,
      wateredAt: nextWateredAt,
      ...(nextManualBoost !== undefined ? { manualBoostedStage: nextManualBoost } : {}),
      ...(plot.paidSeedCost !== undefined ? { paidSeedCost: plot.paidSeedCost } : {}),
      wasWatered: true,
    };
  });

  if (wateredCount === 0) {
    return {
      ok: false,
      wateredCount: 0,
      state: current,
      message: '所有未成熟菜地本阶段都已浇过水，或已全部成熟等待收获。',
    };
  }

  const saveRes = trySaveFarmSave({
    ...current,
    plots: nextPlots,
  });
  if (!saveRes.ok) {
    return {
      ok: false,
      wateredCount: 0,
      state: current,
      message: '农场存档写入失败，请稍后重试。',
    };
  }
  recordDailyLoopPillar('flower');

  return {
    ok: true,
    wateredCount,
    state: saveRes.state,
    message: `已为 ${wateredCount} 块菜地一键浇灌山泉水（加速 30 分钟，提升 ◆ 星辉品质概率）。`,
  };
}

/**
 * Checks whether the Pixel Farm save key (`dongdong_farm_v1`) already exists in `localStorage`.
 * Used by passive background tickers so empty/deleted save slots are never ghost-resurrected.
 */
function hasPersistedFarmSave(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    return window.localStorage.getItem(FARM_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Advances natural wall-clock growth (`4h` per stage = `8h` per full crop batch;
 * `~2h 40m` per stage with Auto-Sprinkler 1.5x) without auto-harvesting.
 */
export function tickFarmGrowthOnly(
  nowMs: number = Date.now(),
  opts?: { allowInitialize?: boolean }
): SprinklerTickResult {
  const current = loadFarmSave();
  if (!opts?.allowInitialize && !hasPersistedFarmSave()) {
    return { state: current, ticked: false };
  }
  const safeNow = Number.isFinite(nowMs) ? Math.max(0, Math.floor(nowMs)) : Date.now();

  let changed = false;
  let firstAdvancedIdx: number | undefined;
  const nextPlots = current.plots.map((plot, idx) => {
    if (plot.stage >= 2) return plot;
    const stageMs = getFarmStageDurationMs(current.hasSprinkler, plot.cropId);
    const startedAt = plot.wateredAt > 0 ? plot.wateredAt : safeNow;
    if (plot.wateredAt <= 0) {
      changed = true;
      return { ...plot, wateredAt: safeNow };
    }
    if (plot.wateredAt > safeNow) {
      changed = true;
      return { ...plot, wateredAt: safeNow };
    }
    const elapsed = safeNow - startedAt;
    if (elapsed < stageMs) return plot;

    const stagesGained = Math.min(2 - plot.stage, Math.floor(elapsed / stageMs));
    if (stagesGained <= 0) return plot;

    changed = true;
    if (firstAdvancedIdx === undefined) firstAdvancedIdx = idx;
    const nextStage = (plot.stage + stagesGained) as FarmStage;
    const nextWateredAt = Math.min(safeNow, startedAt + stagesGained * stageMs);
    return {
      cropId: plot.cropId,
      stage: nextStage,
      wateredAt: nextWateredAt,
      ...(plot.wasWatered ? { wasWatered: true } : {}),
      ...(plot.paidSeedCost !== undefined ? { paidSeedCost: plot.paidSeedCost } : {}),
    };
  });

  if (!changed) {
    return { state: current, ticked: false };
  }

  const saveRes = trySaveFarmSave({
    ...current,
    plots: nextPlots,
    lastSprinklerTickAt: safeNow,
  });
  if (!saveRes.ok) {
    return { state: current, ticked: false };
  }
  const nextState = saveRes.state;

  const idx = firstAdvancedIdx ?? 0;
  return {
    state: nextState,
    ticked: firstAdvancedIdx !== undefined,
    plotIndex: firstAdvancedIdx,
    plot: nextState.plots[idx],
    crop: resolveFarmCrop(nextState.plots[idx].cropId),
  };
}

/**
 * Periodic growth/sprinkler ticker (8-hour real-time batch growth; 5h20m with sprinkler).
 */
export function tickAutoSprinkler(
  nowMs: number = Date.now(),
  opts?: { allowInitialize?: boolean }
): SprinklerTickResult {
  return tickFarmGrowthOnly(nowMs, opts);
}

/**
 * One-click toggle for full Farm Auto-Management (auto-water, auto-harvest,
 * auto-sell for Honey Coins, and auto-replant on the balanced 8-hour growth cycle).
 */
export function toggleAutoFarm(enabled?: boolean): FarmSaveState {
  const current = loadFarmSave();
  const nextEnabled = typeof enabled === 'boolean' ? enabled : !current.autoManaged;
  const now = Date.now();
  return saveFarmSave({
    ...current,
    autoManaged: nextEnabled,
    lastAutoTickAt: nextEnabled ? now : current.lastAutoTickAt,
  });
}

/**
 * Settles real-time 8-hour crop growth (`4h` per stage; `~2h 40m` per stage with sprinkler)
 * AND when `autoManaged` is ON, automatically harvests mature plots, sells them for Honey Coins,
 * and replants `selectedSeedId` — seamlessly handling both live play and multi-hour offline earnings
 * (capped cleanly at 72h offline catch-up) without fast coin printing!
 */
export function tickAutoFarm(nowMs: number = Date.now()): AutoFarmTickResult {
  const safeNow = Number.isFinite(nowMs) ? Math.max(0, Math.floor(nowMs)) : Date.now();
  // Always settle natural wall-clock crop growth even if autoManaged is off
  const growthRes = tickFarmGrowthOnly(safeNow);
  const current = growthRes.state;
  const initialCoins = getTownHoneyCoins();

  if (!current.autoManaged) {
    return {
      state: current,
      ticked: growthRes.ticked,
      stepsRun: growthRes.ticked ? 1 : 0,
      wateredCount: growthRes.ticked ? 1 : 0,
      harvestedCount: 0,
      netCoinsDelta: 0,
      coinsTotal: initialCoins,
      offlineSettled: false,
      events: [],
    };
  }

  const baseStageMs = getFarmStageDurationMs(current.hasSprinkler);
  const lastTick = current.lastAutoTickAt ?? 0;
  const safeLastTick = lastTick > 0 ? Math.min(lastTick, safeNow) : 0;
  const elapsedSinceLastAuto = safeLastTick > 0 ? Math.max(0, safeNow - safeLastTick) : 0;
  const offlineSettled = elapsedSinceLastAuto >= baseStageMs * 0.5;

  const plots: FarmPlotState[] = current.plots.map((p) => ({ ...p }));
  const desiredSeed = resolveFarmCrop(current.selectedSeedId);
  const starterCrop = resolveFarmCrop(DEFAULT_STARTER_CROP_ID);
  const yieldMult = getFarmYieldMultiplier();

  let simCoins = initialCoins;
  let totalHarvested = current.totalHarvested;
  let autoHarvestedCount = current.autoHarvestedCount;
  let autoEarnedCoins = current.autoEarnedCoins;
  let wateredCount = growthRes.ticked ? 1 : 0;
  let harvestedCount = 0;
  let netCoinsDelta = 0;
  const events: AutoFarmEvent[] = [];

  const harvestAndReplantOne = (plotIdx: number, harvestAt: number) => {
    const plot = plots[plotIdx];
    const crop = resolveFarmCrop(plot.cropId);
    const boostedSellCoins = Math.round(crop.sellCoins * yieldMult);
    const bonusCoins = Math.max(0, boostedSellCoins - crop.sellCoins);
    const coinsEarned = crop.sellCoins + bonusCoins;
    let seedCostSpent = 0;
    let replantedCrop: FarmCropDef;

    simCoins += coinsEarned;
    if (simCoins >= desiredSeed.seedCost) {
      replantedCrop = desiredSeed;
      seedCostSpent = desiredSeed.seedCost;
      simCoins -= seedCostSpent;
    } else {
      replantedCrop = starterCrop;
    }

    const net = coinsEarned - seedCostSpent;
    plots[plotIdx] = {
      cropId: replantedCrop.id,
      stage: 0,
      wateredAt: harvestAt,
      paidSeedCost: seedCostSpent,
    };
    totalHarvested += 1;
    autoHarvestedCount += 1;
    harvestedCount += 1;
    netCoinsDelta += net;
    autoEarnedCoins = Math.max(0, autoEarnedCoins + net);
    if (events.length < 6) {
      events.push({
        type: 'harvested',
        plotIndex: plotIdx,
        crop,
        replantedCrop,
        coinsEarned,
        seedCostSpent,
        netCoins: net,
      });
    }
  };

  // Process each of the 6 plots independently over real wall-clock elapsed time (up to 72h offline cap)
  for (let i = 0; i < plots.length; i += 1) {
    const p = plots[i];
    // 1) If already mature right now (e.g. just toggled ON or finished growing), harvest & replant!
    if (p.stage >= 2) {
      const matureAt =
        safeLastTick > 0
          ? Math.min(
              safeNow,
              Math.max(safeLastTick, Math.min(safeNow, p.wateredAt > 0 ? p.wateredAt : safeNow))
            )
          : safeNow;
      harvestAndReplantOne(i, matureAt);
    }

    // 2) Catch up any full 8h (or 5h20m) batches completed during long offline absence (capped at 72h)
    const curPlot = plots[i];
    const startTs = curPlot.wateredAt > 0 ? curPlot.wateredAt : safeNow;
    const rawElapsed = Math.max(0, safeNow - startTs);
    const cappedElapsed = Math.min(rawElapsed, AUTO_FARM_MAX_OFFLINE_MS);
    const cursorStartTs = safeNow - cappedElapsed;
    let cursorTs = cursorStartTs;
    let remainingMs = cappedElapsed;
    if (rawElapsed > AUTO_FARM_MAX_OFFLINE_MS) {
      plots[i] = {
        ...plots[i],
        wateredAt: cursorStartTs,
      };
    }

    // Complete remaining time of current growing cycle + full subsequent per-crop batches
    let safetySteps = 0;
    while (remainingMs > 0 && safetySteps < 200) {
      safetySteps += 1;
      const neededForStage = getFarmStageDurationMs(current.hasSprinkler, plots[i].cropId);
      if (plots[i].stage < 2) {
        if (remainingMs >= neededForStage) {
          remainingMs -= neededForStage;
          cursorTs += neededForStage;
          plots[i] = {
            cropId: plots[i].cropId,
            stage: (plots[i].stage + 1) as FarmStage,
            wateredAt: cursorTs,
            ...(plots[i].paidSeedCost !== undefined ? { paidSeedCost: plots[i].paidSeedCost } : {}),
          };
          wateredCount += 1;
        } else {
          break;
        }
      }
      if (plots[i].stage >= 2) {
        harvestAndReplantOne(i, cursorTs);
        const nextStageMs = getFarmStageDurationMs(current.hasSprinkler, plots[i].cropId);
        if (remainingMs < nextStageMs) break;
      }
    }
  }

  const ticked = growthRes.ticked || harvestedCount > 0 || wateredCount > 0;
  let nextState = current;
  if (hasPersistedFarmSave() && (ticked || lastTick === 0 || lastTick > safeNow)) {
    const saveRes = trySaveFarmSave({
      ...current,
      plots,
      totalHarvested,
      autoHarvestedCount,
      autoEarnedCoins,
      lastAutoTickAt: safeNow,
      ...advanceDailyHarvestFields(current, harvestedCount, safeNow),
    });
    if (!saveRes.ok) {
      return {
        state: current,
        ticked: false,
        stepsRun: 0,
        wateredCount: 0,
        harvestedCount: 0,
        netCoinsDelta: 0,
        coinsTotal: initialCoins,
        offlineSettled: false,
        events: [],
      };
    }
    nextState = saveRes.state;
  }

  // Commit harvest record and batched wallet delta ONLY after farm plots are persisted cleanly
  let prevMeta = null as ReturnType<typeof loadTownMeta> | null;
  if (harvestedCount > 0) {
    prevMeta = loadTownMeta();
    if (!saveTownMeta({ ...prevMeta, farmHarvests: prevMeta.farmHarvests + harvestedCount })) {
      trySaveFarmSave(current);
      return {
        state: current,
        ticked: false,
        stepsRun: 0,
        wateredCount: 0,
        harvestedCount: 0,
        netCoinsDelta: 0,
        coinsTotal: initialCoins,
        offlineSettled: false,
        events: [],
      };
    }
  }

  let finalCoins = initialCoins;
  if (netCoinsDelta !== 0) {
    const walletRes = tryAddTownHoneyCoins(netCoinsDelta, { skipArcadeMultiplier: true });
    if (!walletRes.ok) {
      if (prevMeta) {
        saveTownMeta(prevMeta);
      }
      trySaveFarmSave(current);
      return {
        state: current,
        ticked: false,
        stepsRun: 0,
        wateredCount: 0,
        harvestedCount: 0,
        netCoinsDelta: 0,
        coinsTotal: walletRes.coins,
        offlineSettled: false,
        events: [],
      };
    }
    finalCoins = walletRes.coins;
  }

  let freshCropsAdded = 0;
  if (harvestedCount > 0) {
    const before = getFreshCropStock();
    const after = addFreshCropStock(harvestedCount);
    freshCropsAdded = Math.max(0, after - before);
    dispatchFarmAchievementCheck();
  }

  return {
    state: nextState,
    ticked,
    stepsRun: harvestedCount + wateredCount,
    wateredCount,
    harvestedCount,
    netCoinsDelta,
    coinsTotal: finalCoins,
    offlineSettled: offlineSettled && harvestedCount > 0,
    freshCropsAdded,
    events,
  };
}

// ---------------------------------------------------------------------------
// Crop Almanac & Seasonal ROI Telemetry (Pure, Node-testable helpers)
// ---------------------------------------------------------------------------

export type CropAlmanacRoiTier = '高回报' | '速生优选' | '稳健收益';

export interface CropAlmanacMetrics {
  cropId: string;
  seedCost: number;
  baseSell: number;
  netProfit: number;
  growMinutes: number;
  profitPerHour: number;
  roiTier: '高回报' | '速生优选' | '稳健收益';
  seasonBonusLabel: string | null;
}

function findFarmCropStrict(cropId: string): FarmCropDef | null {
  if (typeof cropId !== 'string') return null;
  const trimmed = cropId.trim();
  if (!trimmed) return null;
  const canonical = Object.prototype.hasOwnProperty.call(CROP_ID_ALIASES, trimmed)
    ? CROP_ID_ALIASES[trimmed]
    : trimmed;
  return getFarmCropById(canonical) ?? null;
}

function resolveCropAlmanacRoiTier(
  netProfit: number,
  growMinutes: number,
  profitPerHour: number
): CropAlmanacRoiTier {
  if (profitPerHour >= 2.5 || netProfit >= 20) return '高回报';
  if (growMinutes <= 240) return '速生优选';
  return '稳健收益';
}

/**
 * Pure helper computing ROI & seasonal almanac telemetry for a single crop.
 * Returns `null` when `cropId` does not match any known farm crop.
 */
export function computeCropAlmanacMetrics(
  cropId: string,
  currentSeason?: string
): CropAlmanacMetrics | null {
  const crop = findFarmCropStrict(cropId);
  if (!crop) return null;

  const seedCost = crop.seedCost;
  const baseSell = crop.sellCoins;
  const netProfit = baseSell - seedCost;
  const growMs = getCropBatchDurationMs(crop, false);
  const growMinutes = Math.max(1, Math.round(growMs / 60_000));
  const profitPerHour = Number(((netProfit * 60) / growMinutes).toFixed(2));
  const roiTier = resolveCropAlmanacRoiTier(netProfit, growMinutes, profitPerHour);

  const seasonKey = normalizeAlmanacSeasonKey(currentSeason);
  const seasonBonusLabel = seasonKey
    ? (CROP_SEASON_BONUSES[crop.id]?.[seasonKey] ?? null)
    : null;

  return {
    cropId: crop.id,
    seedCost,
    baseSell,
    netProfit,
    growMinutes,
    profitPerHour,
    roiTier,
    seasonBonusLabel,
  };
}

/**
 * Pure helper returning Crop Almanac ROI metrics for all registered `FARM_CROPS`.
 */
export function getAllCropAlmanacMetrics(currentSeason?: string): CropAlmanacMetrics[] {
  const results: CropAlmanacMetrics[] = [];
  for (const crop of FARM_CROPS) {
    const metrics = computeCropAlmanacMetrics(crop.id, currentSeason);
    if (metrics) {
      results.push(metrics);
    }
  }
  return results;
}
