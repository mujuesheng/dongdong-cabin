/**
 * Persistent Pet Affection, Bonding & Care system for 《东东的小屋》.
 *
 * Persists pet bond progression in `localStorage` under `dongdong_pet_bond_v1`
 * and integrates directly with the unified Town Honey Coin wallet (`蜜罐币`)
 * from `./townEconomy`.
 */

import { markExplorationDone } from './character';
import { EDITION } from './editionConfig';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from './townEconomy';

// ---------------------------------------------------------------------------
// 1. Types & Constants
// ---------------------------------------------------------------------------

export const PET_BOND_STORAGE_KEY = 'dongdong_pet_bond_v1';
export const DAILY_FREE_BRUSH_XP_CAP = 3;

export type PetMood = 'ecstatic' | 'happy' | 'cozy';

export type PetCareActionId =
  | 'brush'
  | 'strawberry_snack'
  | 'fish_jerky'
  | 'honey_cake';

export interface PetBondState {
  xp: number;
  level: number;
  feedsCount: number;
  brushesCount: number;
  playsCount: number;
  lastFreeBrushDate: string; // 'YYYY-MM-DD' or ''
  dailyBrushXpCount?: number;
  lastBrushDate?: string; // 'YYYY-MM-DD' or ''
  lastCareDate?: string; // 'YYYY-MM-DD' or ''
  mood: PetMood;
}

export interface PetCareActionDef {
  readonly id: PetCareActionId;
  readonly name: string;
  readonly emoji: string;
  readonly cost: number;
  readonly xp: number;
  /** Bonus XP granted on the first free brush each calendar day (brush action only). */
  readonly dailyFirstXp?: number;
  readonly subtitle: string;
  readonly description: string;
  readonly category: 'brush' | 'treat';
  readonly moodAfter: PetMood;
  readonly reactions: readonly string[];
}

export interface PetLevelTierMeta {
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly title: string;
  readonly emoji: string;
  readonly accentBg: string;
  readonly accentBorder: string;
  readonly accentText: string;
}

export interface PetLevelInfo {
  level: number;
  maxLevel: number;
  isMaxLevel: boolean;
  totalXp: number;
  currentLevelFloorXp: number;
  nextLevelTargetXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressPercent: number;
  title: string;
  titleEmoji: string;
  tierMeta: PetLevelTierMeta;
  nextLevelGiftCoins: number;
}

export interface PetBondBonus {
  level: number;
  bonusPercent: number;
  title: string;
  titleEmoji: string;
  label: string;
  shortLabel: string;
  perkDescription: string;
}

export interface PetCareActionResult {
  ok: boolean;
  reason?: 'insufficient_coins' | 'unknown_action' | 'save_failed';
  action?: PetCareActionDef;
  state: PetBondState;
  levelInfo: PetLevelInfo;
  prevLevel: number;
  leveledUp: boolean;
  levelsGained: number;
  xpGained: number;
  coinsSpent: number;
  levelUpGiftCoins: number;
  coinsLeft: number;
  usedDailyFreeBrush: boolean;
  reactionLine: string;
}

/**
 * Cumulative XP thresholds for Lv.1 -> Lv.10.
 * Lv.1 = 0, Lv.2 = 40, Lv.3 = 100, ..., Lv.10 = 1100.
 */
export const PET_LEVEL_THRESHOLDS: readonly number[] = [
  0,    // Lv.1
  40,   // Lv.2
  100,  // Lv.3
  180,  // Lv.4
  280,  // Lv.5
  400,  // Lv.6
  540,  // Lv.7
  700,  // Lv.8
  890,  // Lv.9
  1100, // Lv.10
] as const;

export const MAX_PET_LEVEL = PET_LEVEL_THRESHOLDS.length;

/**
 * Celebratory Level-Up Gift Box (升级礼盒) Honey Coin rewards when reaching Lv.2..Lv.10.
 * Balanced between +15 蜜罐币 and +60 蜜罐币.
 */
export const PET_LEVEL_UP_GIFTS: Readonly<Record<number, number>> = {
  2: 15,
  3: 20,
  4: 25,
  5: 30,
  6: 35,
  7: 40,
  8: 45,
  9: 50,
  10: 60,
};

export const PET_TITLE_TIERS: readonly PetLevelTierMeta[] = [
  {
    minLevel: 1,
    maxLevel: 2,
    title: '初遇小萌宠',
    emoji: '◆',
    accentBg: '#fef9c3',
    accentBorder: '#ca8a04',
    accentText: '#854d0e',
  },
  {
    minLevel: 3,
    maxLevel: 4,
    title: '暖心小跟班',
    emoji: '◆',
    accentBg: '#ffedd5',
    accentBorder: '#ea580c',
    accentText: '#9a3412',
  },
  {
    minLevel: 5,
    maxLevel: 6,
    title: '绒心小伴',
    emoji: '◆',
    accentBg: '#fce7f3',
    accentBorder: '#db2777',
    accentText: '#9d174d',
  },
  {
    minLevel: 7,
    maxLevel: 8,
    title: '福瑞招财宝',
    emoji: '◆',
    accentBg: '#fef3c7',
    accentBorder: '#d97706',
    accentText: '#92400e',
  },
  {
    minLevel: 9,
    maxLevel: 10,
    title: '星穹灵魂挚友',
    emoji: '◆',
    accentBg: '#ede9fe',
    accentBorder: '#7c3aed',
    accentText: '#5b21b6',
  },
] as const;

