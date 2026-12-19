/**
 * Cozy Stardew / Animal Crossing-style Pixel Flower Hybridization & Botanical Codex
 * for 《东东的小屋》 — 阳光花房·像素植物杂交与花束图鉴工坊.
 *
 * Persists greenhouse state in `localStorage` under `dongdong_flower_garden_v1`
 * and integrates directly with:
 *  - Unified Town Honey Coin wallet (`蜜罐币`) from `./townEconomy`
 *  - Pet Affection & Bonding XP progression from `./petBonding`
 */

import {
  addTownHoneyCoins,
  getTownHoneyCoins,
  type RarityTier,
} from './townEconomy';
import {
  getLevelGiftCoins,
  getPetLevelInfo,
  loadPetBondState,
  savePetBondState,
} from './petBonding';
import { giftFlowerBouquetToFriend } from './townGameplayLoop';
import type { FriendBondId } from './friendBonding';

// ---------------------------------------------------------------------------
// 1. Storage Key & Core Types
// ---------------------------------------------------------------------------

export const FLOWER_GARDEN_STORAGE_KEY = 'dongdong_flower_garden_v1';
export const FLOWER_POT_COUNT = 6;

/** 0 = 空盆, 1 = 花芽, 2 = 含苞, 3 = 盛放 */
export type FlowerStage = 0 | 1 | 2 | 3;

export type FlowerShapeVariant =
  | 'tulip'
  | 'daisy'
  | 'bluebell'
  | 'lily'
  | 'lotus'
  | 'lavender'
  | 'sunflower'
  | 'clover'
  | 'rose'
  | 'orchid'
  | 'rainbow'
  | 'crown';

export interface FlowerSpeciesDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly rarity: RarityTier;
  /** True for the 4 base seeds always purchasable in the seed drawer. */
  readonly isBaseSeed: boolean;
  /** Seed cost for base seeds (0–5 蜂蜜币), or replant cutting cost once a hybrid is discovered. */
  readonly seedCost: number;
  /** Honey Coin value when sold as a fresh bouquet. */
  readonly sellCoins: number;
  /** Affection XP awarded to the companion pet when gifted as a bouquet. */
  readonly petXp: number;
  readonly desc: string;
  readonly flavor: string;
  /** Friendly breeding recipe clue displayed in the Botanical Codex. */
  readonly recipeHint: string;
  readonly shape: FlowerShapeVariant;
  readonly petalColor: string;
  readonly petalAccent: string;
  readonly centerColor: string;
  readonly leafColor: string;
  readonly glowColor: string;
}

export interface FlowerPot {
  id: number;
  speciesId: string | null;
  stage: FlowerStage;
  lastWateredAt: number;
  sparkleTick: number;
}

export interface FlowerGardenState {
  pots: FlowerPot[];
  discovered: string[];
  bouquetsCrafted: number;
  harvested: Record<string, number>;
}

export interface HybridRecipeDef {
  readonly parentA: string;
  readonly parentB: string;
  readonly resultId: string;
  readonly note: string;
}

export interface CrossPollinationPreview {
  valid: boolean;
  isExactHybrid: boolean;
  resultSpecies: FlowerSpeciesDef | null;
  isAlreadyDiscovered: boolean;
  hintText: string;
}

export interface PlantFlowerResult {
  ok: boolean;
  reason?:
    | 'invalid_pot'
    | 'pot_occupied'
    | 'unknown_species'
    | 'species_locked'
    | 'insufficient_coins';
  state: FlowerGardenState;
  species?: FlowerSpeciesDef;
  costSpent: number;
  coinsLeft: number;
  isNewDiscovery: boolean;
  message: string;
}

export interface WaterPotResult {
  ok: boolean;
  reason?: 'invalid_pot' | 'pot_empty';
  state: FlowerGardenState;
  species?: FlowerSpeciesDef;
  prevStage: FlowerStage;
  nextStage: FlowerStage;
  justBloomed: boolean;
  refreshedSparkle: boolean;
  message: string;
}

export interface CrossPollinateResult {
  ok: boolean;
  reason?: 'invalid_pots' | 'same_pot' | 'parents_not_blooming' | 'no_result';
  state: FlowerGardenState;
  parentA?: FlowerSpeciesDef;
  parentB?: FlowerSpeciesDef;
  resultSpecies?: FlowerSpeciesDef;
  isExactHybrid: boolean;
  isNew: boolean;
  placedInPotIdx: number | null;
  placedInBasket: boolean;
  discoveryBonusCoins: number;
  coinsLeft: number;
  message: string;
}

export interface HarvestPotResult {
  ok: boolean;
  reason?: 'invalid_pot' | 'not_blooming' | 'unknown_species';
  mode: 'sell' | 'giftPet';
  state: FlowerGardenState;
  species?: FlowerSpeciesDef;
  coinsEarned: number;
  coinsTotal: number;
  petXpGained: number;
  petLeveledUp: boolean;
  petNewLevel: number;
  petLevelUpGiftCoins: number;
  petTitle: string;
  message: string;
}

export interface WaterAllPotsResult {
  readonly ok: boolean;
  readonly state: FlowerGardenState;
  readonly wateredCount: number;
  readonly newlyBloomedCount: number;
  readonly wateredPotIndices: number[];
  readonly message: string;
}

export interface HarvestAllBloomingResult {
  readonly ok: boolean;
  readonly state: FlowerGardenState;
  readonly harvestedCount: number;
  readonly totalCoins: number;
  readonly hybridCount: number;
  readonly coinsTotal: number;
  readonly harvestedPotIndices: number[];
  readonly message: string;
}

// ---------------------------------------------------------------------------
// 2. 12 Collectible Pixel Flowers (FLOWER_SPECIES)
// ---------------------------------------------------------------------------

