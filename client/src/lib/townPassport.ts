/**
 * Unified Global Adventurer Passport & Equippable Title System for 《东东的小屋》:
 * ◆ 东东小镇 · 全站冒险者护照与可装备称号系统
 *
 * Persists equipped title ID in `localStorage` under `'dongdong_equipped_title_v1'`
 * and aggregates live progress across all town subsystems (Farm, Fishing,
 * Pixel Kitchen, Hot Spring, Gachapon, Photo Studio, Chapter 2 Treasure
 * Hunt, Dungeon Roguelike, Lying Flat Dormitory, Pet Bonding, Friend Bonding,
 * Arcade Hall, Main Story, and Global Achievements).
 */

import { getArcadeHubSummary, getCanonicalArcadeRosterIds } from './arcadeMeta';
import { loadExplorationProgress } from './character';
import { computeDungeonRunGrade, loadDungeonClearRecords } from './dungeonClearRecords';
import { loadDiscoveredRelics } from './dungeonRelics';
import { EDITION } from './editionConfig';
import { loadFarmSave } from './farmState';
import {
  FRIEND_BOND_IDS,
  FRIEND_BOND_PROFILES,
  getFriendBondInfo,
  type FriendBondId,
} from './friendBonding';
import { loadLyingFlatSave } from './lyingFlatTypes';
import { ALL_STORY_NODES, loadMainStoryState } from './mainStoryScript';
import { getPetLevelInfo, loadPetBondState } from './petBonding';
import {
  getAchievementSummary,
  getAllAchievementStatuses,
} from './townAchievements';
import { loadCookingState } from './townCooking';
import {
  getCanonicalUniqueFishCount,
  getCanonicalUniqueGachaCount,
  getTownHoneyCoins,
  loadTownMeta,
} from './townEconomy';
import { loadGameplayLoopState } from './townGameplayLoop';
import { loadTreasureHuntState } from './townTreasureHunt';

// ---------------------------------------------------------------------------
// 1. Storage Constants & Public Types
// ---------------------------------------------------------------------------

export const EQUIPPED_TITLE_STORAGE_KEY = 'dongdong_equipped_title_v1';

const PHOTO_ALBUM_STORAGE_KEY = 'dongdong_photo_album_v1';
const HOLLOW_SAVE_STORAGE_KEY = 'dongdong_hollow_save_v1';

export type PassportTitleId =
  | 'newcomer'
  | 'angler'
  | 'farmer'
  | 'botanist'
  | 'chef'
  | 'pet_lover'
  | 'photographer'
  | 'treasure_hunter'
  | 'dorm_guardian'
  | 'dungeon_hero'
  | 'arcade_star'
  | 'town_legend'
  | 'starlight_watcher';

export interface PassportTitleDef {
  readonly id: PassportTitleId;
  readonly name: string;
  readonly emoji: string;
  readonly color: string;
  readonly bg: string;
  readonly unlockHint: string;
  readonly isUnlocked: () => boolean;
}

export type ExplorerRank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SSS';

export interface ExplorerRankMeta {
  readonly rank: ExplorerRank;
  readonly minScore: number;
  readonly nextScore: number | null;
  readonly label: string;
  readonly crestColor: string;
  readonly crestBg: string;
  readonly crestBorder: string;
}

export type PassportRadarAxisKey =
  | 'pastoral'
  | 'dungeon'
  | 'dorm'
  | 'arcade'
  | 'collection'
  | 'pet';

export interface PassportRadarAxis {
  readonly key: PassportRadarAxisKey;
  readonly label: string;
  readonly emoji: string;
  readonly score: number; // 0..100
  readonly detail: string;
}

export interface PassportMasterySummary {
  readonly freshCropStock: number;
  readonly farmStarHarvests?: number;
  readonly arcadePlayedGames: number;
  readonly arcadeTotalStars: number;
  readonly dungeonClearedCount: number;
  readonly dungeonBestGrade: string | null;
  readonly mainStoryActsCleared: number;
  readonly mainStoryTotalActs: number;
  readonly maxBondFriends: number;
  readonly totalFriends: number;
  readonly uniqueDishesCooked: number;
}

