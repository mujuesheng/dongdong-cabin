/**
 * Arcade Hub & Physical Arcade Hall Meta-Progression, Mastery Stars & Daily Featured Challenge.
 *
 * Persists play history & daily featured challenge state in `localStorage` under
 * `dongdong_arcade_meta_v1` and emits `furry-arcade-meta-updated` on every mutation
 * so the Hub modal and the walkable Pixel Arcade Hall stay seamlessly synchronized.
 */

import { EDITION } from './editionConfig';
import { isValidCalendarDateKey, tryAddTownHoneyCoins } from './townEconomy';
import { recordDailyLoopPillar } from './townGameplayLoop';

export const ARCADE_META_STORAGE_KEY = 'dongdong_arcade_meta_v1';
export const ARCADE_META_UPDATED_EVENT = 'furry-arcade-meta-updated';
export const DAILY_ARCADE_CHALLENGE_REWARD = 25;
export const MAX_RECENT_ARCADE_GAMES = 4;

/**
 * Canonical 29-game Arcade Hall roster in stable deterministic order.
 * Shared across FurryArcadeHubModal, TownDailyNewsModal, and PixelArcadeHall
 * so the Daily Featured Game & Mastery stats never drift across views.
 */
export const CANONICAL_ARCADE_ROSTER_ALL_IDS: readonly string[] = [
  'dungeon', 'dorm', 'train', 'skyrunner3d', 'rhythm', 'breakout', 'pinball',
  'cipher', 'liarsBar', 'landlord', 'pacman', 'minesweeper', 'gomoku', 'furry2048',
  'neonsnake', 'memory', 'galaga', 'tetris', 'archery', 'monopoly', 'whack',
  'mahjong', 'racer', 'gaokao', 'csquiz', 'demidovich', 'leetcode100', 'blackjack', 'bubble',
];

const CANONICAL_ARCADE_ID_SET: ReadonlySet<string> = new Set<string>(
  CANONICAL_ARCADE_ROSTER_ALL_IDS
);

const ARCADE_STUDY_GAME_IDS: ReadonlySet<string> = new Set([
  'gaokao',
  'csquiz',
  'demidovich',
  'leetcode100',
]);

/**
 * Returns the canonical Arcade Hall roster IDs (29 games in full/study mode,
 * 25 games in pure-game mode). Defaults to the active `EDITION` setting.
 */
export function getCanonicalArcadeRosterIds(pureGameMode?: boolean): string[] {
  const isPure =
    typeof pureGameMode === 'boolean' ? pureGameMode : !EDITION.hasStudyFeatures;
  return isPure
    ? CANONICAL_ARCADE_ROSTER_ALL_IDS.filter((id) => !ARCADE_STUDY_GAME_IDS.has(id))
    : [...CANONICAL_ARCADE_ROSTER_ALL_IDS];
}

export interface ArcadeDailyChallengeState {
  date: string;
  gameId: string;
  played: boolean;
  claimed: boolean;
}

export interface ArcadeMetaState {
  playedCounts: Record<string, number>;
  dailyChallenge: ArcadeDailyChallengeState;
  recentGameIds?: string[];
}

export interface ArcadeCareerStats {
  totalStars: number;
  maxStars: number;
  masteredCount: number;
  playedCount: number;
  unplayedCount: number;
  totalPlays: number;
  favoriteGameId: string | null;
  recentGameIds: string[];
}

export interface ArcadeMasteryTier {
  stars: 0 | 1 | 2 | 3;
  label: string;
}

export interface ClaimDailyArcadeChallengeResult {
  ok: boolean;
  reward: number;
  alreadyClaimed?: boolean;
}

export interface ArcadeHubSummary {
  totalGames: number;
  playedGames: number;
  totalLaunches: number;
  totalStars: number;
  maxStars: number;
  playedCounts: Record<string, number>;
  dailyChallenge: ArcadeDailyChallengeState;
}

