/**
 * Cozy Stardew-style Pixel Kitchen & Cooking progression system for 《东东的小屋》.
 *
 * Persists cooking stats in `localStorage` under `dongdong_cooking_v1` and integrates
 * directly with the unified Town Honey Coin wallet (`./townEconomy`) and Pet Bonding
 * system (`./petBonding`).
 */

import { markExplorationDone } from './character';
import { EDITION } from './editionConfig';
import {
  getTownHoneyCoins,
  tryAddTownHoneyCoins,
  type RarityTier,
} from './townEconomy';
import {
  getLevelGiftCoins,
  getPetLevelInfo,
  getTodayDateKey,
  loadPetBondState,
  preserveFuturePetDate,
  trySavePetBondState,
  type PetBondState,
  type PetLevelInfo,
  type PetMood,
} from './petBonding';
import {
  consumeFreshCropForCooking,
  consumeFreshFishForCooking,
  ensureLegacyPantryMigrationSettled,
  getActiveFriendPerks,
  getFreshCropStock,
  getFreshFishStock,
  isFarmProduceRecipe,
  isSeafoodRecipe,
  loadGameplayLoopState,
  recordDailyLoopPillar,
  saveGameplayLoopState,
  type GameplayLoopState,
} from './townGameplayLoop';

// ---------------------------------------------------------------------------
// 1. Types & Constants
// ---------------------------------------------------------------------------

export const COOKING_STORAGE_KEY = 'dongdong_cooking_v1';
export const KITCHEN_MASTERY_STORAGE_KEY = 'dongdong_kitchen_mastery_v1';
/** Daily cap for full retail-profit dish sales; extra sales refund ingredient cost + grant Chef XP. */
export const DAILY_COOK_SELL_PROFIT_LIMIT = 8;

export type CookGrade = 'perfect' | 'good' | 'ok';
export type CookAction = 'sell' | 'giftPet' | 'feed' | 'pantry';
export type DishMasteryStars = 1 | 2 | 3;

export interface DishMasteryRecord {
  readonly dishId: string;
  readonly cookCount: number;
  readonly bestStars: DishMasteryStars;
  readonly lastCookedAt: number;
}

export type KitchenMasteryMap = Record<string, DishMasteryRecord>;

export interface KitchenMasterySummary {
  readonly discoveredDishes: number;
  readonly threeStarDishes: number;
  readonly totalDishes: number;
  readonly totalCooked: number;
}

export interface RecordCookOutcomeOptions {
  readonly usedFreshIngredient?: boolean;
  /** Actual Honey Coins paid when starting this cook (0 when fresh crop/fish stock waived cost). */
  readonly paidIngredientCost?: number;
  readonly stars?: DishMasteryStars;
  readonly skipMastery?: boolean;
}

export interface CookingRecipeDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: RarityTier;
  readonly ingredientCost: number;
  readonly baseSellCoins: number;
  readonly petXp: number;
  /** Timing-bar needle sweep speed in bar-widths per second (gentle -> exciting). */
  readonly cookSpeed: number;
  /** Golden perfect fire zone width as a fraction of the timing bar (0..1). */
  readonly goldZoneWidth: number;
  readonly ingredientsLabel: string;
  readonly desc: string;
  /** Accent color for the simmering broth/sauce in the copper pot. */
  readonly potFillColor: string;
  readonly potHighlightColor: string;
}

export interface CookingState {
  cookedCounts: Record<string, number>;
  perfectCounts: Record<string, number>;
  /** Consumable cooked dish stock available for feeding pets in PetCareModal (incremented on pantry pack). */
  cookedPantry?: Record<string, number>;
  totalCooked: number;
  chefXp: number;
  /** Local date string (`YYYY-MM-DD`) of the most recent retail dish sale. */
  dailySellDate?: string;
  /** Number of dishes sold on `dailySellDate`. */
  dailySellCount?: number;
}

export interface DailyCookSellStatus {
  readonly usedToday: number;
  readonly limit: number;
  readonly remainingToday: number;
}

export interface CookGradeMeta {
  readonly grade: CookGrade;
  readonly label: string;
  readonly shortLabel: string;
  readonly stars: 1 | 2 | 3;
  readonly sellMultiplier: number;
  readonly petXpMultiplier: number;
  readonly chefXpBonus: number;
  readonly badgeBg: string;
  readonly badgeBorder: string;
  readonly badgeText: string;
}

export interface ChefTitleInfo {
  readonly title: string;
  readonly emoji: string;
  readonly minCooked: number;
  readonly nextThreshold: number | null;
  readonly badgeBg: string;
  readonly badgeBorder: string;
  readonly badgeText: string;
}

export interface DishRewardPreview {
  readonly sellCoins: number;
  readonly netProfit: number;
  readonly petXp: number;
  readonly tastingTipCoins: number;
  readonly chefXp: number;
}

export interface StartCookingResult {
  readonly ok: boolean;
  readonly reason?: 'unknown_recipe' | 'insufficient_coins' | 'save_failed';
  readonly recipe?: CookingRecipeDef;
  readonly coinsSpent: number;
  readonly coinsLeft: number;
  /** True when pond-caught fresh fish waived ingredient coins & widened Perfect Fire zone by 25%. */
  readonly usedFreshFish?: boolean;
  /** True when farm-harvested fresh crops waived ingredient coins & widened Perfect Fire zone by 25%. */
  readonly usedFreshCrop?: boolean;
  /** True when either fresh fish or fresh farm crops waived ingredient coins & widened Perfect Fire zone by 25%. */
  readonly usedFreshIngredient?: boolean;
}

export interface CookOutcomeResult {
  readonly ok: boolean;
  readonly reason?: 'unknown_recipe' | 'invalid_grade' | 'invalid_action' | 'save_failed';
  readonly recipe?: CookingRecipeDef;
  readonly grade: CookGrade;
  readonly action: CookAction;
  readonly state: CookingState;
  readonly isFirstCook: boolean;
  readonly isFirstPerfect: boolean;
  readonly coinsEarned: number;
  readonly tastingTipCoins: number;
  readonly levelUpGiftCoins: number;
  readonly coinsTotal: number;
  readonly chefXpGained: number;
  readonly prevChefTitle: ChefTitleInfo;
  readonly nextChefTitle: ChefTitleInfo;
  readonly chefTitleUpgraded: boolean;
  readonly petXpGained: number;
  readonly petState?: PetBondState;
  readonly petLevelInfo?: PetLevelInfo;
  readonly petPrevLevel?: number;
  readonly petLeveledUp: boolean;
  readonly petReactionLine?: string;
  /** Number of dishes packed into `dishPantry` (`0` for sell/feed; `1` or `2` with Sakura Gazebo for pantry). */
  readonly pantryAddedCount: number;
  /** `true` when `action === 'sell'` exceeded the daily 8-dish retail profit cap and refunded ingredient cost instead. */
  readonly sellCapped: boolean;
  /** Remaining full-profit sales left today after this outcome. */
  readonly dailySellRemaining: number;
}