export interface PassportFriendBondEntry {
  readonly id: FriendBondId;
  readonly shortName: string;
  readonly accent: string;
  readonly level: number;
  readonly isMaxBond: boolean;
  readonly maxBondTitle: string;
}

export interface PassportProfile {
  readonly axes: readonly PassportRadarAxis[];
  readonly totalScore: number; // 0..600
  readonly maxScore: 600;
  readonly rank: ExplorerRank;
  readonly rankMeta: ExplorerRankMeta;
  readonly honeyCoins: number;
  readonly achievementsUnlocked: number;
  readonly achievementsTotal: number;
  readonly unlockedTitleCount: number;
  readonly totalTitleCount: number;
  readonly equippedTitle: PassportTitleDef;
  readonly petLevel: number;
  readonly petBondTitle: string;
  readonly petBondEmoji: string;
  readonly mastery: PassportMasterySummary;
  readonly friendBonds: readonly PassportFriendBondEntry[];
  readonly stats: {
    readonly farmHarvests: number;
    readonly fishCaughtTotal: number;
    readonly fishSpeciesCount: number;
    readonly dishesCooked: number;
    readonly hotSpringSoaks: number;
    readonly photosSaved: number;
    readonly gachaOwnedCount: number;
    readonly starsDiscovered: number;
    readonly relicsDiscovered: number;
    readonly dormWins: number;
    readonly dormBestWave: number;
    readonly treasureCluesFound: number;
    readonly treasureSolved: boolean;
  };
}

// ---------------------------------------------------------------------------
// 2. Safe Live Readers for Auxiliary Storage Keys
// ---------------------------------------------------------------------------