export const PET_CARE_ACTIONS: readonly PetCareActionDef[] = [
  {
    id: 'brush',
    name: '温柔梳毛',
    emoji: '◆',
    cost: 0,
    xp: 5,
    dailyFirstXp: 15,
    subtitle: '免费 · 每日首梳 +15 XP，前 3 次梳毛可获 XP',
    description: '顺着毛发轻轻梳理，小家伙会舒服得发出咕噜咕噜的撒娇声～',
    category: 'brush',
    moodAfter: 'happy',
    reactions: [
      '呼噜呼噜～毛毛被梳得蓬松又软糯，蹭蹭你的手心！',
      '眯起眼睛晃着小尾巴，舒服得差点原地打起小盹～',
      '翻出软乎乎的小肚皮求继续梳毛，开心指数飙升！',
    ],
  },
  {
    id: 'strawberry_snack',
    name: '草莓冻干',
    emoji: '◆',
    cost: 6,
    xp: 25,
    subtitle: '6 蜜罐币 · +25 XP',
    description: '农场现摘甜草莓制作的香脆冻干，酸酸甜甜超开胃！',
    category: 'treat',
    moodAfter: 'happy',
    reactions: [
      '咔嚓咔嚓！两口咬碎草莓冻干，嘴角沾着甜甜的果香～',
      '眼睛瞬间亮成小星星，围着你转了两圈表达感谢！',
      '耳朵开心得一抖一抖，似乎还想再来一颗草莓味小零嘴！',
    ],
  },
  {
    id: 'fish_jerky',
    name: '鲜鱼干条',
    emoji: '◆',
    cost: 12,
    xp: 55,
    subtitle: '12 蜜罐币 · +55 XP',
    description: '湖畔小摊炭火慢烘的鲜香鱼干，萌宠们最抵挡不住的美味！',
    category: 'treat',
    moodAfter: 'ecstatic',
    reactions: [
      '嗅到鲜鱼干的香味立刻蹦起来，叼着小鱼干开心得直跺脚！',
      '大快朵颐后满足地舔舔爪子，亲昵地贴贴你的脸颊～',
      '尾巴摇成了小风车，发出超治愈的开心叫声！',
    ],
  },
  {
    id: 'honey_cake',
    name: '黄金蜂蜜蛋糕',
    emoji: '◆',
    cost: 24,
    xp: 120,
    subtitle: '24 蜜罐币 · +120 XP',
    description: `淋满${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}特产槐花蜜的松软松饼蛋糕，奢华级羁绊大餐！`,
    category: 'treat',
    moodAfter: 'ecstatic',
    reactions: [
      '哇呜！黄金蜂蜜蛋糕太幸福啦，原地开心转圈冒出满屏小爱心！',
      '吃得满嘴奶油和蜜香，决定今晚要寸步不离守护你！',
      '幸福到飞起！亮晶晶的眼里满满都是对你的依赖与偏爱～',
    ],
  },
] as const;

// ---------------------------------------------------------------------------
// 2. Date & Sanitization Helpers
// ---------------------------------------------------------------------------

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

function isActiveOrFuturePetDate(storedDate: string | undefined, todayKey: string): boolean {
  return isValidCalendarDateKey(storedDate) && storedDate >= todayKey;
}

export function preserveFuturePetDate(
  existing: string | undefined,
  today: string
): string {
  return isActiveOrFuturePetDate(existing, today) && existing! > today
    ? existing!
    : today;
}

export function getTodayBrushXpCount(
  state: PetBondState,
  today: string = getTodayDateKey()
): number {
  if (isActiveOrFuturePetDate(state.lastBrushDate, today)) {
    return toSafeNonNegInt(state.dailyBrushXpCount, 0);
  }
  return isActiveOrFuturePetDate(state.lastFreeBrushDate, today) ? 1 : 0;
}

export function getTodayDateKey(now: Date = new Date()): string {
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const year = safeNow.getFullYear();
  const month = String(safeNow.getMonth() + 1).padStart(2, '0');
  const day = String(safeNow.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value)));
}

