/**
 * Unified Core Gameplay Meta-Loop for 《福瑞小镇》 (Furry Town):
 *
 * Connects all town life subsystems into one cohesive commercial RPG loop:
 *   1. Cooking -> Dungeon Pre-Run Bento Buffs (real HP / Crit / Shield / Gold combat buffs)
 *   2. 7 Core Friend Passive Perks (Lv.3 half-tier & Lv.5 full-tier real town/combat perks)
 *   3. Favorite Dish & Flower Bouquet Gifting (bond XP, custom replies & cross-system synergy)
 *   4. 5-Chapter Main Story Progression Tracker (clear goals + claimable chapter rewards)
 *   5. Town Prosperity Coin Sinks (high-value Honey Coin courtyard upgrades + permanent bonuses)
 *   6. Dynamic Achievement Headline News & Context-Aware Friend Congratulation Lines
 *   7. Daily Loop Streak & Cross-System Combo Bonus (fishing, cooking, farming, gifting, dungeon, arcade, quests)
 *   8. Daily Fortune Active Micro-Blessings (farm_star, fishing_tide, kitchen_hearth, arcade_luck)
 */

import { EDITION } from './editionConfig';
import {
  getCanonicalUniqueFishCount,
  getTownHoneyCoins,
  loadTownMeta,
  tryAddTownHoneyCoins,
} from './townEconomy';
import {
  COOKING_RECIPES,
  decrementCookedPantryCount,
  loadCookingState,
  saveCookingState,
  type CookingRecipeDef,
} from './townCooking';
import {
  FRIEND_BOND_PROFILES,
  FRIEND_BOND_THRESHOLDS,
  FRIEND_KEEPSAKES,
  getFriendBondTierTitle,
  getFriendDishGiftReaction,
  loadFriendBondState,
  resolveFriendBondId,
  saveFriendBondState,
  type FriendBondId,
} from './friendBonding';
import { loadDungeonClearRecords } from './dungeonClearRecords';
import { getHallOfGodsSummary } from './hallOfGods';
import { getPetBondBonus } from './petBonding';
import { getAllAchievementStatuses } from './townAchievements';
import { isRailwayUnlocked } from './anomalyTrainData';

const MYSTERY_SAVE_KEYS = [
  'dongdong_lighthouse_mystery_v1',
  'dongdong_maple_parade_v1',
  'dongdong_snowstorm_manor_v1',
  'dongdong_ghost_ship_v1',
  'dongdong_midnight_zoo_v1',
  'dongdong_cloud_observatory_v1',
  'dongdong_amber_museum_v1',
  'dongdong_midnight_cinema_v1',
  'dongdong_honey_mill_v1',
] as const;

function readMysteryClearedByKey(key: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(key);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { cleared?: unknown } | null;
    return Boolean(parsed && parsed.cleared === true);
  } catch {
    return false;
  }
}

function readSeasideTownUnlocked(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (window.localStorage.getItem('dongdong_seaside_unlocked_v1') === 'true') {
        return true;
      }
    }
    return isRailwayUnlocked();
  } catch {
    return false;
  }
}

function readHallOfGodsAttunedCount(): number {
  try {
    return getHallOfGodsSummary().attunedCount;
  } catch {
    return 0;
  }
}

export const GAMEPLAY_LOOP_STORAGE_KEY = 'furry_town_gameplay_loop_v1';
export const GAMEPLAY_LOOP_CHANGED_EVENT = 'furrytown:gameplay-loop-changed';

// ============================================================================
// 1. Cooking -> Dungeon Pre-Run Bento Meal Buffs
// ============================================================================

export type DungeonMealBuffId = 'hp_feast' | 'crit_dessert' | 'shield_seafood' | 'gold_gourmet';

export interface DungeonMealBuffDef {
  readonly id: DungeonMealBuffId;
  readonly name: string;
  readonly shortLabel: string;
  readonly recipeIds: readonly string[];
  readonly bonusMaxHp: number;
  readonly bonusCritChance: number;
  readonly bonusDamageMult: number;
  readonly bonusShields: number;
  readonly bonusGoldMult: number;
  readonly bonusDashCdMult: number;
  readonly desc: string;
  readonly badgeColor: string;
}

export const DUNGEON_MEAL_BUFFS: readonly DungeonMealBuffDef[] = [
  {
    id: 'hp_feast',
    name: '元气暖汤便当',
    shortLabel: '+2 生命上限',
    recipeIds: ['fox_tonkotsu_ramen', 'golden_pumpkin_soup', 'honey_butter_croissant'],
    bonusMaxHp: 2,
    bonusCritChance: 0,
    bonusDamageMult: 1,
    bonusShields: 0,
    bonusGoldMult: 1,
    bonusDashCdMult: 1,
    desc: '本局地牢最大生命 +2（满血出征），容错率拉满。',
    badgeColor: '#fb7185',
  },
  {
    id: 'crit_dessert',
    name: '星蜜暴击茶点',
    shortLabel: '+15% 暴击 / +12% 攻',
    recipeIds: ['strawberry_daifuku', 'uji_matcha_sakura_cake', 'moon_blueberry_pancake'],
    bonusMaxHp: 0,
    bonusCritChance: 0.15,
    bonusDamageMult: 1.12,
    bonusShields: 0,
    bonusGoldMult: 1,
    bonusDashCdMult: 1,
    desc: '本局地牢暴击率 +15%、全武器伤害 +12%，爆发速杀首领。',
    badgeColor: '#fbbf24',
  },
  {
    id: 'shield_seafood',
    name: '潮汐御守鱼宴',
    shortLabel: '开局 +2 星穹护盾',
    recipeIds: ['pan_fried_crucian', 'stardew_koi_sushi', 'onsen_seafood_hotpot'],
    bonusMaxHp: 0,
    bonusCritChance: 0,
    bonusDamageMult: 1,
    bonusShields: 2,
    bonusGoldMult: 1,
    bonusDashCdMult: 1,
    desc: '开局自带 2 层星穹护盾（抵挡 2 次伤害），无伤试炼神装。',
    badgeColor: '#38bdf8',
  },
  {
    id: 'gold_gourmet',
    name: '疾风金罐御膳',
    shortLabel: '+35% 金币 / -15% 冲刺CD',
    recipeIds: ['tricolor_dango', 'rainbow_radish_souffle', 'celestial_fox_bento'],
    bonusMaxHp: 0,
    bonusCritChance: 0.05,
    bonusDamageMult: 1.05,
    bonusShields: 1,
    bonusGoldMult: 1.35,
    bonusDashCdMult: 0.85,
    desc: '本局地牢金币掉落 +35%、冲刺冷却 -15%，附带 1 层护盾！',
    badgeColor: '#c084fc',
  },
] as const;

export function resolveRecipeMealBuffId(recipeId: string): DungeonMealBuffId {
  for (const buff of DUNGEON_MEAL_BUFFS) {
    if (buff.recipeIds.includes(recipeId)) return buff.id;
  }
  const recipe = COOKING_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return 'hp_feast';
  if (recipe.rarity === 'legendary') return 'gold_gourmet';
  if (recipe.rarity === 'epic') return 'shield_seafood';
  if (recipe.rarity === 'rare') return 'crit_dessert';
  return 'hp_feast';
}

// ============================================================================
// 2. 7 Core Friend Real Passive Perks (Lv.3 Half-Tier -> Lv.5 Full-Tier)
// ============================================================================

export interface FriendPassivePerkDef {
  readonly friendId: FriendBondId;
  readonly friendName: string;
  readonly perkTitle: string;
  readonly lv3Summary: string;
  readonly lv5Summary: string;
  readonly favoriteRecipeKeywords: readonly string[];
  readonly favoriteDishLabel: string;
}

export const FRIEND_PASSIVE_PERKS: readonly FriendPassivePerkDef[] = [
  {
    friendId: 'dongdong',
    friendName: '东东',
    perkTitle: '音律丰收祝福',
    lv3Summary: '农场作物收益 +15%',
    lv5Summary: '农场作物收益 +30%',
    favoriteRecipeKeywords: ['honey', 'cake', 'pancake', '蜜', '蛋'],
    favoriteDishLabel: '蜂蜜松饼 / 甜点类',
  },
  {
    friendId: 'cuicuisha',
    friendName: '脆脆鲨',
    perkTitle: '星穹街机达人',
    lv3Summary: '游艺厅结算蜜罐币 +10%',
    lv5Summary: '游艺厅结算蜜罐币 +20%',
    favoriteRecipeKeywords: ['fish', 'sushi', 'sashimi', 'carp', 'koi', '鱼', '寿司'],
    favoriteDishLabel: '海鲜 / 炙烤鱼类',
  },
  {
    friendId: 'mingsu',
    friendName: '溟溯',
    perkTitle: '流云疾行身法',
    lv3Summary: '地牢冲刺冷却 -8% · 移速 +5%',
    lv5Summary: '地牢冲刺冷却 -15% · 移速 +10%',
    favoriteRecipeKeywords: ['ramen', 'soup', 'tea', '面', '汤'],
    favoriteDishLabel: '招牌拉面 / 暖汤类',
  },
  {
    friendId: 'xiaoyu',
    friendName: '萧羽',
    perkTitle: '林野悬赏专员',
    lv3Summary: '每日悬赏任务奖励 +15%',
    lv5Summary: '每日悬赏任务奖励 +30%',
    favoriteRecipeKeywords: ['berry', 'mushroom', 'forest', '莓', '菇'],
    favoriteDishLabel: '浆果料理 / 莓果甜品',
  },
  {
    friendId: 'ramian',
    friendName: '拉面',
    perkTitle: '深夜厨神秘传',
    lv3Summary: '料理售价 +12%',
    lv5Summary: '料理售价 +25% · 厨房保底高星',
    favoriteRecipeKeywords: ['ramen', 'hotpot', 'stew', '面', '锅'],
    favoriteDishLabel: '拉面 / 热锅类',
  },
  {
    friendId: 'rf_cui',
    friendName: '崔铭哲',
    perkTitle: '星象商盟贵宾',
    lv3Summary: '城镇繁荣建设享 9 折',
    lv5Summary: '城镇繁荣建设享 8 折',
    favoriteRecipeKeywords: [
      'celestial',
      'aurora',
      'pudding',
      '星穹',
      '极光',
      'cake',
      'souffle',
      'pancake',
      '糕',
      '舒芙蕾',
      '松饼',
    ],
    favoriteDishLabel: '星穹九尾御膳盒 / 甜点类',
  },
  {
    friendId: 'lingxun',
    friendName: '凌巽',
    perkTitle: '极光垂钓直觉',
    lv3Summary: '稀有鱼与星辉作物概率 +15%',
    lv5Summary: '稀有鱼与星辉作物概率 +35%',
    favoriteRecipeKeywords: ['koi', 'sashimi', 'seaside', '鱼', '海'],
    favoriteDishLabel: '海滨刺身 / 锦鲤料理',
  },
] as const;