export const FLOWER_SPECIES: readonly FlowerSpeciesDef[] = [
  // ---- Base Seeds (4, common, seedCost 0–5 蜂蜜币) ----
  {
    id: 'tulip_red',
    name: '绯红郁金香',
    emoji: '◆',
    rarity: 'common',
    isBaseSeed: true,
    seedCost: 0,
    sellCoins: 9,
    petXp: 14,
    desc: '花瓣饱满如丝绒的经典红郁金香，温室里最热情好养的入门花种。',
    flavor: '“晨露还没干透，它就已经朝着太阳昂起小脑袋啦。”',
    recipeHint: '基础花种 · 温室免费赠送球茎',
    shape: 'tulip',
    petalColor: '#e11d48',
    petalAccent: '#fda4af',
    centerColor: '#fde047',
    leafColor: '#22c55e',
    glowColor: '#fb7185',
  },
  {
    id: 'daisy_sun',
    name: '晨曦雏菊',
    emoji: '◆',
    rarity: 'common',
    isBaseSeed: true,
    seedCost: 2,
    sellCoins: 11,
    petXp: 16,
    desc: '洁白小花瓣围着暖金花蕊，散发着阳光晒过棉被般的柔和清香。',
    flavor: '“数一数花瓣：今天会是大晴天、超级晴天，还是超绝大晴天？”',
    recipeHint: '基础花种 · 2 蜂蜜币 即可直接播种',
    shape: 'daisy',
    petalColor: '#fef9c3',
    petalAccent: '#ffffff',
    centerColor: '#f59e0b',
    leafColor: '#4ade80',
    glowColor: '#fde047',
  },
  {
    id: 'bluebell',
    name: '蓝铃星花',
    emoji: '◆',
    rarity: 'common',
    isBaseSeed: true,
    seedCost: 4,
    sellCoins: 14,
    petXp: 20,
    desc: '微风拂过时会轻轻摇曳的铃铛小花，泛着晴空与山泉般的蔚蓝。',
    flavor: '“贴近花瓣仔细听，仿佛能听见森林风铃叮当响。”',
    recipeHint: '基础花种 · 4 蜂蜜币 即可直接播种',
    shape: 'bluebell',
    petalColor: '#3b82f6',
    petalAccent: '#93c5fd',
    centerColor: '#e0f2fe',
    leafColor: '#16a34a',
    glowColor: '#60a5fa',
  },
  {
    id: 'lily_moon',
    name: '月光百合',
    emoji: '◆',
    rarity: 'common',
    isBaseSeed: true,
    seedCost: 5,
    sellCoins: 16,
    petXp: 22,
    desc: '花姿清雅的霜白色六瓣百合，傍晚时花蕊会浮起淡淡银白微光。',
    flavor: '“把月光叠进花瓣里，夜里的花房也会变得温柔明亮。”',
    recipeHint: '基础花种 · 5 蜂蜜币 即可直接播种',
    shape: 'lily',
    petalColor: '#f8fafc',
    petalAccent: '#cbd5e1',
    centerColor: '#fde68a',
    leafColor: '#15803d',
    glowColor: '#e2e8f0',
  },

  // ---- Rare Hybrids (4, rare, sell 24–32 蜂蜜币) ----
  {
    id: 'sakura_lotus',
    name: '樱花雪莲',
    emoji: '◆',
    rarity: 'rare',
    isBaseSeed: false,
    seedCost: 10,
    sellCoins: 28,
    petXp: 36,
    desc: '层叠粉白花瓣如春樱遇雪，散发清甜微凉的樱花果香。',
    flavor: '“一朵花里同时藏着三月的绯樱与初冬的初雪。”',
    recipeHint: '杂交配方： 绯红郁金香 + 月光百合',
    shape: 'lotus',
    petalColor: '#f472b6',
    petalAccent: '#fce7f3',
    centerColor: '#fef08a',
    leafColor: '#34d399',
    glowColor: '#f9a8d4',
  },
  {
    id: 'star_lavender',
    name: '星空薰衣草',
    emoji: '◆',
    rarity: 'rare',
    isBaseSeed: false,
    seedCost: 10,
    sellCoins: 26,
    petXp: 34,
    desc: '紫罗兰花穗间点缀着细碎蓝星斑，插在床头能让好梦甜上加甜。',
    flavor: '“轻轻一摇就会落下一捧淡紫色的星尘香气。”',
    recipeHint: '杂交配方： 绯红郁金香 + 蓝铃星花',
    shape: 'lavender',
    petalColor: '#a855f7',
    petalAccent: '#ddd6fe',
    centerColor: '#fef08a',
    leafColor: '#4ade80',
    glowColor: '#c084fc',
  },
  {
    id: 'amber_sunflower',
    name: '琥珀向日葵',
    emoji: '◆',
    rarity: 'rare',
    isBaseSeed: false,
    seedCost: 9,
    sellCoins: 24,
    petXp: 32,
    desc: '蜜糖橙与熔金交织的太阳花盘，像把整个下午三点的暖阳捧在手里。',
    flavor: '“萌宠最喜欢凑过来嗅它身上焦糖蜂蜜般的暖香味！”',
    recipeHint: '杂交配方： 晨曦雏菊 + 绯红郁金香',
    shape: 'sunflower',
    petalColor: '#f97316',
    petalAccent: '#facc15',
    centerColor: '#78350f',
    leafColor: '#22c55e',
    glowColor: '#fb923c',
  },
  {
    id: 'mint_clover',
    name: '翡翠四叶草',
    emoji: '◆',
    rarity: 'rare',
    isBaseSeed: false,
    seedCost: 11,
    sellCoins: 32,
    petXp: 40,
    desc: '通透如薄荷冰晶的罕见四叶幸运草，叶尖凝着一颗永不滑落的露珠。',
    flavor: '“找到第四片叶子的人，今天连扭蛋都会欧气爆棚！”',
    recipeHint: '杂交配方： 晨曦雏菊 + 蓝铃星花',
    shape: 'clover',
    petalColor: '#10b981',
    petalAccent: '#a7f3d0',
    centerColor: '#ecfdf5',
    leafColor: '#059669',
    glowColor: '#34d399',
  },

  // ---- Epic Hybrids (2, epic, sell 55–68 蜂蜜币) ----
  {
    id: 'night_rose',
    name: '暗夜星玫瑰',
    emoji: '◆',
    rarity: 'epic',
    isBaseSeed: false,
    seedCost: 22,
    sellCoins: 60,
    petXp: 68,
    desc: '绯紫天鹅绒花瓣边缘缀满银河亮粉，只由珍稀樱莲与星薰衣草共育而成。',
    flavor: '“在温室玻璃顶的暮光下，它像一颗盛放的深邃星云。”',
    recipeHint: '高阶杂交： 樱花雪莲 + 星空薰衣草',
    shape: 'rose',
    petalColor: '#9f1239',
    petalAccent: '#c084fc',
    centerColor: '#fde047',
    leafColor: '#047857',
    glowColor: '#e879f9',
  },
  {
    id: 'crystal_orchid',
    name: '晶辉水晶兰',
    emoji: '◆',
    rarity: 'epic',
    isBaseSeed: false,
    seedCost: 24,
    sellCoins: 66,
    petXp: 75,
    desc: '半透明冰蓝兰瓣折射出棱镜般的水光，宛若山谷精灵遗落的琉璃羽。',
    flavor: '“清澈得仿佛能看见花茎里流淌的晨曦泉水。”',
    recipeHint: '高阶杂交： 翡翠四叶草 + 蓝铃星花（或 月光百合）',
    shape: 'orchid',
    petalColor: '#06b6d4',
    petalAccent: '#cffafe',
    centerColor: '#38bdf8',
    leafColor: '#0d9488',
    glowColor: '#22d3ee',
  },

  // ---- Legendary Hybrids (2, legendary, sell 110–140 蜂蜜币) ----
  {
    id: 'rainbow_glass',
    name: '彩虹琉璃花',
    emoji: '◆',
    rarity: 'legendary',
    isBaseSeed: false,
    seedCost: 42,
    sellCoins: 120,
    petXp: 125,
    desc: '七色流光在晶莹像素花瓣间自然流转，是花房育种师梦寐以求的传世奇迹。',
    flavor: '“阳光穿过它的那一刻，整座小镇的屋檐都映出了彩虹！”',
    recipeHint: '传说杂交： 暗夜星玫瑰 + 晶辉水晶兰',
    shape: 'rainbow',
    petalColor: '#ec4899',
    petalAccent: '#38bdf8',
    centerColor: '#fde047',
    leafColor: '#10b981',
    glowColor: '#f472b6',
  },
  {
    id: 'celestial_crown',
    name: '星穹黄金花',
    emoji: '◆',
    rarity: 'legendary',
    isBaseSeed: false,
    seedCost: 48,
    sellCoins: 140,
    petXp: 150,
    desc: '冠冕造型的纯金星芒圣花，每片花瓣都凝结着太阳与银河的双重祝福。',
    flavor: '“传说只有最温柔的园丁，才能让星穹黄金花在窗台绽放。”',
    recipeHint: '传说杂交： 琥珀向日葵 + 彩虹琉璃花（或任意两种史诗/传说花卉）',
    shape: 'crown',
    petalColor: '#f59e0b',
    petalAccent: '#fef08a',
    centerColor: '#ffffff',
    leafColor: '#16a34a',
    glowColor: '#fbbf24',
  },
] as const;