function sanitizeMood(value: unknown): PetMood {
  if (value === 'ecstatic' || value === 'happy' || value === 'cozy') {
    return value;
  }
  return 'cozy';
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

// ---------------------------------------------------------------------------
// 3. Level, Title & Passive Town Bonus Calculations
// ---------------------------------------------------------------------------

export function getTierMetaForLevel(level: number): PetLevelTierMeta {
  const clamped = Math.max(1, Math.min(MAX_PET_LEVEL, Math.floor(level)));
  const found = PET_TITLE_TIERS.find(
    (tier) => clamped >= tier.minLevel && clamped <= tier.maxLevel
  );
  return found ?? PET_TITLE_TIERS[0];
}

export function getLevelGiftCoins(level: number): number {
  return Number.isInteger(level) &&
    Object.prototype.hasOwnProperty.call(PET_LEVEL_UP_GIFTS, level)
    ? PET_LEVEL_UP_GIFTS[level]
    : 0;
}

/**
 * Computes full level progress, active title, and next level-up gift metadata
 * from a cumulative affection XP value.
 */
export function getPetLevelInfo(xp: number): PetLevelInfo {
  const safeXp = toSafeNonNegInt(xp, 0);
  let level = 1;
  for (let i = PET_LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (safeXp >= PET_LEVEL_THRESHOLDS[i]) {
      level = i + 1;
      break;
    }
  }

  const isMaxLevel = level >= MAX_PET_LEVEL;
  const currentLevelFloorXp = PET_LEVEL_THRESHOLDS[level - 1];
  const nextLevelTargetXp = isMaxLevel
    ? PET_LEVEL_THRESHOLDS[MAX_PET_LEVEL - 1]
    : PET_LEVEL_THRESHOLDS[level];

  const xpIntoLevel = Math.max(0, safeXp - currentLevelFloorXp);
  const xpNeededForNext = isMaxLevel
    ? 0
    : Math.max(1, nextLevelTargetXp - currentLevelFloorXp);
  const progressPercent = isMaxLevel
    ? 100
    : Math.max(0, Math.min(100, Math.round((xpIntoLevel / xpNeededForNext) * 100)));

  const tierMeta = getTierMetaForLevel(level);
  const nextLevelGiftCoins = isMaxLevel ? 0 : getLevelGiftCoins(level + 1);

  return {
    level,
    maxLevel: MAX_PET_LEVEL,
    isMaxLevel,
    totalXp: safeXp,
    currentLevelFloorXp,
    nextLevelTargetXp,
    xpIntoLevel,
    xpNeededForNext,
    progressPercent,
    title: tierMeta.title,
    titleEmoji: tierMeta.emoji,
    tierMeta,
    nextLevelGiftCoins,
  };
}

/**
 * Returns the passive town bond bonus metadata for the given level (or current saved state).
 * Grants +2% town luck & honey coin bonus display per affection level (+2% at Lv.1 -> +20% at Lv.10).
 */
export function getPetBondBonus(level?: number): PetBondBonus {
  const resolvedLevel =
    typeof level === 'number' && Number.isFinite(level)
      ? Math.max(1, Math.min(MAX_PET_LEVEL, Math.floor(level)))
      : loadPetBondState().level;

  const bonusPercent = resolvedLevel * 2;
  const tierMeta = getTierMetaForLevel(resolvedLevel);

  return {
    level: resolvedLevel,
    bonusPercent,
    title: tierMeta.title,
    titleEmoji: tierMeta.emoji,
    label: `小镇亲密幸运 +${bonusPercent}%`,
    shortLabel: `+${bonusPercent}% 羁绊加成`,
    perkDescription: `萌宠同行祝福：全镇探索、钓鱼与种田幸运加成 +${bonusPercent}%（每升 1 级额外 +2%）`,
  };
}

export function isDailyFreeBrushAvailable(
  state: PetBondState,
  now: Date = new Date()
): boolean {
  const todayKey = getTodayDateKey(now);
  return !isActiveOrFuturePetDate(state.lastFreeBrushDate, todayKey);
}

// ---------------------------------------------------------------------------
// 4. Persistence Helpers
// ---------------------------------------------------------------------------

function createDefaultPetBondState(): PetBondState {
  return {
    xp: 0,
    level: 1,
    feedsCount: 0,
    brushesCount: 0,
    playsCount: 0,
    lastFreeBrushDate: '',
    dailyBrushXpCount: 0,
    lastBrushDate: '',
    lastCareDate: '',
    mood: 'cozy',
  };
}

export function loadPetBondState(): PetBondState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultPetBondState();
    }
    const raw = window.localStorage.getItem(PET_BOND_STORAGE_KEY);
    if (!raw) {
      return createDefaultPetBondState();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createDefaultPetBondState();
    }
    const obj = parsed as Record<string, unknown>;
    const xp = toSafeNonNegInt(obj.xp, 0);
    const levelInfo = getPetLevelInfo(xp);
    const lastFreeBrushDate =
      typeof obj.lastFreeBrushDate === 'string' ? obj.lastFreeBrushDate : '';
    const lastBrushDate =
      typeof obj.lastBrushDate === 'string' ? obj.lastBrushDate : '';
    const lastCareDate =
      typeof obj.lastCareDate === 'string' ? obj.lastCareDate : '';
    const dailyBrushXpCount = toSafeNonNegInt(obj.dailyBrushXpCount, 0);

    return {
      xp,
      level: levelInfo.level,
      feedsCount: toSafeNonNegInt(obj.feedsCount, 0),
      brushesCount: toSafeNonNegInt(obj.brushesCount, 0),
      playsCount: toSafeNonNegInt(obj.playsCount, 0),
      lastFreeBrushDate,
      dailyBrushXpCount,
      lastBrushDate,
      lastCareDate,
      mood: sanitizeMood(obj.mood),
    };
  } catch {
    return createDefaultPetBondState();
  }
}

export interface SavePetBondOptions {
  markExplored?: boolean;
  emitEvent?: boolean;
}