// ---------------------------------------------------------------------------
// 2. Grade & Chef Title Metadata
// ---------------------------------------------------------------------------

export const COOK_GRADE_META: Readonly<Record<CookGrade, CookGradeMeta>> = {
  perfect: {
    grade: 'perfect',
    label: '完美三星 1.45×',
    shortLabel: '完美三星',
    stars: 3,
    sellMultiplier: 1.45,
    petXpMultiplier: 1.4,
    chefXpBonus: 26,
    badgeBg: '#fef3c7',
    badgeBorder: '#d97706',
    badgeText: '#92400e',
  },
  good: {
    grade: 'good',
    label: '美味二星 1.15×',
    shortLabel: '美味二星',
    stars: 2,
    sellMultiplier: 1.15,
    petXpMultiplier: 1.15,
    chefXpBonus: 16,
    badgeBg: '#ffedd5',
    badgeBorder: '#ea580c',
    badgeText: '#9a3412',
  },
  ok: {
    grade: 'ok',
    label: '合格一星 1.0×',
    shortLabel: '合格一星',
    stars: 1,
    sellMultiplier: 1.0,
    petXpMultiplier: 1.0,
    chefXpBonus: 10,
    badgeBg: '#f1f5f9',
    badgeBorder: '#64748b',
    badgeText: '#334155',
  },
};

const RARITY_CHEF_XP_BASE: Readonly<Record<RarityTier, number>> = {
  common: 10,
  rare: 18,
  epic: 30,
  legendary: 48,
};

const CHEF_TITLE_TIERS: readonly ChefTitleInfo[] = [
  {
    title: '暖炉见习厨师',
    emoji: '◆',
    minCooked: 0,
    nextThreshold: 3,
    badgeBg: '#fef9c3',
    badgeBorder: '#ca8a04',
    badgeText: '#854d0e',
  },
  {
    title: '铜锅家常主厨',
    emoji: '◆',
    minCooked: 3,
    nextThreshold: 8,
    badgeBg: '#ffedd5',
    badgeBorder: '#ea580c',
    badgeText: '#9a3412',
  },
  {
    title: '绒谷风味名厨',
    emoji: '✦',
    minCooked: 8,
    nextThreshold: 16,
    badgeBg: '#fce7f3',
    badgeBorder: '#db2777',
    badgeText: '#9d174d',
  },
  {
    title: '黄金火候大厨',
    emoji: '★',
    minCooked: 16,
    nextThreshold: 28,
    badgeBg: '#ede9fe',
    badgeBorder: '#7c3aed',
    badgeText: '#5b21b6',
  },
  {
    title: EDITION.isPureGame ? '福瑞御膳食神' : '东东御膳食神',
    emoji: '★',
    minCooked: 28,
    nextThreshold: null,
    badgeBg: '#fef3c7',
    badgeBorder: '#b45309',
    badgeText: '#78350f',
  },
] as const;

const PET_TASTING_REACTIONS: Readonly<Record<CookGrade, readonly string[]>> = {
  perfect: [
    '哇呜！！一口下去眼里冒出金色小星星，开心地围着灶台转圈圈！',
    '太绝了！黄金火候香气四溢，小家伙把盘子舔得亮晶晶还给你塞了零花钱！',
    EDITION.isPureGame
      ? '幸福得耳朵都在发抖～直呼这是福瑞小镇最棒的星级大餐！'
      : '幸福得耳朵都在发抖～直呼这是东东小镇最棒的星级大餐！',
  ],
  good: [
    '唔姆唔姆！热乎乎的超级香，满足地蹭蹭你的围裙表示超爱！',
    '尾巴摇成快乐的小风车，吃完还回味地舔了舔嘴角～',
    '暖到心窝里的美味，小家伙开心地送你几枚闪亮小费！',
  ],
  ok: [
    '大口吃光光啦！虽然火候略微俏皮，但饱含心意依然暖呼呼的～',
    '呼噜呼噜吃完啦，乖乖递上小费鼓励你继续钻研新菜谱！',
    '吃得小肚皮圆滚滚，眯着眼睛夸你手艺越来越棒啦！',
  ],
};

// ---------------------------------------------------------------------------
// 3. 12 Mouthwatering Pixel Dishes (Common / Rare / Epic / Legendary)
// ---------------------------------------------------------------------------

