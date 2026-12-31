/**
 * Unified Global Achievements & Claimable Honey Coin Rewards system for
 * 《东东的小屋》 (53 achievements across Leisure Life, Dungeon Roguelike,
 * Lying Flat Dormitory, and Arcade Mastery).
 *
 * Reads live progress directly from each subsystem's persistent state and
 * stores claimed achievement IDs in `localStorage` under
 * `'dongdong_claimed_ach_v1'`, depositing rewards into the unified Town Honey
 * Coin wallet via `addTownHoneyCoins()`.
 */

import { EDITION } from './editionConfig';
import { loadExplorationProgress } from './character';
import { loadDiscoveredRelics } from './dungeonRelics';
import { loadDungeonClearRecords } from './dungeonClearRecords';
import { getHallOfGodsSummary } from './hallOfGods';
import { loadFarmSave } from './farmState';
import { getFriendBondSummary } from './friendBonding';
import { loadLyingFlatSave } from './lyingFlatTypes';
import { loadPetBondState } from './petBonding';
import { loadTreasureHuntState } from './townTreasureHunt';
import {
  getCanonicalUniqueFishCount,
  getCanonicalUniqueGachaCount,
  getTownHoneyCoins,
  loadTownMeta,
  tryAddTownHoneyCoins,
} from './townEconomy';

// ---------------------------------------------------------------------------
// 1. Public Types & Storage Constants
// ---------------------------------------------------------------------------

export type AchievementCategory = 'life' | 'dungeon' | 'dorm' | 'arcade';

export interface TownAchievementDef {
  id: string;
  category: AchievementCategory;
  emoji: string;
  title: string;
  desc: string;
  rewardCoins: number;
  target: number;
  getProgress: () => number;
}

export interface AchievementCategoryMeta {
  readonly id: AchievementCategory;
  readonly label: string;
  readonly emoji: string;
  readonly accent: string;
  readonly badgeBg: string;
  readonly badgeText: string;
  readonly badgeBorder: string;
}

export interface AchievementSummary {
  total: number;
  unlocked: number;
  claimed: number;
  unclaimedReady: number;
  unclaimedCoins: number;
}

export interface AchievementStatus {
  def: TownAchievementDef;
  progress: number;
  clampedProgress: number;
  pct: number;
  unlocked: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface ClaimAchievementResult {
  ok: boolean;
  alreadyClaimed?: boolean;
  notUnlocked?: boolean;
  notFound?: boolean;
  achievement?: TownAchievementDef;
  coinsEarned: number;
  coinsTotal: number;
  claimedIds: string[];
}

export interface ClaimAllAchievementsResult {
  ok?: boolean;
  claimedCount: number;
  coinsEarned: number;
  coinsTotal: number;
  claimedIds: string[];
  newlyClaimedIds: string[];
}

export const CLAIMED_ACHIEVEMENTS_STORAGE_KEY = 'dongdong_claimed_ach_v1';

const HOLLOW_SAVE_STORAGE_KEY = 'dongdong_hollow_save_v1';
const SKYRUNNER_BEST_STORAGE_KEY = 'dongdong_skyrunner3d_best_v1';
const MINESWEEPER_BEST_STORAGE_KEY = 'dongdong_minesweeper_best_v1';
const RHYTHM_BEST_STORAGE_KEY = 'dongdong_rhythm_best_v1';
const BREAKOUT_BEST_STORAGE_KEY = 'dongdong_breakout_best_v1';
const GOMOKU_STATS_STORAGE_KEY = 'dongdong_gomoku_stats_v1';
const FURRY2048_BEST_STORAGE_KEY = 'dongdong_furry2048_best_v1';
const NEONSNAKE_BEST_STORAGE_KEY = 'dongdong_neonsnake_best_v1';
const GALAGA_BEST_STORAGE_KEY = 'dongdong_galaga_best_v1';
const TETRIS_BEST_STORAGE_KEY = 'dongdong_tetris_best_v1';
const PHOTO_ALBUM_STORAGE_KEY = 'dongdong_photo_album_v1';
const COOKING_STORAGE_KEY = 'dongdong_cooking_v1';
const ARCHERY_BEST_STORAGE_KEY = 'dongdong_archery_best_v1';
const MONOPOLY_BEST_STORAGE_KEY = 'dongdong_monopoly_best_v1';
const WHACK_BEST_STORAGE_KEY = 'dongdong_whack_best_v1';
const MAHJONG_BEST_STORAGE_KEY = 'dongdong_mahjong_best_v1';
const RACER_BEST_STORAGE_KEY = 'dongdong_racer_best_v1';
const CSQUIZ_BEST_STORAGE_KEY = 'dongdong_csquiz_best_v1';
const CIPHER_VAULT_STORAGE_KEY = 'dongdong_cipher_vault_v1';
const BUBBLE_BEST_STORAGE_KEY = 'dongdong_bubble_best_v1';

export const ACHIEVEMENT_CATEGORIES: readonly AchievementCategoryMeta[] = [
  {
    id: 'life',
    label: '休闲生活',
    emoji: '◆',
    accent: '#22c55e',
    badgeBg: 'rgba(22, 163, 74, 0.16)',
    badgeText: '#15803d',
    badgeBorder: 'rgba(22, 163, 74, 0.42)',
  },
  {
    id: 'dungeon',
    label: '地牢肉鸽',
    emoji: '◆',
    accent: '#a855f7',
    badgeBg: 'rgba(147, 51, 234, 0.14)',
    badgeText: '#7e22ce',
    badgeBorder: 'rgba(147, 51, 234, 0.38)',
  },
  {
    id: 'dorm',
    label: '躺平宿舍',
    emoji: '◆',
    accent: '#6366f1',
    badgeBg: 'rgba(79, 70, 229, 0.14)',
    badgeText: '#4338ca',
    badgeBorder: 'rgba(79, 70, 229, 0.38)',
  },
  {
    id: 'arcade',
    label: '游艺大师',
    emoji: '◆',
    accent: '#f59e0b',
    badgeBg: 'rgba(217, 119, 6, 0.16)',
    badgeText: '#b45309',
    badgeBorder: 'rgba(217, 119, 6, 0.42)',
  },
] as const;

export const ACHIEVEMENT_CATEGORY_MAP: Readonly<
  Record<AchievementCategory, AchievementCategoryMeta>
> = {
  life: ACHIEVEMENT_CATEGORIES[0],
  dungeon: ACHIEVEMENT_CATEGORIES[1],
  dorm: ACHIEVEMENT_CATEGORIES[2],
  arcade: ACHIEVEMENT_CATEGORIES[3],
};

// ---------------------------------------------------------------------------
// 2. Safe Live Progress Readers
// ---------------------------------------------------------------------------

interface HollowSaveSnapshot {
  bossDefeated: boolean;
}

function readHollowSaveSnapshot(): HollowSaveSnapshot {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { bossDefeated: false };
    }
    const raw = window.localStorage.getItem(HOLLOW_SAVE_STORAGE_KEY);
    if (!raw) return { bossDefeated: false };
    const parsed = JSON.parse(raw) as Partial<HollowSaveSnapshot> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { bossDefeated: false };
    }
    return { bossDefeated: parsed.bossDefeated === true };
  } catch {
    return { bossDefeated: false };
  }
}