export function trySavePetBondState(
  state: PetBondState,
  options?: SavePetBondOptions
): { ok: boolean; state: PetBondState } {
  const markExplored = options?.markExplored ?? true;
  const emitEvent = options?.emitEvent ?? true;
  const safeXp = toSafeNonNegInt(state.xp, 0);
  const levelInfo = getPetLevelInfo(safeXp);
  const sanitized: PetBondState = {
    xp: safeXp,
    level: levelInfo.level,
    feedsCount: toSafeNonNegInt(state.feedsCount, 0),
    brushesCount: toSafeNonNegInt(state.brushesCount, 0),
    playsCount: toSafeNonNegInt(state.playsCount, 0),
    lastFreeBrushDate:
      typeof state.lastFreeBrushDate === 'string' ? state.lastFreeBrushDate : '',
    dailyBrushXpCount: toSafeNonNegInt(state.dailyBrushXpCount, 0),
    lastBrushDate:
      typeof state.lastBrushDate === 'string' ? state.lastBrushDate : '',
    lastCareDate:
      typeof state.lastCareDate === 'string' ? state.lastCareDate : '',
    mood: sanitizeMood(state.mood),
  };

  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, state: sanitized };
    }
    window.localStorage.setItem(
      PET_BOND_STORAGE_KEY,
      JSON.stringify(sanitized)
    );
    if (
      markExplored &&
      (sanitized.feedsCount + sanitized.brushesCount + sanitized.playsCount > 0 ||
        sanitized.xp > 0)
    ) {
      try {
        markExplorationDone('pet');
      } catch {
        // Ignore post-write exploration tracking errors
      }
    }
    if (emitEvent && typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('dongdong:pet-bond-changed'));
      } catch {
        // Ignore post-write event dispatch errors
      }
      try {
        window.dispatchEvent(new CustomEvent('dongdong:achievement-check'));
      } catch {
        // Ignore post-write event dispatch errors
      }
    }
    return { ok: true, state: sanitized };
  } catch {
    return { ok: false, state: sanitized };
  }
}

export function savePetBondState(state: PetBondState): PetBondState {
  return trySavePetBondState(state).state;
}

// ---------------------------------------------------------------------------
// 5. Care & Play Actions
// ---------------------------------------------------------------------------

export function getPetCareActionById(
  actionId: PetCareActionId
): PetCareActionDef | undefined {
  return PET_CARE_ACTIONS.find((a) => a.id === actionId);
}

/**
 * Executes a pet care or treat action:
 * - Validates and spends Honey Coins from the unified town wallet (when cost > 0)
 * - Grants affection XP (including daily first free brush +15 XP bonus)
 * - Detects single or multi-level ups and awards celebratory 升级礼盒 Honey Coins
 * - Persists updated state to localStorage
 */