export function getLocalArcadeDateStr(now: Date = new Date()): string {
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const y = safeNow.getFullYear();
  const m = String(safeNow.getMonth() + 1).padStart(2, '0');
  const d = String(safeNow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashString32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministically picks today's featured arcade game from the real roster using
 * a 32-bit FNV-1a hash of the local `YYYY-MM-DD` date string.
 */
export function getDailyFeaturedArcadeId(
  gameIds: readonly string[],
  dateStr?: string
): string {
  if (!Array.isArray(gameIds) || gameIds.length === 0) return '';
  const keyDate = dateStr && dateStr.trim().length > 0 ? dateStr.trim() : getLocalArcadeDateStr();
  const idx = hashString32(`furry-arcade-daily:${keyDate}`) % gameIds.length;
  return gameIds[idx] ?? gameIds[0] ?? '';
}

function sanitizePlayedCounts(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k !== 'string' || !k) continue;
    if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
    if (!CANONICAL_ARCADE_ID_SET.has(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      const floored = Math.min(999_999_999, Math.floor(v));
      if (floored > 0) {
        result[k] = floored;
      }
    }
  }
  return result;
}

function sanitizeRecentGameIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || !CANONICAL_ARCADE_ID_SET.has(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_RECENT_ARCADE_GAMES) break;
  }
  return result;
}

function normalizeDailyChallenge(
  raw: unknown,
  allGameIds?: readonly string[],
  dateStr?: string
): ArcadeDailyChallengeState {
  const today = dateStr && dateStr.trim().length > 0 ? dateStr.trim() : getLocalArcadeDateStr();
  const featuredId =
    allGameIds && allGameIds.length > 0 ? getDailyFeaturedArcadeId(allGameIds, today) : '';

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const storedDate =
      Object.prototype.hasOwnProperty.call(obj, 'date') && typeof obj.date === 'string'
        ? obj.date
        : '';
    const storedGameId =
      Object.prototype.hasOwnProperty.call(obj, 'gameId') && typeof obj.gameId === 'string'
        ? obj.gameId
        : '';
    const storedPlayed =
      Object.prototype.hasOwnProperty.call(obj, 'played') && obj.played === true;
    const storedClaimed =
      Object.prototype.hasOwnProperty.call(obj, 'claimed') && obj.claimed === true;

    const isStoredDateActive =
      isValidCalendarDateKey(storedDate) && storedDate >= today;

    if (isStoredDateActive) {
      const activeDate = storedDate;
      const expectedGameId =
        allGameIds && allGameIds.length > 0
          ? getDailyFeaturedArcadeId(allGameIds, activeDate)
          : '';
      if (!expectedGameId) {
        return {
          date: activeDate,
          gameId: storedGameId,
          played: storedPlayed,
          claimed: storedClaimed && storedPlayed,
        };
      }
      if (storedGameId === expectedGameId) {
        return {
          date: activeDate,
          gameId: expectedGameId,
          played: storedPlayed,
          claimed: storedClaimed && storedPlayed,
        };
      }
    }
  }

  return {
    date: today,
    gameId: featuredId,
    played: false,
    claimed: false,
  };
}

function emitArcadeMetaUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ARCADE_META_UPDATED_EVENT));
  }
}

export function loadArcadeMeta(
  allGameIds?: readonly string[],
  dateStr?: string
): ArcadeMetaState {
  const today = dateStr && dateStr.trim().length > 0 ? dateStr.trim() : getLocalArcadeDateStr();
  const fallback: ArcadeMetaState = {
    playedCounts: {},
    dailyChallenge: normalizeDailyChallenge(null, allGameIds, today),
    recentGameIds: [],
  };

  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(ARCADE_META_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ArcadeMetaState> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
    return {
      playedCounts: sanitizePlayedCounts(
        Object.prototype.hasOwnProperty.call(parsed, 'playedCounts')
          ? parsed.playedCounts
          : undefined
      ),
      dailyChallenge: normalizeDailyChallenge(
        Object.prototype.hasOwnProperty.call(parsed, 'dailyChallenge')
          ? parsed.dailyChallenge
          : undefined,
        allGameIds,
        today
      ),
      recentGameIds: sanitizeRecentGameIds(
        Object.prototype.hasOwnProperty.call(parsed, 'recentGameIds')
          ? parsed.recentGameIds
          : undefined
      ),
    };
  } catch {
    return fallback;
  }
}