function readSkyRunnerBestDistance(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(SKYRUNNER_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0) {
      return Math.floor(asNum);
    }
    const parsed = JSON.parse(raw) as { bestDistance?: unknown } | null;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.bestDistance === 'number' &&
      Number.isFinite(parsed.bestDistance)
    ) {
      return Math.max(0, Math.floor(parsed.bestDistance));
    }
    return 0;
  } catch {
    return 0;
  }
}

interface MinesweeperBestSnapshot {
  easy?: number;
  medium?: number;
  hard?: number;
  nightmare?: number;
}

function readMinesweeperBestSnapshot(): MinesweeperBestSnapshot {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(MINESWEEPER_BEST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: MinesweeperBestSnapshot = {};
    for (const key of ['easy', 'medium', 'hard', 'nightmare'] as const) {
      const val = parsed[key];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        out[key] = val;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function getFarmHarvestTotal(): number {
  const metaHarvests = loadTownMeta().farmHarvests;
  const farmHarvests = loadFarmSave().totalHarvested;
  return Math.max(metaHarvests, farmHarvests);
}

function getTotalFishCaught(): number {
  const caughtMap = loadTownMeta().caughtFish;
  return Object.values(caughtMap).reduce((sum, count) => sum + Math.max(0, count), 0);
}

function getUniqueFishCount(): number {
  return getCanonicalUniqueFishCount();
}

function getUniqueGachaCount(): number {
  return getCanonicalUniqueGachaCount();
}

function readRhythmClearedCount(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(RHYTHM_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    let count = 0;
    for (const entry of Object.values(parsed)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const rec = entry as Record<string, unknown>;
      const hasPositiveScore =
        (typeof rec.bestScore === 'number' && Number.isFinite(rec.bestScore) && rec.bestScore > 0) ||
        (typeof rec.score === 'number' && Number.isFinite(rec.score) && rec.score > 0);
      const hasValidRank =
        (typeof rec.bestRank === 'string' && rec.bestRank.trim().length > 0) ||
        (typeof rec.rank === 'string' && rec.rank.trim().length > 0);
      if (hasPositiveScore || hasValidRank) {
        count += 1;
      }
    }
    return count;
  } catch {
    return 0;
  }
}

function readBreakoutMaxStage(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(BREAKOUT_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { maxStage?: unknown } | null;
    if (parsed && typeof parsed.maxStage === 'number' && Number.isFinite(parsed.maxStage)) {
      return Math.max(0, Math.floor(parsed.maxStage));
    }
    return 0;
  } catch {
    return 0;
  }
}

function readGomokuTotalWins(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(GOMOKU_STATS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { totalWins?: unknown; wins?: unknown } | null;
    const val = parsed?.totalWins ?? parsed?.wins;
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.max(0, Math.floor(val));
    }
    return 0;
  } catch {
    return 0;
  }
}

function readFurry2048BestTile(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(FURRY2048_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { highestTile?: unknown; bestTile?: unknown } | null;
    const val = parsed?.highestTile ?? parsed?.bestTile;
    if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.floor(val));
    return 0;
  } catch {
    return 0;
  }
}

function readNeonSnakeMaxLen(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(NEONSNAKE_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Record<string, { maxLength?: unknown }> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    let best = 0;
    for (const entry of Object.values(parsed)) {
      if (entry && typeof entry.maxLength === 'number' && Number.isFinite(entry.maxLength)) {
        best = Math.max(best, Math.floor(entry.maxLength));
      }
    }
    return best;
  } catch {
    return 0;
  }
}

function readGalagaMaxWave(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(GALAGA_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { maxWave?: unknown } | null;
    if (parsed && typeof parsed.maxWave === 'number' && Number.isFinite(parsed.maxWave)) {
      return Math.max(0, Math.floor(parsed.maxWave));
    }
    return 0;
  } catch {
    return 0;
  }
}

function readTetrisMaxLines(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(TETRIS_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { maxLines?: unknown } | null;
    if (parsed && typeof parsed.maxLines === 'number' && Number.isFinite(parsed.maxLines)) {
      return Math.max(0, Math.floor(parsed.maxLines));
    }
    return 0;
  } catch {
    return 0;
  }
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

function readTotalCookedDishes(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(COOKING_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { totalCooked?: unknown } | null;
    if (parsed && typeof parsed.totalCooked === 'number' && Number.isFinite(parsed.totalCooked)) {
      return Math.max(0, Math.floor(parsed.totalCooked));
    }
    return 0;
  } catch {
    return 0;
  }
}

function readArcheryBestBullseyes(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(ARCHERY_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { bestBullseyes?: unknown } | null;
    if (parsed && typeof parsed.bestBullseyes === 'number' && Number.isFinite(parsed.bestBullseyes)) {
      return Math.max(0, Math.floor(parsed.bestBullseyes));
    }
    return 0;
  } catch {
    return 0;
  }
}

function readMonopolyWins(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(MONOPOLY_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { wins?: unknown } | null;
    if (parsed && typeof parsed.wins === 'number' && Number.isFinite(parsed.wins)) {
      return Math.max(0, Math.floor(parsed.wins));
    }
    return 0;
  } catch {
    return 0;
  }
}

function readWhackBestCombo(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(WHACK_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { bestCombo?: unknown } | null;
    if (parsed && typeof parsed.bestCombo === 'number' && Number.isFinite(parsed.bestCombo)) {
      return Math.max(0, Math.floor(parsed.bestCombo));
    }
    return 0;
  } catch {
    return 0;
  }
}

function readMahjongClears(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(MAHJONG_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Record<string, { clears?: unknown }> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    let total = 0;
    for (const entry of Object.values(parsed)) {
      if (entry && typeof entry.clears === 'number' && Number.isFinite(entry.clears)) {
        total += Math.max(0, Math.floor(entry.clears));
      }
    }
    return total;
  } catch {
    return 0;
  }
}

function readRacerFinishedTracks(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(RACER_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Record<
      string,
      { bestTimeSec?: unknown; bestTime?: unknown }
    > | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    return Object.values(parsed).filter((e) => {
      if (!e || typeof e !== 'object') return false;
      const t = e.bestTimeSec ?? e.bestTime;
      return typeof t === 'number' && Number.isFinite(t) && t > 0;
    }).length;
  } catch {
    return 0;
  }
}

function readCsQuizTotalCorrect(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(CSQUIZ_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { totalCorrect?: unknown } | null;
    if (parsed && typeof parsed.totalCorrect === 'number' && Number.isFinite(parsed.totalCorrect)) {
      return Math.max(0, Math.floor(parsed.totalCorrect));
    }
    return 0;
  } catch {
    return 0;
  }
}

function normalizeCipherVaultId(id: unknown): number | null {
  if (typeof id === 'number') {
    return Number.isInteger(id) && id >= 1 && id <= 6 ? id : null;
  }
  if (typeof id === 'string') {
    const trimmed = id.trim();
    if (/^[1-6]$/.test(trimmed)) {
      return Number(trimmed);
    }
  }
  return null;
}

function readCipherVaultClears(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(CIPHER_VAULT_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { cleared?: unknown; clearedIds?: unknown } | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    const rawList = Array.isArray(parsed.clearedIds)
      ? parsed.clearedIds
      : Array.isArray(parsed.cleared)
        ? parsed.cleared
        : null;
    if (rawList) {
      const uniqueIds = new Set<number>();
      for (const item of rawList) {
        const validId = normalizeCipherVaultId(item);
        if (validId !== null) {
          uniqueIds.add(validId);
        }
      }
      return uniqueIds.size;
    }
    if (parsed.cleared && typeof parsed.cleared === 'object' && !Array.isArray(parsed.cleared)) {
      const obj = parsed.cleared as Record<string, unknown>;
      const uniqueIds = new Set<number>();
      for (const k of Object.keys(obj)) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        const cid = normalizeCipherVaultId(k);
        if (cid !== null && obj[k] === true) {
          uniqueIds.add(cid);
        }
      }
      return uniqueIds.size;
    }
    return 0;
  } catch {
    return 0;
  }
}

function readBubbleMaxStage(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(BUBBLE_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { maxStage?: unknown } | null;
    if (parsed && typeof parsed.maxStage === 'number' && Number.isFinite(parsed.maxStage)) {
      return Math.max(0, Math.floor(parsed.maxStage));
    }
    return 0;
  } catch {
    return 0;
  }
}

interface HallOfGodsSnapshot {
  litCount: number;
  radiantCount: number;
}

function readHallOfGodsSnapshot(): HallOfGodsSnapshot {
  try {
    const summary = getHallOfGodsSummary();
    return {
      litCount: summary.attunedCount,
      radiantCount: summary.radiantCount,
    };
  } catch {
    return { litCount: 0, radiantCount: 0 };
  }
}

function readDungeonMaxBindingsCleared(): number {
  const records = loadDungeonClearRecords();
  let best = 0;
  for (const r of records) {
    const len = Array.isArray(r.bindings) ? r.bindings.length : 0;
    if (len > best) best = len;
  }
  return best;
}

function hasDungeonRadiantClear(): boolean {
  const records = loadDungeonClearRecords();
  for (const r of records) {
    if (Array.isArray(r.bindings) && r.bindings.includes('radiant')) {
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// 3. 53 Global Achievements
// ---------------------------------------------------------------------------

export const TOWN_ACHIEVEMENTS: readonly TownAchievementDef[] = [
  // ==================== 休闲生活 (life, 6) ====================
  {
    id: 'life_first_harvest',
    category: 'life',
    emoji: '◆',
    title: '初次丰收',
    desc: '在像素农场成功收获你的第 1 份成熟作物。',
    rewardCoins: 15,
    target: 1,
    getProgress: () => getFarmHarvestTotal(),
  },
  {
    id: 'life_farm_tycoon',
    category: 'life',
    emoji: '◆',
    title: '农场大亨',
    desc: '累计在像素农场收获 10 次香甜作物。',
    rewardCoins: 40,
    target: 10,
    getProgress: () => getFarmHarvestTotal(),
  },
  {
    id: 'life_auto_sprinkler',
    category: 'life',
    emoji: '◆',
    title: '自动农业',
    desc: '在像素农场购置永久自动洒水器，解放双手。',
    rewardCoins: 35,
    target: 1,
    getProgress: () => (loadFarmSave().hasSprinkler ? 1 : 0),
  },
  {
    id: 'life_fishing_novice',
    category: 'life',
    emoji: '◆',
    title: '钓鱼新手',
    desc: '在绒溪鱼塘甩竿并成功钓起第 1 条像素鱼。',
    rewardCoins: 15,
    target: 1,
    getProgress: () => getTotalFishCaught(),
  },
  {
    id: 'life_fish_codex',
    category: 'life',
    emoji: '◆',
    title: '鱼塘图鉴家',
    desc: '在绒溪鱼塘收集并点亮 5 种不同鱼类图鉴。',
    rewardCoins: 45,
    target: 5,
    getProgress: () => getUniqueFishCount(),
  },
  {
    id: 'life_hotspring_regular',
    category: 'life',
    emoji: '◆',
    title: '温泉常客',
    desc: '在樱花温泉享受 2 次雾气氤氲的疗愈泡汤。',
    rewardCoins: 25,
    target: 2,
    getProgress: () => loadTownMeta().hotSpringSoaks,
  },
  {
    id: 'life_starlight_treasure',
    category: 'life',
    emoji: '◆',
    title: '星穹寻宝大师',
    desc: '集齐四地星穹铭文线索，成功解开第二章星穹秘宝机关。',
    rewardCoins: 60,
    target: 1,
    getProgress: () => (loadTreasureHuntState().solved ? 1 : 0),
  },
  {
    id: 'life_flower_hybridist',
    category: 'life',
    emoji: '◆',
    title: '丰收园艺家',
    desc: '在像素农场累计收获 8 次香甜成熟的像素作物。',
    rewardCoins: 35,
    target: 8,
    getProgress: () => getFarmHarvestTotal(),
  },
  {
    id: 'life_pixel_photographer',
    category: 'life',
    emoji: '◆',
    title: '小镇留念摄影师',
    desc: '使用像素拍立得相机抓拍并保存第 1 张留念照片至小镇相册。',
    rewardCoins: 20,
    target: 1,
    getProgress: () => readPhotoAlbumCount(),
  },
  {
    id: 'life_pixel_chef',
    category: 'life',
    emoji: '◆',
    title: '绒炉暖心大厨',
    desc: '在像素烹饪厨房成功烹制并出锅第 1 道美味像素料理。',
    rewardCoins: 25,
    target: 1,
    getProgress: () => readTotalCookedDishes(),
  },
  {
    id: 'friends_gift_7',
    category: 'life',
    emoji: '◆',
    title: '七友暖茶打卡',
    desc: '向全部 7 位小镇亲友（东东、脆脆鲨、溟溯、萧羽、拉面、RF崔铭哲、凌巽）递茶或送礼打卡。',
    rewardCoins: 60,
    target: 7,
    getProgress: () => getFriendBondSummary().giftedUniqueCount,
  },
  {
    id: 'friends_bond_max',
    category: 'life',
    emoji: '◆',
    title: '金色满级羁绊',
    desc: '与任意一位小镇亲友的深度羁绊达到满级 Lv.5，解锁专属金色称号与手札。',
    rewardCoins: 80,
    target: 1,
    getProgress: () => getFriendBondSummary().maxBondCount,
  },

  // ==================== 地牢肉鸽 (dungeon, 6) ====================
  {
    id: 'dungeon_first_relic',
    category: 'dungeon',
    emoji: '◆',
    title: '遗物初见',
    desc: '在地牢肉鸽冒险中拾取并点亮第 1 件奇珍遗物。',
    rewardCoins: 20,
    target: 1,
    getProgress: () => loadDiscoveredRelics().length,
  },
  {
    id: 'dungeon_relic_collector',
    category: 'dungeon',
    emoji: '◆',
    title: '遗物收藏家',
    desc: '累计发掘并点亮 5 件不同地牢肉鸽遗物图鉴。',
    rewardCoins: 55,
    target: 5,
    getProgress: () => loadDiscoveredRelics().length,
  },
  {
    id: 'dungeon_dressup_star',
    category: 'life',
    emoji: '◆',
    title: '换装达人',
    desc: '在角色工坊为你的福瑞冒险者定制过专属造型。',
    rewardCoins: 15,
    target: 1,
    getProgress: () => (loadExplorationProgress().includes('dressup') ? 1 : 0),
  },
  {
    id: 'dungeon_pet_bond',
    category: 'life',
    emoji: '◆',
    title: '萌宠知音',
    desc: '在小屋中与你的专属像素萌宠完成暖心互动。',
    rewardCoins: 15,
    target: 1,
    getProgress: () => {
      if (loadExplorationProgress().includes('pet')) return 1;
      const pet = loadPetBondState();
      return pet.feedsCount + pet.brushesCount + pet.playsCount > 0 || pet.xp > 0 ? 1 : 0;
    },
  },
  {
    id: 'dungeon_knowledge_seeker',
    category: 'life',
    emoji: '◆',
    title: EDITION.hasStudyFeatures ? '知识探索者' : '小屋探秘者',
    desc: EDITION.hasStudyFeatures
      ? '探索小屋书架或书桌，翻阅珍藏的知识档案。'
      : '探索小屋书架或书桌，翻阅小镇百科与冒险手账。',
    rewardCoins: 20,
    target: 1,
    getProgress: () => {
      const explored = loadExplorationProgress();
      return explored.includes('bookshelf') || explored.includes('desk') ? 1 : 0;
    },
  },
  {
    id: 'dungeon_abyss_conqueror',
    category: 'dungeon',
    emoji: '◆',
    title: '深渊征服者',
    desc: '勇敢踏入神秘地牢秘境，或成功击败深渊首领。',
    rewardCoins: 60,
    target: 1,
    getProgress: () => {
      const hollow = readHollowSaveSnapshot();
      const explored = loadExplorationProgress();
      return hollow.bossDefeated ||
        loadDungeonClearRecords().length > 0 ||
        explored.includes('dungeon')
        ? 1
        : 0;
    },
  },
  {
    id: 'bindings_first',
    category: 'dungeon',
    emoji: '◆',
    title: '初启神居束缚',
    desc: '携带任意 1 枚及以上神居束缚契约成功通关深渊地牢。',
    rewardCoins: 45,
    target: 1,
    getProgress: () => (readDungeonMaxBindingsCleared() >= 1 ? 1 : 0),
  },
  {
    id: 'bindings_four',
    category: 'dungeon',
    emoji: '◆',
    title: '神居四锁大师',
    desc: '单局同时携带至少 4 枚神居束缚契约征服深渊地牢。',
    rewardCoins: 100,
    target: 4,
    getProgress: () => readDungeonMaxBindingsCleared(),
  },
  {
    id: 'bindings_radiant',
    category: 'dungeon',
    emoji: '◆',
    title: '辐辉传说',
    desc: '开启 1 辐辉之锁通关深渊地牢，或在众神殿堂达成任意 Boss 辐辉无伤。',
    rewardCoins: 120,
    target: 1,
    getProgress: () =>
      hasDungeonRadiantClear() || readHallOfGodsSnapshot().radiantCount >= 1 ? 1 : 0,
  },
  {
    id: 'hall_of_gods_6',
    category: 'dungeon',
    emoji: '◆',
    title: '众神殿堂初辉',
    desc: '在众神殿堂成功挑战并点亮 6 座生态 Boss 雕像。',
    rewardCoins: 55,
    target: 6,
    getProgress: () => readHallOfGodsSnapshot().litCount,
  },
  {
    id: 'hall_of_gods_24',
    category: 'dungeon',
    emoji: '◆',
    title: '万神殿堂大满贯',
    desc: '在众神殿堂点亮全部 24 座生态 Boss 雕像，登顶深渊众神之巅。',
    rewardCoins: 150,
    target: 24,
    getProgress: () => readHallOfGodsSnapshot().litCount,
  },
  {
    id: 'hall_of_gods_radiant',
    category: 'dungeon',
    emoji: '◆',
    title: '殿堂辐辉无伤',
    desc: '在众神殿堂以辐辉难度（一击必杀）无伤击败任意一位生态 Boss。',
    rewardCoins: 90,
    target: 1,
    getProgress: () => readHallOfGodsSnapshot().radiantCount,
  },

  // ==================== 躺平宿舍 (dorm, 6) ====================
  {
    id: 'dorm_midnight_survivor',
    category: 'dorm',
    emoji: '◆',
    title: '午夜幸存者',
    desc: '在《躺平发育：猛鬼宿舍》中赢下第 1 场胜利。',
    rewardCoins: 25,
    target: 1,
    getProgress: () => loadLyingFlatSave().wins,
  },
  {
    id: 'dorm_warden_slayer',
    category: 'dorm',
    emoji: '◆',
    title: '宿管战神',
    desc: '在《躺平发育：猛鬼宿舍》中累计赢下 3 场胜利。',
    rewardCoins: 60,
    target: 3,
    getProgress: () => loadLyingFlatSave().wins,
  },
  {
    id: 'dorm_wave_defender',
    category: 'dorm',
    emoji: '◆',
    title: '狂潮抵御者',
    desc: '在猛鬼宿舍坚守防线，最高波次达到第 2 波及以上。',
    rewardCoins: 30,
    target: 2,
    getProgress: () => loadLyingFlatSave().bestWave,
  },
  {
    id: 'dorm_honey_collector',
    category: 'dorm',
    emoji: '◆',
    title: '蜜罐收藏家',
    desc: `${EDITION.isPureGame ? '全镇' : '全站'}通用蜜罐币余额达到 100 枚。`,
    rewardCoins: 30,
    target: 100,
    getProgress: () => loadLyingFlatSave().honeyCoins,
  },
  {
    id: 'dorm_shop_upgrader',
    category: 'dorm',
    emoji: '◆',
    title: '宿舍强化师',
    desc: '在蜜罐币商店累计购买 2 级永久宿舍强化属性。',
    rewardCoins: 35,
    target: 2,
    getProgress: () => {
      const save = loadLyingFlatSave();
      return (
        save.startGoldLv +
        save.doorArmorLv +
        save.turretHasteLv +
        save.powerBoostLv +
        (save.startPowerLv || 0) +
        (save.firstShieldLv || 0)
      );
    },
  },
  {
    id: 'dorm_gacha_player',
    category: 'dorm',
    emoji: '◆',
    title: '扭蛋玩家',
    desc: '在风语酒馆转动幸运扭蛋机至少 1 次，开启收藏之旅。',
    rewardCoins: 20,
    target: 1,
    getProgress: () => {
      const meta = loadTownMeta();
      const uniqueOwned = getUniqueGachaCount();
      return Math.max(meta.gachaSpins, uniqueOwned >= 4 ? 1 : 0);
    },
  },

  // ==================== 游艺大师 (arcade, 6) ====================
  {
    id: 'arcade_sky_takeoff',
    category: 'arcade',
    emoji: '◆',
    title: '星穹起飞',
    desc: '在 3D 星穹跑酷中单局冲刺突破 100 米。',
    rewardCoins: 20,
    target: 100,
    getProgress: () => readSkyRunnerBestDistance(),
  },
  {
    id: 'arcade_sky_ace',
    category: 'arcade',
    emoji: '◆',
    title: '星穹王牌',
    desc: '在 3D 星穹跑酷中单局冲刺突破 500 米。',
    rewardCoins: 55,
    target: 500,
    getProgress: () => readSkyRunnerBestDistance(),
  },
  {
    id: 'arcade_minesweeper_rookie',
    category: 'arcade',
    emoji: '◆',
    title: '扫雷新星',
    desc: '在福瑞扫雷中任意难度成功清盘通关一次。',
    rewardCoins: 20,
    target: 1,
    getProgress: () =>
      Object.keys(readMinesweeperBestSnapshot()).length > 0 ? 1 : 0,
  },
  {
    id: 'arcade_minesweeper_expert',
    category: 'arcade',
    emoji: '◆',
    title: '扫雷专家',
    desc: '在福瑞扫雷通关森林探险（中级）或更高难度。',
    rewardCoins: 45,
    target: 1,
    getProgress: () => {
      const pb = readMinesweeperBestSnapshot();
      return pb.medium || pb.hard || pb.nightmare ? 1 : 0;
    },
  },
  {
    id: 'arcade_gacha_connoisseur',
    category: 'arcade',
    emoji: '◆',
    title: '扭蛋鉴赏家',
    desc: '在风语酒馆幸运扭蛋机集齐 5 款不同限定公仔纪念品。',
    rewardCoins: 50,
    target: 5,
    getProgress: () => getUniqueGachaCount(),
  },
  {
    id: 'arcade_master_stargazer',
    category: 'arcade',
    emoji: '◆',
    title: '满星观星者',
    desc: '在樱花温泉天文台累计点亮 6 座星辰星座图鉴。',
    rewardCoins: 50,
    target: 6,
    getProgress: () => loadTownMeta().discoveredStars.length,
  },
  {
    id: 'arcade_rhythm_star',
    category: 'arcade',
    emoji: '◆',
    title: '像素节奏之星',
    desc: '在《福瑞像素节奏大师》中完整演奏通关任意 1 首曲目。',
    rewardCoins: 25,
    target: 1,
    getProgress: () => readRhythmClearedCount(),
  },
  {
    id: 'arcade_neon_breaker',
    category: 'arcade',
    emoji: '◆',
    title: '霓虹破壁者',
    desc: '在《霓虹像素打砖块》中突破至第 2 关或更高关卡。',
    rewardCoins: 25,
    target: 2,
    getProgress: () => readBreakoutMaxStage(),
  },
  {
    id: 'arcade_gomoku_victor',
    category: 'arcade',
    emoji: '◆',
    title: '星辰棋坛新星',
    desc: '在《福瑞星辰五子棋》中击败任意一位福瑞棋手取得首胜。',
    rewardCoins: 30,
    target: 1,
    getProgress: () => readGomokuTotalWins(),
  },
  {
    id: 'arcade_furry2048_wolf',
    category: 'arcade',
    emoji: '◆',
    title: '萌宠进化大师',
    desc: '在《福瑞萌宠 2048》中成功合成出 256 极光雪狼或更高阶萌宠。',
    rewardCoins: 35,
    target: 256,
    getProgress: () => readFurry2048BestTile(),
  },
  {
    id: 'arcade_neonsnake_master',
    category: 'arcade',
    emoji: '◆',
    title: '霓虹星龙蛇王',
    desc: '在《霓虹星穹贪吃蛇》任意竞技场达成 15 节以上蛇身长度。',
    rewardCoins: 30,
    target: 15,
    getProgress: () => readNeonSnakeMaxLen(),
  },
  {
    id: 'arcade_galaga_ace',
    category: 'arcade',
    emoji: '◆',
    title: '星穹弹幕王牌',
    desc: '在《星穹像素弹幕防御战》中突破第 2 波舰队防线。',
    rewardCoins: 35,
    target: 2,
    getProgress: () => readGalagaMaxWave(),
  },
  {
    id: 'arcade_tetris_stacker',
    category: 'arcade',
    emoji: '◆',
    title: '霓虹方块达人',
    desc: '在《霓虹像素俄罗斯方块》单局消除 10 行或以上。',
    rewardCoins: 30,
    target: 10,
    getProgress: () => readTetrisMaxLines(),
  },
  {
    id: 'arcade_archery_bullseye',
    category: 'arcade',
    emoji: '◆',
    title: '星穹神射手',
    desc: '在《福瑞像素箭术大赛》单局命中 3 次以上正中十环。',
    rewardCoins: 30,
    target: 3,
    getProgress: () => readArcheryBestBullseyes(),
  },
  {
    id: 'arcade_monopoly_tycoon',
    category: 'arcade',
    emoji: '◆',
    title: EDITION.isPureGame ? '福瑞小镇大亨' : '东东小镇大亨',
    desc: '在《福瑞大富翁·小镇环游》中赢下 1 场商业大亨冠军。',
    rewardCoins: 40,
    target: 1,
    getProgress: () => readMonopolyWins(),
  },
  {
    id: 'arcade_whack_fever',
    category: 'arcade',
    emoji: '◆',
    title: '疾风狂潮锤王',
    desc: '在《福瑞像素疾风打地鼠》中达成 12 连击触发 Fever 狂热。',
    rewardCoins: 30,
    target: 12,
    getProgress: () => readWhackBestCombo(),
  },
  {
    id: 'arcade_mahjong_clear',
    category: 'arcade',
    emoji: '◆',
    title: '玉牌麻将清台师',
    desc: '在《福瑞麻将连连看》中成功清台通关任意 1 套牌局。',
    rewardCoins: 35,
    target: 1,
    getProgress: () => readMahjongClears(),
  },
  {
    id: 'arcade_racer_champ',
    category: 'arcade',
    emoji: '◆',
    title: '星穹极速车神',
    desc: '在《霓虹星穹像素赛车》任意赛道成功冲线完赛。',
    rewardCoins: 35,
    target: 1,
    getProgress: () => readRacerFinishedTracks(),
  },
  {
    id: 'arcade_cipher_solver',
    category: 'arcade',
    emoji: '◆',
    title: '星穹密室初探',
    desc: '在《福瑞星穹机关密室》中首次破解任意 1 座机关密室。',
    rewardCoins: 30,
    target: 1,
    getProgress: () => readCipherVaultClears(),
  },
  EDITION.isPureGame
    ? {
        id: 'arcade_cipher_master',
        category: 'arcade',
        emoji: '◆',
        title: '星穹密室破译大师',
        desc: '在《福瑞星穹机关密室》中累计破解至少 2 间密码机关密室。',
        rewardCoins: 35,
        target: 2,
        getProgress: () => readCipherVaultClears(),
      }
    : {
        id: 'arcade_csquiz_scholar',
        category: 'arcade',
        emoji: '◆',
        title: '计科期末学霸',
        desc: '在《东东计科·刷题像素擂台》中累计答对 5 道计科专业考题。',
        rewardCoins: 35,
        target: 5,
        getProgress: () => readCsQuizTotalCorrect(),
      },
  {
    id: 'arcade_bubble_popper',
    category: 'arcade',
    emoji: '◆',
    title: '星光泡泡龙大师',
    desc: '在《福瑞星光泡泡龙》中通关并突破至第 2 关及以上。',
    rewardCoins: 30,
    target: 2,
    getProgress: () => readBubbleMaxStage(),
  },
  {
    id: 'arcade_pinball_king',
    category: 'arcade',
    emoji: '◆',
    title: '霓虹弹珠台之王',
    desc: '在《福瑞霓虹像素弹珠台》中单局斩获 1500 分及以上。',
    rewardCoins: 35,
    target: 1500,
    getProgress: () => readPinballBestScore(),
  },
  {
    id: 'explore_npc_friend',
    category: 'life',
    emoji: '◆',
    title: '小镇热心访客',
    desc: '在户外点击并与巡游的小镇居民打招呼领取每日赠礼。',
    rewardCoins: 20,
    target: 1,
    getProgress: () => readNpcGreetedCount(),
  },
] as const;

function readPinballBestScore(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem('dongdong_pinball_best');
    if (!raw) return 0;
    const n = Number(raw);
    if (Number.isFinite(n)) return Math.max(0, Math.floor(n));
    const parsed = JSON.parse(raw) as { bestScore?: unknown } | null;
    if (parsed && typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)) {
      return Math.max(0, Math.floor(parsed.bestScore));
    }
    return 0;
  } catch {
    return 0;
  }
}

function hasValidNpcGiftEntry(value: unknown, depth = 0): boolean {
  if (value === true) return true;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return true;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return true;
  if (depth < 1 && value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.values(value as Record<string, unknown>).some((v) =>
      hasValidNpcGiftEntry(v, depth + 1)
    );
  }
  return false;
}

function readNpcGreetedCount(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem('dongdong_npc_gift_v1');
    if (!raw) return 0;
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 1;
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    return hasValidNpcGiftEntry(parsed, 0) ? 1 : 0;
  } catch {
    return 0;
  }
}

const ACHIEVEMENT_BY_ID: Readonly<Record<string, TownAchievementDef>> =
  TOWN_ACHIEVEMENTS.reduce<Record<string, TownAchievementDef>>(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    Object.create(null) as Record<string, TownAchievementDef>
  );

const PERSISTED_ACHIEVEMENT_IDS = new Set<string>([
  ...TOWN_ACHIEVEMENTS.map((def) => def.id),
  'arcade_cipher_master',
  'arcade_csquiz_scholar',
]);

// ---------------------------------------------------------------------------
// 4. Persistent Claimed State & Reward Claiming API
// ---------------------------------------------------------------------------

function sanitizeClaimedAchievementIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const sanitized: string[] = [];
  for (const id of ids) {
    if (typeof id === 'string' && PERSISTED_ACHIEVEMENT_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      sanitized.push(id);
    }
  }
  return sanitized;
}