export const COOKING_RECIPES: readonly CookingRecipeDef[] = [
  // Common (3)
  {
    id: 'strawberry_daifuku',
    name: '草莓奶油大福',
    emoji: '◆',
    rarity: 'common',
    ingredientCost: 6,
    baseSellCoins: 14,
    petXp: 20,
    cookSpeed: 0.88,
    goldZoneWidth: 0.18,
    ingredientsLabel: '甜草莓 + 鲜奶油',
    desc: '软糯弹牙的冰皮裹着整颗农场鲜摘甜草莓，咬开瞬间奶香四溢。',
    potFillColor: '#fb7185',
    potHighlightColor: '#ffe4e6',
  },
  {
    id: 'tricolor_dango',
    name: '三色焦糖烤团子',
    emoji: '◆',
    rarity: 'common',
    ingredientCost: 7,
    baseSellCoins: 16,
    petXp: 24,
    cookSpeed: 0.96,
    goldZoneWidth: 0.17,
    ingredientsLabel: '糯米团 + 槐花蜜 + 艾草粉',
    desc: '炭火炙出微焦脆壳，刷上亮晶晶的琥珀甜酱，夜市最受欢迎的小零嘴。',
    potFillColor: '#f59e0b',
    potHighlightColor: '#fef3c7',
  },
  {
    id: 'pan_fried_crucian',
    name: '香煎小溪鲫鱼',
    emoji: '◆',
    rarity: 'common',
    ingredientCost: 9,
    baseSellCoins: 20,
    petXp: 28,
    cookSpeed: 1.06,
    goldZoneWidth: 0.16,
    ingredientsLabel: '小溪鲫鱼 + 海盐 + 姜丝葱花',
    desc: '铜锅慢煎至鱼皮金黄酥脆，鱼肉却细嫩鲜甜，满屋飘着家常烟火气。',
    potFillColor: '#d97706',
    potHighlightColor: '#fde68a',
  },

  // Rare (4)
  {
    id: 'honey_butter_croissant',
    name: '蜂蜜黄油可颂',
    emoji: '◆',
    rarity: 'rare',
    ingredientCost: 11,
    baseSellCoins: 25,
    petXp: 35,
    cookSpeed: 1.2,
    goldZoneWidth: 0.145,
    ingredientsLabel: '槐花蜜 + 农场黄油 + 麦香面团',
    desc: '层层起酥的月牙面包刚出炉便刷满金黄蜜釉，咬下去咔嚓作响。',
    potFillColor: '#eab308',
    potHighlightColor: '#fef9c3',
  },
  {
    id: 'fox_tonkotsu_ramen',
    name: '狐狸秘制豚骨拉面',
    emoji: '◆',
    rarity: 'rare',
    ingredientCost: 14,
    baseSellCoins: 32,
    petXp: 42,
    cookSpeed: 1.32,
    goldZoneWidth: 0.135,
    ingredientsLabel: '浓白豚骨汤 + 溏心蛋 + 炙烤叉烧',
    desc: '小狐狸私藏八小时慢熬浓汤，配上一碗弹牙拉面，治愈所有疲惫。',
    potFillColor: '#f59e0b',
    potHighlightColor: '#fffbeb',
  },
  {
    id: 'golden_pumpkin_soup',
    name: '黄金南瓜奶油浓汤',
    emoji: '◆',
    rarity: 'rare',
    ingredientCost: 15,
    baseSellCoins: 35,
    petXp: 46,
    cookSpeed: 1.38,
    goldZoneWidth: 0.13,
    ingredientsLabel: '金南瓜 + 鲜奶油 + 蒜香面包丁',
    desc: '绵密丝滑得像融化的秋日阳光，拉出一圈奶油花纹，暖胃又暖心。',
    potFillColor: '#ea580c',
    potHighlightColor: '#ffedd5',
  },
  {
    id: 'uji_matcha_sakura_cake',
    name: '宇治抹茶樱花糕',
    emoji: '◆',
    rarity: 'rare',
    ingredientCost: 17,
    baseSellCoins: 39,
    petXp: 52,
    cookSpeed: 1.46,
    goldZoneWidth: 0.125,
    ingredientsLabel: '宇治抹茶 + 盐渍樱花 + 蜜红豆',
    desc: '微苦回甘的抹茶云朵糕点缀粉嫩樱花，仿佛把春天装进了茶点盘。',
    potFillColor: '#16a34a',
    potHighlightColor: '#dcfce7',
  },

  // Epic (3)
  {
    id: 'stardew_koi_sushi',
    name: '绒溪锦鲤寿司拼盘',
    emoji: '◆',
    rarity: 'epic',
    ingredientCost: 21,
    baseSellCoins: 48,
    petXp: 62,
    cookSpeed: 1.62,
    goldZoneWidth: 0.11,
    ingredientsLabel: '绒溪锦鲤 + 醋香珍珠米 + 紫苏叶',
    desc: '晶莹剔透的鱼生泛着锦鲤霞光，入口即化，仿佛尝到了湖畔星辉。',
    potFillColor: '#f97316',
    potHighlightColor: '#ffedd5',
  },
  {
    id: 'moon_blueberry_pancake',
    name: '月光蓝莓松饼塔',
    emoji: '◆',
    rarity: 'epic',
    ingredientCost: 24,
    baseSellCoins: 55,
    petXp: 70,
    cookSpeed: 1.74,
    goldZoneWidth: 0.105,
    ingredientsLabel: '月光蓝莓 + 舒芙蕾面糊 + 枫糖浆',
    desc: '三层蓬松云朵松饼淋上星夜蓝莓果酱，切开时还会微微摇晃呢！',
    potFillColor: '#6366f1',
    potHighlightColor: '#e0e7ff',
  },
  {
    id: 'onsen_seafood_hotpot',
    name: '温泉极品海鲜锅',
    emoji: '◆',
    rarity: 'epic',
    ingredientCost: 27,
    baseSellCoins: 62,
    petXp: 78,
    cookSpeed: 1.86,
    goldZoneWidth: 0.098,
    ingredientsLabel: '山泉高汤 + 鲜活河鲜 + 时令菌菇',
    desc: '热气腾腾的铜锅咕嘟冒泡，鲜美山珍海味融于一锅，泡完温泉来一碗绝配！',
    potFillColor: '#dc2626',
    potHighlightColor: '#fee2e2',
  },

  // Legendary (2)
  {
    id: 'rainbow_radish_souffle',
    name: '彩虹萝卜舒芙蕾',
    emoji: '◆',
    rarity: 'legendary',
    ingredientCost: 31,
    baseSellCoins: 70,
    petXp: 86,
    cookSpeed: 2.02,
    goldZoneWidth: 0.09,
    ingredientsLabel: '彩虹萝卜 + 云朵蛋白霜 + 焦糖霜',
    desc: '稍纵即逝的黄金火候奇迹！蓬松如七彩霞光，连小镇美食家都排队求购。',
    potFillColor: '#ec4899',
    potHighlightColor: '#fce7f3',
  },
  {
    id: 'celestial_fox_bento',
    name: '星穹九尾御膳盒',
    emoji: '◆',
    rarity: 'legendary',
    ingredientCost: 35,
    baseSellCoins: 78,
    petXp: 95,
    cookSpeed: 2.18,
    goldZoneWidth: 0.085,
    ingredientsLabel: '绒谷珍馐 + 黄金松露 + 秘藏花蜜',
    desc: EDITION.isPureGame
      ? '汇集福瑞小镇四季风物的九宫格传说御膳，掀开漆盒瞬间金辉满室！'
      : '汇集东东小镇四季风物的九宫格传说御膳，掀开漆盒瞬间金辉满室！',
    potFillColor: '#ca8a04',
    potHighlightColor: '#fef08a',
  },
] as const;

// ---------------------------------------------------------------------------
// 4. Sanitization & Persistence Helpers
// ---------------------------------------------------------------------------

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  const safeFallback =
    typeof fallback === 'number' && Number.isFinite(fallback)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(fallback)))
      : 0;
  if (typeof value !== 'number' || !Number.isFinite(value)) return safeFallback;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value)));
}

function addSafeNonNegInt(a: number, b: number): number {
  const safeA = toSafeNonNegInt(a, 0);
  const safeB = toSafeNonNegInt(b, 0);
  return Math.min(Number.MAX_SAFE_INTEGER, safeA + safeB);
}

const VALID_RECIPE_ID_SET = new Set<string>(COOKING_RECIPES.map((r) => r.id));

function sanitizeCountMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, rawCount] of Object.entries(value as Record<string, unknown>)) {
    if (
      typeof key !== 'string' ||
      !key ||
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype' ||
      !VALID_RECIPE_ID_SET.has(key)
    ) {
      continue;
    }
    const count = toSafeNonNegInt(rawCount, 0);
    if (count > 0) out[key] = count;
  }
  return out;
}

function getCookingLocalDateStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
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

function sanitizeDateStr(value: unknown): string | undefined {
  if (isValidCalendarDateKey(value)) {
    return value;
  }
  return undefined;
}