export function performPetCareAction(
  actionId: PetCareActionId
): PetCareActionResult {
  const currentState = loadPetBondState();
  const currentLevelInfo = getPetLevelInfo(currentState.xp);
  const action = getPetCareActionById(actionId);

  if (!action) {
    return {
      ok: false,
      reason: 'unknown_action',
      state: currentState,
      levelInfo: currentLevelInfo,
      prevLevel: currentLevelInfo.level,
      leveledUp: false,
      levelsGained: 0,
      xpGained: 0,
      coinsSpent: 0,
      levelUpGiftCoins: 0,
      coinsLeft: getTownHoneyCoins(),
      usedDailyFreeBrush: false,
      reactionLine: '小萌宠歪着脑袋眨了眨眼～',
    };
  }

  const currentCoins = getTownHoneyCoins();
  if (action.cost > 0 && currentCoins < action.cost) {
    return {
      ok: false,
      reason: 'insufficient_coins',
      action,
      state: currentState,
      levelInfo: currentLevelInfo,
      prevLevel: currentLevelInfo.level,
      leveledUp: false,
      levelsGained: 0,
      xpGained: 0,
      coinsSpent: 0,
      levelUpGiftCoins: 0,
      coinsLeft: currentCoins,
      usedDailyFreeBrush: false,
      reactionLine: `蜜罐币还差 ${action.cost - currentCoins} 枚，先免费温柔梳毛或去小镇赚点零花钱吧～`,
    };
  }

  const todayKey = getTodayDateKey();
  const isBrushAction = action.id === 'brush';
  const freeBrushDateActive = isActiveOrFuturePetDate(currentState.lastFreeBrushDate, todayKey);
  const prevDailyBrushCount = getTodayBrushXpCount(currentState, todayKey);
  const usedDailyFreeBrush = isBrushAction && !freeBrushDateActive;
  const brushXpCapReached =
    isBrushAction && prevDailyBrushCount >= DAILY_FREE_BRUSH_XP_CAP;
  const xpGained = brushXpCapReached
    ? 0
    : usedDailyFreeBrush
      ? (action.dailyFirstXp ?? action.xp)
      : action.xp;

  const prevLevel = currentLevelInfo.level;
  const nextXp = currentState.xp + xpGained;
  const nextLevelInfo = getPetLevelInfo(nextXp);
  const levelsGained = Math.max(0, nextLevelInfo.level - prevLevel);
  const leveledUp = levelsGained > 0;

  let levelUpGiftCoins = 0;
  if (leveledUp) {
    for (let lv = prevLevel + 1; lv <= nextLevelInfo.level; lv++) {
      levelUpGiftCoins += getLevelGiftCoins(lv);
    }
  }

  const nextMood: PetMood =
    leveledUp || action.moodAfter === 'ecstatic'
      ? 'ecstatic'
      : currentState.mood === 'ecstatic'
        ? 'ecstatic'
        : action.moodAfter;

  const nextDailyBrushXpCount = isBrushAction
    ? Math.min(DAILY_FREE_BRUSH_XP_CAP, prevDailyBrushCount + (xpGained > 0 ? 1 : 0))
    : toSafeNonNegInt(currentState.dailyBrushXpCount, 0);
  const nextLastBrushDate = isBrushAction
    ? preserveFuturePetDate(currentState.lastBrushDate, todayKey)
    : (currentState.lastBrushDate ?? '');

  const saveRes = trySavePetBondState(
    {
      xp: nextXp,
      level: nextLevelInfo.level,
      feedsCount:
        action.category === 'treat'
          ? currentState.feedsCount + 1
          : currentState.feedsCount,
      brushesCount:
        action.category === 'brush'
          ? currentState.brushesCount + 1
          : currentState.brushesCount,
      playsCount: currentState.playsCount,
      lastFreeBrushDate: usedDailyFreeBrush
        ? todayKey
        : currentState.lastFreeBrushDate,
      dailyBrushXpCount: nextDailyBrushXpCount,
      lastBrushDate: nextLastBrushDate,
      lastCareDate: preserveFuturePetDate(currentState.lastCareDate, todayKey),
      mood: nextMood,
    },
    { markExplored: false, emitEvent: false }
  );
  if (!saveRes.ok) {
    return {
      ok: false,
      reason: 'save_failed',
      action,
      state: currentState,
      levelInfo: currentLevelInfo,
      prevLevel: currentLevelInfo.level,
      leveledUp: false,
      levelsGained: 0,
      xpGained: 0,
      coinsSpent: 0,
      levelUpGiftCoins: 0,
      coinsLeft: currentCoins,
      usedDailyFreeBrush: false,
      reactionLine: '存档写入失败，请稍后重试～',
    };
  }

  const netCoinDelta = levelUpGiftCoins - action.cost;
  let finalHoneyCoins = currentCoins;
  if (netCoinDelta !== 0) {
    const walletRes = tryAddTownHoneyCoins(netCoinDelta, { skipArcadeMultiplier: true });
    if (!walletRes.ok) {
      trySavePetBondState(currentState, { markExplored: false, emitEvent: false });
      return {
        ok: false,
        reason: 'save_failed',
        action,
        state: currentState,
        levelInfo: currentLevelInfo,
        prevLevel: currentLevelInfo.level,
        leveledUp: false,
        levelsGained: 0,
        xpGained: 0,
        coinsSpent: 0,
        levelUpGiftCoins: 0,
        coinsLeft: walletRes.coins,
        usedDailyFreeBrush: false,
        reactionLine: '钱包存档写入失败，已撤回本次操作，请稍后重试～',
      };
    }
    finalHoneyCoins = walletRes.coins;
  }

  if (
    saveRes.state.feedsCount + saveRes.state.brushesCount + saveRes.state.playsCount > 0 ||
    saveRes.state.xp > 0
  ) {
    try {
      markExplorationDone('pet');
    } catch {
      // Ignore post-write exploration tracking errors
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('dongdong:pet-bond-changed'));
    } catch {
      // Ignore post-write event dispatch errors
    }
    try {
      window.dispatchEvent(new CustomEvent('dongdong:achievement-check'));
    } catch {
      // Ignore post-write event dispatch errors
    }
  }

  const baseReaction = pickRandom(action.reactions);
  const reactionLine = brushXpCapReached
    ? `${baseReaction}（今日 ${DAILY_FREE_BRUSH_XP_CAP} 次免费梳毛亲密经验已达上限，明天再来或投喂小零食继续升温吧～）`
    : baseReaction;

  return {
    ok: true,
    action,
    state: saveRes.state,
    levelInfo: nextLevelInfo,
    prevLevel,
    leveledUp,
    levelsGained,
    xpGained,
    coinsSpent: action.cost,
    levelUpGiftCoins,
    coinsLeft: finalHoneyCoins,
    usedDailyFreeBrush,
    reactionLine,
  };
}

/**
 * Records a playful pat/cuddle on the interactive pet preview canvas.
 * Increments `playsCount` and lifts mood to `'happy'` (or keeps `'ecstatic'`).
 */
export function recordPetPlayInteraction(): {
  ok: boolean;
  state: PetBondState;
  reactionLine: string;
} {
  const current = loadPetBondState();
  const today = getTodayDateKey();
  const res = trySavePetBondState({
    ...current,
    playsCount: current.playsCount + 1,
    lastCareDate: preserveFuturePetDate(current.lastCareDate, today),
    mood: current.mood === 'ecstatic' ? 'ecstatic' : 'happy',
  });
  const playLines = [
    '蹭蹭你的指尖，原地蹦跶了一个开心小跳！',
    '竖起耳朵撒娇，发出软绵绵的呼噜声～',
    '绕着地毯转了一圈，眼睛弯成了小月牙！',
    '用小脑袋轻轻顶了顶你的手心，超喜欢和你贴贴！',
  ] as const;

  const reactionLine = res.ok ? pickRandom(playLines) : '宠物互动存档写入失败，请稍后重试。';

  return {
    ok: res.ok,
    state: res.ok ? res.state : current,
    reactionLine,
  };
}

// ---------------------------------------------------------------------------
// 6. Unlockable Pet Tricks & Daily Trick Practice (Round 75)
// ---------------------------------------------------------------------------

export const PET_TRICKS_STORAGE_KEY = 'dongdong_pet_tricks_v1';

export type PetTrickAnimationKind = 'roll' | 'flip' | 'spin' | 'roar';

export type PetTrickId = 'belly_roll' | 'whirl_spin' | 'sky_flip' | 'star_roar';