function saveClaimedAchievements(ids: readonly string[]): boolean {
  const sanitized = sanitizeClaimedAchievementIds(ids);
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(
      CLAIMED_ACHIEVEMENTS_STORAGE_KEY,
      JSON.stringify(sanitized)
    );
    return true;
  } catch {
    // Ignore storage quota / private-browsing failures gracefully.
    return false;
  }
}

/**
 * Loads the list of claimed achievement IDs from `localStorage` (`dongdong_claimed_ach_v1`).
 */
export function loadClaimedAchievements(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CLAIMED_ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (
        typeof item === 'string' &&
        PERSISTED_ACHIEVEMENT_IDS.has(item) &&
        !seen.has(item)
      ) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Evaluates live progress and claim status for a single achievement.
 */
export function evaluateAchievementStatus(
  def: TownAchievementDef,
  claimedSet?: ReadonlySet<string>
): AchievementStatus {
  const rawProgress = def.getProgress();
  const safeProgress =
    typeof rawProgress === 'number' && Number.isFinite(rawProgress)
      ? Math.max(0, Math.floor(rawProgress))
      : 0;
  const safeTarget = Math.max(1, Math.floor(def.target));
  const claimed = claimedSet
    ? claimedSet.has(def.id)
    : loadClaimedAchievements().includes(def.id);
  const clampedProgress = claimed ? safeTarget : Math.min(safeTarget, safeProgress);
  const pct = Math.round((clampedProgress / safeTarget) * 100);
  const unlocked = claimed || safeProgress >= safeTarget;

  return {
    def,
    progress: safeProgress,
    clampedProgress,
    pct,
    unlocked,
    claimed,
    claimable: unlocked && !claimed,
  };
}

/**
 * Evaluates live status for all 53 achievements in one pass.
 */
export function getAllAchievementStatuses(): AchievementStatus[] {
  const claimedSet = new Set<string>(loadClaimedAchievements());
  return TOWN_ACHIEVEMENTS.map((def) => evaluateAchievementStatus(def, claimedSet));
}

/**
 * Claims the Honey Coin reward for a single unlocked & unclaimed achievement.
 * Verifies unlock state, persists the claim in `'dongdong_claimed_ach_v1'`,
 * and deposits `rewardCoins` into the unified wallet via `addTownHoneyCoins()`.
 */
export function claimAchievementReward(id: string): ClaimAchievementResult {
  const def =
    typeof id === 'string' &&
    Object.prototype.hasOwnProperty.call(ACHIEVEMENT_BY_ID, id)
      ? ACHIEVEMENT_BY_ID[id]
      : undefined;
  const claimedIds = loadClaimedAchievements();

  if (!def) {
    return {
      ok: false,
      notFound: true,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      claimedIds,
    };
  }

  if (claimedIds.includes(def.id)) {
    return {
      ok: false,
      alreadyClaimed: true,
      achievement: def,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      claimedIds,
    };
  }

  const status = evaluateAchievementStatus(def, new Set(claimedIds));
  if (!status.unlocked) {
    return {
      ok: false,
      notUnlocked: true,
      achievement: def,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      claimedIds,
    };
  }

  const nextClaimed = sanitizeClaimedAchievementIds([...claimedIds, def.id]);
  if (!saveClaimedAchievements(nextClaimed)) {
    return {
      ok: false,
      achievement: def,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      claimedIds,
    };
  }
  const credit = tryAddTownHoneyCoins(def.rewardCoins, {
    skipArcadeMultiplier: true,
  });
  if (!credit.ok) {
    saveClaimedAchievements(claimedIds);
    return {
      ok: false,
      achievement: def,
      coinsEarned: 0,
      coinsTotal: credit.coins,
      claimedIds,
    };
  }

  return {
    ok: true,
    achievement: def,
    coinsEarned: credit.appliedDelta,
    coinsTotal: credit.coins,
    claimedIds: nextClaimed,
  };
}

/**
 * Claims all currently unlocked & unclaimed achievement rewards in a single batch.
 */
export function claimAllReadyAchievements(): ClaimAllAchievementsResult {
  const claimedIds = loadClaimedAchievements();
  const claimedSet = new Set<string>(claimedIds);
  const newlyClaimedIds: string[] = [];
  let coinsEarned = 0;

  for (const def of TOWN_ACHIEVEMENTS) {
    if (claimedSet.has(def.id)) continue;
    const status = evaluateAchievementStatus(def, claimedSet);
    if (status.unlocked) {
      claimedSet.add(def.id);
      newlyClaimedIds.push(def.id);
      coinsEarned += def.rewardCoins;
    }
  }

  if (newlyClaimedIds.length === 0) {
    return {
      claimedCount: 0,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      claimedIds,
      newlyClaimedIds: [],
    };
  }

  const nextClaimed = sanitizeClaimedAchievementIds([
    ...claimedIds,
    ...newlyClaimedIds,
  ]);
  if (!saveClaimedAchievements(nextClaimed)) {
    return {
      ok: false,
      claimedCount: 0,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      claimedIds,
      newlyClaimedIds: [],
    };
  }
  const credit = tryAddTownHoneyCoins(coinsEarned, {
    skipArcadeMultiplier: true,
  });
  if (!credit.ok) {
    saveClaimedAchievements(claimedIds);
    return {
      ok: false,
      claimedCount: 0,
      coinsEarned: 0,
      coinsTotal: credit.coins,
      claimedIds,
      newlyClaimedIds: [],
    };
  }

  return {
    ok: true,
    claimedCount: newlyClaimedIds.length,
    coinsEarned: credit.appliedDelta,
    coinsTotal: credit.coins,
    claimedIds: nextClaimed,
    newlyClaimedIds,
  };
}

/**
 * Returns a live summary of achievement completion and claimable rewards
 * across all 53 global achievements.
 */
export function getAchievementSummary(): AchievementSummary {
  const statuses = getAllAchievementStatuses();
  let unlocked = 0;
  let claimed = 0;
  let unclaimedReady = 0;
  let unclaimedCoins = 0;

  for (const st of statuses) {
    if (st.unlocked) unlocked += 1;
    if (st.claimed) claimed += 1;
    if (st.claimable) {
      unclaimedReady += 1;
      unclaimedCoins += st.def.rewardCoins;
    }
  }

  return {
    total: statuses.length,
    unlocked,
    claimed,
    unclaimedReady,
    unclaimedCoins,
  };
}