export const FLOWER_SPECIES_MAP: Readonly<Record<string, FlowerSpeciesDef>> =
  Object.fromEntries(FLOWER_SPECIES.map((s) => [s.id, s]));

export function getFlowerSpeciesById(
  speciesId: string | null | undefined
): FlowerSpeciesDef | undefined {
  if (!speciesId) return undefined;
  return FLOWER_SPECIES_MAP[speciesId];
}

// ---------------------------------------------------------------------------
// 3. Hybrid Breeding Recipes & Resolution
// ---------------------------------------------------------------------------

export const FLOWER_RECIPES: readonly HybridRecipeDef[] = [
  // Rare Hybrids (4)
  {
    parentA: 'tulip_red',
    parentB: 'lily_moon',
    resultId: 'sakura_lotus',
    note: '绯红与月白交融，育出樱花雪莲',
  },
  {
    parentA: 'tulip_red',
    parentB: 'bluebell',
    resultId: 'star_lavender',
    note: '炽红与蔚蓝相映，育出星空薰衣草',
  },
  {
    parentA: 'daisy_sun',
    parentB: 'tulip_red',
    resultId: 'amber_sunflower',
    note: '晨曦与绯红共鸣，育出琥珀向日葵',
  },
  {
    parentA: 'daisy_sun',
    parentB: 'bluebell',
    resultId: 'mint_clover',
    note: '阳光与泉蓝调和，育出翡翠四叶草',
  },
  // Epic Hybrids (2)
  {
    parentA: 'sakura_lotus',
    parentB: 'star_lavender',
    resultId: 'night_rose',
    note: '樱雪与星薰衣草凝结为暗夜星玫瑰',
  },
  {
    parentA: 'mint_clover',
    parentB: 'bluebell',
    resultId: 'crystal_orchid',
    note: '翡翠幸运叶与蓝铃化作晶辉水晶兰',
  },
  {
    parentA: 'mint_clover',
    parentB: 'lily_moon',
    resultId: 'crystal_orchid',
    note: '翡翠幸运叶与月光百合凝成晶辉水晶兰',
  },
  // Legendary Hybrids (2)
  {
    parentA: 'night_rose',
    parentB: 'crystal_orchid',
    resultId: 'rainbow_glass',
    note: '双史诗花魂融合，绽放传说彩虹琉璃花！',
  },
  {
    parentA: 'amber_sunflower',
    parentB: 'rainbow_glass',
    resultId: 'celestial_crown',
    note: '琥珀暖阳与彩虹琉璃共铸星穹黄金花！',
  },
] as const;

function matchesPair(
  a: string,
  b: string,
  expectedA: string,
  expectedB: string
): boolean {
  return (
    (a === expectedA && b === expectedB) || (a === expectedB && b === expectedA)
  );
}

function isHighTierFlower(species: FlowerSpeciesDef | undefined): boolean {
  return species?.rarity === 'epic' || species?.rarity === 'legendary';
}

/**
 * Resolves the breeding outcome between two blooming species IDs.
 * - Matches all explicit Rare / Epic / Legendary recipes deterministically.
 * - Also honors the rule: any two Epic/Legendary flowers (other than
 *   `night_rose + crystal_orchid` which produces `rainbow_glass`) yield `celestial_crown`.
 * - For non-recipe combinations, falls back to natural pollination (a vigorous sprout
 *   inheriting the rarer parent so experimentation always feels rewarding).
 */