export interface PetTrickDef {
  readonly id: PetTrickId;
  readonly name: string;
  readonly unlockLevel: number;
  readonly summary: string;
  readonly animationKind: PetTrickAnimationKind;
  readonly dailyXp: number;
  readonly dailyMoodBoost: PetMood;
  readonly reactions: readonly string[];
}

export interface PetTrickProgressState {
  lastPracticedDateByTrick: Partial<Record<PetTrickId, string>>;
  totalPerformances: number;
}

export interface PetTrickStatusEntry {
  trick: PetTrickDef;
  unlocked: boolean;
  locked: boolean;
  unlockLevel: number;
  practicedToday: boolean;
  dailyBonusAvailable: boolean;
  lastPracticedDate: string;
}

export interface PetTrickStatusSnapshot {
  level: number;
  dateKey: string;
  tricks: PetTrickStatusEntry[];
  unlockedCount: number;
  totalCount: number;
  practicedTodayCount: number;
  dailyAvailableCount: number;
}

export interface PerformPetTrickResult {
  ok: boolean;
  reason?: 'unknown_trick' | 'locked' | 'save_failed';
  trick?: PetTrickDef;
  gainedXp: number;
  alreadyPracticedToday: boolean;
  message: string;
  state: PetBondState;
  levelInfo: PetLevelInfo;
  prevLevel: number;
  leveledUp: boolean;
  levelsGained: number;
  levelUpGiftCoins: number;
  coinsLeft: number;
  moodBoosted: boolean;
}

export const PET_UNLOCKABLE_TRICKS: readonly PetTrickDef[] = [
  {
    id: 'belly_roll',
    name: '滚地卖萌',
    unlockLevel: 1,
    summary: '在地毯上圆滚滚打个翻身，露出软乎乎的小肚皮求夸夸',
    animationKind: 'roll',
    dailyXp: 8,
    dailyMoodBoost: 'happy',
    reactions: [
      '在地毯上圆滚滚打了个翻身，露出软乎乎的小肚皮求夸夸！',
      '咕噜咕噜翻滚一圈停在你脚边，歪着小脑袋眨眼卖萌～',
    ],
  },
  {
    id: 'whirl_spin',
    name: '旋风转圈',
    unlockLevel: 2,
    summary: '追着自己毛茸茸的小尾巴原地旋风转圈，卷起星星碎光',
    animationKind: 'spin',
    dailyXp: 12,
    dailyMoodBoost: 'happy',
    reactions: [
      '追着毛茸茸的小尾巴原地旋风转圈，转完稳稳立正超得意！',
      '小脚丫嗒嗒嗒划出亮晶晶的圆弧，尾巴甩成了金色小风车～',
    ],
  },
  {
    id: 'sky_flip',
    name: '腾空后空翻',
    unlockLevel: 4,
    summary: '蓄力一蹬腾空完成帅气后空翻，稳稳落回毛绒地毯中央',
    animationKind: 'flip',
    dailyXp: 18,
    dailyMoodBoost: 'ecstatic',
    reactions: [
      '蓄力一蹬腾空画出完美抛物线，帅气后空翻稳稳落地！',
      '空中灵巧翻身还顺手甩出一串星光，不愧是小屋特技明星！',
    ],
  },
  {
    id: 'star_roar',
    name: '奶凶星光吼',
    unlockLevel: 6,
    summary: '昂首挺胸发出超有气势的奶凶咆哮，震出漫天幸运火花',
    animationKind: 'roar',
    dailyXp: 24,
    dailyMoodBoost: 'ecstatic',
    reactions: [
      '昂起小下巴发出奶凶星光咆哮“嗷呜——”，满屋好运火花四溅！',
      '气势十足地深吸一口气奶凶大吼，威风凛凛又可爱到犯规！',
    ],
  },
] as const;

const MOOD_RANK: Record<PetMood, number> = {
  cozy: 0,
  happy: 1,
  ecstatic: 2,
};

function elevateMood(current: PetMood, target: PetMood): PetMood {
  return MOOD_RANK[target] > MOOD_RANK[current] ? target : current;
}

function createDefaultPetTricksState(): PetTrickProgressState {
  return {
    lastPracticedDateByTrick: {},
    totalPerformances: 0,
  };
}

export function loadPetTricksState(): PetTrickProgressState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultPetTricksState();
    }
    const raw = window.localStorage.getItem(PET_TRICKS_STORAGE_KEY);
    if (!raw) {
      return createDefaultPetTricksState();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createDefaultPetTricksState();
    }
    const obj = parsed as Record<string, unknown>;
    const rawMap =
      obj.lastPracticedDateByTrick &&
      typeof obj.lastPracticedDateByTrick === 'object' &&
      !Array.isArray(obj.lastPracticedDateByTrick)
        ? (obj.lastPracticedDateByTrick as Record<string, unknown>)
        : {};
    const lastPracticedDateByTrick: Partial<Record<PetTrickId, string>> = {};
    for (const trick of PET_UNLOCKABLE_TRICKS) {
      const value = rawMap[trick.id];
      if (typeof value === 'string' && value.length > 0) {
        lastPracticedDateByTrick[trick.id] = value;
      }
    }
    return {
      lastPracticedDateByTrick,
      totalPerformances: toSafeNonNegInt(obj.totalPerformances, 0),
    };
  } catch {
    return createDefaultPetTricksState();
  }
}