const OS_EMOJI_STRIP_RE = /[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu;

function sanitizePassportGlyph(raw: string, fallback = '★'): string {
  const cleaned = raw.replace(OS_EMOJI_STRIP_RE, '').trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

const DUNGEON_GRADE_ORDER: Readonly<Record<string, number>> = {
  'S+': 4,
  S: 3,
  A: 2,
  B: 1,
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function readPhotoAlbumCount(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(PHOTO_ALBUM_STORAGE_KEY);
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return 0;
    let count = 0;
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as { id?: unknown; imageDataUrl?: unknown };
      if (
        typeof rec.id === 'string' &&
        rec.id.trim().length > 0 &&
        typeof rec.imageDataUrl === 'string' &&
        rec.imageDataUrl.trim().length > 0
      ) {
        count += 1;
      }
    }
    return count;
  } catch {
    return 0;
  }
}

function readHollowBossDefeated(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(HOLLOW_SAVE_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { bossDefeated?: unknown } | null;
    return Boolean(
      parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        (parsed as Record<string, unknown>).bossDefeated === true
    );
  } catch {
    return false;
  }
}

function getTotalFishCaught(): number {
  const caught = loadTownMeta().caughtFish;
  return Object.values(caught).reduce(
    (sum, count) => sum + (Number.isFinite(count) ? Math.max(0, count) : 0),
    0
  );
}

function getUniqueFishCount(): number {
  return getCanonicalUniqueFishCount();
}

function getUniqueGachaCount(): number {
  return getCanonicalUniqueGachaCount();
}

function getFarmHarvestTotal(): number {
  const metaHarvests = loadTownMeta().farmHarvests;
  const farmHarvests = loadFarmSave().totalHarvested;
  return Math.max(metaHarvests, farmHarvests);
}

// ---------------------------------------------------------------------------
// 3. 13 Unlockable Adventurer Titles (PASSPORT_TITLES)
// ---------------------------------------------------------------------------

export const PASSPORT_TITLES: readonly PassportTitleDef[] = [
  {
    id: 'newcomer',
    name: '绒谷初访者',
    emoji: '✦',
    color: '#166534',
    bg: '#dcfce7',
    unlockHint: `初到${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}默认解锁`,
    isUnlocked: () => true,
  },
  {
    id: 'angler',
    name: '垂钓达人',
    emoji: '◆',
    color: '#075985',
    bg: '#e0f2fe',
    unlockHint: '在绒溪鱼塘成功钓起至少 1 条鱼',
    isUnlocked: () => getTotalFishCaught() >= 1,
  },
  {
    id: 'farmer',
    name: '丰收庄主',
    emoji: '✦',
    color: '#92400e',
    bg: '#fef3c7',
    unlockHint: '在像素农场成功收获至少 1 份作物',
    isUnlocked: () => getFarmHarvestTotal() >= 1,
  },
  {
    id: 'botanist',
    name: '星露农庄主',
    emoji: '✦',
    color: '#9d174d',
    bg: '#fce7f3',
    unlockHint: '在像素农场累计丰收至少 6 次作物',
    isUnlocked: () => getFarmHarvestTotal() >= 6,
  },
  {
    id: 'chef',
    name: '暖炉大厨',
    emoji: '◆',
    color: '#9a3412',
    bg: '#ffedd5',
    unlockHint: '在像素烹饪厨房成功烹制至少 1 道料理',
    isUnlocked: () => loadCookingState().totalCooked >= 1,
  },
  {
    id: 'pet_lover',
    name: '萌宠知音',
    emoji: '★',
    color: '#be123c',
    bg: '#ffe4e6',
    unlockHint: '将专属像素萌宠的羁绊等级提升至 Lv.2 及以上',
    isUnlocked: () => loadPetBondState().level >= 2,
  },
  {
    id: 'photographer',
    name: '像素摄影师',
    emoji: '◆',
    color: '#115e59',
    bg: '#ccfbf1',
    unlockHint: '使用像素拍立得相机保存至少 1 张留念照片',
    isUnlocked: () => readPhotoAlbumCount() >= 1,
  },
  {
    id: 'treasure_hunter',
    name: '星穹寻宝王',
    emoji: '★',
    color: '#854d0e',
    bg: '#fef9c3',
    unlockHint: '解开第二章《星穹秘宝》四地星辰密码锁',
    isUnlocked: () => loadTreasureHuntState().solved,
  },
  {
    id: 'dorm_guardian',
    name: '午夜宿管王',
    emoji: '◆',
    color: '#3730a3',
    bg: '#e0e7ff',
    unlockHint: '在《躺平发育》赢下 1 局胜利或防守至第 2 波',
    isUnlocked: () => {
      const save = loadLyingFlatSave();
      return save.wins >= 1 || save.bestWave >= 2;
    },
  },
  {
    id: 'dungeon_hero',
    name: '深渊征服者',
    emoji: '★',
    color: '#6b21a8',
    bg: '#f3e8ff',
    unlockHint: '在地牢肉鸽发掘 1 件遗物或踏入深渊地牢探索',
    isUnlocked: () =>
      loadDiscoveredRelics().length >= 1 ||
      loadExplorationProgress().includes('dungeon') ||
      readHollowBossDefeated() ||
      loadDungeonClearRecords().length > 0,
  },
  {
    id: 'arcade_star',
    name: '游艺厅常客',
    emoji: '★',
    color: '#0f766e',
    bg: '#cffafe',
    unlockHint: EDITION.isPureGame ? '累计解锁至少 8 项全镇成就' : '累计解锁至少 8 项全站小镇成就',
    isUnlocked: () => getAchievementSummary().unlocked >= 8,
  },
  {
    id: 'town_legend',
    name: EDITION.isPureGame ? '福瑞小镇传奇' : '东东小镇传奇',
    emoji: '★',
    color: '#78350f',
    bg: '#fde68a',
    unlockHint: EDITION.isPureGame ? '累计解锁至少 16 项全镇成就' : '累计解锁至少 16 项全站小镇成就',
    isUnlocked: () => getAchievementSummary().unlocked >= 16,
  },
  {
    id: 'starlight_watcher',
    name: '星穹归航守望者',
    emoji: '★',
    color: '#451a03',
    bg: '#fef08a',
    unlockHint: '完成六大地区 36 幕主线终章《终章 · 第 404 号协议的终审》',
    isUnlocked: () => loadMainStoryState().finaleTitleUnlocked,
  },
] as const;

const TITLE_MAP: Readonly<Record<string, PassportTitleDef>> = Object.assign(
  Object.create(null) as Record<string, PassportTitleDef>,
  Object.fromEntries(PASSPORT_TITLES.map((t) => [t.id, t]))
);

const DEFAULT_TITLE: PassportTitleDef = PASSPORT_TITLES[0];

// ---------------------------------------------------------------------------
// 4. Equipped Title Persistence API
// ---------------------------------------------------------------------------

export function loadEquippedTitleId(): PassportTitleId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_TITLE.id;
    }
    const raw = window.localStorage.getItem(EQUIPPED_TITLE_STORAGE_KEY);
    if (!raw) return DEFAULT_TITLE.id;
    const trimmed = raw.trim();
    const matched = Object.prototype.hasOwnProperty.call(TITLE_MAP, trimmed)
      ? TITLE_MAP[trimmed]
      : undefined;
    if (matched) {
      return matched.id;
    }
    return DEFAULT_TITLE.id;
  } catch {
    return DEFAULT_TITLE.id;
  }
}