export interface ActiveFriendPerksSummary {
  readonly farmYieldMult: number;
  readonly arcadeCoinMult: number;
  readonly dungeonDashCdMult: number;
  readonly dungeonMoveSpeedMult: number;
  readonly dailyQuestRewardMult: number;
  readonly cookingSellMult: number;
  readonly prosperityDiscountMult: number;
  readonly fishingRarityBoost: number;
  readonly unlockedCount: number;
  readonly maxedCount: number;
  readonly details: readonly {
    perk: FriendPassivePerkDef;
    level: number;
    tier: 0 | 1 | 2;
    activeLabel: string;
  }[];
}

export function getActiveFriendPerks(): ActiveFriendPerksSummary {
  const bondState = loadFriendBondState();
  let farmYieldMult = 1;
  let arcadeCoinMult = 1;
  let dungeonDashCdMult = 1;
  let dungeonMoveSpeedMult = 1;
  let dailyQuestRewardMult = 1;
  let cookingSellMult = 1;
  let prosperityDiscountMult = 1;
  let fishingRarityBoost = 0;
  let unlockedCount = 0;
  let maxedCount = 0;

  const details = FRIEND_PASSIVE_PERKS.map((perk) => {
    const rec = bondState[perk.friendId];
    const xp = rec?.xp ?? 0;
    const level = xp >= 260 ? 5 : xp >= 160 ? 4 : xp >= 80 ? 3 : xp >= 30 ? 2 : 1;
    const tier: 0 | 1 | 2 = level >= 5 ? 2 : level >= 3 ? 1 : 0;
    if (tier >= 1) unlockedCount++;
    if (tier === 2) maxedCount++;

    if (perk.friendId === 'dongdong') farmYieldMult = tier === 2 ? 1.3 : tier === 1 ? 1.15 : 1;
    if (perk.friendId === 'cuicuisha') arcadeCoinMult = tier === 2 ? 1.2 : tier === 1 ? 1.1 : 1;
    if (perk.friendId === 'mingsu') {
      dungeonDashCdMult = tier === 2 ? 0.85 : tier === 1 ? 0.92 : 1;
      dungeonMoveSpeedMult = tier === 2 ? 1.1 : tier === 1 ? 1.05 : 1;
    }
    if (perk.friendId === 'xiaoyu') dailyQuestRewardMult = tier === 2 ? 1.3 : tier === 1 ? 1.15 : 1;
    if (perk.friendId === 'ramian') cookingSellMult = tier === 2 ? 1.25 : tier === 1 ? 1.12 : 1;
    if (perk.friendId === 'rf_cui') prosperityDiscountMult = tier === 2 ? 0.8 : tier === 1 ? 0.9 : 1;
    if (perk.friendId === 'lingxun') fishingRarityBoost = tier === 2 ? 0.35 : tier === 1 ? 0.15 : 0;

    return {
      perk,
      level,
      tier,
      activeLabel: tier === 2 ? perk.lv5Summary : tier === 1 ? perk.lv3Summary : `Lv.3 解锁：${perk.lv3Summary}`,
    };
  });

  const activeBlessing = getActiveDailyFortuneBlessing();
  if (activeBlessing) {
    if (activeBlessing.id === 'farm_star') {
      farmYieldMult = Number((farmYieldMult * (1 + activeBlessing.bonusValue)).toFixed(4));
    } else if (activeBlessing.id === 'fishing_tide') {
      fishingRarityBoost = Number((fishingRarityBoost + activeBlessing.bonusValue).toFixed(4));
    } else if (activeBlessing.id === 'kitchen_hearth') {
      cookingSellMult = Number((cookingSellMult * (1 + activeBlessing.bonusValue)).toFixed(4));
    } else if (activeBlessing.id === 'arcade_luck') {
      arcadeCoinMult = Number((arcadeCoinMult * (1 + activeBlessing.bonusValue)).toFixed(4));
    }
  }

  return {
    farmYieldMult,
    arcadeCoinMult,
    dungeonDashCdMult,
    dungeonMoveSpeedMult,
    dailyQuestRewardMult,
    cookingSellMult,
    prosperityDiscountMult,
    fishingRarityBoost,
    unlockedCount,
    maxedCount,
    details,
  };
}

// ============================================================================
// 3. Town Prosperity Coin-Sink Projects (Persistent Courtyard Upgrades)
// ============================================================================

export type ProsperityProjectId =
  | 'golden_fountain'
  | 'starlight_garland'
  | 'sakura_gazebo'
  | 'arcade_neon_arch'
  | 'furry_golden_monument';

export interface ProsperityProjectDef {
  readonly id: ProsperityProjectId;
  readonly name: string;
  readonly baseCost: number;
  readonly visualEffect: string;
  readonly bonusSummary: string;
  readonly dungeonBonusHp?: number;
  readonly dungeonBonusGoldMult?: number;
  readonly friendGiftXpMult?: number;
}

export const TOWN_PROSPERITY_PROJECTS: readonly ProsperityProjectDef[] = [
  {
    id: 'golden_fountain',
    name: '庭院星辉喷泉',
    baseCost: 350,
    visualEffect: '在庭院草坪落成像素级活水喷泉与七彩水花',
    bonusSummary: '开启庭院活水景观 · 每日生活收益 +10%',
  },
  {
    id: 'starlight_garland',
    name: '星穹暖灯串',
    baseCost: 600,
    visualEffect: '黄昏与夜晚自动点亮贯穿庭院的像素暖黄灯串',
    bonusSummary: '亲友送礼羁绊值额外 +20%',
    friendGiftXpMult: 1.2,
  },
  {
    id: 'sakura_gazebo',
    name: '樱花温泉茶亭',
    baseCost: 950,
    visualEffect: '升级樱花温泉步进活水波纹与赏樱风铃特效',
    bonusSummary: '装入便当盒时额外附赠 +1 份料理（1 份变 2 份）· 樱花茶亭每日可品茶领币',
  },
  {
    id: 'arcade_neon_arch',
    name: '星穹冠军奖杯台',
    baseCost: 1500,
    visualEffect: '在实体像素游艺厅落成发光的星穹霓虹冠军奖杯展示台',
    bonusSummary: '全游艺厅蜜罐币奖励永久 +15% · 每日可领幸运代币',
  },
  {
    id: 'furry_golden_monument',
    name: '福瑞荣耀金像',
    baseCost: 2500,
    visualEffect: '庭院中央矗立小镇最高荣誉纯金像素纪念碑',
    bonusSummary: '所有地牢冒险永久 +1 生命上限 & +10% 金币',
    dungeonBonusHp: 1,
    dungeonBonusGoldMult: 1.1,
  },
] as const;

// ============================================================================
// 4. Persistent Gameplay Loop State
// ============================================================================

export type DailyLoopPillarId =
  | 'fishing'
  | 'cooking'
  | 'flower'
  | 'friend_gift'
  | 'dungeon'
  | 'arcade'
  | 'explore'
  | 'daily_quest';

const VALID_DAILY_LOOP_PILLARS: ReadonlySet<string> = new Set<DailyLoopPillarId>([
  'fishing',
  'cooking',
  'flower',
  'friend_gift',
  'dungeon',
  'arcade',
  'explore',
  'daily_quest',
]);

export const DAILY_LOOP_PILLAR_LABELS: Readonly<Record<DailyLoopPillarId, string>> = {
  fishing: '绒溪垂钓',
  cooking: '铜锅料理',
  flower: '农场耕作',
  friend_gift: '亲友赠礼',
  dungeon: '地牢征途',
  arcade: '游艺竞技',
  explore: '外域巡礼',
  daily_quest: '每日悬赏',
};

export interface DailyLoopComboTier {
  readonly requiredPillars: number;
  readonly label: string;
  readonly title: string;
  readonly bonusCoins: number;
  readonly desc: string;
}

export const DAILY_LOOP_COMBO_TIERS: readonly DailyLoopComboTier[] = [
  {
    requiredPillars: 2,
    label: '2 环连携',
    title: '双轨日常连携',
    bonusCoins: 25,
    desc: '今日串联 2 项不同的小镇生活或冒险环节（如垂钓入厨、耕作赠友），领取连携赏金。',
  },
  {
    requiredPillars: 3,
    label: '3 环协奏',
    title: '三栖烟火协奏',
    bonusCoins: 45,
    desc: '今日串联 3 项跨系统循环（农渔烹、亲友羁绊、地牢备战或游艺巡游），领取进阶赏金。',
  },
  {
    requiredPillars: 5,
    label: '5 环满贯',
    title: '全镇满贯巡礼',
    bonusCoins: 90,
    desc: '今日走遍 5 项小镇核心循环，点亮全镇繁荣烟火，领取最高档连携大赏。',
  },
] as const;

export interface DailyLoopStreakSummary {
  readonly date: string;
  readonly streakDays: number;
  readonly streakBonusMult: number;
  readonly prosperityDailyMult: number;
  readonly effectiveDailyMult: number;
  readonly todayPillars: readonly DailyLoopPillarId[];
  readonly comboCount: number;
  readonly claimedTiers: readonly number[];
  readonly claimableTiers: readonly DailyLoopComboTier[];
  readonly nextTier: DailyLoopComboTier | null;
  readonly headlineNote: string;
}

export interface ClaimDailyLoopComboResult {
  readonly ok: boolean;
  readonly reason?: 'invalid_tier' | 'not_reached' | 'already_claimed' | 'save_failed';
  readonly tier?: DailyLoopComboTier;
  readonly coinsEarned: number;
  readonly coinsTotal: number;
  readonly summary: DailyLoopStreakSummary;
}

// ============================================================================
// 4b. Daily Fortune Active Micro-Blessing System
// ============================================================================

export type DailyFortuneBlessingId =
  | 'farm_star'
  | 'fishing_tide'
  | 'kitchen_hearth'
  | 'arcade_luck';

export interface DailyFortuneBlessingDef {
  readonly id: DailyFortuneBlessingId;
  readonly name: string;
  readonly shortLabel: string;
  readonly effectDesc: string;
  readonly bonusValue: number;
  readonly accent: string;
}

export interface PersistedDailyFortuneBlessing {
  readonly date: string;
  readonly blessingId: DailyFortuneBlessingId;
  readonly slipTier: string;
}

const DAILY_FORTUNE_BLESSING_ORDER: readonly DailyFortuneBlessingId[] = [
  'farm_star',
  'fishing_tide',
  'kitchen_hearth',
  'arcade_luck',
] as const;

const VALID_DAILY_FORTUNE_BLESSINGS: ReadonlySet<string> = new Set<DailyFortuneBlessingId>(
  DAILY_FORTUNE_BLESSING_ORDER
);

export const DAILY_FORTUNE_BLESSINGS: Readonly<
  Record<DailyFortuneBlessingId, DailyFortuneBlessingDef>