function savePetTricksState(state: PetTrickProgressState): boolean {
  const sanitizedMap: Partial<Record<PetTrickId, string>> = {};
  for (const trick of PET_UNLOCKABLE_TRICKS) {
    const value = state.lastPracticedDateByTrick[trick.id];
    if (typeof value === 'string' && value.length > 0) {
      sanitizedMap[trick.id] = value;
    }
  }
  const sanitized: PetTrickProgressState = {
    lastPracticedDateByTrick: sanitizedMap,
    totalPerformances: toSafeNonNegInt(state.totalPerformances, 0),
  };

  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(
      PET_TRICKS_STORAGE_KEY,
      JSON.stringify(sanitized)
    );
    return true;
  } catch {
    return false;
  }
}

export function getPetTrickById(trickId: string): PetTrickDef | undefined {
  return PET_UNLOCKABLE_TRICKS.find((t) => t.id === trickId);
}

/**
 * Returns unlocked/locked status and today's daily practice bonus availability
 * for all 4 unlockable pet tricks.
 */
export function getPetTrickStatus(
  petState?: PetBondState,
  now: Date = new Date()
): PetTrickStatusSnapshot {
  const resolvedState = petState ?? loadPetBondState();
  const levelInfo = getPetLevelInfo(resolvedState.xp);
  const level = levelInfo.level;
  const dateKey = getTodayDateKey(now);
  const tricksState = loadPetTricksState();

  const tricks: PetTrickStatusEntry[] = PET_UNLOCKABLE_TRICKS.map((trick) => {
    const unlocked = level >= trick.unlockLevel;
    const lastPracticedDate = tricksState.lastPracticedDateByTrick[trick.id] ?? '';
    const practicedToday = isActiveOrFuturePetDate(lastPracticedDate, dateKey);
    return {
      trick,
      unlocked,
      locked: !unlocked,
      unlockLevel: trick.unlockLevel,
      practicedToday,
      dailyBonusAvailable: unlocked && !practicedToday,
      lastPracticedDate,
    };
  });

  const unlockedCount = tricks.filter((item) => item.unlocked).length;
  const practicedTodayCount = tricks.filter(
    (item) => item.unlocked && item.practicedToday
  ).length;
  const dailyAvailableCount = tricks.filter(
    (item) => item.dailyBonusAvailable
  ).length;

  return {
    level,
    dateKey,
    tricks,
    unlockedCount,
    totalCount: tricks.length,
    practicedTodayCount,
    dailyAvailableCount,
  };
}

/**
 * Performs an unlockable pet trick:
 * - Validates unlock level against current pet bond level
 * - Grants daily XP & mood boost idempotently once per trick per calendar day
 *   (persisted cleanly in `dongdong_pet_tricks_v1`, try/catch safe)
 * - Awards celebratory 升级礼盒 Honey Coins if daily trick XP triggers a level-up
 */
