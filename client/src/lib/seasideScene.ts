/**
 * 《潮汐灯塔海滨镇》 (Tidal Lighthouse Seaside Town)
 * Koi-Fish-Density Micro-Pixel Scene Renderer, Collectibles, Save State & Scenic Train Window
 *
 * All light beams, water glints, and lantern halos use
 * crisp layered translucent alpha polygons & pixel stipples for silky 60fps.
 */

import type { CharacterConfig, PetConfig } from './character';
import type { ZoneCollisionMap } from './collision';
import type { SkyMode } from '../components/PixelCabinExterior';
import { drawHdSceneBackdrop } from './hdSceneBackdrop';
import {
  drawHdSceneLiveMotion,
  drawIndependentBobbingBoat,
  drawRisingSteamPlumes,
  resolveCanonicalTrainVisuals,
} from './hdSceneLiveMotion';
import { drawModularSpriteBottom } from './modularHdSprites';
import {
  disposeSteppedWaterCache,
  drawSteppedPixelWaterSurface,
} from './steppedPixelWater';
import type { TownSeason } from './townSeason';
import { isValidCalendarDateKey, type RarityTier } from './townEconomy';
import { getPetBondBonus } from './petBonding';
import { getActiveFriendPerks, loadGameplayLoopState } from './townGameplayLoop';
import { drawWorldCharacter, drawWorldPet, hash2d } from './pixelRenderer';
import { drawNb3Sprite } from './nb3SpriteEngine';
import { drawPetSpeechBubble } from './petEmotes';
import { drawPlayerEmote, type ActivePlayerEmote } from './playerEmotes';
import { getEquippedTrainSkin } from './anomalyTrainData';
import { loadGameSettings } from './gameSettings';
import {
  applyPixelcoreSceneLighting,
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';

function applySeasideLighting(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  preset: PixelcoreLightingPreset,
  reducedMotion: boolean
): void {
  if (!reducedMotion) {
    applyPixelcoreSceneLighting(ctx, SEASIDE_W, SEASIDE_H, timeSec, preset);
    return;
  }
  const calmPreset: PixelcoreLightingPreset = preset.pools
    ? {
        ...preset,
        pools: preset.pools.map((pool) => (pool.flicker ? { ...pool, flicker: 0 } : pool)),
      }
    : preset;
  applyPixelcoreSceneLighting(ctx, SEASIDE_W, SEASIDE_H, 0, calmPreset);
}
import { drawGraniteBoulder } from './newOutdoorScenes';
import {
  disposeFoliageCache,
  drawCachedFoliageCanopy,
  drawGnarledBranch,
  type FoliagePalette,
} from './pixelFoliageEngine';
import { EDITION } from './editionConfig';

export const SEASIDE_W = 640;
export const SEASIDE_H = 360;
export const SEASIDE_SAVE_KEY = 'dongdong_seaside_save_v1';

// ============================================================================
// 1. Collectibles, Deep-Sea Fish, Café Dishes & Starry Wish Fortunes
// ============================================================================

export interface SeasideTreasureDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: RarityTier;
  readonly coins: number;
  readonly lore: string;
  readonly accent: string;
}

export const SEASIDE_TREASURES: readonly SeasideTreasureDef[] = [
  {
    id: 'blue_hermit_crab',
    name: '蓝纹寄居蟹',
    emoji: '◆',
    rarity: 'common',
    coins: 6,
    lore: '背着青花釉纹小螺壳的害羞寄居蟹，看到人会举起小钳子打招呼。',
    accent: '#38bdf8',
  },
  {
    id: 'clown_starfish',
    name: '小丑海星',
    emoji: '★',
    rarity: 'common',
    coins: 5,
    lore: '橘白相间的五角小海星，晒太阳时会把角尖卷成可爱的笑脸。',
    accent: '#fb923c',
  },
  {
    id: 'coral_branch',
    name: '珊瑚枝',
    emoji: '✦',
    rarity: 'common',
    coins: 8,
    lore: '退潮后留在白沙上的嫣红珊瑚小枝，凑近还能嗅到清冽海盐香。',
    accent: '#fb7185',
  },
  {
    id: 'rainbow_conch',
    name: '彩虹海螺',
    emoji: '◈',
    rarity: 'rare',
    coins: 12,
    lore: '在阳光下折射七彩珠光的旋纹海螺，贴在耳边能听见灯塔潮声。',
    accent: '#f472b6',
  },
  {
    id: 'starlight_seaglass',
    name: '星辰海玻璃',
    emoji: '◇',
    rarity: 'rare',
    coins: 14,
    lore: '被海浪温柔打磨百年的蔚蓝玻璃砾，内部封印着碎星般的气泡。',
    accent: '#22d3ee',
  },
  {
    id: 'amber_urchin_shell',
    name: '琥珀海胆壳',
    emoji: '◎',
    rarity: 'rare',
    coins: 13,
    lore: '蜜糖色半透明海胆空壳，对称花纹宛如精雕的像素星盘。',
    accent: '#f59e0b',
  },
  {
    id: 'moonlight_oyster',
    name: '月光牡蛎',
    emoji: '✧',
    rarity: 'rare',
    coins: 15,
    lore: '只在潮汐交替时微张的银蓝牡蛎，内壁泛着如满月般的柔和银晕。',
    accent: '#93c5fd',
  },
  {
    id: 'pink_pearl_shell',
    name: '粉红珍珠贝',
    emoji: '◉',
    rarity: 'epic',
    coins: 18,
    lore: '藏着一颗樱花粉圆润珍珠的珍稀贝壳，连海獭店长阿浪都赞叹不已。',
    accent: '#f9a8d4',
  },
  {
    id: 'drift_bottle_letter',
    name: '漂流瓶情书',
    emoji: '❖',
    rarity: 'epic',
    coins: 20,
    lore: '塞着软木塞的翡翠玻璃瓶，里面写着：「愿下一班海滨专列，载你驶向晴空。」',
    accent: '#34d399',
  },
  {
    id: 'golden_scallop',
    name: '黄金扇贝',
    emoji: '✦',
    rarity: 'epic',
    coins: 21,
    lore: '每一道扇肋都镶着日光金边的稀有扇贝，是海滨渔民心中的幸运符。',
    accent: '#fbbf24',
  },
  {
    id: 'mini_lighthouse_badge',
    name: '迷你灯塔徽章',
    emoji: '★',
    rarity: 'legendary',
    coins: 24,
    lore: '第一代守塔人遗落在潮池中的珐琅铜徽章，红白漆面依旧崭新发亮。',
    accent: '#ef4444',
  },
  {
    id: 'poseidon_tear_crystal',
    name: '海神泪晶',
    emoji: '◈',
    rarity: 'legendary',
    coins: 25,
    lore: '传说在千年蓝眼泪潮汐中凝结的深海秘晶，握在掌心能感受温柔潮律。',
    accent: '#60a5fa',
  },
];

export interface SeasideFishDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: RarityTier;
  readonly difficulty: 1 | 2 | 3 | 4 | 5;
  readonly coins: number;
  readonly sizeCm: readonly [number, number];
  readonly lore: string;
  readonly bodyColor: string;
  readonly finColor: string;
}

export const SEASIDE_FISH: readonly SeasideFishDef[] = [
  {
    id: 'silver_sardine',
    name: '银鳞沙丁鱼',
    emoji: '◆',
    rarity: 'common',
    difficulty: 1,
    coins: 8,
    sizeCm: [12, 22],
    lore: '成群跃出浪花的银亮小鱼，日光下像洒在海面的碎锡纸。',
    bodyColor: '#cbd5e1',
    finColor: '#94a3b8',
  },
  {
    id: 'coral_clownfish',
    name: '珊瑚小丑鱼',
    emoji: '◈',
    rarity: 'common',
    difficulty: 1,
    coins: 10,
    sizeCm: [8, 16],
    lore: '栈桥木桩海葵丛中的小住客，圆滚滚地吐着连串小泡泡。',
    bodyColor: '#fb923c',
    finColor: '#ffffff',
  },
  {
    id: 'moonlight_ribbonfish',
    name: '月光带鱼',
    emoji: '◇',
    rarity: 'common',
    difficulty: 2,
    coins: 12,
    sizeCm: [45, 96],
    lore: '修长如银丝缎带的海鱼，每当灯塔光束掠过便会跃水追光。',
    bodyColor: '#e2e8f0',
    finColor: '#60a5fa',
  },
  {
    id: 'rainbow_snapper',
    name: '彩虹鲷鱼',
    emoji: '✦',
    rarity: 'rare',
    difficulty: 2,
    coins: 16,
    sizeCm: [24, 48],
    lore: '鳞片流转粉橘与天青渐变的贵族海鲷，拉线时手感灵巧有劲。',
    bodyColor: '#f472b6',
    finColor: '#38bdf8',
  },
  {
    id: 'golden_seahorse',
    name: '黄金海马',
    emoji: '★',
    rarity: 'rare',
    difficulty: 3,
    coins: 19,
    sizeCm: [10, 20],
    lore: '尾巴紧紧勾住海草的耀金小海马，据说遇见它一整周都会好运连连。',
    bodyColor: '#fbbf24',
    finColor: '#fef08a',
  },
  {
    id: 'deep_thunder_eel',
    name: '深海雷鳗',
    emoji: '✦',
    rarity: 'rare',
    difficulty: 3,
    coins: 22,
    sizeCm: [65, 132],
    lore: '潜伏在灯塔暗礁下的靛蓝海鳗，背脊闪动着微弱的青蓝电弧光点。',
    bodyColor: '#3b82f6',
    finColor: '#67e8f9',
  },
  {
    id: 'astral_jellyfish',
    name: '发光星穹水母',
    emoji: '✧',
    rarity: 'epic',
    difficulty: 3,
    coins: 24,
    sizeCm: [18, 44],
    lore: '伞盖内漂浮着微型银河的半透明水母，夜晚会伴随灯塔一明一暗。',
    bodyColor: '#c084fc',
    finColor: '#67e8f9',
  },
  {
    id: 'spotted_manta',
    name: '斑点魔鬼鱼',
    emoji: '❖',
    rarity: 'epic',
    difficulty: 4,
    coins: 26,
    sizeCm: [78, 165],
    lore: '展翅如海风风筝的温柔蝠鲼，喜欢在渔船阴影下优雅滑翔。',
    bodyColor: '#1e3a5f',
    finColor: '#bae6fd',
  },
  {
    id: 'bluefin_tuna',
    name: '蓝鳍金枪鱼',
    emoji: '◆',
    rarity: 'epic',
    difficulty: 4,
    coins: 28,
    sizeCm: [92, 188],
    lore: '深海冲刺冠军！拉杆时鱼线嗡嗡作响，阿浪看到会激动得直鼓掌。',
    bodyColor: '#1d4ed8',
    finColor: '#facc15',
  },
  {
    id: 'legendary_baby_beluga',
    name: '传说白鲸宝宝',
    emoji: '★',
    rarity: 'legendary',
    difficulty: 5,
    coins: 35,
    sizeCm: [165, 260],
    lore: '会吹出爱心水环的圆润小白鲸，只是好奇咬了咬鱼钩，合影后欢快游回大海！',
    bodyColor: '#f8fafc',
    finColor: '#bae6fd',
  },
];

export interface SeasideDishDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly tagline: string;
  readonly tasteNote: string;
  readonly otterQuote: string;
  readonly accent: string;
}

export const SEASIDE_DISHES: readonly SeasideDishDef[] = [
  {
    id: 'sea_salt_caramel_pudding',
    name: '海盐焦糖布丁',
    emoji: '◆',
    tagline: '灯塔手摇奶油 × 初晒潮汐海盐',
    tasteNote: '勺尖轻触微微颤动，焦糖微苦与海盐回甘在舌尖化作温暖海风。',
    otterQuote: '阿浪拍着小肚子笑眯眯：“嘿嘿，这颗海盐粒是我今早迎着朝阳筛出来的哟！”',
    accent: '#f59e0b',
  },
  {
    id: 'garlic_grilled_scallop',
    name: '炭烤蒜蓉扇贝',
    emoji: '◈',
    tagline: '现捞大扇贝 × 金黄蒜香黄油',
    tasteNote: '炭火滋滋作响，鲜甜贝汁混着蒜蓉青葱香气瞬间抚慰旅途疲惫。',
    otterQuote: '阿浪颠起小铁铲：“趁热吃呀！连码头上的海鸥都天天盯着我的烤架流口水呢！”',
    accent: '#fb923c',
  },
  {
    id: 'lime_breeze_soda',
    name: '青柠海风气泡饮',
    emoji: '✦',
    tagline: '蓝柑橘气泡 × 鲜榨香水青柠',
    tasteNote: '澄澈海蓝气泡在杯壁噼啪升腾，薄荷与青柠带来一阵冰爽浪花。',
    otterQuote: '阿浪递来条纹吸管：“喝完这杯，就像把整片晴空海湾都装进口袋啦！”',
    accent: '#06b6d4',
  },
  {
    id: 'lighthouse_prawn_udon',
    name: '灯塔鲜虾乌冬',
    emoji: '★',
    tagline: '昆布柴鱼鲜汤 × 弹牙海虾天妇罗',
    tasteNote: '热气腾腾的鲜香高汤配上脆爽鲜虾，夜风吹拂栈桥时最治愈的暖胃一碗。',
    otterQuote: '阿浪认真系好围裙：“晚上看灯塔光束容易着凉，吃碗热乌冬再出发吧！”',
    accent: '#ef4444',
  },
];

export const SEASIDE_WISH_FORTUNES: readonly string[] = [
  '灯塔的暖光穿透薄雾：你期待已久的小确幸，正顺着下一阵顺风靠岸。',
  '潮汐带来银色星砂：今天非常适合放慢脚步，在灵感与好奇之间轻松漫步。',
  '海鸥掠过红白塔尖：勇于开启的新尝试会收获意想不到的喝彩与好消息。',
  '海风轻拂蔚蓝站牌：每一段用心走过的里程，都会在未来连成闪亮的海岸线。',
  '浪花托起一枚粉红贝壳：温柔待己与认真热爱，将为你吸引最合拍的伙伴。',
  '星河倒映在深海栈桥：沉下心来打磨的小目标，很快就会迎来破浪高光时刻。',
  '观海专列鸣响清脆汽笛：保持童心与松弛感，前方站台藏着超赞的惊喜彩蛋！',
];

// ============================================================================
// 2. Persistent Save State (`dongdong_seaside_save_v1`)
// ============================================================================

export interface SeasideFishRecord {
  count: number;
  bestCm: number;
}

export interface SeasideSaveState {
  treasures: Record<string, number>;
  caughtFish: Record<string, SeasideFishRecord>;
  lastWishDate: string | null;
  lastWishFortune: string | null;
  cafeTreatDate: string | null;
  cafeTreatCountToday: number;
  beachcombDate?: string;
  beachcombRewardedToday?: number;
  tastedDishes: Record<string, number>;
  totalBeachcombs: number;
  totalCatches: number;
}

export const SEASIDE_CAFE_MAX_REWARDED_PER_DAY = 2;
export const MAX_DAILY_BEACHCOMB_REWARDS = 15;

export function getSeasideTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeDefaultSeasideSave(): SeasideSaveState {
  return {
    treasures: {},
    caughtFish: {},
    lastWishDate: null,
    lastWishFortune: null,
    cafeTreatDate: null,
    cafeTreatCountToday: 0,
    beachcombDate: undefined,
    beachcombRewardedToday: 0,
    tastedDishes: {},
    totalBeachcombs: 0,
    totalCatches: 0,
  };
}

const VALID_TREASURE_IDS: ReadonlySet<string> = new Set(
  SEASIDE_TREASURES.map((item) => item.id)
);
const VALID_SEASIDE_FISH_IDS: ReadonlySet<string> = new Set(
  SEASIDE_FISH.map((fish) => fish.id)
);
const VALID_CAFE_DISH_IDS: ReadonlySet<string> = new Set(
  SEASIDE_DISHES.map((dish) => dish.id)
);

function sanitizePositiveIntMap(
  raw: unknown,
  allowedIds?: ReadonlySet<string>
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
    if (allowedIds && !allowedIds.has(k)) continue;
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const n =
      typeof v === 'number' && Number.isFinite(v)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(v)))
        : 0;
    if (n > 0) out[k] = n;
  }
  return out;
}

function sanitizeFishMap(raw: unknown): Record<string, SeasideFishRecord> {
  const out: Record<string, SeasideFishRecord> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
    if (!VALID_SEASIDE_FISH_IDS.has(k)) continue;
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const obj = v as { count?: unknown; bestCm?: unknown };
    const count =
      typeof obj.count === 'number' && Number.isFinite(obj.count)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(obj.count)))
        : 0;
    const bestCm =
      typeof obj.bestCm === 'number' && Number.isFinite(obj.bestCm)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.round(obj.bestCm)))
        : 10;
    if (count > 0) out[k] = { count, bestCm };
  }
  return out;
}

function isActiveSeasideDate(storedDate: unknown, today: string): storedDate is string {
  return isValidCalendarDateKey(storedDate) && storedDate >= today;
}

export function loadSeasideSave(): SeasideSaveState {
  if (typeof window === 'undefined') return makeDefaultSeasideSave();
  try {
    const raw = window.localStorage.getItem(SEASIDE_SAVE_KEY);
    if (!raw) return makeDefaultSeasideSave();
    const parsed = JSON.parse(raw) as Partial<SeasideSaveState> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return makeDefaultSeasideSave();
    }
    const today = getSeasideTodayKey();
    const sameCafeDay = isActiveSeasideDate(parsed.cafeTreatDate, today);
    const sameBeachcombDay = isActiveSeasideDate(parsed.beachcombDate, today);
    return {
      treasures: sanitizePositiveIntMap(parsed.treasures, VALID_TREASURE_IDS),
      caughtFish: sanitizeFishMap(parsed.caughtFish),
      lastWishDate: isValidCalendarDateKey(parsed.lastWishDate) ? parsed.lastWishDate : null,
      lastWishFortune: typeof parsed.lastWishFortune === 'string' ? parsed.lastWishFortune : null,
      cafeTreatDate: sameCafeDay && typeof parsed.cafeTreatDate === 'string' ? parsed.cafeTreatDate : null,
      cafeTreatCountToday:
        sameCafeDay && typeof parsed.cafeTreatCountToday === 'number' && Number.isFinite(parsed.cafeTreatCountToday)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(parsed.cafeTreatCountToday)))
          : 0,
      beachcombDate: sameBeachcombDay ? parsed.beachcombDate : undefined,
      beachcombRewardedToday:
        sameBeachcombDay &&
        typeof parsed.beachcombRewardedToday === 'number' &&
        Number.isFinite(parsed.beachcombRewardedToday)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(parsed.beachcombRewardedToday)))
          : 0,
      tastedDishes: sanitizePositiveIntMap(parsed.tastedDishes, VALID_CAFE_DISH_IDS),
      totalBeachcombs:
        typeof parsed.totalBeachcombs === 'number' && Number.isFinite(parsed.totalBeachcombs)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(parsed.totalBeachcombs)))
          : 0,
      totalCatches:
        typeof parsed.totalCatches === 'number' && Number.isFinite(parsed.totalCatches)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(parsed.totalCatches)))
          : 0,
    };
  } catch {
    return makeDefaultSeasideSave();
  }
}

export function saveSeasideSave(save: SeasideSaveState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(SEASIDE_SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    // Ignore storage quota / private mode failures
    return false;
  }
}

export function recordBeachcombFind(treasureId: string): {
  save: SeasideSaveState;
  saved: boolean;
  isNew: boolean;
  coinRewarded: boolean;
  dailyCapped: boolean;
  coinsGranted: number;
  remainingRewardedToday: number;
} {
  const cur = loadSeasideSave();
  const today = getSeasideTodayKey();
  const isActiveBeachcombDay = isActiveSeasideDate(cur.beachcombDate, today);
  const countToday = isActiveBeachcombDay ? (cur.beachcombRewardedToday ?? 0) : 0;
  const underCap = countToday < MAX_DAILY_BEACHCOMB_REWARDS;
  if (typeof treasureId !== 'string' || !VALID_TREASURE_IDS.has(treasureId)) {
    return {
      save: cur,
      saved: false,
      isNew: false,
      coinRewarded: false,
      dailyCapped: !underCap,
      coinsGranted: 0,
      remainingRewardedToday: Math.max(0, MAX_DAILY_BEACHCOMB_REWARDS - countToday),
    };
  }
  const nextRewardedToday = underCap ? countToday + 1 : countToday;
  const prevCount = Object.prototype.hasOwnProperty.call(cur.treasures, treasureId)
    ? cur.treasures[treasureId]
    : 0;
  const treasure = SEASIDE_TREASURES.find((item) => item.id === treasureId);
  const next: SeasideSaveState = {
    ...cur,
    treasures: {
      ...cur.treasures,
      [treasureId]: Math.min(Number.MAX_SAFE_INTEGER, prevCount + 1),
    },
    totalBeachcombs: Math.min(Number.MAX_SAFE_INTEGER, cur.totalBeachcombs + 1),
    beachcombDate: isActiveBeachcombDay ? cur.beachcombDate : today,
    beachcombRewardedToday: nextRewardedToday,
  };
  if (!saveSeasideSave(next)) {
    return {
      save: cur,
      saved: false,
      isNew: false,
      coinRewarded: false,
      dailyCapped: !underCap,
      coinsGranted: 0,
      remainingRewardedToday: Math.max(0, MAX_DAILY_BEACHCOMB_REWARDS - countToday),
    };
  }
  const coinRewarded = underCap;
  const dailyCapped = !underCap;
  const coinsGranted = coinRewarded ? (treasure?.coins ?? 0) : 0;
  return {
    save: next,
    saved: true,
    isNew: prevCount === 0,
    coinRewarded,
    dailyCapped,
    coinsGranted,
    remainingRewardedToday: Math.max(0, MAX_DAILY_BEACHCOMB_REWARDS - nextRewardedToday),
  };
}

export function recordSeasideFishCatch(
  fishId: string,
  sizeCm: number
): { save: SeasideSaveState; saved: boolean; isNew: boolean; isRecord: boolean } {
  const cur = loadSeasideSave();
  if (typeof fishId !== 'string' || !VALID_SEASIDE_FISH_IDS.has(fishId)) {
    return { save: cur, saved: false, isNew: false, isRecord: false };
  }
  const prev = Object.prototype.hasOwnProperty.call(cur.caughtFish, fishId)
    ? cur.caughtFish[fishId]
    : undefined;
  const fishDef = SEASIDE_FISH.find((f) => f.id === fishId);
  const fallbackSize = fishDef ? fishDef.sizeCm[0] : 10;
  const safeSize = typeof sizeCm === 'number' && Number.isFinite(sizeCm) ? sizeCm : fallbackSize;
  const rounded = Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.round(safeSize)));
  const isNew = !prev;
  const isRecord = !prev || rounded > prev.bestCm;
  const next: SeasideSaveState = {
    ...cur,
    caughtFish: {
      ...cur.caughtFish,
      [fishId]: {
        count: Math.min(Number.MAX_SAFE_INTEGER, (prev?.count ?? 0) + 1),
        bestCm: Math.min(Number.MAX_SAFE_INTEGER, prev ? Math.max(prev.bestCm, rounded) : rounded),
      },
    },
    totalCatches: Math.min(Number.MAX_SAFE_INTEGER, cur.totalCatches + 1),
  };
  if (!saveSeasideSave(next)) {
    return { save: cur, saved: false, isNew: false, isRecord: false };
  }
  return { save: next, saved: true, isNew, isRecord };
}

export function recordDailySeasideWish(
  fortune: string
): { save: SeasideSaveState; saved: boolean; rewarded: boolean } {
  const cur = loadSeasideSave();
  const today = getSeasideTodayKey();
  const isActiveWishDay = isActiveSeasideDate(cur.lastWishDate, today);
  const rewarded = !isActiveWishDay;
  const next: SeasideSaveState = {
    ...cur,
    lastWishDate: isActiveWishDay ? cur.lastWishDate : today,
    lastWishFortune: fortune,
  };
  if (!saveSeasideSave(next)) {
    return { save: cur, saved: false, rewarded: false };
  }
  return { save: next, saved: true, rewarded };
}

export function recordCafeTreat(dishId: string): {
  save: SeasideSaveState;
  saved: boolean;
  rewarded: boolean;
  remainingRewardedToday: number;
} {
  const cur = loadSeasideSave();
  const today = getSeasideTodayKey();
  const isActiveCafeDay = isActiveSeasideDate(cur.cafeTreatDate, today);
  const countToday = isActiveCafeDay ? cur.cafeTreatCountToday : 0;
  if (typeof dishId !== 'string' || !VALID_CAFE_DISH_IDS.has(dishId)) {
    return {
      save: cur,
      saved: false,
      rewarded: false,
      remainingRewardedToday: Math.max(0, SEASIDE_CAFE_MAX_REWARDED_PER_DAY - countToday),
    };
  }
  const rewarded = countToday < SEASIDE_CAFE_MAX_REWARDED_PER_DAY;
  const nextCount = rewarded ? countToday + 1 : countToday;
  const prevTasted = Object.prototype.hasOwnProperty.call(cur.tastedDishes, dishId)
    ? cur.tastedDishes[dishId]
    : 0;
  const next: SeasideSaveState = {
    ...cur,
    cafeTreatDate: isActiveCafeDay ? cur.cafeTreatDate : today,
    cafeTreatCountToday: nextCount,
    tastedDishes: {
      ...cur.tastedDishes,
      [dishId]: Math.min(Number.MAX_SAFE_INTEGER, prevTasted + 1),
    },
  };
  if (!saveSeasideSave(next)) {
    return {
      save: cur,
      saved: false,
      rewarded: false,
      remainingRewardedToday: Math.max(0, SEASIDE_CAFE_MAX_REWARDED_PER_DAY - countToday),
    };
  }
  return {
    save: next,
    saved: true,
    rewarded,
    remainingRewardedToday: Math.max(0, SEASIDE_CAFE_MAX_REWARDED_PER_DAY - nextCount),
  };
}

export function rollSeasideTreasure(): SeasideTreasureDef {
  let petLuck = 0;
  try {
    petLuck = Math.max(0, getPetBondBonus().bonusPercent / 100);
  } catch {
    petLuck = 0;
  }
  const weights: Record<RarityTier, number> = {
    common: 48,
    rare: 32 * (1 + petLuck),
    epic: 15 * (1 + petLuck * 1.5),
    legendary: 5 * (1 + petLuck * 2),
  };
  const totalWeight = weights.common + weights.rare + weights.epic + weights.legendary;
  let r = Math.random() * totalWeight;
  let tier: RarityTier = 'common';
  for (const t of ['common', 'rare', 'epic', 'legendary'] as const) {
    r -= weights[t];
    if (r <= 0) {
      tier = t;
      break;
    }
  }
  const pool = SEASIDE_TREASURES.filter((item) => item.rarity === tier);
  return pool[Math.floor(Math.random() * pool.length)] ?? SEASIDE_TREASURES[0];
}

export function rollSeasideFish(): SeasideFishDef {
  let boost = 0;
  try {
    const friendBoost = getActiveFriendPerks().fishingRarityBoost;
    const fountainBoost = loadGameplayLoopState().builtProjects.includes('golden_fountain')
      ? 0.1
      : 0;
    const petLuck = Math.max(0, getPetBondBonus().bonusPercent / 100);
    boost = Math.max(0, friendBoost + fountainBoost + petLuck);
  } catch {
    boost = 0;
  }
  const weights: Record<RarityTier, number> = {
    common: 44,
    rare: 32 * (1 + boost),
    epic: 18 * (1 + boost * 1.5),
    legendary: 6 * (1 + boost * 2),
  };
  const totalWeight = weights.common + weights.rare + weights.epic + weights.legendary;
  let r = Math.random() * totalWeight;
  let tier: RarityTier = 'common';
  for (const t of ['common', 'rare', 'epic', 'legendary'] as const) {
    r -= weights[t];
    if (r <= 0) {
      tier = t;
      break;
    }
  }
  const pool = SEASIDE_FISH.filter((f) => f.rarity === tier);
  return pool[Math.floor(Math.random() * pool.length)] ?? SEASIDE_FISH[0];
}

export function rollFishSizeCm(fish: SeasideFishDef): number {
  const [min, max] = fish.sizeCm;
  return Math.round(min + Math.random() * (max - min));
}

// ============================================================================
// 3. Shared Collision Map & Interactive Hotspot Geometry (640x360)
// ============================================================================

export type SeasideHotspotAction =
  | 'station'
  | 'beachcomb'
  | 'fishing'
  | 'lighthouse'
  | 'cafe'
  | 'amber_museum';

export interface SeasideHotspotDef {
  readonly id: string;
  readonly action: SeasideHotspotAction;
  readonly poolIndex?: number;
  readonly emoji: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly subLabel: string;
  readonly accent: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly walkX: number;
  readonly walkY: number;
  readonly tagX: number;
  readonly tagY: number;
}

export const SEASIDE_TIDE_POOLS: readonly { cx: number; cy: number; rx: number; ry: number }[] = [
  { cx: 196, cy: 274, rx: 22, ry: 9 },
  { cx: 254, cy: 256, rx: 24, ry: 9.5 },
  { cx: 304, cy: 280, rx: 21, ry: 8.5 },
];

export const SEASIDE_HOTSPOTS: readonly SeasideHotspotDef[] = [
  {
    id: 'station',
    action: 'station',
    emoji: '►',
    label: EDITION.isPureGame ? '福瑞观海车站' : '东东观海车站',
    shortLabel: '观海车站',
    subLabel: '乘专列回森林车站',
    accent: '#38bdf8',
    x: 16,
    y: 146,
    w: 130,
    h: 108,
    walkX: 92,
    walkY: 274,
    tagX: 80,
    tagY: 132,
  },
  {
    id: 'pool_0',
    action: 'beachcomb',
    poolIndex: 0,
    emoji: '◆',
    label: '西侧闪光潮池',
    shortLabel: '赶海潮池',
    subLabel: '点击翻找贝壳宝藏',
    accent: '#fb923c',
    x: 170,
    y: 258,
    w: 52,
    h: 32,
    walkX: 202,
    walkY: 296,
    tagX: 196,
    tagY: 244,
  },
  {
    id: 'pool_1',
    action: 'beachcomb',
    poolIndex: 1,
    emoji: '◈',
    label: '中央星砂潮池',
    shortLabel: '赶海寻宝',
    subLabel: '12种海岸贝壳收集',
    accent: '#f472b6',
    x: 228,
    y: 240,
    w: 54,
    h: 32,
    walkX: 254,
    walkY: 276,
    tagX: 254,
    tagY: 222,
  },
  {
    id: 'pool_2',
    action: 'beachcomb',
    poolIndex: 2,
    emoji: '★',
    label: '东侧珊瑚潮池',
    shortLabel: '珊瑚潮池',
    subLabel: '挖掘海玻璃与海星',
    accent: '#22d3ee',
    x: 280,
    y: 264,
    w: 48,
    h: 32,
    walkX: 302,
    walkY: 298,
    tagX: 304,
    tagY: 250,
  },
  {
    id: 'pier',
    action: 'fishing',
    emoji: '✦',
    label: '深海灯塔栈桥',
    shortLabel: '栈桥垂钓',
    subLabel: '10种深海鱼竿挑战',
    accent: '#60a5fa',
    x: 338,
    y: 204,
    w: 136,
    h: 82,
    walkX: 396,
    walkY: 242,
    tagX: 408,
    tagY: 190,
  },
  {
    id: 'cafe',
    action: 'cafe',
    emoji: '◉',
    label: '浪花海鲜小馆 · 阿浪',
    shortLabel: '海獭小馆',
    subLabel: '品尝4道海滨限定料理',
    accent: '#fbbf24',
    x: 478,
    y: 196,
    w: 76,
    h: 72,
    walkX: 516,
    walkY: 278,
    tagX: 514,
    tagY: 184,
  },
  {
    id: 'lighthouse',
    action: 'lighthouse',
    emoji: '★',
    label: '潮汐星穹灯塔',
    shortLabel: '星穹灯塔',
    subLabel: '每日海风星愿 +15 蜜罐币',
    accent: '#f87171',
    x: 548,
    y: 44,
    w: 74,
    h: 180,
    walkX: 582,
    walkY: 278,
    tagX: 556,
    tagY: 54,
  },
];