export function resolveCrossPollination(
  speciesAId: string,
  speciesBId: string
): { species: FlowerSpeciesDef | null; isExactHybrid: boolean; note: string } {
  const spA = getFlowerSpeciesById(speciesAId);
  const spB = getFlowerSpeciesById(speciesBId);
  if (!spA || !spB) {
    return { species: null, isExactHybrid: false, note: '请选择两株盛放花卉' };
  }

  // 1. Check exact defined recipes first (ensures night_rose + crystal_orchid -> rainbow_glass)
  for (const recipe of FLOWER_RECIPES) {
    if (matchesPair(speciesAId, speciesBId, recipe.parentA, recipe.parentB)) {
      const target = getFlowerSpeciesById(recipe.resultId) ?? null;
      return {
        species: target,
        isExactHybrid: true,
        note: recipe.note,
      };
    }
  }

  // 2. Any two epic / legendary flowers -> Celestial Crown
  if (isHighTierFlower(spA) && isHighTierFlower(spB)) {
    const crown = getFlowerSpeciesById('celestial_crown') ?? null;
    return {
      species: crown,
      isExactHybrid: true,
      note: '双高阶花灵产生星穹共鸣，诞生传说·星穹黄金花！',
    };
  }

  // 3. Natural pollination fallback: inherit higher rarity / higher value parent
  const rarityRank: Record<RarityTier, number> = {
    common: 1,
    rare: 2,
    epic: 3,
    legendary: 4,
  };
  const chosen =
    rarityRank[spA.rarity] >= rarityRank[spB.rarity]
      ? spA.sellCoins >= spB.sellCoins
        ? spA
        : spB
      : spB;

  return {
    species: chosen,
    isExactHybrid: false,
    note: `自然授粉组合：将培育出「${chosen.name}」健壮花芽（参考图鉴可解锁新杂交品种）`,
  };
}

export function previewCrossPollination(
  speciesAId: string | null,
  speciesBId: string | null,
  discovered: readonly string[]
): CrossPollinationPreview {
  if (!speciesAId || !speciesBId) {
    return {
      valid: false,
      isExactHybrid: false,
      resultSpecies: null,
      isAlreadyDiscovered: false,
      hintText: '请先在花架上挑选两盆「已盛放」的花卉作为亲本',
    };
  }

  const resolved = resolveCrossPollination(speciesAId, speciesBId);
  if (!resolved.species) {
    return {
      valid: false,
      isExactHybrid: false,
      resultSpecies: null,
      isAlreadyDiscovered: false,
      hintText: '无法识别亲本花卉',
    };
  }

  const isAlreadyDiscovered = discovered.includes(resolved.species.id);
  const hintText = resolved.isExactHybrid
    ? isAlreadyDiscovered
      ? `已知杂交配方：✦ ${resolved.species.name}`
      : '检测到隐藏杂交共鸣！立即授粉解锁全新稀有花卉！'
    : resolved.note;

  return {
    valid: true,
    isExactHybrid: resolved.isExactHybrid,
    resultSpecies: resolved.species,
    isAlreadyDiscovered,
    hintText,
  };
}

// ---------------------------------------------------------------------------
// 4. Persistence & Sanitization
// ---------------------------------------------------------------------------

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function sanitizeStage(value: unknown): FlowerStage {
  if (value === 0 || value === 1 || value === 2 || value === 3) return value;
  return 0;
}

function createEmptyPot(id: number): FlowerPot {
  return {
    id,
    speciesId: null,
    stage: 0,
    lastWateredAt: 0,
    sparkleTick: 0,
  };
}

/**
 * Default cozy greenhouse starts with 2 blooming starter flowers
 * (`tulip_red` + `daisy_sun`) so the shelf feels immediately alive and ready
 * for a first cross-pollination (`amber_sunflower`) right away!
 */
export function createDefaultFlowerGardenState(): FlowerGardenState {
  const now = Date.now();
  const pots: FlowerPot[] = [
    {
      id: 0,
      speciesId: 'tulip_red',
      stage: 3,
      lastWateredAt: now,
      sparkleTick: 1,
    },
    {
      id: 1,
      speciesId: 'daisy_sun',
      stage: 3,
      lastWateredAt: now,
      sparkleTick: 1,
    },
    createEmptyPot(2),
    createEmptyPot(3),
    createEmptyPot(4),
    createEmptyPot(5),
  ];

  return {
    pots,
    discovered: ['tulip_red', 'daisy_sun'],
    bouquetsCrafted: 0,
    harvested: {},
  };
}

function sanitizeGardenState(raw: unknown): FlowerGardenState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultFlowerGardenState();
  }
  const obj = raw as Record<string, unknown>;

  const pots: FlowerPot[] = [];
  const rawPots = Array.isArray(obj.pots) ? obj.pots : [];
  for (let i = 0; i < FLOWER_POT_COUNT; i++) {
    const entry = rawPots[i];
    if (entry && typeof entry === 'object') {
      const p = entry as Record<string, unknown>;
      const speciesId =
        typeof p.speciesId === 'string' && FLOWER_SPECIES_MAP[p.speciesId]
          ? p.speciesId
          : null;
      const stage = speciesId
        ? sanitizeStage(p.stage === 0 ? 1 : p.stage)
        : 0;
      pots.push({
        id: i,
        speciesId,
        stage,
        lastWateredAt: toSafeNonNegInt(p.lastWateredAt, 0),
        sparkleTick: toSafeNonNegInt(p.sparkleTick, 0),
      });
    } else {
      pots.push(createEmptyPot(i));
    }
  }

  const discoveredSet = new Set<string>();
  if (Array.isArray(obj.discovered)) {
    for (const id of obj.discovered) {
      if (typeof id === 'string' && FLOWER_SPECIES_MAP[id]) {
        discoveredSet.add(id);
      }
    }
  }
  // Ensure any flower currently growing in pots is also in discovered
  for (const pot of pots) {
    if (pot.speciesId && FLOWER_SPECIES_MAP[pot.speciesId]) {
      discoveredSet.add(pot.speciesId);
    }
  }

  const harvested: Record<string, number> = {};
  if (obj.harvested && typeof obj.harvested === 'object' && !Array.isArray(obj.harvested)) {
    for (const [k, v] of Object.entries(obj.harvested as Record<string, unknown>)) {
      if (!FLOWER_SPECIES_MAP[k]) continue;
      const count = toSafeNonNegInt(v, 0);
      if (count > 0) {
        harvested[k] = count;
        discoveredSet.add(k);
      }
    }
  }

  return {
    pots,
    discovered: Array.from(discoveredSet),
    bouquetsCrafted: toSafeNonNegInt(obj.bouquetsCrafted, 0),
    harvested,
  };
}