function isActiveOrFutureCookingDate(stored: string | undefined, today: string): boolean {
  return Boolean(isValidCalendarDateKey(stored) && stored >= today);
}

export function getTodayCookSellStatus(state?: CookingState): DailyCookSellStatus {
  const st = state ?? loadCookingState();
  const today = getCookingLocalDateStr();
  const usedToday = isActiveOrFutureCookingDate(st.dailySellDate, today)
    ? toSafeNonNegInt(st.dailySellCount, 0)
    : 0;
  return {
    usedToday,
    limit: DAILY_COOK_SELL_PROFIT_LIMIT,
    remainingToday: Math.max(0, DAILY_COOK_SELL_PROFIT_LIMIT - usedToday),
  };
}

function createDefaultCookingState(): CookingState {
  return {
    cookedCounts: {},
    perfectCounts: {},
    cookedPantry: {},
    totalCooked: 0,
    chefXp: 0,
  };
}

export function loadCookingState(): CookingState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultCookingState();
    }
    const raw = window.localStorage.getItem(COOKING_STORAGE_KEY);
    if (!raw) {
      return createDefaultCookingState();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultCookingState();
    }
    const obj = parsed as Record<string, unknown>;
    const cookedCounts = sanitizeCountMap(obj.cookedCounts);
    const perfectCounts = sanitizeCountMap(obj.perfectCounts);
    const cookedPantry = sanitizeCountMap(obj.cookedPantry);
    const computedTotal = Object.values(cookedCounts).reduce(
      (a, b) => addSafeNonNegInt(a, b),
      0
    );
    const storedTotal = toSafeNonNegInt(obj.totalCooked, computedTotal);
    const dailySellDate = sanitizeDateStr(obj.dailySellDate);
    const dailySellCount = dailySellDate ? toSafeNonNegInt(obj.dailySellCount, 0) : undefined;

    return {
      cookedCounts,
      perfectCounts,
      cookedPantry,
      totalCooked: Math.min(Number.MAX_SAFE_INTEGER, Math.max(storedTotal, computedTotal)),
      chefXp: toSafeNonNegInt(obj.chefXp, 0),
      ...(dailySellDate ? { dailySellDate, dailySellCount: dailySellCount ?? 0 } : {}),
    };
  } catch {
    return createDefaultCookingState();
  }
}

function sanitizeCookingState(state: CookingState): CookingState {
  const cookedCounts = sanitizeCountMap(state.cookedCounts);
  const perfectCounts = sanitizeCountMap(state.perfectCounts);
  const cookedPantry = sanitizeCountMap(state.cookedPantry);
  const computedTotal = Object.values(cookedCounts).reduce(
    (a, b) => addSafeNonNegInt(a, b),
    0
  );
  const dailySellDate = sanitizeDateStr(state.dailySellDate);
  const dailySellCount = dailySellDate ? toSafeNonNegInt(state.dailySellCount, 0) : undefined;
  return {
    cookedCounts,
    perfectCounts,
    cookedPantry,
    totalCooked: Math.min(
      Number.MAX_SAFE_INTEGER,
      Math.max(toSafeNonNegInt(state.totalCooked, 0), computedTotal)
    ),
    chefXp: toSafeNonNegInt(state.chefXp, 0),
    ...(dailySellDate ? { dailySellDate, dailySellCount: dailySellCount ?? 0 } : {}),
  };
}