export const SEASIDE_COLLISION: ZoneCollisionMap = {
  bounds: { x: 18, y: 230, w: 604, h: 118 },
  blocked: [
    // Station canopy, railway embankment & wooden platform lip
    { x: 0, y: 180, w: 148, h: 76 },
    // Shallow surf water above beach
    { x: 148, y: 180, w: 186, h: 58 },
    // Deep bay around pier & fishing boat
    { x: 334, y: 180, w: 150, h: 108 },
    // Café & lighthouse rocky cliff
    { x: 484, y: 180, w: 156, h: 78 },
    // Beach umbrella trunk & sand bucket base
    { x: 158, y: 238, w: 28, h: 18 },
    // Surf Shiba「阿浪」& planted surfboard
    { x: 164, y: 286, w: 30, h: 12 },
    // Baby Seal「贝贝」& shell bucket
    { x: 222, y: 284, w: 30, h: 11 },
    // Promenade Lamp / Festive Post / Pinwheel #1 (station boardwalk)
    { x: 118, y: 288, w: 18, h: 10 },
    // Promenade Lamp / Festive Post / Pinwheel #2 & left ramp bollard (strictly x <= 343, y <= 295)
    { x: 324, y: 284, w: 19, h: 11 },
    // Right pier approach ramp bollard (strictly x >= 375, y <= 295 — zero shared-edge pocket with ramp!)
    { x: 375, y: 284, w: 6, h: 11 },
    // Promenade Lamp / Festive Post / Pinwheel #3 (patio west)
    { x: 474, y: 286, w: 17, h: 10 },
    // Promenade Lamp / Festive Post / Pinwheel #4 (patio east)
    { x: 604, y: 289, w: 18, h: 8 },
    // Café Barrel #1 & boardwalk café chair (clean 29px corridor west of Barrel #2)
    { x: 545, y: 256, w: 21, h: 13 },
    // Café Barrel #2 (east of brass bell)
    { x: 595, y: 256, w: 18, h: 7 },
    // SUB-0 Underground Amber Museum subterranean stairwell plinth (west boardwalk below station)
    { x: 84, y: 318, w: 44, h: 18 },
  ],
  walkableOverrides: [
    // Walkable weathered timber pier deck over deep ocean
    { x: 340, y: 232, w: 126, h: 20 },
    // Timber approach ramp extending cleanly past both bollards (y=248..298, x=344..374) onto open boardwalk
    { x: 344, y: 248, w: 30, h: 50 },
  ],
};

// ============================================================================
// 4. Micro-Pixel Drawing Primitives (Pure Layered Alpha)
// ============================================================================

function fillR(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, Math.round(w * 2) / 2, Math.round(h * 2) / 2);
}

/** Strictly integer-snapped pixel fillRect helper (zero subpixel blur, zero allocations). */
function fillInt(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  const iw = Math.round(w);
  const ih = Math.round(h);
  if (iw <= 0 || ih <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), iw, ih);
}

/**
 * Stepped concentric integer-pixel elliptical light pool (zero shadowBlur, zero anti-aliased arc,
 * zero per-frame allocations). Builds a crisp flat-topped 3-band pixel glow using horizontal scan bars.
 */
function drawSteppedPixelPool(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  peakAlpha: number
) {
  if (peakAlpha <= 0.006) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.max(2, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));

  const prevAlpha = ctx.globalAlpha;
  ctx.fillStyle = color;

  // 3 stepped concentric integer-pixel bands: outer (100%), mid (68%), core (38%)
  for (let band = 0; band < 3; band++) {
    const scale = band === 0 ? 1.0 : band === 1 ? 0.68 : 0.38;
    const bandAlpha = band === 0 ? 0.24 : band === 1 ? 0.38 : 0.56;
    const brx = Math.max(1, Math.round(irx * scale));
    const bry = Math.max(1, Math.round(iry * scale));
    ctx.globalAlpha = prevAlpha * peakAlpha * bandAlpha;
    for (let dy = -bry; dy <= bry; dy++) {
      const ny = bry > 0 ? dy / bry : 0;
      const rem = 1 - ny * ny;
      if (rem <= 0) continue;
      const hw = Math.max(1, Math.round(brx * Math.sqrt(rem)));
      ctx.fillRect(icx - hw, icy + dy, hw * 2, 1);
    }
  }
  ctx.globalAlpha = prevAlpha;
}

// Module-level static descriptors for zero-allocation Seaside atmosphere passes
const SHORELINE_SPRAY_ANCHORS: readonly (readonly [number, number, number, number])[] = [
  // [anchorX, anchorY, driftDirX, maxRisePx] — rocky headland cliff foot & surf rocks
  [474, 256, -1, 12],
  [478, 246, -1, 14],
  [471, 236, -1, 11],
  [482, 224, -1, 10],
  [468, 260, -1, 13],
  [486, 252, -1, 11],
  // Left seawall / rocky beach transition & breaking surf stones
  [148, 238, 1, 9],
  [156, 234, 1, 10],
  [164, 230, 1, 8],
  [196, 226, 0, 7],
  [246, 224, 0, 8],
  [298, 228, 0, 7],
  [330, 236, -1, 9],
];

const SEASIDE_PIER_GROUND_POOLS: readonly (readonly [number, number, number, number, number])[] = [
  // [cx, cy, rx, ry, phase] — Pier deck, promenade boardwalk, station deck & café stone patio
  [452, 242, 26, 7, 0.4],
  [416, 242, 18, 5, 1.3],
  [131, 294, 22, 6, 0.9],
  [336, 294, 22, 6, 2.1],
  [478, 294, 22, 6, 3.4],
  [616, 294, 20, 6, 4.7],
  [46, 244, 24, 6, 1.8],
  [524, 264, 30, 8, 2.9],
];

const SEASIDE_LANTERN_HEAD_POOLS: readonly (readonly [number, number, number, number, number])[] = [
  // [cx, cy, rx, ry, phase] — Pier tip lantern, promenade brass lamps, station lamp & café counter
  [457, 212, 22, 18, 0.4],
  [132, 269, 17, 14, 0.9],
  [337, 269, 17, 14, 2.1],
  [479, 269, 17, 14, 3.4],
  [617, 269, 16, 13, 4.7],
  [46, 218, 18, 15, 1.8],
  [512, 236, 24, 16, 2.9],
];

/**
 * Crisp integer-pixel moonlight / golden-hour / sunlight ocean shimmer bands
 * clipped strictly to the open ocean water surface so nothing bleeds onto dry sand or piers.
 */
function drawSeasideOceanShimmerBands(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  lighthouseCleared: boolean
) {
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  ctx.beginPath();
  // Strictly clip to open ocean west of pier (x=144..332, y=160..226) + behind pier (x=332..476, y=160..214)
  ctx.rect(144, 160, 188, 66);
  ctx.rect(332, 160, 144, 54);
  ctx.clip();

  const isSunset = skyMode === 'sunset';
  const isNight = skyMode === 'night';

  // Horizon-to-foreground shimmer column tracking sun/moon azimuth
  const pillarX = isSunset ? 308 : isNight ? 416 : 396;
  const primaryCol = isSunset
    ? '#fde68a'
    : isNight
      ? lighthouseCleared
        ? '#bae6fd'
        : '#99f6e4'
      : '#ffffff';
  const secondaryCol = isSunset
    ? '#fdba74'
    : isNight
      ? lighthouseCleared
        ? '#7dd3fc'
        : '#5eead4'
      : '#e0f2fe';
  const basePeak = isSunset ? 0.44 : isNight ? 0.38 : 0.24;

  // 1. Perspective horizontal shimmer pillar bands (16 crisp integer rows from horizon y=161..218)
  for (let row = 0; row < 16; row++) {
    const ry = 161 + row * 3 + (row > 9 ? row - 9 : 0);
    if (ry > 224) break;
    const wave = Math.sin(t * 2.4 + row * 1.15);
    const pulse = 0.55 + 0.45 * Math.sin(t * 3.2 + row * 1.85);
    const widthBase = 10 + row * 2;
    const segW = Math.max(4, Math.round(widthBase * (0.52 + 0.48 * pulse)));
    const driftX = Math.round(wave * (2 + row * 0.25));
    const sx = Math.round(pillarX + driftX - segW / 2);
    const falloff = 1 - row * 0.042;
    const alpha = Math.max(0.06, basePeak * falloff * (0.65 + 0.35 * pulse));

    ctx.globalAlpha = alpha;
    fillInt(ctx, sx, ry, segW, row > 10 ? 2 : 1, row % 3 === 0 ? primaryCol : secondaryCol);

    // Crisp bright center specular core on selected wave crests
    if (pulse > 0.68) {
      const coreW = Math.max(2, Math.round(segW * 0.42));
      ctx.globalAlpha = Math.min(0.72, alpha * 1.35);
      fillInt(ctx, Math.round(pillarX + driftX - coreW / 2), ry, coreW, 1, '#ffffff');
    }
  }

  // 2. Wide subtle horizontal horizon-glow & cross-sea shimmer bands for golden hour & moonlight
  if (isSunset || isNight) {
    for (let b = 0; b < 5; b++) {
      const by = 162 + b * 9;
      const bw = 36 + (b % 3) * 18;
      const bx = Math.round(154 + ((b * 79 + t * (5 + b * 1.4)) % 290));
      const ba = (isSunset ? 0.2 : 0.16) * (0.55 + 0.45 * Math.sin(t * 2.1 + b * 1.7));
      ctx.globalAlpha = ba;
      fillInt(ctx, bx, by, bw, 1, b % 2 === 0 ? primaryCol : secondaryCol);
    }
  }

  } finally {
    ctx.restore();
  }
}

/**
 * Gentle integer-pixel sea-spray mist motes rising delicately near the headland rocks & surf line.
 * Zero per-frame allocations, zero dense stippling.
 */
function drawShorelineSeaSprayMotes(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  lighthouseCleared: boolean
) {
  const mistCore =
    skyMode === 'sunset'
      ? '#fff7ed'
      : skyMode === 'night'
        ? lighthouseCleared
          ? '#e0f2fe'
          : '#ccfbf1'
        : '#ffffff';
  const mistSoft =
    skyMode === 'sunset'
      ? '#fed7aa'
      : skyMode === 'night'
        ? lighthouseCleared
          ? '#93c5fd'
          : '#5eead4'
        : '#bae6fd';
  const alphaBoost = skyMode === 'night' ? 0.42 : skyMode === 'sunset' ? 0.5 : 0.56;

  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < SHORELINE_SPRAY_ANCHORS.length; i++) {
    const [ax, ay, dirX, maxRise] = SHORELINE_SPRAY_ANCHORS[i];
    // Two staggered gentle spray motes per coastal rock anchor
    for (let sub = 0; sub < 2; sub++) {
      const seed = i * 2 + sub;
      const speed = 0.34 + (seed % 4) * 0.07;
      const phase = (t * speed + hash2d(seed, 701)) % 1;
      const env = Math.sin(phase * Math.PI);
      if (env <= 0.08) continue;

      const rise = Math.round(phase * maxRise);
      const sway = Math.round(Math.sin(t * 2.1 + seed * 1.9) * 2 + dirX * phase * 5);
      const mx = Math.round(ax + sway + (sub === 1 ? dirX * 2 : 0));
      const my = Math.round(ay - rise);

      ctx.globalAlpha = env * alphaBoost * (sub === 0 ? 1 : 0.72);
      const sizeW = sub === 0 && phase < 0.45 ? 2 : 1;
      fillInt(ctx, mx, my, sizeW, 1, sub === 0 ? mistCore : mistSoft);
    }
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Warm stepped-pixel lantern light pools on pier deck, water beneath pier, promenade & café patio
 * at dusk/night. Strictly zero shadowBlur, zero per-frame allocations.
 */
function drawSeasideSteppedLanternPools(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  layer: 'ground' | 'heads'
) {
  if (skyMode === 'day') return;
  const isNight = skyMode === 'night';
  const modeScale = isNight ? 1.0 : 0.62;

  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  if (layer === 'ground') {
    // 1. Stepped warm golden pools on pier planks, boardwalk & stone patio (drawn under actors)
    for (let i = 0; i < SEASIDE_PIER_GROUND_POOLS.length; i++) {
      const [cx, cy, rx, ry, ph] = SEASIDE_PIER_GROUND_POOLS[i];
      const flick = 0.9 + 0.1 * Math.sin(t * 4.8 + ph) + 0.04 * Math.sin(t * 9.3 + ph * 1.7);
      const peak = (isNight ? 0.24 : 0.16) * modeScale * flick;
      drawSteppedPixelPool(ctx, cx, cy, rx, ry, i === 0 || i === 7 ? '#fde68a' : '#fcd34d', peak);
    }

    // 2. Stepped horizontal golden lantern reflection bars on harbor water directly under pier tip
    const pierFlick = 0.88 + 0.12 * Math.sin(t * 5.6 + 0.4);
    for (let row = 0; row < 5; row++) {
      const ry = 254 + row * 4;
      const drift = Math.round(Math.sin(t * 2.9 + row * 1.5) * 2);
      const rw = Math.max(4, Math.round((16 - row * 2) * (0.85 + 0.15 * Math.sin(t * 4.1 + row))));
      const ra = (isNight ? 0.34 : 0.2) * (1 - row * 0.15) * pierFlick;
      ctx.globalAlpha = ra;
      fillInt(ctx, 456 + drift - Math.floor(rw / 2), ry, rw, 1, row < 2 ? '#fef08a' : '#fbbf24');
    }
  } else {
    // Upper lantern-head stepped warm halos (drawn cleanly above structures)
    for (let i = 0; i < SEASIDE_LANTERN_HEAD_POOLS.length; i++) {
      const [cx, cy, rx, ry, ph] = SEASIDE_LANTERN_HEAD_POOLS[i];
      const flick = 0.9 + 0.1 * Math.sin(t * 5.2 + ph) + 0.04 * Math.cos(t * 8.7 + ph);
      const peak = (isNight ? 0.3 : 0.18) * modeScale * flick;
      drawSteppedPixelPool(ctx, cx, cy, rx, ry, '#fde047', peak);
    }
  }

  } finally {
    ctx.restore();
  }
}

function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxR: number,
  rgb: string,
  peakAlpha: number,
  rings = 4
) {
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    const r = maxR * frac;
    if (!Number.isFinite(r) || r <= 0) continue;
    const a = peakAlpha * (1 - frac * 0.72) * (1 / rings) * 2.1;
    ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  hi: string,
  sh: string,
  outline = '#1e1b24'
) {
  fillR(ctx, x, y, w, h, outline);
  if (w > 2 && h > 2) {
    fillR(ctx, x + 1, y + 1, w - 2, h - 2, base);
    fillR(ctx, x + 1, y + 1, w - 2, 1, hi);
    fillR(ctx, x + 1, y + 1, 1, h - 2, hi);
    fillR(ctx, x + 1, y + h - 2, w - 2, 1, sh);
    fillR(ctx, x + w - 2, y + 2, 1, h - 3, sh);
  }
}

function drawPixelOutlineRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  thick = 1
) {
  fillR(ctx, x, y, w, thick, color);
  fillR(ctx, x, y + h - thick, w, thick, color);
  fillR(ctx, x, y, thick, h, color);
  fillR(ctx, x + w - thick, y, thick, h, color);
}

function drawPixelCatenaryRope(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  sag: number,
  ropeColor: string,
  shadowColor: string,
  hiColor?: string
) {
  const steps = Math.max(8, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.6));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const rx = x0 + (x1 - x0) * u;
    const ry = y0 + (y1 - y0) * u + 4 * u * (1 - u) * sag;
    fillR(ctx, rx, ry + 0.5, 1, 1, shadowColor);
    fillR(ctx, rx, ry, 1, 1, ropeColor);
    if (hiColor && i % 3 === 0) {
      fillR(ctx, rx, ry - 0.5, 0.5, 0.5, hiColor);
    }
  }
}

// ============================================================================
// 5. Render State & Main Koi-Density Seaside Scene Renderer
// ============================================================================

export interface SeasideRenderState {
  timeMs: number;
  skyMode: SkyMode;
  season: TownSeason;
  playerX: number;
  playerY: number;
  playerFacing: 'left' | 'right';
  playerMoving: boolean;
  character: CharacterConfig;
  petX: number;
  petY: number;
  petFacing: 'left' | 'right';
  petState: 'idle' | 'walking' | 'sleeping' | 'happy';
  pet: PetConfig;
  petBubbleText?: string | null;
  activeEmote?: ActivePlayerEmote | null;
  hoveredId?: string | null;
  diggingPoolIndex?: number | null;
  lighthouseCleared?: boolean;
  reducedMotion?: boolean;
  extraActors?: ReadonlyArray<{ y: number; draw: () => void }>;
}

/**
 * Computes the lighthouse beacon luminance factor.
 * - Cleared: steady brilliant golden Fresnel beam (1.0).
 * - Unclear (1998 Lost-17-Minutes Ghost-Fog Curse): unstable stuttering pale-teal flicker
 *   that periodically blacks out briefly (calmed to steady 0.65 when reducedMotion is enabled).
 */
function getLighthouseBeaconFactor(t: number, lighthouseCleared: boolean, reducedMotion = false): number {
  if (lighthouseCleared) return 1.0;
  if (reducedMotion) return 0.65;
  const cycle = t % 5.4;
  // Brief total blackouts evoking the "1998 失落17分钟" lighthouse curse
  if ((cycle > 3.65 && cycle < 4.28) || (cycle > 4.44 && cycle < 4.58)) {
    return 0.05;
  }
  const jitter =
    0.58 +
    0.26 * Math.sin(t * 11.4) * Math.cos(t * 4.7) +
    0.16 * Math.sin(t * 23.1);
  return Math.max(0.18, Math.min(1.0, jitter));
}

interface SeasideBeamPaletteGradients {
  readonly outerCone: CanvasGradient;
  readonly coreCone: CanvasGradient;
  readonly seaPool: CanvasGradient;
}

interface SeasideBeamGradientCache {
  readonly cleared: SeasideBeamPaletteGradients;
  readonly haunted: SeasideBeamPaletteGradients;
}

const seasideBeamGradientCache = new WeakMap<CanvasRenderingContext2D, SeasideBeamGradientCache>();

function buildSeasideBeamPaletteGradients(
  ctx: CanvasRenderingContext2D,
  coreRgb: string,
  outerRgb: string
): SeasideBeamPaletteGradients {
  const makeConeGrad = (rgb: string): CanvasGradient => {
    const grad = ctx.createLinearGradient(0, 0, 1, 0);
    grad.addColorStop(0.0, `rgba(${rgb}, 1)`);
    grad.addColorStop(0.24, `rgba(${rgb}, 0.80)`);
    grad.addColorStop(0.72, `rgba(${rgb}, 0.365)`);
    grad.addColorStop(0.92, `rgba(${rgb}, 0.104)`);
    grad.addColorStop(1.0, `rgba(${rgb}, 0)`);
    return grad;
  };
  const seaPool = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
  seaPool.addColorStop(0, `rgba(${coreRgb}, 1)`);
  seaPool.addColorStop(0.42, `rgba(${outerRgb}, 0.544)`);
  seaPool.addColorStop(1, `rgba(${outerRgb}, 0)`);
  return {
    outerCone: makeConeGrad(outerRgb),
    coreCone: makeConeGrad(coreRgb),
    seaPool,
  };
}

function getSeasideBeamGradients(
  ctx: CanvasRenderingContext2D,
  lighthouseCleared: boolean
): SeasideBeamPaletteGradients {
  let entry = seasideBeamGradientCache.get(ctx);
  if (!entry) {
    entry = {
      cleared: buildSeasideBeamPaletteGradients(ctx, '255, 252, 224', '255, 226, 132'),
      haunted: buildSeasideBeamPaletteGradients(ctx, '204, 251, 241', '94, 224, 212'),
    };
    seasideBeamGradientCache.set(ctx, entry);
  }
  return lighthouseCleared ? entry.cleared : entry.haunted;
}

/**
 * Shared Sea-Surface Searchlight Sweep Renderer (Option B):
 * Sweeps horizontally back and forth across the open ocean surface (x: 92..468, y: 176..204),
 * never pitching upward into the sky, with cached beam-local gradients (zero per-frame allocations)
 * and a synchronized sea-surface grazing reflection & pixel wave glint band.
 */
function drawSeasideLighthouseBeam(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  t: number,
  skyMode: SkyMode,
  lighthouseCleared: boolean,
  reducedMotion = false
) {
  const beaconFactor = getLighthouseBeaconFactor(t, lighthouseCleared, reducedMotion);
  const baseAlpha =
    (lighthouseCleared
      ? skyMode === 'night'
        ? 0.30
        : skyMode === 'sunset'
          ? 0.20
          : 0.095
      : skyMode === 'night'
        ? 0.28
        : skyMode === 'sunset'
          ? 0.19
          : 0.13) * beaconFactor;

  if (baseAlpha <= 0.01) return;

  // Smooth continuous left-right sweep strictly along the open ocean surface band
  // u = 0 -> far-left open ocean (x=92, y=176); u = 1 -> near-right harbor water (x=468, y=202)
  const u = 0.5 + 0.5 * Math.sin(t * 0.58);
  const targetX = 92 + u * 376;
  const targetY = 176 + u * 26 + Math.sin(u * Math.PI) * 5;

  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return;

  // Unit direction & perpendicular vector along the beam axis
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;

  // Extend slightly past target so the gradient dissolves seamlessly across the water
  const farDist = dist + 28;
  const beamAngle = Math.atan2(dy, dx);

  const coreRgb = lighthouseCleared ? '255, 252, 224' : '204, 251, 241';
  const outerRgb = lighthouseCleared ? '255, 226, 132' : '94, 224, 212';
  const beamGrads = getSeasideBeamGradients(ctx, lighthouseCleared);

  ctx.save();
  try {

  // 1. Two nested volumetric light cones in beam-local coordinates using cached unit gradients (zero per-frame allocs!)
  ctx.save();
  try {
  ctx.translate(originX, originY);
  ctx.rotate(beamAngle);
  ctx.scale(farDist, 1);

  const coneLayers = [
    { startHalfW: 4.5, endHalfW: 30, alphaScale: 0.56, grad: beamGrads.outerCone },
    { startHalfW: 2.2, endHalfW: 14.5, alphaScale: 0.88, grad: beamGrads.coreCone },
  ] as const;

  for (const layer of coneLayers) {
    ctx.globalAlpha = Math.min(1, baseAlpha * layer.alphaScale * 1.15);
    ctx.fillStyle = layer.grad;
    ctx.beginPath();
    ctx.moveTo(0, layer.startHalfW);
    ctx.lineTo(1, layer.endHalfW);
    ctx.lineTo(1, -layer.endHalfW);
    ctx.lineTo(0, -layer.startHalfW);
    ctx.closePath();
    ctx.fill();
  }
  } finally {
    ctx.restore();
  }

  // 2. Synchronized sea-surface illuminated pool & dancing pixel wave glints (strictly clipped to ocean band)
  ctx.save();
  try {
  ctx.beginPath();
  ctx.rect(0, 162, SEASIDE_W, 64);
  ctx.clip();

  const poolRx = 46 + (1 - u) * 16;
  const poolRy = 9 + u * 3.5;
  ctx.save();
  try {
  ctx.translate(targetX, targetY);
  ctx.scale(poolRx, poolRy);
  ctx.globalAlpha = Math.min(1, baseAlpha * 1.25);
  ctx.fillStyle = beamGrads.seaPool;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  } finally {
    ctx.restore();
  }

  // Crisp pixel water specular shimmer bars gliding along the illuminated ocean patch
  const glintRows = 5;
  for (let row = 0; row < glintRows; row++) {
    const gy = Math.round(targetY - 5 + row * 3.2);
    if (gy < 164 || gy > 222) continue;
    const waveShift = Math.sin(t * 3.6 + row * 1.7) * 5;
    const rowScale = 1 - Math.abs(row - 2) * 0.24;
    const gw = Math.max(8, Math.round((28 + (1 - u) * 10) * rowScale + Math.sin(t * 4.8 + row) * 4));
    const ga = baseAlpha * (1.25 - Math.abs(row - 2) * 0.28);
    fillR(
      ctx,
      Math.round(targetX + waveShift - gw / 2),
      gy,
      gw,
      row === 2 ? 2 : 1,
      `rgba(${row === 2 ? coreRgb : outerRgb}, ${Math.min(0.85, ga).toFixed(3)})`
    );
  }
  } finally {
    ctx.restore();
  }

  // 3. Subtle drifting sea-mist sparkles strictly inside the downward beam cone
  if (skyMode !== 'day' || !lighthouseCleared) {
    const moteCount = skyMode === 'night' ? 14 : 9;
    for (let m = 0; m < moteCount; m++) {
      const frac = 0.09 + ((hash2d(m, 331) + t * (0.032 + (m % 3) * 0.012)) % 0.84);
      const halfSpan = 3 + frac * 18;
      const lat = (hash2d(m, 337) - 0.5) * 2 * halfSpan + Math.sin(t * 1.4 + m * 1.9) * 1.6;
      const mx = originX + ux * (dist * frac) + px * lat;
      const my = originY + uy * (dist * frac) + py * lat;
      if (mx < 4 || mx > SEASIDE_W - 4 || my < 40 || my > 218) continue;
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * 3.4 + m * 2.3));
      const fade = (1 - frac * 0.62) * (skyMode === 'night' ? 0.82 : 0.58) * twinkle * beaconFactor;
      const col = `rgba(${m % 3 === 0 ? coreRgb : outerRgb}, ${fade.toFixed(2)})`;
      fillR(ctx, Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1, col);
    }
  }

  } finally {
    ctx.restore();
  }
}

function getSkyPalette(skyMode: SkyMode, season: TownSeason) {
  if (skyMode === 'night') {
    return {
      bands: ['#081026', '#0d1b3e', '#132a54', '#1a3a6b', '#1f4978', '#25557f'],
      seaDeep: '#091f3e',
      seaMid: '#0e3258',
      seaShallow: '#164d73',
      foam: '#cbd5e1',
      foamHi: '#f1f5f9',
      sandBase: '#9b8667',
      sandLight: '#b59d7a',
      sandWet: '#6e5c47',
      cliffGrass: season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#855830' : '#245243',
      cliffGrassHi: season === 'winter' ? '#f8fafc' : season === 'autumn' ? '#a16b3b' : '#316e57',
      ambientTint: 'rgba(10, 22, 54, 0.22)',
      glintColor: 'rgba(191, 219, 254, 0.72)',
      cloudBase: '#233b63',
      cloudHi: '#426494',
      cloudSh: '#172947',
    };
  }
  if (skyMode === 'sunset') {
    return {
      bands: ['#3b2a6e', '#6f3d7a', '#b54f74', '#e0725b', '#f5a15b', '#fdd587'],
      seaDeep: '#1d3c6a',
      seaMid: '#2c5c82',
      seaShallow: '#48889e',
      foam: '#fde68a',
      foamHi: '#fffbeb',
      sandBase: '#d9a468',
      sandLight: '#f0be82',
      sandWet: '#a36e42',
      cliffGrass: season === 'winter' ? '#e2d8d4' : season === 'autumn' ? '#b86228' : '#4a7a42',
      cliffGrassHi: season === 'winter' ? '#fff7ed' : season === 'autumn' ? '#e0893d' : '#74a855',
      ambientTint: 'rgba(235, 118, 52, 0.10)',
      glintColor: 'rgba(254, 240, 138, 0.85)',
      cloudBase: '#f4a282',
      cloudHi: '#fef3c7',
      cloudSh: '#a8556a',
    };
  }
  // Day
  const winterCool = season === 'winter';
  return {
    bands: winterCool
      ? ['#2a6fb3', '#4990cf', '#6eb2e3', '#96ccf0', '#bce1f7', '#ddf2fc']
      : ['#1f78c8', '#3395dc', '#52b2eb', '#78ccf5', '#a6e1fa', '#d4f3fc'],
    seaDeep: '#125694',
    seaMid: '#187cb5',
    seaShallow: '#2ab0c9',
    foam: '#e0f7fa',
    foamHi: '#ffffff',
    sandBase: '#e8c488',
    sandLight: '#f7dba7',
    sandWet: '#b9935d',
    cliffGrass: winterCool ? '#e2eff8' : season === 'autumn' ? '#c2742e' : '#4e9c4b',
    cliffGrassHi: winterCool ? '#ffffff' : season === 'autumn' ? '#e69b45' : '#7bc762',
    ambientTint: 'rgba(255, 255, 255, 0)',
    glintColor: 'rgba(255, 255, 255, 0.85)',
    cloudBase: '#eef7fc',
    cloudHi: '#ffffff',
    cloudSh: '#b8d7eb',
  };
}