export function performPetTrick(
  trickId: PetTrickId | string
): PerformPetTrickResult {
  const currentState = loadPetBondState();
  const currentLevelInfo = getPetLevelInfo(currentState.xp);
  const trick = getPetTrickById(trickId);

  if (!trick) {
    return {
      ok: false,
      reason: 'unknown_trick',
      gainedXp: 0,
      alreadyPracticedToday: false,
      message: '未找到这项萌宠才艺，换一个指令试试吧～',
      state: currentState,
      levelInfo: currentLevelInfo,
      prevLevel: currentLevelInfo.level,
      leveledUp: false,
      levelsGained: 0,
      levelUpGiftCoins: 0,
      coinsLeft: getTownHoneyCoins(),
      moodBoosted: false,
    };
  }

  if (currentLevelInfo.level < trick.unlockLevel) {
    return {
      ok: false,
      reason: 'locked',
      trick,
      gainedXp: 0,
      alreadyPracticedToday: false,
      message: `亲密度达到 Lv.${trick.unlockLevel} 即可解锁「${trick.name}」才艺！`,
      state: currentState,
      levelInfo: currentLevelInfo,
      prevLevel: currentLevelInfo.level,
      leveledUp: false,
      levelsGained: 0,
      levelUpGiftCoins: 0,
      coinsLeft: getTownHoneyCoins(),
      moodBoosted: false,
    };
  }

  const todayKey = getTodayDateKey();
  const tricksState = loadPetTricksState();
  const alreadyPracticedToday = isActiveOrFuturePetDate(
    tricksState.lastPracticedDateByTrick[trick.id],
    todayKey
  );

  const reactionLine = pickRandom(trick.reactions);

  if (alreadyPracticedToday) {
    const tricksSaved = savePetTricksState({
      lastPracticedDateByTrick: tricksState.lastPracticedDateByTrick,
      totalPerformances: tricksState.totalPerformances + 1,
    });
    if (!tricksSaved) {
      return {
        ok: false,
        reason: 'save_failed',
        trick,
        gainedXp: 0,
        alreadyPracticedToday: true,
        message: '存档写入失败，请稍后重试～',
        state: currentState,
        levelInfo: currentLevelInfo,
        prevLevel: currentLevelInfo.level,
        leveledUp: false,
        levelsGained: 0,
        levelUpGiftCoins: 0,
        coinsLeft: getTownHoneyCoins(),
        moodBoosted: false,
      };
    }
    const bondSave = trySavePetBondState({
      ...currentState,
      playsCount: currentState.playsCount + 1,
      lastCareDate: preserveFuturePetDate(currentState.lastCareDate, todayKey),
    });
    if (!bondSave.ok) {
      savePetTricksState(tricksState);
      return {
        ok: false,
        reason: 'save_failed',
        trick,
        gainedXp: 0,
        alreadyPracticedToday: true,
        message: '存档写入失败，请稍后重试～',
        state: currentState,
        levelInfo: currentLevelInfo,
        prevLevel: currentLevelInfo.level,
        leveledUp: false,
        levelsGained: 0,
        levelUpGiftCoins: 0,
        coinsLeft: getTownHoneyCoins(),
        moodBoosted: false,
      };
    }
    return {
      ok: true,
      trick,
      gainedXp: 0,
      alreadyPracticedToday: true,
      message: reactionLine,
      state: bondSave.state,
      levelInfo: currentLevelInfo,
      prevLevel: currentLevelInfo.level,
      leveledUp: false,
      levelsGained: 0,
      levelUpGiftCoins: 0,
      coinsLeft: getTownHoneyCoins(),
      moodBoosted: false,
    };
  }

  const gainedXp = trick.dailyXp;
  const prevLevel = currentLevelInfo.level;
  const nextXp = currentState.xp + gainedXp;
  const nextLevelInfo = getPetLevelInfo(nextXp);
  const levelsGained = Math.max(0, nextLevelInfo.level - prevLevel);
  const leveledUp = levelsGained > 0;

  let levelUpGiftCoins = 0;
  if (leveledUp) {
    for (let lv = prevLevel + 1; lv <= nextLevelInfo.level; lv++) {
      levelUpGiftCoins += getLevelGiftCoins(lv);
    }
  }

  const nextMood: PetMood = leveledUp
    ? 'ecstatic'
    : elevateMood(currentState.mood, trick.dailyMoodBoost);
  const moodBoosted = MOOD_RANK[nextMood] >= MOOD_RANK[trick.dailyMoodBoost];

  const tricksSaved = savePetTricksState({
    lastPracticedDateByTrick: {
      ...tricksState.lastPracticedDateByTrick,
      [trick.id]: todayKey,
    },
    totalPerformances: tricksState.totalPerformances + 1,
  });
  if (!tricksSaved) {
    return {
      ok: false,
      reason: 'save_failed',
      trick,
      gainedXp: 0,
      alreadyPracticedToday: false,
      message: '存档写入失败，请稍后重试～',
      state: currentState,
      levelInfo: currentLevelInfo,
      prevLevel: currentLevelInfo.level,
      leveledUp: false,
      levelsGained: 0,
      levelUpGiftCoins: 0,
      coinsLeft: getTownHoneyCoins(),
      moodBoosted: false,
    };
  }

  const bondSave = trySavePetBondState(
    {
      ...currentState,
      xp: nextXp,
      level: nextLevelInfo.level,
      playsCount: currentState.playsCount + 1,
      lastCareDate: preserveFuturePetDate(currentState.lastCareDate, todayKey),
      mood: nextMood,
    },
    { markExplored: false, emitEvent: false }
  );
  if (!bondSave.ok) {
    savePetTricksState(tricksState);
    return {
      ok: false,
      reason: 'save_failed',
      trick,
      gainedXp: 0,
      alreadyPracticedToday: false,
      message: '存档写入失败，请稍后重试～',
      state: currentState,
      levelInfo: currentLevelInfo,
      prevLevel: currentLevelInfo.level,
      leveledUp: false,
      levelsGained: 0,
      levelUpGiftCoins: 0,
      coinsLeft: getTownHoneyCoins(),
      moodBoosted: false,
    };
  }

  if (levelUpGiftCoins > 0) {
    const credit = tryAddTownHoneyCoins(levelUpGiftCoins, { skipArcadeMultiplier: true });
    if (!credit.ok) {
      trySavePetBondState(currentState, { markExplored: false, emitEvent: false });
      savePetTricksState(tricksState);
      return {
        ok: false,
        reason: 'save_failed',
        trick,
        gainedXp: 0,
        alreadyPracticedToday: false,
        message: '升级礼盒存档写入失败，已撤回本次操作，请稍后重试～',
        state: currentState,
        levelInfo: currentLevelInfo,
        prevLevel: currentLevelInfo.level,
        leveledUp: false,
        levelsGained: 0,
        levelUpGiftCoins: 0,
        coinsLeft: credit.coins,
        moodBoosted: false,
      };
    }
  }

  if (
    bondSave.state.feedsCount + bondSave.state.brushesCount + bondSave.state.playsCount > 0 ||
    bondSave.state.xp > 0
  ) {
    try {
      markExplorationDone('pet');
    } catch {
      // Ignore post-write exploration tracking errors
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('dongdong:pet-bond-changed'));
    } catch {
      // Ignore post-write event dispatch errors
    }
    try {
      window.dispatchEvent(new CustomEvent('dongdong:achievement-check'));
    } catch {
      // Ignore post-write event dispatch errors
    }
  }

  return {
    ok: true,
    trick,
    gainedXp,
    alreadyPracticedToday: false,
    message: reactionLine,
    state: bondSave.state,
    levelInfo: nextLevelInfo,
    prevLevel,
    leveledUp,
    levelsGained,
    levelUpGiftCoins,
    coinsLeft: getTownHoneyCoins(),
    moodBoosted,
  };
}