export function saveEquippedTitleId(titleId: string): PassportTitleId {
  const matched =
    typeof titleId === 'string' &&
    Object.prototype.hasOwnProperty.call(TITLE_MAP, titleId)
      ? TITLE_MAP[titleId]
      : undefined;
  const resolvedId: PassportTitleId =
    matched && matched.isUnlocked() ? matched.id : DEFAULT_TITLE.id;

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(EQUIPPED_TITLE_STORAGE_KEY, resolvedId);
      try {
        window.dispatchEvent(
          new CustomEvent('dongdong:equipped-title-changed', {
            detail: { titleId: resolvedId },
          })
        );
      } catch {
        // Ignore post-write event dispatch errors.
      }
    }
  } catch {
    // Storage quota or private-mode error: report the actually persisted title.
    return loadEquippedTitleId();
  }

  return resolvedId;
}

export function getEquippedTitle(): PassportTitleDef {
  const savedId = loadEquippedTitleId();
  const candidate = Object.prototype.hasOwnProperty.call(TITLE_MAP, savedId)
    ? TITLE_MAP[savedId]
    : undefined;
  if (candidate && candidate.isUnlocked()) {
    return candidate;
  }
  return DEFAULT_TITLE;
}

// ---------------------------------------------------------------------------
// 5. Explorer Rank Tiers & 6-Axis Radar Computation
// ---------------------------------------------------------------------------

export const EXPLORER_RANK_META: Readonly<Record<ExplorerRank, ExplorerRankMeta>> = {
  E: {
    rank: 'E',
    minScore: 0,
    nextScore: 50,
    label: '小镇萌新旅人',
    crestColor: '#475569',
    crestBg: '#e2e8f0',
    crestBorder: '#94a3b8',
  },
  D: {
    rank: 'D',
    minScore: 50,
    nextScore: 120,
    label: '暖炉初阶访客',
    crestColor: '#166534',
    crestBg: '#dcfce7',
    crestBorder: '#22c55e',
  },
  C: {
    rank: 'C',
    minScore: 120,
    nextScore: 200,
    label: '森林见习游侠',
    crestColor: '#075985',
    crestBg: '#e0f2fe',
    crestBorder: '#0284c7',
  },
  B: {
    rank: 'B',
    minScore: 200,
    nextScore: 300,
    label: '星野进阶旅人',
    crestColor: '#6b21a8',
    crestBg: '#f3e8ff',
    crestBorder: '#9333ea',
  },
  A: {
    rank: 'A',
    minScore: 300,
    nextScore: 400,
    label: '小镇资深冒险者',
    crestColor: '#9a3412',
    crestBg: '#ffedd5',
    crestBorder: '#ea580c',
  },
  S: {
    rank: 'S',
    minScore: 400,
    nextScore: 500,
    label: '黄金绒谷大师',
    crestColor: '#854d0e',
    crestBg: '#fef08a',
    crestBorder: '#ca8a04',
  },
  SSS: {
    rank: 'SSS',
    minScore: 500,
    nextScore: null,
    label: '星穹传奇探险家',
    crestColor: '#78350f',
    crestBg: '#fde047',
    crestBorder: '#d97706',
  },
};