export function loadFlowerGarden(): FlowerGardenState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultFlowerGardenState();
    }
    const raw = window.localStorage.getItem(FLOWER_GARDEN_STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultFlowerGardenState();
      saveFlowerGarden(initial);
      return initial;
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeGardenState(parsed);
  } catch {
    return createDefaultFlowerGardenState();
  }
}

export function saveFlowerGarden(state: FlowerGardenState): FlowerGardenState {
  const sanitized = sanitizeGardenState(state);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        FLOWER_GARDEN_STORAGE_KEY,
        JSON.stringify(sanitized)
      );
    }
  } catch {
    // Gracefully ignore quota or private-mode errors
  }
  return sanitized;
}

// ---------------------------------------------------------------------------
// 5. Greenhouse Actions
// ---------------------------------------------------------------------------

/**
 * Plants a base seed (or an already-discovered hybrid cutting) into an empty pot.
 * Deducts seedCost via `addTownHoneyCoins` when > 0, sets pot to `stage: 1`.
 */
export function plantFlowerInPot(
  potIdx: number,
  speciesId: string
): PlantFlowerResult {
  const state = loadFlowerGarden();
  const currentCoins = getTownHoneyCoins();

  if (potIdx < 0 || potIdx >= FLOWER_POT_COUNT) {
    return {
      ok: false,
      reason: 'invalid_pot',
      state,
      costSpent: 0,
      coinsLeft: currentCoins,
      isNewDiscovery: false,
      message: '花盆编号无效。',
    };
  }

  const pot = state.pots[potIdx];
  if (pot.speciesId !== null || pot.stage !== 0) {
    return {
      ok: false,
      reason: 'pot_occupied',
      state,
      costSpent: 0,
      coinsLeft: currentCoins,
      isNewDiscovery: false,
      message: '这个陶盆里已经有小花在生长啦！',
    };
  }

  const species = getFlowerSpeciesById(speciesId);
  if (!species) {
    return {
      ok: false,
      reason: 'unknown_species',
      state,
      costSpent: 0,
      coinsLeft: currentCoins,
      isNewDiscovery: false,
      message: '未找到对应的花种。',
    };
  }

  if (!species.isBaseSeed && !state.discovered.includes(species.id)) {
    return {
      ok: false,
      reason: 'species_locked',
      state,
      species,
      costSpent: 0,
      coinsLeft: currentCoins,
      isNewDiscovery: false,
      message: `「${species.name}」需要先通过花粉杂交发现后才可扦插复种哦！`,
    };
  }

  if (species.seedCost > 0 && currentCoins < species.seedCost) {
    return {
      ok: false,
      reason: 'insufficient_coins',
      state,
      species,
      costSpent: 0,
      coinsLeft: currentCoins,
      isNewDiscovery: false,
      message: `蜜罐币不足（需要 ${species.seedCost} 蜂蜜币），先收获盛放花束赚点零花钱吧！`,
    };
  }

  const coinsLeft =
    species.seedCost > 0
      ? addTownHoneyCoins(-species.seedCost)
      : currentCoins;

  const isNewDiscovery = !state.discovered.includes(species.id);
  const nextDiscovered = isNewDiscovery
    ? [...state.discovered, species.id]
    : state.discovered;

  const nextPots = state.pots.map((p, idx) =>
    idx === potIdx
      ? {
          id: idx,
          speciesId: species.id,
          stage: 1 as FlowerStage,
          lastWateredAt: Date.now(),
          sparkleTick: p.sparkleTick + 1,
        }
      : p
  );

  const nextState = saveFlowerGarden({
    ...state,
    pots: nextPots,
    discovered: nextDiscovered,
  });

  return {
    ok: true,
    state: nextState,
    species,
    costSpent: species.seedCost,
    coinsLeft,
    isNewDiscovery,
    message: isNewDiscovery
      ? `在 ${potIdx + 1} 号盆播下新图鉴「${species.name}」花芽！记得浇水促花哦～`
      : `在 ${potIdx + 1} 号盆种下了「${species.name}」花芽！`,
  };
}

function isPotWaterableForGrowth(pot: FlowerPot): boolean {
  return (
    pot.speciesId !== null &&
    getFlowerSpeciesById(pot.speciesId) !== undefined &&
    pot.stage > 0 &&
    pot.stage < 3
  );
}

function advancePotWaterStep(
  pot: FlowerPot,
  now: number
): {
  nextPot: FlowerPot;
  prevStage: FlowerStage;
  nextStage: FlowerStage;
  justBloomed: boolean;
  refreshedSparkle: boolean;
} {
  const prevStage = pot.stage;
  const refreshedSparkle = prevStage === 3;
  const nextStage: FlowerStage =
    prevStage < 3 ? ((prevStage + 1) as FlowerStage) : 3;
  const justBloomed = prevStage < 3 && nextStage === 3;

  return {
    nextPot: {
      ...pot,
      stage: nextStage,
      lastWateredAt: now,
      sparkleTick: pot.sparkleTick + 1,
    },
    prevStage,
    nextStage,
    justBloomed,
    refreshedSparkle,
  };
}

/**
 * Waters a planted pot: advances stage by +1 up to `3` (盛放!).
 * Watering an already-blooming pot refreshes its dewy sparkle counter.
 */