export function saveArcadeMeta(state: ArcadeMetaState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const sanitized: ArcadeMetaState = {
      playedCounts: sanitizePlayedCounts(state.playedCounts),
      dailyChallenge: {
        date:
          isValidCalendarDateKey(state.dailyChallenge?.date)
            ? state.dailyChallenge.date
            : getLocalArcadeDateStr(),
        gameId: typeof state.dailyChallenge?.gameId === 'string' ? state.dailyChallenge.gameId : '',
        played: state.dailyChallenge?.played === true,
        claimed: state.dailyChallenge?.claimed === true && state.dailyChallenge?.played === true,
      },
      recentGameIds: sanitizeRecentGameIds(state.recentGameIds),
    };
    window.localStorage.setItem(ARCADE_META_STORAGE_KEY, JSON.stringify(sanitized));
    try {
      emitArcadeMetaUpdated();
    } catch {
      // Ignore post-write event dispatch errors
    }
    return true;
  } catch {
    // Ignore storage quota or private-browsing errors
    return false;
  }
}

/**
 * Records an arcade game launch from either the Hub modal or the walkable Hall.
 * Increments play count, updates the bounded recent-games history (last 4),
 * marks today's featured daily challenge as played on match, persists to localStorage,
 * notifies listeners, and lights up the 'arcade' daily loop pillar.
 */
export function recordArcadeGameLaunch(
  gameId: string,
  allGameIds: readonly string[]
): ArcadeMetaState {
  const today = getLocalArcadeDateStr();
  const state = loadArcadeMeta(allGameIds, today);
  const safeId = typeof gameId === 'string' ? gameId.trim() : '';
  if (!safeId || !CANONICAL_ARCADE_ID_SET.has(safeId)) return state;

  const prevCount = Object.prototype.hasOwnProperty.call(state.playedCounts, safeId)
    ? state.playedCounts[safeId]
    : 0;
  const activeDate =
    isValidCalendarDateKey(state.dailyChallenge.date) && state.dailyChallenge.date >= today
      ? state.dailyChallenge.date
      : today;
  const featuredId = state.dailyChallenge.gameId || getDailyFeaturedArcadeId(allGameIds, activeDate);
  const nextRecentGameIds = [
    safeId,
    ...sanitizeRecentGameIds(state.recentGameIds).filter((id) => id !== safeId),
  ].slice(0, MAX_RECENT_ARCADE_GAMES);

  const nextState: ArcadeMetaState = {
    playedCounts: {
      ...state.playedCounts,
      [safeId]: Math.min(999_999_999, prevCount + 1),
    },
    dailyChallenge: {
      date: activeDate,
      gameId: featuredId,
      played: state.dailyChallenge.played || (Boolean(featuredId) && safeId === featuredId),
      claimed: state.dailyChallenge.claimed,
    },
    recentGameIds: nextRecentGameIds,
  };

  saveArcadeMeta(nextState);
  try {
    recordDailyLoopPillar('arcade');
  } catch {
    // Keep arcade launch resilient even if daily loop storage fails
  }
  return nextState;
}

/**
 * Idempotently claims today's Daily Featured Arcade Challenge reward (+25 Honey Coins)
 * once today's featured game has been launched at least once.
 */
export function claimDailyArcadeChallenge(
  allGameIds: readonly string[]
): ClaimDailyArcadeChallengeResult {
  const today = getLocalArcadeDateStr();
  const state = loadArcadeMeta(allGameIds, today);
  const dc = state.dailyChallenge;

  if (!dc.gameId) {
    return { ok: false, reward: 0 };
  }
  if (dc.claimed) {
    return { ok: false, reward: 0, alreadyClaimed: true };
  }
  if (!dc.played) {
    return { ok: false, reward: 0, alreadyClaimed: false };
  }

  // Persist claimed flag first so re-entrant listeners can never double-claim.
  const nextState: ArcadeMetaState = {
    playedCounts: { ...state.playedCounts },
    dailyChallenge: {
      ...dc,
      claimed: true,
    },
    recentGameIds: sanitizeRecentGameIds(state.recentGameIds),
  };
  if (!saveArcadeMeta(nextState)) {
    return {
      ok: false,
      reward: 0,
      alreadyClaimed: false,
    };
  }

  const credit = tryAddTownHoneyCoins(DAILY_ARCADE_CHALLENGE_REWARD, {
    forceArcadeMultiplier: true,
  });
  if (!credit.ok) {
    saveArcadeMeta(state);
    return {
      ok: false,
      reward: 0,
      alreadyClaimed: false,
    };
  }
  try {
    recordDailyLoopPillar('arcade');
  } catch {
    // Keep claim resilient
  }

  return {
    ok: true,
    reward: credit.appliedDelta,
    alreadyClaimed: false,
  };
}