function drawSkyAndHorizon(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  season: TownSeason,
  pal: ReturnType<typeof getSkyPalette>
) {
  // Multi-band sky with crisp pixel dithering seams
  const bandH = 27;
  for (let i = 0; i < pal.bands.length; i++) {
    const y0 = i * bandH;
    fillR(ctx, 0, y0, SEASIDE_W, bandH + 2, pal.bands[i]);
    if (i < pal.bands.length - 1) {
      const seamY = y0 + bandH - 2;
      ctx.fillStyle = pal.bands[i + 1];
      for (let x = 0; x < SEASIDE_W; x += 4) {
        ctx.fillRect(x + ((i % 2) * 2), seamY, 2, 1);
        ctx.fillRect(x, seamY + 1, 2, 1);
      }
    }
  }

  // Night Milky Way & twinkling constellations
  if (skyMode === 'night') {
    ctx.save();
    try {
    for (let i = 0; i < 48; i++) {
      const mx = 90 + i * 10 + Math.sin(i * 0.7) * 26;
      const my = 128 - i * 2.3 + Math.cos(i * 1.1) * 14;
      const r = 6 + (i % 4) * 3;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(165, 180, 252, 0.055)' : 'rgba(125, 211, 252, 0.045)';
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 95; i++) {
      const sx = Math.floor(hash2d(i, 11) * SEASIDE_W);
      const sy = Math.floor(hash2d(i, 29) * 144);
      const twinkle = 0.45 + 0.55 * Math.sin(t * 2.4 + i * 1.7);
      const big = hash2d(i, 41) > 0.84;
      ctx.fillStyle =
        i % 5 === 0
          ? `rgba(254, 240, 138, ${twinkle.toFixed(2)})`
          : i % 7 === 0
            ? `rgba(186, 230, 253, ${twinkle.toFixed(2)})`
            : `rgba(255, 255, 255, ${twinkle.toFixed(2)})`;
      ctx.fillRect(sx, sy, 1, 1);
      if (big && twinkle > 0.72) {
        ctx.fillRect(sx - 1, sy, 3, 1);
        ctx.fillRect(sx, sy - 1, 1, 3);
      }
    }
    // Occasional gentle shooting star
    const shootCycle = t % 9.5;
    if (shootCycle < 0.75) {
      const p = shootCycle / 0.75;
      const sx = 175 + p * 120;
      const sy = 22 + p * 44;
      ctx.strokeStyle = `rgba(254, 249, 195, ${(1 - p) * 0.85})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 24, sy - 9);
      ctx.stroke();
      fillR(ctx, sx - 1, sy - 1, 2, 2, '#ffffff');
    }
    } finally {
      ctx.restore();
    }
  }

  // Sun or Moon with layered translucent halos
  if (skyMode === 'night') {
    const mx = 424;
    const my = 46;
    drawLayeredHalo(ctx, mx, my, 36, '186, 230, 253', 0.34, 5);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(mx, my, 12, 0, Math.PI * 2);
    ctx.fill();
    // Subtle crater micro-pixels
    fillR(ctx, mx - 5, my - 3, 3, 2, '#fde68a');
    fillR(ctx, mx + 2, my + 2, 4, 3, '#fde047');
    fillR(ctx, mx - 1, my - 7, 2, 2, '#fef08a');
  } else if (skyMode === 'sunset') {
    const sx = 308;
    const sy = 142;
    drawLayeredHalo(ctx, sx, sy, 62, '253, 186, 116', 0.48, 6);
    drawLayeredHalo(ctx, sx, sy, 30, '254, 240, 138', 0.55, 4);
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.arc(sx, sy, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(sx, sy, 12.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sx = 414;
    const sy = 44;
    drawLayeredHalo(ctx, sx, sy, 46, '254, 249, 195', 0.42, 5);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx - 2, sy - 2, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting multi-tone cumulus clouds
  const cloudDefs = [
    { baseX: 46, y: 34, w: 66, h: 16, speed: 3.1 },
    { baseX: 198, y: 52, w: 84, h: 19, speed: 2.3 },
    { baseX: 356, y: 28, w: 58, h: 14, speed: 3.6 },
    { baseX: 504, y: 58, w: 72, h: 16, speed: 2.7 },
  ];
  for (const c of cloudDefs) {
    const cx = ((c.baseX + t * c.speed) % (SEASIDE_W + 120)) - 60;
    // Shadow underbelly
    fillR(ctx, cx + 4, c.y + c.h - 4, c.w - 8, 5, pal.cloudSh);
    // Main puffs
    fillR(ctx, cx, c.y + 5, c.w, c.h - 7, pal.cloudBase);
    fillR(ctx, cx + 10, c.y, c.w * 0.42, c.h - 4, pal.cloudBase);
    fillR(ctx, cx + c.w * 0.42, c.y + 2, c.w * 0.36, c.h - 5, pal.cloudBase);
    // Top crisp rim highlight
    fillR(ctx, cx + 12, c.y, c.w * 0.38, 2.5, pal.cloudHi);
    fillR(ctx, cx + c.w * 0.44, c.y + 2, c.w * 0.32, 2, pal.cloudHi);
    fillR(ctx, cx + 2, c.y + 5, 10, 2, pal.cloudHi);
  }

  // Distant misty archipelago islands on horizon
  const islandColor = skyMode === 'night' ? '#142a4f' : skyMode === 'sunset' ? '#6d4c78' : '#5394bf';
  const islandHi = skyMode === 'night' ? '#1e3e6b' : skyMode === 'sunset' ? '#9e627e' : '#73b3d6';
  ctx.fillStyle = islandColor;
  ctx.beginPath();
  ctx.moveTo(156, 160);
  ctx.lineTo(182, 144);
  ctx.lineTo(206, 148);
  ctx.lineTo(228, 138);
  ctx.lineTo(254, 152);
  ctx.lineTo(276, 160);
  ctx.closePath();
  ctx.fill();
  fillR(ctx, 182, 145, 22, 2, islandHi);
  fillR(ctx, 224, 139, 14, 2, islandHi);

  // Second tiny far island near right horizon
  ctx.fillStyle = islandColor;
  ctx.beginPath();
  ctx.moveTo(396, 160);
  ctx.lineTo(418, 148);
  ctx.lineTo(446, 153);
  ctx.lineTo(466, 160);
  ctx.closePath();
  ctx.fill();
  fillR(ctx, 417, 149, 12, 1.5, islandHi);

  // Tiny distant sailboat gliding on horizon
  const sailX = 280 + ((t * 4.5) % 135);
  const sailBob = Math.sin(t * 2.2) * 0.7;
  fillR(ctx, sailX, 158 + sailBob, 9, 2.5, '#7c2d12');
  fillR(ctx, sailX + 4, 148 + sailBob, 1, 10, '#475569');
  ctx.fillStyle = skyMode === 'night' ? '#cbd5e1' : '#fffbeb';
  ctx.beginPath();
  ctx.moveTo(sailX + 5, 149 + sailBob);
  ctx.lineTo(sailX + 10, 156 + sailBob);
  ctx.lineTo(sailX + 5, 156 + sailBob);
  ctx.closePath();
  ctx.fill();
}

function drawOceanAndWaves(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  pal: ReturnType<typeof getSkyPalette>
) {
  // Base deep -> mid -> shallow ocean bands (y: 158..292)
  fillR(ctx, 0, 158, SEASIDE_W, 30, pal.seaDeep);
  fillR(ctx, 0, 188, SEASIDE_W, 42, pal.seaMid);
  fillR(ctx, 136, 222, 360, 74, pal.seaShallow);
  // Deep bay pocket right beneath pier (x: 330..490) with soft organic coastal contour
  fillR(ctx, 332, 196, 162, 96, pal.seaMid);
  fillR(ctx, 344, 214, 144, 74, pal.seaDeep);
  // Soften left transition edge between sandy shallows and deep pier bay
  for (let row = 0; row < 12; row++) {
    const sy = 198 + row * 7;
    const stepX = 326 + Math.round(Math.sin(row * 0.65) * 6 + row * 1.1);
    fillR(ctx, stepX, sy, 14, 7, pal.seaMid);
    fillR(ctx, stepX + 12, sy + 2, 12, 6, pal.seaDeep);
  }

  // Horizon crisp shimmer line
  fillR(ctx, 0, 158, SEASIDE_W, 1.5, skyMode === 'sunset' ? '#fde68a' : skyMode === 'night' ? '#38bdf8' : '#bae6fd');

  // Sun/Moon vertical shimmer reflection pillar on ocean water
  const reflX = skyMode === 'sunset' ? 308 : skyMode === 'night' ? 424 : 414;
  for (let row = 0; row < 24; row++) {
    const ry = 161 + row * 3.8;
    const spread = 8 + row * 1.45;
    const wobble = Math.sin(t * 2.8 + row * 0.9) * (3 + row * 0.18);
    const segW = Math.max(4, spread * (0.45 + 0.35 * Math.sin(t * 3.4 + row * 1.7)));
    const alpha = Math.max(0.12, 0.72 - row * 0.025);
    ctx.fillStyle =
      skyMode === 'sunset'
        ? `rgba(254, 215, 130, ${alpha.toFixed(2)})`
        : skyMode === 'night'
          ? `rgba(186, 230, 253, ${(alpha * 0.78).toFixed(2)})`
          : `rgba(255, 255, 255, ${(alpha * 0.72).toFixed(2)})`;
    fillR(ctx, reflX + wobble - segW / 2, ry, segW, 1.5, ctx.fillStyle);
  }

  // Rolling multi-layer pixel wave crests across mid & deep sea
  for (let layer = 0; layer < 4; layer++) {
    const baseY = 172 + layer * 14;
    const speed = 12 + layer * 4.5;
    const crestColor =
      layer === 3
        ? pal.foamHi
        : skyMode === 'night'
          ? '#3872a8'
          : skyMode === 'sunset'
            ? '#f4a282'
            : '#67d4e8';
    for (let i = 0; i < 16; i++) {
      const span = SEASIDE_W + 40;
      const rawWx = i * 44 + (layer % 2) * 19 + t * speed * (layer % 2 === 0 ? 1 : -0.65);
      const wx = (((rawWx % span) + span) % span) - 20;
      const wy = baseY + Math.sin(t * 2.1 + i * 0.8 + layer) * 1.6;
      const wLen = 10 + (i % 3) * 5;
      fillR(ctx, wx, wy, wLen, 1.5, crestColor);
      if (i % 2 === 0) {
        fillR(ctx, wx + 2, wy - 1, Math.max(4, wLen - 5), 1, pal.foam);
      }
      // Crisp animated wave-crest foam sparkles riding the breaking tips!
      const crestSpark = Math.sin(t * 4.8 + i * 1.9 + layer * 2.3);
      if (crestSpark > 0.52) {
        const spX = wx + wLen * 0.45;
        const spY = wy - 1;
        fillR(ctx, spX, spY, 2, 1, pal.foamHi);
        if (crestSpark > 0.82) {
          fillR(ctx, spX + 0.5, spY - 1, 1, 3, pal.glintColor);
          fillR(ctx, spX - 1, spY, 4, 1, pal.foamHi);
        }
      }
    }
  }

  // Sea-spray foam crest & rhythmic bursting white seafoam spray droplets against headland cliff rocks (x: 470..488)
  for (let r = 0; r < 6; r++) {
    const ry = 212 + r * 9;
    const waveCyc = (t * 0.85 + r * 0.19) % 1;
    const surge = Math.sin(t * 2.6 + r * 1.3) * 2.5;
    fillR(ctx, 472 + surge - r * 0.6, ry, 8, 1.5, pal.foam);
    if (Math.sin(t * 4.2 + r * 2.1) > 0.25) {
      fillR(ctx, 473 + surge - r * 0.6, ry - 1, 3.5, 1, pal.foamHi);
    }
    // Rhythmic bursting airborne seafoam droplets spraying off rocky headland!
    if (waveCyc < 0.55) {
      const sp = waveCyc / 0.55;
      const arc = Math.sin(sp * Math.PI);
      const bx = 474 - r * 0.5 - sp * 7;
      const by = ry - arc * (6 + (r % 3) * 2.5);
      fillR(ctx, bx, by, 2, 1.5, pal.foamHi);
      fillR(ctx, bx - 3, by + 1.5, 1.5, 1.5, pal.foam);
    }
  }

  // Twinkling pixel water sparkles
  for (let i = 0; i < 36; i++) {
    const sx = 148 + hash2d(i, 71) * 336;
    const sy = 164 + hash2d(i, 83) * 96;
    const pulse = Math.sin(t * 4.2 + i * 2.1);
    if (pulse > 0.62) {
      const len = pulse > 0.85 ? 4 : 2;
      fillR(ctx, sx, sy, len, 1, pal.glintColor);
      if (pulse > 0.88) {
        fillR(ctx, sx + 1, sy - 1, 1, 3, pal.glintColor);
      }
    }
  }

  // Occasional leaping silver fish arcs & crisp water splashes across 3 turquoise ocean spots!
  const fishArcs = [
    { startX: 204, baseY: 196, span: 28, peak: 14, period: 4.8, offset: 0.6, dir: 1 },
    { startX: 306, baseY: 212, span: 26, peak: 13, period: 5.4, offset: 2.5, dir: -1 },
    { startX: 382, baseY: 212, span: 34, peak: 18, period: 3.9, offset: 0.0, dir: 1 },
  ] as const;
  for (let fi = 0; fi < fishArcs.length; fi++) {
    const fa = fishArcs[fi];
    const fishCycle = (t * 0.72 + fa.offset) % fa.period;
    if (fishCycle < 1.05) {
      const p = fishCycle / 1.05;
      const fx = fa.startX + p * fa.span * fa.dir;
      const fy = fa.baseY - Math.sin(p * Math.PI) * fa.peak;
      // Shimmering silver fish body + sunlit dorsal glint
      fillR(ctx, fx - 3, fy - 1.5, 6, 3, '#cbd5e1');
      fillR(ctx, fx - 2, fy - 1.5, 4, 1.2, '#ffffff');
      fillR(ctx, fx - (fa.dir > 0 ? 5 : -3), fy - 1, 2, 2, '#38bdf8'); // forked tail
      fillR(ctx, fx + (fa.dir > 0 ? 2 : -2.5), fy - 0.5, 1, 1, '#0f172a'); // eye
      // Crisp entry/exit splash droplets & foam ring
      if (p < 0.28 || p > 0.75) {
        const spX = p < 0.28 ? fa.startX : fa.startX + fa.span * fa.dir;
        const spP = p < 0.28 ? p / 0.28 : (p - 0.75) / 0.25;
        fillR(ctx, spX - 5 - spP * 4, fa.baseY - (1 - spP) * 5, 2, 2, pal.foamHi);
        fillR(ctx, spX + 4 + spP * 4, fa.baseY - (1 - spP) * 6, 2, 2, pal.foamHi);
        fillR(ctx, spX - 1, fa.baseY - (1 - spP) * 7, 1.5, 1.5, '#ffffff');
        fillR(ctx, spX - 4 - spP * 2, fa.baseY + 1, 8 + spP * 4, 1.5, pal.foam);
      }
    }
  }
}

function drawBeachAndTidePools(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  pal: ReturnType<typeof getSkyPalette>,
  hoveredId?: string | null,
  diggingPoolIndex?: number | null
) {
  // Golden coastal beach sand (x: 140..346, y: 226..360)
  ctx.fillStyle = pal.sandBase;
  ctx.beginPath();
  ctx.moveTo(138, 240);
  ctx.quadraticCurveTo(212, 224, 286, 232);
  ctx.quadraticCurveTo(324, 236, 348, 250);
  ctx.lineTo(348, 360);
  ctx.lineTo(138, 360);
  ctx.closePath();
  ctx.fill();

  // Upper dry sunlit sand dither
  ctx.fillStyle = pal.sandLight;
  ctx.beginPath();
  ctx.moveTo(142, 260);
  ctx.quadraticCurveTo(234, 248, 342, 270);
  ctx.lineTo(342, 316);
  ctx.lineTo(142, 316);
  ctx.closePath();
  ctx.fill();

  // Micro-pixel sand grain speckles & tiny shells
  for (let i = 0; i < 110; i++) {
    const gx = 148 + hash2d(i, 101) * 188;
    const gy = 236 + hash2d(i, 107) * 66;
    const col = i % 3 === 0 ? pal.sandWet : i % 5 === 0 ? '#fffbeb' : pal.sandBase;
    fillR(ctx, gx, gy, 1.5, 1, col);
  }

  // Animated 3-layer breathing tide line with wet sand & frothy pixel foam lace
  const tideShift = Math.sin(t * 1.45) * 4.5;
  // Wet sand band
  ctx.fillStyle = pal.sandWet;
  ctx.beginPath();
  ctx.moveTo(142, 236 + tideShift * 0.4);
  ctx.quadraticCurveTo(218, 222 + tideShift * 0.5, 294, 232 + tideShift * 0.4);
  ctx.lineTo(338, 244 + tideShift * 0.3);
  ctx.lineTo(338, 252 + tideShift * 0.2);
  ctx.quadraticCurveTo(222, 236 + tideShift * 0.3, 142, 247 + tideShift * 0.3);
  ctx.closePath();
  ctx.fill();

  // 3 animated rolling surf foam ribbons
  for (let w = 0; w < 3; w++) {
    const phase = (t * 0.55 + w * 0.33) % 1;
    const wyOff = -8 + phase * 14;
    const alpha = Math.sin(phase * Math.PI) * 0.9;
    ctx.fillStyle = `rgba(240, 253, 255, ${alpha.toFixed(2)})`;
    for (let x = 144; x < 334; x += 6) {
      const arch = Math.sin(((x - 144) / 190) * Math.PI) * -9 + Math.sin(x * 0.14 + t * 2.5 + w) * 1.6;
      const y = 236 + arch + wyOff;
      fillR(ctx, x, y, 5, 1.5, ctx.fillStyle);
      if ((x / 6) % 2 === 0) {
        fillR(ctx, x + 1, y - 1, 2.5, 1, pal.foamHi);
      }
    }
  }

  // Rhythmic white seafoam spray droplets popping & bursting along the breaking beach shoreline!
  for (let s = 0; s < 10; s++) {
    const sp = (t * 0.92 + s * 0.17) % 1;
    if (sp < 0.58) {
      const p = sp / 0.58;
      const arc = Math.sin(p * Math.PI);
      const sx = 152 + s * 18.5 + Math.sin(s * 2.7) * 4;
      const archY = Math.sin(((sx - 144) / 190) * Math.PI) * -9;
      const sy = 235 + archY - arc * (4.5 + (s % 3) * 1.8);
      fillR(ctx, sx - p * 2.5, sy, 1.5, 1.5, pal.foamHi);
      fillR(ctx, sx + 2 + p * 2.5, sy + 0.8, 1.5, 1.5, pal.foam);
    }
  }

  // 3 Sparkling Interactive Tide Pools with skittering pixel crabs, starfish & shells
  SEASIDE_TIDE_POOLS.forEach((pool, idx) => {
    const isHover = hoveredId === `pool_${idx}`;
    const isDigging = diggingPoolIndex === idx;

    // Wet sand rim & mossy pebbles
    ctx.fillStyle = pal.sandWet;
    ctx.beginPath();
    ctx.ellipse(pool.cx, pool.cy + 1, pool.rx + 3, pool.ry + 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pool water outer & inner turquoise tones
    ctx.fillStyle = skyMode === 'night' ? '#155e75' : '#0891b2';
    ctx.beginPath();
    ctx.ellipse(pool.cx, pool.cy, pool.rx, pool.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = skyMode === 'night' ? '#22d3ee' : '#67e8f9';
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(pool.cx - 2, pool.cy - 1, pool.rx * 0.72, pool.ry * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Hover highlight ring (crisp pixel ring)
    if (isHover || isDigging) {
      ctx.strokeStyle = isDigging ? '#fde047' : '#fef08a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(pool.cx, pool.cy, pool.rx + 2, pool.ry + 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Coastal pebbles around pool edge
    fillR(ctx, pool.cx - pool.rx + 1, pool.cy + 4, 4, 2.5, '#64748b');
    fillR(ctx, pool.cx - pool.rx + 2, pool.cy + 4, 2, 1, '#94a3b8');
    fillR(ctx, pool.cx + pool.rx - 5, pool.cy - 4, 4, 2.5, '#78716c');
    fillR(ctx, pool.cx + pool.rx - 4, pool.cy - 4, 2, 1, '#a8a29e');

    // Animated water shimmer ripple inside pool
    const rip = Math.sin(t * 3.1 + idx * 1.9);
    fillR(ctx, pool.cx - 8 + rip * 2, pool.cy - 2, 7, 1, '#ffffff');
    fillR(ctx, pool.cx + 2 - rip * 1.5, pool.cy + 2, 5, 1, '#cffafe');

    // Pool inhabitants (skittering crab / starfish / spiral conch)
    if (idx === 0 || idx === 2) {
      // Skittering micro-pixel red crab!
      const crabOff = Math.sin(t * 2.6 + idx * 2.2) * 8;
      const cx = pool.cx + crabOff;
      const cy = pool.cy + 1 + Math.abs(Math.sin(t * 8 + idx)) * -1;
      fillR(ctx, cx - 3, cy - 1.5, 6, 3.5, '#ef4444');
      fillR(ctx, cx - 2, cy - 1.5, 4, 1, '#fca5a5');
      // Claws & legs
      fillR(ctx, cx - 4.5, cy - 2.5, 2, 2, '#dc2626');
      fillR(ctx, cx + 2.5, cy - 2.5, 2, 2, '#dc2626');
      fillR(ctx, cx - 1.5, cy - 2.5, 1, 1, '#0f172a');
      fillR(ctx, cx + 1, cy - 2.5, 1, 1, '#0f172a');
    }
    if (idx === 1 || idx === 0) {
      // Orange micro-pixel starfish
      const sx = pool.cx + (idx === 1 ? -7 : 10);
      const sy = pool.cy + (idx === 1 ? 1 : -2);
      fillR(ctx, sx, sy - 2, 1.5, 5, '#fb923c');
      fillR(ctx, sx - 2, sy, 5.5, 1.5, '#fb923c');
      fillR(ctx, sx, sy, 1.5, 1.5, '#fed7aa');
    }
    if (idx === 1 || idx === 2) {
      // Pink pearl shell
      const shx = pool.cx + (idx === 1 ? 9 : -9);
      const shy = pool.cy + (idx === 1 ? -1 : 2);
      fillR(ctx, shx - 2, shy - 1.5, 4.5, 3, '#f472b6');
      fillR(ctx, shx - 1, shy - 1.5, 2.5, 1, '#fce7f3');
    }

    // Sparkling treasure glint star above pool
    const starPulse = Math.sin(t * 4.5 + idx * 2.3);
    if (starPulse > 0.25 || isHover || isDigging) {
      const gx = pool.cx + Math.cos(idx * 2.1) * 6;
      const gy = pool.cy - 4 - (isDigging ? Math.abs(Math.sin(t * 18)) * 6 : 0);
      fillR(ctx, gx - 2, gy, 5, 1, '#fef08a');
      fillR(ctx, gx, gy - 2, 1, 5, '#fef08a');
      fillR(ctx, gx, gy, 1, 1, '#ffffff');
    }
  });

  // Striped Beach Umbrella + Beach Mat + Wooden Sand Bucket (left side of beach x: 158..198)
  // Soft oval shadow
  ctx.fillStyle = 'rgba(65, 40, 18, 0.24)';
  ctx.beginPath();
  ctx.ellipse(174, 250, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rolled striped beach mat
  drawBevelPanel(ctx, 182, 246, 20, 9, '#38bdf8', '#bae6fd', '#0284c7', '#1e293b');
  fillR(ctx, 186, 247, 3, 7, '#ffffff');
  fillR(ctx, 193, 247, 3, 7, '#ffffff');
  // Sand bucket + tiny shovel
  drawBevelPanel(ctx, 160, 246, 7, 7, '#f59e0b', '#fef08a', '#b45309', '#3b1d0a');
  fillR(ctx, 168, 249, 4, 1.5, '#ef4444');
  // Umbrella wooden pole
  fillR(ctx, 173, 224, 2.5, 27, '#78350f');
  fillR(ctx, 173, 224, 1, 27, '#b45309');
  // Scalloped red-and-cream striped umbrella canopy
  ctx.fillStyle = '#1f1614';
  ctx.beginPath();
  ctx.arc(174, 227, 19.5, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  const stripes = ['#ef4444', '#fffbeb', '#ef4444', '#fffbeb', '#ef4444'];
  for (let s = 0; s < stripes.length; s++) {
    const a0 = Math.PI + (s / stripes.length) * Math.PI;
    const a1 = Math.PI + ((s + 1) / stripes.length) * Math.PI;
    ctx.fillStyle = stripes[s];
    ctx.beginPath();
    ctx.moveTo(174, 211);
    ctx.arc(174, 226.5, 18, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  // Umbrella wooden finial tip
  fillR(ctx, 173, 207, 2.5, 3, '#fbbf24');
}

function drawCoastalStationAndTrain(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  season: TownSeason,
  hoveredId?: string | null
) {
  const isHover = hoveredId === 'station';

  // Stone sea-wall embankment under railway (x: 0..146, y: 186..238)
  drawBevelPanel(ctx, 0, 194, 146, 44, '#78716c', '#a8a29e', '#44403c', '#26201c');
  // Individual chiseled coastal stone blocks
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 10; col++) {
      const bx = col * 15 + (row % 2) * 7 - 2;
      const by = 197 + row * 10;
      if (bx < 140) {
        fillR(ctx, bx, by, 13, 8, (row + col) % 2 === 0 ? '#8a827b' : '#716a64');
        fillR(ctx, bx, by, 13, 1, '#b5aea6');
        fillR(ctx, bx, by + 7, 13, 1, '#4d4743');
      }
    }
  }

  // Coastal railway tracks & weathered ties (y: 186..196)
  fillR(ctx, 0, 190, 148, 5, '#57534e');
  for (let x = 2; x < 146; x += 7) {
    fillR(ctx, x, 189, 4, 6, '#5c3a21');
    fillR(ctx, x, 189, 4, 1, '#855834');
  }
  fillR(ctx, 0, 190, 146, 1.5, '#cbd5e1');
  fillR(ctx, 0, 194, 146, 1.5, '#94a3b8');

  // Buffer stop at end of coastal track (x: 136..145)
  drawBevelPanel(ctx, 136, 182, 9, 13, '#b91c1c', '#f87171', '#7f1d1d', '#241414');
  fillR(ctx, 137, 185, 7, 2.5, '#fef08a');

  // === PARKED EXPRESS TRAIN: K404 STARLIGHT PHANTOM vs CLASSIC CYAN-CREAM COASTAL ===
  const steamBob = Math.sin(t * 2.2) * 0.5;
  const isK404 = getEquippedTrainSkin() === 'k404_express';

  if (isK404) {
    // Luminous astral-violet & gold stardust exhaust wisps rising from K404 roof vent
    for (let p = 0; p < 5; p++) {
      const sp = (((t * 0.62 + p * 0.2) % 1) + 1) % 1;
      const sx = 108 - sp * 18 + Math.sin(t * 2.6 + p) * 2.5;
      const sy = 144 - sp * 25;
      const sr = 2.2 + sp * 4.2;
      if (!Number.isFinite(sr) || sr <= 0) continue;
      ctx.fillStyle =
        p % 2 === 0
          ? `rgba(192, 132, 252, ${((1 - sp) * 0.5).toFixed(2)})`
          : `rgba(254, 240, 138, ${((1 - sp) * 0.45).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Obsidian-armored bogies & glowing gold-rimmed wheels
    for (const wx of [18, 34, 86, 102, 118]) {
      fillR(ctx, wx - 4.5, 185, 9, 6, '#090617');
      fillR(ctx, wx - 3, 186, 6, 4, '#b45309');
      fillR(ctx, wx - 1.5, 187, 3, 2, '#fef08a');
    }
    // Subtle astral violet under-chassis shimmer along track
    fillR(ctx, 8, 189, 120, 1.5, 'rgba(168, 85, 247, 0.52)');

    // Obsidian-indigo armored body with beveled midnight sheen
    drawBevelPanel(ctx, 4, 154 + steamBob, 126, 33, '#15102b', '#352766', '#0a0717', '#05030d');
    // Deep royal-amethyst upper armor plating & metallic roof bevel
    fillR(ctx, 5, 155 + steamBob, 124, 14, '#1f1640');
    fillR(ctx, 5, 155 + steamBob, 124, 1.5, '#6d28d9');
    // Armored vertical seam ribs & golden micro-rivets
    for (const rx of [28, 48, 68, 88, 108]) {
      fillR(ctx, rx, 156 + steamBob, 1, 29, '#0d091c');
      fillR(ctx, rx + 1, 175 + steamBob, 1, 1, '#fde047');
    }

    // Dual burnished-gold & astral-violet neon express stripes!
    const neonPulse = 0.72 + 0.28 * Math.sin(t * 5.2);
    fillR(ctx, 5, 169.5 + steamBob, 125, 2, '#d97706');
    fillR(ctx, 5, 169.5 + steamBob, 125, 1, '#fef08a');
    fillR(ctx, 5, 172 + steamBob, 125, 2, `rgba(192, 132, 252, ${neonPulse.toFixed(2)})`);
    fillR(ctx, 5, 172.5 + steamBob, 125, 1, '#e879f9');

    // Angled armored obsidian-gold aerodynamic locomotive nose (x: 120..135)
    fillR(ctx, 121, 156 + steamBob, 12, 29, '#120d26');
    fillR(ctx, 121, 156 + steamBob, 10, 13, '#24194a');
    fillR(ctx, 129, 161 + steamBob, 5, 24, '#0c081c');
    // Golden prow spear trim & astral stripe on nose
    fillR(ctx, 121, 169.5 + steamBob, 13, 2, '#fbbf24');
    fillR(ctx, 121, 172 + steamBob, 13, 1.8, '#c084fc');
    fillR(ctx, 131, 163 + steamBob, 2.5, 6, '#38bdf8'); // sleek cockpit visor

    // Streamlined obsidian-gold roof + astral star-crest dome vent
    drawBevelPanel(ctx, 6, 149 + steamBob, 119, 6, '#1c1438', '#4c3582', '#0d081c', '#05030d');
    fillR(ctx, 8, 150 + steamBob, 115, 1, '#f59e0b');
    fillR(ctx, 30, 147 + steamBob, 16, 3, '#b45309');
    fillR(ctx, 32, 146.5 + steamBob, 12, 1.5, '#fef08a');
    // Twin golden astral horn / collector housing
    fillR(ctx, 97, 146 + steamBob, 16, 4, '#92400e');
    fillR(ctx, 99, 145 + steamBob, 12, 1.5, '#fef08a');
    fillR(ctx, 104, 143 + steamBob, 2, 2, '#c084fc');

    // Glowing violet-gold starry panoramic windows!
    for (const wx of [11, 31, 51, 71, 91, 111]) {
      const ww = wx === 111 ? 11 : 14;
      drawBevelPanel(ctx, wx, 157 + steamBob, ww, 11, '#311b63', '#f59e0b', '#1a0c38', '#d97706');
      // Warm golden-lavender cosmic window radiance
      fillR(ctx, wx + 1.5, 158.5 + steamBob, ww - 3, 4, '#6d28d9');
      fillR(ctx, wx + 1.5, 162.5 + steamBob, ww - 3, 4, '#f59e0b');
      fillR(ctx, wx + 2, 163.5 + steamBob, ww - 4, 2, '#fef08a');
      // Twinkling micro-pixel stars inside the glass
      const tw = Math.sin(t * 4.5 + wx) > 0;
      fillR(ctx, wx + 3, 159.5 + steamBob, 1.5, 1.5, tw ? '#ffffff' : '#fef08a');
      if (ww > 11) {
        fillR(ctx, wx + ww - 5, 160.5 + steamBob, 1.5, 1.5, tw ? '#67e8f9' : '#f5d0fe');
      }
      if (skyMode !== 'day') {
        drawLayeredHalo(ctx, wx + ww / 2, 162.5 + steamBob, 9, '253, 224, 71', 0.16, 2);
      }
    }

    // Glowing inlaid `K404` emblem plaque on lower armored hull (x: 49..83, y: 175..185)
    drawLayeredHalo(ctx, 66, 180 + steamBob, 18, '253, 224, 71', 0.24, 3);
    drawBevelPanel(ctx, 49, 175.5 + steamBob, 34, 9.5, '#120924', '#fef08a', '#92400e', '#f59e0b');
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 6.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('K404', 66, 182.5 + steamBob);
    ctx.textAlign = 'left';

    // Astral golden-violet locomotive headlight + luminous layered beam cone
    fillR(ctx, 131.5, 173 + steamBob, 3.5, 4, '#fef9c3');
    drawLayeredHalo(ctx, 133, 175 + steamBob, 10, '254, 240, 138', 0.45, 3);
    ctx.fillStyle = skyMode === 'night' ? 'rgba(254, 240, 138, 0.26)' : 'rgba(232, 121, 249, 0.15)';
    ctx.beginPath();
    ctx.moveTo(134, 174 + steamBob);
    ctx.lineTo(182, 162 + steamBob);
    ctx.lineTo(182, 189 + steamBob);
    ctx.lineTo(134, 176.5 + steamBob);
    ctx.closePath();
    ctx.fill();

    // Drifting cosmic stardust particles orbiting the parked K404 express!
    for (let i = 0; i < 14; i++) {
      const sp = (t * 0.42 + hash2d(i, 613)) % 1;
      const px = 8 + hash2d(i, 619) * 126 + Math.sin(t * 2.2 + i) * 4;
      const py = 186 - sp * 42;
      const alpha = Math.sin(sp * Math.PI);
      const col =
        i % 3 === 0
          ? `rgba(254, 240, 138, ${alpha.toFixed(2)})`
          : i % 3 === 1
            ? `rgba(192, 132, 252, ${alpha.toFixed(2)})`
            : `rgba(103, 232, 249, ${alpha.toFixed(2)})`;
      fillR(ctx, px, py, 1.5, 1.5, col);
      if (i % 4 === 0 && alpha > 0.6) {
        fillR(ctx, px - 1, py, 3.5, 0.8, col);
        fillR(ctx, px + 0.3, py - 1, 0.8, 3.5, col);
      }
    }
  } else {
    // Gentle rising steam puffs from coastal express roof vent
    for (let p = 0; p < 4; p++) {
      const sp = (((t * 0.55 + p * 0.25) % 1) + 1) % 1;
      const sx = 108 - sp * 14 + Math.sin(t * 2 + p) * 2;
      const sy = 145 - sp * 22;
      const sr = 2.5 + sp * 4.5;
      if (!Number.isFinite(sr) || sr <= 0) continue;
      ctx.fillStyle = `rgba(241, 245, 249, ${((1 - sp) * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bogies & iron wheels
    for (const wx of [18, 34, 86, 102, 118]) {
      fillR(ctx, wx - 4, 185, 8, 6, '#1e293b');
      fillR(ctx, wx - 2.5, 186.5, 5, 3, '#64748b');
      fillR(ctx, wx - 1, 187.5, 2, 1, '#e2e8f0');
    }

    // Train body (two-tone cream upper + coastal teal lower + gold pinstripe)
    drawBevelPanel(ctx, 4, 154 + steamBob, 126, 33, '#0e7490', '#22d3ee', '#155e75', '#13202c');
    fillR(ctx, 5, 155 + steamBob, 124, 15, '#fef9e7');
    fillR(ctx, 5, 155 + steamBob, 124, 2, '#ffffff');
    // Gold express trim line
    fillR(ctx, 5, 170 + steamBob, 124, 2, '#f59e0b');
    fillR(ctx, 5, 170 + steamBob, 124, 1, '#fef08a');
    // Sloped aerodynamic locomotive nose on right (x: 120..134)
    fillR(ctx, 122, 156 + steamBob, 11, 29, '#0891b2');
    fillR(ctx, 122, 156 + steamBob, 9, 14, '#fef9e7');
    fillR(ctx, 130, 162 + steamBob, 4, 23, '#0e7490');
    fillR(ctx, 122, 170 + steamBob, 12, 2, '#fbbf24');
    // Rounded roof & brass roof vents
    drawBevelPanel(ctx, 6, 149 + steamBob, 118, 6, '#334155', '#64748b', '#1e293b', '#0f172a');
    fillR(ctx, 32, 147 + steamBob, 12, 3, '#94a3b8');
    fillR(ctx, 98, 146 + steamBob, 14, 4, '#b45309'); // chimney/horn housing
    fillR(ctx, 100, 145 + steamBob, 10, 1.5, '#fde68a');

    // Illuminated passenger windows with cozy curtains
    const winGlow = skyMode === 'night' ? '#fef08a' : skyMode === 'sunset' ? '#fde68a' : '#bae6fd';
    const winHi = skyMode === 'night' ? '#ffffff' : '#e0f2fe';
    for (const wx of [12, 32, 52, 72, 92, 112]) {
      const ww = wx === 112 ? 12 : 14;
      drawBevelPanel(ctx, wx, 157 + steamBob, ww, 11, winGlow, winHi, '#38bdf8', '#1e293b');
      // Tiny curtain valance
      fillR(ctx, wx + 1, 158 + steamBob, 3, 5, '#fb7185');
      if (wx < 110) fillR(ctx, wx + ww - 4, 158 + steamBob, 3, 5, '#fb7185');
      // Glass diagonal glint
      fillR(ctx, wx + 4, 159 + steamBob, 2, 1.5, '#ffffff');
    }

    // Brass locomotive headlight + translucent cone at sunset/night
    fillR(ctx, 131, 173 + steamBob, 3.5, 4, '#fef08a');
    if (skyMode !== 'day') {
      ctx.fillStyle = skyMode === 'night' ? 'rgba(254, 249, 195, 0.24)' : 'rgba(254, 240, 138, 0.14)';
      ctx.beginPath();
      ctx.moveTo(134, 174 + steamBob);
      ctx.lineTo(176, 164 + steamBob);
      ctx.lineTo(176, 188 + steamBob);
      ctx.lineTo(134, 176 + steamBob);
      ctx.closePath();
      ctx.fill();
    }
  }

  // === WOODEN COASTAL STATION PLATFORM & CANOPY (x: 10..148, y: 198..258) ===
  // Timber platform deck
  drawBevelPanel(ctx, 8, 232, 138, 24, '#c28b59', '#dfa975', '#8c5a32', '#2e1b0f');
  for (let py = 236; py < 254; py += 5) {
    fillR(ctx, 10, py, 134, 1, '#9c673b');
  }
  // Yellow safety tactile edge stripe
  fillR(ctx, 10, 233, 134, 2, '#facc15');

  // Support timber pillars with angled roof rafters & diagonal knee-brackets
  for (const px of [20, 68, 116]) {
    drawBevelPanel(ctx, px, 206, 6, 36, '#7c4a26', '#a86b3e', '#522e14', '#26150b');
    // Diagonal timber knee-brackets bracing each pillar to the canopy header beam
    for (let s = 0; s < 7; s++) {
      // Left bracket
      if (px > 16) {
        fillR(ctx, px - 1 - s, 215 - s, 2, 2, '#26150b');
        fillR(ctx, px - 1 - s, 214.5 - s, 1.5, 1.5, '#8c5328');
        fillR(ctx, px - 1 - s, 214 - s, 1, 0.5, '#b87948');
      }
      // Right bracket
      if (px < 124) {
        fillR(ctx, px + 5 + s, 215 - s, 2, 2, '#26150b');
        fillR(ctx, px + 5 + s, 214.5 - s, 1.5, 1.5, '#7c4a26');
      }
    }
  }
  // Longitudinal canopy header beam & angled roof rafter tails
  drawBevelPanel(ctx, 12, 207, 124, 3.5, '#6b3e1f', '#9c6239', '#45240e', '#24140a');
  for (let rx = 15; rx <= 131; rx += 12) {
    fillR(ctx, rx, 209.5, 2.5, 2.5, '#3b200e');
    fillR(ctx, rx + 0.5, 209.5, 1.5, 1.5, '#8c5328');
  }
  // Crisp eaves drop shadow cast across upper timber pillars & platform wall
  fillR(ctx, 11, 211, 126, 4, 'rgba(12, 24, 42, 0.28)');
  fillR(ctx, 12, 215, 124, 3, 'rgba(12, 24, 42, 0.14)');
  fillR(ctx, 10, 232, 134, 4, 'rgba(12, 24, 42, 0.16)');

  // Blue-and-white striped coastal station awning roof + scalloped valance fringe
  drawBevelPanel(ctx, 10, 195, 128, 14, '#0284c7', '#7dd3fc', '#0369a1', '#0c2338');
  // Subtle angled canopy ridge highlight & rafter rib creases
  fillR(ctx, 12, 196.5, 124, 1.5, '#bae6fd');
  for (let sx = 12; sx < 134; sx += 12) {
    fillR(ctx, sx, 198, 6, 9, '#f8fafc');
    fillR(ctx, sx, 207, 6, 1.5, '#cbd5e1');
    // Subtle sloped rafter seam lines
    fillR(ctx, sx - 0.5, 197, 0.5, 10.5, 'rgba(12, 35, 56, 0.3)');
    fillR(ctx, sx + 5.5, 197, 0.5, 10.5, 'rgba(12, 35, 56, 0.3)');
    // Crisp pixel-stepped scalloped valance tabs (alternating white & azure)
    fillR(ctx, sx, 209, 6, 2, '#0c2338');
    fillR(ctx, sx + 1, 211, 4, 1.5, '#0c2338');
    fillR(ctx, sx + 0.5, 209, 5, 1.5, '#f8fafc');
    fillR(ctx, sx + 1.5, 210.5, 3, 1, '#e2e8f0');

    if (sx + 6 < 134) {
      fillR(ctx, sx + 6, 209, 6, 2, '#0c2338');
      fillR(ctx, sx + 7, 211, 4, 1.5, '#0c2338');
      fillR(ctx, sx + 6.5, 209, 5, 1.5, '#0284c7');
      fillR(ctx, sx + 7.5, 210.5, 3, 1, '#0369a1');
    }
  }
  // Winter snow frost on station roof
  if (season === 'winter') {
    fillR(ctx, 11, 194, 126, 3, '#f8fafc');
    fillR(ctx, 14, 197, 18, 2, '#e0f2fe');
    fillR(ctx, 64, 197, 24, 2, '#e0f2fe');
  }

  // Hanging warm brass station lantern
  fillR(ctx, 45, 209, 1.5, 5, '#334155');
  drawBevelPanel(ctx, 42, 214, 7, 8, '#fde047', '#ffffff', '#d97706', '#291709');
  if (skyMode !== 'day') {
    drawLayeredHalo(ctx, 45.5, 218, 22, '253, 224, 71', skyMode === 'night' ? 0.42 : 0.26, 4);
  }

  // Wooden coastal waiting bench
  drawBevelPanel(ctx, 29, 236, 34, 6, '#a16207', '#eab308', '#713f12', '#261408');
  drawBevelPanel(ctx, 28, 242, 36, 5, '#b45309', '#f59e0b', '#78350f', '#261408');
  fillR(ctx, 31, 247, 3, 5, '#451a03');
  fillR(ctx, 58, 247, 3, 5, '#451a03');

  // Blue-and-white Coastal Timetable Sign ("东东观海站")
  fillR(ctx, 126, 236, 2.5, 16, '#334155');
  drawBevelPanel(ctx, 114, 216, 28, 21, '#f8fafc', '#ffffff', '#cbd5e1', '#0f2942');
  fillR(ctx, 115, 217, 26, 5, '#0284c7');
  fillR(ctx, 117, 224, 14, 2, '#334155');
  fillR(ctx, 117, 228, 20, 1.5, '#64748b');
  fillR(ctx, 117, 231, 16, 1.5, '#0ea5e9');

  // Wildflower planter box on station edge
  drawBevelPanel(ctx, 76, 244, 28, 9, '#854d0e', '#ca8a04', '#422006', '#24140a');
  const flowerColors =
    season === 'spring'
      ? ['#f9a8d4', '#fbcfe8', '#fef08a']
      : season === 'autumn'
        ? ['#fb923c', '#f59e0b', '#ef4444']
        : season === 'winter'
          ? ['#bae6fd', '#e0f2fe', '#ffffff']
          : ['#38bdf8', '#f472b6', '#fde047'];
  for (let i = 0; i < 6; i++) {
    fillR(ctx, 79 + i * 4, 241, 3, 3, '#22c55e');
    fillR(ctx, 79.5 + i * 4, 239.5, 2, 2, flowerColors[i % flowerColors.length]);
  }

  // Hover subtle outline glow around station sign (pure crisp integer pixel border)
  if (isHover) {
    drawPixelOutlineRect(ctx, 113, 215, 30, 23, '#fde047', 1);
  }
}

function drawFishingPierAndBoat(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hoveredId?: string | null
) {
  const isHover = hoveredId === 'pier';

  // === TIMBER PILINGS WITH BARNACLES & FOAM RINGS ===
  const pilings = [346, 378, 414, 456];
  for (const px of pilings) {
    // Water foam ring around piling base
    const fWave = Math.sin(t * 2.5 + px * 0.1) * 1;
    ctx.fillStyle = 'rgba(224, 247, 250, 0.65)';
    fillR(ctx, px - 4, 267 + fWave, 15, 2, ctx.fillStyle);
    // Reflection in deep sea
    fillR(ctx, px + 1, 269, 5, 11, 'rgba(30, 20, 14, 0.34)');
    // Timber piling
    drawBevelPanel(ctx, px, 246, 7, 23, '#6b4226', '#9a633c', '#452714', '#1f120a');
    // Barnacle micro-dots near waterline
    fillR(ctx, px + 1, 263, 2, 1.5, '#cbd5e1');
    fillR(ctx, px + 4, 261, 2, 2, '#94a3b8');
    fillR(ctx, px + 2, 265, 2.5, 1.5, '#e2e8f0');
  }

  // === STEPPED TIMBER PIER APPROACH STAIRS (x: 340..378, y: 248..294) ===
  // Cast water/sand shadow under approach stairs
  fillR(ctx, 339, 252, 40, 42, 'rgba(15, 23, 42, 0.22)');
  // Base stepped stair body
  fillR(ctx, 342, 249, 34, 45, '#26160c');
  // 7 crisp stepped wooden treads with sunlit nosing, plank grain & dark recessed risers
  const stepCount = 7;
  for (let s = 0; s < stepCount; s++) {
    const sy = 250 + s * 6;
    const treadTone = s % 2 === 0 ? '#b0794d' : '#a46e44';
    // Bright sunlit tread top nosing
    fillR(ctx, 344, sy, 30, 1.5, '#e0aa77');
    // Main wooden tread face
    fillR(ctx, 344, sy + 1.5, 30, 2, treadTone);
    // Subtle wood plank seam & iron nail heads
    fillR(ctx, 346, sy + 2, 1, 1, '#3b2314');
    fillR(ctx, 371, sy + 2, 1, 1, '#3b2314');
    fillR(ctx, 355 + (s % 2) * 5, sy + 1.5, 1, 2, '#7d4f2c');
    // Dark vertical stair riser + crisp cast shadow directly below overhanging nosing
    fillR(ctx, 344, sy + 3.5, 30, 1, '#3b2212');
    fillR(ctx, 344, sy + 4.5, 30, 1.5, '#59361d');
  }
  // Flanking side timber stringers / cheek beams with beveled top caps
  drawBevelPanel(ctx, 340, 248, 4.5, 46, '#7a4b29', '#b57b4a', '#4a2a14', '#221209');
  drawBevelPanel(ctx, 373.5, 248, 4.5, 46, '#7a4b29', '#b57b4a', '#4a2a14', '#221209');
  // Sturdy wooden mooring bollards flanking foot of approach ramp
  for (const rbx of [339, 373]) {
    drawBevelPanel(ctx, rbx, 284, 6.5, 11, '#784624', '#a86b3e', '#4d2b14', '#211209');
    fillR(ctx, rbx + 1, 283, 4.5, 1.5, '#cbd5e1');
    fillR(ctx, rbx + 0.5, 289, 5.5, 1.5, '#d6b47c'); // hemp rope wrap
    fillR(ctx, rbx + 0.5, 290.5, 5.5, 1, '#9a7440');
  }

  // === MAIN EXTENDED TIMBER PIER DECK (x: 338..468, y: 230..252) ===
  drawBevelPanel(ctx, 338, 230, 130, 22, '#a67248', '#d19866', '#734a2a', '#24150b');
  // Individual vertical planks with grain & iron nail rivets
  for (let x = 342; x < 464; x += 7) {
    fillR(ctx, x, 232, 1, 18, '#6e4526');
    if ((x / 7) % 2 === 0) {
      fillR(ctx, x + 2, 233, 4, 16, '#b07b50');
    }
    fillR(ctx, x + 3, 234, 1, 1, '#361f11');
    fillR(ctx, x + 3, 247, 1, 1, '#361f11');
  }

  // Pier top safety bollards + hemp collar wraps + crisp pixel-snapped rope swags
  for (const bx of [344, 384, 424, 460]) {
    drawBevelPanel(ctx, bx, 224, 7, 10, '#784624', '#a86b3e', '#4d2b14', '#211209');
    fillR(ctx, bx + 1, 223, 5, 1.5, '#cbd5e1'); // weathered pale cap
    fillR(ctx, bx + 0.5, 228, 6, 1.5, '#d6b47c'); // wrapped mooring collar
    fillR(ctx, bx + 0.5, 229.5, 6, 0.8, '#8c6638');
  }
  // Crisp pixel-snapped hemp rope swags between back bollards (zero smooth stroke!)
  for (const [x1, x2] of [
    [351, 383],
    [391, 423],
    [431, 459],
  ]) {
    drawPixelCatenaryRope(ctx, x1, 228.5, x2, 228.5, 4.5, '#d6b47c', '#4a3219', '#f5deb3');
  }

  // Pixel-stepped coiled hemp mooring rope tucked beside north pier rail (x: 454..464, y: 231..237)
  fillR(ctx, 454, 232, 10, 4, '#4a3219');
  fillR(ctx, 455, 231, 8, 6, '#4a3219');
  fillR(ctx, 455, 232, 8, 4, '#b48a52');
  fillR(ctx, 456, 231.5, 6, 4, '#d6b47c');
  fillR(ctx, 457, 232.5, 4, 2, '#8c6638');
  fillR(ctx, 458, 233, 2, 1, '#e6c68a');

  // Wooden fish crate & tackle bucket tucked onto north pier rail lip (y: 224..232)
  drawBevelPanel(ctx, 354, 224, 13, 8, '#925d33', '#c48956', '#613a1c', '#24140a');
  fillR(ctx, 356, 227.5, 9, 1, '#5c361a');
  // Brass Pier Lantern Post at tip of pier (x: 462, y: 204..234) with lively warm shimmer!
  const pierFlicker = 0.86 + 0.14 * Math.sin(t * 6.4) + 0.06 * Math.sin(t * 11.2);
  fillR(ctx, 462, 206, 2.5, 22, '#334155');
  fillR(ctx, 456, 206, 8, 2, '#334155');
  drawBevelPanel(
    ctx,
    454,
    208,
    6,
    8,
    pierFlicker > 0.94 ? '#fef9c3' : '#fde047',
    '#ffffff',
    '#d97706',
    '#241608'
  );
  // Crisp flickering inner flame pixel
  fillR(ctx, 456.5, 210.5, 1.5, 3, '#ffffff');
  drawLayeredHalo(
    ctx,
    457,
    212,
    (skyMode === 'night' ? 29 : skyMode === 'sunset' ? 21 : 12) * (0.94 + pierFlicker * 0.08),
    '253, 224, 71',
    (skyMode === 'night' ? 0.5 : skyMode === 'sunset' ? 0.34 : 0.14) * pierFlicker,
    4
  );
  // Lively golden lantern shimmer sparkles & shimmering water reflection bars below pier tip
  if (skyMode !== 'day') {
    for (let m = 0; m < 4; m++) {
      const ang = t * 1.6 + (m * Math.PI) / 2;
      const mx = 457 + Math.cos(ang) * (7 + (m % 2) * 3);
      const my = 212 + Math.sin(ang * 1.3) * 5;
      const ma = 0.4 + 0.6 * Math.abs(Math.sin(t * 4.5 + m * 1.7));
      fillR(ctx, mx, my, 1.5, 1.5, `rgba(254, 249, 195, ${ma.toFixed(2)})`);
    }
    // Warm dancing golden water reflection strips under pier lantern
    for (let row = 0; row < 5; row++) {
      const ry = 256 + row * 4.5;
      const rw = Math.max(4, 15 - row * 2 + Math.sin(t * 4.2 + row * 1.4) * 2.5);
      const rxOff = Math.sin(t * 3.1 + row * 1.9) * 2.5;
      const ra = (skyMode === 'night' ? 0.42 : 0.24) * (1 - row * 0.14) * pierFlicker;
      fillR(ctx, 457 + rxOff - rw / 2, ry, rw, 1.5, `rgba(254, 240, 138, ${ra.toFixed(2)})`);
    }
  }

  // === GENTLY BOBBING PAINTED FISHING BOAT ("海风号", x: 394..462, y: 256..284) ===
  const bobY = Math.sin(t * 2.0) * 1.8;
  const tilt = Math.sin(t * 1.4) * 0.6;
  const bx = 398;
  const by = 266 + bobY;

  // Water ripple reflection under hull
  ctx.fillStyle = 'rgba(224, 247, 250, 0.55)';
  fillR(ctx, bx + 4, by + 13, 52, 1.5, ctx.fillStyle);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  fillR(ctx, bx + 8, by + 15, 44, 4, ctx.fillStyle);

  // Crisp pixel-snapped mooring line from bollard to boat bow
  drawPixelCatenaryRope(ctx, 427, 230, bx + 6, by + 4, 8, '#d6b47c', '#4a3219', '#f5deb3');

  // Boat mast & fluttering crimson pennant
  fillR(ctx, bx + 28, by - 16 + tilt, 2, 20, '#78350f');
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(bx + 30, by - 15 + tilt);
  ctx.lineTo(bx + 42, by - 12 + Math.sin(t * 5) * 1.4);
  ctx.lineTo(bx + 30, by - 9 + tilt);
  ctx.closePath();
  ctx.fill();

  // Boat cabin & bench
  drawBevelPanel(ctx, bx + 33, by - 5 + tilt, 16, 10, '#f8fafc', '#ffffff', '#cbd5e1', '#1e293b');
  fillR(ctx, bx + 36, by - 2 + tilt, 9, 5, skyMode === 'night' ? '#fef08a' : '#38bdf8');
  fillR(ctx, bx + 13, by + 1, 18, 3, '#b45309'); // wooden seat

  // Painted white-and-navy hull with crimson trim stripe
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(bx, by + 2);
  ctx.lineTo(bx + 58, by + 2);
  ctx.lineTo(bx + 50, by + 14);
  ctx.lineTo(bx + 9, by + 14);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(bx + 2, by + 3);
  ctx.lineTo(bx + 56, by + 3);
  ctx.lineTo(bx + 52, by + 9);
  ctx.lineTo(bx + 6, by + 9);
  ctx.closePath();
  ctx.fill();

  // Crimson hull trim stripe
  fillR(ctx, bx + 4, by + 6, 49, 2, '#dc2626');
  // Navy keel underside
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(bx + 6, by + 9);
  ctx.lineTo(bx + 52, by + 9);
  ctx.lineTo(bx + 49, by + 13);
  ctx.lineTo(bx + 10, by + 13);
  ctx.closePath();
  ctx.fill();
  // Life preserver ring on cabin side
  fillR(ctx, bx + 22, by + 4, 5, 5, '#fb923c');
  fillR(ctx, bx + 23.5, by + 5.5, 2, 2, '#f8fafc');

  if (isHover) {
    drawPixelOutlineRect(ctx, 337, 229, 132, 24, '#fde047', 1);
  }
}

function drawLighthouseAndCafe(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  season: TownSeason,
  pal: ReturnType<typeof getSkyPalette>,
  hoveredId?: string | null,
  lighthouseCleared = false
) {
  const hoverLighthouse = hoveredId === 'lighthouse';
  const hoverCafe = hoveredId === 'cafe';

  // === STRATIFIED VOLCANIC COASTAL CLIFF HEADLAND, BOULDERS & WIND-SWEPT CYPRESSES (x: 472..640, y: 174..268) ===
  const rockOutline = lighthouseCleared ? '#231d19' : '#0b1220';
  const rockDeep = lighthouseCleared ? '#3f3935' : '#1b2638';
  const rockBase = lighthouseCleared ? '#5b534c' : '#2d3c52';
  const rockMid = lighthouseCleared ? '#756b62' : '#41546e';
  const rockHi = lighthouseCleared ? '#9e9286' : '#647994';
  const rockWet = lighthouseCleared ? '#2a2a2c' : '#101c2a';

  // Stratified stepped volcanic cliff face silhouette (pure crisp integer pixel bands!)
  for (let row = 0; row < 84; row++) {
    const cy = 184 + row;
    // Organic stepped crag left-edge profile descending to the surf
    let leftX: number;
    if (row < 8) {
      leftX = 564 - row * 4;
    } else if (row < 22) {
      leftX = 532 - Math.floor((row - 8) * 3.1);
    } else if (row < 48) {
      leftX = 488 - Math.floor((row - 22) * 0.45);
    } else {
      leftX = 476 - Math.floor((row - 48) * 0.14);
    }
    const ledgeJog = Math.round(Math.sin(Math.floor(row / 6) * 2.1) * 2);
    const lx0 = Math.max(470, leftX + ledgeJog);
    const w0 = 640 - lx0;

    // 1px dark outer rock silhouette
    fillR(ctx, lx0 - 1, cy, w0 + 1, 1, rockOutline);
    // Horizontal volcanic strata bands alternating deep / base / mid stone
    const stratum = Math.floor((row + Math.floor(lx0 * 0.08)) / 9);
    const bandCol = stratum % 3 === 0 ? rockMid : stratum % 3 === 1 ? rockBase : rockDeep;
    fillR(ctx, lx0, cy, w0, 1, bandCol);

    // Sunlit horizontal volcanic ledge lip every 9px
    if (row % 9 === 0 && row > 4 && row < 66) {
      fillR(ctx, lx0 + 2, cy, Math.min(w0 - 4, 86), 1.5, rockHi);
      fillR(ctx, lx0 + 3, cy + 1.5, Math.min(w0 - 6, 82), 1, rockOutline);
    }
    // Left sunlit crag shoulder rim
    if (row > 2 && row < 68) {
      fillR(ctx, lx0, cy, 3.5, 1, rockHi);
      fillR(ctx, lx0 + 3.5, cy, 4, 1, rockMid);
    }
  }

  // Sculpted volcanic ledge plateaus & vertical fracture crags across cliff face
  const strataLedges: readonly [number, number, number, number][] = [
    [492, 210, 44, 11],
    [538, 198, 52, 13],
    [588, 196, 50, 14],
    [484, 228, 48, 13],
    [556, 218, 46, 15],
    [598, 220, 42, 16],
    [514, 240, 56, 14],
  ];
  for (const [rx, ry, rw, rh] of strataLedges) {
    fillR(ctx, rx, ry, rw, 1.5, rockHi);
    fillR(ctx, rx, ry + 1.5, rw, rh - 3, rockMid);
    fillR(ctx, rx + rw - 6, ry + 1.5, 6, rh - 2, rockDeep);
    fillR(ctx, rx, ry + rh - 1.5, rw, 1.5, rockOutline);
  }
  // Jagged vertical volcanic fracture crags (dark shadow fissures + bright split edge)
  const crags: readonly [number, number, number][] = [
    [504, 206, 46],
    [546, 195, 52],
    [576, 196, 48],
    [612, 194, 56],
    [628, 202, 46],
  ];
  for (let ci = 0; ci < crags.length; ci++) {
    const [cx0, cy0, ch] = crags[ci]!;
    for (let dy = 0; dy < ch; dy += 3) {
      const zig = Math.round(Math.sin(dy * 0.28 + ci * 1.9) * 1.5);
      fillR(ctx, cx0 + zig, cy0 + dy, 1.5, 3, rockOutline);
      fillR(ctx, cx0 + zig + 1.5, cy0 + dy, 1, 3, rockDeep);
      fillR(ctx, cx0 + zig - 1, cy0 + dy, 1, 2.5, rockHi);
    }
  }

  // Dark wet volcanic wave-wash base along cliff foot (y: 252..268) + animated surf spray
  for (let wy = 252; wy < 268; wy++) {
    const wetAlpha = Math.min(1, (wy - 250) / 14);
    fillR(ctx, 472, wy, 168, 1, wy >= 258 ? rockWet : rockDeep);
    if (wy % 3 === 0) {
      fillR(ctx, 474, wy, 60, 1, `rgba(15, 118, 110, ${(0.22 * wetAlpha).toFixed(2)})`);
    }
  }
  const washWave = Math.sin(t * 2.8) * 1.2;
  fillR(ctx, 470, 263 + washWave, 34, 1.5, 'rgba(224, 247, 250, 0.72)');
  fillR(ctx, 474, 265 + washWave, 24, 1, 'rgba(186, 230, 253, 0.55)');
  fillR(ctx, 472, 260 - washWave * 0.5, 14, 1, 'rgba(255, 255, 255, 0.52)');

  // Stepped grassy cliff-top turf crown (somber sea-moss slate when cursed vs sunlit lush coastal turf when cleared)
  const turfBase = lighthouseCleared ? pal.cliffGrass : '#1e3a3a';
  const turfHi = lighthouseCleared ? pal.cliffGrassHi : '#2d5a58';
  const turfSh = lighthouseCleared ? '#15803d' : '#13292b';
  for (let tx = 482; tx < 640; tx += 2) {
    const f = (tx - 482) / 158;
    const topY = Math.round(212 - Math.pow(f, 0.58) * 30);
    const overhang = 5 + Math.round(hash2d(tx, 71) * 4);
    fillR(ctx, tx, topY, 2, overhang + 2, turfSh);
    fillR(ctx, tx, topY, 2, Math.max(3, overhang - 1), turfBase);
    fillR(ctx, tx, topY, 2, 2, turfHi);
  }
  if (lighthouseCleared) {
    const cliffAccent =
      season === 'winter' ? '#ffffff' : season === 'autumn' ? '#fbbf24' : season === 'spring' ? '#fbcfe8' : '#fef08a';
    for (let i = 0; i < 10; i++) {
      const gx = 524 + i * 11;
      const gy = 188 + (i % 3) * 3;
      fillR(ctx, gx, gy, 2, 2, pal.cliffGrassHi);
      if (i % 2 === 0) {
        fillR(ctx, gx + 1, gy - 1, 1.5, 1.5, cliffAccent);
      }
    }
  }

  // Nestled sculpted coastal boulders & wind-swept coastal cypresses/shrubs rendered at native 1280×720!
  {
    const boulderBase = lighthouseCleared
      ? skyMode === 'night'
        ? '#5b5652'
        : '#7c7267'
      : '#3b4a60';
    const cypressPal: FoliagePalette = !lighthouseCleared
      ? {
          deep: '#0a1c22',
          shadow: '#133038',
          mid: '#1c474c',
          light: '#296366',
          spec: '#4a8c8a',
          outline: '#071217',
        }
      : season === 'autumn'
        ? {
            deep: '#1a2e22',
            shadow: '#274730',
            mid: '#396940',
            light: '#649452',
            spec: '#a8bf63',
            outline: '#0d1912',
          }
        : season === 'winter'
          ? {
              deep: '#0e242c',
              shadow: '#183b45',
              mid: '#23545e',
              light: '#35737a',
              spec: '#8ecae6',
              outline: '#09171c',
            }
          : {
              deep: '#0c2924',
              shadow: '#144438',
              mid: '#1f664f',
              light: '#348c66',
              spec: '#6ee7b7',
              outline: '#071815',
            };
    const shrubPal: FoliagePalette = !lighthouseCleared
      ? {
          deep: '#0d2226',
          shadow: '#16383d',
          mid: '#215254',
          light: '#2f706e',
          spec: '#5eead4',
          outline: '#071417',
        }
      : {
          deep: '#123322',
          shadow: '#1d4f32',
          mid: '#2d7343',
          light: '#4aa35a',
          spec: '#86efac',
          outline: '#0a1d13',
        };
    const shrubFlower =
      season === 'spring'
        ? { color: '#f472b6', hiColor: '#fce7f3', count: 6 }
        : season === 'autumn'
          ? { color: '#f59e0b', hiColor: '#fef08a', count: 5 }
          : season === 'winter'
            ? { color: '#bae6fd', hiColor: '#ffffff', count: 5 }
            : { color: '#fb7185', hiColor: '#fef08a', count: 6 };
    const coastalWindSway = Math.sin(t * 1.8) * 1.4;

    ctx.save();
    try {
    ctx.scale(0.5, 0.5);

    // Nestled coastal granite boulders at headland foot, surf edge & cliff shelves (native 1280×720)
    const cliffBoulders: readonly [number, number, number, number, boolean, number][] = [
      [468 * 2, 248 * 2, 24 * 2, 18 * 2, true, 11],
      [482 * 2, 240 * 2, 18 * 2, 14 * 2, true, 23],
      [498 * 2, 206 * 2, 16 * 2, 11 * 2, false, 37],
      [546 * 2, 194 * 2, 15 * 2, 11 * 2, false, 49],
      [608 * 2, 192 * 2, 19 * 2, 13 * 2, false, 61],
      [622 * 2, 242 * 2, 22 * 2, 16 * 2, true, 73],
    ];
    for (const [bx, by, bw, bh, wet, bSeed] of cliffBoulders) {
      drawGraniteBoulder(ctx, bx, by, bw, bh, boulderBase, lighthouseCleared, wet, bSeed, season, skyMode);
    }

    // 3 Wind-swept coastal cypress/pine trees perched on the cliff headland framing the lighthouse!
    // Tree 1 (left of lighthouse, wind-bent gently seaward toward the left)
    drawGnarledBranch(ctx, 548 * 2, 191 * 2, 541 * 2, 165 * 2, 6, 3, '#5c3a24', '#1f120a', 31, -6);
    drawGnarledBranch(ctx, 545 * 2, 179 * 2, 534 * 2, 173 * 2, 4, 2, '#5c3a24', '#1f120a', 32, -3);
    drawCachedFoliageCanopy(ctx, {
      cx: 539 * 2,
      cy: 164 * 2,
      rx: 28,
      ry: 20,
      style: 'oak',
      palette: cypressPal,
      seed: 311,
      lobes: [
        { ox: -14, oy: 4, rx: 18, ry: 12, seedOffset: 1 },
        { ox: 4, oy: -2, rx: 19, ry: 13, seedOffset: 2 },
        { ox: -6, oy: -12, rx: 14, ry: 10, seedOffset: 3 },
      ],
      showBranches: true,
      branchOrigin: { ox: 6, oy: 12 },
      swayX: coastalWindSway,
      snowDusting: season === 'winter',
    });

    // Tree 2 (right of lighthouse, tall coastal wind-sculpted pine)
    drawGnarledBranch(ctx, 614 * 2, 187 * 2, 610 * 2, 152 * 2, 7, 3, '#5c3a24', '#1f120a', 41, -7);
    drawGnarledBranch(ctx, 612 * 2, 169 * 2, 623 * 2, 161 * 2, 4, 2, '#5c3a24', '#1f120a', 42, -4);
    drawCachedFoliageCanopy(ctx, {
      cx: 612 * 2,
      cy: 150 * 2,
      rx: 32,
      ry: 24,
      style: 'oak',
      palette: cypressPal,
      seed: 417,
      lobes: [
        { ox: -14, oy: 6, rx: 18, ry: 12, seedOffset: 1 },
        { ox: 12, oy: 4, rx: 20, ry: 13, seedOffset: 2 },
        { ox: -2, oy: -8, rx: 20, ry: 13, seedOffset: 3 },
        { ox: 6, oy: -18, rx: 14, ry: 10, seedOffset: 4 },
      ],
      showBranches: true,
      branchOrigin: { ox: -2, oy: 14 },
      swayX: coastalWindSway * 1.15,
      snowDusting: season === 'winter',
    });

    // Tree 3 (far-right headland cypress tucking into edge of frame)
    drawGnarledBranch(ctx, 633 * 2, 188 * 2, 630 * 2, 162 * 2, 6, 3, '#5c3a24', '#1f120a', 51, -5);
    drawCachedFoliageCanopy(ctx, {
      cx: 630 * 2,
      cy: 162 * 2,
      rx: 24,
      ry: 18,
      style: 'oak',
      palette: cypressPal,
      seed: 523,
      lobes: [
        { ox: -10, oy: 4, rx: 15, ry: 11, seedOffset: 1 },
        { ox: 6, oy: -4, rx: 16, ry: 12, seedOffset: 2 },
      ],
      showBranches: false,
      swayX: coastalWindSway * 0.9,
      snowDusting: season === 'winter',
    });

    // Cliffside coastal flowering shrubs nestled along the headland rim
    const cliffShrubs: readonly [number, number, number, number, number][] = [
      [505 * 2, 204 * 2, 18, 12, 611],
      [554 * 2, 192 * 2, 16, 11, 619],
      [604 * 2, 194 * 2, 19, 12, 627],
    ];
    for (const [sx, sy, srx, sry, sSeed] of cliffShrubs) {
      drawCachedFoliageCanopy(ctx, {
        cx: sx,
        cy: sy,
        rx: srx,
        ry: sry,
        style: 'oak',
        palette: shrubPal,
        seed: sSeed,
        showBranches: false,
        skyPeepholes: false,
        edgeLeaves: true,
        accentDots: lighthouseCleared ? shrubFlower : undefined,
        snowDusting: season === 'winter',
      });
    }

    } finally {
      ctx.restore();
    }
  }

  // === LIGHTHOUSE TOWER (cx: 582, y: 42..196) ===
  // Before Clear: Storm-stained weathered slate masonry, ghost-fog bank & stuttering cyan-green cursed beacon
  // After Clear: Gleaming white & coral-red striped lighthouse, clear air, warm golden Fresnel beacon & pennants
  const lx = 582;
  const beaconFactor = getLighthouseBeaconFactor(t, lighthouseCleared);

  // Back swirling cold pale-teal ghost-fog layer behind tower base when cursed!
  if (!lighthouseCleared) {
    for (let f = 0; f < 6; f++) {
      const drift = Math.sin(t * (0.55 + f * 0.14) + f * 1.3) * 14;
      const fx = 538 + f * 18 + drift;
      const fy = 186 + (f % 3) * 5;
      const rx = 24 + (f % 3) * 9;
      const ry = 7 + (f % 2) * 3;
      ctx.fillStyle = f % 2 === 0 ? 'rgba(94, 214, 204, 0.24)' : 'rgba(148, 226, 220, 0.18)';
      ctx.beginPath();
      ctx.ellipse(fx, fy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 1. SEA-SURFACE SEARCHLIGHT SWEEP BEAM (unified horizontal ocean sweep, zero sky nodding)
  drawSeasideLighthouseBeam(ctx, lx, 72, t, skyMode, lighthouseCleared);

  // 2. Lighthouse stone plinth + Modular HD Cursed/Purified Lighthouse Tower (keeps live rotating searchlight beam & fog!)
  const hdLighthouseDrawn = drawModularSpriteBottom(
    ctx,
    'buildings',
    lighthouseCleared ? 'landmark_lighthouse_purified' : 'landmark_lighthouse_cursed',
    lx,
    201,
    98,
    158
  );
  if (!hdLighthouseDrawn) {
  if (lighthouseCleared) {
    drawBevelPanel(ctx, lx - 24, 184, 48, 16, '#94a3b8', '#e2e8f0', '#475569', '#1e293b');
    for (let sx = lx - 21; sx < lx + 20; sx += 10) {
      fillR(ctx, sx, 187, 8, 5, '#e2e8f0');
      fillR(ctx, sx + 2, 193, 8, 5, '#64748b');
    }
  } else {
    drawBevelPanel(ctx, lx - 24, 184, 48, 16, '#1e293b', '#475569', '#0f172a', '#090d16');
    for (let sx = lx - 21; sx < lx + 20; sx += 10) {
      fillR(ctx, sx, 187, 8, 5, '#334155');
      fillR(ctx, sx + 2, 193, 8, 5, '#1e293b');
      // Dark damp moss & sea-salt algae clinging to cursed foundation stones
      if ((sx - lx) % 20 !== 0) {
        fillR(ctx, sx + 1, 196, 6, 2.5, '#115e59');
        fillR(ctx, sx + 2, 191, 4, 1.5, '#134e4a');
      }
    }
  }

  // 3. Tapered masonry tower (y: 88..185)
  const stripeBands = [
    { y: 88, h: 16, red: true },
    { y: 104, h: 16, red: false },
    { y: 120, h: 17, red: true },
    { y: 137, h: 16, red: false },
    { y: 153, h: 16, red: true },
    { y: 169, h: 16, red: false },
  ];

  // Outer silhouette outline
  ctx.fillStyle = lighthouseCleared ? '#241414' : '#090e18';
  ctx.beginPath();
  ctx.moveTo(lx - 13, 87);
  ctx.lineTo(lx + 13, 87);
  ctx.lineTo(lx + 21, 185);
  ctx.lineTo(lx - 21, 185);
  ctx.closePath();
  ctx.fill();

  for (const b of stripeBands) {
    const t0 = (b.y - 88) / 97;
    const t1 = (b.y + b.h - 88) / 97;
    const hw0 = 11.5 + t0 * 8;
    const hw1 = 11.5 + t1 * 8;

    // Base fill: classic white & coral-red when purified vs storm-stained dark slate-grey when cursed!
    const bandBase = lighthouseCleared
      ? b.red
        ? '#ef4444'
        : '#f8fafc'
      : b.red
        ? '#1e293b'
        : '#334155';
    const bandHi = lighthouseCleared
      ? b.red
        ? '#fca5a5'
        : '#ffffff'
      : b.red
        ? '#334155'
        : '#475569';
    const bandSh = lighthouseCleared
      ? b.red
        ? '#b91c1c'
        : '#cbd5e1'
      : b.red
        ? '#0f172a'
        : '#1e293b';
    const mortar = lighthouseCleared
      ? b.red
        ? '#991b1b'
        : '#94a3b8'
      : '#0f172a';

    ctx.fillStyle = bandBase;
    ctx.beginPath();
    ctx.moveTo(lx - hw0, b.y);
    ctx.lineTo(lx + hw0, b.y);
    ctx.lineTo(lx + hw1, b.y + b.h);
    ctx.lineTo(lx - hw1, b.y + b.h);
    ctx.closePath();
    ctx.fill();

    // Left bevel highlight strip
    ctx.fillStyle = bandHi;
    ctx.beginPath();
    ctx.moveTo(lx - hw0, b.y);
    ctx.lineTo(lx - hw0 + 4.5, b.y);
    ctx.lineTo(lx - hw1 + 5.5, b.y + b.h);
    ctx.lineTo(lx - hw1, b.y + b.h);
    ctx.closePath();
    ctx.fill();

    // Right cylindrical shadow strip
    ctx.fillStyle = bandSh;
    ctx.beginPath();
    ctx.moveTo(lx + hw0 - 5, b.y);
    ctx.lineTo(lx + hw0, b.y);
    ctx.lineTo(lx + hw1, b.y + b.h);
    ctx.lineTo(lx + hw1 - 6, b.y + b.h);
    ctx.closePath();
    ctx.fill();

    // Crisp micro-pixel mortar brick seams!
    for (let my = b.y + 4; my < b.y + b.h; my += 5) {
      const mhw = 11 + ((my - 88) / 97) * 7.5;
      fillR(ctx, lx - mhw + 1, my, mhw * 2 - 2, 0.8, mortar);
      for (let mx = lx - mhw + 4 + ((my % 2) * 3); mx < lx + mhw - 3; mx += 7) {
        fillR(ctx, mx, my - 4, 0.8, 4, mortar);
      }
    }
  }

  // Dark mossy sea-salt streaks & storm weathering cracks down cursed tower masonry
  if (!lighthouseCleared) {
    // Vertical damp moss streaks clinging beneath gallery & lower wall
    fillR(ctx, lx - 10, 90, 2.5, 22, '#134e4a');
    fillR(ctx, lx - 9, 108, 1.5, 16, '#115e59');
    fillR(ctx, lx + 7, 94, 2.5, 28, '#134e4a');
    fillR(ctx, lx + 8, 118, 2, 22, '#0f2f2f');
    fillR(ctx, lx - 14, 148, 3, 30, '#134e4a');
    fillR(ctx, lx + 11, 142, 3, 36, '#115e59');
    // Pale sea-salt crust streaks & weathered cracks
    fillR(ctx, lx - 6, 122, 1.2, 18, '#64748b');
    fillR(ctx, lx + 4, 134, 1.2, 14, '#090d16');
    fillR(ctx, lx + 5, 146, 1.2, 10, '#090d16');
    fillR(ctx, lx - 12, 166, 4, 1.5, '#64748b');
    fillR(ctx, lx + 9, 174, 5, 1.5, '#475569');
  }

  // Spiral staircase / watchroom slit windows & ENTERABLE arched lighthouse doorway!
  for (const wy of [108, 130, 152]) {
    if (lighthouseCleared) {
      // Warm golden glowing watchroom windows!
      drawBevelPanel(ctx, lx - 3, wy, 6, 8.5, '#fde047', '#fffbeb', '#d97706', '#451a03');
      fillR(ctx, lx - 1.5, wy + 1.5, 3, 5, '#fef9c3');
      fillR(ctx, lx - 0.5, wy + 1, 1, 6.5, '#92400e');
      if (skyMode !== 'day') {
        drawLayeredHalo(ctx, lx, wy + 4, 11, '255, 228, 132', skyMode === 'night' ? 0.34 : 0.22, 2);
      }
    } else {
      // Dark shuttered lower windows nailed shut against the 1998 fog!
      drawBevelPanel(ctx, lx - 3, wy, 6, 8.5, '#0f172a', '#334155', '#020617', '#090d16');
      fillR(ctx, lx - 2, wy + 2, 4, 1.2, '#1e293b');
      fillR(ctx, lx - 2, wy + 5, 4, 1.2, '#1e293b');
      fillR(ctx, lx - 0.5, wy + 1, 1, 6.5, '#334155');
    }
  }
  {
    const doorPulse = 0.78 + 0.22 * Math.sin(t * 3.6);
    if (lighthouseCleared) {
      // Warm inviting stone arch surround & pulsing welcome glow around the purified lighthouse door
      drawLayeredHalo(
        ctx,
        lx,
        176,
        hoverLighthouse ? 22 : 16,
        '255, 228, 132',
        (hoverLighthouse ? 0.44 : skyMode === 'night' ? 0.36 : 0.24) * doorPulse,
        3
      );
      ctx.fillStyle = hoverLighthouse ? '#fef08a' : '#e2e8f0';
      ctx.beginPath();
      ctx.arc(lx, 172, 8.5, Math.PI, 0);
      ctx.lineTo(lx + 8.5, 185);
      ctx.lineTo(lx - 8.5, 185);
      ctx.closePath();
      ctx.fill();
      drawBevelPanel(ctx, lx - 6.5, 168, 13, 17, '#78350f', '#d97706', '#451a03', '#1c0f08');
      fillR(ctx, lx - 4.5, 169.5, 9, 4, '#fde047');
      fillR(ctx, lx - 3, 170.5, 6, 2, '#fffbeb');
      fillR(ctx, lx - 2, 175.5, 4, 4, '#fef08a');
      fillR(ctx, lx - 1, 176.5, 2, 2, '#ffffff');
      fillR(ctx, lx + 3.5, 178, 1.8, 1.8, '#fbbf24');
      ctx.fillStyle = `rgba(255, 228, 132, ${(0.26 * doorPulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(lx - 6, 185);
      ctx.lineTo(lx + 6, 185);
      ctx.lineTo(lx + 11, 193);
      ctx.lineTo(lx - 11, 193);
      ctx.closePath();
      ctx.fill();
      fillR(ctx, lx - 10, 170, 2.5, 3.5, '#fde047');
      fillR(ctx, lx + 7.5, 170, 2.5, 3.5, '#fde047');
      const arrowY = 160 + Math.sin(t * 4.4) * 1.4;
      fillR(ctx, lx - 3, arrowY, 6, 1.2, '#fef08a');
      fillR(ctx, lx - 2, arrowY + 1.2, 4, 1.2, '#fde047');
      fillR(ctx, lx - 1, arrowY + 2.4, 2, 1.2, '#f59e0b');
    } else {
      // Storm-stained gloomy haunted lighthouse doorway with dim flickering pale-teal lantern aura
      drawLayeredHalo(
        ctx,
        lx,
        176,
        hoverLighthouse ? 22 : 15,
        '110, 210, 200',
        (hoverLighthouse ? 0.36 : 0.22) * beaconFactor,
        3
      );
      ctx.fillStyle = hoverLighthouse ? '#99f6e4' : '#475569';
      ctx.beginPath();
      ctx.arc(lx, 172, 8.5, Math.PI, 0);
      ctx.lineTo(lx + 8.5, 185);
      ctx.lineTo(lx - 8.5, 185);
      ctx.closePath();
      ctx.fill();
      drawBevelPanel(ctx, lx - 6.5, 168, 13, 17, '#1c1917', '#44403c', '#0c0a09', '#090d16');
      // Dim cold cyan slit in weathered transom + rusted iron bands
      fillR(ctx, lx - 4.5, 169.5, 9, 3.5, beaconFactor > 0.25 ? '#2dd4bf' : '#0f172a');
      fillR(ctx, lx - 5, 175.5, 10, 1.5, '#334155');
      fillR(ctx, lx - 5, 180.5, 10, 1.5, '#334155');
      fillR(ctx, lx + 3.5, 178, 1.8, 1.8, '#64748b');
      // Cold eerie cyan threshold haze
      ctx.fillStyle = `rgba(110, 210, 200, ${(0.18 * beaconFactor).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(lx - 6, 185);
      ctx.lineTo(lx + 6, 185);
      ctx.lineTo(lx + 11, 193);
      ctx.lineTo(lx - 11, 193);
      ctx.closePath();
      ctx.fill();
      fillR(ctx, lx - 10, 170, 2.5, 3.5, beaconFactor > 0.25 ? '#5eead4' : '#1e293b');
      fillR(ctx, lx + 7.5, 170, 2.5, 3.5, beaconFactor > 0.25 ? '#5eead4' : '#1e293b');
      const arrowY = 160 + Math.sin(t * 4.4) * 1.4;
      fillR(ctx, lx - 3, arrowY, 6, 1.2, '#99f6e4');
      fillR(ctx, lx - 2, arrowY + 1.2, 4, 1.2, '#5eead4');
      fillR(ctx, lx - 1, arrowY + 2.4, 2, 1.2, '#14b8a6');
    }
  }

  // 4. Iron Gallery Balcony & Railings (y: 81..89)
  drawBevelPanel(
    ctx,
    lx - 17,
    84,
    34,
    5,
    lighthouseCleared ? '#334155' : '#1e293b',
    lighthouseCleared ? '#94a3b8' : '#334155',
    '#0f172a',
    '#090d16'
  );
  for (let rx = lx - 15; rx <= lx + 15; rx += 4) {
    fillR(ctx, rx, 79, 1.2, 6, lighthouseCleared ? '#1e293b' : '#0f172a');
  }
  fillR(ctx, lx - 16, 79, 32, 1.5, lighthouseCleared ? '#64748b' : '#334155');

  // Cheerful colorful maritime signal pennants fluttering from top gallery railing when PURIFIED!
  if (lighthouseCleared) {
    const pennantCols = ['#ef4444', '#fbbf24', '#38bdf8', '#34d399', '#f472b6', '#ffffff'];
    // Diagonal festive halyards from spire down to both gallery corners
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(lx, 49);
    ctx.lineTo(lx - 16, 79);
    ctx.moveTo(lx, 49);
    ctx.lineTo(lx + 16, 79);
    ctx.stroke();
    // Pennants fluttering along both diagonal halyards
    for (let i = 0; i < 4; i++) {
      const f = (i + 1) / 5;
      const flutter = Math.sin(t * 6.5 + i * 1.4) * 1.6;
      const lxP = lx - f * 16;
      const lyP = 49 + f * 30;
      ctx.fillStyle = pennantCols[i % pennantCols.length];
      ctx.beginPath();
      ctx.moveTo(lxP, lyP);
      ctx.lineTo(lxP - 5, lyP + 1.5 + flutter);
      ctx.lineTo(lxP - 1, lyP + 3.5);
      ctx.closePath();
      ctx.fill();

      const rxP = lx + f * 16;
      ctx.fillStyle = pennantCols[(i + 3) % pennantCols.length];
      ctx.beginPath();
      ctx.moveTo(rxP, lyP);
      ctx.lineTo(rxP + 5, lyP + 1.5 - flutter);
      ctx.lineTo(rxP + 1, lyP + 3.5);
      ctx.closePath();
      ctx.fill();
    }
    // Row of cheerful mini maritime signal flags fluttering along the gallery rail
    for (let i = 0; i < 6; i++) {
      const fx = lx - 14 + i * 5.2;
      const fl = Math.sin(t * 7.2 + i * 1.1) * 1.4;
      ctx.fillStyle = pennantCols[i % pennantCols.length];
      ctx.beginPath();
      ctx.moveTo(fx, 80);
      ctx.lineTo(fx + 4.2, 80);
      ctx.lineTo(fx + 2 + fl, 84.8);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 5. Faceted Glass Lantern Room & Fresnel Core (y: 63..81)
  if (lighthouseCleared) {
    drawBevelPanel(ctx, lx - 11, 63, 22, 18, '#fef9c3', '#ffffff', '#facc15', '#1e293b');
    const pulse = 0.88 + 0.12 * Math.sin(t * 3.8);
    drawLayeredHalo(ctx, lx, 72, skyMode === 'night' ? 28 : 18, '255, 228, 132', 0.52 * pulse, 4);
    fillR(ctx, lx - 4, 67, 8, 10, '#ffffff');
    fillR(ctx, lx - 2.5, 68.5, 5, 7, '#fef08a');
    fillR(ctx, lx - 5, 63, 1.2, 18, '#334155');
    fillR(ctx, lx + 4, 63, 1.2, 18, '#334155');
    fillR(ctx, lx - 10, 72, 20, 1, '#475569');
  } else {
    const lit = beaconFactor > 0.16;
    drawBevelPanel(
      ctx,
      lx - 11,
      63,
      22,
      18,
      lit ? '#5eead4' : '#0f172a',
      lit ? '#ccfbf1' : '#1e293b',
      lit ? '#0f766e' : '#020617',
      '#090d16'
    );
    if (lit) {
      drawLayeredHalo(
        ctx,
        lx,
        72,
        skyMode === 'night' ? 24 : 17,
        '110, 210, 200',
        0.48 * beaconFactor,
        4
      );
      fillR(ctx, lx - 3.5, 67.5, 7, 9, '#ccfbf1');
      fillR(ctx, lx - 2, 69, 4, 6, '#5eead4');
    } else {
      // Momentary haunted blackout (1998 Lost 17 Minutes!)
      fillR(ctx, lx - 3, 68, 6, 8, '#134e4a');
    }
    fillR(ctx, lx - 5, 63, 1.2, 18, '#1e293b');
    fillR(ctx, lx + 4, 63, 1.2, 18, '#1e293b');
    fillR(ctx, lx - 10, 72, 20, 1, '#334155');
  }

  // 6. Dome Roof & Lightning Spire (y: 44..64)
  ctx.fillStyle = lighthouseCleared ? '#241212' : '#090d16';
  ctx.beginPath();
  ctx.arc(lx, 63, 13, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lighthouseCleared ? '#ef4444' : '#1e293b';
  ctx.beginPath();
  ctx.arc(lx, 63, 11.5, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lighthouseCleared ? '#fca5a5' : '#335c5c';
  ctx.beginPath();
  ctx.arc(lx - 3, 61, 5.5, Math.PI, Math.PI * 1.55);
  ctx.closePath();
  ctx.fill();
  // Weathervane & spire
  fillR(ctx, lx - 1, 45, 2, 8, lighthouseCleared ? '#f59e0b' : '#475569');
  fillR(ctx, lx - 2, 50, 4, 2.5, lighthouseCleared ? '#fef08a' : '#64748b');
  fillR(ctx, lx - 0.5, 42, 1, 4, lighthouseCleared ? '#ffffff' : '#94a3b8');
  }

  // Foreground Ghost-Fog Bank & Eerie Drifting Gallery Wisps when CURSED (!lighthouseCleared)!
  if (!lighthouseCleared) {
    // Swirling cold pale-teal ghost-fog bank shrouding cliff rocks & lighthouse base
    for (let f = 0; f < 8; f++) {
      const drift = Math.sin(t * (0.65 + (f % 3) * 0.22) + f * 1.45) * 16;
      const fx = 532 + f * 15 + drift;
      const fy = 188 + (f % 3) * 6;
      const rx = 20 + (f % 4) * 7;
      const ry = 5.5 + (f % 2) * 2.5;
      ctx.fillStyle =
        f % 3 === 0
          ? 'rgba(153, 246, 228, 0.24)'
          : f % 3 === 1
            ? 'rgba(94, 214, 204, 0.28)'
            : 'rgba(51, 85, 96, 0.30)';
      ctx.beginPath();
      ctx.ellipse(fx, fy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Eerie ghost-mist wisps curling around the lantern gallery
    for (let w = 0; w < 5; w++) {
      const ang = t * (0.9 + (w % 2) * 0.35) + w * 1.3;
      const wx = lx + Math.cos(ang) * (17 + (w % 3) * 6);
      const wy = 76 + Math.sin(ang * 1.35 + w) * 14;
      const wa = 0.22 + 0.26 * Math.abs(Math.sin(t * 2.4 + w * 1.7));
      ctx.fillStyle = `rgba(153, 246, 228, ${wa.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 7 + (w % 2) * 3, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      fillR(ctx, wx - 1, wy - 0.5, 2, 1.5, `rgba(204, 251, 241, ${(wa * 1.4).toFixed(2)})`);
    }
  }

  if (hoverLighthouse) {
    drawLayeredHalo(
      ctx,
      lx,
      118,
      46,
      lighthouseCleared ? '255, 228, 132' : '110, 210, 200',
      0.22,
      3
    );
  }

  // === 浪花海鲜小馆 (SEA-BREEZE CAFÉ) & SEA-OTTER CHEF 阿浪 (x: 477..555, y: 192..264) ===
  const hdCafeDrawn = drawModularSpriteBottom(ctx, 'buildings', 'bld_seaside_cafe', 515, 258, 92, 82);
  if (!hdCafeDrawn) {
  // Whitewashed coastal timber walls
  drawBevelPanel(ctx, 484, 212, 64, 44, '#f8fafc', '#ffffff', '#cbd5e1', '#1e293b');
  // Subtle wood siding lines
  for (let wy = 218; wy < 252; wy += 6) {
    fillR(ctx, 486, wy, 60, 0.8, '#e2e8f0');
  }
  // Coastal blue baseboard
  fillR(ctx, 485, 246, 62, 9, '#0284c7');
  fillR(ctx, 485, 246, 62, 1.5, '#38bdf8');

  // 8px cast eaves shadow falling crisply down onto the whitewashed wall & serving window top
  fillR(ctx, 485, 212, 62, 4, 'rgba(15, 23, 42, 0.28)');
  fillR(ctx, 485, 216, 62, 4, 'rgba(15, 23, 42, 0.14)');

  // Pitched Coastal Shingled Roof (stepped slate-blue & warm terracotta-accent shingles + white gable trim + overhanging eaves!)
  const cafeRoofCourses = [
    { y: 209, x: 477, w: 78 },
    { y: 206, x: 480, w: 72 },
    { y: 203, x: 484, w: 64 },
    { y: 200, x: 488, w: 56 },
    { y: 197, x: 492, w: 48 },
    { y: 194, x: 496, w: 40 },
  ];
  for (let ci = 0; ci < cafeRoofCourses.length; ci++) {
    const c = cafeRoofCourses[ci]!;
    // Dark outline & shingle base row
    fillR(ctx, c.x - 1, c.y, c.w + 2, 3.5, '#0c1624');
    const rowBase = ci % 2 === 0 ? '#1e3a5f' : '#264b75';
    const rowHi = ci % 2 === 0 ? '#3b6ea5' : '#4a83bd';
    const rowSh = '#132640';
    fillR(ctx, c.x, c.y + 0.5, c.w, 2.5, rowBase);
    fillR(ctx, c.x, c.y + 0.5, c.w, 0.8, rowHi);
    fillR(ctx, c.x, c.y + 2.5, c.w, 0.8, rowSh);
    // Staggered slate-blue & occasional coastal terracotta shingle tiles
    const offset = (ci % 2) * 3;
    for (let sx = c.x + 2 + offset; sx < c.x + c.w - 4; sx += 6) {
      const isTerra = (sx + ci * 5) % 18 === 0;
      if (isTerra) {
        fillR(ctx, sx, c.y + 0.8, 4.5, 1.8, '#c2593f');
        fillR(ctx, sx, c.y + 0.8, 4.5, 0.6, '#e07a5f');
      } else {
        fillR(ctx, sx, c.y + 1, 4.5, 1.5, ci % 2 === 0 ? '#2b5280' : '#1f3e66');
      }
      // Crisp dark vertical shingle joint
      fillR(ctx, sx + 4.5, c.y + 0.5, 0.8, 2.5, '#0c1624');
    }
    // Crisp white coastal gable bargeboard trim along left & right roof slopes
    fillR(ctx, c.x, c.y, 2.5, 3, '#f8fafc');
    fillR(ctx, c.x + 2, c.y + 0.5, 1, 2.5, '#cbd5e1');
    fillR(ctx, c.x + c.w - 2.5, c.y, 2.5, 3, '#f8fafc');
    fillR(ctx, c.x + c.w - 3.5, c.y + 0.5, 1, 2.5, '#94a3b8');
  }
  // Terracotta-capped roof ridge beam & tiny coastal wooden gable finial
  drawBevelPanel(ctx, 495, 192, 42, 3.5, '#b84a39', '#e07a5f', '#7c2d20', '#0c1624');
  fillR(ctx, 515, 189.5, 2, 3, '#f8fafc');
  fillR(ctx, 514.5, 189, 3, 1.5, '#fde047');
  // Overhanging white fascia eaves board + dark exposed timber rafter tails underneath
  fillR(ctx, 476, 211.5, 80, 2, '#f8fafc');
  fillR(ctx, 476, 213, 80, 1, '#94a3b8');
  for (let ex = 479; ex <= 551; ex += 8) {
    fillR(ctx, ex, 213.5, 2, 2, '#3b210e');
  }

  // Striped fabric awning jutting out below the overhanging eaves + cast shadow on wall
  fillR(ctx, 483, 223, 66, 4.5, 'rgba(15, 23, 42, 0.24)');
  fillR(ctx, 484, 227.5, 64, 2.5, 'rgba(15, 23, 42, 0.12)');
  drawBevelPanel(ctx, 482, 213, 68, 10.5, '#0ea5e9', '#7dd3fc', '#0369a1', '#0f2942');
  for (let ax = 484; ax < 546; ax += 10) {
    fillR(ctx, ax, 214, 5, 8.5, '#ffffff');
    fillR(ctx, ax, 222.5, 5, 2, '#e2e8f0');
    fillR(ctx, ax + 5, 222.5, 5, 2, '#0284c7');
  }
  if (season === 'winter') {
    fillR(ctx, 494, 191, 44, 2.5, '#ffffff');
    fillR(ctx, 484, 200, 14, 2, '#e0f2fe');
    fillR(ctx, 534, 200, 14, 2, '#e0f2fe');
    fillR(ctx, 478, 210, 76, 2, '#f8fafc');
  }

  // Warm café serving counter window with mullioned cedar framing & warm interior shelves!
  drawBevelPanel(
    ctx,
    491,
    225,
    38,
    21,
    '#5c3114',
    '#a16207',
    '#3b1e0a',
    '#24140a'
  );
  // Warm candlelit café interior backdrop (amber depth gradient)
  fillR(ctx, 493, 227, 34, 17, skyMode === 'night' ? '#b45309' : '#d97706');
  fillR(ctx, 494, 228, 32, 14, skyMode === 'night' ? '#f59e0b' : '#fbbf24');
  fillR(ctx, 495, 229, 30, 11, skyMode === 'night' ? '#fef08a' : '#fef3c7');
  // Warm interior oak shelves stocked with coffee jars, mugs & coastal syrup bottles behind 阿浪!
  fillR(ctx, 494, 232.5, 32, 1.5, '#78350f');
  fillR(ctx, 494, 238, 32, 1.5, '#78350f');
  // Upper shelf jars & tins
  fillR(ctx, 496, 229.5, 3, 3, '#dc2626'); // red coffee tin
  fillR(ctx, 496.5, 230, 2, 1, '#fef08a');
  fillR(ctx, 500, 230, 2.5, 2.5, '#0ea5e9'); // coastal teal jar
  fillR(ctx, 517, 229, 3, 3.5, '#f59e0b'); // honey jar
  fillR(ctx, 521, 229.5, 3, 3, '#10b981'); // mint tea tin
  // Lower shelf ceramic mugs & soda bottles
  fillR(ctx, 496, 235.5, 2.5, 2.5, '#ffffff');
  fillR(ctx, 500, 235, 2.5, 3, '#fb7185');
  fillR(ctx, 519, 234.5, 2, 3.5, '#38bdf8');
  fillR(ctx, 522, 235.5, 2.5, 2.5, '#fffbeb');
  // Crisp cedar window mullions (transom bar + flanking side mullions framing Chef 阿浪)
  fillR(ctx, 493, 231, 34, 0.8, '#5c3114');
  fillR(ctx, 502.5, 227, 1, 17, '#5c3114');
  fillR(ctx, 516.5, 227, 1, 17, '#5c3114');
  // Subtle diagonal glass highlight glint in top corners
  fillR(ctx, 495, 228, 2, 1, '#ffffff');
  fillR(ctx, 522, 228, 2, 1, '#ffffff');

  // Warm interior glow at dusk/night
  if (skyMode !== 'day') {
    drawLayeredHalo(ctx, 510, 236, 26, '253, 224, 71', skyMode === 'night' ? 0.34 : 0.2, 4);
  }
  // Wooden serving counter ledge & tiny dessert cloche
  drawBevelPanel(ctx, 489, 243, 42, 4, '#a16207', '#eab308', '#713f12', '#291508');
  fillR(ctx, 494, 239, 5, 4, '#f59e0b'); // pudding
  fillR(ctx, 495, 238, 3, 1.5, '#78350f');
  fillR(ctx, 522, 237, 4, 6, '#22d3ee'); // blue lime soda

  // Inviting ENTERABLE Café Doorway on right front (x: 530..545, y: 226..255) with warm welcome glow & sign!
  {
    const cafeDoorPulse = 0.78 + 0.22 * Math.sin(t * 3.8 + 1.1);
    const dx = 530;
    const dy = 226;
    drawLayeredHalo(
      ctx,
      dx + 7.5,
      dy + 15,
      hoverCafe ? 20 : 15,
      '254, 240, 138',
      (hoverCafe ? 0.42 : skyMode === 'night' ? 0.34 : 0.22) * cafeDoorPulse,
      3
    );
    // Warm wooden café door frame & glowing glass upper pane
    drawBevelPanel(
      ctx,
      dx,
      dy,
      15,
      29,
      '#78350f',
      hoverCafe ? '#fef08a' : '#d97706',
      '#451a03',
      '#1e293b'
    );
    // Warm lit glass upper window inviting players inside
    fillR(ctx, dx + 2.5, dy + 3, 10, 12, '#fde047');
    fillR(ctx, dx + 3.5, dy + 4, 8, 9, '#fffbeb');
    fillR(ctx, dx + 7, dy + 3, 1, 12, '#92400e'); // pane mullion
    fillR(ctx, dx + 2.5, dy + 8.5, 10, 1, '#92400e');
    // Tiny hanging "OPEN" turquoise-gold door sign plaque
    fillR(ctx, dx + 3.5, dy + 10.5, 8, 3.5, '#0284c7');
    fillR(ctx, dx + 4.5, dy + 11.5, 6, 1.5, '#fef08a');
    // Lower paneled wood + gleaming brass knob
    fillR(ctx, dx + 3, dy + 18, 9, 8, '#92400e');
    fillR(ctx, dx + 11.5, dy + 17, 1.8, 1.8, '#fde047');
    // Warm welcoming golden doorway light spill onto stone patio doormat
    ctx.fillStyle = `rgba(254, 240, 138, ${(0.28 * cafeDoorPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(dx + 1, 255);
    ctx.lineTo(dx + 14, 255);
    ctx.lineTo(dx + 19, 263);
    ctx.lineTo(dx - 4, 263);
    ctx.closePath();
    ctx.fill();
    fillR(ctx, dx + 2, 255.5, 11, 2.5, '#b45309'); // cozy doormat
    // Subtle floating golden enter-arrow cue right above doorway awning
    const cArrowY = dy - 5 + Math.sin(t * 4.2 + 0.8) * 1.2;
    fillR(ctx, dx + 4.5, cArrowY, 6, 1.2, '#fef08a');
    fillR(ctx, dx + 5.5, cArrowY + 1.2, 4, 1.2, '#fde047');
    fillR(ctx, dx + 6.5, cArrowY + 2.4, 2, 1.2, '#f59e0b');
  }
  }
  // Cute wooden A-frame chalkboard seafood menu easel right beside café left corner
  drawBevelPanel(ctx, 474, 244, 10, 13, '#1e293b', '#475569', '#0f172a', '#78350f');
  fillR(ctx, 476, 246.5, 6, 1.2, '#fde047');
  fillR(ctx, 476, 249.5, 5, 1, '#38bdf8');
  fillR(ctx, 476, 252, 6, 1, '#f472b6');

  // === NB3 STUDIO-64 SEA-OTTER CHEF 阿浪 (framed cleanly inside Sea-Breeze Café window!) ===
  const ox = 510;
  const oy = 242;
  let drewNb3OtterChef = false;
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(ox - 18, oy - 24, 36, 26);
    ctx.clip();
    drewNb3OtterChef = drawNb3Sprite(ctx, 'booth_otter_chef', ox, oy + 14, {
      facing: 'left',
      moving: false,
      timeMs: t * 1000,
      scale: 0.68,
      drawShadow: false,
      entityKey: 'seaside_booth_otter_chef',
    });
  } finally {
    ctx.restore();
  }
  if (!drewNb3OtterChef) {
    const wavePhase = Math.sin(t * 5.2);
    const bob = Math.sin(t * 2.6) * 0.6;
    fillR(ctx, ox - 4.5, oy - 16 + bob, 9, 4, '#ffffff');
    fillR(ctx, ox - 3.5, oy - 18.5 + bob, 7, 3, '#f8fafc');
    fillR(ctx, ox - 4.5, oy - 12.5 + bob, 9, 1.5, '#cbd5e1');
    fillR(ctx, ox - 5.5, oy - 11.5 + bob, 11, 8.5, '#7c4a26');
    fillR(ctx, ox - 4, oy - 7.5 + bob, 8, 4.5, '#fde8cd');
    fillR(ctx, ox - 3, oy - 8.5 + bob, 1.5, 1.5, '#1c1917');
    fillR(ctx, ox + 1.5, oy - 8.5 + bob, 1.5, 1.5, '#1c1917');
    fillR(ctx, ox - 5, oy - 3 + bob, 10, 6, '#7c4a26');
    fillR(ctx, ox - 4, oy - 3 + bob, 8, 2, '#0284c7');
    fillR(ctx, ox - 3.5, oy - 1 + bob, 7, 4, '#ffffff');
    const pawY = oy - 4 + bob + wavePhase * 2.2;
    fillR(ctx, ox + 4.5, pawY, 3, 2.5, '#7c4a26');
  }

  // Outdoor Wooden Barrel Tables & Stools beside Café (x: 547..613, y: 248..264)
  for (const tx of [556, 604]) {
    // Barrel base
    drawBevelPanel(ctx, tx - 6, 250, 12, 13, '#854d0e', '#ca8a04', '#422006', '#24140a');
    fillR(ctx, tx - 5, 254, 10, 1.5, '#475569'); // iron hoop
    fillR(ctx, tx - 5, 259, 10, 1.5, '#475569');
    // Round wooden tabletop
    drawBevelPanel(ctx, tx - 9, 247, 18, 4.5, '#b45309', '#f59e0b', '#78350f', '#291508');
    // Tiny coastal drink & candle on barrel table
    fillR(ctx, tx - 4, 243, 3, 4, '#38bdf8');
    fillR(ctx, tx + 2, 244, 2.5, 3, '#fef08a');
    if (skyMode !== 'day') {
      drawLayeredHalo(ctx, tx + 3, 244, 10, '253, 224, 71', 0.3, 3);
    }
  }

  // Cozy café string fairy lights from café eave to lighthouse plinth (crisp pixel-snapped cord!)
  const bulbColors = ['#fde047', '#38bdf8', '#fb7185', '#fef08a', '#34d399'];
  drawPixelCatenaryRope(ctx, 550, 208, 586, 200, 7, '#334155', '#0f172a');
  for (let b = 0; b < 5; b++) {
    const f = (b + 1) / 6;
    const bx = 550 + f * 36;
    const by = 208 - f * 8 + 4 * f * (1 - f) * 7;
    const bulbTwinkle = 0.78 + 0.22 * Math.sin(t * 4.4 + b * 1.5);
    fillR(ctx, bx - 1, by, 2.5, 2.5, bulbColors[b]);
    if (skyMode !== 'day') {
      drawLayeredHalo(ctx, bx, by + 1, 7 * (0.9 + bulbTwinkle * 0.15), '254, 240, 138', 0.3 * bulbTwinkle, 2);
      if (bulbTwinkle > 0.92) {
        fillR(ctx, bx, by + 0.5, 1, 1, '#ffffff');
      }
    }
  }

  if (hoverCafe) {
    drawPixelOutlineRect(ctx, 478, 193, 76, 65, '#fde047', 1);
  }
}

function drawPromenadeBoardwalk(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode, season: TownSeason) {
  // Warm weathered driftwood coastal boardwalk across bottom (y: 286..360)
  // Left station plaza & right café patio connect seamlessly
  drawBevelPanel(ctx, 0, 294, SEASIDE_W, 66, '#b8885c', '#d9aa7c', '#855834', '#2b1a0e');

  // Horizontal weathered planks & woodgrain texture
  for (let y = 300; y < 360; y += 8) {
    fillR(ctx, 0, y, SEASIDE_W, 1, '#8c5e38');
    for (let x = ((y / 8) % 2) * 26; x < SEASIDE_W; x += 52) {
      fillR(ctx, x, y + 1, 1, 7, '#8c5e38');
      fillR(ctx, x + 2, y + 3, 1, 1, '#4a2e1a');
      fillR(ctx, x + 48, y + 5, 1, 1, '#4a2e1a');
    }
  }

  // Sandy transition blend on central beach front (x: 152..332, y: 292..304)
  for (let x = 152; x < 332; x += 4) {
    const sandDrift = 3 + Math.floor(hash2d(x, 311) * 7);
    fillR(ctx, x, 294, 4, sandDrift, skyMode === 'night' ? '#9b8667' : '#e8c488');
  }

  // Right Café stone-tiled patio (x: 478..640, y: 256..298)
  drawBevelPanel(ctx, 478, 256, 162, 42, '#cbbba4', '#e5dac7', '#9a8b76', '#332920');
  for (let ty = 260; ty < 294; ty += 9) {
    for (let tx = 482 + ((ty % 2) * 6); tx < 636; tx += 14) {
      fillR(ctx, tx, ty, 12, 7, (tx + ty) % 3 === 0 ? '#d8cab4' : '#bfb098');
      fillR(ctx, tx, ty, 12, 1, '#efe7d8');
    }
  }

  // Left Station wooden walkway plaza (x: 0..148, y: 254..298)
  drawBevelPanel(ctx, 0, 254, 148, 44, '#c29062', '#dfae80', '#8f5f39', '#2b1a0e');
  for (let py = 260; py < 294; py += 7) {
    fillR(ctx, 2, py, 144, 1, '#94623b');
  }

  // Warm brass promenade lanterns along boardwalk with lively gentle flame shimmer
  const lampXs = [131, 336, 478, 616];
  for (let li = 0; li < lampXs.length; li++) {
    const lx = lampXs[li];
    const shimmer = 0.86 + 0.14 * Math.sin(t * 5.2 + li * 1.8);
    fillR(ctx, lx, 272, 2.5, 22, '#334155');
    fillR(ctx, lx - 1, 292, 4.5, 2.5, '#1e293b');
    drawBevelPanel(
      ctx,
      lx - 2,
      266,
      6.5,
      7,
      shimmer > 0.94 ? '#fef9c3' : '#fde047',
      '#ffffff',
      '#d97706',
      '#241508'
    );
    fillR(ctx, lx + 0.5, 268.5, 1.5, 2, '#ffffff');
    if (skyMode !== 'day') {
      drawLayeredHalo(
        ctx,
        lx + 1.2,
        269.5,
        (skyMode === 'night' ? 24 : 16) * (0.94 + shimmer * 0.08),
        '253, 224, 71',
        (skyMode === 'night' ? 0.38 : 0.23) * shimmer,
        4
      );
      // Warm soft boardwalk light pool beneath each brass post
      ctx.fillStyle = `rgba(254, 240, 138, ${((skyMode === 'night' ? 0.14 : 0.08) * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(lx + 1, 295, 15, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Seasonal flower & shell accents along edges
  if (season === 'winter') {
    for (let x = 8; x < SEASIDE_W; x += 28) {
      fillR(ctx, x, 294, 10, 2, '#f1f5f9');
    }
  }

  // Tall overhead wooden festive bunting posts lifting coastal flags well above walkable beach/patio (y≈206..220)!
  const festivePosts: readonly { x: number; topY: number; baseY: number }[] = [
    { x: 132, topY: 206, baseY: 294 },
    { x: 337, topY: 208, baseY: 294 },
    { x: 477, topY: 206, baseY: 294 },
    { x: 617, topY: 208, baseY: 294 },
  ];
  for (const post of festivePosts) {
    // Timber pole with beveled grain & top finial cap
    fillR(ctx, post.x - 1.5, post.topY, 3.5, post.baseY - post.topY, '#26150b');
    fillR(ctx, post.x - 1, post.topY + 1, 2.5, post.baseY - post.topY - 2, '#7c4a26');
    fillR(ctx, post.x - 1, post.topY + 1, 1, post.baseY - post.topY - 2, '#a86b3e');
    // Decorative finial cap & collar at top
    fillR(ctx, post.x - 2.5, post.topY - 1.5, 5.5, 2.5, '#26150b');
    fillR(ctx, post.x - 2, post.topY - 1, 4.5, 1.5, '#d97706');
    fillR(ctx, post.x - 1, post.topY - 2.5, 2.5, 1.5, '#fde047');
    // Ground iron sleeve base
    fillR(ctx, post.x - 2.5, post.baseY - 3, 5.5, 3, '#334155');
  }

  // Overhead fluttering turquoise & coral coastal bunting flags (crisp pixel-snapped cord + pixel pennants!)
  const buntingRuns = [
    { x0: 478, y0: 209, x1: 617, y1: 211, sag: 7, count: 11, phase: 0.4 },
    { x0: 133, y0: 209, x1: 337, y1: 211, sag: 9, count: 14, phase: 2.1 },
  ] as const;
  const coastalFlagCols = ['#2dd4bf', '#fb7185', '#fde047', '#38bdf8', '#ffffff', '#f97316'] as const;
  for (let r = 0; r < buntingRuns.length; r++) {
    const br = buntingRuns[r];
    drawPixelCatenaryRope(ctx, br.x0, br.y0, br.x1, br.y1, br.sag, '#64748b', '#1e293b');
    for (let i = 0; i < br.count; i++) {
      const u = (i + 0.5) / br.count;
      const fx = br.x0 + (br.x1 - br.x0) * u;
      const fy = br.y0 + (br.y1 - br.y0) * u + 4 * u * (1 - u) * br.sag + 0.5;
      const flutter = Math.round(Math.sin(t * 5.6 - i * 0.75 + br.phase) * 1.4 * 2) / 2;
      const flagCol = coastalFlagCols[(i + r * 2) % coastalFlagCols.length];
      // Stepped pixel triangular pennant (top 6px -> mid 4px -> tip 2px) with crisp 1px dark rim
      fillR(ctx, fx - 3, fy, 6, 2, '#1e293b');
      fillR(ctx, fx - 2.5, fy, 5, 1.5, flagCol);
      fillR(ctx, fx - 2 + flutter * 0.4, fy + 1.5, 4, 2, '#1e293b');
      fillR(ctx, fx - 1.5 + flutter * 0.4, fy + 1.5, 3, 1.5, flagCol);
      fillR(ctx, fx - 1 + flutter * 0.8, fy + 3, 2, 2, '#1e293b');
      fillR(ctx, fx - 0.5 + flutter * 0.8, fy + 3, 1, 1.5, flagCol);
    }
  }

  // Colorful spinning pixel pinwheels planted along the boardwalk & café terrace!
  const pinwheels = [
    { x: 122, y: 295, spd: 4.2, ph: 0.0 },
    { x: 328, y: 295, spd: 3.6, ph: 1.7 },
    { x: 486, y: 292, spd: 4.5, ph: 3.2 },
    { x: 608, y: 292, spd: 3.9, ph: 4.8 },
  ] as const;
  const pwCols = ['#2dd4bf', '#fb7185', '#fde047', '#38bdf8'] as const;
  for (let i = 0; i < pinwheels.length; i++) {
    const pw = pinwheels[i];
    const ang = t * pw.spd + pw.ph + Math.sin(t * 1.1 + pw.ph) * 0.4;
    // Tiny coastal planter base + stick
    drawBevelPanel(ctx, pw.x - 3.5, pw.y - 3, 7, 5, '#92400e', '#d97706', '#451a03', '#24140a');
    fillR(ctx, pw.x - 0.5, pw.y - 16, 1.2, 13, '#fef3c7');
    const cx = pw.x;
    const cy = pw.y - 16;
    for (let b = 0; b < 4; b++) {
      const a = ang + (b * Math.PI) / 2;
      ctx.fillStyle = pwCols[b];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 5.5, cy + Math.sin(a) * 5.5);
      ctx.lineTo(cx + Math.cos(a + 0.62) * 6, cy + Math.sin(a + 0.62) * 6);
      ctx.closePath();
      ctx.fill();
    }
    fillR(ctx, cx - 1, cy - 1, 2, 2, '#ffffff');
  }
}

// ============================================================================
// 5b. Exclusive Animated Seaside Outdoor NPCs (Unified 2× Hi-Res Pixel Style!)
//     1) 冲浪柴犬「阿浪」 (72×96 drawWorldCharacter Golden Shiba + Hi-Res Pixel Surfboard)
//     2) 赶海小海豹「贝贝」 (Offscreen-Cached 56×56 2× Sculpted White Harbor Seal Pup)
// ============================================================================

const NPC_CONFIG_SURF_SHIBA: CharacterConfig = {
  nickname: '阿浪',
  mode: 'procedural',
  species: 'fox',
  hairStyle: 'short',
  hairColor: '#f59e0b',
  skinColor: '#fef3c7',
  outfitStyle: 'hoodie',
  outfitColor: '#0ea5e9',
  pantsColor: '#0369a1',
  accessory: 'goggles',
};

function applyHiResSeasideOutline(src: HTMLCanvasElement, outlineHex = '#21130d'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    src.width = 0;
    src.height = 0;
    return null;
  }
  const w = src.width;
  const h = src.height;
  if (w <= 0 || h <= 0) {
    src.width = 0;
    src.height = 0;
    return null;
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  const sCtx = src.getContext('2d');
  if (!oCtx || !sCtx) {
    out.width = 0;
    out.height = 0;
    src.width = 0;
    src.height = 0;
    return null;
  }
  let sData: Uint8ClampedArray;
  try {
    sData = sCtx.getImageData(0, 0, w, h).data;
  } catch {
    out.width = 0;
    out.height = 0;
    src.width = 0;
    src.height = 0;
    return null;
  }
  const clean = outlineHex.replace('#', '');
  const n = parseInt(clean, 16);
  const or = (n >> 16) & 255;
  const og = (n >> 8) & 255;
  const ob = n & 255;

  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;
  const isOpaque = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= w || py >= h) return false;
    return sData[(py * w + px) * 4 + 3] > 128;
  };

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      if (isOpaque(px, py)) {
        dData[i] = sData[i];
        dData[i + 1] = sData[i + 1];
        dData[i + 2] = sData[i + 2];
        dData[i + 3] = sData[i + 3];
      } else if (
        isOpaque(px - 1, py) ||
        isOpaque(px + 1, py) ||
        isOpaque(px, py - 1) ||
        isOpaque(px, py + 1)
      ) {
        dData[i] = or;
        dData[i + 1] = og;
        dData[i + 2] = ob;
        dData[i + 3] = 255;
      }
    }
  }
  oCtx.putImageData(dImg, 0, 0);
  src.width = 0;
  src.height = 0;
  return out;
}

let cachedSurfboardSprite: HTMLCanvasElement | null = null;

/** Offscreen-cached 28×76 (2× native) hi-res striped pixel surfboard with 1px #21130d outline */
function getHiResSurfboardCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedSurfboardSprite) return cachedSurfboardSprite;
  const w = 28;
  const h = 76;
  const raw = document.createElement('canvas');
  raw.width = w;
  raw.height = h;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;

  const pxRect = (x: number, y: number, rw: number, rh: number, col: string) => {
    if (rw <= 0 || rh <= 0) return;
    c.fillStyle = col;
    c.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
  };

  // Slight natural coastal lean (+0.11px per row from top to bottom)
  for (let sy = 5; sy <= 71; sy++) {
    const u = (sy - 5) / 66; // 0 = pointed nose, 1 = tail
    // Classic teardrop surfboard half-width profile
    let halfW: number;
    if (u < 0.24) {
      halfW = Math.max(1, Math.round(Math.pow(u / 0.24, 0.62) * 8.5));
    } else if (u < 0.72) {
      const m = (u - 0.24) / 0.48;
      halfW = Math.round(8.5 + Math.sin(m * Math.PI) * 1.6);
    } else {
      const b = (u - 0.72) / 0.28;
      halfW = Math.max(4, Math.round(8.5 - b * 3.8));
    }
    const cx = Math.round(16 - u * 4.5);
    const x0 = cx - halfW;
    const span = halfW * 2 + 1;

    // 5-tone turquoise base body shading (left lit rail -> deep right shaded rail)
    pxRect(x0, sy, span, 1, '#14b8a6');
    if (span >= 5) {
      pxRect(x0, sy, 2, 1, '#99f6e4'); // crisp sunlit left rail hi2
      pxRect(x0 + 2, sy, Math.max(1, Math.floor(span * 0.26)), 1, '#5eead4'); // hi
      pxRect(x0 + span - 3, sy, 2, 1, '#0f766e'); // sh
      pxRect(x0 + span - 1, sy, 1, 1, '#115e59'); // sh2
    }

    // Bold coral & sunny-gold horizontal racing stripes
    const isCoralBand = (sy >= 24 && sy <= 30) || (sy >= 44 && sy <= 50);
    const isGoldBand = sy >= 33 && sy <= 41;
    if (isCoralBand) {
      pxRect(x0, sy, span, 1, '#fb7185');
      if (span >= 5) {
        pxRect(x0, sy, 2, 1, '#fecdd3');
        pxRect(x0 + 2, sy, 2, 1, '#fda4af');
        pxRect(x0 + span - 3, sy, 2, 1, '#e11d48');
        pxRect(x0 + span - 1, sy, 1, 1, '#9f1239');
      }
    } else if (isGoldBand) {
      pxRect(x0, sy, span, 1, '#facc15');
      if (span >= 5) {
        pxRect(x0, sy, 2, 1, '#fef9c3');
        pxRect(x0 + 2, sy, 2, 1, '#fde047');
        pxRect(x0 + span - 3, sy, 2, 1, '#ca8a04');
        pxRect(x0 + span - 1, sy, 1, 1, '#a16207');
      }
    }

    // Center cedar wood stringer running nose-to-tail
    if (sy >= 8 && sy <= 69) {
      pxRect(cx, sy, 1, 1, sy % 3 === 0 ? '#fef3c7' : '#d97706');
    }

    // Glossy surf-wax highlight streak near upper-left nose
    if (sy >= 12 && sy <= 22 && halfW >= 4) {
      pxRect(x0 + 2, sy, 2, 1, '#ecfeff');
    }
  }

  // Tiny tropical hibiscus emblem in center gold band
  pxRect(12, 35, 3, 4, '#fb7185');
  pxRect(11, 36, 5, 2, '#fb7185');
  pxRect(13, 36, 1, 2, '#fffbeb');

  // Subtle side surf fin peeking near bottom-right tail
  pxRect(16, 61, 3, 5, '#0f766e');
  pxRect(17, 62, 2, 3, '#2dd4bf');

  cachedSurfboardSprite = applyHiResSeasideOutline(raw, '#21130d');
  return cachedSurfboardSprite;
}

function drawNPC_SurfShiba(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const timeMs = t * 1000;

  // Soft sand contact shadow under surfboard planted beside 阿浪
  ctx.fillStyle = 'rgba(40, 24, 12, 0.28)';
  ctx.fillRect(rx + 8, ry - 1, 12, 3);
  ctx.fillRect(rx + 10, ry - 2, 8, 5);

  if (!drawNb3Sprite(ctx, 'outer_surf_shiba', x, y, { facing: 'right', moving: false, timeMs, scale: 1.0 })) {
    drawWorldCharacter(ctx, x, y, NPC_CONFIG_SURF_SHIBA, 'right', false, timeMs, false);
    // Crisp hi-res striped pixel surfboard held/planted beside 阿浪 (only for procedural fallback; NB3 sprite includes surfboard!)
    const board = getHiResSurfboardCanvas();
    if (board) {
      ctx.save();
      try {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(board, rx + 7, ry - 36, 14, 38);
      } finally {
        ctx.restore();
      }
    }
  } else if (cachedSurfboardSprite) {
    cachedSurfboardSprite.width = 0;
    cachedSurfboardSprite.height = 0;
    cachedSurfboardSprite = null;
  }

  // Animated sunny specular glint on surfboard nose
  if (Math.sin(t * 2.8) > 0.35) {
    fillR(ctx, rx + 13, ry - 29, 1.5, 1.5, '#ffffff');
    fillR(ctx, rx + 14.5, ry - 30.5, 1, 1, '#fef9c3');
  }
}

const babySealSpriteCache = new Map<string, HTMLCanvasElement>();

/**
 * Offscreen-cached 56×56 (2× native 1280×720 pixel density) sculpted white harbor seal pup
 * with 5-tone shading, glossy anime-pixel eyes with white catchlights, rosy cheeks,
 * woven straw sunhat + coral starfish ornament, and 1px `#21130d` outer outline matching
 * `hiResCharacterSprites.ts`.
 */
function getHiResBabySealCanvas(clapUp: boolean, blink: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${clapUp ? 'u' : 'd'}_${blink ? 'b' : 'o'}`;
  const existing = babySealSpriteCache.get(key);
  if (existing) return existing;

  const size = 56;
  const raw = document.createElement('canvas');
  raw.width = size;
  raw.height = size;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;

  const pxRect = (x: number, y: number, w: number, h: number, col: string) => {
    if (w <= 0 || h <= 0) return;
    c.fillStyle = col;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  // 5-tone white harbor seal fur palette (cool slate-blue shadows, pure snow highlights)
  const FUR_HI2 = '#ffffff';
  const FUR_HI = '#f8fafc';
  const FUR_BASE = '#e2e8f0';
  const FUR_SH = '#cbd5e1';
  const FUR_SH2 = '#94a3b8';

  const cx = 29;

  // 1. Plush dual-lobed curled tail flipper on the left (5-tone shaded)
  for (let dy = -6; dy <= 5; dy++) {
    const sy = 43 + dy;
    const t = 1 - (dy * dy) / 36;
    const span = Math.max(2, Math.round(5.5 * Math.sqrt(Math.max(0, t))));
    const tx = 13 + Math.round(dy * 0.25);
    pxRect(tx - span, sy, span * 2, 1, dy < -2 ? FUR_HI : dy < 2 ? FUR_BASE : FUR_SH);
    if (dy >= 3) pxRect(tx - span + 1, sy, span * 2 - 2, 1, FUR_SH2);
  }
  // Upper tail fluke notch & highlight
  pxRect(6, 36, 6, 4, FUR_BASE);
  pxRect(7, 36, 4, 2, FUR_HI);
  pxRect(5, 38, 3, 3, FUR_SH);
  pxRect(10, 40, 4, 1, FUR_SH2); // flipper crease

  // 2. Sculpted plump pear-shaped harbor seal body (y = 26..50)
  for (let sy = 26; sy <= 50; sy++) {
    const u = (sy - 26) / 24;
    // Narrower shoulders blending into chubby rounded belly
    const halfW = Math.round(10 + Math.sin(Math.pow(u, 0.78) * Math.PI) * 7.5 + (u > 0.7 ? (1 - u) * 3 : 0));
    const x0 = cx - halfW;
    const span = halfW * 2;
    pxRect(x0, sy, span, 1, FUR_BASE);
    // Top-left sunlit snow highlight crescent
    if (u < 0.72) {
      const hiSpan = Math.max(2, Math.round(span * (0.48 - u * 0.28)));
      pxRect(x0 + 1, sy, hiSpan, 1, FUR_HI);
      if (u < 0.42) {
        pxRect(x0 + 2, sy, Math.max(1, Math.round(hiSpan * 0.55)), 1, FUR_HI2);
      }
    }
    // Bottom-right cool shadow rim
    const shSpan = Math.max(2, Math.round(span * (0.2 + u * 0.25)));
    pxRect(x0 + span - shSpan, sy, shSpan, 1, FUR_SH);
    if (u > 0.74) {
      pxRect(x0 + 2, sy, span - 4, 1, u > 0.88 ? FUR_SH2 : FUR_SH);
    } else {
      pxRect(x0 + span - 2, sy, 2, 1, FUR_SH2);
    }
  }

  // Luminous snow-white belly patch
  for (let dy = -6; dy <= 6; dy++) {
    const t = 1 - (dy * dy) / 38;
    const bw = Math.round(9 * Math.sqrt(Math.max(0, t)));
    if (bw > 0) {
      pxRect(cx - bw + 1, 40 + dy, bw * 2, 1, dy < 2 ? FUR_HI2 : FUR_HI);
    }
  }

  // Cute harbor seal silver-slate pebble spots on flanks & back
  const spots: ReadonlyArray<[number, number, number, number]> = [
    [16, 33, 4, 3],
    [19, 38, 3, 2],
    [15, 42, 4, 3],
    [39, 34, 4, 3],
    [41, 40, 3, 3],
    [37, 44, 3, 2],
  ];
  for (const [sx, sy, sw, sh] of spots) {
    pxRect(sx, sy, sw, sh, '#94a3b8');
    pxRect(sx + 1, sy + 1, Math.max(1, sw - 2), Math.max(1, sh - 2), '#64748b');
    pxRect(sx, sy, 1, 1, '#cbd5e1');
  }

  // 3. Sculpted chubby baby seal head (y = 13..31) with 5-tone shading
  for (let sy = 13; sy <= 31; sy++) {
    const u = (sy - 13) / 18;
    // Soft pear-oval cheeks widest near lower cheeks (u ~ 0.62)
    const cheekBoost = Math.exp(-Math.pow((u - 0.64) / 0.28, 2)) * 2.4;
    const baseArc = Math.sin(Math.pow(u, 0.85) * Math.PI);
    const halfW = Math.max(4, Math.round(baseArc * 12.2 + cheekBoost));
    const x0 = cx - halfW;
    const span = halfW * 2;
    pxRect(x0, sy, span, 1, FUR_HI);
    // Warm pure-white brow/crown highlight on top-left
    if (u < 0.65) {
      pxRect(x0 + 2, sy, Math.max(2, Math.round(span * 0.45)), 1, FUR_HI2);
    }
    // Right cheek & chin gentle 5-tone cool shadow
    pxRect(x0 + span - 4, sy, 4, 1, FUR_BASE);
    pxRect(x0 + span - 2, sy, 2, 1, FUR_SH);
    if (u > 0.82) {
      pxRect(x0 + 2, sy, span - 4, 1, u > 0.91 ? FUR_SH : FUR_BASE);
    }
  }
  // Tiny subtle head freckle spots near left temple
  pxRect(18, 17, 2, 2, '#cbd5e1');
  pxRect(39, 18, 2, 2, '#cbd5e1');

  // 4. Glossy anime-pixel eyes with crisp white catchlights (matching hiResCharacterSprites.ts!)
  if (blink) {
    // Happy smiling closed eyes (^ ^)
    pxRect(20, 21, 5, 1, '#1e293b');
    pxRect(21, 20, 3, 1, '#1e293b');
    pxRect(33, 21, 5, 1, '#1e293b');
    pxRect(34, 20, 3, 1, '#1e293b');
  } else {
    for (const ex of [20, 34]) {
      // Deep glossy iris (4×5px)
      pxRect(ex, 19, 4, 5, '#0f172a');
      pxRect(ex + 1, 20, 2, 3, '#1e293b');
      // Ocean-aqua reflective lower iris crescent
      pxRect(ex + 1, 23, 2, 1, '#38bdf8');
      // Crisp 2×2 pure white top-left catchlight + 1×1 bottom-right sparkle
      pxRect(ex, 19, 2, 2, '#ffffff');
      pxRect(ex + 3, 22, 1, 1, '#e0f2fe');
    }
  }

  // 5. Rosy cheeks, dainty dark button nose, cute `ω` seal smile & pixel whiskers
  // Rosy cheeks
  pxRect(17, 24, 4, 2, '#fda4af');
  pxRect(18, 24, 2, 1, '#fecdd3');
  pxRect(37, 24, 4, 2, '#fda4af');
  pxRect(38, 24, 2, 1, '#fecdd3');
  // Plush white muzzle pads
  pxRect(25, 25, 4, 3, FUR_HI2);
  pxRect(29, 25, 4, 3, FUR_HI2);
  // Glossy dark button nose with 1px shine
  pxRect(27, 23, 4, 2, '#1e293b');
  pxRect(28, 25, 2, 1, '#0f172a');
  pxRect(28, 23, 1, 1, '#f8fafc');
  // Cute `ω` seal mouth
  pxRect(26, 27, 2, 1, '#475569');
  pxRect(28, 26, 2, 1, '#475569');
  pxRect(30, 27, 2, 1, '#475569');
  // Delicate pixel whiskers on both cheeks
  pxRect(13, 23, 3, 1, '#94a3b8');
  pxRect(14, 25, 3, 1, '#94a3b8');
  pxRect(42, 23, 3, 1, '#94a3b8');
  pxRect(41, 25, 3, 1, '#94a3b8');

  // 6. Clapping sculpted front flippers (animated up/down frame!)
  const fY = clapUp ? 31 : 34;
  // Left front flipper
  pxRect(17, fY, 7, 5, FUR_BASE);
  pxRect(18, fY, 5, 2, FUR_HI);
  pxRect(17, fY + 3, 6, 2, FUR_SH);
  pxRect(18, fY + 4, 4, 1, FUR_SH2);
  // Right front flipper
  pxRect(34, fY, 7, 5, FUR_BASE);
  pxRect(35, fY, 5, 2, FUR_HI);
  pxRect(35, fY + 3, 6, 2, FUR_SH);
  pxRect(36, fY + 4, 4, 1, FUR_SH2);

  // 7. Tiny woven straw sunhat with coral ribbon & pixel starfish perched atop head (y = 4..15)
  const STRAW_HI2 = '#fef9c3';
  const STRAW_HI = '#fde047';
  const STRAW_BASE = '#eab308';
  const STRAW_SH = '#ca8a04';
  const STRAW_SH2 = '#a16207';

  // Hat crown (rounded trapezoidal straw dome)
  pxRect(22, 5, 14, 2, STRAW_HI);
  pxRect(23, 4, 12, 1, STRAW_HI2);
  pxRect(20, 7, 18, 4, STRAW_BASE);
  pxRect(21, 7, 8, 3, STRAW_HI);
  pxRect(34, 7, 4, 4, STRAW_SH);
  // Subtle braided straw pixel weave texture
  for (let wx = 22; wx <= 34; wx += 3) {
    pxRect(wx, 8, 1, 1, STRAW_SH2);
    pxRect(wx + 1, 6, 1, 1, STRAW_HI2);
  }
  // Vibrant coral-rose hat ribbon band
  pxRect(20, 10, 18, 2, '#fb7185');
  pxRect(21, 10, 8, 1, '#fda4af');
  pxRect(34, 10, 4, 2, '#e11d48');
  // Wide sunlit straw brim
  pxRect(14, 12, 30, 3, STRAW_BASE);
  pxRect(15, 12, 16, 1, STRAW_HI2);
  pxRect(15, 13, 18, 1, STRAW_HI);
  pxRect(33, 13, 10, 2, STRAW_SH);
  pxRect(16, 14, 26, 1, STRAW_SH2);

  // Cute tiny coral-orange 5-point pixel starfish pinned on the right hat brim!
  pxRect(36, 7, 2, 2, '#fb923c'); // top arm
  pxRect(34, 9, 6, 2, '#f97316'); // left-right arms
  pxRect(36, 9, 2, 2, '#fed7aa'); // bright starfish center
  pxRect(35, 11, 2, 2, '#ea580c'); // bottom-left leg
  pxRect(38, 11, 2, 2, '#ea580c'); // bottom-right leg
  pxRect(36, 9, 1, 1, '#fff7ed'); // specular dot

  const outlined = applyHiResSeasideOutline(raw, '#21130d');
  if (!outlined) return null;
  babySealSpriteCache.set(key, outlined);
  return outlined;
}

function drawNPC_BabySeal(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const clapUp = Math.sin(t * 5.6) > 0;
  const blink = Math.floor(t * 3.2) % 15 === 0;
  const bob = Math.round(Math.abs(Math.sin(t * 2.8)) * -1);
  const rx = Math.round(x);
  const ry = Math.round(y);

  // Crisp pixel ground shadow matching drawWorldCharacter style
  ctx.fillStyle = 'rgba(20, 12, 8, 0.30)';
  ctx.fillRect(rx - 12, ry - 1, 24, 4);
  ctx.fillRect(rx - 10, ry - 2, 20, 6);

  // Cute yellow beach shell bucket brimming with pink conch & sea glass right beside 贝贝
  drawBevelPanel(ctx, rx + 11, ry - 8, 8, 8.5, '#facc15', '#fef08a', '#ca8a04', '#21130d');
  fillR(ctx, rx + 12.5, ry - 9.5, 2.5, 2, '#f472b6'); // pink conch peeking out
  fillR(ctx, rx + 15.5, ry - 9, 2.5, 2, '#38bdf8'); // sea glass
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(rx + 15, ry - 8, 3.5, Math.PI, 0);
  ctx.stroke();

  // Offscreen-cached 56×56 2× native hi-res sculpted harbor seal pup (28×28 world units)
  if (!drawNb3Sprite(ctx, 'outer_baby_seal', rx, ry + 1, {
    facing: 'right',
    timeMs: t * 1000,
    drawShadow: false,
  })) {
    const sprite = getHiResBabySealCanvas(clapUp, blink);
    if (sprite) {
      ctx.save();
      try {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, rx - 14, ry - 26 + bob, 28, 28);
      } finally {
        ctx.restore();
      }
    }
  } else if (babySealSpriteCache.size > 0) {
    for (const canvas of babySealSpriteCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    babySealSpriteCache.clear();
  }

  // Tiny happy heart/shell sparkle occasionally popping above 贝贝's hat
  if (Math.sin(t * 2.2) > 0.72) {
    fillR(ctx, rx + 8, ry - 27 + bob, 2, 2, '#f9a8d4');
    fillR(ctx, rx + 9.5, ry - 28.5 + bob, 1.5, 1.5, '#fef08a');
  }
}

function drawSeagullsAndSeasonParticles(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  season: TownSeason
) {
  // Gliding animated pixel white seagulls soaring across the coastal sky with smooth wing-flap animation!
  const gulls = [
    { baseX: 48, y: 54, speed: 16.5, phase: 0.4, scale: 1.05 },
    { baseX: 162, y: 36, speed: 13.5, phase: 1.8, scale: 0.88 },
    { baseX: 274, y: 66, speed: 18.0, phase: 3.1, scale: 1.1 },
    { baseX: 392, y: 46, speed: 14.2, phase: 4.5, scale: 0.92 },
    { baseX: 504, y: 78, speed: 15.8, phase: 5.4, scale: 1.0 },
    { baseX: 586, y: 32, speed: 11.8, phase: 2.6, scale: 0.78 },
  ] as const;
  const gullWhite = skyMode === 'night' ? '#cbd5e1' : '#ffffff';
  const gullShade = skyMode === 'night' ? '#94a3b8' : '#e2e8f0';
  const gullTip = skyMode === 'night' ? '#475569' : '#475569';
  for (const g of gulls) {
    const gx = ((g.baseX + t * g.speed) % (SEASIDE_W + 70)) - 35;
    const gy = g.y + Math.sin(t * 1.65 + g.phase) * 5.5;
    // Periodic glide-then-flap cycle so seagulls soar authentically!
    const flapEnv = 0.45 + 0.55 * Math.sin(t * 0.95 + g.phase);
    const flap = Math.sin(t * 6.2 + g.phase) * 3.4 * g.scale * flapEnv;
    const s = g.scale;
    // Crisp white seagull body, shaded belly & tiny golden beak
    fillR(ctx, gx - 2.5 * s, gy, 6 * s, 2 * s, gullWhite);
    fillR(ctx, gx - 1.5 * s, gy + 1.2 * s, 4 * s, 1 * s, gullShade);
    fillR(ctx, gx + 3.2 * s, gy + 0.4 * s, 1.5 * s, 1 * s, '#facc15');
    // Left & right articulated flapping wings (inner shoulder + outer primary wingtip)
    fillR(ctx, gx - 5.5 * s, gy - 1.2 * s + flap * 0.65, 4 * s, 1.6 * s, gullWhite);
    fillR(ctx, gx - 8.8 * s, gy - 2.2 * s + flap * 1.25, 3.6 * s, 1.3 * s, gullWhite);
    fillR(ctx, gx - 10.2 * s, gy - 2.5 * s + flap * 1.4, 2 * s, 1.1 * s, gullTip);
    fillR(ctx, gx + 1.5 * s, gy - 1.2 * s + flap * 0.65, 4 * s, 1.6 * s, gullWhite);
    fillR(ctx, gx + 5 * s, gy - 2.2 * s + flap * 1.25, 3.6 * s, 1.3 * s, gullWhite);
    fillR(ctx, gx + 8.2 * s, gy - 2.5 * s + flap * 1.4, 2 * s, 1.1 * s, gullTip);
  }

  // Seasonal atmospheric particles
  if (!loadGameSettings().weatherParticlesEnabled) return;
  if (season === 'spring') {
    for (let i = 0; i < 20; i++) {
      const px = ((hash2d(i, 401) * SEASIDE_W + t * (14 + (i % 4) * 3)) % (SEASIDE_W + 20)) - 10;
      const py = ((hash2d(i, 409) * SEASIDE_H + t * (10 + (i % 3) * 4)) % (SEASIDE_H + 10)) - 5;
      const flutter = Math.sin(t * 3 + i) * 2;
      fillR(ctx, px + flutter, py, 2.5, 1.5, i % 2 === 0 ? '#fbcfe8' : '#f9a8d4');
    }
  } else if (season === 'autumn') {
    for (let i = 0; i < 18; i++) {
      const px = ((hash2d(i, 419) * SEASIDE_W + t * (18 + (i % 3) * 4)) % (SEASIDE_W + 20)) - 10;
      const py = ((hash2d(i, 421) * SEASIDE_H + t * (12 + (i % 3) * 3)) % (SEASIDE_H + 10)) - 5;
      const sway = Math.cos(t * 2.7 + i) * 3;
      fillR(ctx, px + sway, py, 3, 2, i % 3 === 0 ? '#ef4444' : i % 2 === 0 ? '#f97316' : '#f59e0b');
    }
  } else if (season === 'winter') {
    for (let i = 0; i < 34; i++) {
      const px = ((hash2d(i, 431) * SEASIDE_W + Math.sin(t * 1.2 + i) * 14 + t * 6) % (SEASIDE_W + 10)) - 5;
      const py = ((hash2d(i, 433) * SEASIDE_H + t * (16 + (i % 4) * 5)) % (SEASIDE_H + 10)) - 5;
      fillR(ctx, px, py, i % 3 === 0 ? 2 : 1.5, i % 3 === 0 ? 2 : 1.5, '#f8fafc');
    }
  } else if (skyMode === 'night' || season === 'summer') {
    // Twinkling coastal fireflies / warm sea-breeze light motes
    const count = skyMode === 'night' ? 18 : 10;
    for (let i = 0; i < count; i++) {
      const fx = 24 + hash2d(i, 443) * 592 + Math.sin(t * 1.1 + i * 1.7) * 12;
      const fy = 200 + hash2d(i, 449) * 140 + Math.cos(t * 1.4 + i) * 8;
      const glow = 0.35 + 0.65 * Math.sin(t * 3.8 + i * 2.3);
      if (skyMode === 'night') {
        drawLayeredHalo(ctx, fx, fy, 5, '253, 224, 71', 0.34 * glow, 2);
      }
      fillR(ctx, fx, fy, 1.5, 1.5, skyMode === 'night' ? '#fef08a' : 'rgba(255,255,255,0.65)');
    }
  }
}

function drawForegroundCoastalProps(ctx: CanvasRenderingContext2D, t: number, season: TownSeason) {
  // Foreground rope posts & swaying sea oats at bottom corners for rich depth parallax
  const sway = Math.sin(t * 2.1) * 1.8;
  const grassCol = season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#ca8a04' : '#3f7d44';
  const tipCol = season === 'winter' ? '#ffffff' : season === 'autumn' ? '#fde047' : '#86efac';

  for (const gx of [12, 20, 29, 610, 620, 628]) {
    const h = 11 + (gx % 5);
    ctx.strokeStyle = grassCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx, 360);
    ctx.quadraticCurveTo(gx + sway * 0.5, 360 - h * 0.6, gx + sway, 360 - h);
    ctx.stroke();
    fillR(ctx, gx + sway - 0.8, 360 - h - 1, 2, 2, tipCol);
  }
}

/** Stepped-pixel interactive tide-pool & hotspot feedback rendered on the HD Seaside backdrop branch */
function drawSeasideHdInteractiveFeedback(
  ctx: CanvasRenderingContext2D,
  t: number,
  hoveredId: string | null | undefined,
  diggingPoolIndex: number | null | undefined,
  reducedMotion: boolean
): void {
  const hasDig = diggingPoolIndex !== null && diggingPoolIndex !== undefined;
  if (!hasDig && !hoveredId) return;

  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  // 1. Active tide-pool digging ring/sparkle & hover highlight (pure integer-snapped stepped pixel art!)
  for (let idx = 0; idx < SEASIDE_TIDE_POOLS.length; idx++) {
    const pool = SEASIDE_TIDE_POOLS[idx];
    const isHover = hoveredId === `pool_${idx}`;
    const isDigging = diggingPoolIndex === idx;
    if (!isHover && !isDigging) continue;

    const pulse = reducedMotion ? 0.92 : 0.78 + 0.22 * Math.sin(t * 6.5 + idx * 1.4);
    const ringCol = isDigging ? '#fde047' : '#fef08a';
    drawSteppedPixelPool(
      ctx,
      pool.cx,
      pool.cy,
      pool.rx + 4,
      pool.ry + 3,
      isDigging ? '#fde047' : '#bae6fd',
      (isDigging ? 0.42 : 0.28) * pulse
    );

    // Crisp stepped-pixel elliptical perimeter ring (integer fillRect steps, zero blur)
    const rx = Math.round(pool.rx + 2);
    const ry = Math.round(pool.ry + 2);
    ctx.fillStyle = ringCol;
    ctx.globalAlpha = isDigging ? 0.92 : 0.78;
    const steps = 28;
    for (let s = 0; s < steps; s++) {
      const ang = (s / steps) * Math.PI * 2;
      const px = Math.round(pool.cx + Math.cos(ang) * rx);
      const py = Math.round(pool.cy + Math.sin(ang) * ry);
      ctx.fillRect(px, py, 2, 1);
    }

    // Active digging golden/aqua sparkle bursts & splash droplets
    if (isDigging) {
      for (let sp = 0; sp < 6; sp++) {
        const phase = reducedMotion ? (sp * 0.16 + 0.2) % 1 : (t * 2.2 + sp * 0.17) % 1;
        const arc = Math.sin(phase * Math.PI);
        const dir = sp % 2 === 0 ? -1 : 1;
        const sx = Math.round(pool.cx + dir * (4 + phase * (pool.rx * 0.7)) + (sp - 2.5) * 2);
        const sy = Math.round(pool.cy - 2 - arc * (9 + (sp % 3) * 3));
        ctx.globalAlpha = arc * 0.95;
        ctx.fillStyle = sp % 2 === 0 ? '#fef9c3' : '#67e8f9';
        ctx.fillRect(sx, sy, 2, 2);
        if (arc > 0.55) {
          ctx.fillRect(sx - 1, sy, 4, 1);
          ctx.fillRect(sx, sy - 1, 1, 4);
        }
      }
    }
  }

  // 2. Non-pool hovered landmark subtle stepped-pixel highlight glow
  if (hoveredId && !hoveredId.startsWith('pool_')) {
    for (let i = 0; i < SEASIDE_HOTSPOTS.length; i++) {
      const hs = SEASIDE_HOTSPOTS[i];
      if (hs.id === hoveredId) {
        const cx = Math.round(hs.x + hs.w * 0.5);
        const cy = Math.round(hs.y + hs.h * 0.52);
        const rx = Math.min(48, Math.max(18, Math.round(hs.w * 0.36)));
        const ry = Math.min(36, Math.max(12, Math.round(hs.h * 0.32)));
        drawSteppedPixelPool(ctx, cx, cy, rx, ry, '#fef08a', 0.28);
        break;
      }
    }
  }

  } finally {
    ctx.restore();
  }
}

export function renderSeasideTownScene(ctx: CanvasRenderingContext2D, state: SeasideRenderState): void {
  const safeTimeMs = Number.isFinite(state.timeMs) ? Math.max(0, state.timeMs) : 0;
  const t = safeTimeMs / 1000;
  const reducedMotion = state.reducedMotion ?? isPixelcoreReducedMotion();
  const fxT = reducedMotion ? 0 : t;
  const fxTimeMs = reducedMotion ? 0 : safeTimeMs;
  const pal = getSkyPalette(state.skyMode, state.season);

  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  const lighthouseCleared = Boolean(state.lighthouseCleared);

  const hdSeasideDrawn = drawHdSceneBackdrop(
    ctx,
    lighthouseCleared ? 'outer_seaside' : 'outer_seaside_cursed',
    SEASIDE_W,
    SEASIDE_H,
    state.skyMode
  );

  if (hdSeasideDrawn) {
    // === TRUE MULTI-LAYER SCENE GRAPH ON ZERO-STRUCTURE SEASIDE CLEAN PLATE ===
    // L0.5: 7-FPS stepped pixel ocean surf & wet-sand swash rendered STRICTLY UNDER
    //       the beach umbrella, station, harbor boat, and wooden pier railings (zero dry-bleed!).
    ctx.save();
    try {
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = state.skyMode === 'night' ? 0.8 : 0.94;
    ctx.beginPath();
    // Open coastal surf west of pier (x=144..332, y=160..230) + open ocean behind pier (x=332..476, y=160..216)
    ctx.rect(144, 160, 188, 70);
    ctx.rect(332, 160, 144, 56);
    ctx.clip();
    drawSteppedPixelWaterSurface(
      ctx,
      {
        x: 144,
        y: 160,
        w: 332,
        h: 70,
        archetype: 'ocean',
        swashHeight: 10,
        pxSize: 2,
        flowDir: 1,
      },
      fxT
    );
    } finally {
      ctx.restore();
    }

    // L0.6: Crisp integer-pixel moonlight / golden-hour / sunlight ocean shimmer bands (clipped strictly to sea)
    drawSeasideOceanShimmerBands(ctx, fxT, state.skyMode, lighthouseCleared);

    // L1: Canonical 3-livery parked express train flush on LOWER front steel rail (bottomY = 191)
    const trainVis = resolveCanonicalTrainVisuals(state.skyMode);
    drawModularSpriteBottom(ctx, 'buildings', trainVis.car, 24, 191, 67, 46);
    drawModularSpriteBottom(ctx, 'buildings', trainVis.loco, 94, 191, 74, 54);
    drawRisingSteamPlumes(
      ctx,
      [{ x: 109, y: 151, spreadX: 5, riseH: 26, count: 4, color: trainVis.steamColor, speed: 0.00046 }],
      fxTimeMs
    );

    // L2a: Independent Beach Umbrella + Coastal Station Shelter + Independent Submerged Harbor Boat
    drawModularSpriteBottom(ctx, 'buildings', 'bld_seaside_station', 74, 260, 155, 85);
    drawModularSpriteBottom(ctx, 'buildings', 'prop_beach_umbrella', 177, 263, 64, 59);
    drawIndependentBobbingBoat(ctx, 'prop_seaside_boat', 426, 286, 64, 50, fxTimeMs, {
      phase: 0.5,
      bobAmp: 1.5,
      tiltAmp: 0.018,
      clipBottomY: 278,
      waterlineY: 278,
      foamWidth: 54,
      foamColor: lighthouseCleared ? 'rgba(224, 247, 255, 0.72)' : 'rgba(103, 232, 249, 0.65)',
    });

    // L2b: Independent Swappable Lighthouse (Cursed vs Purified) + Live Rotating Searchlight Beam!
    drawModularSpriteBottom(
      ctx,
      'buildings',
      lighthouseCleared ? 'landmark_lighthouse_purified' : 'landmark_lighthouse_cursed',
      584,
      206,
      115,
      178
    );

    // Unified horizontal sea-surface searchlight sweep (zero sky nodding, zero hard cutoff)
    drawSeasideLighthouseBeam(ctx, 584, 58, fxT, state.skyMode, lighthouseCleared, reducedMotion);

    // L2c: Independent Sea-Breeze Café + Otter Barista 阿浪 centered squarely inside the right arched café window!
    drawModularSpriteBottom(ctx, 'buildings', 'bld_seaside_cafe', 517, 268, 105, 90);
    ctx.save();
    try {
    ctx.beginPath();
    ctx.rect(507, 231, 42, 20);
    ctx.clip();
    drawNb3Sprite(ctx, 'booth_otter_chef', 528, 266, {
      facing: 'left',
      moving: false,
      timeMs: fxTimeMs,
      scale: 0.62,
      drawShadow: false,
      entityKey: 'seaside_otter_chef',
    });
    } finally {
      ctx.restore();
    }

    // L4: Ocean & tide-pool sparkles + shoreline sea-spray mist motes + warm stepped-pixel ground/pier lantern pools!
    drawHdSceneLiveMotion(
      ctx,
      lighthouseCleared ? 'outer_seaside' : 'outer_seaside_cursed',
      fxTimeMs,
      state.skyMode,
      { cursed: !lighthouseCleared }
    );
    drawShorelineSeaSprayMotes(ctx, fxT, state.skyMode, lighthouseCleared);
    drawSeasideSteppedLanternPools(ctx, fxT, state.skyMode, 'ground');
    drawSeasideHdInteractiveFeedback(ctx, fxT, state.hoveredId, state.diggingPoolIndex, reducedMotion);
  } else {
    // 1. Sky, Sun/Moon, Clouds, Distant Archipelago & Sailboat
    drawSkyAndHorizon(ctx, fxT, state.skyMode, state.season, pal);

    // 2. Multi-Layer Ocean, Specular Glints, Shimmer Bands & Leaping Fish
    drawOceanAndWaves(ctx, fxT, state.skyMode, pal);
    drawSeasideOceanShimmerBands(ctx, fxT, state.skyMode, lighthouseCleared);

    // 3. Far-Right Cliff, Lighthouse (Cursed Slate Ghost-Fog vs Purified Red-White) + Rotating Beam & Sea-Breeze Café (阿浪)
    drawLighthouseAndCafe(ctx, fxT, state.skyMode, state.season, pal, state.hoveredId, lighthouseCleared);

    // 4. Left Coastal Station & Parked Vintage Express Train
    drawCoastalStationAndTrain(ctx, fxT, state.skyMode, state.season, state.hoveredId);

    // 5. Center-Left Golden Beach, Animated Surf Foam, Umbrella & 3 Sparkling Tide Pools
    drawBeachAndTidePools(ctx, fxT, state.skyMode, pal, state.hoveredId, state.diggingPoolIndex);

    // 6. Walkable Promenade & Café Stone Patio
    drawPromenadeBoardwalk(ctx, fxT, state.skyMode, state.season);

    // 7. Center-Right Weathered Timber Pier, Barnacle Pilings, Pier Lantern & Bobbing Boat
    drawFishingPierAndBoat(ctx, fxT, state.skyMode, state.hoveredId);
    drawShorelineSeaSprayMotes(ctx, fxT, state.skyMode, lighthouseCleared);
    drawSeasideSteppedLanternPools(ctx, fxT, state.skyMode, 'ground');
  }

  // 8. Y-Sorted Player Character, Companion Pet & Exclusive Seaside Outdoor NPCs
  const postActorOverlays: Array<() => void> = [];
  const actors: Array<{ y: number; draw: () => void }> = [
    {
      y: 294,
      draw: () => drawNPC_SurfShiba(ctx, 174, 294, fxT),
    },
    {
      y: 290,
      draw: () => drawNPC_BabySeal(ctx, 234, 290, fxT),
    },
  ];
  if (state.playerX > -100) {
    actors.push({
      y: state.playerY,
      draw: () => {
        drawWorldCharacter(
          ctx,
          state.playerX,
          state.playerY,
          state.character,
          state.playerFacing,
          state.playerMoving,
          safeTimeMs
        );
      },
    });
    if (state.activeEmote) {
      const emote = state.activeEmote;
      postActorOverlays.push(() =>
        drawPlayerEmote(ctx, state.playerX, state.playerY, emote, safeTimeMs)
      );
    }
  }
  if (state.petX > -100) {
    actors.push({
      y: state.petY,
      draw: () => {
        drawWorldPet(
          ctx,
          state.petX,
          state.petY,
          state.pet,
          state.petFacing,
          state.petState,
          safeTimeMs
        );
      },
    });
    if (state.petBubbleText) {
      const bubble = state.petBubbleText;
      postActorOverlays.push(() =>
        drawPetSpeechBubble(ctx, state.petX, state.petY, bubble, safeTimeMs)
      );
    }
  }
  if (state.extraActors && state.extraActors.length > 0) {
    for (const extra of state.extraActors) {
      actors.push(extra);
    }
  }
  actors.sort((a, b) => a.y - b.y);
  for (const actor of actors) {
    actor.draw();
  }

  // 9. Gliding Seagulls, Seasonal Petals/Snowflakes/Fireflies, Warm Stepped Lantern Halos & Foreground Sea Oats
  drawSeagullsAndSeasonParticles(ctx, fxT, state.skyMode, state.season);
  drawSeasideSteppedLanternPools(ctx, fxT, state.skyMode, 'heads');
  drawForegroundCoastalProps(ctx, fxT, state.season);

  // 10. Pixelcore 2D Coastal Lighting: Lantern/Café warm pools & ocean/tide-pool specular shimmer
  // (Lighthouse searchlight cone + sea sweep reflection are rendered directly by drawSeasideLighthouseBeam above)
  const isDay = state.skyMode === 'day';
  const isSunset = state.skyMode === 'sunset';
  const poolScale = isDay ? 0.26 : isSunset ? 0.74 : 1.0;
  const beaconFactor = getLighthouseBeaconFactor(fxT, lighthouseCleared, reducedMotion);
  const oceanSpecRgb = isDay ? '224, 248, 255' : isSunset ? '255, 198, 128' : '164, 222, 255';

  const seasideShafts: NonNullable<PixelcoreLightingPreset['shafts']> = isDay
    ? [
        {
          x: 432,
          y: 16,
          width: 78,
          slantX: -124,
          height: 214,
          rgb: '255, 240, 178',
          alpha: 0.085,
          floorLanding: false,
          motes: 5,
          seed: 301,
        },
      ]
    : [];

  const seasideLighting: PixelcoreLightingPreset = {
    ambientRgb: isSunset ? '42, 18, 48' : '10, 16, 42',
    ambientAlpha: isDay ? 0 : isSunset ? 0.08 : 0.15,
    edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.09 : 0.15,
    gradeRgb: isSunset ? '255, 174, 102' : undefined,
    gradeAlpha: isSunset ? 0.035 : 0,
    shafts: seasideShafts,
    pools: [
      // Lighthouse Fresnel lantern & arched stone doorway / ghost-fog base
      lighthouseCleared
        ? { x: 584, y: 58, radius: 56, rgb: '255, 228, 132', intensity: 0.38 * Math.max(0.35, poolScale), aspect: 0.88, flicker: 0.03, seed: 303 }
        : { x: 584, y: 58, radius: 52, rgb: '110, 210, 200', intensity: 0.38 * Math.max(0.55, poolScale) * beaconFactor, aspect: 0.88, flicker: 0.16, seed: 303 },
      lighthouseCleared
        ? { x: 582, y: 178, radius: 44, rgb: '255, 218, 122', intensity: 0.28 * poolScale, aspect: 0.78, flicker: 0.03, seed: 304 }
        : { x: 582, y: 184, radius: 54, rgb: '110, 210, 200', intensity: 0.26 * Math.max(0.45, poolScale), aspect: 0.48, flicker: 0.14, seed: 304 },
      // Otter Café warm counter window, doorway & stone patio floor spill
      { x: 510, y: 236, radius: 54, rgb: '255, 198, 102', intensity: 0.32 * poolScale, aspect: 0.76, flicker: 0.05, seed: 305 },
      { x: 538, y: 242, radius: 44, rgb: '255, 190, 96', intensity: 0.26 * poolScale, aspect: 0.78, flicker: 0.04, seed: 306 },
      { x: 518, y: 268, radius: 66, rgb: '255, 196, 108', intensity: 0.19 * poolScale, aspect: 0.34, seed: 307 },
      // Deep-sea fishing pier lantern & coastal station canopy glow
      { x: 448, y: 226, radius: 48, rgb: '255, 206, 112', intensity: 0.26 * poolScale, aspect: 0.76, flicker: 0.06, seed: 308 },
      { x: 82, y: 192, radius: 60, rgb: '255, 204, 118', intensity: 0.24 * poolScale, aspect: 0.68, flicker: 0.03, seed: 309 },
    ],
    speculars: [
      // Open ocean sun/moon/lighthouse glint bands
      { x: 246, y: 164, width: 108, height: 18, rgb: oceanSpecRgb, alpha: isDay ? 0.18 : 0.22, seed: 310 },
      {
        x: 416,
        y: 184,
        width: 96,
        height: 16,
        rgb: isDay ? oceanSpecRgb : lighthouseCleared ? '255, 232, 148' : '110, 210, 200',
        alpha: (isDay ? 0.16 : 0.22) * (lighthouseCleared ? 1 : Math.max(0.35, beaconFactor)),
        seed: 311,
      },
      // Three coastal tide pools specular shimmer (synced to SEASIDE_TIDE_POOLS)
      { x: 196, y: 270, width: 34, height: 8, rgb: oceanSpecRgb, alpha: isDay ? 0.16 : 0.22, seed: 312 },
      { x: 254, y: 252, width: 38, height: 8, rgb: oceanSpecRgb, alpha: isDay ? 0.18 : 0.24, seed: 313 },
      { x: 304, y: 276, width: 32, height: 8, rgb: oceanSpecRgb, alpha: isDay ? 0.16 : 0.22, seed: 314 },
    ],
    framing: 'none',
  };
  applySeasideLighting(ctx, t, seasideLighting, reducedMotion);

  for (const drawOverlay of postActorOverlays) {
    drawOverlay();
  }

  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 6. Scenic Express Train Window Ride Renderer (2.4s Arrival / Return Cutscene)
// ============================================================================

export function renderScenicTrainWindow(
  ctx: CanvasRenderingContext2D,
  progress: number,
  toSeaside: boolean,
  skyMode: SkyMode,
  reducedMotion = false
): void {
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  // t = 0 means deep pine forest, t = 1 means sparkling ocean & tidal lighthouse!
  const sceneT = toSeaside ? p : 1 - p;
  const pal = getSkyPalette(skyMode, 'spring');
  const bounce = reducedMotion ? 0 : Math.sin(p * Math.PI * 16) * 1.1;
  const isK404 = getEquippedTrainSkin() === 'k404_express';

  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  // === OUTSIDE SCENIC WINDOW CLIP REGION (x: 56..584, y: 38..272) ===
  ctx.save();
  try {
  ctx.beginPath();
  ctx.rect(56, 38, 528, 234);
  ctx.clip();

  // Sky bands through train window
  const bandH = 28;
  for (let i = 0; i < pal.bands.length; i++) {
    fillR(ctx, 56, 38 + i * bandH, 528, bandH + 2, pal.bands[i]);
  }

  // Night stars or Sun/Moon outside window
  if (skyMode === 'night') {
    for (let i = 0; i < 42; i++) {
      const sx = 64 + hash2d(i, 503) * 512;
      const sy = 44 + hash2d(i, 509) * 108;
      fillR(ctx, sx, sy, 1.5, 1.5, i % 4 === 0 ? '#fef08a' : '#ffffff');
    }
    drawLayeredHalo(ctx, 448, 86, 28, '186, 230, 253', 0.38, 4);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(448, 86, 11, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sunX = 430 - sceneT * 40;
    const sunY = skyMode === 'sunset' ? 148 : 82;
    drawLayeredHalo(ctx, sunX, sunY, 44, skyMode === 'sunset' ? '253, 186, 116' : '254, 249, 195', 0.45, 5);
    ctx.fillStyle = skyMode === 'sunset' ? '#fde047' : '#fffbeb';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 13, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting clouds parallax
  for (let i = 0; i < 4; i++) {
    const cx = 590 - (((p * 190 + i * 155) % 620));
    const cy = 62 + (i % 2) * 26;
    fillR(ctx, cx, cy, 58, 12, pal.cloudBase);
    fillR(ctx, cx + 10, cy - 5, 32, 8, pal.cloudHi);
  }

  // Sparkling Ocean smoothly opens up as sceneT -> 1
  fillR(ctx, 56, 174, 528, 98, pal.seaMid);
  fillR(ctx, 56, 174, 528, 22, pal.seaDeep);
  fillR(ctx, 56, 218, 528, 54, pal.seaShallow);
  // Scrolling ocean wave glints
  for (let i = 0; i < 26; i++) {
    const wx = 584 - (((p * 420 + i * 38) % 560));
    const wy = 182 + (i % 7) * 11;
    fillR(ctx, wx, wy, 14, 1.5, i % 3 === 0 ? pal.foamHi : pal.glintColor);
  }

  // Distant Tidal Lighthouse glides into view as sceneT approaches 1!
  if (sceneT > 0.25) {
    const lhX = 620 - (sceneT - 0.25) * 240;
    // Rocky headland
    ctx.fillStyle = '#57534e';
    ctx.beginPath();
    ctx.moveTo(lhX - 48, 198);
    ctx.lineTo(lhX - 18, 174);
    ctx.lineTo(lhX + 32, 172);
    ctx.lineTo(lhX + 58, 198);
    ctx.closePath();
    ctx.fill();
    fillR(ctx, lhX - 18, 172, 50, 4, pal.cliffGrass);
    // Lighthouse tower
    fillR(ctx, lhX - 6, 128, 12, 46, '#f8fafc');
    fillR(ctx, lhX - 6, 128, 12, 9, '#dc2626');
    fillR(ctx, lhX - 6, 146, 12, 9, '#dc2626');
    fillR(ctx, lhX - 6, 164, 12, 9, '#dc2626');
    fillR(ctx, lhX - 7, 120, 14, 8, '#fef08a');
    fillR(ctx, lhX - 7, 115, 14, 5, '#dc2626');
    // Rotating scenic beam
    ctx.fillStyle = skyMode === 'night' ? 'rgba(254, 240, 138, 0.34)' : 'rgba(254, 249, 195, 0.18)';
    ctx.beginPath();
    ctx.moveTo(lhX, 124);
    ctx.lineTo(lhX - 170, 92);
    ctx.lineTo(lhX - 170, 144);
    ctx.closePath();
    ctx.fill();
  }

  // Forest pine hills smoothly slide away to reveal the ocean!
  const forestEdgeX = 620 - sceneT * 640;
  if (forestEdgeX > 50) {
    ctx.fillStyle = skyMode === 'night' ? '#14332a' : '#2f6f44';
    ctx.beginPath();
    ctx.moveTo(50, 274);
    ctx.lineTo(50, 152);
    ctx.quadraticCurveTo(forestEdgeX * 0.55, 134, forestEdgeX, 186);
    ctx.lineTo(forestEdgeX + 24, 274);
    ctx.closePath();
    ctx.fill();
    // Pine trees along forest ridge
    for (let tx = 62; tx < forestEdgeX - 8; tx += 22) {
      const th = 26 + ((tx * 7) % 14);
      const base = 224 + ((tx * 3) % 16);
      fillR(ctx, tx + 5, base - 6, 3, 12, '#4a2c17');
      ctx.fillStyle = skyMode === 'night' ? '#0f2922' : '#1f5434';
      ctx.beginPath();
      ctx.moveTo(tx + 6.5, base - th);
      ctx.lineTo(tx - 4, base - 4);
      ctx.lineTo(tx + 17, base - 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Fast foreground coastal meadow / sandy shoulder & wooden utility poles zooming by
  fillR(ctx, 56, 244, 528, 30, sceneT > 0.5 ? pal.sandBase : '#4d7c41');
  fillR(ctx, 56, 244, 528, 3, sceneT > 0.5 ? pal.sandLight : '#6fa856');
  const poleX = 620 - (((p * 1150) % 620));
  fillR(ctx, poleX, 54, 6, 220, '#3b2416');
  fillR(ctx, poleX - 12, 86, 30, 3, '#573621');

  // Subtle diagonal window glass reflection streaks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.beginPath();
  ctx.moveTo(118, 38);
  ctx.lineTo(156, 38);
  ctx.lineTo(94, 272);
  ctx.lineTo(66, 272);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(466, 38);
  ctx.lineTo(486, 38);
  ctx.lineTo(426, 272);
  ctx.lineTo(410, 272);
  ctx.closePath();
  ctx.fill();

  // K404 Starlight Express: subtle aurora shimmer ribbons & golden shooting stars across the sea!
  if (isK404) {
    for (let x = 56; x < 584; x += 6) {
      const wave = Math.sin(x * 0.02 + p * 8) * 11 + Math.cos(x * 0.012 - p * 5) * 5;
      const ay = 64 + wave;
      const col = (x / 6) % 2 === 0 ? '52, 211, 153' : '192, 132, 252';
      fillR(ctx, x, ay, 6, 16, `rgba(${col}, 0.16)`);
      fillR(ctx, x, ay + 16, 6, 10, `rgba(103, 232, 249, 0.11)`);
    }
    // Twin golden shooting stars streaking across the coastal sky
    for (let s = 0; s < 2; s++) {
      const sp = (p * 1.7 + s * 0.45) % 1;
      const sx = 540 - s * 130 - sp * 240;
      const sy = 50 + s * 20 + sp * 68;
      ctx.strokeStyle = `rgba(254, 240, 138, ${((1 - sp) * 0.92).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 38, sy - 11);
      ctx.stroke();
      fillR(ctx, sx - 1.5, sy - 1.5, 3, 3, '#fef9c3');
    }
    // Floating golden starlight motes over the waves
    for (let i = 0; i < 16; i++) {
      const mx = 70 + (((hash2d(i, 541) * 500 - p * 180) % 500 + 500) % 500);
      const my = 165 + hash2d(i, 547) * 78;
      fillR(ctx, mx, my, 2, 2, i % 2 === 0 ? '#fef08a' : '#e879f9');
    }
  }

  } finally {
    ctx.restore();
  } // end window clip

  // === CARRIAGE INTERIOR FRAME: OBSIDIAN-GOLD K404 LUXURY vs WARM MAHOGANY ===
  const yB = bounce;
  if (isK404) {
    // Deep royal-obsidian & amethyst-gold bulkhead & pillars
    drawBevelPanel(ctx, 0, -4 + yB, SEASIDE_W, 44, '#18102c', '#362463', '#0b0617', '#05030c');
    drawBevelPanel(ctx, 0, 34 + yB, 58, 242, '#150d28', '#2f1f59', '#0a0514', '#05030c');
    drawBevelPanel(ctx, 582, 34 + yB, 58, 242, '#150d28', '#2f1f59', '#0a0514', '#05030c');
    drawBevelPanel(ctx, 0, 270 + yB, SEASIDE_W, 96, '#130b24', '#2c1c52', '#090512', '#05030c');
    // Art-Deco vertical gold rivets on side pillars
    for (const px of [28, 610]) {
      fillR(ctx, px, 46 + yB, 3, 214, '#b45309');
      fillR(ctx, px + 0.5, 46 + yB, 1.5, 214, '#fde047');
    }
    // Triple burnished-gold & astral-violet window bezel (pure crisp pixel rectangles)
    drawPixelOutlineRect(ctx, 54, 36 + yB, 532, 238, '#d97706', 3);
    drawPixelOutlineRect(ctx, 57, 39 + yB, 526, 232, '#fef08a', 1);
    drawPixelOutlineRect(ctx, 53, 35 + yB, 534, 240, 'rgba(192, 132, 252, 0.72)', 1);

    // Royal crimson-purple velvet pleated curtains with gold piping & tassels
    const curtainSway = Math.sin(p * Math.PI * 6) * 2.2;
    for (const side of [-1, 1] as const) {
      const base = side === -1 ? 57 : 583;
      ctx.fillStyle = '#581c87';
      ctx.beginPath();
      ctx.moveTo(base, 40 + yB);
      ctx.lineTo(base - side * 34, 40 + yB);
      ctx.quadraticCurveTo(base - side * (22 + curtainSway), 155 + yB, base - side * (36 - curtainSway), 270 + yB);
      ctx.lineTo(base, 270 + yB);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3b0764';
      ctx.beginPath();
      ctx.moveTo(base - side * 12, 40 + yB);
      ctx.lineTo(base - side * 20, 40 + yB);
      ctx.quadraticCurveTo(base - side * (14 + curtainSway), 155 + yB, base - side * (22 - curtainSway), 270 + yB);
      ctx.lineTo(base - side * 12, 270 + yB);
      ctx.closePath();
      ctx.fill();
      fillR(ctx, side === -1 ? 58 : 558, 198 + yB, 24, 4, '#f59e0b');
      fillR(ctx, side === -1 ? 58 : 558, 198 + yB, 24, 1.5, '#fef08a');
    }

    // Polished obsidian-gold marble windowsill table + iridescent starlight glass + VIP golden pass
    drawBevelPanel(ctx, 134, 272 + yB, 372, 18, '#20143b', '#4b3282', '#0f0821', '#d97706');
    fillR(ctx, 136, 273 + yB, 368, 1.5, '#fef08a');
    // Glowing crystal starlight cocktail glass
    fillR(ctx, 197, 271 + yB, 10, 2, '#e0f2fe');
    fillR(ctx, 201, 265 + yB, 2, 6, '#bae6fd');
    drawBevelPanel(ctx, 195, 254 + yB, 14, 12, '#7c3aed', '#67e8f9', '#311066', '#f8fafc');
    fillR(ctx, 197, 256 + yB, 10, 3.5, '#67e8f9');
    drawLayeredHalo(ctx, 202, 260 + yB, 16, '192, 132, 252', 0.32, 3);
    for (let s = 0; s < 3; s++) {
      const sy = 250 - ((p * 26 + s * 7) % 14);
      fillR(ctx, 198 + s * 4 + Math.sin(p * 12 + s) * 1.5, sy + yB, 1.5, 2, '#fef08a');
    }
    // Gilded K404 VIP Starlight Express Pass on windowsill
    drawBevelPanel(ctx, 410, 265 + yB, 44, 12, '#1a1030', '#fef08a', '#92400e', '#f59e0b');
    fillR(ctx, 414, 268 + yB, 18, 2, '#fde047');
    fillR(ctx, 414, 272 + yB, 24, 1.5, '#c084fc');
    fillR(ctx, 444, 268 + yB, 5, 5, '#67e8f9');

    // Overhead inlaid `K404 · STARLIGHT EXPRESS` gold plaque & luminous lantern halo
    drawBevelPanel(ctx, 232, 4 + yB, 176, 22, '#150c2b', '#fef08a', '#92400e', '#f59e0b');
    drawLayeredHalo(ctx, 320, 15 + yB, 40, '254, 240, 138', 0.24, 3);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 8.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('✦ K404 · STARLIGHT EXPRESS ✦', 320, 18 + yB);
    ctx.textAlign = 'left';
  } else {
    // Top bulkhead
    drawBevelPanel(ctx, 0, -4 + yB, SEASIDE_W, 44, '#6b3a22', '#9c5b38', '#422011', '#211008');
    // Left & right mahogany pillars
    drawBevelPanel(ctx, 0, 34 + yB, 58, 242, '#5c301b', '#874c2d', '#3a1c0e', '#1c0d06');
    drawBevelPanel(ctx, 582, 34 + yB, 58, 242, '#5c301b', '#874c2d', '#3a1c0e', '#1c0d06');
    // Lower wainscoting wall & windowsill table
    drawBevelPanel(ctx, 0, 270 + yB, SEASIDE_W, 96, '#522917', '#7c4327', '#2e150b', '#1a0b05');
    // Brass inner window bezel (pure crisp pixel rectangles)
    drawPixelOutlineRect(ctx, 55, 37 + yB, 530, 236, '#d97706', 2.5);
    drawPixelOutlineRect(ctx, 57, 39 + yB, 526, 232, '#fef08a', 1);

    // Softly swaying pleated linen curtains on both sides
    const curtainSway = Math.sin(p * Math.PI * 6) * 2.2;
    for (const side of [-1, 1] as const) {
      const base = side === -1 ? 57 : 583;
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.moveTo(base, 40 + yB);
      ctx.lineTo(base - side * 34, 40 + yB);
      ctx.quadraticCurveTo(base - side * (22 + curtainSway), 155 + yB, base - side * (36 - curtainSway), 270 + yB);
      ctx.lineTo(base, 270 + yB);
      ctx.closePath();
      ctx.fill();
      // Curtain shade fold
      ctx.fillStyle = '#e7d2a1';
      ctx.beginPath();
      ctx.moveTo(base - side * 12, 40 + yB);
      ctx.lineTo(base - side * 20, 40 + yB);
      ctx.quadraticCurveTo(base - side * (14 + curtainSway), 155 + yB, base - side * (22 - curtainSway), 270 + yB);
      ctx.lineTo(base - side * 12, 270 + yB);
      ctx.closePath();
      ctx.fill();
      // Gold tie-back ribbon
      fillR(ctx, side === -1 ? 58 : 558, 198 + yB, 24, 4, '#d97706');
    }

    // Polished mahogany windowsill table + steaming pixel teacup + coastal train ticket
    drawBevelPanel(ctx, 134, 272 + yB, 372, 18, '#854a28', '#b56d41', '#542c16', '#211007');
    // Steaming ceramic teacup
    drawBevelPanel(ctx, 194, 257 + yB, 16, 16, '#f8fafc', '#ffffff', '#cbd5e1', '#1e293b');
    fillR(ctx, 210, 261 + yB, 4, 8, '#cbd5e1');
    fillR(ctx, 196, 259 + yB, 12, 3, '#b45309'); // hot tea
    for (let s = 0; s < 3; s++) {
      const sy = 252 - ((p * 26 + s * 7) % 14);
      fillR(ctx, 198 + s * 4 + Math.sin(p * 12 + s) * 1.5, sy + yB, 1.5, 4, 'rgba(255,255,255,0.68)');
    }
    // Vintage golden coastal train ticket on windowsill
    drawBevelPanel(ctx, 412, 266 + yB, 38, 11, '#fde68a', '#fffbeb', '#d97706', '#451a03');
    fillR(ctx, 416, 269 + yB, 14, 2, '#0284c7');
    fillR(ctx, 416, 272 + yB, 22, 1.5, '#78350f');
    fillR(ctx, 442, 269 + yB, 4, 5, '#dc2626');

    // Warm brass overhead carriage lamp glow
    drawBevelPanel(ctx, 294, 4 + yB, 52, 14, '#fef08a', '#ffffff', '#d97706', '#291508');
    drawLayeredHalo(ctx, 320, 14 + yB, 34, '254, 240, 138', 0.28, 3);
  }

  } finally {
    ctx.restore();
  }
}

// 3×5 crisp pixel glyphs for the weathered brass "SUB-0" subterranean station plaque
const SUB0_PLAQUE_GLYPHS: Readonly<Record<string, readonly string[]>> = {
  S: ['111', '100', '111', '001', '111'],
  U: ['101', '101', '101', '101', '111'],
  B: ['110', '101', '110', '101', '110'],
  '-': ['000', '000', '111', '000', '000'],
  '0': ['111', '101', '101', '101', '111'],
};

/**
 * Weathered Coastal-Stone SUB-0 Subterranean Stairwell Archway (`amber_museum` physical entry).
 * Drawn in native 1280×720 hi-res integer pixels (strictly ZERO shadowBlur, ZERO strokeRect).
 */
export function drawSeasideAmberSubwayEntrance(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nowMs: number,
  hovered: boolean,
  cleared: boolean
): void {
  ctx.save();
  try {
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    const cx = Math.round(x * 2);
    const by = Math.round(y * 2);
    const safeNowMs = Number.isFinite(nowMs) ? Math.max(0, nowMs) : 0;
    const t = safeNowMs / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    const outline = hovered ? (cleared ? '#fef08a' : '#e879f9') : '#1c1917';
    const trimAccent = hovered ? '#fef08a' : cleared ? '#fbbf24' : '#c084fc';

    // 1. Ground contact shadow & weathered sea-salt stone paving curb
    ctx.globalAlpha = 0.3;
    fillInt(ctx, cx - 48, by - 2, 96, 7, '#0c1220');
    ctx.globalAlpha = 1;

    fillInt(ctx, cx - 46, by - 10, 92, 12, outline);
    fillInt(ctx, cx - 44, by - 8, 88, 8, '#64748b');
    fillInt(ctx, cx - 42, by - 8, 84, 2, '#94a3b8');
    // Mortar cracks & sea-moss tufts along lower stone curb
    fillInt(ctx, cx - 20, by - 8, 2, 8, '#334155');
    fillInt(ctx, cx + 18, by - 8, 2, 8, '#334155');
    fillInt(ctx, cx - 42, by - 4, 8, 3, '#0f766e');
    fillInt(ctx, cx + 32, by - 4, 10, 3, '#115e59');

    // 2. Massive stepped coastal-stone archway piers & vaulted lintel
    // Vaulted stone arch body
    fillInt(ctx, cx - 42, by - 64, 84, 56, outline);
    fillInt(ctx, cx - 40, by - 62, 80, 54, '#57534e');
    // Beveled stone highlight & shadow faces
    fillInt(ctx, cx - 40, by - 62, 80, 3, '#a8a29e');
    fillInt(ctx, cx - 40, by - 62, 3, 52, '#78716c');
    fillInt(ctx, cx + 37, by - 60, 3, 50, '#292524');

    // Stepped stone cornice & coastal weathered parapet cap
    fillInt(ctx, cx - 46, by - 72, 92, 10, outline);
    fillInt(ctx, cx - 44, by - 70, 88, 6, '#78716c');
    fillInt(ctx, cx - 44, by - 70, 88, 2, hovered ? '#fef08a' : '#d6d3d1');
    fillInt(ctx, cx - 36, by - 78, 72, 8, outline);
    fillInt(ctx, cx - 34, by - 76, 68, 5, '#57534e');
    fillInt(ctx, cx - 34, by - 76, 68, 2, '#a8a29e');

    // Masonry stone block lines & subtle sea-moss streaks on piers
    for (let row = 0; row < 4; row++) {
      const ry = by - 52 + row * 11;
      fillInt(ctx, cx - 39, ry, 16, 1, '#292524');
      fillInt(ctx, cx + 23, ry, 16, 1, '#292524');
      if (row % 2 === 0) {
        fillInt(ctx, cx - 32, ry, 1, 11, '#292524');
        fillInt(ctx, cx + 31, ry, 1, 11, '#292524');
      } else {
        fillInt(ctx, cx - 28, ry, 1, 11, '#292524');
        fillInt(ctx, cx + 27, ry, 1, 11, '#292524');
      }
    }
    fillInt(ctx, cx - 38, by - 22, 6, 4, '#0f766e');
    fillInt(ctx, cx + 31, by - 28, 6, 3, '#115e59');

    // 3. Subterranean stairwell opening descending into the crystal cavern
    fillInt(ctx, cx - 23, by - 54, 46, 48, '#09090b');
    fillInt(ctx, cx - 21, by - 52, 42, 46, '#130d24');
    // Archway inner stone voussoirs at top corners
    fillInt(ctx, cx - 23, by - 54, 6, 6, '#44403c');
    fillInt(ctx, cx + 17, by - 54, 6, 6, '#44403c');
    fillInt(ctx, cx - 21, by - 52, 3, 3, '#292524');
    fillInt(ctx, cx + 18, by - 52, 3, 3, '#292524');

    // Descending granite stairs glowing faintly with subterranean amber & amethyst light
    const stepColors = ['#475569', '#3b3650', '#312648', '#2a1d3d', '#241634'];
    for (let s = 0; s < 5; s++) {
      const sy = by - 14 - s * 6;
      const inset = s * 2;
      fillInt(ctx, cx - 19 + inset, sy, 38 - inset * 2, 5, stepColors[s]!);
      fillInt(
        ctx,
        cx - 19 + inset,
        sy,
        38 - inset * 2,
        1,
        s === 0 ? '#94a3b8' : cleared ? '#fbbf24' : '#a855f7'
      );
    }

    // Subterranean amber/violet floor shimmer rising from below
    ctx.save();
    try {
    ctx.globalCompositeOperation = 'lighter';
    drawSteppedPixelPool(
      ctx,
      cx,
      by - 28,
      18,
      14,
      cleared ? '#fbbf24' : '#9333ea',
      0.24 + pulse * 0.14 + (hovered ? 0.16 : 0)
    );
    drawSteppedPixelPool(
      ctx,
      cx,
      by - 18,
      12,
      8,
      '#f59e0b',
      0.22 + pulse * 0.1
    );
    } finally {
      ctx.restore();
    }

    // 4. Wrought-iron gate railings (left & right stairwell guardrails + ajar arched gate bars)
    for (const side of [-1, 1] as const) {
      const railX = side === -1 ? cx - 22 : cx + 12;
      // Outer railing top bar & 3 vertical iron bars with brass spearhead finials
      fillInt(ctx, railX, by - 30, 10, 3, '#0f172a');
      fillInt(ctx, railX, by - 30, 10, 1, '#475569');
      fillInt(ctx, railX, by - 14, 10, 2, '#1e293b');
      for (let b = 0; b < 3; b++) {
        const bx = railX + 1 + b * 4;
        fillInt(ctx, bx, by - 34, 2, 26, '#0f172a');
        fillInt(ctx, bx, by - 33, 1, 24, '#334155');
        // Finial tip
        fillInt(ctx, bx, by - 36, 2, 2, trimAccent);
      }
    }
    // Overhead iron arch lintel bar
    fillInt(ctx, cx - 21, by - 50, 42, 2, '#1e293b');
    fillInt(ctx, cx - 18, by - 49, 36, 1, '#475569');

    // 5. Burnished brass "SUB-0" station plaque above the arch lintel
    fillInt(ctx, cx - 26, by - 73, 52, 15, '#291508');
    fillInt(ctx, cx - 25, by - 72, 50, 13, hovered ? '#fde047' : '#d97706');
    fillInt(ctx, cx - 23, by - 70, 46, 9, '#1a1124');
    // Brass corner rivets
    fillInt(ctx, cx - 24, by - 71, 2, 2, '#fef08a');
    fillInt(ctx, cx + 22, by - 71, 2, 2, '#fef08a');
    fillInt(ctx, cx - 24, by - 62, 2, 2, '#b45309');
    fillInt(ctx, cx + 22, by - 62, 2, 2, '#b45309');

    // Crisp integer-pixel "SUB-0" lettering centered inside plaque
    const plaqueText = 'SUB-0';
    const glyphStartX = cx - 18;
    const glyphStartY = by - 68;
    const textCol = cleared ? '#fef08a' : '#fde68a';
    for (let ci = 0; ci < plaqueText.length; ci++) {
      const ch = plaqueText[ci]!;
      const rows = SUB0_PLAQUE_GLYPHS[ch];
      if (!rows) continue;
      const gx0 = glyphStartX + ci * 8;
      for (let r = 0; r < rows.length; r++) {
        const line = rows[r]!;
        for (let c = 0; c < line.length; c++) {
          if (line[c] === '1') {
            fillInt(ctx, gx0 + c * 2, glyphStartY + r, 2, 1, textCol);
          }
        }
      }
    }

    // 6. Glowing Amber-Gold (left) & Violet Amethyst (right) Crystal Sconces on the stone piers
    const leftSx = cx - 32;
    const rightSx = cx + 32;
    const sconceY = by - 36;

    // Iron wall brackets
    for (const sx of [leftSx, rightSx]) {
      fillInt(ctx, sx - 5, sconceY + 4, 10, 4, '#1e293b');
      fillInt(ctx, sx - 4, sconceY + 5, 8, 2, '#92400e');
      fillInt(ctx, sx - 2, sconceY + 8, 4, 4, '#0f172a');
    }

    // Left sconce: glowing Amber-Gold resin crystal cluster
    fillInt(ctx, leftSx - 4, sconceY - 4, 8, 9, '#78350f');
    fillInt(ctx, leftSx - 3, sconceY - 6, 6, 10, '#f59e0b');
    fillInt(ctx, leftSx - 2, sconceY - 8, 4, 10, '#fde047');
    fillInt(ctx, leftSx - 1, sconceY - 7, 2, 5, '#fffbeb');
    fillInt(ctx, leftSx + 3, sconceY - 2, 2, 6, '#fbbf24');

    // Right sconce: glowing Violet Amethyst crystal cluster (harmonizes with gold when cleared!)
    fillInt(ctx, rightSx - 4, sconceY - 4, 8, 9, '#3b0764');
    fillInt(ctx, rightSx - 3, sconceY - 6, 6, 10, cleared ? '#a855f7' : '#7c3aed');
    fillInt(ctx, rightSx - 2, sconceY - 8, 4, 10, cleared ? '#e9d5ff' : '#c084fc');
    fillInt(ctx, rightSx - 1, sconceY - 7, 2, 5, '#faf5ff');
    fillInt(ctx, rightSx - 5, sconceY - 2, 2, 6, '#a855f7');

    // Stepped-pixel radiant halos for both crystal sconces + hover shimmer (ZERO shadowBlur!)
    ctx.save();
    try {
    ctx.globalCompositeOperation = 'lighter';
    drawSteppedPixelPool(
      ctx,
      leftSx,
      sconceY - 2,
      16,
      14,
      '#f59e0b',
      0.42 + pulse * 0.16 + (hovered ? 0.16 : 0)
    );
    drawSteppedPixelPool(
      ctx,
      rightSx,
      sconceY - 2,
      16,
      14,
      cleared ? '#c084fc' : '#9333ea',
      0.42 + (1 - pulse) * 0.16 + (hovered ? 0.16 : 0)
    );
    if (hovered) {
      drawSteppedPixelPool(ctx, cx, by - 42, 42, 34, cleared ? '#fde047' : '#c084fc', 0.24);
    }
    } finally {
      ctx.restore();
    }

    // Floating resonance crystal motes rising gently from the stairwell when cleared or hovered
    const moteCount = cleared ? 4 : 2;
    for (let m = 0; m < moteCount; m++) {
      const mp = ((t * 0.45 + m * 0.27) % 1 + 1) % 1;
      const mx = Math.round(cx - 12 + ((m * 9) % 24));
      const my = Math.round(by - 16 - mp * 36);
      fillInt(ctx, mx, my, 2, 2, m % 2 === 0 ? '#fde047' : '#e879f9');
    }
  } finally {
    ctx.restore();
  }
}

export function disposeSeasideSceneCaches(): void {
  disposeFoliageCache();
  disposeSteppedWaterCache();
  disposePixelcoreLightingResources();
  if (cachedSurfboardSprite) {
    cachedSurfboardSprite.width = 0;
    cachedSurfboardSprite.height = 0;
    cachedSurfboardSprite = null;
  }
  if (babySealSpriteCache.size > 0) {
    for (const canvas of babySealSpriteCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    babySealSpriteCache.clear();
  }
}