export function waterFlowerPot(potIdx: number): WaterPotResult {
  const state = loadFlowerGarden();

  if (potIdx < 0 || potIdx >= FLOWER_POT_COUNT) {
    return {
      ok: false,
      reason: 'invalid_pot',
      state,
      prevStage: 0,
      nextStage: 0,
      justBloomed: false,
      refreshedSparkle: false,
      message: '花盆编号无效。',
    };
  }

  const pot = state.pots[potIdx];
  const species = getFlowerSpeciesById(pot.speciesId);
  if (!pot.speciesId || !species || pot.stage === 0) {
    return {
      ok: false,
      reason: 'pot_empty',
      state,
      prevStage: 0,
      nextStage: 0,
      justBloomed: false,
      refreshedSparkle: false,
      message: '空花盆需要先播下种子才能浇水哦！',
    };
  }

  const step = advancePotWaterStep(pot, Date.now());

  const nextPots = state.pots.map((p, idx) =>
    idx === potIdx ? step.nextPot : p
  );

  const nextState = saveFlowerGarden({
    ...state,
    pots: nextPots,
  });

  const message = step.justBloomed
    ? `哇！${potIdx + 1} 号盆的「${species.name}」绚丽盛放啦！可以杂交或扎花束！`
    : step.refreshedSparkle
      ? `给盛放的「${species.name}」喷上了清凉晨雾，花瓣更加闪耀啦！`
      : `细心浇水后，「${species.name}」已长成饱满含苞状态！`;

  return {
    ok: true,
    state: nextState,
    species,
    prevStage: step.prevStage,
    nextStage: step.nextStage,
    justBloomed: step.justBloomed,
    refreshedSparkle: step.refreshedSparkle,
    message,
  };
}

/**
 * Batch-waters every planted pot currently eligible for growth watering (`stage` 1 or 2).
 * Reuses the exact stage-advance & storage logic as `waterFlowerPot`.
 */
export function waterAllFlowerPots(): WaterAllPotsResult {
  const state = loadFlowerGarden();
  const now = Date.now();
  let wateredCount = 0;
  let newlyBloomedCount = 0;
  const wateredPotIndices: number[] = [];

  const nextPots = state.pots.map((pot, idx) => {
    if (!isPotWaterableForGrowth(pot)) return pot;
    const step = advancePotWaterStep(pot, now);
    wateredCount += 1;
    if (step.justBloomed) {
      newlyBloomedCount += 1;
    }
    wateredPotIndices.push(idx);
    return step.nextPot;
  });

  if (wateredCount === 0) {
    return {
      ok: false,
      state,
      wateredCount: 0,
      newlyBloomedCount: 0,
      wateredPotIndices: [],
      message: '当前没有需要浇水催花的幼苗或花苞哦！',
    };
  }

  const nextState = saveFlowerGarden({
    ...state,
    pots: nextPots,
  });

  const message =
    newlyBloomedCount > 0
      ? `已为 ${wateredCount} 盆花卉一键浇水，其中 ${newlyBloomedCount} 盆绚丽盛放！`
      : `已为 ${wateredCount} 盆花卉一键浇水，花芽都在茁壮成长！`;

  return {
    ok: true,
    state: nextState,
    wateredCount,
    newlyBloomedCount,
    wateredPotIndices,
    message,
  };
}

/**
 * Cross-pollinates two blooming pots (`stage === 3`).
 * Places the resulting hybrid sprout into `targetEmptyPotIdx` (or first empty pot),
 * or directly into the flower basket (`harvested`) if all 6 pots are full!
 */
export function crossPollinatePots(
  potAIdx: number,
  potBIdx: number,
  targetEmptyPotIdx?: number
): CrossPollinateResult {
  const state = loadFlowerGarden();
  const coinsNow = getTownHoneyCoins();

  if (
    potAIdx < 0 ||
    potAIdx >= FLOWER_POT_COUNT ||
    potBIdx < 0 ||
    potBIdx >= FLOWER_POT_COUNT
  ) {
    return {
      ok: false,
      reason: 'invalid_pots',
      state,
      isExactHybrid: false,
      isNew: false,
      placedInPotIdx: null,
      placedInBasket: false,
      discoveryBonusCoins: 0,
      coinsLeft: coinsNow,
      message: '请选择有效的两个花盆进行花粉杂交。',
    };
  }

  if (potAIdx === potBIdx) {
    return {
      ok: false,
      reason: 'same_pot',
      state,
      isExactHybrid: false,
      isNew: false,
      placedInPotIdx: null,
      placedInBasket: false,
      discoveryBonusCoins: 0,
      coinsLeft: coinsNow,
      message: '需要挑选两盆不同的盛放花卉才能杂交哦！',
    };
  }

  const potA = state.pots[potAIdx];
  const potB = state.pots[potBIdx];
  const parentA = getFlowerSpeciesById(potA.speciesId);
  const parentB = getFlowerSpeciesById(potB.speciesId);

  if (!parentA || !parentB || potA.stage !== 3 || potB.stage !== 3) {
    return {
      ok: false,
      reason: 'parents_not_blooming',
      state,
      parentA,
      parentB,
      isExactHybrid: false,
      isNew: false,
      placedInPotIdx: null,
      placedInBasket: false,
      discoveryBonusCoins: 0,
      coinsLeft: coinsNow,
      message: '只有处于「盛放」阶段的花卉才能采集花粉杂交！先浇水催花吧～',
    };
  }

  const resolved = resolveCrossPollination(parentA.id, parentB.id);
  const resultSpecies = resolved.species;
  if (!resultSpecies) {
    return {
      ok: false,
      reason: 'no_result',
      state,
      parentA,
      parentB,
      isExactHybrid: false,
      isNew: false,
      placedInPotIdx: null,
      placedInBasket: false,
      discoveryBonusCoins: 0,
      coinsLeft: coinsNow,
      message: '花粉未能结合，换一对花卉再试试吧！',
    };
  }

  const isNew = !state.discovered.includes(resultSpecies.id);
  const nextDiscovered = isNew
    ? [...state.discovered, resultSpecies.id]
    : state.discovered;

  // Determine target empty pot (prefer explicit target if valid & empty)
  let chosenEmptyIdx: number | null = null;
  if (
    typeof targetEmptyPotIdx === 'number' &&
    targetEmptyPotIdx >= 0 &&
    targetEmptyPotIdx < FLOWER_POT_COUNT &&
    state.pots[targetEmptyPotIdx].speciesId === null &&
    state.pots[targetEmptyPotIdx].stage === 0
  ) {
    chosenEmptyIdx = targetEmptyPotIdx;
  } else {
    const firstEmpty = state.pots.findIndex(
      (p) => p.speciesId === null && p.stage === 0
    );
    if (firstEmpty !== -1) {
      chosenEmptyIdx = firstEmpty;
    }
  }

  const nextPots = state.pots.map((p, idx) => {
    if (idx === potAIdx || idx === potBIdx) {
      return { ...p, sparkleTick: p.sparkleTick + 1 };
    }
    if (chosenEmptyIdx !== null && idx === chosenEmptyIdx) {
      return {
        id: idx,
        speciesId: resultSpecies.id,
        stage: 1 as FlowerStage,
        lastWateredAt: Date.now(),
        sparkleTick: p.sparkleTick + 1,
      };
    }
    return p;
  });

  const placedInBasket = chosenEmptyIdx === null;
  const nextHarvested = placedInBasket
    ? {
        ...state.harvested,
        [resultSpecies.id]: (state.harvested[resultSpecies.id] ?? 0) + 1,
      }
    : state.harvested;

  // Award a gentle first-discovery botanical journal reward!
  const discoveryBonusMap: Record<RarityTier, number> = {
    common: 5,
    rare: 10,
    epic: 20,
    legendary: 35,
  };
  const discoveryBonusCoins = isNew ? discoveryBonusMap[resultSpecies.rarity] : 0;
  const coinsLeft =
    discoveryBonusCoins > 0 ? addTownHoneyCoins(discoveryBonusCoins) : coinsNow;

  const nextState = saveFlowerGarden({
    ...state,
    pots: nextPots,
    discovered: nextDiscovered,
    harvested: nextHarvested,
  });

  const locationMsg =
    chosenEmptyIdx !== null
      ? `已在 ${chosenEmptyIdx + 1} 号空盆种下花芽！`
      : '花架已满，已珍藏进你的花篮并点亮图鉴！';
  const bonusMsg =
    discoveryBonusCoins > 0 ? `（新图鉴奖励 +${discoveryBonusCoins} 蜂蜜币）` : '';

  return {
    ok: true,
    state: nextState,
    parentA,
    parentB,
    resultSpecies,
    isExactHybrid: resolved.isExactHybrid,
    isNew,
    placedInPotIdx: chosenEmptyIdx,
    placedInBasket,
    discoveryBonusCoins,
    coinsLeft,
    message: isNew
      ? `杂交奇迹！首次育出「${resultSpecies.name}」！${locationMsg}${bonusMsg}`
      : `花粉杂交成功！获得「${resultSpecies.name}」，${locationMsg}`,
  };
}