export function saveCookingState(state: CookingState): boolean {
  const sanitized = sanitizeCookingState(state);

  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(COOKING_STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
}

export interface ConsumeCookedPantryResult {
  readonly ok: boolean;
  readonly remaining: number;
  readonly state: CookingState;
  readonly decrementedLoop?: boolean;
  readonly decrementedCooked?: boolean;
}

/**
 * Decrements `cookedPantry[recipeId]` by up to `count` units (clamped at 0).
 * Used to synchronize `cookedPantry` when `townGameplayLoop` consumes a dish from `dishPantry`.
 */
export function decrementCookedPantryCount(recipeId: string, count = 1): number {
  const safeId = typeof recipeId === 'string' ? recipeId.trim() : '';
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (!safeId || !VALID_RECIPE_ID_SET.has(safeId) || safeCount <= 0) return 0;
  const current = loadCookingState();
  const cookedPantry = current.cookedPantry ?? {};
  const prevCount = Object.prototype.hasOwnProperty.call(cookedPantry, safeId)
    ? toSafeNonNegInt(cookedPantry[safeId], 0)
    : 0;
  if (prevCount <= 0) return 0;
  const nextCount = Math.max(0, prevCount - safeCount);
  const nextPantry: Record<string, number> = {
    ...(current.cookedPantry ?? {}),
  };
  if (nextCount > 0) {
    nextPantry[safeId] = nextCount;
  } else {
    delete nextPantry[safeId];
  }
  const saved = saveCookingState({
    ...current,
    cookedPantry: nextPantry,
  });
  return saved ? nextCount : prevCount;
}

/**
 * Consumes 1 portion of a cooked dish from the unified pantry (`dishPantry` + `cookedPantry`),
 * e.g. when feeding a pet in PetCareModal, keeping both maps decremented in lockstep with
 * transactional rollback if either storage write fails.
 */
export function consumeCookedPantryDish(recipeId: string): ConsumeCookedPantryResult {
  const current = loadCookingState();
  const safeId = typeof recipeId === 'string' ? recipeId.trim() : '';
  if (!safeId || !VALID_RECIPE_ID_SET.has(safeId)) {
    return {
      ok: false,
      remaining: 0,
      state: current,
    };
  }
  const cookedPantry = current.cookedPantry ?? {};
  const prevCooked = Object.prototype.hasOwnProperty.call(cookedPantry, safeId)
    ? toSafeNonNegInt(cookedPantry[safeId], 0)
    : 0;
  const loopState = loadGameplayLoopState();
  const prevLoop = Object.prototype.hasOwnProperty.call(loopState.dishPantry, safeId)
    ? toSafeNonNegInt(loopState.dishPantry[safeId], 0)
    : 0;
  if (prevCooked <= 0 && prevLoop <= 0) {
    return {
      ok: false,
      remaining: 0,
      state: current,
    };
  }

  const nextLoopCount = prevLoop > 0 ? prevLoop - 1 : 0;
  const nextCookedCount = prevLoop > 0 ? nextLoopCount : Math.max(0, prevCooked - 1);

  const nextPantry: Record<string, number> = {
    ...(current.cookedPantry ?? {}),
  };
  if (nextCookedCount > 0) {
    nextPantry[safeId] = nextCookedCount;
  } else {
    delete nextPantry[safeId];
  }
  const nextState = sanitizeCookingState({
    ...current,
    cookedPantry: nextPantry,
  });

  if (prevLoop > 0) {
    const nextDishPantry: Record<string, number> = {
      ...loopState.dishPantry,
    };
    if (nextLoopCount > 0) {
      nextDishPantry[safeId] = nextLoopCount;
    } else {
      delete nextDishPantry[safeId];
    }
    const nextLoopState: GameplayLoopState = {
      ...loopState,
      dishPantry: nextDishPantry,
    };
    if (!saveGameplayLoopState(nextLoopState)) {
      return {
        ok: false,
        remaining: Math.max(prevLoop, prevCooked),
        state: current,
      };
    }
    if (!saveCookingState(nextState)) {
      saveGameplayLoopState(loopState);
      return {
        ok: false,
        remaining: Math.max(prevLoop, prevCooked),
        state: current,
      };
    }
    return {
      ok: true,
      remaining: nextLoopCount,
      state: nextState,
      decrementedLoop: true,
      decrementedCooked: prevCooked > 0,
    };
  }

  if (!saveCookingState(nextState)) {
    return {
      ok: false,
      remaining: prevCooked,
      state: current,
    };
  }
  return {
    ok: true,
    remaining: nextCookedCount,
    state: nextState,
    decrementedLoop: false,
    decrementedCooked: true,
  };
}

/**
 * Restores `count` (default 1) portions of `recipeId` back to the unified pantry
 * (`dishPantry` / `cookedPantry`), honoring exact store flags when provided so
 * asymmetric rollback never creates phantom stock in a previously empty map.
 */
export function restoreCookedPantryDish(
  recipeId: string,
  count = 1,
  options?: { restoreLoop?: boolean; restoreCooked?: boolean }
): boolean {
  const safeId = typeof recipeId === 'string' ? recipeId.trim() : '';
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (!safeId || !VALID_RECIPE_ID_SET.has(safeId) || safeCount <= 0) return false;

  const restoreLoop = options?.restoreLoop ?? true;
  const restoreCooked = options?.restoreCooked ?? true;
  if (!restoreLoop && !restoreCooked) return true;

  let loopSaved = true;
  let cookSaved = true;
  let prevLoopState: GameplayLoopState | null = null;
  if (restoreLoop) {
    const loopState = loadGameplayLoopState();
    prevLoopState = {
      ...loopState,
      dishPantry: { ...loopState.dishPantry },
    };
    const prevLoopCount = Object.prototype.hasOwnProperty.call(loopState.dishPantry, safeId)
      ? toSafeNonNegInt(loopState.dishPantry[safeId], 0)
      : 0;
    const nextLoopCount = Math.min(999, prevLoopCount + safeCount);
    const nextLoopState: GameplayLoopState = {
      ...loopState,
      dishPantry: {
        ...loopState.dishPantry,
        [safeId]: nextLoopCount,
      },
    };
    loopSaved = saveGameplayLoopState(nextLoopState);
    if (restoreCooked && !loopSaved) {
      return false;
    }
  }
  if (restoreCooked) {
    const current = loadCookingState();
    const cookedPantry = current.cookedPantry ?? {};
    const prevCookedCount = Object.prototype.hasOwnProperty.call(cookedPantry, safeId)
      ? toSafeNonNegInt(cookedPantry[safeId], 0)
      : 0;
    const nextCookedCount = Math.min(999, prevCookedCount + safeCount);
    const nextCookState = sanitizeCookingState({
      ...current,
      cookedPantry: {
        ...cookedPantry,
        [safeId]: nextCookedCount,
      },
    });
    cookSaved = saveCookingState(nextCookState);
    if (restoreLoop && loopSaved && !cookSaved && prevLoopState) {
      saveGameplayLoopState(prevLoopState);
    }
  }
  return loopSaved && cookSaved;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (
      typeof globalThis !== 'undefined' &&
      'localStorage' in globalThis &&
      globalThis.localStorage
    ) {
      return globalThis.localStorage;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted/private storage access errors.
  }
  return null;
}

function sanitizeMasteryStars(value: unknown): DishMasteryStars {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  if (value >= 3) return 3;
  if (value >= 2) return 2;
  return 1;
}

function sanitizeKitchenMasteryMap(value: unknown): KitchenMasteryMap {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: KitchenMasteryMap = {};
  for (const [key, rawEntry] of Object.entries(value as Record<string, unknown>)) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      continue;
    }
    const entry = rawEntry as Record<string, unknown>;
    const dishId =
      typeof entry.dishId === 'string' && entry.dishId.trim().length > 0
        ? entry.dishId.trim()
        : typeof key === 'string' && key.trim().length > 0
          ? key.trim()
          : '';
    if (!dishId || !VALID_RECIPE_ID_SET.has(dishId)) continue;
    const cookCount = toSafeNonNegInt(entry.cookCount, 0);
    if (cookCount <= 0) continue;
    const bestStars = sanitizeMasteryStars(entry.bestStars);
    const lastCookedAt = toSafeNonNegInt(entry.lastCookedAt, 0);
    out[dishId] = {
      dishId,
      cookCount,
      bestStars,
      lastCookedAt,
    };
  }
  return out;
}

