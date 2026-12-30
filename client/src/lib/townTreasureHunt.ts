/**
 * Chapter 2 Multi-Scene Pixel Puzzle for 《东东的小屋》:
 * 《星穹秘宝 · 四地联动藏宝图》
 *
 * Persists discovered clues and lock-solve state in `localStorage` under
 * `'dongdong_treasure_hunt_v1'`, and awards +120 Honey Coins via the unified
 * town wallet (`addTownHoneyCoins`) upon solving the 4-symbol Star Lock.
 */

import { getTownHoneyCoins, tryAddTownHoneyCoins } from './townEconomy';
import type { WorldZone } from './world';

export const TREASURE_HUNT_STORAGE_KEY = 'dongdong_treasure_hunt_v1';
export const TREASURE_REWARD_COINS = 120;

export const TREASURE_SYMBOLS = ['✿', '◆', '◈', '✦', '☾', '★'] as const;
export type TreasureSymbol = (typeof TREASURE_SYMBOLS)[number];

export const TREASURE_LOCK_SEQUENCE: readonly TreasureSymbol[] = [
  '✿',
  '◆',
  '◈',
  '✦',
] as const;

export type TreasureClueId =
  | 'hotspring_lantern'
  | 'station_timetable'
  | 'market_riddle'
  | 'sunroom_prism';

export interface TreasureClueDef {
  readonly id: TreasureClueId;
  readonly zone: WorldZone;
  readonly orderIndex: number;
  readonly symbol: TreasureSymbol;
  readonly zoneName: string;
  readonly title: string;
  readonly hint: string;
  readonly clueText: string;
}

export const TREASURE_CLUES: readonly TreasureClueDef[] = [
  {
    id: 'hotspring_lantern',
    zone: 'hotspring',
    orderIndex: 0,
    symbol: '✿',
    zoneName: '樱花温泉',
    title: '温泉石灯笼铭文',
    hint: '在樱花温泉泡汤或观星时，留意石灯笼底座的刻痕…',
    clueText: '铭文①：星辰之路始于「✿ 樱花」初绽之时（序列第 1 位）',
  },
  {
    id: 'station_timetable',
    zone: 'station',
    orderIndex: 1,
    symbol: '◆',
    zoneName: '森林车站',
    title: '旧时刻表暗码',
    hint: '在森林车站摇铃召唤小火车或查看自动贩卖机附近…',
    clueText: '铭文②：随后乘上「◆ 森林列车」穿越星夜隧道（序列第 2 位）',
  },
  {
    id: 'market_riddle',
    zone: 'market',
    orderIndex: 2,
    symbol: '◈',
    zoneName: '福瑞夜市',
    title: '拉面馆灯谜竹签',
    hint: '逛逛福瑞夜市的蓝熊猫拉面馆，蓝熊猫店长「拉面」与赤狐主厨「阿焰」在竹签里藏了秘密…',
    clueText: '铭文③：在温暖的「◈ 夜市灯火」下歇脚集齐星辉（序列第 3 位）',
  },
  {
    id: 'sunroom_prism',
    zone: 'sunroom',
    orderIndex: 3,
    symbol: '✦',
    zoneName: '星穹观星展馆',
    title: '星穹棱镜折射',
    hint: '回到小屋的星穹观星展馆，在观星茶座品一杯抹茶下午茶…',
    clueText: '铭文④：最终回到「✦ 星穹观星展馆」唤醒沉睡的星穹秘宝（序列第 4 位）',
  },
] as const;

const VALID_CLUE_ID_SET = new Set<string>(TREASURE_CLUES.map((c) => c.id));

export interface TreasureHuntState {
  foundClues: string[];
  solved: boolean;
  solvedAt?: number;
}

export interface DiscoverTreasureClueResult {
  state: TreasureHuntState;
  newlyFound: boolean;
  clue: TreasureClueDef | null;
}

export interface AttemptTreasureUnlockResult {
  ok: boolean;
  alreadySolved?: boolean;
  missingClues?: boolean;
  message?: string;
  coinsEarned: number;
  coinsTotal: number;
  state: TreasureHuntState;
}

export interface TreasureHuntSummary {
  foundCount: number;
  total: number;
  solved: boolean;
}

function createDefaultState(): TreasureHuntState {
  return {
    foundClues: [],
    solved: false,
  };
}