> = {
  farm_star: {
    id: 'farm_star',
    name: '星露丰收祝福',
    shortLabel: '农场收益 +12%',
    effectDesc: '今日在像素农场收获作物时，结算蜜罐币额外 +12%，田间星光常伴。',
    bonusValue: 0.12,
    accent: '#15803d',
  },
  fishing_tide: {
    id: 'fishing_tide',
    name: '绒溪潮汐眷顾',
    shortLabel: '垂钓稀有度 +15%',
    effectDesc: '今日在绒溪与海滨甩竿垂钓时，稀有与传说鱼群上钩率额外 +15%。',
    bonusValue: 0.15,
    accent: '#0369a1',
  },
  kitchen_hearth: {
    id: 'kitchen_hearth',
    name: '铜锅暖焰加持',
    shortLabel: '料理售价 +15%',
    effectDesc: '今日在像素厨房掌勺出锅时，料理售价额外 +15%，锅气与香气更上一层。',
    bonusValue: 0.15,
    accent: '#c2410c',
  },
  arcade_luck: {
    id: 'arcade_luck',
    name: '星穹游艺吉运',
    shortLabel: '游艺奖励 +15%',
    effectDesc: '今日在星穹游艺厅与小镇趣味赛局结算时，蜜罐币奖励额外 +15%。',
    bonusValue: 0.15,
    accent: '#7c3aed',
  },
};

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

function sanitizeDailyFortuneBlessing(
  raw: unknown
): PersistedDailyFortuneBlessing | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const date = isValidCalendarDateKey(obj.date) ? obj.date : '';
  const blessingId =
    typeof obj.blessingId === 'string' && VALID_DAILY_FORTUNE_BLESSINGS.has(obj.blessingId)
      ? (obj.blessingId as DailyFortuneBlessingId)
      : null;
  const slipTier =
    typeof obj.slipTier === 'string' && obj.slipTier.trim().length > 0
      ? obj.slipTier.trim().slice(0, 32)
      : 'good';
  if (!date || !blessingId) return undefined;
  return { date, blessingId, slipTier };
}

function resolveFortuneDateKey(dateStr?: string): string {
  if (isValidCalendarDateKey(dateStr)) {
    return dateStr;
  }
  return getLoopLocalDateKey();
}