/**
 * Harvests a blooming pot (`stage === 3`):
 * - `'sell'`: crafts a fresh bouquet and sells it for full Honey Coins (`species.sellCoins`).
 * - `'giftPet'`: gifts the bouquet to your pet for bonus affection XP (using `loadPetBondState` /
 *   `savePetBondState`, including celebratory level-up gift coins) plus `Math.floor(sellCoins * 0.4)`
 *   thank-you Honey Coins!
 */
export function harvestFlowerPot(
  potIdx: number,
  mode: 'sell' | 'giftPet'
): HarvestPotResult {
  const state = loadFlowerGarden();
  const currentCoins = getTownHoneyCoins();

  if (potIdx < 0 || potIdx >= FLOWER_POT_COUNT) {
    return {
      ok: false,
      reason: 'invalid_pot',
      mode,
      state,
      coinsEarned: 0,
      coinsTotal: currentCoins,
      petXpGained: 0,
      petLeveledUp: false,
      petNewLevel: loadPetBondState().level,
      petLevelUpGiftCoins: 0,
      petTitle: getPetLevelInfo(loadPetBondState().xp).title,
      message: '花盆编号无效。',
    };
  }

  const pot = state.pots[potIdx];
  const species = getFlowerSpeciesById(pot.speciesId);

  if (!species) {
    return {
      ok: false,
      reason: 'unknown_species',
      mode,
      state,
      coinsEarned: 0,
      coinsTotal: currentCoins,
      petXpGained: 0,
      petLeveledUp: false,
      petNewLevel: loadPetBondState().level,
      petLevelUpGiftCoins: 0,
      petTitle: getPetLevelInfo(loadPetBondState().xp).title,
      message: '这个花盆目前是空的。',
    };
  }

  if (pot.stage !== 3) {
    return {
      ok: false,
      reason: 'not_blooming',
      mode,
      state,
      species,
      coinsEarned: 0,
      coinsTotal: currentCoins,
      petXpGained: 0,
      petLeveledUp: false,
      petNewLevel: loadPetBondState().level,
      petLevelUpGiftCoins: 0,
      petTitle: getPetLevelInfo(loadPetBondState().xp).title,
      message: `「${species.name}」还在生长中，浇水至盛放后再收获吧！`,
    };
  }

  const nextPots = state.pots.map((p, idx) =>
    idx === potIdx ? createEmptyPot(idx) : p
  );

  const nextDiscovered = state.discovered.includes(species.id)
    ? state.discovered
    : [...state.discovered, species.id];

  const nextState = saveFlowerGarden({
    pots: nextPots,
    discovered: nextDiscovered,
    bouquetsCrafted: state.bouquetsCrafted + 1,
    harvested: {
      ...state.harvested,
      [species.id]: (state.harvested[species.id] ?? 0) + 1,
    },
  });

  if (mode === 'sell') {
    const coinsEarned = species.sellCoins;
    const coinsTotal = addTownHoneyCoins(coinsEarned);
    const petState = loadPetBondState();
    return {
      ok: true,
      mode: 'sell',
      state: nextState,
      species,
      coinsEarned,
      coinsTotal,
      petXpGained: 0,
      petLeveledUp: false,
      petNewLevel: petState.level,
      petLevelUpGiftCoins: 0,
      petTitle: getPetLevelInfo(petState.xp).title,
      message: `精心扎好「${species.name}」花束售出，赚得 +${coinsEarned} 蜂蜜币！`,
    };
  }

  // mode === 'giftPet'
  const petThankCoins = Math.max(2, Math.floor(species.sellCoins * 0.4));
  addTownHoneyCoins(petThankCoins);

  const petBefore = loadPetBondState();
  const beforeInfo = getPetLevelInfo(petBefore.xp);
  const nextPetXp = petBefore.xp + species.petXp;
  const afterInfo = getPetLevelInfo(nextPetXp);
  const petLeveledUp = afterInfo.level > beforeInfo.level;

  let petLevelUpGiftCoins = 0;
  if (petLeveledUp) {
    for (let lv = beforeInfo.level + 1; lv <= afterInfo.level; lv++) {
      petLevelUpGiftCoins += getLevelGiftCoins(lv);
    }
    if (petLevelUpGiftCoins > 0) {
      addTownHoneyCoins(petLevelUpGiftCoins);
    }
  }

  savePetBondState({
    ...petBefore,
    xp: nextPetXp,
    level: afterInfo.level,
    playsCount: petBefore.playsCount + 1,
    mood: 'ecstatic',
  });

  const coinsTotal = getTownHoneyCoins();
  const totalCoinsEarned = petThankCoins + petLevelUpGiftCoins;

  return {
    ok: true,
    mode: 'giftPet',
    state: nextState,
    species,
    coinsEarned: totalCoinsEarned,
    coinsTotal,
    petXpGained: species.petXp,
    petLeveledUp,
    petNewLevel: afterInfo.level,
    petLevelUpGiftCoins,
    petTitle: afterInfo.title,
    message: petLeveledUp
      ? `萌宠收到「${species.name}」花束开心转圈！好感 +${species.petXp} XP，升至 Lv.${afterInfo.level}「${afterInfo.title}」！（附赠 +${totalCoinsEarned} 蜂蜜币）`
      : `萌宠嗅着「${species.name}」花束蹭了蹭你！好感 +${species.petXp} XP，并叼回 +${petThankCoins} 蜂蜜币！`,
  };
}