function sanitizeFoundClues(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (
      typeof item === 'string' &&
      VALID_CLUE_ID_SET.has(item) &&
      !seen.has(item)
    ) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

export function getTreasureClueById(clueId: string): TreasureClueDef | null {
  return TREASURE_CLUES.find((c) => c.id === clueId) ?? null;
}

export function loadTreasureHuntState(): TreasureHuntState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultState();
    }
    const raw = window.localStorage.getItem(TREASURE_HUNT_STORAGE_KEY);
    if (!raw) return createDefaultState();

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createDefaultState();
    }

    const obj = parsed as Record<string, unknown>;
    const foundClues = sanitizeFoundClues(obj.foundClues);
    const solved =
      Object.prototype.hasOwnProperty.call(obj, 'solved') && obj.solved === true;
    const solvedAt =
      typeof obj.solvedAt === 'number' &&
      Number.isFinite(obj.solvedAt) &&
      obj.solvedAt > 0
        ? Math.floor(obj.solvedAt)
        : undefined;

    return solved && solvedAt !== undefined
      ? { foundClues, solved, solvedAt }
      : { foundClues, solved };
  } catch {
    return createDefaultState();
  }
}

export function saveTreasureHuntState(state: TreasureHuntState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const sanitized: TreasureHuntState = {
      foundClues: sanitizeFoundClues(state.foundClues),
      solved: state.solved === true,
      ...(state.solved === true &&
      typeof state.solvedAt === 'number' &&
      Number.isFinite(state.solvedAt) &&
      state.solvedAt > 0
        ? { solvedAt: Math.floor(state.solvedAt) }
        : {}),
    };
    window.localStorage.setItem(
      TREASURE_HUNT_STORAGE_KEY,
      JSON.stringify(sanitized)
    );
    return true;
  } catch {
    // Ignore storage quota or private-browsing errors gracefully.
    return false;
  }
}

/**
 * Marks a hidden scenic clue as discovered and persists it.
 */
export function discoverTreasureClue(
  clueId: string
): DiscoverTreasureClueResult {
  const state = loadTreasureHuntState();
  const clue = getTreasureClueById(clueId);
  if (!clue) {
    return {
      state,
      newlyFound: false,
      clue: null,
    };
  }

  if (state.foundClues.includes(clue.id)) {
    return {
      state,
      newlyFound: false,
      clue,
    };
  }

  const nextState: TreasureHuntState = {
    ...state,
    foundClues: [...state.foundClues, clue.id],
  };
  if (!saveTreasureHuntState(nextState)) {
    return {
      state,
      newlyFound: false,
      clue,
    };
  }

  return {
    state: nextState,
    newlyFound: true,
    clue,
  };
}

/**
 * Verifies the 4-symbol Star Lock sequence.
 * When correct and not previously solved, marks solved and awards +120 Honey Coins.
 */
export function attemptTreasureUnlock(
  sequence: string[]
): AttemptTreasureUnlockResult {
  const state = loadTreasureHuntState();

  if (state.solved) {
    return {
      ok: true,
      alreadySolved: true,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      state,
    };
  }

  if (state.foundClues.length < TREASURE_CLUES.length) {
    return {
      ok: false,
      missingClues: true,
      message: '请先在小镇 4 处地点找齐全部藏宝线索后再来破译转盘！',
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      state,
    };
  }

  const isCorrect =
    Array.isArray(sequence) &&
    sequence.length === TREASURE_LOCK_SEQUENCE.length &&
    TREASURE_LOCK_SEQUENCE.every((expected, idx) => sequence[idx] === expected);

  if (!isCorrect) {
    return {
      ok: false,
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      state,
    };
  }

  const nextState: TreasureHuntState = {
    ...state,
    solved: true,
    solvedAt: Date.now(),
  };
  if (!saveTreasureHuntState(nextState)) {
    return {
      ok: false,
      message: '存档写入失败，请稍后重试解锁秘宝！',
      coinsEarned: 0,
      coinsTotal: getTownHoneyCoins(),
      state,
    };
  }

  const credit = tryAddTownHoneyCoins(TREASURE_REWARD_COINS, {
    skipArcadeMultiplier: true,
  });
  if (!credit.ok) {
    saveTreasureHuntState(state);
    return {
      ok: false,
      message: '钱包存档写入失败，请稍后重试解锁秘宝！',
      coinsEarned: 0,
      coinsTotal: credit.coins,
      state,
    };
  }

  return {
    ok: true,
    alreadySolved: false,
    coinsEarned: credit.appliedDelta,
    coinsTotal: credit.coins,
    state: nextState,
  };
}

/**
 * Returns a lightweight progress summary for HUD badges & map banners.
 */
export function getTreasureHuntSummary(): TreasureHuntSummary {
  const state = loadTreasureHuntState();
  return {
    foundCount: state.foundClues.length,
    total: TREASURE_CLUES.length,
    solved: state.solved,
  };
}