/**
 * Converts a game's cumulative launch count into a 0..3 star Arcade Mastery tier.
 */
export function getArcadeMasteryTier(playCount: number): ArcadeMasteryTier {
  const safeCount =
    typeof playCount === 'number' && Number.isFinite(playCount) ? Math.max(0, Math.floor(playCount)) : 0;
  if (safeCount >= 8) {
    return { stars: 3, label: '★★★ 镇店王者' };
  }
  if (safeCount >= 3) {
    return { stars: 2, label: '★★ 街机常客' };
  }
  if (safeCount >= 1) {
    return { stars: 1, label: '★ 初试身手' };
  }
  return { stars: 0, label: '未体验' };
}

/**
 * Aggregates roster-wide mastery progress and today's featured challenge state
 * for the Arcade Hub summary strip and Hall status displays.
 */
export function getArcadeHubSummary(
  allGameIds: readonly string[],
  dateStr?: string
): ArcadeHubSummary {
  const safeIds = Array.isArray(allGameIds) ? allGameIds : [];
  const state = loadArcadeMeta(safeIds, dateStr);
  let playedGames = 0;
  let totalLaunches = 0;
  let totalStars = 0;

  for (const id of safeIds) {
    const count = Object.prototype.hasOwnProperty.call(state.playedCounts, id)
      ? state.playedCounts[id]
      : 0;
    if (count > 0) {
      playedGames += 1;
      totalLaunches = Math.min(Number.MAX_SAFE_INTEGER, totalLaunches + count);
    }
    totalStars += getArcadeMasteryTier(count).stars;
  }

  return {
    totalGames: safeIds.length,
    playedGames,
    totalLaunches,
    totalStars,
    maxStars: safeIds.length * 3,
    playedCounts: { ...state.playedCounts },
    dailyChallenge: { ...state.dailyChallenge },
  };
}

/**
 * Computes pure roster-wide Arcade Hall career statistics (total stars, mastery count,
 * played/unplayed breakdown, total plays, favorite cabinet, and bounded recent game IDs).
 * Safe in both browser and Node environments; never throws on missing storage or corrupted JSON.
 */
export function computeArcadeCareerStats(
  rosterIds: readonly string[],
  stateOverride?: ArcadeMetaState
): ArcadeCareerStats {
  const uniqueRoster: string[] = [];
  const rosterSet = new Set<string>();
  if (Array.isArray(rosterIds)) {
    for (const rawId of rosterIds) {
      if (typeof rawId !== 'string') continue;
      const trimmed = rawId.trim();
      if (!trimmed || rosterSet.has(trimmed)) continue;
      rosterSet.add(trimmed);
      uniqueRoster.push(trimmed);
    }
  }

  let meta: ArcadeMetaState;
  try {
    meta = stateOverride ?? loadArcadeMeta(uniqueRoster);
  } catch {
    meta = {
      playedCounts: {},
      dailyChallenge: normalizeDailyChallenge(null, uniqueRoster),
      recentGameIds: [],
    };
  }

  const playedCounts = sanitizePlayedCounts(meta?.playedCounts);
  let totalStars = 0;
  let masteredCount = 0;
  let playedCount = 0;
  let unplayedCount = 0;
  let totalPlays = 0;
  let favoriteGameId: string | null = null;
  let favoritePlays = 0;

  for (const id of uniqueRoster) {
    const count = Object.prototype.hasOwnProperty.call(playedCounts, id)
      ? playedCounts[id]
      : 0;
    const tier = getArcadeMasteryTier(count);
    totalStars += tier.stars;
    if (tier.stars >= 3) {
      masteredCount += 1;
    }
    if (count > 0) {
      playedCount += 1;
      totalPlays = Math.min(Number.MAX_SAFE_INTEGER, totalPlays + count);
      if (count > favoritePlays) {
        favoritePlays = count;
        favoriteGameId = id;
      }
    } else {
      unplayedCount += 1;
    }
  }

  const recentGameIds = sanitizeRecentGameIds(meta?.recentGameIds).filter((id) =>
    rosterSet.has(id)
  );

  return {
    totalStars,
    maxStars: uniqueRoster.length * 3,
    masteredCount,
    playedCount,
    unplayedCount,
    totalPlays,
    favoriteGameId,
    recentGameIds,
  };
}