export interface HarvestFlowerForFriendResult {
  readonly ok: boolean;
  readonly state: FlowerGardenState;
  readonly species?: FlowerSpeciesDef;
  readonly friendName: string;
  readonly isFavorite: boolean;
  readonly xpGained: number;
  readonly message: string;
}

/**
 * Harvests a blooming pot (`stage === 3`) and gifts the bouquet directly to one of the 7 core friends
 * for massive Bond XP (×1.6 if matching the friend's favorite flower) + custom floral reply!
 */
export function harvestFlowerPotForFriend(
  potIdx: number,
  friendId: FriendBondId
): HarvestFlowerForFriendResult {
  const state = loadFlowerGarden();
  if (potIdx < 0 || potIdx >= FLOWER_POT_COUNT) {
    return { ok: false, state, friendName: '', isFavorite: false, xpGained: 0, message: '花盆编号无效。' };
  }
  const pot = state.pots[potIdx];
  const species = getFlowerSpeciesById(pot.speciesId);
  if (!species || pot.stage !== 3) {
    return {
      ok: false,
      state,
      species,
      friendName: '',
      isFavorite: false,
      xpGained: 0,
      message: '请等花卉盛放后再扎束赠予亲友哦！',
    };
  }

  const nextPots = state.pots.map((p, idx) =>
    idx === potIdx ? createEmptyPot(idx) : p
  );
  const nextDiscovered = state.discovered.includes(species.id)
    ? state.discovered
    : [...state.discovered, species.id];

  const nextState = saveFlowerGarden({
    pots: nextPots,
    discovered: nextDiscovered,
    bouquetsCrafted: state.bouquetsCrafted + 1,
    harvested: {
      ...state.harvested,
      [species.id]: (state.harvested[species.id] ?? 0) + 1,
    },
  });

  const giftRes = giftFlowerBouquetToFriend(friendId, species.id, species.name, species.rarity);
  return {
    ok: giftRes.ok,
    state: nextState,
    species,
    friendName: giftRes.friendName,
    isFavorite: giftRes.isFavorite,
    xpGained: giftRes.xpGained,
    message: giftRes.reply,
  };
}

/**
 * Batch-harvests all currently blooming pots (`stage === 3`) and sells them as fresh bouquets
 * for Honey Coins, updating discovered species, harvested counts, bouquetsCrafted, and town wallet.
 */
export function harvestAllBloomingPots(): HarvestAllBloomingResult {
  const state = loadFlowerGarden();
  const currentCoins = getTownHoneyCoins();
  let harvestedCount = 0;
  let totalCoins = 0;
  let hybridCount = 0;
  const harvestedPotIndices: number[] = [];

  const discoveredSet = new Set<string>(state.discovered);
  const nextHarvested: Record<string, number> = { ...state.harvested };

  const nextPots = state.pots.map((pot, idx) => {
    const species = getFlowerSpeciesById(pot.speciesId);
    if (!species || pot.stage !== 3) return pot;

    harvestedCount += 1;
    totalCoins += species.sellCoins;
    if (!species.isBaseSeed) {
      hybridCount += 1;
    }
    harvestedPotIndices.push(idx);
    discoveredSet.add(species.id);
    nextHarvested[species.id] = (nextHarvested[species.id] ?? 0) + 1;
    return createEmptyPot(idx);
  });

  if (harvestedCount === 0) {
    return {
      ok: false,
      state,
      harvestedCount: 0,
      totalCoins: 0,
      hybridCount: 0,
      coinsTotal: currentCoins,
      harvestedPotIndices: [],
      message: '目前还没有盛放的花卉可供一键收获哦！',
    };
  }

  const nextState = saveFlowerGarden({
    pots: nextPots,
    discovered: Array.from(discoveredSet),
    bouquetsCrafted: state.bouquetsCrafted + harvestedCount,
    harvested: nextHarvested,
  });

  const coinsTotal =
    totalCoins > 0 ? addTownHoneyCoins(totalCoins) : currentCoins;

  const hybridSuffix =
    hybridCount > 0 ? `（含 ${hybridCount} 束珍稀杂交花）` : '';

  return {
    ok: true,
    state: nextState,
    harvestedCount,
    totalCoins,
    hybridCount,
    coinsTotal,
    harvestedPotIndices,
    message: `一键扎束售出 ${harvestedCount} 盆盛放花卉${hybridSuffix}，共赚得 +${totalCoins} 蜂蜜币！`,
  };
}

/**
 * Gently clears a pot (e.g. if the player wants to free space for a new hybrid).
 */
export function clearFlowerPot(potIdx: number): FlowerGardenState {
  const state = loadFlowerGarden();
  if (potIdx < 0 || potIdx >= FLOWER_POT_COUNT) return state;
  const nextPots = state.pots.map((p, idx) =>
    idx === potIdx ? createEmptyPot(idx) : p
  );
  return saveFlowerGarden({
    ...state,
    pots: nextPots,
  });
}