export function loadKitchenMastery(): KitchenMasteryMap {
  try {
    const storage = getSafeLocalStorage();
    if (!storage) return {};
    const raw = storage.getItem(KITCHEN_MASTERY_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return sanitizeKitchenMasteryMap(parsed);
  } catch {
    return {};
  }
}

export function saveKitchenMastery(mastery: KitchenMasteryMap): KitchenMasteryMap {
  const sanitized = sanitizeKitchenMasteryMap(mastery);
  try {
    const storage = getSafeLocalStorage();
    if (storage) {
      storage.setItem(KITCHEN_MASTERY_STORAGE_KEY, JSON.stringify(sanitized));
    }
  } catch {
    // Ignore quota or private-mode errors gracefully.
  }
  return sanitized;
}

export function recordDishCooked(
  dishId: string,
  stars: DishMasteryStars = 1,
  now: number = Date.now()
): KitchenMasteryMap {
  const current = loadKitchenMastery();
  const safeId = typeof dishId === 'string' ? dishId.trim() : '';
  if (!safeId || !VALID_RECIPE_ID_SET.has(safeId)) return current;

  const safeStars = sanitizeMasteryStars(stars);
  const prev = current[safeId];
  const nextRecord: DishMasteryRecord = {
    dishId: safeId,
    cookCount: addSafeNonNegInt(prev?.cookCount ?? 0, 1),
    bestStars: prev
      ? (Math.max(prev.bestStars, safeStars) as DishMasteryStars)
      : safeStars,
    lastCookedAt: toSafeNonNegInt(now, Date.now()),
  };

  return saveKitchenMastery({
    ...current,
    [safeId]: nextRecord,
  });
}

export function computeKitchenMasterySummary(
  mastery?: KitchenMasteryMap
): KitchenMasterySummary {
  const map = mastery ?? loadKitchenMastery();
  const seenValidDishes = new Set<string>();
  let discoveredDishes = 0;
  let threeStarDishes = 0;
  let totalCooked = 0;

  for (const [key, rec] of Object.entries(map)) {
    if (!rec || typeof rec !== 'object') continue;
    const dishId =
      typeof rec.dishId === 'string' && rec.dishId.trim().length > 0
        ? rec.dishId.trim()
        : key.trim();
    if (!dishId || !VALID_RECIPE_ID_SET.has(dishId) || seenValidDishes.has(dishId)) {
      continue;
    }
    const count = toSafeNonNegInt(rec.cookCount, 0);
    if (count <= 0) continue;
    seenValidDishes.add(dishId);
    discoveredDishes += 1;
    totalCooked = addSafeNonNegInt(totalCooked, count);
    if (
      typeof rec.bestStars === 'number' &&
      Number.isFinite(rec.bestStars) &&
      rec.bestStars >= 3
    ) {
      threeStarDishes += 1;
    }
  }

  return {
    discoveredDishes,
    threeStarDishes,
    totalDishes: COOKING_RECIPES.length,
    totalCooked,
  };
}

// ---------------------------------------------------------------------------
// 5. Lookups, Rewards & Outcome Recording
// ---------------------------------------------------------------------------

export function getCookingRecipeById(recipeId: string): CookingRecipeDef | undefined {
  return COOKING_RECIPES.find((r) => r.id === recipeId);
}

export function getChefTitle(totalCooked: number): ChefTitleInfo {
  const safeCount = toSafeNonNegInt(totalCooked, 0);
  let matched = CHEF_TITLE_TIERS[0];
  for (const tier of CHEF_TITLE_TIERS) {
    if (safeCount >= tier.minCooked) {
      matched = tier;
    }
  }
  return matched;
}

function isValidCookGrade(grade: unknown): grade is CookGrade {
  return (
    typeof grade === 'string' &&
    Object.prototype.hasOwnProperty.call(COOK_GRADE_META, grade)
  );
}

function isValidCookAction(action: unknown): action is CookAction {
  return (
    action === 'sell' ||
    action === 'pantry' ||
    action === 'giftPet' ||
    action === 'feed'
  );
}

export function computeDishRewards(
  recipe: CookingRecipeDef,
  grade: CookGrade
): DishRewardPreview {
  const safeGrade: CookGrade = isValidCookGrade(grade) ? grade : 'ok';
  const meta = COOK_GRADE_META[safeGrade];
  const cookingSellMult = getActiveFriendPerks().cookingSellMult;
  const sellCoins = Math.round(
    recipe.baseSellCoins * meta.sellMultiplier * cookingSellMult
  );
  const netProfit = sellCoins - recipe.ingredientCost;
  const petXp = Math.round(recipe.petXp * meta.petXpMultiplier);
  const rawTip =
    Math.max(2, Math.round(recipe.ingredientCost * 0.25)) +
    (safeGrade === 'perfect' ? 2 : safeGrade === 'good' ? 1 : 0);
  const tastingTipCoins = Math.min(Math.max(1, recipe.ingredientCost - 2), rawTip);
  const chefXp = RARITY_CHEF_XP_BASE[recipe.rarity] + meta.chefXpBonus;

  return {
    sellCoins,
    netProfit,
    petXp,
    tastingTipCoins,
    chefXp,
  };
}

/**
 * Pays the recipe's ingredient cost from the unified Town Honey Coin wallet
 * when the player ignites the stove (`开火烹饪`).
 */
export function startCookingRecipe(recipeId: string): StartCookingResult {
  const recipe = getCookingRecipeById(recipeId);
  const currentCoins = getTownHoneyCoins();
  if (!recipe) {
    return {
      ok: false,
      reason: 'unknown_recipe',
      coinsSpent: 0,
      coinsLeft: currentCoins,
    };
  }
  if (isSeafoodRecipe(recipeId) && getFreshFishStock() > 0) {
    if (!consumeFreshFishForCooking(recipeId)) {
      return {
        ok: false,
        reason: 'save_failed',
        recipe,
        coinsSpent: 0,
        coinsLeft: currentCoins,
      };
    }
    return {
      ok: true,
      recipe,
      coinsSpent: 0,
      coinsLeft: currentCoins,
      usedFreshFish: true,
      usedFreshCrop: false,
      usedFreshIngredient: true,
    };
  }
  if (isFarmProduceRecipe(recipeId) && getFreshCropStock() > 0) {
    if (!consumeFreshCropForCooking()) {
      return {
        ok: false,
        reason: 'save_failed',
        recipe,
        coinsSpent: 0,
        coinsLeft: currentCoins,
      };
    }
    return {
      ok: true,
      recipe,
      coinsSpent: 0,
      coinsLeft: currentCoins,
      usedFreshFish: false,
      usedFreshCrop: true,
      usedFreshIngredient: true,
    };
  }
  if (currentCoins < recipe.ingredientCost) {
    return {
      ok: false,
      reason: 'insufficient_coins',
      recipe,
      coinsSpent: 0,
      coinsLeft: currentCoins,
    };
  }
  const spendRes = tryAddTownHoneyCoins(-recipe.ingredientCost);
  if (recipe.ingredientCost > 0 && !spendRes.ok) {
    return {
      ok: false,
      reason: 'save_failed',
      recipe,
      coinsSpent: 0,
      coinsLeft: currentCoins,
    };
  }
  return {
    ok: true,
    recipe,
    coinsSpent: recipe.ingredientCost,
    coinsLeft: spendRes.coins,
    usedFreshFish: false,
    usedFreshCrop: false,
    usedFreshIngredient: false,
  };
}

/**
 * Refunds ingredient cost (or fresh fish / fresh crop stock) if the player cancels an active stove cook cleanly.
 */
export function refundCookingIngredients(
  recipeId: string,
  usedFreshFish = false,
  usedFreshCrop = false
): number {
  const recipe = getCookingRecipeById(recipeId);
  if (!recipe) return getTownHoneyCoins();
  if (usedFreshFish) {
    const st = loadGameplayLoopState();
    const currentStock =
      typeof st.freshFishStock === 'number' && Number.isFinite(st.freshFishStock)
        ? Math.max(0, Math.floor(st.freshFishStock))
        : getFreshFishStock();
    st.freshFishStock = Math.min(999, currentStock + 1);
    saveGameplayLoopState(st);
    return getTownHoneyCoins();
  }
  if (usedFreshCrop) {
    const st = loadGameplayLoopState() as GameplayLoopState & { freshCropStock?: number };
    const currentStock =
      typeof st.freshCropStock === 'number' && Number.isFinite(st.freshCropStock)
        ? Math.max(0, Math.floor(st.freshCropStock))
        : getFreshCropStock();
    st.freshCropStock = Math.min(999, currentStock + 1);
    saveGameplayLoopState(st);
    return getTownHoneyCoins();
  }
  return tryAddTownHoneyCoins(recipe.ingredientCost, {
    skipArcadeMultiplier: true,
  }).coins;
}

/**
 * Records a completed dish outcome (`sell`, `pantry`, or `giftPet`/`feed`):
 * - `'perfect'` multiplies sell payout by `1.45×` and pet XP by `1.4×`
 * - `'sell'` earns full retail profit for the first `8` sold dishes each day; extra sales
 *   refund ingredient cost + Chef XP (no free duplicate pantry dish!)
 * - `'pantry'` packs `1` dish (or `2` with `sakura_gazebo` built) into `dishPantry` for
 *   Friend Gifting (+90/+140 Bond XP) and Pre-Run Dungeon Meal Buffs
 * - `'giftPet'` / `'feed'` feeds the player's pet, awards level-up gift coins if leveled up,
 *   and grants a small tasting tip
 */
export function recordCookOutcome(
  recipeId: string,
  grade: CookGrade,
  action: CookAction,
  options?: RecordCookOutcomeOptions
): CookOutcomeResult {
  const recipe = getCookingRecipeById(recipeId);

  if (!recipe || !isValidCookGrade(grade) || !isValidCookAction(action)) {
    const currentState = loadCookingState();
    const prevChefTitle = getChefTitle(currentState.totalCooked);
    const prevSellStatus = getTodayCookSellStatus(currentState);
    const safeGrade: CookGrade = isValidCookGrade(grade) ? grade : 'ok';
    const safeAction: CookAction = isValidCookAction(action) ? action : 'sell';
    return {
      ok: false,
      reason: !recipe
        ? 'unknown_recipe'
        : !isValidCookGrade(grade)
          ? 'invalid_grade'
          : 'invalid_action',
      ...(recipe ? { recipe } : {}),
      grade: safeGrade,
      action: safeAction,
      state: currentState,
      isFirstCook: false,
      isFirstPerfect: false,
      coinsEarned: 0,
      tastingTipCoins: 0,
      levelUpGiftCoins: 0,
      coinsTotal: getTownHoneyCoins(),
      chefXpGained: 0,
      prevChefTitle,
      nextChefTitle: prevChefTitle,
      chefTitleUpgraded: false,
      petXpGained: 0,
      petLeveledUp: false,
      pantryAddedCount: 0,
      sellCapped: false,
      dailySellRemaining: prevSellStatus.remainingToday,
    };
  }

  ensureLegacyPantryMigrationSettled();
  const currentState = loadCookingState();
  const prevChefTitle = getChefTitle(currentState.totalCooked);
  const prevSellStatus = getTodayCookSellStatus(currentState);

  const rewards = computeDishRewards(recipe, grade);
  const prevCookCount = currentState.cookedCounts[recipe.id] ?? 0;
  const prevPerfectCount = currentState.perfectCounts[recipe.id] ?? 0;
  const isFirstCook = prevCookCount === 0;
  const isFirstPerfect = grade === 'perfect' && prevPerfectCount === 0;

  const nextCookedCounts: Record<string, number> = {
    ...currentState.cookedCounts,
    [recipe.id]: prevCookCount + 1,
  };
  const nextPerfectCounts: Record<string, number> =
    grade === 'perfect'
      ? {
          ...currentState.perfectCounts,
          [recipe.id]: prevPerfectCount + 1,
        }
      : { ...currentState.perfectCounts };
  const baseCookedPantry: Record<string, number> = {
    ...(currentState.cookedPantry ?? {}),
  };

  const buildSaveFailedResult = (): CookOutcomeResult => ({
    ok: false,
    reason: 'save_failed',
    recipe,
    grade,
    action,
    state: currentState,
    isFirstCook: false,
    isFirstPerfect: false,
    coinsEarned: 0,
    tastingTipCoins: 0,
    levelUpGiftCoins: 0,
    coinsTotal: getTownHoneyCoins(),
    chefXpGained: 0,
    prevChefTitle,
    nextChefTitle: prevChefTitle,
    chefTitleUpgraded: false,
    petXpGained: 0,
    petLeveledUp: false,
    pantryAddedCount: 0,
    sellCapped: false,
    dailySellRemaining: prevSellStatus.remainingToday,
  });

  const recordMasteryIfEnabled = () => {
    if (!options?.skipMastery) {
      const masteryStars: DishMasteryStars =
        options?.stars ??
        (grade === 'perfect' ? 3 : grade === 'good' ? 2 : 1);
      recordDishCooked(recipe.id, masteryStars);
    }
  };

  if (action === 'sell') {
    const today = getCookingLocalDateStr();
    const sellCapped = prevSellStatus.usedToday >= DAILY_COOK_SELL_PROFIT_LIMIT;
    const nextUsedToday = prevSellStatus.usedToday + 1;
    const nextSellDate =
      isValidCalendarDateKey(currentState.dailySellDate) &&
      currentState.dailySellDate > today
        ? currentState.dailySellDate
        : today;
    const nextState = sanitizeCookingState({
      cookedCounts: nextCookedCounts,
      perfectCounts: nextPerfectCounts,
      cookedPantry: baseCookedPantry,
      totalCooked: currentState.totalCooked + 1,
      chefXp: currentState.chefXp + rewards.chefXp,
      dailySellDate: nextSellDate,
      dailySellCount: nextUsedToday,
    });
    if (!saveCookingState(nextState)) {
      return buildSaveFailedResult();
    }
    const effectivePaidCost =
      typeof options?.paidIngredientCost === 'number' &&
      Number.isFinite(options.paidIngredientCost)
        ? Math.min(recipe.ingredientCost, Math.max(0, Math.floor(options.paidIngredientCost)))
        : options?.usedFreshIngredient
          ? 0
          : recipe.ingredientCost;
    const payoutCoins = sellCapped ? effectivePaidCost : rewards.sellCoins;
    let coinsEarned = 0;
    let coinsTotal = getTownHoneyCoins();
    if (payoutCoins > 0) {
      const credit = tryAddTownHoneyCoins(payoutCoins, { skipArcadeMultiplier: true });
      if (!credit.ok) {
        saveCookingState(currentState);
        return buildSaveFailedResult();
      }
      coinsEarned = credit.appliedDelta;
      coinsTotal = credit.coins;
    }
    recordDailyLoopPillar('cooking');
    recordMasteryIfEnabled();
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {
        // ignore post-write event dispatch errors
      }
    }
    const nextChefTitle = getChefTitle(nextState.totalCooked);
    const chefTitleUpgraded = nextChefTitle.title !== prevChefTitle.title;
    const dailySellRemaining = Math.max(0, DAILY_COOK_SELL_PROFIT_LIMIT - nextUsedToday);

    return {
      ok: true,
      recipe,
      grade,
      action,
      state: nextState,
      isFirstCook,
      isFirstPerfect,
      coinsEarned,
      tastingTipCoins: 0,
      levelUpGiftCoins: 0,
      coinsTotal,
      chefXpGained: rewards.chefXp,
      prevChefTitle,
      nextChefTitle,
      chefTitleUpgraded,
      petXpGained: 0,
      petLeveledUp: false,
      pantryAddedCount: 0,
      sellCapped,
      dailySellRemaining,
    };
  }

  if (action === 'pantry') {
    const loopBefore = loadGameplayLoopState();
    const beforeCount = loopBefore.dishPantry[recipe.id] ?? 0;
    const gazeboBonus = loopBefore.builtProjects.includes('sakura_gazebo') ? 1 : 0;
    const nextDishCount = Math.min(999, beforeCount + 1 + gazeboBonus);
    const pantryAddedCount = Math.max(0, nextDishCount - beforeCount);
    const nextLoopState: GameplayLoopState = {
      ...loopBefore,
      dishPantry: {
        ...loopBefore.dishPantry,
        [recipe.id]: nextDishCount,
      },
    };
    const nextCookedPantry: Record<string, number> = {
      ...baseCookedPantry,
      ...(nextDishCount > 0 ? { [recipe.id]: nextDishCount } : {}),
    };
    const nextState = sanitizeCookingState({
      cookedCounts: nextCookedCounts,
      perfectCounts: nextPerfectCounts,
      cookedPantry: nextCookedPantry,
      totalCooked: currentState.totalCooked + 1,
      chefXp: currentState.chefXp + rewards.chefXp,
      dailySellDate: currentState.dailySellDate,
      dailySellCount: currentState.dailySellCount,
    });
    if (!saveGameplayLoopState(nextLoopState)) {
      return buildSaveFailedResult();
    }
    if (!saveCookingState(nextState)) {
      saveGameplayLoopState(loopBefore);
      return buildSaveFailedResult();
    }
    recordDailyLoopPillar('cooking');
    recordMasteryIfEnabled();
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {
        // ignore post-write event dispatch errors
      }
    }
    const nextChefTitle = getChefTitle(nextState.totalCooked);
    const chefTitleUpgraded = nextChefTitle.title !== prevChefTitle.title;

    return {
      ok: true,
      recipe,
      grade,
      action,
      state: nextState,
      isFirstCook,
      isFirstPerfect,
      coinsEarned: 0,
      tastingTipCoins: 0,
      levelUpGiftCoins: 0,
      coinsTotal: getTownHoneyCoins(),
      chefXpGained: rewards.chefXp,
      prevChefTitle,
      nextChefTitle,
      chefTitleUpgraded,
      petXpGained: 0,
      petLeveledUp: false,
      pantryAddedCount,
      sellCapped: false,
      dailySellRemaining: prevSellStatus.remainingToday,
    };
  }

  // action === 'giftPet' | 'feed'
  const petState = loadPetBondState();
  const prevPetLevelInfo = getPetLevelInfo(petState.xp);
  const petPrevLevel = prevPetLevelInfo.level;
  const nextPetXp = petState.xp + rewards.petXp;
  const nextPetLevelInfo = getPetLevelInfo(nextPetXp);
  const petLeveledUp = nextPetLevelInfo.level > petPrevLevel;

  let levelUpGiftCoins = 0;
  if (petLeveledUp) {
    for (let lv = petPrevLevel + 1; lv <= nextPetLevelInfo.level; lv++) {
      levelUpGiftCoins += getLevelGiftCoins(lv);
    }
  }

  const nextMood: PetMood =
    grade === 'perfect' || petLeveledUp
      ? 'ecstatic'
      : petState.mood === 'ecstatic'
        ? 'ecstatic'
        : 'happy';

  const petSaveRes = trySavePetBondState(
    {
      ...petState,
      xp: nextPetXp,
      level: nextPetLevelInfo.level,
      feedsCount: petState.feedsCount + 1,
      lastCareDate: preserveFuturePetDate(petState.lastCareDate, getTodayDateKey()),
      mood: nextMood,
    },
    { markExplored: false, emitEvent: false }
  );
  if (!petSaveRes.ok) {
    return buildSaveFailedResult();
  }

  const nextState = sanitizeCookingState({
    cookedCounts: nextCookedCounts,
    perfectCounts: nextPerfectCounts,
    cookedPantry: baseCookedPantry,
    totalCooked: currentState.totalCooked + 1,
    chefXp: currentState.chefXp + rewards.chefXp,
    dailySellDate: currentState.dailySellDate,
    dailySellCount: currentState.dailySellCount,
  });
  if (!saveCookingState(nextState)) {
    trySavePetBondState(petState, { markExplored: false, emitEvent: false });
    return buildSaveFailedResult();
  }

  const totalBonusCoins = rewards.tastingTipCoins + levelUpGiftCoins;
  let coinsEarned = 0;
  let coinsTotal = getTownHoneyCoins();
  if (totalBonusCoins > 0) {
    const credit = tryAddTownHoneyCoins(totalBonusCoins, { skipArcadeMultiplier: true });
    if (!credit.ok) {
      saveCookingState(currentState);
      trySavePetBondState(petState, { markExplored: false, emitEvent: false });
      return buildSaveFailedResult();
    }
    coinsEarned = credit.appliedDelta;
    coinsTotal = credit.coins;
  }

  if (
    petSaveRes.state.feedsCount +
      petSaveRes.state.brushesCount +
      petSaveRes.state.playsCount >
      0 ||
    petSaveRes.state.xp > 0
  ) {
    markExplorationDone('pet');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dongdong:pet-bond-changed'));
    window.dispatchEvent(new CustomEvent('dongdong:achievement-check'));
  }

  recordDailyLoopPillar('cooking');
  recordMasteryIfEnabled();
  const nextChefTitle = getChefTitle(nextState.totalCooked);
  const chefTitleUpgraded = nextChefTitle.title !== prevChefTitle.title;

  const reactions = PET_TASTING_REACTIONS[grade];
  const petReactionLine =
    reactions[Math.floor(Math.random() * reactions.length)];

  return {
    ok: true,
    recipe,
    grade,
    action,
    state: nextState,
    isFirstCook,
    isFirstPerfect,
    coinsEarned,
    tastingTipCoins: rewards.tastingTipCoins,
    levelUpGiftCoins,
    coinsTotal,
    chefXpGained: rewards.chefXp,
    prevChefTitle,
    nextChefTitle,
    chefTitleUpgraded,
    petXpGained: rewards.petXp,
    petState: petSaveRes.state,
    petLevelInfo: nextPetLevelInfo,
    petPrevLevel,
    petLeveledUp,
    petReactionLine,
    pantryAddedCount: 0,
    sellCapped: false,
    dailySellRemaining: prevSellStatus.remainingToday,
  };
}