function pickDailyFortuneBlessingId(
  dateKey: string,
  slipTier: string
): DailyFortuneBlessingId {
  const seed = `${dateKey}|${slipTier}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = (hash >>> 0) % DAILY_FORTUNE_BLESSING_ORDER.length;
  return DAILY_FORTUNE_BLESSING_ORDER[idx] ?? 'farm_star';
}

/**
 * Deterministically activates and persists today's Daily Fortune Micro-Blessing
 * from local `YYYY-MM-DD` + `slipTier`, dispatching `GAMEPLAY_LOOP_CHANGED_EVENT`.
 */
export function activateDailyFortuneBlessing(
  slipTier: string,
  dateStr?: string
): DailyFortuneBlessingDef {
  const targetDate = resolveFortuneDateKey(dateStr);
  const normalizedTier =
    typeof slipTier === 'string' && slipTier.trim().length > 0
      ? slipTier.trim().slice(0, 32)
      : 'good';
  const blessingId = pickDailyFortuneBlessingId(targetDate, normalizedTier);
  const st = loadGameplayLoopState();
  st.dailyFortuneBlessing = {
    date: targetDate,
    blessingId,
    slipTier: normalizedTier,
  };
  saveGameplayLoopState(st);
  return DAILY_FORTUNE_BLESSINGS[blessingId];
}

/**
 * Returns today's active Daily Fortune Micro-Blessing, or `null` if today's
 * fortune slip has not been drawn yet.
 */
export function getActiveDailyFortuneBlessing(
  dateStr?: string
): DailyFortuneBlessingDef | null {
  const targetDate = resolveFortuneDateKey(dateStr);
  const st = loadGameplayLoopState();
  const rec = sanitizeDailyFortuneBlessing(st.dailyFortuneBlessing);
  if (!rec || rec.date < targetDate) return null;
  return DAILY_FORTUNE_BLESSINGS[rec.blessingId] ?? null;
}

function getLoopLocalDateKey(now: Date = new Date()): string {
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const y = safeNow.getFullYear();
  const m = String(safeNow.getMonth() + 1).padStart(2, '0');
  const d = String(safeNow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayLoopDateKey(now: Date = new Date()): string {
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const prev = new Date(safeNow.getFullYear(), safeNow.getMonth(), safeNow.getDate() - 1);
  return getLoopLocalDateKey(prev);
}

export interface GameplayLoopState {
  /** Pantry stock of cooked dish IDs available for Dungeon Meal Buffs or Friend Gifting. */
  dishPantry: Record<string, number>;
  /** Fresh fish ingredient count earned from pond fishing — waives seafood recipe cost & widens Perfect Fire zone! */
  freshFishStock: number;
  /** Fresh crop produce count earned from pixel farm harvests — waives farm produce recipe cost & widens Perfect Fire zone! */
  freshCropStock?: number;
  /** Currently equipped Pre-Run Dungeon Meal Buff (consumed when starting a dungeon run). */
  equippedMealBuffId: DungeonMealBuffId | null;
  equippedMealRecipeId?: string | null;
  equippedMealRecipeName: string | null;
  /** Whether the currently equipped meal was decremented from `cookedPantry` (prevents phantom restoration). */
  equippedMealFromCookedPantry?: boolean;
  /** Monotonic count of how many times a dungeon bento meal has been equipped from pantry. */
  mealsEquippedCount?: number;
  /** Local date (`YYYY-MM-DD`) when a dungeon bento meal was most recently equipped from pantry. */
  lastMealEquippedDate?: string;
  /** Built Town Prosperity Coin-Sink projects. */
  builtProjects: ProsperityProjectId[];
  /** Claimed Main Story Chapter IDs (1..5). */
  claimedChapters: number[];
  /** Whether legacy cooked recipes have been granted initial pantry rations. */
  migratedLegacyPantry: boolean;
  /** Local date (`YYYY-MM-DD`) of the tracked daily loop pillars. */
  dailyLoopDate?: string;
  /** Distinct gameplay loop pillars touched on `dailyLoopDate`. */
  dailyLoopCategories?: DailyLoopPillarId[];
  /** Consecutive calendar days with at least one gameplay loop action completed. */
  dailyLoopStreakDays?: number;
  /** Most recent calendar date (`YYYY-MM-DD`) that contributed to the streak. */
  lastLoopStreakDate?: string;
  /** Combo tier thresholds (`requiredPillars`) claimed on `dailyLoopDate`. */
  dailyComboClaimedTiers?: number[];
  /** Today's active Daily Fortune Micro-Blessing (persisted per local YYYY-MM-DD). */
  dailyFortuneBlessing?: PersistedDailyFortuneBlessing;
}

const DEFAULT_LOOP_STATE: GameplayLoopState = {
  dishPantry: {},
  freshFishStock: 0,
  freshCropStock: 0,
  equippedMealBuffId: null,
  equippedMealRecipeId: null,
  equippedMealRecipeName: null,
  mealsEquippedCount: 0,
  lastMealEquippedDate: '',
  builtProjects: [],
  claimedChapters: [],
  migratedLegacyPantry: false,
  dailyLoopDate: '',
  dailyLoopCategories: [],
  dailyLoopStreakDays: 0,
  lastLoopStreakDate: '',
  dailyComboClaimedTiers: [],
};

function emitLoopChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GAMEPLAY_LOOP_CHANGED_EVENT));
  }
}

function sanitizeDailyPillars(raw: unknown): DailyLoopPillarId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<DailyLoopPillarId>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_DAILY_LOOP_PILLARS.has(item)) {
      seen.add(item as DailyLoopPillarId);
    }
  }
  return Array.from(seen);
}

function sanitizeClaimedComboTiers(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const validThresholds = new Set(DAILY_LOOP_COMBO_TIERS.map((t) => t.requiredPillars));
  const seen = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && validThresholds.has(item)) {
      seen.add(item);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

function applyDailyLoopPillarOnState(
  st: GameplayLoopState,
  pillar: DailyLoopPillarId,
  now: Date = new Date()
): void {
  if (typeof pillar !== 'string' || !VALID_DAILY_LOOP_PILLARS.has(pillar)) {
    return;
  }
  const todayKey = getLoopLocalDateKey(now);
  const yesterdayKey = getYesterdayLoopDateKey(now);
  const isFutureLoopDate =
    isValidCalendarDateKey(st.dailyLoopDate) &&
    st.dailyLoopDate > todayKey;

  if (st.dailyLoopDate !== todayKey && !isFutureLoopDate) {
    st.dailyLoopDate = todayKey;
    st.dailyLoopCategories = [];
    st.dailyComboClaimedTiers = [];
  }

  const currentCategories = sanitizeDailyPillars(st.dailyLoopCategories);
  if (!currentCategories.includes(pillar)) {
    currentCategories.push(pillar);
  }
  st.dailyLoopCategories = currentCategories;

  if (st.lastLoopStreakDate !== todayKey) {
    const prevStreak =
      typeof st.dailyLoopStreakDays === 'number' && Number.isFinite(st.dailyLoopStreakDays)
        ? Math.max(0, Math.floor(st.dailyLoopStreakDays))
        : 0;
    const isFutureStreakDate =
      isValidCalendarDateKey(st.lastLoopStreakDate) &&
      st.lastLoopStreakDate > todayKey;
    if (isFutureStreakDate) {
      // Westward timezone travel or backward clock skew: preserve multi-day streak & date
      st.dailyLoopStreakDays = Math.max(1, prevStreak);
    } else {
      st.dailyLoopStreakDays =
        st.lastLoopStreakDate === yesterdayKey ? Math.max(1, prevStreak + 1) : 1;
      st.lastLoopStreakDate = todayKey;
    }
  } else if (!st.dailyLoopStreakDays || st.dailyLoopStreakDays < 1) {
    st.dailyLoopStreakDays = 1;
  }
}

function computeDailyLoopSummaryFromState(
  st: GameplayLoopState,
  now: Date = new Date()
): DailyLoopStreakSummary {
  const todayKey = getLoopLocalDateKey(now);
  const yesterdayKey = getYesterdayLoopDateKey(now);

  const isSameDay = st.dailyLoopDate === todayKey;
  const isFutureLoopDate =
    isValidCalendarDateKey(st.dailyLoopDate) &&
    st.dailyLoopDate > todayKey;
  const isActiveLoopDay = isSameDay || isFutureLoopDate;
  const todayPillars: DailyLoopPillarId[] = isActiveLoopDay
    ? sanitizeDailyPillars(st.dailyLoopCategories)
    : [];
  const claimedTiers: number[] = isActiveLoopDay
    ? sanitizeClaimedComboTiers(st.dailyComboClaimedTiers)
    : [];

  const rawStreak =
    typeof st.dailyLoopStreakDays === 'number' && Number.isFinite(st.dailyLoopStreakDays)
      ? Math.max(0, Math.floor(st.dailyLoopStreakDays))
      : 0;
  const isFutureStreakDate =
    isValidCalendarDateKey(st.lastLoopStreakDate) &&
    st.lastLoopStreakDate > todayKey;
  const streakActive =
    st.lastLoopStreakDate === todayKey ||
    st.lastLoopStreakDate === yesterdayKey ||
    isFutureStreakDate;
  const streakDays = streakActive ? rawStreak : 0;

  // Day 1 => 1.00x, Day 2 => 1.05x, ..., Day 6+ => 1.25x cap
  const streakBonusMult =
    streakDays >= 2
      ? Number((1 + Math.min(0.25, (streakDays - 1) * 0.05)).toFixed(2))
      : 1;
  const prosperityDailyMult = st.builtProjects.includes('golden_fountain') ? 1.1 : 1;
  const effectiveDailyMult = Number((streakBonusMult * prosperityDailyMult).toFixed(4));

  const comboCount = todayPillars.length;
  const claimedSet = new Set(claimedTiers);
  const claimableTiers = DAILY_LOOP_COMBO_TIERS.filter(
    (t) => comboCount >= t.requiredPillars && !claimedSet.has(t.requiredPillars)
  );
  const nextTier =
    DAILY_LOOP_COMBO_TIERS.find((t) => comboCount < t.requiredPillars) ?? null;

  let headlineNote: string;
  if (claimableTiers.length > 0) {
    const topReady = claimableTiers[claimableTiers.length - 1]!;
    headlineNote = `已达成「${topReady.title}」（今日 ${comboCount} 环连携），快去领取额外蜜罐币赏金。`;
  } else if (streakDays >= 2 && comboCount > 0) {
    const bonusPct = Math.round((effectiveDailyMult - 1) * 100);
    headlineNote = `连续第 ${streakDays} 天活跃在小镇，今日已串联 ${comboCount} 项循环${bonusPct > 0 ? `（日常收益 +${bonusPct}%）` : ''}。`;
  } else if (comboCount > 0) {
    const remain = nextTier ? Math.max(1, nextTier.requiredPillars - comboCount) : 0;
    headlineNote = nextTier
      ? `今日已点亮 ${comboCount} 项小镇循环，再完成 ${remain} 项不同活动即可触发「${nextTier.title}」。`
      : `今日已达成全镇 ${comboCount} 环满贯巡礼，烟火气满满。`;
  } else {
    headlineNote = '从垂钓入厨、农场耕作或深渊备战开始今日的小镇连携循环吧。';
  }

  return {
    date: todayKey,
    streakDays,
    streakBonusMult,
    prosperityDailyMult,
    effectiveDailyMult,
    todayPillars,
    comboCount,
    claimedTiers,
    claimableTiers,
    nextTier,
    headlineNote,
  };
}

// Lazy cache to avoid circular module initialization TDZ with `./townCooking`.
let validRecipeIdSetCache: ReadonlySet<string> | null = null;
function getValidRecipeIdSet(): ReadonlySet<string> {
  if (!validRecipeIdSetCache) {
    validRecipeIdSetCache = new Set<string>(COOKING_RECIPES.map((r) => r.id));
  }
  return validRecipeIdSetCache;
}

function sanitizeCountMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const validRecipeIds = getValidRecipeIdSet();
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!validRecipeIds.has(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) {
      const count = Math.floor(v);
      if (count > 0) {
        out[k] = Math.min(999, count);
      }
    }
  }
  return out;
}

const VALID_MEAL_BUFF_IDS: ReadonlySet<string> = new Set(
  DUNGEON_MEAL_BUFFS.map((b) => b.id)
);

const VALID_PROSPERITY_PROJECT_IDS: ReadonlySet<string> = new Set(
  TOWN_PROSPERITY_PROJECTS.map((p) => p.id)
);

const VALID_STORY_CHAPTERS: ReadonlySet<number> = new Set([1, 2, 3, 4, 5]);

function sanitizeBuiltProjects(raw: unknown): ProsperityProjectId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<ProsperityProjectId>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_PROSPERITY_PROJECT_IDS.has(item)) {
      seen.add(item as ProsperityProjectId);
    }
  }
  return Array.from(seen);
}

function sanitizeClaimedChapters(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && VALID_STORY_CHAPTERS.has(item)) {
      seen.add(item);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

export function loadGameplayLoopState(): GameplayLoopState {
  if (typeof window === 'undefined') {
    return {
      ...DEFAULT_LOOP_STATE,
      dishPantry: {},
      builtProjects: [],
      claimedChapters: [],
      dailyLoopCategories: [],
      dailyComboClaimedTiers: [],
    };
  }
  try {
    const storage = window.localStorage;
    if (!storage) {
      return {
        ...DEFAULT_LOOP_STATE,
        dishPantry: {},
        builtProjects: [],
        claimedChapters: [],
        dailyLoopCategories: [],
        dailyComboClaimedTiers: [],
      };
    }
    const raw = storage.getItem(GAMEPLAY_LOOP_STORAGE_KEY);
    const rawParsed: unknown = raw ? JSON.parse(raw) : null;
    const parsed: Partial<GameplayLoopState> | null =
      rawParsed && typeof rawParsed === 'object' && !Array.isArray(rawParsed)
        ? (rawParsed as Partial<GameplayLoopState>)
        : null;
    const cleanBlessing = sanitizeDailyFortuneBlessing(parsed?.dailyFortuneBlessing);
    const equippedMealBuffId: DungeonMealBuffId | null =
      typeof parsed?.equippedMealBuffId === 'string' &&
      VALID_MEAL_BUFF_IDS.has(parsed.equippedMealBuffId)
        ? (parsed.equippedMealBuffId as DungeonMealBuffId)
        : null;
    const validRecipeIds = getValidRecipeIdSet();
    const equippedMealRecipeId: string | null =
      equippedMealBuffId &&
      typeof parsed?.equippedMealRecipeId === 'string' &&
      validRecipeIds.has(parsed.equippedMealRecipeId)
        ? parsed.equippedMealRecipeId
        : null;
    const equippedMealRecipeName: string | null =
      equippedMealBuffId && typeof parsed?.equippedMealRecipeName === 'string'
        ? parsed.equippedMealRecipeName
        : null;
    const state: GameplayLoopState = {
      dishPantry: sanitizeCountMap(parsed?.dishPantry),
      freshFishStock:
        typeof parsed?.freshFishStock === 'number' && Number.isFinite(parsed.freshFishStock)
          ? Math.max(0, Math.min(999, Math.floor(parsed.freshFishStock)))
          : 0,
      freshCropStock:
        typeof parsed?.freshCropStock === 'number' && Number.isFinite(parsed.freshCropStock)
          ? Math.max(0, Math.min(999, Math.floor(parsed.freshCropStock)))
          : 0,
      equippedMealBuffId,
      equippedMealRecipeId,
      equippedMealRecipeName,
      equippedMealFromCookedPantry:
        equippedMealBuffId !== null &&
        parsed !== null &&
        Object.prototype.hasOwnProperty.call(parsed, 'equippedMealFromCookedPantry') &&
        parsed.equippedMealFromCookedPantry === true,
      mealsEquippedCount:
        typeof parsed?.mealsEquippedCount === 'number' && Number.isFinite(parsed.mealsEquippedCount)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(parsed.mealsEquippedCount)))
          : equippedMealBuffId
            ? 1
            : 0,
      lastMealEquippedDate:
        typeof parsed?.lastMealEquippedDate === 'string' ? parsed.lastMealEquippedDate : '',
      builtProjects: sanitizeBuiltProjects(parsed?.builtProjects),
      claimedChapters: sanitizeClaimedChapters(parsed?.claimedChapters),
      migratedLegacyPantry:
        parsed !== null &&
        Object.prototype.hasOwnProperty.call(parsed, 'migratedLegacyPantry') &&
        parsed.migratedLegacyPantry === true,
      dailyLoopDate: isValidCalendarDateKey(parsed?.dailyLoopDate) ? parsed.dailyLoopDate : '',
      dailyLoopCategories: sanitizeDailyPillars(parsed?.dailyLoopCategories),
      dailyLoopStreakDays:
        typeof parsed?.dailyLoopStreakDays === 'number' && Number.isFinite(parsed.dailyLoopStreakDays)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(parsed.dailyLoopStreakDays)))
          : 0,
      lastLoopStreakDate: isValidCalendarDateKey(parsed?.lastLoopStreakDate)
        ? parsed.lastLoopStreakDate
        : '',
      dailyComboClaimedTiers: sanitizeClaimedComboTiers(parsed?.dailyComboClaimedTiers),
      ...(cleanBlessing ? { dailyFortuneBlessing: cleanBlessing } : {}),
    };

    // One-time friendly backfill: players who already cooked dishes get 1 pantry bento per recipe.
    // Never passively write to localStorage on fresh installs or deleted save slots.
    if (!state.migratedLegacyPantry) {
      const cookState = loadCookingState();
      if (raw !== null || Object.values(cookState.cookedCounts).some((c) => c > 0)) {
        for (const [rid, count] of Object.entries(cookState.cookedCounts)) {
          if (
            validRecipeIds.has(rid) &&
            count > 0 &&
            !Object.prototype.hasOwnProperty.call(state.dishPantry, rid)
          ) {
            state.dishPantry[rid] = Math.min(3, count);
          }
        }
        state.migratedLegacyPantry = true;
        if (saveGameplayLoopState(state) && Object.keys(state.dishPantry).length > 0) {
          saveCookingState({
            ...cookState,
            cookedPantry: {
              ...(cookState.cookedPantry ?? {}),
              ...state.dishPantry,
            },
          });
        }
      }
    }
    return state;
  } catch {
    return {
      ...DEFAULT_LOOP_STATE,
      dishPantry: {},
      builtProjects: [],
      claimedChapters: [],
      dailyLoopCategories: [],
      dailyComboClaimedTiers: [],
    };
  }
}

/**
 * Settles one-time legacy pantry migration BEFORE a new cook is persisted to `dongdong_cooking_v1`.
 * - On fresh saves (`furry_town_gameplay_loop_v1` absent and `totalCooked === 0`), initializes
 *   `migratedLegacyPantry: true` with an empty pantry so the very first sold/gifted/stored dish
 *   is never misclassified as a legacy cook and granted a phantom duplicate pantry dish.
 * - On genuine legacy saves (`totalCooked > 0` already in `dongdong_cooking_v1`), runs the
 *   one-time backfill once before the new cook is saved.
 */
export function ensureLegacyPantryMigrationSettled(): void {
  if (typeof window === 'undefined') return;
  try {
    const storage = window.localStorage;
    if (!storage) return;
    const raw = storage.getItem(GAMEPLAY_LOOP_STORAGE_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        !Array.isArray(parsed) &&
        Object.prototype.hasOwnProperty.call(parsed, 'migratedLegacyPantry') &&
        (parsed as Record<string, unknown>).migratedLegacyPantry === true
      ) {
        return;
      }
      loadGameplayLoopState();
      return;
    }
    const cookState = loadCookingState();
    const hasLegacyCooks =
      cookState.totalCooked > 0 ||
      Object.values(cookState.cookedCounts).some((c) => c > 0);
    const nextState: GameplayLoopState = {
      ...DEFAULT_LOOP_STATE,
      dishPantry: {},
      builtProjects: [],
      claimedChapters: [],
      dailyLoopCategories: [],
      dailyComboClaimedTiers: [],
      migratedLegacyPantry: true,
    };
    if (hasLegacyCooks) {
      const validRecipeIds = getValidRecipeIdSet();
      for (const [rid, count] of Object.entries(cookState.cookedCounts)) {
        if (
          validRecipeIds.has(rid) &&
          count > 0 &&
          !Object.prototype.hasOwnProperty.call(nextState.dishPantry, rid)
        ) {
          nextState.dishPantry[rid] = Math.min(3, count);
        }
      }
    }
    if (saveGameplayLoopState(nextState) && Object.keys(nextState.dishPantry).length > 0) {
      saveCookingState({
        ...cookState,
        cookedPantry: {
          ...(cookState.cookedPantry ?? {}),
          ...nextState.dishPantry,
        },
      });
    }
  } catch {
    // Ignore storage read/write errors
  }
}

export function saveGameplayLoopState(state: GameplayLoopState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    const cleanBlessing = sanitizeDailyFortuneBlessing(state.dailyFortuneBlessing);
    const sanitizedState: GameplayLoopState = { ...state };
    if (cleanBlessing) {
      sanitizedState.dailyFortuneBlessing = cleanBlessing;
    } else {
      delete sanitizedState.dailyFortuneBlessing;
    }
    storage.setItem(GAMEPLAY_LOOP_STORAGE_KEY, JSON.stringify(sanitizedState));
    emitLoopChanged();
    return true;
  } catch {
    return false;
  }
}

/** Reads today's Daily Loop Streak & Cross-System Combo status without mutating state. */
export function getDailyLoopStreakSummary(now: Date = new Date()): DailyLoopStreakSummary {
  const st = loadGameplayLoopState();
  return computeDailyLoopSummaryFromState(st, now);
}

/** Projects the Daily Loop Streak summary as if `pillar` is recorded at `now` without writing storage. */
export function getProjectedDailyLoopStreakSummary(
  pillar: DailyLoopPillarId,
  now: Date = new Date()
): DailyLoopStreakSummary {
  const st = loadGameplayLoopState();
  const clone: GameplayLoopState = {
    ...st,
    dailyLoopCategories: [...(st.dailyLoopCategories ?? [])],
    dailyComboClaimedTiers: [...(st.dailyComboClaimedTiers ?? [])],
  };
  applyDailyLoopPillarOnState(clone, pillar, now);
  return computeDailyLoopSummaryFromState(clone, now);
}

/** Records a completed gameplay loop pillar for today and advances the consecutive-day streak. */
export function recordDailyLoopPillar(
  pillar: DailyLoopPillarId,
  now: Date = new Date()
): DailyLoopStreakSummary {
  const st = loadGameplayLoopState();
  if (typeof pillar !== 'string' || !VALID_DAILY_LOOP_PILLARS.has(pillar)) {
    return computeDailyLoopSummaryFromState(st, now);
  }
  applyDailyLoopPillarOnState(st, pillar, now);
  saveGameplayLoopState(st);
  return computeDailyLoopSummaryFromState(st, now);
}

/** Claims a reached Daily Loop Combo tier (2, 3, or 5 distinct pillars today) for Honey Coins. */
export function claimDailyLoopComboBonus(
  requiredPillars: number,
  now: Date = new Date()
): ClaimDailyLoopComboResult {
  const tier = DAILY_LOOP_COMBO_TIERS.find((t) => t.requiredPillars === requiredPillars);
  const st = loadGameplayLoopState();
  const currentSummary = computeDailyLoopSummaryFromState(st, now);
  if (!tier) {
    return {
      ok: false,
      reason: 'invalid_tier',
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      summary: currentSummary,
    };
  }
  if (currentSummary.claimedTiers.includes(tier.requiredPillars)) {
    return {
      ok: false,
      reason: 'already_claimed',
      tier,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      summary: currentSummary,
    };
  }
  if (currentSummary.comboCount < tier.requiredPillars) {
    return {
      ok: false,
      reason: 'not_reached',
      tier,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      summary: currentSummary,
    };
  }

  const prevDailyLoopDate = st.dailyLoopDate;
  const prevClaimedTiers = [...(st.dailyComboClaimedTiers ?? [])];
  const todayKey = getLoopLocalDateKey(now);
  const isFutureLoopDate =
    isValidCalendarDateKey(st.dailyLoopDate) &&
    st.dailyLoopDate > todayKey;
  st.dailyLoopDate = isFutureLoopDate ? st.dailyLoopDate : todayKey;
  st.dailyComboClaimedTiers = Array.from(
    new Set([...currentSummary.claimedTiers, tier.requiredPillars])
  ).sort((a, b) => a - b);
  if (!saveGameplayLoopState(st)) {
    return {
      ok: false,
      reason: 'save_failed',
      tier,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      summary: currentSummary,
    };
  }

  const coinsEarned = Math.round(tier.bonusCoins * currentSummary.effectiveDailyMult);
  const credit = tryAddTownHoneyCoins(coinsEarned, { skipArcadeMultiplier: true });
  if (!credit.ok) {
    st.dailyLoopDate = prevDailyLoopDate;
    st.dailyComboClaimedTiers = prevClaimedTiers;
    saveGameplayLoopState(st);
    return {
      ok: false,
      reason: 'save_failed',
      tier,
      coinsEarned: 0,
      coinsTotal: credit.coins,
      summary: currentSummary,
    };
  }
  const nextSummary = computeDailyLoopSummaryFromState(st, now);

  return {
    ok: true,
    tier,
    coinsEarned: credit.appliedDelta,
    coinsTotal: credit.coins,
    summary: nextSummary,
  };
}

/** Seafood recipes that can consume pond-caught fresh fish for free cooking + 25% wider Perfect zone. */
export const SEAFOOD_RECIPE_IDS: ReadonlySet<string> = new Set([
  'pan_fried_crucian',
  'stardew_koi_sushi',
  'onsen_seafood_hotpot',
]);

export function isSeafoodRecipe(recipeId: string): boolean {
  return SEAFOOD_RECIPE_IDS.has(recipeId);
}

export function getFreshFishStock(): number {
  return loadGameplayLoopState().freshFishStock;
}

export function addFreshFishStock(qty = 1): number {
  const safeQty = Number.isFinite(qty) ? Math.max(0, Math.floor(qty)) : 0;
  const st = loadGameplayLoopState();
  if (safeQty <= 0) return st.freshFishStock;
  st.freshFishStock = Math.min(999, st.freshFishStock + safeQty);
  applyDailyLoopPillarOnState(st, 'fishing');
  saveGameplayLoopState(st);
  return st.freshFishStock;
}

export function consumeFreshFishForCooking(recipeId: string): boolean {
  if (!SEAFOOD_RECIPE_IDS.has(recipeId)) return false;
  const st = loadGameplayLoopState();
  if (st.freshFishStock <= 0) return false;
  st.freshFishStock -= 1;
  return saveGameplayLoopState(st);
}

/** Farm-produce recipes that can consume freshly harvested pixel farm crops for free cooking + wider Perfect zone. */
export const FARM_PRODUCE_RECIPE_IDS: readonly string[] = [
  'strawberry_daifuku',
  'tricolor_dango',
  'honey_butter_croissant',
  'golden_pumpkin_soup',
  'rainbow_radish_souffle',
  'uji_matcha_sakura_cake',
  'moon_blueberry_pancake',
];

const FARM_PRODUCE_RECIPE_ID_SET: ReadonlySet<string> = new Set(FARM_PRODUCE_RECIPE_IDS);

export function isFarmProduceRecipe(recipeId: string): boolean {
  return FARM_PRODUCE_RECIPE_ID_SET.has(recipeId);
}

export function getFreshCropStock(): number {
  return loadGameplayLoopState().freshCropStock ?? 0;
}

export function addFreshCropStock(amount: number): number {
  const safeQty = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  const st = loadGameplayLoopState();
  const current = st.freshCropStock ?? 0;
  if (safeQty <= 0) return current;
  st.freshCropStock = Math.min(999, current + safeQty);
  applyDailyLoopPillarOnState(st, 'flower');
  if (!saveGameplayLoopState(st)) return current;
  return st.freshCropStock;
}

export function consumeFreshCropForCooking(): boolean {
  const st = loadGameplayLoopState();
  const current = st.freshCropStock ?? 0;
  if (current <= 0) return false;
  st.freshCropStock = current - 1;
  return saveGameplayLoopState(st);
}

/** Called when cooking succeeds to add a shareable bento / gift dish into the unified pantry. */
export function addDishToPantry(
  recipeId: string,
  qty = 1,
  opts?: { recordDailyPillar?: boolean },
): GameplayLoopState & { persisted: boolean } {
  const safeId = typeof recipeId === 'string' ? recipeId.trim() : '';
  const safeQty = Number.isFinite(qty) ? Math.max(0, Math.floor(qty)) : 0;
  const st = loadGameplayLoopState();
  if (!safeId || safeQty <= 0 || !getValidRecipeIdSet().has(safeId)) {
    return { ...st, persisted: false };
  }
  const bonus = st.builtProjects.includes('sakura_gazebo') ? 1 : 0;
  const prevCount = Object.prototype.hasOwnProperty.call(st.dishPantry, safeId)
    ? st.dishPantry[safeId]
    : 0;
  const nextCount = Math.min(999, prevCount + safeQty + bonus);
  const added = Math.max(0, nextCount - prevCount);
  st.dishPantry[safeId] = nextCount;
  if (opts?.recordDailyPillar !== false) {
    applyDailyLoopPillarOnState(st, 'cooking');
  }
  const persisted = saveGameplayLoopState(st);
  if (persisted && added > 0) {
    const cookState = loadCookingState();
    saveCookingState({
      ...cookState,
      cookedPantry: {
        ...(cookState.cookedPantry ?? {}),
        [safeId]: nextCount,
      },
    });
  }
  return { ...st, persisted };
}

/**
 * Decrements `dishPantry[recipeId]` (and keeps `cookedPantry[recipeId]` in lockstep)
 * by up to `count` units (clamped at 0).
 */
export function decrementPantryDishCount(recipeId: string, count = 1): number {
  const safeId = typeof recipeId === 'string' ? recipeId.trim() : '';
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (!safeId || safeCount <= 0 || !getValidRecipeIdSet().has(safeId)) return 0;
  const st = loadGameplayLoopState();
  const prev = Object.prototype.hasOwnProperty.call(st.dishPantry, safeId)
    ? st.dishPantry[safeId]
    : 0;
  if (prev <= 0) return 0;
  const next = Math.max(0, prev - safeCount);
  if (next > 0) {
    st.dishPantry[safeId] = next;
  } else {
    delete st.dishPantry[safeId];
  }
  if (!saveGameplayLoopState(st)) {
    return prev;
  }
  decrementCookedPantryCount(safeId, safeCount);
  return next;
}

export function getPantryDishList(): Array<{
  recipe: CookingRecipeDef;
  count: number;
  buff: DungeonMealBuffDef;
}> {
  const st = loadGameplayLoopState();
  const list: Array<{ recipe: CookingRecipeDef; count: number; buff: DungeonMealBuffDef }> = [];
  for (const recipe of COOKING_RECIPES) {
    const count = Object.prototype.hasOwnProperty.call(st.dishPantry, recipe.id)
      ? st.dishPantry[recipe.id]
      : 0;
    if (count > 0) {
      const buffId = resolveRecipeMealBuffId(recipe.id);
      const buff = DUNGEON_MEAL_BUFFS.find((b) => b.id === buffId) ?? DUNGEON_MEAL_BUFFS[0];
      list.push({ recipe, count, buff });
    }
  }
  return list;
}

export function equipDungeonMealFromPantry(recipeId: string): {
  ok: boolean;
  buff?: DungeonMealBuffDef;
  recipeName?: string;
} {
  const st = loadGameplayLoopState();
  const recipe = COOKING_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false };
  const buffId = resolveRecipeMealBuffId(recipeId);
  const buff = DUNGEON_MEAL_BUFFS.find((b) => b.id === buffId) ?? DUNGEON_MEAL_BUFFS[0];

  const prevRecipeId = st.equippedMealBuffId
    ? st.equippedMealRecipeId ||
      COOKING_RECIPES.find((r) => r.name === st.equippedMealRecipeName)?.id ||
      null
    : null;

  // Re-equipping the already equipped dish is a clean no-op
  if (prevRecipeId === recipe.id) {
    return { ok: true, buff, recipeName: recipe.name };
  }

  const count = Object.prototype.hasOwnProperty.call(st.dishPantry, recipeId)
    ? st.dishPantry[recipeId]
    : 0;
  if (count <= 0) return { ok: false };

  const prevSt: GameplayLoopState = {
    ...st,
    dishPantry: { ...st.dishPantry },
    builtProjects: [...st.builtProjects],
    claimedChapters: [...st.claimedChapters],
    dailyLoopCategories: [...(st.dailyLoopCategories ?? [])],
    dailyComboClaimedTiers: [...(st.dailyComboClaimedTiers ?? [])],
  };

  const wasPrevFromCookedPantry = Boolean(st.equippedMealFromCookedPantry);
  const cookStateBefore = loadCookingState();
  const newRecipeCookedCount =
    cookStateBefore.cookedPantry &&
    Object.prototype.hasOwnProperty.call(cookStateBefore.cookedPantry, recipeId)
      ? cookStateBefore.cookedPantry[recipeId]
      : 0;
  const nextFromCookedPantry = newRecipeCookedCount > 0;

  st.dishPantry[recipeId] = count - 1;
  if (st.dishPantry[recipeId] <= 0) delete st.dishPantry[recipeId];
  if (prevRecipeId && getValidRecipeIdSet().has(prevRecipeId)) {
    const prevRecipeCount = Object.prototype.hasOwnProperty.call(st.dishPantry, prevRecipeId)
      ? st.dishPantry[prevRecipeId]
      : 0;
    st.dishPantry[prevRecipeId] = Math.min(999, prevRecipeCount + 1);
  }

  const todayKey = getLoopLocalDateKey();
  st.equippedMealBuffId = buff.id;
  st.equippedMealRecipeId = recipe.id;
  st.equippedMealRecipeName = recipe.name;
  st.equippedMealFromCookedPantry = nextFromCookedPantry;
  if (
    (!prevRecipeId && !prevSt.equippedMealBuffId) ||
    prevSt.lastMealEquippedDate !== todayKey
  ) {
    st.mealsEquippedCount = (st.mealsEquippedCount ?? 0) + 1;
  }
  st.lastMealEquippedDate = todayKey;
  if (!saveGameplayLoopState(st)) {
    return { ok: false };
  }

  if (nextFromCookedPantry || (prevRecipeId && wasPrevFromCookedPantry)) {
    const nextCookedPantry: Record<string, number> = {
      ...(cookStateBefore.cookedPantry ?? {}),
    };
    if (nextFromCookedPantry) {
      const decCount = Math.max(0, (nextCookedPantry[recipeId] ?? 0) - 1);
      if (decCount > 0) {
        nextCookedPantry[recipeId] = decCount;
      } else {
        delete nextCookedPantry[recipeId];
      }
    }
    if (prevRecipeId && wasPrevFromCookedPantry) {
      const maxAllowed = st.dishPantry[prevRecipeId] ?? 0;
      const restoredCount = Math.min(maxAllowed, (nextCookedPantry[prevRecipeId] ?? 0) + 1);
      if (restoredCount > 0) {
        nextCookedPantry[prevRecipeId] = restoredCount;
      } else {
        delete nextCookedPantry[prevRecipeId];
      }
    }
    if (!saveCookingState({ ...cookStateBefore, cookedPantry: nextCookedPantry })) {
      saveGameplayLoopState(prevSt);
      return { ok: false };
    }
  }
  return { ok: true, buff, recipeName: recipe.name };
}

export function getEquippedDungeonMealBuff(): {
  buff: DungeonMealBuffDef;
  recipeName: string;
} | null {
  const st = loadGameplayLoopState();
  if (!st.equippedMealBuffId) return null;
  const buff = DUNGEON_MEAL_BUFFS.find((b) => b.id === st.equippedMealBuffId);
  if (!buff) return null;
  return { buff, recipeName: st.equippedMealRecipeName || buff.name };
}

/** Consume equipped Pre-Run Dungeon Meal Buff when starting a real Dungeon run, returning combined combat bonuses (Meal + Friend Perks + Prosperity Monument). */
export function consumeAndResolveRunBonuses(consumeMeal = true): {
  mealName: string | null;
  bonusMaxHp: number;
  bonusCritChance: number;
  bonusDamageMult: number;
  bonusShields: number;
  bonusGoldMult: number;
  bonusDashCdMult: number;
  bonusMoveSpeedMult: number;
} {
  const st = loadGameplayLoopState();
  const perks = getActiveFriendPerks();
  const hasMonument = st.builtProjects.includes('furry_golden_monument');

  let mealName: string | null = null;
  let bonusMaxHp = hasMonument ? 1 : 0;
  let bonusCritChance = 0;
  let bonusDamageMult = 1;
  let bonusShields = 0;
  let bonusGoldMult = hasMonument ? 1.1 : 1;
  let bonusDashCdMult = perks.dungeonDashCdMult;
  const bonusMoveSpeedMult = perks.dungeonMoveSpeedMult;

  if (consumeMeal && st.equippedMealBuffId) {
    const pendingBuff =
      DUNGEON_MEAL_BUFFS.find((b) => b.id === st.equippedMealBuffId) ?? null;
    const pendingMealName = pendingBuff
      ? st.equippedMealRecipeName || pendingBuff.name
      : null;

    st.equippedMealBuffId = null;
    st.equippedMealRecipeId = null;
    st.equippedMealRecipeName = null;
    st.equippedMealFromCookedPantry = false;

    applyDailyLoopPillarOnState(st, 'dungeon');
    const persisted = saveGameplayLoopState(st);

    if (persisted && pendingBuff) {
      mealName = pendingMealName;
      bonusMaxHp += pendingBuff.bonusMaxHp;
      bonusCritChance += pendingBuff.bonusCritChance;
      bonusDamageMult *= pendingBuff.bonusDamageMult;
      bonusShields += pendingBuff.bonusShields;
      bonusGoldMult *= pendingBuff.bonusGoldMult;
      bonusDashCdMult *= pendingBuff.bonusDashCdMult;
    }
  } else if (consumeMeal) {
    applyDailyLoopPillarOnState(st, 'dungeon');
    saveGameplayLoopState(st);
  }

  return {
    mealName,
    bonusMaxHp,
    bonusCritChance,
    bonusDamageMult,
    bonusShields,
    bonusGoldMult,
    bonusDashCdMult,
    bonusMoveSpeedMult,
  };
}

/** Gift a cooked dish from pantry to a core friend for huge Bond XP (+90 normal, +140 favorite!). */
export function giftCookedDishToFriend(
  friendId: FriendBondId | string,
  recipeId: string
): {
  ok: boolean;
  isFavorite: boolean;
  xpGained: number;
  reply: string;
  recipeName: string;
} {
  const canonicalId = resolveFriendBondId(friendId);
  if (!canonicalId) {
    return {
      ok: false,
      isFavorite: false,
      xpGained: 0,
      reply: '该居民暂不支持亲友羁绊送礼哦！',
      recipeName: '',
    };
  }

  const st = loadGameplayLoopState();
  const count = Object.prototype.hasOwnProperty.call(st.dishPantry, recipeId)
    ? st.dishPantry[recipeId]
    : 0;
  const recipe = COOKING_RECIPES.find((r) => r.id === recipeId);
  if (count <= 0 || !recipe) {
    return { ok: false, isFavorite: false, xpGained: 0, reply: '厨房便当盒里还没有这道料理哦！', recipeName: '' };
  }

  const perk = FRIEND_PASSIVE_PERKS.find((p) => p.friendId === canonicalId);
  const combined = `${recipe.id} ${recipe.name}`.toLowerCase();
  const isFavorite = Boolean(
    perk?.favoriteRecipeKeywords.some((kw) => combined.includes(kw.toLowerCase()))
  );
  const garlandMult = st.builtProjects.includes('starlight_garland') ? 1.2 : 1;
  const xpGained = Math.round((isFavorite ? 140 : 90) * garlandMult);

  const prevSnapshot: GameplayLoopState = {
    ...st,
    dishPantry: { ...st.dishPantry },
    dailyLoopCategories: [...(st.dailyLoopCategories ?? [])],
    dailyComboClaimedTiers: [...(st.dailyComboClaimedTiers ?? [])],
  };

  st.dishPantry[recipeId] = count - 1;
  if (st.dishPantry[recipeId] <= 0) delete st.dishPantry[recipeId];
  applyDailyLoopPillarOnState(st, 'friend_gift');
  if (!saveGameplayLoopState(st)) {
    return {
      ok: false,
      isFavorite: false,
      xpGained: 0,
      reply: '存档写入失败，请稍后重试！',
      recipeName: recipe.name,
    };
  }

  const computeBondLevelFromXp = (xp: number): number => {
    const safeXp = Math.max(0, Math.floor(xp));
    let level = 1;
    for (let i = FRIEND_BOND_THRESHOLDS.length - 1; i >= 0; i--) {
      if (safeXp >= FRIEND_BOND_THRESHOLDS[i]) {
        level = i + 1;
        break;
      }
    }
    return level;
  };

  const bondState = loadFriendBondState();
  const prevBondState: typeof bondState = { ...bondState };
  const prevRec = bondState[canonicalId] ?? { xp: 0, giftsGiven: 0 };
  const prevLevel = computeBondLevelFromXp(prevRec.xp);
  const nextXp = prevRec.xp + xpGained;
  bondState[canonicalId] = {
    ...prevRec,
    xp: nextXp,
    giftsGiven: prevRec.giftsGiven + 1,
    lastGiftAt: Date.now(),
  };
  const bondSaved = saveFriendBondState(bondState);
  if (!bondSaved) {
    // Rollback pantry consumption if friend bond storage write failed
    saveGameplayLoopState(prevSnapshot);
    return {
      ok: false,
      isFavorite: false,
      xpGained: 0,
      reply: '亲友羁绊存档写入失败，请稍后重试！',
      recipeName: recipe.name,
    };
  }

  const cookStateBefore = loadCookingState();
  const cookedPantryBefore = cookStateBefore.cookedPantry ?? {};
  const prevCookedCount = Object.prototype.hasOwnProperty.call(cookedPantryBefore, recipeId)
    ? Math.max(0, Math.floor(cookedPantryBefore[recipeId] ?? 0))
    : 0;
  if (prevCookedCount > 0) {
    const nextCookedPantry: Record<string, number> = { ...cookedPantryBefore };
    const nextCookedCount = Math.max(0, prevCookedCount - 1);
    if (nextCookedCount > 0) {
      nextCookedPantry[recipeId] = nextCookedCount;
    } else {
      delete nextCookedPantry[recipeId];
    }
    if (!saveCookingState({ ...cookStateBefore, cookedPantry: nextCookedPantry })) {
      // Rollback friend bond and gameplay loop pantry if cooking pantry sync failed
      saveFriendBondState(prevBondState);
      saveGameplayLoopState(prevSnapshot);
      return {
        ok: false,
        isFavorite: false,
        xpGained: 0,
        reply: '厨房便当盒存档写入失败，请稍后重试！',
        recipeName: recipe.name,
      };
    }
  }

  const nextLevel = computeBondLevelFromXp(nextXp);
  const leveledUp = nextLevel > prevLevel;
  const reachedMaxNow = leveledUp && nextLevel >= FRIEND_BOND_THRESHOLDS.length;
  const profile = FRIEND_BOND_PROFILES[canonicalId];
  const baseReply = getFriendDishGiftReaction(canonicalId, recipe.name, {
    isFavorite,
    xpGained,
  });

  let reply = baseReply;
  if (reachedMaxNow) {
    reply = `${baseReply} ★【羁绊满级 Lv.5 · 解锁金色称号「${profile.maxBondTitle}」】${profile.maxBondQuote}`;
  } else if (leveledUp) {
    const tierTitle = getFriendBondTierTitle(canonicalId, nextLevel);
    const milestoneQuote =
      nextLevel === 2 || nextLevel === 3 || nextLevel === 4
        ? profile.tierMilestones[nextLevel]
        : `与${profile.shortName}的默契更深一层！`;
    reply = `${baseReply} ★【羁绊升级 Lv.${nextLevel} · ${tierTitle}】${milestoneQuote}`;
  }

  return { ok: true, isFavorite, xpGained, reply, recipeName: recipe.name };
}

export function getProsperityProjectCost(projectId: ProsperityProjectId): number {
  const proj = TOWN_PROSPERITY_PROJECTS.find((p) => p.id === projectId);
  if (!proj) return 0;
  const perks = getActiveFriendPerks();
  return Math.max(50, Math.round(proj.baseCost * perks.prosperityDiscountMult));
}

export function purchaseProsperityProject(projectId: ProsperityProjectId): {
  ok: boolean;
  reason?: 'already_built' | 'insufficient_coins' | 'invalid_project' | 'save_failed';
  cost: number;
  coinsLeft: number;
} {
  const proj = TOWN_PROSPERITY_PROJECTS.find((p) => p.id === projectId);
  if (!proj) {
    return { ok: false, reason: 'invalid_project', cost: 0, coinsLeft: getTownHoneyCoins() };
  }
  const st = loadGameplayLoopState();
  if (st.builtProjects.includes(projectId)) {
    return { ok: false, reason: 'already_built', cost: 0, coinsLeft: getTownHoneyCoins() };
  }
  const cost = getProsperityProjectCost(projectId);
  const currentCoins = getTownHoneyCoins();
  if (currentCoins < cost) {
    return { ok: false, reason: 'insufficient_coins', cost, coinsLeft: currentCoins };
  }
  const prevBuiltProjects = [...st.builtProjects];
  st.builtProjects = [...prevBuiltProjects, projectId];
  if (!saveGameplayLoopState(st)) {
    return { ok: false, reason: 'save_failed', cost, coinsLeft: currentCoins };
  }
  const spendRes = tryAddTownHoneyCoins(-cost);
  if (!spendRes.ok) {
    st.builtProjects = prevBuiltProjects;
    saveGameplayLoopState(st);
    return { ok: false, reason: 'save_failed', cost, coinsLeft: spendRes.coins };
  }
  return { ok: true, cost, coinsLeft: spendRes.coins };
}

// ============================================================================
// 5. 5-Chapter Main Story Progression Tracker
// ============================================================================

export interface MainStoryChapter {
  readonly chapter: number;
  readonly title: string;
  readonly subtitle: string;
  readonly objective: string;
  readonly current: number;
  readonly target: number;
  readonly completed: boolean;
  readonly claimed: boolean;
  readonly rewardCoins: number;
}

export function getMainStoryChapters(): readonly MainStoryChapter[] {
  const st = loadGameplayLoopState();
  const bondState = loadFriendBondState();
  const cookState = loadCookingState();
  const dungeonClears = loadDungeonClearRecords().length;
  const hallAttunedCount = readHallOfGodsAttunedCount();
  const ach = getAllAchievementStatuses();
  const achUnlocked = ach.filter((a) => a.unlocked).length;

  const friendsLv2 = Object.values(bondState).filter((f) => f.xp >= 30).length;
  const friendsLv5 = Object.values(bondState).filter((f) => f.xp >= 260).length;
  const k404Cleared = readSeasideTownUnlocked();
  const unlockedTowns = [
    k404Cleared,
    ...MYSTERY_SAVE_KEYS.map((k) => readMysteryClearedByKey(k)),
  ].filter(Boolean).length;

  const townName = EDITION.isPureGame ? '福瑞小镇' : '东东的小屋';

  const rawChapters = [
    {
      chapter: 1,
      title: `第一章 · 初识${townName}`,
      subtitle: '与亲友结缘 · 开启田园日常',
      objective: '与任意 2 位亲友羁绊达到 Lv.2，或亲手烹饪 1 道料理',
      current: cookState.totalCooked > 0 ? 2 : Math.min(2, friendsLv2),
      target: 2,
      rewardCoins: 80,
    },
    {
      chapter: 2,
      title: '第二章 · 异象怪谈与外域启程',
      subtitle: '破译规则怪谈 · 点亮世界地图',
      objective: '通关任意 1 座怪谈副本并解锁对应外域小镇',
      current: Math.min(1, unlockedTowns),
      target: 1,
      rewardCoins: 150,
    },
    {
      chapter: 3,
      title: '第三章 · 深渊地牢与百战试炼',
      subtitle: '携带料理便当 · 挑战 24 首领',
      objective: '完成 1 次地牢通关或解锁 2 项城镇繁荣建设',
      current: Math.min(1, dungeonClears > 0 || st.builtProjects.length >= 2 ? 1 : 0),
      target: 1,
      rewardCoins: 240,
    },
    {
      chapter: 4,
      title: '第四章 · 四域巡礼与羁绊满格',
      subtitle: '解锁全部外域 · 激活亲友终极特权',
      objective: '解锁 3 座外域小镇，或达成 2 位亲友满级羁绊 Lv.5',
      current: Math.min(6, Math.max(unlockedTowns * 2, friendsLv5 * 3)),
      target: 6,
      rewardCoins: 380,
    },
    {
      chapter: 5,
      title: '第五章 · 众神殿堂与全境荣耀',
      subtitle: '终局大满贯 · 荣耀金像加冕',
      objective: '击败众神殿堂任意 5 位首领，或累计解锁 15 项全局成就',
      current: Math.min(15, Math.max(achUnlocked, hallAttunedCount * 3)),
      target: 15,
      rewardCoins: 600,
    },
  ];

  return rawChapters.map((c) => ({
    ...c,
    completed: c.current >= c.target,
    claimed: st.claimedChapters.includes(c.chapter),
  }));
}

export function claimMainStoryChapterReward(chapter: number): {
  ok: boolean;
  rewardCoins: number;
  coinsTotal: number;
} {
  const chapters = getMainStoryChapters();
  const target = chapters.find((c) => c.chapter === chapter);
  if (!target || !target.completed || target.claimed) {
    return { ok: false, rewardCoins: 0, coinsTotal: getTownHoneyCoins() };
  }
  const st = loadGameplayLoopState();
  const prevClaimedChapters = [...st.claimedChapters];
  st.claimedChapters = [...prevClaimedChapters, chapter];
  if (!saveGameplayLoopState(st)) {
    return { ok: false, rewardCoins: 0, coinsTotal: getTownHoneyCoins() };
  }
  const credit = tryAddTownHoneyCoins(target.rewardCoins, {
    skipArcadeMultiplier: true,
  });
  if (!credit.ok) {
    st.claimedChapters = prevClaimedChapters;
    saveGameplayLoopState(st);
    return { ok: false, rewardCoins: 0, coinsTotal: credit.coins };
  }
  return { ok: true, rewardCoins: credit.appliedDelta, coinsTotal: credit.coins };
}

// ============================================================================
// 6. Dynamic Achievement Headline News & Context-Aware Friend Lines
// ============================================================================

export interface DynamicTownHeadline {
  readonly tag: string;
  readonly title: string;
  readonly body: string;
}

export function getDynamicTownHeadlines(playerName = '小镇旅人'): readonly DynamicTownHeadline[] {
  const name = playerName.trim() || '小镇旅人';
  const townName = EDITION.isPureGame ? '福瑞小镇' : '东东小镇';
  const st = loadGameplayLoopState();
  const loopSummary = computeDailyLoopSummaryFromState(st);
  const dungeonClears = loadDungeonClearRecords().length;
  const hallAttunedCount = readHallOfGodsAttunedCount();
  const cookState = loadCookingState();
  const perks = getActiveFriendPerks();
  const headlines: DynamicTownHeadline[] = [];

  if (hallAttunedCount >= 5) {
    headlines.push({
      tag: '众神捷报',
      title: `号外！${name}在众神殿堂连克 ${hallAttunedCount} 位首领`,
      body: `全镇亲友齐聚拉面馆举杯庆贺，${townName}的英雄诗篇正在各处外域小镇传唱。`,
    });
  } else if (dungeonClears > 0) {
    headlines.push({
      tag: '地牢凯旋',
      title: `深渊捷报：${name}已斩获 ${dungeonClears} 次地牢通关认证`,
      body: `出征前别忘在像素厨房备好行前料理便当，踏入深渊即可点亮强力战斗增益。`,
    });
  }

  if (st.builtProjects.length > 0) {
    const latestId = st.builtProjects[st.builtProjects.length - 1];
    const proj = TOWN_PROSPERITY_PROJECTS.find((p) => p.id === latestId);
    if (proj) {
      headlines.push({
        tag: '小镇建设',
        title: `新地标落成！「${proj.name}」正式点亮${townName}`,
        body: `${proj.visualEffect}——街坊们纷纷称赞：${proj.bonusSummary}。`,
      });
    }
  }

  if (loopSummary.streakDays >= 2 || loopSummary.comboCount >= 2) {
    const bonusPct = Math.round((loopSummary.effectiveDailyMult - 1) * 100);
    headlines.push({
      tag: '每日连携',
      title:
        loopSummary.streakDays >= 2
          ? `烟火连日！${name}已连续 ${loopSummary.streakDays} 天活跃在${townName}`
          : `今日 ${loopSummary.comboCount} 环联动已点亮，小镇节奏正好`,
      body: `${loopSummary.headlineNote}${bonusPct > 0 ? ` 当前日常与连携赏金享受 +${bonusPct}% 加成。` : ''}`,
    });
  }

  if (perks.maxedCount > 0) {
    headlines.push({
      tag: '挚友羁绊',
      title: `暖心羁绊：已有 ${perks.maxedCount} 位核心亲友为你点亮 Lv.5 终极特权`,
      body: `带上像素厨房自制佳肴或暖茶好礼拜访亲友，还能触发专属偏爱点评与高额羁绊加成。`,
    });
  }

  if (cookState.totalCooked >= 3 || st.freshFishStock >= 2) {
    headlines.push({
      tag: '美食专栏',
      title:
        st.freshFishStock >= 2
          ? `渔灶鲜香！冰鲜库已备妥 ${st.freshFishStock} 份绒溪鲜鱼待下锅`
          : `像素厨房飘香！${name}已掌勺烹制 ${cookState.totalCooked} 道美味佳肴`,
      body:
        st.freshFishStock >= 2
          ? `用绒溪鲜鱼烹制海鲜料理免食材费且完美火候区更宽，出锅便当还能直接带下地牢。`
          : `刚出锅的料理既能款待萌宠、赠予亲友，也能装进便当盒化作地牢行前战力增益。`,
    });
  }

  if (headlines.length === 0) {
    headlines.push({
      tag: '今日头条',
      title: `欢迎来到${townName}！五章主线手账与亲友特权已全面开启`,
      body: `去绒溪钓条鲜鱼下锅、在像素农场收获香甜作物，或去星穹观星展馆品茶、用蜜罐币点亮庭院星辉喷泉吧。`,
    });
  }

  return headlines;
}

/** Returns a context-aware dynamic congratulatory line from a friend based on live player milestones. */
export function getDynamicFriendCongratLine(
  friendId: FriendBondId,
  playerName = '你'
): string | null {
  const st = loadGameplayLoopState();
  const loopSummary = computeDailyLoopSummaryFromState(st);
  const hallAttunedCount = readHallOfGodsAttunedCount();
  const dungeonClears = loadDungeonClearRecords().length;
  const townMeta = loadTownMeta();
  const uniqueFishCount = getCanonicalUniqueFishCount(townMeta);

  if (st.builtProjects.includes('furry_golden_monument')) {
    return `刚才路过庭院中央的「福瑞荣耀金像」，在日光下熠熠生辉太有排面了——${playerName}真是小镇当之无愧的传奇。`;
  }
  if (hallAttunedCount >= 3 && (friendId === 'cuicuisha' || friendId === 'mingsu')) {
    return `听说${playerName}在众神殿堂一口气击破了 ${hallAttunedCount} 位首领！不愧是小镇最强搭档，下次记得带上厨房便当再刷纪录。`;
  }
  if (dungeonClears > 0 && friendId === 'ramian') {
    return `刚从地牢凯旋回来吧？快坐下喝碗热汤面！厨房刚出锅的料理可以直接装进便当盒，带下深渊立享属性加持。`;
  }
  if (st.freshFishStock >= 2 && (friendId === 'lingxun' || friendId === 'ramian')) {
    return friendId === 'lingxun'
      ? `鱼篓里已经存了 ${st.freshFishStock} 份绒溪鲜鱼啦！拎去像素厨房做道海鲜锅，既省食材费火候还更趁手。`
      : `闻到鲜味了——冰鲜库里那 ${st.freshFishStock} 份绒溪鲜鱼正新鲜，趁热来铜锅煎鲫鱼或炖海鲜锅最香。`;
  }
  if (uniqueFishCount >= 4 && friendId === 'lingxun') {
    return `${playerName}的绒溪鱼类图鉴已经点亮 ${uniqueFishCount} 种了！海风和湖光都很眷顾耐心的垂钓者呢。`;
  }
  if ((loopSummary.streakDays >= 2 || loopSummary.comboCount >= 2) && friendId === 'xiaoyu') {
    return loopSummary.streakDays >= 2
      ? `连续 ${loopSummary.streakDays} 天都能在悬赏板和小镇街角见到${playerName}的身影，今日赏金和连携加成都在稳步攀升！`
      : `今天已经串联起 ${loopSummary.comboCount} 项小镇日常啦！顺手把悬赏板和连携赏金一并收进钱袋吧。`;
  }
  if (st.builtProjects.length >= 1 && friendId === 'rf_cui') {
    return `小镇已落成 ${st.builtProjects.length} 座繁荣地标，星辉与人气都在汇聚——常来聊聊，商盟贵宾折扣随时为你留着。`;
  }
  const seasideOpen = readSeasideTownUnlocked();
  if (seasideOpen && friendId === 'dongdong') {
    return `K404 午夜列车的雾已经散了，潮汐灯塔海滨镇的班车随时可以出发——顺便也翻翻小镇护照里的五章主线进度吧。`;
  }
  return null;
}

// ============================================================================
// 7. Unified Active Town Bonuses Ledger (Prosperity + Keepsakes + Fortune + Streak)
// ============================================================================

export type TownActiveBonusSource = 'prosperity' | 'keepsake' | 'fortune' | 'streak';

export interface TownActiveBonusItem {
  readonly id: string;
  readonly source: TownActiveBonusSource;
  readonly label: string;
  readonly valueText: string;
  readonly active: boolean;
}

const PROSPERITY_LEDGER_VALUES: Readonly<Record<ProsperityProjectId, string>> = {
  golden_fountain: '日常收益 +10%',
  starlight_garland: '送礼羁绊 +20%',
  sakura_gazebo: '烹饪 +1 便当',
  arcade_neon_arch: '游艺币 +15%',
  furry_golden_monument: '地牢 +1 HP · +10% 币',
};

const FRIEND_PERK_SHORT_VALUES: Readonly<
  Record<FriendBondId, { readonly lv3: string; readonly lv5: string }>
> = {
  dongdong: { lv3: '农场 +15%', lv5: '农场 +30%' },
  cuicuisha: { lv3: '游艺 +10%', lv5: '游艺 +20%' },
  mingsu: { lv3: '冲刺 -8% · 速 +5%', lv5: '冲刺 -15% · 速 +10%' },
  xiaoyu: { lv3: '悬赏 +15%', lv5: '悬赏 +30%' },
  ramian: { lv3: '料理 +12%', lv5: '料理 +25%' },
  rf_cui: { lv3: '建造 9 折', lv5: '建造 8 折' },
  lingxun: { lv3: '钓稀 +15%', lv5: '钓稀 +35%' },
};

/**
 * Aggregates all live Town Prosperity landmarks, Friend Keepsakes / Bond Perks,
 * Daily Fortune Micro-Blessings, and Daily Loop Streak multipliers into crisp
 * UI-ready rows (active bonuses sorted first).
 */
export function getActiveTownBonusesSummary(
  now: Date = new Date()
): TownActiveBonusItem[] {
  const st = loadGameplayLoopState();
  const loopSummary = computeDailyLoopSummaryFromState(st, now);
  const perks = getActiveFriendPerks();
  const dateKey = getLoopLocalDateKey(now);
  const fortuneBlessing = getActiveDailyFortuneBlessing(dateKey);

  const items: TownActiveBonusItem[] = [];

  // 1. Daily Loop Streak multiplier
  if (loopSummary.streakDays >= 2) {
    const streakPct = Math.round((loopSummary.streakBonusMult - 1) * 100);
    items.push({
      id: 'daily_loop_streak',
      source: 'streak',
      label: '每日连环活跃',
      valueText: `连环 ${loopSummary.streakDays} 天 · +${streakPct}%`,
      active: true,
    });
  } else if (loopSummary.streakDays === 1) {
    items.push({
      id: 'daily_loop_streak',
      source: 'streak',
      label: '每日连环活跃',
      valueText: '第 1 天 · 次日 +5%',
      active: false,
    });
  } else {
    items.push({
      id: 'daily_loop_streak',
      source: 'streak',
      label: '每日连环活跃',
      valueText: '连环 2 天起 +5%~25%',
      active: false,
    });
  }

  // 2. Daily Fortune Micro-Blessing
  if (fortuneBlessing) {
    items.push({
      id: `daily_fortune_${fortuneBlessing.id}`,
      source: 'fortune',
      label: fortuneBlessing.name,
      valueText: fortuneBlessing.shortLabel,
      active: true,
    });
  } else {
    items.push({
      id: 'daily_fortune_pending',
      source: 'fortune',
      label: '每日御神签祝福',
      valueText: '今日待抽签',
      active: false,
    });
  }

  // 3. Town Prosperity Courtyard Landmarks
  const builtSet = new Set<ProsperityProjectId>(st.builtProjects);
  const builtProjects = TOWN_PROSPERITY_PROJECTS.filter((p) => builtSet.has(p.id));
  if (builtProjects.length > 0) {
    for (const proj of builtProjects) {
      items.push({
        id: `prosperity_${proj.id}`,
        source: 'prosperity',
        label: proj.name,
        valueText: PROSPERITY_LEDGER_VALUES[proj.id],
        active: true,
      });
    }
  } else {
    items.push({
      id: 'prosperity_none',
      source: 'prosperity',
      label: '城镇繁荣地标',
      valueText: `0/${TOWN_PROSPERITY_PROJECTS.length} 待落成`,
      active: false,
    });
  }

  // 4. Friend Keepsakes (Lv.5) & Bond Passive Perks (Lv.3+)
  const unlockedPerks = perks.details.filter((d) => d.tier >= 1);
  if (unlockedPerks.length > 0) {
    for (const detail of unlockedPerks) {
      const friendId = detail.perk.friendId;
      const values = FRIEND_PERK_SHORT_VALUES[friendId];
      if (detail.tier === 2) {
        const keepsake = FRIEND_KEEPSAKES[friendId];
        items.push({
          id: `keepsake_${friendId}`,
          source: 'keepsake',
          label: `${detail.perk.friendName}·${keepsake.name}`,
          valueText: values.lv5,
          active: true,
        });
      } else {
        items.push({
          id: `friend_perk_${friendId}`,
          source: 'keepsake',
          label: `${detail.perk.friendName}羁绊 Lv.${detail.level}`,
          valueText: values.lv3,
          active: true,
        });
      }
    }
  } else {
    items.push({
      id: 'keepsake_none',
      source: 'keepsake',
      label: '亲友信物加持',
      valueText: `0/${FRIEND_PASSIVE_PERKS.length} · Lv.3 起激活`,
      active: false,
    });
  }

  // 5. Pet Bond Luck Bonus (+2% at Lv.1 -> +20% at Lv.10)
  try {
    const petBonus = getPetBondBonus();
    if (petBonus.bonusPercent > 0) {
      items.push({
        id: 'pet_bond_luck',
        source: 'keepsake',
        label: `萌宠幸运 +${petBonus.bonusPercent}%`,
        valueText: '农场/钓鱼/海滨',
        active: true,
      });
    }
  } catch {
    // ignore storage failures
  }

  // Present active bonuses first while preserving source order within each group
  items.sort((a, b) => Number(b.active) - Number(a.active));
  return items;
}