function resolveExplorerRank(totalScore: number): ExplorerRank {
  if (totalScore >= 500) return 'SSS';
  if (totalScore >= 400) return 'S';
  if (totalScore >= 300) return 'A';
  if (totalScore >= 200) return 'B';
  if (totalScore >= 120) return 'C';
  if (totalScore >= 50) return 'D';
  return 'E';
}

/**
 * Computes the complete live 6-axis Adventurer Passport profile (`0..100` per axis,
 * `0..600` total score, Explorer Rank `E`..`SSS`, unlocked titles, coins, achievements).
 */
export function computePassportProfile(): PassportProfile {
  const meta = loadTownMeta();
  const farm = loadFarmSave();
  const cooking = loadCookingState();
  const petBond = loadPetBondState();
  const petLevelInfo = getPetLevelInfo(petBond.xp);
  const treasure = loadTreasureHuntState();
  const lyingFlat = loadLyingFlatSave();
  const relics = loadDiscoveredRelics();
  const explored = loadExplorationProgress();
  const hollowBossDefeated = readHollowBossDefeated();
  const photosSaved = readPhotoAlbumCount();
  const honeyCoins = getTownHoneyCoins();

  const allStatuses = getAllAchievementStatuses();
  const achievementsTotal = allStatuses.length;
  const achievementsUnlocked = allStatuses.filter((st) => st.unlocked).length;

  const farmHarvests = Math.max(meta.farmHarvests, farm.totalHarvested);
  const fishCaughtTotal = getTotalFishCaught();
  const fishSpeciesCount = getCanonicalUniqueFishCount(meta);
  const dishesCooked = cooking.totalCooked;
  const uniqueDishes = Object.values(cooking.cookedCounts).filter((c) => c > 0).length;
  const hotSpringSoaks = meta.hotSpringSoaks;
  const gachaOwnedCount = getCanonicalUniqueGachaCount(meta);
  const starsDiscovered = meta.discoveredStars.length;
  const relicsDiscovered = relics.length;
  const dormWins = lyingFlat.wins;
  const dormBestWave = lyingFlat.bestWave;
  const dormUpgrades =
    lyingFlat.startGoldLv +
    lyingFlat.doorArmorLv +
    lyingFlat.turretHasteLv +
    lyingFlat.powerBoostLv +
    (lyingFlat.startPowerLv || 0) +
    (lyingFlat.firstShieldLv || 0);
  const treasureCluesFound = treasure.foundClues.length;
  const treasureSolved = treasure.solved;

  // Cross-system mastery & 7-friend bond summary
  const loopState = loadGameplayLoopState();
  const freshCropStock = loopState.freshCropStock ?? 0;

  const arcadeSummary = getArcadeHubSummary(
    getCanonicalArcadeRosterIds(!EDITION.hasStudyFeatures)
  );
  const arcadePlayedGames = arcadeSummary.playedGames;
  const arcadeTotalStars = arcadeSummary.totalStars;

  const dungeonRecords = loadDungeonClearRecords();
  const dungeonClearedCount = dungeonRecords.length;
  let dungeonBestGrade: string | null = null;
  let bestGradeRank = 0;
  for (const rec of dungeonRecords) {
    const grade = computeDungeonRunGrade(rec).grade;
    const rankVal = DUNGEON_GRADE_ORDER[grade] ?? 0;
    if (rankVal > bestGradeRank) {
      bestGradeRank = rankVal;
      dungeonBestGrade = grade;
    }
  }

  const mainStoryState = loadMainStoryState();
  const mainStoryTotalActs = ALL_STORY_NODES.length;
  const mainStoryActsCleared = mainStoryState.completedNodeIds.length;

  const friendBonds: readonly PassportFriendBondEntry[] = FRIEND_BOND_IDS.map((fid) => {
    const info = getFriendBondInfo(fid);
    const def = FRIEND_BOND_PROFILES[fid];
    return {
      id: fid,
      shortName: def.shortName,
      accent: def.accent,
      level: info.level,
      isMaxBond: info.isMax || info.level >= 5,
      maxBondTitle: def.maxBondTitle,
    };
  });
  const totalFriends = FRIEND_BOND_IDS.length;
  const maxBondFriends = friendBonds.filter((f) => f.isMaxBond).length;

  // Pillar 1: 田园生活 (farm harvests, fish species, cooking, hot spring — totals 100 pts)
  const farmScore =
    Math.min(28, (farmHarvests / 10) * 28) + (farm.hasSprinkler ? 7 : 0);
  const fishScore = Math.min(25, (fishSpeciesCount / 8) * 25);
  const cookingScore = Math.min(
    25,
    (dishesCooked / 6) * 15 + (uniqueDishes / 4) * 10
  );
  const hotSpringScore = Math.min(15, (hotSpringSoaks / 3) * 15);
  const pastoralScore = clampScore(
    farmScore + fishScore + cookingScore + hotSpringScore
  );

  // Pillar 2: 地牢肉鸽 (relics, boss/dungeon exploration)
  const relicScore = Math.min(55, (relicsDiscovered / 8) * 55);
  const dungeonEntryScore = explored.includes('dungeon') || dungeonClearedCount > 0 ? 15 : 0;
  const bossDefeated = hollowBossDefeated || dungeonClearedCount > 0;
  const bossScore = bossDefeated ? 25 : 0;
  const loreBonus = Math.min(
    5,
    (explored.includes('dressup') ? 2 : 0) +
      (explored.includes('bookshelf') || explored.includes('desk') ? 3 : 0)
  );
  const dungeonScore = clampScore(
    relicScore + dungeonEntryScore + bossScore + loreBonus
  );

  // Pillar 3: 躺平宿舍 (wins, waves, permanent upgrades)
  const dormWinScore = Math.min(40, (dormWins / 3) * 40);
  const dormWaveScore = Math.min(30, (dormBestWave / 5) * 30);
  const dormUpgradeScore = Math.min(30, (dormUpgrades / 8) * 30);
  const dormScore = clampScore(dormWinScore + dormWaveScore + dormUpgradeScore);

  // Pillar 4: 街机游艺 (arcade achievements, live high-score progress & mastery star floor)
  const arcadeStatuses = allStatuses.filter((st) => st.def.category === 'arcade');
  const arcadeUnlocked = arcadeStatuses.filter((st) => st.unlocked).length;
  const arcadeAvgPct =
    arcadeStatuses.length > 0
      ? arcadeStatuses.reduce((sum, st) => sum + st.pct, 0) / arcadeStatuses.length
      : 0;
  const arcadeBaseScore = clampScore(
    Math.min(70, (arcadeUnlocked / Math.max(1, arcadeStatuses.length)) * 70) +
      (arcadeAvgPct / 100) * 30
  );
  const arcadeMasteryFloor =
    arcadeTotalStars > 0 || arcadePlayedGames > 0
      ? Math.min(45, arcadeTotalStars * 6 + arcadePlayedGames * 2)
      : 0;
  const arcadeScore = Math.max(arcadeBaseScore, arcadeMasteryFloor);
  const arcadeDetail =
    arcadeTotalStars > 0 || arcadePlayedGames > 0
      ? `已游玩 ${arcadePlayedGames} 款 · ★${arcadeTotalStars} · 街机成就 ${arcadeUnlocked}/${arcadeStatuses.length}`
      : `街机成就 ${arcadeUnlocked}/${arcadeStatuses.length}`;

  // Pillar 5: 收藏图鉴 (gachapon, constellations, photos, treasure clues)
  const gachaScore = Math.min(35, (gachaOwnedCount / 8) * 35);
  const starScore = Math.min(30, (starsDiscovered / 6) * 30);
  const photoScore = Math.min(15, (photosSaved / 4) * 15);
  const treasureScore = Math.min(
    20,
    treasureCluesFound * 3 + (treasureSolved ? 8 : 0)
  );
  const collectionScore = clampScore(
    gachaScore + starScore + photoScore + treasureScore
  );

  // Pillar 6: 萌宠羁绊 (pet level & care actions)
  const totalCareActions =
    petBond.feedsCount + petBond.brushesCount + petBond.playsCount;
  const petLevelScore = Math.min(
    70,
    ((petBond.level - 1) / 7) * 60 + (petBond.xp > 0 || petBond.level > 1 ? 10 : 0)
  );
  const petCareScore = Math.min(30, (totalCareActions / 12) * 30);
  const petScore = clampScore(petLevelScore + petCareScore);

  const axes: readonly PassportRadarAxis[] = [
    {
      key: 'pastoral',
      label: '田园生活',
      emoji: '✦',
      score: pastoralScore,
      detail: `丰收 ${farmHarvests} · 鱼种 ${fishSpeciesCount} · 料理 ${dishesCooked} · 温泉 ${hotSpringSoaks}`,
    },
    {
      key: 'dungeon',
      label: '地牢肉鸽',
      emoji: '★',
      score: dungeonScore,
      detail: `遗物 ${relicsDiscovered} 件${bossDefeated ? ' · 首领已克' : ''}`,
    },
    {
      key: 'dorm',
      label: '躺平宿舍',
      emoji: '◆',
      score: dormScore,
      detail: `胜场 ${dormWins} · 最高 ${dormBestWave} 波 · 强化 ${dormUpgrades} 级`,
    },
    {
      key: 'arcade',
      label: '街机游艺',
      emoji: '★',
      score: arcadeScore,
      detail: arcadeDetail,
    },
    {
      key: 'collection',
      label: '收藏图鉴',
      emoji: '◆',
      score: collectionScore,
      detail: `扭蛋 ${gachaOwnedCount} · 星座 ${starsDiscovered} · 照片 ${photosSaved}`,
    },
    {
      key: 'pet',
      label: '萌宠羁绊',
      emoji: '✦',
      score: petScore,
      detail: `Lv.${petBond.level} · 互动 ${totalCareActions} 次`,
    },
  ];

  const totalScore = axes.reduce((sum, axis) => sum + axis.score, 0);
  const rank = resolveExplorerRank(totalScore);
  const rankMeta = EXPLORER_RANK_META[rank];
  const unlockedTitleCount = PASSPORT_TITLES.filter((t) => t.isUnlocked()).length;
  const equippedTitle = getEquippedTitle();

  return {
    axes,
    totalScore,
    maxScore: 600,
    rank,
    rankMeta,
    honeyCoins,
    achievementsUnlocked,
    achievementsTotal,
    unlockedTitleCount,
    totalTitleCount: PASSPORT_TITLES.length,
    equippedTitle,
    petLevel: petLevelInfo.level,
    petBondTitle: petLevelInfo.title,
    petBondEmoji: sanitizePassportGlyph(petLevelInfo.titleEmoji, '★'),
    mastery: {
      freshCropStock,
      arcadePlayedGames,
      arcadeTotalStars,
      dungeonClearedCount,
      dungeonBestGrade,
      mainStoryActsCleared,
      mainStoryTotalActs,
      maxBondFriends,
      totalFriends,
      uniqueDishesCooked: uniqueDishes,
    },
    friendBonds,
    stats: {
      farmHarvests,
      fishCaughtTotal,
      fishSpeciesCount,
      dishesCooked,
      hotSpringSoaks,
      photosSaved,
      gachaOwnedCount,
      starsDiscovered,
      relicsDiscovered,
      dormWins,
      dormBestWave,
      treasureCluesFound,
      treasureSolved,
    },
  };
}
