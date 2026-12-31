import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Flame,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { StorySpeakerPortrait, resolvePlayerPortraitSpeakerId } from './PixelPortrait';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';

// ============================================================================
// 1. Types, Constants & Arena Configs
// ============================================================================

export type ArenaId = 'teahouse' | 'parlor' | 'champion';

export interface ArenaConfig {
  id: ArenaId;
  name: string;
  icon: PixelUiIconName;
  subtitle: string;
  baseStake: number;
  stars: number;
  badgeText: string;
  accentBg: string;
  accentBorder: string;
  aiDesc: string;
  hintHighlight: boolean;
}

const ARENA_CONFIGS: readonly ArenaConfig[] = [
  {
    id: 'teahouse',
    name: '初级茶馆',
    icon: 'star',
    subtitle: '轻松惬意 · 新手友好',
    baseStake: 10,
    stars: 1,
    badgeText: '附带发光智能提示',
    accentBg: 'from-emerald-900/90 to-teal-950/95',
    accentBorder: 'border-emerald-400/70',
    aiDesc: '温柔陪练 AI，附带高光智能提示助手，随时轻松摸两把！',
    hintHighlight: true,
  },
  {
    id: 'parlor',
    name: '精英牌局',
    icon: 'trophy',
    subtitle: '策略博弈 · 农民协作',
    baseStake: 25,
    stars: 2,
    badgeText: '智能顺子 & 队友配合',
    accentBg: 'from-amber-900/90 to-orange-950/95',
    accentBorder: 'border-amber-400/70',
    aiDesc: '对手会主动拆组顺子、三带与飞机，农民还会互相让牌顶地主！',
    hintHighlight: false,
  },
  {
    id: 'champion',
    name: '雀神擂台',
    icon: 'crown',
    subtitle: '高倍狂欢 · 炸弹连天',
    baseStake: 45,
    stars: 3,
    badgeText: '激进抢地主 · 超高倍率',
    accentBg: 'from-[#4a1820]/95 to-[#2a1216]/95',
    accentBorder: 'border-yellow-400/80',
    aiDesc: '高手云集！精准算牌控炸、凶猛抢地主，翻倍蜜罐币赚到手软！',
    hintHighlight: false,
  },
];

type Suit = '♠' | '♥' | '♣' | '♦' | 'joker';

export interface Card {
  id: string;
  /** 3..10, 11(J), 12(Q), 13(K), 14(A), 15(2), 16(小王), 17(大王) */
  rank: number;
  suit: Suit;
  label: string;
  isRed: boolean;
}

type HandType =
  | 'single'
  | 'pair'
  | 'triple'
  | 'tripleOne'
  | 'triplePair'
  | 'straight'
  | 'doubleStraight'
  | 'plane'
  | 'planeSingle'
  | 'planePair'
  | 'fourTwoSingle'
  | 'fourTwoPair'
  | 'bomb'
  | 'rocket';

interface HandEval {
  type: HandType;
  mainRank: number;
  /** Chain length for straights/doubleStraights/planes, otherwise 1 */
  length: number;
  label: string;
  isBombLike?: boolean;
}

interface CandidatePlay {
  cards: Card[];
  eval: HandEval;
}

type SeatIndex = 0 | 1 | 2;
type GamePhase = 'lobby' | 'bidding' | 'playing' | 'settled';

interface SeatMeta {
  seat: SeatIndex;
  name: string;
  title: string;
  avatarBg: string;
}

interface BannerVfx {
  id: number;
  kind: 'bomb' | 'rocket' | 'plane' | 'straight' | 'doubleStraight' | 'fourTwo' | 'spring';
  title: string;
  subtitle: string;
  icon: PixelUiIconName;
  actorName: string;
  shake: boolean;
}

interface SettlementSummary {
  winnerTeam: 'landlord' | 'peasant';
  playerWon: boolean;
  playerIsLandlord: boolean;
  baseStake: number;
  bidScore: number;
  bombCount: number;
  bombMultiplier: number;
  springType: 'none' | 'spring' | 'antiSpring';
  springMultiplier: number;
  roleMultiplier: number;
  rawAmount: number;
  lowBalanceCapped: boolean;
  winCapLimit: number | null;
  coinDelta: number;
  actualDelta: number;
  coinsAfter: number;
  coinSaveFailed?: boolean;
  statsSaveFailed?: boolean;
}

interface LandlordPersistentStats {
  currentStreak: number;
  bestStreak: number;
  wins: number;
  games: number;
}

const LANDLORD_STATS_STORAGE_KEY = 'dongdong_landlord_stats_v1';

const DEFAULT_LANDLORD_STATS: LandlordPersistentStats = {
  currentStreak: 0,
  bestStreak: 0,
  wins: 0,
  games: 0,
};

function loadLandlordStats(): LandlordPersistentStats {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_LANDLORD_STATS };
    }
    const raw = window.localStorage.getItem(LANDLORD_STATS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LANDLORD_STATS };
    const parsed = JSON.parse(raw) as Partial<LandlordPersistentStats> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_LANDLORD_STATS };
    }
    const toNonNeg = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
    const currentStreak = toNonNeg(parsed.currentStreak);
    const bestStreak = Math.max(currentStreak, toNonNeg(parsed.bestStreak));
    return {
      currentStreak,
      bestStreak,
      wins: toNonNeg(parsed.wins),
      games: toNonNeg(parsed.games),
    };
  } catch {
    return { ...DEFAULT_LANDLORD_STATS };
  }
}

function saveLandlordStats(stats: LandlordPersistentStats): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(LANDLORD_STATS_STORAGE_KEY, JSON.stringify(stats));
    return true;
  } catch {
    return false;
  }
}

const RANK_LABELS: Record<number, string> = {
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
  15: '2',
  16: '小王',
  17: '大王',
};

const SUIT_ORDER: Record<Suit, number> = {
  joker: 5,
  '♠': 4,
  '♥': 3,
  '♣': 2,
  '♦': 1,
};

// Seat 0 = Player (bottom), Seat 1 = Right AI, Seat 2 = Left AI (counter-clockwise)
const AI_RIGHT_META: SeatMeta = {
  seat: 1,
  name: '豪爽棕熊·大壮',
  title: '铁掌牌豪',
  avatarBg: 'from-amber-700 to-amber-900',
};

const AI_LEFT_META: SeatMeta = {
  seat: 2,
  name: '算盘狐·小九',
  title: '锦囊妙算',
  avatarBg: 'from-orange-600 to-rose-800',
};

// ============================================================================
// 2. Deck Creation, Shuffling & Sorting
// ============================================================================

function createDeck(): Card[] {
  const deck: Card[] = [];
  const suits: readonly Suit[] = ['♠', '♥', '♣', '♦'];
  for (let rank = 3; rank <= 15; rank++) {
    for (const suit of suits) {
      deck.push({
        id: `${rank}-${suit}`,
        rank,
        suit,
        label: RANK_LABELS[rank],
        isRed: suit === '♥' || suit === '♦',
      });
    }
  }
  deck.push({
    id: '16-joker',
    rank: 16,
    suit: 'joker',
    label: '小王',
    isRed: false,
  });
  deck.push({
    id: '17-joker',
    rank: 17,
    suit: 'joker',
    label: '大王',
    isRed: true,
  });
  return deck;
}

function shuffleDeck(deck: Card[]): Card[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sortCardsDesc(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    return SUIT_ORDER[b.suit] - SUIT_ORDER[a.suit];
  });
}

function nextSeat(seat: SeatIndex): SeatIndex {
  return ((seat + 1) % 3) as SeatIndex;
}

function getBombMultiplier(count: number): number {
  return Math.min(16, Math.pow(2, Math.max(0, count)));
}

// ============================================================================
// 3. Complete Authentic 54-Card 斗地主 Hand Classifier & Comparator
// ============================================================================

function countByRank(cards: Card[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const c of cards) {
    map.set(c.rank, (map.get(c.rank) ?? 0) + 1);
  }
  return map;
}

function groupByRank(cards: Card[]): Map<number, Card[]> {
  const map = new Map<number, Card[]>();
  for (const c of cards) {
    const list = map.get(c.rank);
    if (list) list.push(c);
    else map.set(c.rank, [c]);
  }
  return map;
}

/**
 * Classifies a set of played cards into all valid 斗地主 hand interpretations.
 * Returning an array handles rare dual-interpretation hands like `4444 5555`
 * (which can validly act as either a `planeSingle` or `fourTwoPair`).
 */
function classifyAllHands(cards: Card[]): HandEval[] {
  const len = cards.length;
  if (len === 0) return [];

  const counts = countByRank(cards);
  const ranks = Array.from(counts.keys()).sort((a, b) => a - b);
  const results: HandEval[] = [];

  // 1. Rocket (王炸)
  if (len === 2 && counts.get(16) === 1 && counts.get(17) === 1) {
    results.push({ type: 'rocket', mainRank: 17, length: 1, label: '王炸', isBombLike: true });
    return results;
  }

  // 2. Single (单张)
  if (len === 1) {
    results.push({ type: 'single', mainRank: ranks[0], length: 1, label: '单张' });
    return results;
  }

  // 3. Pair (对子)
  if (len === 2 && ranks.length === 1) {
    results.push({ type: 'pair', mainRank: ranks[0], length: 1, label: '对子' });
    return results;
  }

  // 4. Triple (三不带)
  if (len === 3 && ranks.length === 1) {
    results.push({ type: 'triple', mainRank: ranks[0], length: 1, label: '三不带' });
    return results;
  }

  // 5. Bomb (炸弹)
  if (len === 4 && ranks.length === 1) {
    results.push({ type: 'bomb', mainRank: ranks[0], length: 1, label: '炸弹', isBombLike: true });
    return results;
  }

  // 6. Triple + 1 (三带一)
  if (len === 4 && ranks.length === 2) {
    const triRank = ranks.find((r) => counts.get(r) === 3);
    if (triRank !== undefined) {
      results.push({ type: 'tripleOne', mainRank: triRank, length: 1, label: '三带一' });
      return results;
    }
  }

  // 7. Triple + Pair (三带一对)
  if (len === 5 && ranks.length === 2) {
    const triRank = ranks.find((r) => counts.get(r) === 3);
    const pairRank = ranks.find((r) => counts.get(r) === 2);
    if (triRank !== undefined && pairRank !== undefined) {
      results.push({ type: 'triplePair', mainRank: triRank, length: 1, label: '三带一对' });
      return results;
    }
  }

  // 8. Straight (顺子: 5+ consecutive singles from 3..A)
  if (
    len >= 5 &&
    ranks.length === len &&
    ranks[ranks.length - 1] <= 14 &&
    ranks[ranks.length - 1] - ranks[0] === len - 1
  ) {
    results.push({
      type: 'straight',
      mainRank: ranks[ranks.length - 1],
      length: len,
      label: `顺子(${len}张)`,
    });
    return results;
  }

  // 9. Double Straight (连对: 3+ consecutive pairs from 3..A)
  if (
    len >= 6 &&
    len % 2 === 0 &&
    ranks.length === len / 2 &&
    ranks[ranks.length - 1] <= 14 &&
    ranks[ranks.length - 1] - ranks[0] === ranks.length - 1 &&
    ranks.every((r) => counts.get(r) === 2)
  ) {
    results.push({
      type: 'doubleStraight',
      mainRank: ranks[ranks.length - 1],
      length: ranks.length,
      label: `连对(${ranks.length}连)`,
    });
    return results;
  }

  // 10. Plane without wings (飞机不带: 2+ consecutive triples from 3..A)
  if (
    len >= 6 &&
    len % 3 === 0 &&
    ranks.length === len / 3 &&
    ranks[ranks.length - 1] <= 14 &&
    ranks[ranks.length - 1] - ranks[0] === ranks.length - 1 &&
    ranks.every((r) => counts.get(r) === 3)
  ) {
    results.push({
      type: 'plane',
      mainRank: ranks[ranks.length - 1],
      length: ranks.length,
      label: `飞机(${ranks.length}连)`,
    });
  }

  // 11. Plane with singles (飞机带单: k consecutive triples + k single cards)
  if (len >= 8 && len % 4 === 0) {
    const k = len / 4;
    let bestMain = -1;
    for (let start = 3; start + k - 1 <= 14; start++) {
      let ok = true;
      for (let r = start; r < start + k; r++) {
        if ((counts.get(r) ?? 0) < 3) {
          ok = false;
          break;
        }
      }
      if (ok) {
        bestMain = start + k - 1;
      }
    }
    if (bestMain !== -1) {
      results.push({
        type: 'planeSingle',
        mainRank: bestMain,
        length: k,
        label: `飞机带单(${k}连)`,
      });
    }
  }

  // 12. Plane with pairs (飞机带对: k consecutive triples + k pairs)
  if (len >= 10 && len % 5 === 0) {
    const k = len / 5;
    let bestMain = -1;
    for (let start = 3; start + k - 1 <= 14; start++) {
      let ok = true;
      for (let r = start; r < start + k; r++) {
        if ((counts.get(r) ?? 0) < 3) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      let wingsArePairs = true;
      for (const [r, cnt] of counts.entries()) {
        const used = r >= start && r < start + k ? 3 : 0;
        const rem = cnt - used;
        if (rem % 2 !== 0) {
          wingsArePairs = false;
          break;
        }
      }
      if (wingsArePairs) {
        bestMain = start + k - 1;
      }
    }
    if (bestMain !== -1) {
      results.push({
        type: 'planePair',
        mainRank: bestMain,
        length: k,
        label: `飞机带对(${k}连)`,
      });
    }
  }

  // 13. Four + Two Singles (四带二单)
  if (len === 6) {
    const quadRanks = ranks.filter((r) => counts.get(r) === 4);
    if (quadRanks.length > 0) {
      results.push({
        type: 'fourTwoSingle',
        mainRank: quadRanks[quadRanks.length - 1],
        length: 1,
        label: '四带二',
      });
    }
  }

  // 14. Four + Two Pairs (四带两对)
  if (len === 8) {
    const quadRanks = ranks.filter((r) => counts.get(r) === 4);
    for (let i = quadRanks.length - 1; i >= 0; i--) {
      const qr = quadRanks[i];
      let restAllEven = true;
      for (const [r, cnt] of counts.entries()) {
        const rem = r === qr ? cnt - 4 : cnt;
        if (rem % 2 !== 0) {
          restAllEven = false;
          break;
        }
      }
      if (restAllEven) {
        results.push({
          type: 'fourTwoPair',
          mainRank: qr,
          length: 1,
          label: '四带两对',
        });
        break;
      }
    }
  }

  return results;
}

function canEvalBeat(play: HandEval, target: HandEval | null): boolean {
  if (!target) return true;
  if (play.type === 'rocket') return true;
  if (target.type === 'rocket') return false;
  if (play.type === 'bomb') {
    if (target.type !== 'bomb') return true;
    return play.mainRank > target.mainRank;
  }
  return (
    play.type === target.type &&
    play.length === target.length &&
    play.mainRank > target.mainRank
  );
}

function resolveValidPlay(cards: Card[], target: HandEval | null): HandEval | null {
  const evals = classifyAllHands(cards);
  for (const ev of evals) {
    if (canEvalBeat(ev, target)) return ev;
  }
  return null;
}

// ============================================================================
// 4. Exhaustive Move Generator (Powers Smart Hints & AI)
// ============================================================================

function pickWeakSingles(
  byRank: Map<number, Card[]>,
  needed: number,
  excludeRanks: Set<number>,
  avoidBombs = true
): Card[] | null {
  if (needed === 0) return [];
  const chosen: Card[] = [];
  const ranksAsc = Array.from(byRank.keys()).sort((a, b) => a - b);

  const isRocket = byRank.has(16) && byRank.has(17);

  // Priority passes: pure singles -> pairs -> triples -> bombs/rocket
  const buckets: ((r: number, cnt: number) => boolean)[] = [
    (r, cnt) => cnt === 1 && !(isRocket && (r === 16 || r === 17)),
    (r, cnt) => cnt === 2 && r <= 14,
    (r, cnt) => cnt === 2 && r > 14,
    (_r, cnt) => cnt === 3,
    (r, cnt) => (avoidBombs ? false : cnt === 4 || (isRocket && (r === 16 || r === 17))),
  ];

  // Track how many taken from each rank
  const taken = new Map<number, number>();
  for (const pred of buckets) {
    for (const r of ranksAsc) {
      if (excludeRanks.has(r)) continue;
      const cards = byRank.get(r)!;
      if (!pred(r, cards.length)) continue;
      const already = taken.get(r) ?? 0;
      for (let i = already; i < cards.length && chosen.length < needed; i++) {
        chosen.push(cards[i]);
        taken.set(r, i + 1);
      }
      if (chosen.length >= needed) return chosen;
    }
  }

  // Fallback: take remaining available cards (even from bombs/rocket if forced)
  if (chosen.length < needed) {
    for (const r of ranksAsc) {
      if (excludeRanks.has(r)) continue;
      const cards = byRank.get(r)!;
      const already = taken.get(r) ?? 0;
      for (let i = already; i < cards.length && chosen.length < needed; i++) {
        chosen.push(cards[i]);
        taken.set(r, i + 1);
      }
      if (chosen.length >= needed) return chosen;
    }
  }

  return chosen.length === needed ? chosen : null;
}

function pickWeakPairs(
  byRank: Map<number, Card[]>,
  neededPairs: number,
  excludeRanks: Set<number>
): Card[] | null {
  if (neededPairs === 0) return [];
  const chosen: Card[] = [];
  const ranksAsc = Array.from(byRank.keys()).sort((a, b) => a - b);
  let pairsFound = 0;

  // Prefer pure pairs first, then triples, then bombs
  const passes = [
    (cnt: number) => cnt === 2,
    (cnt: number) => cnt === 3,
    (cnt: number) => cnt === 4,
  ];

  const usedCount = new Map<number, number>();
  for (const pred of passes) {
    for (const r of ranksAsc) {
      if (excludeRanks.has(r)) continue;
      const cards = byRank.get(r)!;
      if (!pred(cards.length)) continue;
      let used = usedCount.get(r) ?? 0;
      while (cards.length - used >= 2 && pairsFound < neededPairs) {
        chosen.push(cards[used], cards[used + 1]);
        used += 2;
        usedCount.set(r, used);
        pairsFound++;
      }
      if (pairsFound >= neededPairs) return chosen;
    }
  }

  return pairsFound === neededPairs ? chosen : null;
}

function buildRemainingByRank(
  byRank: Map<number, Card[]>,
  coreSet: Set<number>,
  consumedPerCore = 3
): Map<number, Card[]> {
  const remaining = new Map<number, Card[]>();
  for (const [r, cards] of byRank.entries()) {
    const rest = coreSet.has(r) ? cards.slice(consumedPerCore) : cards;
    if (rest.length > 0) {
      remaining.set(r, rest);
    }
  }
  return remaining;
}

function findAllBeatingPlays(hand: Card[], target: HandEval): CandidatePlay[] {
  const byRank = groupByRank(hand);
  const ranksAsc = Array.from(byRank.keys()).sort((a, b) => a - b);
  const candidates: CandidatePlay[] = [];

  const pushIfValid = (cards: Card[]) => {
    const ev = resolveValidPlay(cards, target);
    if (ev) {
      candidates.push({ cards: sortCardsDesc(cards), eval: ev });
    }
  };

  if (target.type === 'rocket') {
    return [];
  }

  // 1. Same-type higher plays (when target is not a bomb)
  if (target.type !== 'bomb') {
    switch (target.type) {
      case 'single': {
        // Order: pure singles first (least disruptive), then pairs, triples, bombs
        const nonBombs = ranksAsc.filter((r) => r > target.mainRank);
        const ordered = [
          ...nonBombs.filter((r) => byRank.get(r)!.length === 1),
          ...nonBombs.filter((r) => byRank.get(r)!.length === 2),
          ...nonBombs.filter((r) => byRank.get(r)!.length === 3),
          ...nonBombs.filter((r) => byRank.get(r)!.length === 4),
        ];
        for (const r of ordered) {
          pushIfValid([byRank.get(r)![0]]);
        }
        break;
      }
      case 'pair': {
        const eligible = ranksAsc.filter((r) => r > target.mainRank && byRank.get(r)!.length >= 2);
        const ordered = [
          ...eligible.filter((r) => byRank.get(r)!.length === 2),
          ...eligible.filter((r) => byRank.get(r)!.length === 3),
          ...eligible.filter((r) => byRank.get(r)!.length === 4),
        ];
        for (const r of ordered) {
          pushIfValid(byRank.get(r)!.slice(0, 2));
        }
        break;
      }
      case 'triple': {
        for (const r of ranksAsc) {
          if (r > target.mainRank && byRank.get(r)!.length >= 3) {
            pushIfValid(byRank.get(r)!.slice(0, 3));
          }
        }
        break;
      }
      case 'tripleOne': {
        for (const r of ranksAsc) {
          if (r > target.mainRank && byRank.get(r)!.length >= 3) {
            const wing = pickWeakSingles(byRank, 1, new Set([r]));
            if (wing) pushIfValid([...byRank.get(r)!.slice(0, 3), ...wing]);
          }
        }
        break;
      }
      case 'triplePair': {
        for (const r of ranksAsc) {
          if (r > target.mainRank && byRank.get(r)!.length >= 3) {
            const wing = pickWeakPairs(byRank, 1, new Set([r]));
            if (wing) pushIfValid([...byRank.get(r)!.slice(0, 3), ...wing]);
          }
        }
        break;
      }
      case 'straight': {
        const len = target.length;
        for (let maxR = target.mainRank + 1; maxR <= 14; maxR++) {
          const start = maxR - len + 1;
          if (start < 3) continue;
          const cards: Card[] = [];
          let ok = true;
          for (let r = start; r <= maxR; r++) {
            const group = byRank.get(r);
            if (!group || group.length < 1) {
              ok = false;
              break;
            }
            cards.push(group[0]);
          }
          if (ok) pushIfValid(cards);
        }
        break;
      }
      case 'doubleStraight': {
        const len = target.length;
        for (let maxR = target.mainRank + 1; maxR <= 14; maxR++) {
          const start = maxR - len + 1;
          if (start < 3) continue;
          const cards: Card[] = [];
          let ok = true;
          for (let r = start; r <= maxR; r++) {
            const group = byRank.get(r);
            if (!group || group.length < 2) {
              ok = false;
              break;
            }
            cards.push(group[0], group[1]);
          }
          if (ok) pushIfValid(cards);
        }
        break;
      }
      case 'plane':
      case 'planeSingle':
      case 'planePair': {
        const k = target.length;
        for (let maxR = target.mainRank + 1; maxR <= 14; maxR++) {
          const start = maxR - k + 1;
          if (start < 3) continue;
          const core: Card[] = [];
          const coreSet = new Set<number>();
          let ok = true;
          for (let r = start; r <= maxR; r++) {
            const group = byRank.get(r);
            if (!group || group.length < 3) {
              ok = false;
              break;
            }
            core.push(group[0], group[1], group[2]);
            coreSet.add(r);
          }
          if (!ok) continue;
          if (target.type === 'plane') {
            pushIfValid(core);
          } else if (target.type === 'planeSingle') {
            const remainingByRank = buildRemainingByRank(byRank, coreSet);
            const wings = pickWeakSingles(remainingByRank, k, new Set());
            if (wings) pushIfValid([...core, ...wings]);
          } else {
            const wings = pickWeakPairs(byRank, k, coreSet);
            if (wings) pushIfValid([...core, ...wings]);
          }
        }
        break;
      }
      case 'fourTwoSingle': {
        for (const r of ranksAsc) {
          if (r > target.mainRank && byRank.get(r)!.length === 4) {
            const wings = pickWeakSingles(byRank, 2, new Set([r]));
            if (wings) pushIfValid([...byRank.get(r)!, ...wings]);
          }
        }
        break;
      }
      case 'fourTwoPair': {
        for (const r of ranksAsc) {
          if (r > target.mainRank && byRank.get(r)!.length === 4) {
            const wings = pickWeakPairs(byRank, 2, new Set([r]));
            if (wings) pushIfValid([...byRank.get(r)!, ...wings]);
          }
        }
        break;
      }
    }
  }

  // 2. Bombs
  for (const r of ranksAsc) {
    if (byRank.get(r)!.length === 4) {
      if (target.type !== 'bomb' || r > target.mainRank) {
        pushIfValid(byRank.get(r)!);
      }
    }
  }

  // 3. Rocket
  if (byRank.has(16) && byRank.has(17)) {
    pushIfValid([byRank.get(17)![0], byRank.get(16)![0]]);
  }

  return candidates;
}

/**
 * Generates prioritized smart leading plays (used both for Player "Hint" when leading
 * and for AI leading logic).
 */
function generateLeadingPlays(hand: Card[]): CandidatePlay[] {
  if (hand.length === 0) return [];
  const results: CandidatePlay[] = [];
  const seenKeys = new Set<string>();

  const addCandidate = (cards: Card[]) => {
    const sorted = sortCardsDesc(cards);
    const key = sorted.map((c) => c.id).join(',');
    if (seenKeys.has(key)) return;
    const ev = resolveValidPlay(sorted, null);
    if (ev) {
      seenKeys.add(key);
      results.push({ cards: sorted, eval: ev });
    }
  };

  // First check if the ENTIRE hand can be played in one go!
  const wholeEval = resolveValidPlay(hand, null);
  if (wholeEval) {
    addCandidate(hand);
  }

  const byRank = groupByRank(hand);
  const ranksAsc = Array.from(byRank.keys()).sort((a, b) => a - b);

  // 1. Planes (with wings or pure — 2s cannot be part of a plane)
  const planeTripleRanks = ranksAsc.filter((r) => r <= 14 && byRank.get(r)!.length === 3);
  for (let i = 0; i < planeTripleRanks.length; i++) {
    let j = i;
    while (j + 1 < planeTripleRanks.length && planeTripleRanks[j + 1] === planeTripleRanks[j] + 1) {
      j++;
    }
    const runLen = j - i + 1;
    if (runLen >= 2) {
      const core: Card[] = [];
      const coreSet = new Set<number>();
      for (let m = i; m <= j; m++) {
        core.push(...byRank.get(planeTripleRanks[m])!.slice(0, 3));
        coreSet.add(planeTripleRanks[m]);
      }
      const remainingByRank = buildRemainingByRank(byRank, coreSet);
      const singleWings = pickWeakSingles(remainingByRank, runLen, new Set(), true);
      if (singleWings) addCandidate([...core, ...singleWings]);
      const pairWings = pickWeakPairs(byRank, runLen, coreSet);
      if (pairWings) addCandidate([...core, ...pairWings]);
      addCandidate(core);
      i = j;
    }
  }

  // Also allow core ranks with >= 3 cards (e.g. a quad whose 4th card serves as a wing)
  // when forming a closing/winning plane that empties the entire hand!
  const planeClosingCoreRanks = ranksAsc.filter((r) => r <= 14 && byRank.get(r)!.length >= 3);
  for (let i = 0; i < planeClosingCoreRanks.length; i++) {
    let j = i;
    while (
      j + 1 < planeClosingCoreRanks.length &&
      planeClosingCoreRanks[j + 1] === planeClosingCoreRanks[j] + 1
    ) {
      j++;
    }
    if (j - i + 1 >= 2) {
      for (let start = i; start <= j; start++) {
        for (let end = start + 1; end <= j; end++) {
          const k = end - start + 1;
          if (k * 3 !== hand.length && k * 4 !== hand.length && k * 5 !== hand.length) {
            continue;
          }
          const core: Card[] = [];
          const coreSet = new Set<number>();
          for (let m = start; m <= end; m++) {
            const rank = planeClosingCoreRanks[m];
            core.push(...byRank.get(rank)!.slice(0, 3));
            coreSet.add(rank);
          }
          if (k * 3 === hand.length) {
            addCandidate(core);
          } else if (k * 4 === hand.length) {
            const remainingByRank = buildRemainingByRank(byRank, coreSet);
            const singleWings = pickWeakSingles(remainingByRank, k, new Set(), false);
            if (singleWings && core.length + singleWings.length === hand.length) {
              addCandidate([...core, ...singleWings]);
            }
          } else if (k * 5 === hand.length) {
            const remainingByRank = buildRemainingByRank(byRank, coreSet);
            const pairWings = pickWeakPairs(remainingByRank, k, new Set());
            if (pairWings && core.length + pairWings.length === hand.length) {
              addCandidate([...core, ...pairWings]);
            }
          }
        }
      }
      i = j;
    }
  }

  // 2. Double Straights (连对, 3+ consecutive pairs)
  const pairUpRanks = ranksAsc.filter(
    (r) => r <= 14 && byRank.get(r)!.length >= 2 && byRank.get(r)!.length < 4
  );
  for (let i = 0; i < pairUpRanks.length; i++) {
    let j = i;
    while (j + 1 < pairUpRanks.length && pairUpRanks[j + 1] === pairUpRanks[j] + 1) {
      j++;
    }
    if (j - i + 1 >= 3) {
      const cards: Card[] = [];
      for (let m = i; m <= j; m++) {
        cards.push(...byRank.get(pairUpRanks[m])!.slice(0, 2));
      }
      addCandidate(cards);
      i = j;
    }
  }

  // 3. Straights (顺子, 5+ consecutive ranks, avoiding bombs)
  const straightRanks = ranksAsc.filter((r) => r <= 14 && byRank.get(r)!.length < 4);
  for (let i = 0; i < straightRanks.length; i++) {
    let j = i;
    while (j + 1 < straightRanks.length && straightRanks[j + 1] === straightRanks[j] + 1) {
      j++;
    }
    if (j - i + 1 >= 5) {
      const cards: Card[] = [];
      for (let m = i; m <= j; m++) {
        cards.push(byRank.get(straightRanks[m])![0]);
      }
      addCandidate(cards);
      i = j;
    }
  }

  // 4. Triples + weak single/pair (includes standalone 222 / 222+x / 222+xx)
  const allTripleRanks = ranksAsc.filter((r) => byRank.get(r)!.length === 3);
  for (const r of allTripleRanks) {
    const core = byRank.get(r)!.slice(0, 3);
    const singleW = pickWeakSingles(byRank, 1, new Set([r]), true);
    if (singleW && singleW[0].rank <= 13) addCandidate([...core, ...singleW]);
    const pairW = pickWeakPairs(byRank, 1, new Set([r]));
    if (pairW && pairW[0].rank <= 12) addCandidate([...core, ...pairW]);
    addCandidate(core);
  }

  // 5. Pure pairs (ascending)
  for (const r of ranksAsc) {
    if (byRank.get(r)!.length === 2) {
      addCandidate(byRank.get(r)!);
    }
  }

  // 6. Pure singles (ascending)
  for (const r of ranksAsc) {
    if (byRank.get(r)!.length === 1) {
      addCandidate(byRank.get(r)!);
    }
  }

  // 7. Bombs / Rocket (last resort when leading)
  for (const r of ranksAsc) {
    if (byRank.get(r)!.length === 4) {
      addCandidate(byRank.get(r)!);
    }
  }
  if (byRank.has(16) && byRank.has(17)) {
    addCandidate([byRank.get(17)![0], byRank.get(16)![0]]);
  }

  // Fallback: single lowest card
  if (results.length === 0) {
    addCandidate([hand[hand.length - 1]]);
  }

  return results;
}

// ============================================================================
// 5. Arena-Aware Furry AI Brain (Bidding + Playing + Peasant Cooperation)
// ============================================================================

function evaluateHandStrength(hand: Card[]): number {
  const byRank = groupByRank(hand);
  let score = 0;

  if (byRank.has(17)) score += 4.2;
  if (byRank.has(16)) score += 3.0;
  if (byRank.has(16) && byRank.has(17)) score += 3.0; // Rocket synergy

  const twos = byRank.get(15)?.length ?? 0;
  score += twos * 2.2;

  const aces = byRank.get(14)?.length ?? 0;
  score += aces * 0.85;

  const kings = byRank.get(13)?.length ?? 0;
  score += kings * 0.4;

  let isolatedLowSingles = 0;
  for (const [r, cards] of byRank.entries()) {
    if (cards.length === 4) score += 4.5;
    else if (cards.length === 3 && r >= 10) score += 1.2;
    else if (cards.length === 1 && r <= 9) isolatedLowSingles++;
  }
  score -= Math.max(0, isolatedLowSingles - 3) * 0.45;

  return score;
}

function decideAiBid(hand: Card[], currentHighBid: number, arena: ArenaId): number {
  const score = evaluateHandStrength(hand);

  if (arena === 'teahouse') {
    // Gentle AI: lets player grab landlord more easily
    if (score >= 13.5 && currentHighBid < 3) return 3;
    if (score >= 10.5 && currentHighBid < 2) return 2;
    if (score >= 8.0 && currentHighBid < 1) return 1;
    return 0;
  }

  if (arena === 'parlor') {
    if (score >= 11.5 && currentHighBid < 3) return 3;
    if (score >= 8.8 && currentHighBid < 2) return 2;
    if (score >= 6.4 && currentHighBid < 1) return 1;
    return 0;
  }

  // Champion: aggressive bidding!
  if (score >= 9.8 && currentHighBid < 3) return 3;
  if (score >= 7.2 && currentHighBid < 2) return 2;
  if (score >= 5.2 && currentHighBid < 1) return 1;
  return 0;
}

function decideAiPlay(params: {
  seat: SeatIndex;
  hand: Card[];
  target: HandEval | null;
  lastPlaySeat: SeatIndex | null;
  landlordSeat: SeatIndex;
  handCounts: [number, number, number];
  arena: ArenaId;
}): CandidatePlay | null {
  const { seat, hand, target, lastPlaySeat, landlordSeat, handCounts, arena } = params;
  const isLandlord = seat === landlordSeat;
  const enemyCounts = ([0, 1, 2] as SeatIndex[])
    .filter((s) => (isLandlord ? s !== landlordSeat : s === landlordSeat))
    .map((s) => handCounts[s]);
  const minEnemyCards = Math.min(...enemyCounts);
  const teammateSeat = !isLandlord
    ? (([0, 1, 2] as SeatIndex[]).find((s) => s !== seat && s !== landlordSeat) ?? null)
    : null;
  const teammateCards = teammateSeat !== null ? handCounts[teammateSeat] : 99;

  // --- CASE A: LEADING A FRESH TRICK ---
  if (!target) {
    const leading = generateLeadingPlays(hand);
    if (leading.length === 0) return null;

    // Immediate win if entire hand is one valid play!
    if (leading[0].cards.length === hand.length) {
      return leading[0];
    }

    // Teahouse: simple friendly opening (smallest single/pair/simple combo)
    if (arena === 'teahouse') {
      const nonBomb = leading.filter((c) => !c.eval.isBombLike);
      const pool = nonBomb.length > 0 ? nonBomb : leading;
      // Pick a small safe lead
      const simple = pool.find(
        (c) =>
          (c.eval.type === 'single' ||
            c.eval.type === 'pair' ||
            c.eval.type === 'tripleOne' ||
            c.eval.type === 'straight') &&
          c.eval.mainRank <= 12
      );
      return simple ?? pool[pool.length - 1];
    }

    // Parlor & Champion: Peasant feeds teammate who has 1 or 2 cards!
    if (!isLandlord && teammateCards === 1) {
      const lowSingle = leading.find((c) => c.eval.type === 'single' && c.eval.mainRank <= 10);
      if (lowSingle) return lowSingle;
    }
    if (!isLandlord && teammateCards === 2) {
      const lowPair = leading.find((c) => c.eval.type === 'pair' && c.eval.mainRank <= 11);
      if (lowPair) return lowPair;
    }

    // If enemy has only 1 card left, avoid leading small singles!
    if (minEnemyCards === 1) {
      const multi = leading.find((c) => !c.eval.isBombLike && c.cards.length >= 2);
      if (multi) return multi;
      // Otherwise lead highest non-bomb single to pressure!
      const singles = leading.filter((c) => c.eval.type === 'single');
      if (singles.length > 0) return singles[singles.length - 1];
    }

    // Prefer unloading multi-card combos (planes, double straights, straights, triple+wings)
    const combo = leading.find(
      (c) =>
        !c.eval.isBombLike &&
        (c.eval.type === 'planeSingle' ||
          c.eval.type === 'planePair' ||
          c.eval.type === 'plane' ||
          c.eval.type === 'doubleStraight' ||
          c.eval.type === 'straight' ||
          c.eval.type === 'tripleOne' ||
          c.eval.type === 'triplePair') &&
        c.eval.mainRank <= 13
    );
    if (combo) return combo;

    // Otherwise smallest non-bomb pair or single
    const lowNonBomb = leading.find((c) => !c.eval.isBombLike && c.eval.mainRank <= 13);
    return lowNonBomb ?? leading[0];
  }

  // --- CASE B: FOLLOWING AN EXISTING TRICK ---
  const beating = findAllBeatingPlays(hand, target);
  if (beating.length === 0) return null;

  // Immediate win! Always take it!
  const winningPlay = beating.find((c) => c.cards.length === hand.length);
  if (winningPlay) return winningPlay;

  const lastWasTeammate =
    !isLandlord && lastPlaySeat !== null && lastPlaySeat !== landlordSeat && lastPlaySeat !== seat;

  // Peasant Cooperation in Parlor & Champion!
  if (lastWasTeammate && arena !== 'teahouse') {
    // Let teammate keep control if they played high, bombed, or are nearly out
    if (
      target.isBombLike ||
      target.mainRank >= 12 ||
      teammateCards <= 5 ||
      (arena === 'parlor' && target.mainRank >= 10)
    ) {
      return null;
    }
    // In Champion, only overtake teammate's low single if next seat is Landlord and we want to block
    const nextIsLandlord = nextSeat(seat) === landlordSeat;
    if (arena === 'champion' && nextIsLandlord && target.type === 'single' && target.mainRank <= 9) {
      const blocker = beating.find(
        (c) => c.eval.type === 'single' && c.eval.mainRank >= 12 && c.eval.mainRank <= 15
      );
      if (blocker) return blocker;
    }
    return null;
  }

  const normalPlays = beating.filter((c) => !c.eval.isBombLike);
  const bombPlays = beating.filter((c) => c.eval.isBombLike);

  // If we have normal (non-bomb) plays
  if (normalPlays.length > 0) {
    // In Champion: if next player is Landlord and enemy is dangerously low, block with a strong card
    if (arena === 'champion' && minEnemyCards <= 3 && target.type === 'single') {
      const strongBlocker = normalPlays[normalPlays.length - 1];
      return strongBlocker;
    }

    // Avoid wasting 2 or Jokers on trivial early tricks in Teahouse
    const first = normalPlays[0];
    if (
      arena === 'teahouse' &&
      !lastWasTeammate &&
      target.type === 'single' &&
      target.mainRank <= 10 &&
      first.eval.mainRank >= 16 &&
      minEnemyCards > 6
    ) {
      return null;
    }

    // In Parlor/Champion, avoid breaking a bomb or rocket just to play a single/pair unless enemy <= 4 cards
    if (arena !== 'teahouse' && minEnemyCards > 4) {
      const byRank = groupByRank(hand);
      const hasRocket = byRank.has(16) && byRank.has(17);
      const nonBreaking = normalPlays.find((c) => {
        if (
          hasRocket &&
          c.eval.type === 'single' &&
          (c.eval.mainRank === 16 || c.eval.mainRank === 17)
        ) {
          return false;
        }
        if (c.eval.type === 'single' || c.eval.type === 'pair') {
          return (byRank.get(c.eval.mainRank)?.length ?? 0) < 4;
        }
        return true;
      });
      if (nonBreaking) return nonBreaking;
      // Fall through to bombPlays evaluation instead of breaking bomb/rocket or immediately passing
    } else {
      return first;
    }
  }

  // Only Bomb / Rocket options remain
  if (bombPlays.length > 0) {
    if (arena === 'teahouse') {
      // Gentle AI only bombs if enemy is almost out or 35% fun chance when target is big
      if (minEnemyCards <= 4 || (target.mainRank >= 15 && Math.random() < 0.35)) {
        return bombPlays[0];
      }
      return null;
    }

    if (arena === 'parlor') {
      if (
        minEnemyCards <= 7 ||
        target.type === 'bomb' ||
        target.type === 'plane' ||
        target.type === 'planeSingle' ||
        target.type === 'planePair' ||
        hand.length <= 6
      ) {
        return bombPlays[0];
      }
      return null;
    }

    // Champion: aggressive bomb calculation & multiplier chasing!
    if (
      minEnemyCards <= 9 ||
      target.type === 'bomb' ||
      target.mainRank >= 14 ||
      target.length >= 3 ||
      hand.length <= 8
    ) {
      return bombPlays[0];
    }
  }

  return null;
}

// ============================================================================
// 6. Visual Subcomponents (Playing Cards, Card Backs, VFX Banner)
// ============================================================================

function PlayingCardView({
  card,
  selected = false,
  compact = false,
  mini = false,
  interactive = false,
  highlighted = false,
  narrowFan = false,
  style,
  onPointerDown,
  onPointerEnter,
  onKeyToggle,
}: {
  card: Card;
  selected?: boolean;
  compact?: boolean;
  mini?: boolean;
  interactive?: boolean;
  highlighted?: boolean;
  narrowFan?: boolean;
  style?: React.CSSProperties;
  onPointerDown?: () => void;
  onPointerEnter?: () => void;
  onKeyToggle?: () => void;
}) {
  const isJoker = card.suit === 'joker';
  const colorClass = card.isRed ? 'text-rose-600' : 'text-slate-900';

  if (mini) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center border-2 border-[#2a170b] bg-gradient-to-b from-[#fffdf7] to-[#f4ebd9] shadow-[2px_2px_0_0_rgba(20,10,4,0.55)] select-none [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-5 ${
          isJoker
            ? 'h-11 w-8 px-0.5'
            : 'h-11 w-8'
        }`}
        style={style}
      >
        {isJoker ? (
          <>
            <span className={`text-[10px] font-black leading-none ${colorClass}`}>
              {card.rank === 17 ? '大' : '小'}
            </span>
            <PixelUiIcon name={card.rank === 17 ? 'crown' : 'star'} size={11} className="[@media(max-height:480px)]:!h-2.5 [@media(max-height:480px)]:!w-2.5" />
          </>
        ) : (
          <>
            <span className={`text-[11px] [@media(max-height:480px)]:text-[10px] font-black leading-none ${colorClass}`}>
              {card.label}
            </span>
            <span className={`text-[11px] [@media(max-height:480px)]:text-[10px] leading-none ${colorClass}`}>{card.suit}</span>
          </>
        )}
      </div>
    );
  }

  if (compact) {
    return (
      <div
        className={`relative flex flex-col justify-between border-2 border-[#2a170b] bg-gradient-to-b from-[#fffef9] to-[#f3ead6] p-1 [@media(max-height:480px)]:h-[48px] [@media(max-height:480px)]:w-[36px] [@media(max-height:480px)]:p-0.5 shadow-[3px_3px_0_0_rgba(16,8,4,0.5)] select-none ${
          isJoker ? 'h-[72px] w-[50px]' : 'h-[72px] w-[50px]'
        }`}
        style={style}
      >
        <div className={`flex flex-col items-center self-start leading-none ${colorClass}`}>
          {isJoker ? (
            <span className="text-[10px] font-black tracking-tighter">
              {card.rank === 17 ? '大王' : '小王'}
            </span>
          ) : (
            <>
              <span className="text-xs [@media(max-height:480px)]:text-[10px] font-black">{card.label}</span>
              <span className="text-[11px] [@media(max-height:480px)]:text-[10px]">{card.suit}</span>
            </>
          )}
        </div>
        <div className={`self-center text-xl [@media(max-height:480px)]:text-sm leading-none ${colorClass}`}>
          {isJoker ? (
            <PixelUiIcon name={card.rank === 17 ? 'crown' : 'star'} size={18} className="[@media(max-height:480px)]:!h-3.5 [@media(max-height:480px)]:!w-3.5" />
          ) : (
            card.suit
          )}
        </div>
      </div>
    );
  }

  const resolvedStyle =
    style?.width != null
      ? {
          ...style,
          minWidth: style.minWidth ?? style.width,
          maxWidth: style.maxWidth ?? style.width,
        }
      : style;

  return (
    <button
      type="button"
      data-card-id={card.id}
      aria-pressed={selected}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.preventDefault();
        onPointerDown?.();
      }}
      onPointerEnter={() => {
        if (!interactive) return;
        onPointerEnter?.();
      }}
      onKeyDown={(e) => {
        if (!interactive || e.repeat) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onKeyToggle?.();
        }
      }}
      style={resolvedStyle}
      className={`group relative flex min-w-0 h-[106px] w-[72px] shrink-0 flex-col justify-between overflow-hidden border-2 bg-gradient-to-b from-[#fffef9] via-[#fffaf0] to-[#efe3c8] p-1 sm:p-1.5 [@media(max-height:480px)]:p-0.5 text-left select-none transition-[transform,box-shadow,border-color] duration-150 sm:h-[116px] sm:w-[78px] [@media(max-height:480px)]:h-[86px] [@media(max-height:480px)]:w-[60px] ${
        selected
          ? '-translate-y-[14px] [@media(max-height:480px)]:-translate-y-[10px] border-amber-400 shadow-[4px_6px_0_0_rgba(20,10,4,0.7),0_0_0_2px_rgba(251,191,36,0.95)]'
          : highlighted
            ? '-translate-y-[5px] border-emerald-400 shadow-[4px_4px_0_0_rgba(16,8,4,0.65)]'
            : 'border-[#2a170b] shadow-[3px_4px_0_0_rgba(16,8,4,0.6)] hover:-translate-y-[4px]'
      } ${interactive ? 'cursor-pointer' : 'cursor-default'}`}
    >
      {/* Top-Left Pip */}
      <div className={`flex flex-col items-center self-start leading-none ${colorClass}`}>
        {isJoker ? (
          <div className="flex flex-col items-center text-[10px] sm:text-[11px] font-black leading-[1.05]">
            <span>{card.rank === 17 ? '大' : '小'}</span>
            <span>王</span>
            {narrowFan && (
              <PixelUiIcon
                name={card.rank === 17 ? 'crown' : 'star'}
                size={13}
                className="mt-0.5"
              />
            )}
          </div>
        ) : (
          <>
            <span className="text-xs font-black tracking-tight sm:text-base [@media(max-height:480px)]:text-xs">{card.label}</span>
            <span className="text-[11px] sm:text-sm [@media(max-height:480px)]:text-[10px]">{card.suit}</span>
          </>
        )}
      </div>

      {/* Center Art */}
      <div className="pointer-events-none flex flex-1 items-center justify-center">
        {isJoker ? (
          narrowFan ? null : (
            <div
              className={`flex flex-col items-center ${
                card.rank === 17 ? 'text-rose-500' : 'text-slate-700'
              }`}
            >
              <PixelUiIcon name={card.rank === 17 ? 'crown' : 'star'} size={24} />
              <span className="mt-0.5 text-[10px] font-bold tracking-widest opacity-80">JOKER</span>
            </div>
          )
        ) : (
          <span className={`text-xl leading-none opacity-90 sm:text-2xl [@media(max-height:480px)]:text-base ${colorClass}`}>{card.suit}</span>
        )}
      </div>

      {/* Bottom-Right Tiny Corner */}
      {!isJoker && (
        <div
          className={`self-end rotate-180 text-[10px] font-bold leading-none opacity-65 [@media(max-height:480px)]:hidden ${colorClass}`}
        >
          {card.label}
          {card.suit}
        </div>
      )}

      {/* Subtle golden sheen when selected */}
      {selected && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-amber-300/10 via-transparent to-yellow-200/25" />
      )}
    </button>
  );
}

function CardBackMini({ count }: { count: number }) {
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <div className="relative flex h-11 w-8 [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-4 items-center justify-center border-2 border-[#2a170b] bg-gradient-to-br from-rose-700 via-red-800 to-amber-900 shadow-[2px_2px_0_0_rgba(16,8,4,0.65)]">
        <div className="flex h-8 w-5 [@media(max-height:480px)]:h-4 [@media(max-height:480px)]:w-2.5 items-center justify-center border border-amber-200/50 bg-red-950/50">
          <PixelUiIcon name="paw" size={12} className="[@media(max-height:480px)]:!h-2.5 [@media(max-height:480px)]:!w-2.5" />
        </div>
      </div>
      <div className="flex flex-col">
        <span
          className={`text-sm [@media(max-height:480px)]:text-xs font-black leading-none whitespace-nowrap ${
            count <= 2 ? 'text-rose-300' : 'text-amber-100'
          }`}
        >
          {count} 张
        </span>
        {count <= 2 && count > 0 && (
          <span className="mt-0.5 border border-[#2a170b] bg-rose-600 px-1 py-0.5 text-[10px] font-black text-white whitespace-nowrap">
            {count === 1 ? '报单!' : '报双!'}
          </span>
        )}
      </div>
    </div>
  );
}

const VFX_PARTICLES: ReadonlyArray<{
  left: string;
  top: string;
  delay: string;
  icon: PixelUiIconName;
}> = [
  { left: '12%', top: '28%', delay: '0ms', icon: 'sparkle' },
  { left: '24%', top: '65%', delay: '60ms', icon: 'firework' },
  { left: '36%', top: '20%', delay: '120ms', icon: 'star' },
  { left: '50%', top: '16%', delay: '40ms', icon: 'crown' },
  { left: '65%', top: '22%', delay: '90ms', icon: 'sparkle' },
  { left: '78%', top: '62%', delay: '140ms', icon: 'star' },
  { left: '86%', top: '30%', delay: '70ms', icon: 'firework' },
  { left: '42%', top: '74%', delay: '110ms', icon: 'sparkle' },
  { left: '58%', top: '72%', delay: '50ms', icon: 'star' },
];

function DramaticVfxOverlay({ banner }: { banner: BannerVfx | null }) {
  if (!banner) return null;

  const themeMap: Record<BannerVfx['kind'], string> = {
    rocket: 'from-amber-700 via-amber-500 to-rose-700 border-yellow-200',
    bomb: 'from-orange-600 via-red-600 to-amber-500 border-amber-200',
    plane: 'from-amber-600 via-yellow-500 to-orange-700 border-amber-100',
    straight: 'from-emerald-700 via-emerald-600 to-amber-600 border-emerald-200',
    doubleStraight: 'from-rose-700 via-amber-600 to-orange-700 border-amber-200',
    fourTwo: 'from-amber-500 via-orange-500 to-rose-500 border-amber-100',
    spring: 'from-pink-500 via-rose-400 to-amber-300 border-pink-100',
  };

  return (
    <div
      key={banner.id}
      className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-hidden"
    >
      {/* Flash backdrop for bombs & rockets */}
      {(banner.kind === 'bomb' || banner.kind === 'rocket') && (
        <div className="landlord-flash absolute inset-0 bg-gradient-to-r from-amber-500/30 via-rose-500/35 to-amber-500/30" />
      )}

      {/* Particle Bursts */}
      {VFX_PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="landlord-particle absolute"
          style={{ left: p.left, top: p.top, animationDelay: p.delay }}
        >
          <PixelUiIcon
            name={
              banner.kind === 'rocket'
                ? idx % 2 === 0
                  ? 'firework'
                  : 'crown'
                : banner.kind === 'bomb'
                  ? idx % 2 === 0
                    ? 'firework'
                    : 'sword'
                  : banner.kind === 'plane'
                    ? idx % 2 === 0
                      ? 'sparkle'
                      : 'star'
                    : p.icon
            }
            size={24}
          />
        </span>
      ))}

      {/* Main Banner Ribbon */}
      <div
        className={`landlord-banner-pop relative flex flex-col items-center border-2 bg-gradient-to-r px-8 py-3.5 text-center shadow-[6px_6px_0_0_rgba(12,6,4,0.8)] ${themeMap[banner.kind]}`}
      >
        <div className="flex items-center gap-2 text-2xl font-black tracking-wider text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.85)] sm:text-3xl">
          <PixelUiIcon name={banner.icon} size={26} />
          <span>{banner.title}</span>
          <PixelUiIcon name={banner.icon} size={26} />
        </div>
        <div className="mt-1 border border-[#2a170b] bg-black/55 px-3 py-0.5 text-xs font-bold text-amber-100">
          {banner.actorName} · {banner.subtitle}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 7. Main Modal Component
// ============================================================================

export function FurryLandlordModal({
  open,
  character,
  onClose,
}: {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}) {
  // Wallet & Session Stats
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const [coins, setCoins] = useState<number>(0);
  const [arenaId, setArenaId] = useState<ArenaId>('teahouse');
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [showRules, setShowRules] = useState<boolean>(false);
  const [landlordStats, setLandlordStats] = useState<LandlordPersistentStats>(() =>
    loadLandlordStats()
  );
  const [sessionStats, setSessionStats] = useState({ games: 0, wins: 0, streak: 0, netCoins: 0 });

  // Match State
  const [hands, setHands] = useState<[Card[], Card[], Card[]]>([[], [], []]);
  const [bottomCards, setBottomCards] = useState<Card[]>([]);
  const [bottomRevealed, setBottomRevealed] = useState<boolean>(false);
  const [currentTurn, setCurrentTurn] = useState<SeatIndex>(0);
  const [firstBidder, setFirstBidder] = useState<SeatIndex>(0);
  const [bidTurnsDone, setBidTurnsDone] = useState<number>(0);
  const [highestBid, setHighestBid] = useState<number>(0);
  const [highestBidder, setHighestBidder] = useState<SeatIndex | null>(null);
  const [landlordSeat, setLandlordSeat] = useState<SeatIndex | null>(null);

  // Trick State
  const [lastPlay, setLastPlay] = useState<HandEval | null>(null);
  const [lastPlaySeat, setLastPlaySeat] = useState<SeatIndex | null>(null);
  const [passCount, setPassCount] = useState<number>(0);
  const [tablePlays, setTablePlays] = useState<[Card[] | 'pass' | null, Card[] | 'pass' | null, Card[] | 'pass' | null]>([
    null,
    null,
    null,
  ]);
  const [seatBubbles, setSeatBubbles] = useState<[string | null, string | null, string | null]>([
    null,
    null,
    null,
  ]);
  const [playCounts, setPlayCounts] = useState<[number, number, number]>([0, 0, 0]);
  const [bombCount, setBombCount] = useState<number>(0);

  // Player Selection, Drag-Select, Smart Hint & Toast
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hintIndex, setHintIndex] = useState<number>(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [vfxBanner, setVfxBanner] = useState<BannerVfx | null>(null);
  const [tableShaking, setTableShaking] = useState<boolean>(false);
  const [settlement, setSettlement] = useState<SettlementSummary | null>(null);
  const [turnTransitioning, setTurnTransitioning] = useState<boolean>(false);
  const [confirmExit, setConfirmExit] = useState<boolean>(false);
  const [isOccluded, setIsOccluded] = useState<boolean>(false);
  const [isTabHidden, setIsTabHidden] = useState<boolean>(
    () => typeof document !== 'undefined' && document.hidden
  );

  // Refs for timers, drag selection & stale-callback prevention
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const settledOverlayRef = useRef<HTMLDivElement | null>(null);
  const settledCtaRef = useRef<HTMLButtonElement | null>(null);
  const continueMatchBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusBeforeConfirmRef = useRef<HTMLElement | null>(null);
  const wasConfirmExitOpenRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const matchIdRef = useRef<number>(0);
  const settledAtRef = useRef<number>(0);
  const turnActionLockRef = useRef<boolean>(false);
  const dragModeRef = useRef<'add' | 'remove' | null>(null);
  const vfxIdRef = useRef<number>(0);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const handContainerRef = useRef<HTMLDivElement | null>(null);
  const [handContainerWidth, setHandContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.min(640, Math.max(260, window.innerWidth - 46)) : 640
  );
  const [isShortLandscape, setIsShortLandscape] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight <= 480 && window.innerWidth >= 480 : false
  );
  const activeMatchRef = useRef<{
    phase: GamePhase;
    landlordSeat: SeatIndex | null;
    highestBid: number;
    bombCount: number;
    baseStake: number;
    entryCoins: number;
    playCounts: [number, number, number];
    pendingWinnerSeat: SeatIndex | null;
    settled: boolean;
  }>({
    phase: 'lobby',
    landlordSeat: null,
    highestBid: 0,
    bombCount: 0,
    baseStake: ARENA_CONFIGS[0].baseStake,
    entryCoins: 0,
    playCounts: [0, 0, 0],
    pendingWinnerSeat: null,
    settled: true,
  });

  const arena = useMemo(
    () => ARENA_CONFIGS.find((a) => a.id === arenaId) ?? ARENA_CONFIGS[0],
    [arenaId]
  );
  const arenaBaseStakeRef = useRef<number>(arena.baseStake);
  arenaBaseStakeRef.current = arena.baseStake;

  const seatMetas = useMemo<[SeatMeta, SeatMeta, SeatMeta]>(
    () => [
      {
        seat: 0,
        name: character.nickname || (EDITION.isPureGame ? '小镇旅人' : '东东旅人'),
        title: '牌桌主角',
        avatarBg: 'from-emerald-600 to-teal-800',
      },
      AI_RIGHT_META,
      AI_LEFT_META,
    ],
    [character.nickname]
  );

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const flashToast = useCallback(
    (msg: string, durationMs = 2200) => {
      setToastMsg(msg);
      schedule(() => {
        setToastMsg((curr) => (curr === msg ? null : curr));
      }, durationMs);
    },
    [schedule]
  );

  const triggerVfx = useCallback(
    (
      kind: BannerVfx['kind'],
      title: string,
      subtitle: string,
      icon: PixelUiIconName,
      actorName: string,
      shake = false
    ) => {
      vfxIdRef.current += 1;
      const id = vfxIdRef.current;
      setVfxBanner({ id, kind, title, subtitle, icon, actorName, shake });
      if (shake) {
        setTableShaking(true);
        schedule(() => setTableShaking(false), 520);
      }
      schedule(() => {
        setVfxBanner((curr) => (curr && curr.id === id ? null : curr));
      }, 1650);
    },
    [schedule]
  );

  // Synchronously settle active match on abandon ("换场馆"), close, or unmount
  // to prevent mid-game risk-free forfeits and 620ms post-play settlement dodges.
  const settleForfeitIfActive = useCallback((isUnmounting: boolean) => {
    const m = activeMatchRef.current;
    if (m.phase !== 'playing' || m.settled || m.landlordSeat === null) {
      return;
    }
    m.settled = true;
    m.phase = 'settled';

    const activeLandlord = m.landlordSeat;
    const activeBid = Math.max(1, m.highestBid);
    const playerIsLandlord = activeLandlord === 0;
    const roleMultiplier = playerIsLandlord ? 2 : 1;
    const bombMultiplier = getBombMultiplier(m.bombCount);

    let playerWon = false;
    let springMultiplier = 1;
    if (m.pendingWinnerSeat !== null) {
      const winnerTeam: 'landlord' | 'peasant' =
        m.pendingWinnerSeat === activeLandlord ? 'landlord' : 'peasant';
      playerWon =
        (winnerTeam === 'landlord' && playerIsLandlord) ||
        (winnerTeam === 'peasant' && !playerIsLandlord);
      const peasantSeats = ([0, 1, 2] as SeatIndex[]).filter((s) => s !== activeLandlord);
      const peasantTotalPlays =
        m.playCounts[peasantSeats[0]] + m.playCounts[peasantSeats[1]];
      const landlordTotalPlays = m.playCounts[activeLandlord];
      if (
        (winnerTeam === 'landlord' && peasantTotalPlays === 0) ||
        (winnerTeam === 'peasant' && landlordTotalPlays <= 1)
      ) {
        springMultiplier = 2;
      }
    }

    const rawAmount =
      m.baseStake * activeBid * bombMultiplier * springMultiplier * roleMultiplier;
    const coinsBefore = getTownHoneyCoins();
    const effectiveEntryCoins = Math.min(m.entryCoins, coinsBefore);
    const bankrollCap = Math.max(15, effectiveEntryCoins);
    const winAmount = playerWon ? Math.min(rawAmount, bankrollCap) : rawAmount;
    const coinDelta = playerWon ? winAmount : -rawAmount;

    const credit = tryAddTownHoneyCoins(coinDelta, { skipArcadeMultiplier: true });
    const coinsAfter = credit.coins;
    const actualDelta = credit.ok ? credit.appliedDelta : 0;
    m.pendingWinnerSeat = null;

    if (!credit.ok) {
      if (!isUnmounting) {
        setCoins(coinsAfter);
        flashToast('存档写入失败，本局结算未能入账，请检查浏览器存储空间！', 3400);
      }
      return;
    }

    const prevStats = loadLandlordStats();
    const nextStreak = playerWon ? prevStats.currentStreak + 1 : 0;
    const nextStats: LandlordPersistentStats = {
      currentStreak: nextStreak,
      bestStreak: Math.max(prevStats.bestStreak, nextStreak),
      wins: prevStats.wins + (playerWon ? 1 : 0),
      games: prevStats.games + 1,
    };
    const statsSaved = saveLandlordStats(nextStats);

    if (!isUnmounting) {
      setCoins(coinsAfter);
      if (statsSaved) {
        setLandlordStats(nextStats);
      } else {
        setLandlordStats(prevStats);
        flashToast('浏览器存储空间不足，本局连胜与战绩统计未能写入本地存档！', 3400);
      }
      setSessionStats((prev) => ({
        games: prev.games + 1,
        wins: prev.wins + (playerWon ? 1 : 0),
        streak: playerWon ? prev.streak + 1 : 0,
        netCoins: prev.netCoins + actualDelta,
      }));
    }
  }, [flashToast]);

  const settleForfeitIfActiveRef = useRef(settleForfeitIfActive);
  settleForfeitIfActiveRef.current = settleForfeitIfActive;

  // Measure hand container width (including during lobby via modalRef) so all 17-20 cards always fit without horizontal scrollbar
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 640;
      const modalW = modalRef.current?.clientWidth ?? Math.max(200, vw - 24);
      const feltBudget = Math.max(200, Math.min(modalW - 24, vw - 46));
      const elW = handContainerRef.current?.clientWidth ?? 0;
      const nextW = elW > 160 ? Math.min(elW, feltBudget) : feltBudget;
      if (nextW > 160) setHandContainerWidth(nextW);
      if (typeof window !== 'undefined') {
        setIsShortLandscape(window.innerHeight <= 480 && window.innerWidth >= 480);
      }
    };
    measure();
    const rafId =
      typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(measure) : 0;
    window.addEventListener('resize', measure);
    let obs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      obs = new ResizeObserver(measure);
      if (modalRef.current) obs.observe(modalRef.current);
      if (handContainerRef.current) obs.observe(handContainerRef.current);
    }
    return () => {
      if (rafId && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(rafId);
      obs?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [open, phase, hands[0].length]);

  // Release synchronous turn lock whenever phase or active seat transitions
  useEffect(() => {
    turnActionLockRef.current = false;
  }, [phase, currentTurn]);

  // Sync wallet & clean up when modal opens/closes
  useEffect(() => {
    if (open) {
      setCoins(getTownHoneyCoins());
      setLandlordStats(loadLandlordStats());
    } else {
      settleForfeitIfActive(false);
      matchIdRef.current += 1;
      turnActionLockRef.current = false;
      dragModeRef.current = null;
      clearTimers();
      activeMatchRef.current.phase = 'lobby';
      setPhase('lobby');
      setSettlement(null);
      setVfxBanner(null);
      setSelectedIds(new Set());
      setTurnTransitioning(false);
      setConfirmExit(false);
    }
  }, [open, clearTimers, settleForfeitIfActive]);

  // Unconditional save-slot isolation listener so Slot A sessionStats never leak into Slot B while closed
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      matchIdRef.current += 1;
      turnActionLockRef.current = false;
      dragModeRef.current = null;
      clearTimers();
      activeMatchRef.current = {
        phase: 'lobby',
        landlordSeat: null,
        highestBid: 0,
        bombCount: 0,
        baseStake: arenaBaseStakeRef.current,
        entryCoins: 0,
        playCounts: [0, 0, 0],
        pendingWinnerSeat: null,
        settled: true,
      };
      setCoins(getTownHoneyCoins());
      setLandlordStats(loadLandlordStats());
      setSessionStats({ games: 0, wins: 0, streak: 0, netCoins: 0 });
      setPhase('lobby');
      setHands([[], [], []]);
      setBottomCards([]);
      setBottomRevealed(false);
      setLandlordSeat(null);
      setHighestBid(0);
      setHighestBidder(null);
      setLastPlay(null);
      setLastPlaySeat(null);
      setPassCount(0);
      setTablePlays([null, null, null]);
      setSeatBubbles([null, null, null]);
      setPlayCounts([0, 0, 0]);
      setBombCount(0);
      setSelectedIds(new Set());
      setSettlement(null);
      setVfxBanner(null);
      setToastMsg(null);
      setTurnTransitioning(false);
      setConfirmExit(false);
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === LANDLORD_STATS_STORAGE_KEY) {
        setLandlordStats(loadLandlordStats());
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        setCoins(getTownHoneyCoins());
      }
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('storage', handleStorage);
    };
  }, [clearTimers]);

  // Track whether another visible dialog occludes this modal or tab is hidden so AI timers pause cleanly
  useEffect(() => {
    if (!open) {
      setIsOccluded(false);
      setIsTabHidden(false);
      return;
    }
    const syncOccluded = () => {
      setIsOccluded(isElementOccludedByBlockingDialog(modalRef.current));
    };
    const syncVisibility = () => {
      setIsTabHidden(typeof document !== 'undefined' && document.hidden);
    };
    syncOccluded();
    syncVisibility();
    const unsubscribe = subscribeVisibleDialogs(syncOccluded);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [open]);

  // Ref focus handoff for confirmExit bar: focus "继续对局" on open, restore previous focus on dismiss
  useEffect(() => {
    if (confirmExit) {
      wasConfirmExitOpenRef.current = true;
      const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (activeEl && activeEl !== continueMatchBtnRef.current) {
        prevFocusBeforeConfirmRef.current = activeEl;
      }
      const rafId = window.requestAnimationFrame(() => {
        continueMatchBtnRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(rafId);
    } else if (wasConfirmExitOpenRef.current) {
      wasConfirmExitOpenRef.current = false;
      const prevEl = prevFocusBeforeConfirmRef.current;
      prevFocusBeforeConfirmRef.current = null;
      if (open && prevEl && prevEl.isConnected) {
        prevEl.focus();
      }
    }
  }, [confirmExit, open]);

  // Global pointer-up / cancel / blur listener to end drag-select cleanly
  useEffect(() => {
    if (!open) {
      dragModeRef.current = null;
      return;
    }
    const handlePointerEnd = () => {
      dragModeRef.current = null;
    };
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    window.addEventListener('blur', handlePointerEnd);
    return () => {
      dragModeRef.current = null;
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      window.removeEventListener('blur', handlePointerEnd);
    };
  }, [open]);

  // Settle active match & cleanup timers on unmount
  useEffect(() => {
    return () => {
      settleForfeitIfActiveRef.current(true);
      clearTimers();
    };
  }, [clearTimers]);

  // ==========================================================================
  // Start / Deal a New Match
  // ==========================================================================

  const startNewMatch = useCallback(
    (targetArenaId?: ArenaId, forcedFirstBidder?: SeatIndex) => {
      const activeArena = targetArenaId ?? arenaId;
      if (targetArenaId) setArenaId(targetArenaId);
      clearTimers();
      matchIdRef.current += 1;
      turnActionLockRef.current = false;
      dragModeRef.current = null;

      const deck = shuffleDeck(createDeck());
      const h0 = sortCardsDesc(deck.slice(0, 17));
      const h1 = sortCardsDesc(deck.slice(17, 34));
      const h2 = sortCardsDesc(deck.slice(34, 51));
      const bottom = sortCardsDesc(deck.slice(51, 54));

      const starter: SeatIndex =
        forcedFirstBidder !== undefined
          ? forcedFirstBidder
          : (Math.floor(Math.random() * 3) as SeatIndex);

      setHands([h0, h1, h2]);
      setBottomCards(bottom);
      setBottomRevealed(false);
      setFirstBidder(starter);
      setCurrentTurn(starter);
      setBidTurnsDone(0);
      setHighestBid(0);
      setHighestBidder(null);
      setLandlordSeat(null);
      setLastPlay(null);
      setLastPlaySeat(null);
      setPassCount(0);
      setTablePlays([null, null, null]);
      setSeatBubbles([null, null, null]);
      setPlayCounts([0, 0, 0]);
      setBombCount(0);
      setSelectedIds(new Set());
      setHintIndex(0);
      setSettlement(null);
      setVfxBanner(null);
      setTurnTransitioning(false);
      setConfirmExit(false);
      setPhase('bidding');
      const entryCoins = getTownHoneyCoins();
      setCoins(entryCoins);

      soundEngine.playDoorOpen();
      const arenaObj = ARENA_CONFIGS.find((a) => a.id === activeArena) ?? ARENA_CONFIGS[0];
      activeMatchRef.current = {
        phase: 'bidding',
        landlordSeat: null,
        highestBid: 0,
        bombCount: 0,
        baseStake: arenaObj.baseStake,
        entryCoins,
        playCounts: [0, 0, 0],
        pendingWinnerSeat: null,
        settled: false,
      };
      flashToast(`✦ ${arenaObj.name} 发牌完成！请叫分抢地主`, 2400);
    },
    [arenaId, clearTimers, flashToast]
  );

  // ==========================================================================
  // Finalize Bidding -> Assign Landlord & Reveal Bottom Cards
  // ==========================================================================

  const finalizeLandlord = useCallback(
    (winnerSeat: SeatIndex, finalBid: number, currentHands: [Card[], Card[], Card[]], bottom: Card[]) => {
      const nextHands: [Card[], Card[], Card[]] = [
        [...currentHands[0]],
        [...currentHands[1]],
        [...currentHands[2]],
      ];
      nextHands[winnerSeat] = sortCardsDesc([...nextHands[winnerSeat], ...bottom]);

      setHands(nextHands);
      setLandlordSeat(winnerSeat);
      setHighestBid(finalBid);
      setBottomRevealed(true);
      setCurrentTurn(winnerSeat);
      setLastPlay(null);
      setLastPlaySeat(null);
      setPassCount(0);
      setTablePlays([null, null, null]);
      setSelectedIds(new Set());
      setHintIndex(0);
      turnActionLockRef.current = false;
      setTurnTransitioning(false);
      setPhase('playing');
      activeMatchRef.current = {
        phase: 'playing',
        landlordSeat: winnerSeat,
        highestBid: finalBid,
        bombCount: 0,
        baseStake: activeMatchRef.current.baseStake || arena.baseStake,
        entryCoins: activeMatchRef.current.entryCoins,
        playCounts: [0, 0, 0],
        pendingWinnerSeat: null,
        settled: false,
      };

      const bubbles: [string | null, string | null, string | null] = [null, null, null];
      bubbles[winnerSeat] = `★ 拿下地主！(${finalBid}分)`;
      setSeatBubbles(bubbles);

      soundEngine.playHeal();
      flashToast(`★ ${seatMetas[winnerSeat].name} 成为地主（${finalBid}分），获得 3 张底牌！`, 2600);
    },
    [arena.baseStake, flashToast, seatMetas]
  );

  const handleBidAction = useCallback(
    (seat: SeatIndex, bid: number) => {
      if (phase !== 'bidding' || seat !== currentTurn || turnTransitioning || turnActionLockRef.current) return;
      turnActionLockRef.current = true;

      const newBubbles: [string | null, string | null, string | null] = [...seatBubbles];
      newBubbles[seat] = bid === 0 ? '不叫' : `叫 ${bid} 分！`;
      setSeatBubbles(newBubbles);

      if (bid === 0) {
        soundEngine.playLampSwitch(false);
      } else {
        soundEngine.playLampSwitch(true);
      }

      const nextHighBid = bid > highestBid ? bid : highestBid;
      const nextHighBidder = bid > highestBid ? seat : highestBidder;
      const nextTurnsDone = bidTurnsDone + 1;

      setHighestBid(nextHighBid);
      setHighestBidder(nextHighBidder);
      setBidTurnsDone(nextTurnsDone);

      // Immediate 3-point grab!
      if (bid === 3) {
        setTurnTransitioning(true);
        const currentMatch = matchIdRef.current;
        schedule(() => {
          if (matchIdRef.current !== currentMatch) return;
          finalizeLandlord(seat, 3, hands, bottomCards);
        }, 550);
        return;
      }

      // All 3 players have spoken
      if (nextTurnsDone >= 3) {
        setTurnTransitioning(true);
        const currentMatch = matchIdRef.current;
        if (nextHighBidder === null || nextHighBid === 0) {
          flashToast('三家都不叫，重新洗牌发牌！', 1800);
          schedule(() => {
            if (matchIdRef.current !== currentMatch) return;
            startNewMatch(arenaId, nextSeat(firstBidder));
          }, 1050);
        } else {
          schedule(() => {
            if (matchIdRef.current !== currentMatch) return;
            finalizeLandlord(nextHighBidder, nextHighBid, hands, bottomCards);
          }, 550);
        }
        return;
      }

      setCurrentTurn(nextSeat(seat));
    },
    [
      arenaId,
      bidTurnsDone,
      bottomCards,
      currentTurn,
      finalizeLandlord,
      firstBidder,
      flashToast,
      hands,
      highestBid,
      highestBidder,
      phase,
      schedule,
      seatBubbles,
      startNewMatch,
      turnTransitioning,
    ]
  );

  // ==========================================================================
  // Settle Completed Match & Pay Real Honey Coins
  // ==========================================================================

  const settleMatch = useCallback(
    (
      winnerSeat: SeatIndex,
      finalPlayCounts: [number, number, number],
      finalBombCount: number,
      activeLandlord: SeatIndex,
      activeBid: number
    ) => {
      if (activeMatchRef.current.settled) return;
      activeMatchRef.current.settled = true;
      activeMatchRef.current.phase = 'settled';
      activeMatchRef.current.pendingWinnerSeat = null;
      settledAtRef.current = performance.now();

      const winnerTeam: 'landlord' | 'peasant' =
        winnerSeat === activeLandlord ? 'landlord' : 'peasant';
      const playerIsLandlord = activeLandlord === 0;
      const playerWon =
        (winnerTeam === 'landlord' && playerIsLandlord) ||
        (winnerTeam === 'peasant' && !playerIsLandlord);

      // Spring / Anti-Spring check
      const peasantSeats = ([0, 1, 2] as SeatIndex[]).filter((s) => s !== activeLandlord);
      const peasantTotalPlays =
        finalPlayCounts[peasantSeats[0]] + finalPlayCounts[peasantSeats[1]];
      const landlordTotalPlays = finalPlayCounts[activeLandlord];

      let springType: 'none' | 'spring' | 'antiSpring' = 'none';
      if (winnerTeam === 'landlord' && peasantTotalPlays === 0) {
        springType = 'spring';
      } else if (winnerTeam === 'peasant' && landlordTotalPlays <= 1) {
        springType = 'antiSpring';
      }

      const bombMultiplier = getBombMultiplier(finalBombCount);
      const springMultiplier = springType !== 'none' ? 2 : 1;
      const roleMultiplier = playerIsLandlord ? 2 : 1;

      const rawAmount =
        arena.baseStake * activeBid * bombMultiplier * springMultiplier * roleMultiplier;
      const coinsBefore = getTownHoneyCoins();
      const effectiveEntryCoins = Math.min(activeMatchRef.current.entryCoins, coinsBefore);
      const bankrollCap = Math.max(15, effectiveEntryCoins);
      const lowBalanceCapped = playerWon && rawAmount > bankrollCap;
      const winCapLimit = lowBalanceCapped ? bankrollCap : null;
      const winAmount = playerWon ? Math.min(rawAmount, bankrollCap) : rawAmount;
      const coinDelta = playerWon ? winAmount : -rawAmount;

      const credit = tryAddTownHoneyCoins(coinDelta, { skipArcadeMultiplier: true });
      const coinsAfter = credit.coins;
      const actualDelta = credit.ok ? credit.appliedDelta : 0;

      setCoins(coinsAfter);
      let statsSaveFailed = false;
      if (credit.ok) {
        const freshPrev = loadLandlordStats();
        const nextStreak = playerWon ? freshPrev.currentStreak + 1 : 0;
        const nextStats: LandlordPersistentStats = {
          currentStreak: nextStreak,
          bestStreak: Math.max(freshPrev.bestStreak, nextStreak),
          wins: freshPrev.wins + (playerWon ? 1 : 0),
          games: freshPrev.games + 1,
        };
        const statsSaved = saveLandlordStats(nextStats);
        if (statsSaved) {
          setLandlordStats(nextStats);
        } else {
          statsSaveFailed = true;
          setLandlordStats(freshPrev);
          flashToast('浏览器存储空间不足，本局连胜与战绩统计未能写入本地存档！', 3400);
        }
        setSessionStats((prev) => ({
          games: prev.games + 1,
          wins: prev.wins + (playerWon ? 1 : 0),
          streak: playerWon ? prev.streak + 1 : 0,
          netCoins: prev.netCoins + actualDelta,
        }));
      } else {
        flashToast('存档写入失败，本局蜜罐币结算未能保存，请检查浏览器存储空间！', 3400);
      }

      if (springType !== 'none') {
        triggerVfx(
          'spring',
          springType === 'spring' ? '春天大满贯 ×2！' : '绝地反春 ×2！',
          '全场翻倍狂欢！',
          springType === 'spring' ? 'spring' : 'firework',
          seatMetas[winnerSeat].name,
          true
        );
      }

      if (credit.ok && playerWon) {
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.72, 34);
      } else {
        soundEngine.playHurt();
      }

      setSettlement({
        winnerTeam,
        playerWon,
        playerIsLandlord,
        baseStake: arena.baseStake,
        bidScore: activeBid,
        bombCount: finalBombCount,
        bombMultiplier,
        springType,
        springMultiplier,
        roleMultiplier,
        rawAmount,
        lowBalanceCapped,
        winCapLimit,
        coinDelta,
        actualDelta,
        coinsAfter,
        coinSaveFailed: !credit.ok,
        statsSaveFailed,
      });
      setTurnTransitioning(false);
      setConfirmExit(false);
      setPhase('settled');
    },
    [arena.baseStake, flashToast, seatMetas, triggerVfx]
  );

  // ==========================================================================
  // Execute a Play or Pass During Playing Phase
  // ==========================================================================

  const executePlay = useCallback(
    (seat: SeatIndex, cardsToPlay: Card[], ev: HandEval) => {
      if (phase !== 'playing' || seat !== currentTurn || landlordSeat === null || turnTransitioning || turnActionLockRef.current) return;
      turnActionLockRef.current = true;

      const playedIds = new Set(cardsToPlay.map((c) => c.id));
      const nextHands: [Card[], Card[], Card[]] = [
        [...hands[0]],
        [...hands[1]],
        [...hands[2]],
      ];
      nextHands[seat] = nextHands[seat].filter((c) => !playedIds.has(c.id));

      const nextPlayCounts: [number, number, number] = [...playCounts];
      nextPlayCounts[seat] += 1;

      const isNewBomb = ev.type === 'bomb' || ev.type === 'rocket';
      const nextBombCount = isNewBomb ? bombCount + 1 : bombCount;

      const nextTablePlays: [Card[] | 'pass' | null, Card[] | 'pass' | null, Card[] | 'pass' | null] =
        lastPlay === null ? [null, null, null] : [...tablePlays];
      nextTablePlays[seat] = sortCardsDesc(cardsToPlay);

      const nextBubbles: [string | null, string | null, string | null] = [...seatBubbles];
      if (ev.type === 'rocket') nextBubbles[seat] = '★ 王炸！谁敢接招！';
      else if (ev.type === 'bomb') nextBubbles[seat] = '▲ 炸弹翻倍！';
      else if (ev.type === 'plane' || ev.type === 'planeSingle' || ev.type === 'planePair')
        nextBubbles[seat] = '✦ 飞机起飞咯！';
      else if (ev.type === 'straight') nextBubbles[seat] = '✦ 顺子一条龙！';
      else if (ev.type === 'doubleStraight') nextBubbles[seat] = '✦ 连对压境！';
      else if (nextHands[seat].length === 1) nextBubbles[seat] = '▲ 只剩最后一张啦！';
      else if (nextHands[seat].length === 2) nextBubbles[seat] = '◆ 还剩两张牌！';
      else nextBubbles[seat] = ev.label;

      setHands(nextHands);
      setPlayCounts(nextPlayCounts);
      setBombCount(nextBombCount);
      activeMatchRef.current.playCounts = nextPlayCounts;
      activeMatchRef.current.bombCount = nextBombCount;
      setLastPlay(ev);
      setLastPlaySeat(seat);
      setPassCount(0);
      setTablePlays(nextTablePlays);
      setSeatBubbles(nextBubbles);
      if (seat === 0) {
        setSelectedIds(new Set());
      }
      setHintIndex(0);

      // Dramatic VFX & Crisp Audio!
      const actorName = seatMetas[seat].name;
      if (ev.type === 'rocket') {
        soundEngine.playHit();
        soundEngine.playSecretUnlock();
        triggerVfx('rocket', '王炸降临！', `倍率翻倍 ×${getBombMultiplier(nextBombCount)}`, 'crown', actorName, true);
        koiRef.current?.explosion(0.5, 0.5, '#f97316', 1.35);
        koiRef.current?.electricHit(0.5, 0.48, '#38bdf8', 10);
      } else if (ev.type === 'bomb') {
        soundEngine.playHit();
        soundEngine.playDash();
        triggerVfx('bomb', '超级炸弹！', `倍率翻倍 ×${getBombMultiplier(nextBombCount)}`, 'firework', actorName, true);
        koiRef.current?.explosion(0.5, 0.5, '#f97316', 1.35);
        koiRef.current?.electricHit(0.5, 0.48, '#38bdf8', 10);
      } else if (ev.type === 'plane' || ev.type === 'planeSingle' || ev.type === 'planePair') {
        soundEngine.playJump();
        soundEngine.playDoorOpen();
        triggerVfx('plane', '飞机起飞！', ev.label, 'sparkle', actorName, false);
        koiRef.current?.burst(0.5, 0.52, '#facc15', { count: 16, kind: 'slashSpark', withPaw: true });
      } else if (ev.type === 'straight') {
        soundEngine.playJump();
        triggerVfx('straight', '顺子出击！', ev.label, 'star', actorName, false);
        koiRef.current?.burst(0.5, 0.52, '#facc15', { count: 16, kind: 'slashSpark', withPaw: true });
      } else if (ev.type === 'doubleStraight') {
        soundEngine.playJump();
        triggerVfx('doubleStraight', '超级连对！', ev.label, 'sparkle', actorName, false);
        koiRef.current?.burst(0.5, 0.52, '#facc15', { count: 16, kind: 'slashSpark', withPaw: true });
      } else if (ev.type === 'fourTwoSingle' || ev.type === 'fourTwoPair') {
        soundEngine.playDash();
        triggerVfx('fourTwo', '四带二连击！', ev.label, 'sword', actorName, false);
        koiRef.current?.burst(0.5, 0.55, '#38bdf8', { count: 7, kind: 'starGlint' });
      } else {
        soundEngine.playSlash();
        koiRef.current?.burst(0.5, 0.55, '#38bdf8', { count: 7, kind: 'starGlint' });
      }

      // Check Victory!
      if (nextHands[seat].length === 0) {
        activeMatchRef.current.pendingWinnerSeat = seat;
        setTurnTransitioning(true);
        const currentMatch = matchIdRef.current;
        schedule(() => {
          if (matchIdRef.current !== currentMatch) return;
          settleMatch(seat, nextPlayCounts, nextBombCount, landlordSeat, highestBid);
        }, 620);
        return;
      }

      setCurrentTurn(nextSeat(seat));
    },
    [
      bombCount,
      currentTurn,
      hands,
      highestBid,
      landlordSeat,
      lastPlay,
      phase,
      playCounts,
      schedule,
      seatBubbles,
      seatMetas,
      settleMatch,
      tablePlays,
      triggerVfx,
      turnTransitioning,
    ]
  );

  const executePass = useCallback(
    (seat: SeatIndex) => {
      if (phase !== 'playing' || seat !== currentTurn || lastPlay === null || turnTransitioning || turnActionLockRef.current) return;
      turnActionLockRef.current = true;

      soundEngine.playLampSwitch(false);

      const nextPassCount = passCount + 1;
      const nextTablePlays: [Card[] | 'pass' | null, Card[] | 'pass' | null, Card[] | 'pass' | null] = [
        ...tablePlays,
      ];
      nextTablePlays[seat] = 'pass';

      const nextBubbles: [string | null, string | null, string | null] = [...seatBubbles];
      nextBubbles[seat] = seat === 0 ? '不出，过！' : '要不起，过~';

      setTablePlays(nextTablePlays);
      setSeatBubbles(nextBubbles);
      if (seat === 0) {
        setSelectedIds(new Set());
      }
      setHintIndex(0);

      const upcoming = nextSeat(seat);

      // Two consecutive passes -> trick resets, winner of trick leads fresh!
      if (nextPassCount >= 2 || upcoming === lastPlaySeat) {
        setLastPlay(null);
        setLastPlaySeat(null);
        setPassCount(0);
        setCurrentTurn(upcoming);
      } else {
        setPassCount(nextPassCount);
        setCurrentTurn(upcoming);
      }
    },
    [currentTurn, lastPlay, lastPlaySeat, passCount, phase, seatBubbles, tablePlays, turnTransitioning]
  );

  // ==========================================================================
  // AI Turn Driver (Bidding + Playing)
  // ==========================================================================

  useEffect(() => {
    if (!open || turnTransitioning || confirmExit || showRules || isOccluded || isTabHidden) return;
    if (phase !== 'bidding' && phase !== 'playing') return;
    if (currentTurn === 0) return; // Player's turn

    const currentMatch = matchIdRef.current;

    if (phase === 'bidding') {
      const delay = 720 + Math.floor(Math.random() * 280);
      const timerId = window.setTimeout(() => {
        if (matchIdRef.current !== currentMatch) return;
        const bid = decideAiBid(hands[currentTurn], highestBid, arenaId);
        handleBidAction(currentTurn, bid);
      }, delay);
      return () => window.clearTimeout(timerId);
    }

    if (phase === 'playing' && landlordSeat !== null) {
      const delay = 760 + Math.floor(Math.random() * 320);
      const timerId = window.setTimeout(() => {
        if (matchIdRef.current !== currentMatch) return;
        const move = decideAiPlay({
          seat: currentTurn,
          hand: hands[currentTurn],
          target: lastPlay,
          lastPlaySeat,
          landlordSeat,
          handCounts: [hands[0].length, hands[1].length, hands[2].length],
          arena: arenaId,
        });
        if (move) {
          executePlay(currentTurn, move.cards, move.eval);
        } else {
          executePass(currentTurn);
        }
      }, delay);
      return () => window.clearTimeout(timerId);
    }
  }, [
    open,
    turnTransitioning,
    confirmExit,
    showRules,
    isOccluded,
    isTabHidden,
    phase,
    currentTurn,
    hands,
    highestBid,
    arenaId,
    landlordSeat,
    lastPlay,
    lastPlaySeat,
    handleBidAction,
    executePlay,
    executePass,
  ]);

  // ==========================================================================
  // Player Interactions: Card Selection, Live Validation & Smart Hint
  // ==========================================================================

  const playerHand = hands[0];

  const selectedCards = useMemo(
    () => playerHand.filter((c) => selectedIds.has(c.id)),
    [playerHand, selectedIds]
  );

  const selectedHandEvals = useMemo(
    () => classifyAllHands(selectedCards),
    [selectedCards]
  );

  const selectedEval = useMemo(() => {
    for (const ev of selectedHandEvals) {
      if (canEvalBeat(ev, lastPlay)) return ev;
    }
    return null;
  }, [selectedHandEvals, lastPlay]);

  const playerHintOptions = useMemo<CandidatePlay[]>(() => {
    if (phase !== 'playing' || currentTurn !== 0) return [];
    if (lastPlay) {
      return findAllBeatingPlays(playerHand, lastPlay);
    }
    return generateLeadingPlays(playerHand);
  }, [phase, currentTurn, lastPlay, playerHand]);

  const handleCardKeyToggle = (cardId: string) => {
    if (phase !== 'playing') return;
    dragModeRef.current = null;
    soundEngine.playClick();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        next.add(cardId);
      }
      return next;
    });
  };

  const handleCardPointerDown = (cardId: string) => {
    if (phase !== 'playing') return;
    soundEngine.playClick();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) {
        next.delete(cardId);
        dragModeRef.current = 'remove';
      } else {
        next.add(cardId);
        dragModeRef.current = 'add';
      }
      return next;
    });
  };

  const handleCardPointerEnter = (cardId: string) => {
    if (phase !== 'playing' || !dragModeRef.current) return;
    setSelectedIds((prev) => {
      const has = prev.has(cardId);
      if (dragModeRef.current === 'add' && !has) {
        soundEngine.playClick();
        const next = new Set(prev);
        next.add(cardId);
        return next;
      }
      if (dragModeRef.current === 'remove' && has) {
        soundEngine.playClick();
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      }
      return prev;
    });
  };

  const handleSmartHint = useCallback(() => {
    if (phase !== 'playing' || currentTurn !== 0) return;
    if (playerHintOptions.length === 0) {
      soundEngine.playLampSwitch(false);
      flashToast('没有能压过上家的牌型，点击「跳过不出」吧！', 1800);
      return;
    }
    const idx = hintIndex % playerHintOptions.length;
    const suggestion = playerHintOptions[idx];
    setSelectedIds(new Set(suggestion.cards.map((c) => c.id)));
    setHintIndex(idx + 1);
    soundEngine.playClick();
    flashToast(
      `✦ 智能提示 (${idx + 1}/${playerHintOptions.length})：${suggestion.eval.label}`,
      1600
    );
  }, [phase, currentTurn, playerHintOptions, hintIndex, flashToast]);

  const handlePlayerPlayClick = useCallback(() => {
    if (phase !== 'playing' || currentTurn !== 0) return;
    if (selectedCards.length === 0) {
      flashToast('请先点击选择要出的牌！', 1500);
      return;
    }
    if (!selectedEval) {
      soundEngine.playLampSwitch(false);
      flashToast(
        selectedHandEvals.length === 0
          ? '牌型不合法，请调整组合！'
          : lastPlay
            ? `点数不足以压过【${lastPlay.label}】，试试点「智能提示」！`
            : '牌型不合法，请调整组合！',
        2000
      );
      return;
    }
    executePlay(0, selectedCards, selectedEval);
  }, [phase, currentTurn, selectedCards, selectedEval, selectedHandEvals, lastPlay, flashToast, executePlay]);

  const currentMultiplier = getBombMultiplier(bombCount);
  const canPass = phase === 'playing' && currentTurn === 0 && !turnTransitioning && lastPlay !== null;
  const isPlayerTurn = currentTurn === 0 && !turnTransitioning;

  const isActivePlayingForfeit = useCallback(() => {
    const m = activeMatchRef.current;
    return (
      m.phase === 'playing' &&
      m.landlordSeat !== null &&
      !m.settled &&
      m.pendingWinnerSeat === null
    );
  }, []);

  const confirmExitTargetRef = useRef<'close' | 'lobby'>('close');
  const handleRequestClose = useCallback(() => {
    soundEngine.playClick();
    if (isActivePlayingForfeit()) {
      confirmExitTargetRef.current = 'close';
      setConfirmExit(true);
      return;
    }
    onClose();
  }, [isActivePlayingForfeit, onClose]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  useEffect(() => {
    if (!open || phase !== 'settled' || !settlement) return;
    const rafId = window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
      if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement;
      const dropped =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected ||
        (active instanceof HTMLButtonElement && active.disabled);
      if (!dropped) return;
      const target =
        settledCtaRef.current &&
        settledCtaRef.current.isConnected &&
        !settledCtaRef.current.disabled
          ? settledCtaRef.current
          : modalEl;
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, phase, settlement]);

  const keydownStateRef = useRef({
    confirmExit,
    isActivePlayingForfeit,
    showRules,
    phase,
    arenaId,
    isPlayerTurn,
    highestBid,
    canPass,
    selectedIdsSize: selectedIds.size,
    selectedCardsLength: selectedCards.length,
    playerHintOptionsLength: playerHintOptions.length,
    startNewMatch,
    handleBidAction,
    handleSmartHint,
    handlePlayerPlayClick,
    executePass,
  });
  keydownStateRef.current = {
    confirmExit,
    isActivePlayingForfeit,
    showRules,
    phase,
    arenaId,
    isPlayerTurn,
    highestBid,
    canPass,
    selectedIdsSize: selectedIds.size,
    selectedCardsLength: selectedCards.length,
    playerHintOptionsLength: playerHintOptions.length,
    startNewMatch,
    handleBidAction,
    handleSmartHint,
    handlePlayerPlayClick,
    executePass,
  };

  // Guarded keyboard shortcuts (Fullscreen-first Esc, Space/Enter Deal/Play, H Hint, P Pass, 0-3 Bid, C/Backspace Clear)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const {
        confirmExit,
        isActivePlayingForfeit,
        showRules,
        phase,
        arenaId,
        isPlayerTurn,
        highestBid,
        canPass,
        selectedIdsSize,
        selectedCardsLength,
        playerHintOptionsLength,
        startNewMatch,
        handleBidAction,
        handleSmartHint,
        handlePlayerPlayClick,
        executePass,
      } = keydownStateRef.current;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (confirmExit) {
          soundEngine.playClick();
          setConfirmExit(false);
          return;
        }
        if (showRules) {
          soundEngine.playClick();
          setShowRules(false);
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        if (isActivePlayingForfeit()) {
          soundEngine.playClick();
          confirmExitTargetRef.current = 'close';
          setConfirmExit(true);
          return;
        }
        soundEngine.playClick();
        onCloseRef.current();
        return;
      }

      if (confirmExit || showRules) return;

      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (phase === 'lobby' || phase === 'settled') {
        if (e.code === 'Space' || e.key === 'Enter') {
          if (target?.closest?.('button, a, [role="button"]')) return;
          e.preventDefault();
          if (phase === 'settled' && performance.now() - settledAtRef.current < 600) {
            return;
          }
          startNewMatch(arenaId);
        }
        return;
      }

      if (phase === 'bidding' && isPlayerTurn) {
        if (e.key === '0' || e.code === 'KeyP') {
          e.preventDefault();
          handleBidAction(0, 0);
        } else if (e.key === '1' && highestBid < 1) {
          e.preventDefault();
          handleBidAction(0, 1);
        } else if (e.key === '2' && highestBid < 2) {
          e.preventDefault();
          handleBidAction(0, 2);
        } else if (e.key === '3' && highestBid < 3) {
          e.preventDefault();
          handleBidAction(0, 3);
        }
        return;
      }

      if (phase === 'playing' && isPlayerTurn) {
        const lower = e.key.toLowerCase();
        if (e.code === 'KeyH' || lower === 'h') {
          e.preventDefault();
          handleSmartHint();
        } else if (e.code === 'KeyP' || lower === 'p') {
          if (canPass) {
            e.preventDefault();
            executePass(0);
          }
        } else if ((e.code === 'KeyC' || lower === 'c' || e.key === 'Backspace') && selectedIdsSize > 0) {
          e.preventDefault();
          soundEngine.playClick();
          setSelectedIds(new Set());
        } else if (e.code === 'Space' || e.key === 'Enter') {
          if (target?.closest?.('button, a, [role="button"]')) return;
          e.preventDefault();
          if (selectedCardsLength > 0) {
            handlePlayerPlayClick();
          } else if (playerHintOptionsLength > 0) {
            handleSmartHint();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Dynamic card sizing + negative overlap so all 17-20 cards fit cleanly inside the table with ZERO horizontal scrollbar
  const isNarrowHand = handContainerWidth < 440;
  const isUltraNarrowHand = handContainerWidth < 380;
  const usableW = Math.max(180, handContainerWidth - (isNarrowHand ? 16 : 24));
  const handCount = playerHand.length;
  const baseCardW = isShortLandscape
    ? 48
    : handContainerWidth >= 820
      ? 74
      : isUltraNarrowHand
        ? 42
        : isNarrowHand
          ? 46
          : 58;
  const handCardWidth =
    handCount >= 18 && usableW < 270
      ? 34
      : handCount >= 18 && usableW < 340
        ? Math.min(baseCardW, 38)
        : baseCardW;
  const handCardHeight = isShortLandscape
    ? 62
    : handContainerWidth >= 820
      ? 110
      : isNarrowHand
        ? 80
        : 94;
  const cardOverlapPx = (() => {
    const n = handCount;
    if (n <= 1) return 0;
    const maxStride = Math.floor((usableW - handCardWidth) / (n - 1));
    const idealStride =
      n >= 18 ? 38 : n >= 14 ? 44 : n >= 10 ? 50 : Math.round(handCardWidth * 0.78);
    const stride = Math.max(8, Math.min(idealStride, maxStride));
    return stride - handCardWidth;
  })();

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="福瑞斗地主"
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#090814]/88 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropDownRef.current &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropDownRef.current = false;
        if (shouldClose) {
          handleRequestClose();
        }
      }}
    >
      {/* Inline scoped keyframes for dramatic card VFX */}
      <style>{`
        @keyframes landlordBannerPop {
          0% { transform: scale(0.45) rotate(-4deg); opacity: 0; }
          18% { transform: scale(1.12) rotate(1.5deg); opacity: 1; }
          30% { transform: scale(1) rotate(0deg); opacity: 1; }
          82% { transform: scale(1.02); opacity: 1; }
          100% { transform: scale(0.92) translateY(-18px); opacity: 0; }
        }
        @keyframes landlordParticleBurst {
          0% { transform: scale(0.3) translateY(10px); opacity: 0; }
          25% { transform: scale(1.25) translateY(-10px); opacity: 1; }
          100% { transform: scale(0.75) translateY(-48px) rotate(25deg); opacity: 0; }
        }
        @keyframes landlordTableShake {
          0%, 100% { transform: translate(0, 0); }
          15% { transform: translate(-6px, 4px); }
          30% { transform: translate(6px, -4px); }
          45% { transform: translate(-5px, -3px); }
          60% { transform: translate(5px, 3px); }
          75% { transform: translate(-3px, 2px); }
        }
        @keyframes landlordFlash {
          0% { opacity: 0; }
          20% { opacity: 0.9; }
          100% { opacity: 0; }
        }
        .landlord-banner-pop { animation: landlordBannerPop 1.62s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .landlord-particle { animation: landlordParticleBurst 1.35s ease-out forwards; }
        .landlord-table-shake { animation: landlordTableShake 0.48s ease-in-out; }
        .landlord-flash { animation: landlordFlash 0.65s ease-out forwards; }
        @media (prefers-reduced-motion: reduce) {
          .landlord-banner-pop,
          .landlord-particle,
          .landlord-table-shake,
          .landlord-flash {
            animation: none !important;
          }
        }
      `}</style>

      <div
        ref={modalRef}
        tabIndex={-1}
        data-esc-substate={confirmExit || showRules ? 'true' : undefined}
        className={`px-modal h-[min(95dvh,760px)] max-h-[96dvh] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full w-full max-w-5xl text-amber-50 outline-none ${
          tableShaking ? 'landlord-table-shake' : ''
        }`}
      >
        <KoiParticleOverlay ref={koiRef} zIndexClass="z-50" />
        {/* =================================================================== */}
        {/* HEADER BAR                                                          */}
        {/* =================================================================== */}
        <div className="px-modal-head shrink-0 flex-nowrap items-center justify-between gap-1 px-2.5 py-1.5 [@media(max-height:480px)]:py-0.5 sm:gap-1.5 sm:px-3">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="landlord" size={24} className="!h-7 !w-7 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6 shrink-0" />
            <h2 className="truncate whitespace-nowrap text-sm sm:text-base font-black tracking-wide text-[var(--px-head-fg)]">
              福瑞欢乐斗地主
            </h2>
            {phase !== 'lobby' && (
              <span className="px-plate hidden shrink-0 whitespace-nowrap py-0.5 text-[11px] text-amber-200 md:inline-flex">
                {arena.name}
              </span>
            )}
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-1 whitespace-nowrap sm:gap-1.5">
            {/* Live Stake & Multiplier HUD */}
            {phase !== 'lobby' && (
              <div className="px-plate hidden shrink-0 py-0.5 text-xs lg:inline-flex [@media(max-height:480px)_and_(min-width:640px)]:inline-flex">
                <span className="inline-flex items-center gap-0.5 text-amber-200">
                  <span>底分 {arena.baseStake}</span>
                  <PixelUiIcon name="honey" size={11} />
                </span>
                <span className="text-amber-500/70">|</span>
                <span className="text-sky-200">叫分 {highestBid || '-'}分</span>
                <span className="text-amber-500/70">|</span>
                <span
                  className={`flex items-center gap-0.5 ${
                    bombCount > 0 ? 'text-amber-300' : 'text-emerald-200'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  ×{currentMultiplier}
                </span>
              </div>
            )}

            {/* Consecutive Win Streak Badge */}
            <div
              className={`px-plate hidden shrink-0 items-center gap-1 px-2 py-0.5 text-xs font-black whitespace-nowrap sm:inline-flex ${
                landlordStats.currentStreak >= 2
                  ? 'border-yellow-300 bg-gradient-to-r from-amber-500/35 via-yellow-400/30 to-amber-500/35 text-yellow-200 shadow-[0_0_0_1px_rgba(253,224,71,0.45)]'
                  : 'text-amber-100/85'
              }`}
              title={`历史最高连胜：${landlordStats.bestStreak} 局`}
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  landlordStats.currentStreak >= 2 ? 'text-yellow-300' : 'text-amber-400/75'
                }`}
              />
              <span>连胜 ×{landlordStats.currentStreak}</span>
            </div>

            {/* Unified Honey Coin Wallet */}
            <div
              className={`px-plate shrink-0 items-center gap-1 px-2 py-0.5 text-xs text-amber-200 sm:px-2.5 sm:text-sm ${
                phase !== 'lobby' ? 'hidden sm:inline-flex' : 'inline-flex'
              }`}
            >
              <PixelUiIcon name="honey" size={14} />
              <span>{coins}</span>
            </div>

            {/* Rules Quick Guide Button */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowRules((v) => !v);
              }}
              aria-label="牌型规则"
              title="牌型规则"
              className="px-btn shrink-0 px-2 py-1 text-xs max-sm:w-[28px] max-sm:px-0"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">牌型规则</span>
            </button>

            {phase !== 'lobby' && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  if (isActivePlayingForfeit()) {
                    confirmExitTargetRef.current = 'lobby';
                    setConfirmExit(true);
                    return;
                  }
                  settleForfeitIfActive(false);
                  matchIdRef.current += 1;
                  clearTimers();
                  activeMatchRef.current.phase = 'lobby';
                  setPhase('lobby');
                  setSettlement(null);
                  setVfxBanner(null);
                  setConfirmExit(false);
                }}
                aria-label="换场馆"
                title="换场馆"
                className="px-btn shrink-0 px-2 py-1 text-xs max-sm:px-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">换场馆</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="关闭斗地主"
              title="关闭 (Esc)"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Active Playing Phase Exit Confirmation Bar */}
        {confirmExit && (
          <div
            role="alert"
            className="relative z-30 flex flex-wrap items-center justify-between gap-2 border-b-2 border-amber-400/80 bg-[#33130e] px-4 py-2.5 text-xs text-amber-50"
          >
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="warning" size={16} className="shrink-0" />
              <span className="font-bold leading-snug">
                对局进行中，现在退出将按当前倍率认输结算，确定要退出吗？
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                ref={continueMatchBtnRef}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmExit(false);
                }}
                className="px-btn px-btn-accent whitespace-nowrap text-xs"
              >
                继续对局
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmExit(false);
                  if (confirmExitTargetRef.current === 'lobby') {
                    settleForfeitIfActive(false);
                    matchIdRef.current += 1;
                    clearTimers();
                    activeMatchRef.current.phase = 'lobby';
                    setPhase('lobby');
                    setSettlement(null);
                    setVfxBanner(null);
                    return;
                  }
                  onClose();
                }}
                className="px-btn whitespace-nowrap border-rose-400/70 bg-rose-950/80 text-xs text-rose-100 hover:bg-rose-900/90"
              >
                认输退出
              </button>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* COLLAPSIBLE RULES POPOVER                                           */}
        {/* =================================================================== */}
        {showRules && (
          <div className="border-b-2 border-[var(--px-ink)] bg-[#1f140d] px-4 py-3 text-xs text-amber-100/90">
            <div className="flex items-start justify-between gap-3">
              <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <div className="flex items-center gap-1 font-black text-amber-300">
                    <PixelUiIcon name="star" size={12} />
                    <span>牌点大小</span>
                  </div>
                  <p className="mt-0.5 leading-relaxed text-amber-100/80">
                    大王 &gt; 小王 &gt; 2 &gt; A &gt; K &gt; Q &gt; J &gt; 10 ... &gt; 3。点击或拖动可多选牌面。
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-1 font-black text-emerald-300">
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>完整牌型</span>
                  </div>
                  <p className="mt-0.5 leading-relaxed text-amber-100/80">
                    单张、对子、三不带、三带一/对、顺子(5+)、连对(3+对)、飞机(不带/带单/带对)、四带二(单/对)、炸弹(×2)、王炸(×2)。
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-1 font-black text-rose-300">
                    <PixelUiIcon name="honey" size={12} />
                    <span>结算公式</span>
                  </div>
                  <p className="mt-0.5 leading-relaxed text-amber-100/80">
                    底分 × 叫分 × 炸弹倍率(每个×2) × 春天(×2) × 身份(地主×2 / 农民×1)。随时可按「智能提示」循环推荐最优出牌！
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="px-btn text-[11px]"
              >
                收起
              </button>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* MAIN BODY: LOBBY OR ACTIVE CARD TABLE                               */}
        {/* =================================================================== */}
        {phase === 'lobby' ? (
          <div className="relative flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#1f5c45_0%,#0e3326_55%,#071e16_100%)] p-2.5 sm:p-3 [@media(max-height:480px)]:p-1.5 [[data-px-fullscreen=true]_&]:p-6">
            <div className="mx-auto flex h-full flex-col justify-between gap-2 [@media(max-height:480px)]:gap-1.5 [[data-px-fullscreen=true]_&]:max-w-5xl">
            {/* Welcome Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[var(--px-ink)] bg-[#0b231b]/90 px-3 py-1.5 max-sm:px-2.5 max-sm:py-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 shadow-[4px_4px_0_0_rgba(12,6,4,0.65)]">
              <div className="flex items-center gap-2.5 max-sm:gap-2">
                <PixelArcadeCartridgeIcon id="landlord" size={28} className="!h-9 !w-9 max-sm:!h-7 max-sm:!w-7 sm:!h-10 sm:!w-10 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6 shrink-0" />
                <div>
                  <div className="text-xs font-black text-amber-100 sm:text-sm">
                    欢迎来到{EDITION.isPureGame ? '福瑞小镇' : '东东'}福瑞棋牌茶馆，{character.nickname || '旅人'}！
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-200/85 max-sm:hidden [@media(max-height:480px)]:hidden">
                    <span>你的两位牌友</span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-200">
                      <StorySpeakerPortrait speakerId="chiwei" speakerName="算盘狐·小九" size="xs" tone="amber" />
                      <span>算盘狐·小九</span>
                    </span>
                    <span>与</span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-200">
                      <StorySpeakerPortrait speakerId="bingyan" speakerName="豪爽棕熊·大壮" size="xs" tone="amber" />
                      <span>豪爽棕熊·大壮</span>
                    </span>
                    <span>已就座等开局！</span>
                  </div>
                </div>
              </div>

              {(sessionStats.games > 0 || landlordStats.currentStreak > 0) && (
                <div className="px-plate py-1 text-xs max-sm:py-0.5 max-sm:text-[11px]">
                  {sessionStats.games > 0 && (
                    <span>今日战绩 {sessionStats.wins}/{sessionStats.games}胜</span>
                  )}
                  <span
                    className={`inline-flex items-center gap-0.5 font-black ${
                      landlordStats.currentStreak >= 2 ? 'text-yellow-300' : 'text-amber-200/80'
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>连胜 ×{landlordStats.currentStreak}</span>
                  </span>
                  {sessionStats.games > 0 && (
                    <span
                      className={`inline-flex items-center gap-0.5 ${
                        sessionStats.netCoins >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      <span>盈亏 {sessionStats.netCoins >= 0 ? `+${sessionStats.netCoins}` : sessionStats.netCoins}</span>
                      <PixelUiIcon name="honey" size={11} />
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* 3 Progressive Difficulty Arena Cards */}
            <div className="grid grid-cols-1 gap-2 max-sm:gap-1.5 sm:grid-cols-3 sm:gap-2.5 [@media(max-height:480px)]:gap-1.5">
              {ARENA_CONFIGS.map((item) => {
                const isSelected = arenaId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setArenaId(item.id);
                    }}
                    className={`group relative flex flex-col justify-between border-2 bg-gradient-to-b p-2.5 max-sm:p-2 sm:p-3 [@media(max-height:480px)]:p-2 [[data-px-fullscreen=true]_&]:p-4 text-left transition-all duration-150 ${
                      item.accentBg
                    } ${
                      isSelected
                        ? `${item.accentBorder} -translate-y-0.5 shadow-[4px_4px_0_0_#2a170b,0_0_0_2px_rgba(251,191,36,0.85)]`
                        : 'border-[var(--px-ink)] opacity-90 shadow-[3px_3px_0_0_rgba(12,6,4,0.65)] hover:-translate-y-0.5 hover:border-amber-300 hover:opacity-100'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1.5 max-sm:items-center">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-9 w-9 max-sm:h-8 max-sm:w-8 sm:h-10 sm:w-10 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7 shrink-0 items-center justify-center border-2 border-[#1c1018] bg-[#103128] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                            <PixelUiIcon
                              name={
                                item.id === 'champion'
                                  ? 'crown'
                                  : item.id === 'parlor'
                                    ? 'trophy'
                                    : 'star'
                              }
                              size={22}
                              className="max-sm:h-[18px] max-sm:w-[18px] [@media(max-height:480px)]:h-[16px] [@media(max-height:480px)]:w-[16px]"
                            />
                          </span>
                          <div className="min-w-0 sm:hidden">
                            <div className="flex items-center gap-1.5">
                              <h3 className="truncate text-sm font-black text-white">{item.name}</h3>
                              <span className="shrink-0 text-[10px] text-amber-400">
                                {'★'.repeat(item.stars)}
                                <span className="opacity-30">{'★'.repeat(3 - item.stars)}</span>
                              </span>
                            </div>
                            <p className="truncate text-[10px] font-bold text-amber-200/85">{item.subtitle}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5">
                          <div className="flex items-center gap-1">
                            <span className="px-plate inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] text-amber-300 max-sm:text-[10px]">
                              <span>底分 {item.baseStake}</span>
                              <PixelUiIcon name="honey" size={11} />
                            </span>
                            <span
                              className={`sm:hidden border border-[var(--px-ink)] px-1.5 py-0.5 text-[10px] font-black ${
                                isSelected
                                  ? 'bg-amber-400 text-[#3d2210]'
                                  : 'bg-black/35 text-amber-100'
                              }`}
                            >
                              {isSelected ? '已选定 ✓' : '选择'}
                            </span>
                          </div>
                          <span className="hidden text-[11px] text-amber-400 sm:inline">
                            {'★'.repeat(item.stars)}
                            <span className="opacity-30">{'★'.repeat(3 - item.stars)}</span>
                          </span>
                        </div>
                      </div>

                      <h3 className="mt-2 hidden text-base font-black text-white sm:block [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:text-sm [@media(max-height:480px)]:leading-tight">{item.name}</h3>
                      <p className="hidden text-[11px] font-bold text-amber-200/85 sm:block [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-tight">{item.subtitle}</p>

                      <div className="mt-1.5 max-sm:mt-1 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:py-0 inline-flex items-center gap-1 border border-amber-300/40 bg-black/35 px-2 py-0.5 text-[10px] font-bold text-amber-100">
                        <Sparkles className="h-3 w-3 shrink-0 text-amber-300" />
                        <span className="truncate">{item.badgeText}</span>
                      </div>

                      <p className="mt-1.5 max-sm:mt-1 [@media(max-height:480px)]:mt-1 text-[11px] [@media(max-height:480px)]:text-[10px] leading-snug text-amber-50/80 line-clamp-1 sm:line-clamp-2 md:line-clamp-3 [@media(max-height:480px)]:line-clamp-1">
                        {item.aiDesc}
                      </p>
                    </div>

                    <div className="mt-2.5 [@media(max-height:480px)]:mt-1.5 hidden flex-wrap items-center justify-between gap-1 border-t border-white/15 pt-2 [@media(max-height:480px)]:pt-1 sm:flex">
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-200/75">
                        <span>最高可赢 {item.baseStake * 3 * 4 * 2}+</span>
                        <PixelUiIcon name="honey" size={10} />
                      </span>
                      <span
                        className={`border border-[var(--px-ink)] px-2 py-0.5 text-[11px] font-black ${
                          isSelected
                            ? 'bg-amber-400 text-[#3d2210]'
                            : 'bg-black/35 text-amber-100 group-hover:bg-black/55'
                        }`}
                      >
                        {isSelected ? '已选定 ✓' : '选择'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Start CTA */}
            <div className="flex flex-col items-center gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => startNewMatch(arenaId)}
                className="stardew-btn flex items-center gap-2.5 px-7 py-2 text-base font-black tracking-wide sm:text-lg [@media(max-height:480px)]:px-5 [@media(max-height:480px)]:py-1.5 [@media(max-height:480px)]:text-sm"
              >
                <PixelUiIcon
                  name={arena.id === 'champion' ? 'crown' : arena.id === 'parlor' ? 'trophy' : 'star'}
                  size={18}
                />
                <span>
                  进入 {arena.name} · 立即发牌！
                </span>
                <kbd className="hidden border border-[#3d2210]/40 bg-[#3d2210]/15 px-1.5 py-0.5 font-mono text-[11px] md:inline [@media(pointer:coarse)]:hidden">
                  Space
                </kbd>
              </button>
              <p className="inline-flex items-center gap-1.5 text-[11px] [@media(max-height:480px)]:text-[10px] text-emerald-200/75">
                <PixelUiIcon name="sparkle" size={12} />
                <span>
                  {coins < arena.baseStake ? (
                    `提示：当前蜜罐币低于底分也可无负债畅玩，获胜封顶奖励 ${Math.max(15, coins)} 蜜罐币（低余额保护上限）！`
                  ) : (
                    <>
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                        提示：支持点击或拖动连选，快捷键 [Space]出牌 · [H]提示 · [P]不出 · [0-3]叫分！
                      </span>
                      <span className="md:hidden [@media(pointer:coarse)]:inline">
                        提示：支持轻触或滑动连选牌面，点击按钮叫分、提示与出牌！
                      </span>
                    </>
                  )}
                </span>
              </p>
            </div>
            </div>
          </div>
        ) : (
          /* ================================================================= */
          /* ACTIVE FELT CARD TABLE                                            */
          /* ================================================================= */
          <div
            className="relative flex min-h-0 flex-1 flex-col justify-between overflow-x-hidden overflow-y-auto sm:overflow-hidden [@media(max-height:540px)]:overflow-x-hidden [@media(max-height:540px)]:overflow-y-auto bg-[radial-gradient(ellipse_at_center,#1b6149_0%,#114433_60%,#0a2c21_100%)] p-2 sm:p-2.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-4"
            onContextMenu={(e) => {
              e.preventDefault();
              if (phase === 'playing' && selectedIds.size > 0) {
                soundEngine.playClick();
                setSelectedIds(new Set());
              }
            }}
          >
            {/* Subtle decorative table felt border */}
            <div className="pointer-events-none absolute inset-2 border-2 border-amber-300/20" />

            {/* Full-Table Dramatic VFX Banner Overlay */}
            <DramaticVfxOverlay banner={vfxBanner} />

            {/* --------------------------------------------------------------- */}
            {/* COMPACT <LG TELEMETRY BAR (BASE STAKE / BID / MULTIPLIER / COIN) */}
            {/* --------------------------------------------------------------- */}
            <div className="relative z-10 mb-1 shrink-0 flex items-center justify-center lg:hidden [@media(max-height:480px)_and_(min-width:480px)]:hidden">
              <div className="px-plate no-scrollbar inline-flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto px-2 py-0.5 text-[11px] font-bold whitespace-nowrap">
                <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-200">
                  <span>底分 {arena.baseStake}</span>
                  <PixelUiIcon name="honey" size={10} />
                </span>
                <span className="text-amber-500/60">|</span>
                <span className="shrink-0 text-sky-200">叫分 {highestBid || '-'}分</span>
                <span className="text-amber-500/60">|</span>
                <span
                  className={`inline-flex shrink-0 items-center gap-0.5 ${
                    bombCount > 0 ? 'text-amber-300' : 'text-emerald-200'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  <span>×{currentMultiplier}</span>
                </span>
                <span className="text-amber-500/60 sm:hidden">|</span>
                <span
                  className={`inline-flex shrink-0 items-center gap-0.5 sm:hidden ${
                    landlordStats.currentStreak >= 2 ? 'text-yellow-300' : 'text-amber-100/85'
                  }`}
                >
                  <span>连胜×{landlordStats.currentStreak}</span>
                </span>
                <span className="text-amber-500/60 sm:hidden">|</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-200 sm:hidden">
                  <PixelUiIcon name="honey" size={10} />
                  <span>{coins}</span>
                </span>
              </div>
            </div>

            {/* --------------------------------------------------------------- */}
            {/* TOP ROW: 3 LANDLORD BOTTOM CARDS (底牌)                         */}
            {/* --------------------------------------------------------------- */}
            <div className="relative z-10 shrink-0 flex items-center justify-center">
              <div className="flex items-center gap-2.5 border-2 border-[var(--px-ink)] bg-[#0b231b]/90 px-3.5 py-1 shadow-[3px_3px_0_0_rgba(10,6,4,0.6)] [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5">
                <span className="inline-flex items-center gap-1 text-xs [@media(max-height:480px)]:text-[11px] font-black text-amber-200/90">
                  <PixelUiIcon name={bottomRevealed ? 'crown' : 'lock'} size={13} />
                  <span>{bottomRevealed ? '地主底牌' : '神秘底牌'}</span>
                </span>
                <div className="flex items-center gap-1.5 [@media(max-height:480px)]:gap-1">
                  {bottomCards.map((c, idx) =>
                    bottomRevealed ? (
                      <PlayingCardView key={c.id} card={c} mini />
                    ) : (
                      <div
                        key={idx}
                        className="flex h-11 w-8 [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-5 items-center justify-center border-2 border-[#2a170b] bg-gradient-to-br from-rose-700 to-amber-900 shadow-[2px_2px_0_0_rgba(12,6,4,0.6)]"
                      >
                        <PixelUiIcon name="paw" size={14} className="[@media(max-height:480px)]:!h-2.5 [@media(max-height:480px)]:!w-2.5" />
                      </div>
                    )
                  )}
                </div>
                <div className="hidden [@media(max-height:480px)_and_(min-width:480px)_and_(max-width:639px)]:inline-flex items-center gap-1 border-l border-amber-500/40 pl-1.5 text-[10px] font-bold whitespace-nowrap">
                  <span className="inline-flex items-center gap-0.5 text-amber-200">
                    <span>底分{arena.baseStake}</span>
                    <PixelUiIcon name="honey" size={10} />
                  </span>
                  <span className="text-amber-500/60">|</span>
                  <span className="text-sky-200">叫分{highestBid || '-'}</span>
                  <span className="text-amber-500/60">|</span>
                  <span
                    className={`inline-flex items-center gap-0.5 ${
                      bombCount > 0 ? 'text-amber-300' : 'text-emerald-200'
                    }`}
                  >
                    <Flame className="h-2.5 w-2.5" />
                    <span>×{currentMultiplier}</span>
                  </span>
                </div>
                {phase === 'playing' && (
                  <span className="hidden border border-emerald-400/50 bg-emerald-950/90 px-2 py-0.5 text-[11px] font-bold text-emerald-200 sm:inline">
                    {lastPlay
                      ? `当前需压制：${lastPlay.label}`
                      : '自由出牌回合'}
                  </span>
                )}
              </div>
            </div>

            {/* Floating Toast Notification (In-flow on <lg or max-height:480px with shrink-0 so it never crushes or overlaps AI cards) */}
            {toastMsg && (
              <div className="pointer-events-none z-30 shrink-0 max-w-[92%] truncate whitespace-nowrap border-2 border-amber-300 bg-[#1a110a]/94 static mx-auto my-0.5 w-fit px-2.5 py-0.5 text-[11px] leading-tight font-bold text-amber-100 shadow-[4px_4px_0_0_#070412] [@media(min-width:1024px)_and_(min-height:481px)]:absolute [@media(min-width:1024px)_and_(min-height:481px)]:left-1/2 [@media(min-width:1024px)_and_(min-height:481px)]:top-[72px] [@media(min-width:1024px)_and_(min-height:481px)]:my-0 [@media(min-width:1024px)_and_(min-height:481px)]:-translate-x-1/2 [@media(min-width:1024px)_and_(min-height:481px)]:px-4 [@media(min-width:1024px)_and_(min-height:481px)]:py-1 [@media(min-width:1024px)_and_(min-height:481px)]:text-xs [[data-px-fullscreen=true]_&]:[@media(min-width:1024px)_and_(min-height:481px)]:top-[82px]">
                {toastMsg}
              </div>
            )}

            {/* --------------------------------------------------------------- */}
            {/* MIDDLE ROW: LEFT AI · CENTER TRICK ARENA · RIGHT AI             */}
            {/* --------------------------------------------------------------- */}
            <div className="relative z-10 my-1 [@media(max-height:480px)]:my-0.5 grid flex-1 shrink-0 grid-cols-2 sm:grid-cols-12 [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-12 items-start sm:items-center [@media(max-height:480px)_and_(min-width:520px)]:items-center gap-2 [@media(max-height:480px)]:gap-1.5">
              {/* LEFT AI: Seat 2 (算盘狐·小九) */}
              <div className="col-span-1 min-w-0 flex flex-col items-start gap-2 sm:col-span-3 [@media(max-height:480px)_and_(min-width:520px)]:col-span-3">
                <div
                  className={`relative flex w-full max-w-[220px] flex-col gap-1.5 [@media(max-height:480px)]:gap-0.5 border-2 bg-[#0a221a]/90 px-2 py-1.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 shadow-[3px_3px_0_0_rgba(10,6,4,0.65)] transition ${
                    currentTurn === 2 && phase !== 'settled'
                      ? 'border-amber-400 shadow-[4px_4px_0_0_#2a170b]'
                      : 'border-[var(--px-ink)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <div className="relative shrink-0">
                      <StorySpeakerPortrait
                        speakerId="chiwei"
                        speakerName={seatMetas[2].name}
                        size="xs"
                        tone="amber"
                        className="[@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6"
                      />
                      {landlordSeat !== null && (
                        <span
                          className={`absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center border border-[var(--px-ink)] ${
                            landlordSeat === 2 ? 'bg-amber-500' : 'bg-emerald-600'
                          }`}
                          title={landlordSeat === 2 ? '地主' : '农民'}
                        >
                          <PixelUiIcon name={landlordSeat === 2 ? 'crown' : 'spring'} size={11} />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] sm:text-xs font-black text-amber-100">
                        {seatMetas[2].name}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300/80">
                        {landlordSeat === null ? (
                          seatMetas[2].title
                        ) : landlordSeat === 2 ? (
                          <>
                            <PixelUiIcon name="crown" size={10} />
                            <span>地主</span>
                          </>
                        ) : (
                          <>
                            <PixelUiIcon name="spring" size={10} />
                            <span>农民</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-between">
                    <div className="flex items-center justify-between shrink-0">
                      <CardBackMini count={hands[2].length} />
                    </div>

                    <div className="flex min-h-[26px] [@media(max-height:480px)]:min-h-[20px] min-w-0 items-center">
                      {currentTurn === 2 && phase !== 'settled' ? (
                        <div className="inline-flex w-full items-center justify-center border border-amber-400/70 bg-amber-950/80 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
                          思考中...
                        </div>
                      ) : seatBubbles[2] ? (
                        <div className="w-full truncate border-2 border-[var(--px-ink)] bg-amber-100 px-2 py-0.5 text-[11px] font-black text-[#3d2210] shadow-[2px_2px_0_0_#2a170b]">
                          {seatBubbles[2]}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>

              {/* CENTER PLAYED CARDS ZONE */}
              <div className="col-span-2 order-3 flex min-h-[126px] [@media(max-height:480px)]:min-h-0 flex-col items-center justify-center gap-1.5 [@media(max-height:480px)]:gap-1 sm:order-none sm:col-span-6 [@media(max-height:480px)_and_(min-width:520px)]:order-none [@media(max-height:480px)_and_(min-width:520px)]:col-span-6">
                {/* Left & Right AI's Played Cards Row */}
                <div className={`flex w-full items-center justify-between gap-2 px-1 ${phase === 'bidding' ? '[@media(max-height:480px)]:hidden' : ''}`}>
                  {/* Seat 2 (Left) Play */}
                  <div className="flex min-h-[74px] [@media(max-height:480px)]:min-h-[48px] flex-1 items-center justify-start">
                    {tablePlays[2] === 'pass' ? (
                      <span className="border-2 border-[var(--px-ink)] bg-[#0c1d17]/90 px-3 py-1 text-xs font-black text-amber-100/80">
                        不出
                      </span>
                    ) : Array.isArray(tablePlays[2]) ? (
                      <div className="flex flex-wrap items-center">
                        {tablePlays[2].map((c, idx) => (
                          <PlayingCardView
                            key={c.id}
                            card={c}
                            compact
                            style={{ marginLeft: idx === 0 ? 0 : -24, zIndex: idx }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {/* Seat 1 (Right) Play */}
                  <div className="flex min-h-[74px] [@media(max-height:480px)]:min-h-[48px] flex-1 items-center justify-end">
                    {tablePlays[1] === 'pass' ? (
                      <span className="border-2 border-[var(--px-ink)] bg-[#0c1d17]/90 px-3 py-1 text-xs font-black text-amber-100/80">
                        不出
                      </span>
                    ) : Array.isArray(tablePlays[1]) ? (
                      <div className="flex flex-wrap items-center justify-end">
                        {tablePlays[1].map((c, idx) => (
                          <PlayingCardView
                            key={c.id}
                            card={c}
                            compact
                            style={{ marginLeft: idx === 0 ? 0 : -24, zIndex: idx }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Player's Last Played Cards (Bottom Center) */}
                <div className="flex min-h-[76px] [@media(max-height:480px)]:min-h-[44px] w-full items-center justify-center">
                  {phase === 'bidding' ? (
                    <div className="border-2 border-amber-400/70 bg-[#0b231b]/92 px-4 py-1.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 text-center shadow-[3px_3px_0_0_#1a0f08]">
                      <div className="inline-flex items-center gap-1 text-xs font-black text-amber-200">
                        <PixelUiIcon name="crown" size={12} />
                        <span>叫地主阶段 · 当前最高分：{highestBid} 分</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-emerald-200/85">
                        {currentTurn === 0
                          ? '轮到你叫分啦！3分直接抢下地主！'
                          : `等待 ${seatMetas[currentTurn].name} 决定叫分...`}
                      </div>
                    </div>
                  ) : tablePlays[0] === 'pass' ? (
                    <span className="border-2 border-[var(--px-ink)] bg-[#0c1d17]/90 px-4 py-1 text-xs font-black text-amber-100/80">
                      不出
                    </span>
                  ) : Array.isArray(tablePlays[0]) ? (
                    <div className="flex max-w-full flex-wrap items-center justify-center">
                      {tablePlays[0].map((c, idx) => (
                        <PlayingCardView
                          key={c.id}
                          card={c}
                          compact
                          style={{ marginLeft: idx === 0 ? 0 : -22, zIndex: idx }}
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="border border-emerald-400/35 bg-[#092018]/80 px-3 py-1 text-xs font-semibold text-emerald-100/80">
                      {currentTurn === 0 ? '轮到你出牌！' : `等待 ${seatMetas[currentTurn].name} 出牌...`}
                    </span>
                  )}
                </div>
              </div>

              {/* RIGHT AI: Seat 1 (豪爽棕熊·大壮) */}
              <div className="col-span-1 min-w-0 flex flex-col items-end gap-2 sm:col-span-3 [@media(max-height:480px)_and_(min-width:520px)]:col-span-3">
                <div
                  className={`relative flex w-full max-w-[220px] flex-col gap-1.5 [@media(max-height:480px)]:gap-0.5 border-2 bg-[#0a221a]/90 px-2 py-1.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 shadow-[3px_3px_0_0_rgba(10,6,4,0.65)] transition ${
                    currentTurn === 1 && phase !== 'settled'
                      ? 'border-amber-400 shadow-[4px_4px_0_0_#2a170b]'
                      : 'border-[var(--px-ink)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <div className="relative shrink-0">
                      <StorySpeakerPortrait
                        speakerId="bingyan"
                        speakerName={seatMetas[1].name}
                        size="xs"
                        tone="amber"
                        className="[@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6"
                      />
                      {landlordSeat !== null && (
                        <span
                          className={`absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center border border-[var(--px-ink)] ${
                            landlordSeat === 1 ? 'bg-amber-500' : 'bg-emerald-600'
                          }`}
                          title={landlordSeat === 1 ? '地主' : '农民'}
                        >
                          <PixelUiIcon name={landlordSeat === 1 ? 'crown' : 'spring'} size={11} />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] sm:text-xs font-black text-amber-100">
                        {seatMetas[1].name}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300/80">
                        {landlordSeat === null ? (
                          seatMetas[1].title
                        ) : landlordSeat === 1 ? (
                          <>
                            <PixelUiIcon name="crown" size={10} />
                            <span>地主</span>
                          </>
                        ) : (
                          <>
                            <PixelUiIcon name="spring" size={10} />
                            <span>农民</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-between">
                    <div className="flex items-center justify-between shrink-0">
                      <CardBackMini count={hands[1].length} />
                    </div>

                    <div className="flex min-h-[26px] [@media(max-height:480px)]:min-h-[20px] min-w-0 items-center">
                      {currentTurn === 1 && phase !== 'settled' ? (
                        <div className="inline-flex w-full items-center justify-center border border-amber-400/70 bg-amber-950/80 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
                          思考中...
                        </div>
                      ) : seatBubbles[1] ? (
                        <div className="w-full truncate border-2 border-[var(--px-ink)] bg-amber-100 px-2 py-0.5 text-[11px] font-black text-[#3d2210] shadow-[2px_2px_0_0_#2a170b]">
                          {seatBubbles[1]}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* --------------------------------------------------------------- */}
            {/* BOTTOM SECTION: CONTROLS + PLAYER INFO + INTERACTIVE HAND       */}
            {/* --------------------------------------------------------------- */}
            <div className="relative z-20 w-full min-w-0 max-w-full shrink-0 flex flex-col gap-1.5 [@media(max-height:480px)]:gap-1 pt-0.5">
              {/* Merged Action Controls Bar + Player Info Strip */}
              <div className="flex flex-col gap-1.5 [@media(max-height:480px)_and_(min-width:480px)]:flex-row-reverse [@media(max-height:480px)_and_(min-width:480px)]:items-center [@media(max-height:480px)_and_(min-width:480px)]:justify-between [@media(max-height:480px)_and_(min-width:480px)]:gap-2">
              {/* Action Controls Bar */}
              <div className="flex min-h-[38px] [@media(max-height:480px)]:min-h-[30px] flex-wrap items-center justify-center gap-2 [@media(max-height:480px)]:gap-1.5">
                {phase === 'bidding' && isPlayerTurn && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleBidAction(0, 0)}
                      className="px-btn px-4 py-1.5 text-sm [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs"
                    >
                      <span>不叫</span>
                      <kbd className="ml-0.5 hidden border border-black/30 bg-black/20 px-1 font-mono text-[10px] md:inline [@media(pointer:coarse)]:hidden [@media(max-height:480px)]:hidden">
                        0
                      </kbd>
                    </button>
                    {[1, 2, 3].map((score) => {
                      const disabled = score <= highestBid;
                      return (
                        <button
                          key={score}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleBidAction(0, score)}
                          className={`px-btn px-4 py-1.5 text-sm [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs ${
                            disabled
                              ? 'cursor-not-allowed opacity-35'
                              : score === 3
                                ? 'px-btn-accent'
                                : ''
                          }`}
                        >
                          {score === 3 ? (
                            <span className="inline-flex items-center gap-1">
                              <PixelUiIcon name="crown" size={13} />
                              <span>叫 3 分</span>
                            </span>
                          ) : (
                            <span>叫 {score} 分</span>
                          )}
                          <kbd className="ml-0.5 hidden border border-black/30 bg-black/20 px-1 font-mono text-[10px] md:inline [@media(pointer:coarse)]:hidden [@media(max-height:480px)]:hidden">
                            {score}
                          </kbd>
                        </button>
                      );
                    })}
                  </>
                )}

                {phase === 'playing' && isPlayerTurn && (
                  <>
                    {/* Pass Button */}
                    <button
                      type="button"
                      disabled={!canPass}
                      onClick={() => executePass(0)}
                      className={`px-btn px-3.5 py-1.5 text-sm [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs ${
                        canPass
                          ? ''
                          : 'cursor-not-allowed opacity-35'
                      }`}
                    >
                      <span>跳过不出</span>
                      <kbd className="ml-0.5 hidden border border-black/30 bg-black/20 px-1 font-mono text-[10px] md:inline [@media(pointer:coarse)]:hidden [@media(max-height:480px)]:hidden">
                        P
                      </kbd>
                    </button>

                    {/* Smart Hint Button (Glowing in Teahouse!) */}
                    <button
                      type="button"
                      onClick={handleSmartHint}
                      className={`px-btn px-3.5 py-1.5 text-sm [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs ${
                        arena.hintHighlight ? 'px-btn-accent' : ''
                      }`}
                    >
                      <Lightbulb className="h-4 w-4 [@media(max-height:480px)]:h-3.5 [@media(max-height:480px)]:w-3.5" />
                      <span>{arena.hintHighlight ? '智能提示' : '提示'}</span>
                      <kbd className="hidden border border-black/30 bg-black/20 px-1 font-mono text-[10px] md:inline [@media(pointer:coarse)]:hidden [@media(max-height:480px)]:hidden">
                        H
                      </kbd>
                      {playerHintOptions.length > 0 && (
                        <span className="border border-[var(--px-ink)] bg-black/25 px-1.5 text-[11px]">
                          {playerHintOptions.length}
                        </span>
                      )}
                    </button>

                    {/* Clear Selection Button */}
                    {selectedIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedIds(new Set());
                        }}
                        className="px-btn px-3 py-1.5 text-xs [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1"
                      >
                        重选
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden [@media(max-height:480px)]:hidden"> [C]</span>
                      </button>
                    )}

                    {/* Play Selected Cards Button */}
                    <button
                      type="button"
                      disabled={!selectedEval}
                      onClick={handlePlayerPlayClick}
                      className={`px-btn px-4 py-1.5 text-sm [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs ${
                        selectedEval
                          ? selectedEval.isBombLike
                            ? 'bg-rose-600 text-white'
                            : 'px-btn-accent'
                          : 'cursor-not-allowed opacity-40'
                      }`}
                    >
                      {selectedEval?.isBombLike ? (
                        <Zap className="h-4 w-4 [@media(max-height:480px)]:h-3.5 [@media(max-height:480px)]:w-3.5" />
                      ) : (
                        <PixelUiIcon name="play" size={13} />
                      )}
                      <span>
                        {selectedEval ? `出牌 · ${selectedEval.label}` : '出牌'}
                      </span>
                      <kbd className="hidden border border-black/30 bg-black/20 px-1 font-mono text-[10px] md:inline [@media(pointer:coarse)]:hidden [@media(max-height:480px)]:hidden">
                        Space
                      </kbd>
                    </button>
                  </>
                )}

                {phase === 'playing' && !isPlayerTurn && (
                  <div className="px-plate inline-flex items-center gap-1.5 px-4 py-1 text-xs text-amber-200 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5">
                    <PixelUiIcon name="clock" size={12} />
                    <span>正在等待 {seatMetas[currentTurn].name} 出牌...</span>
                  </div>
                )}
              </div>

              {/* Player Info Strip */}
              <div className="flex items-center justify-between px-1 [@media(max-height:480px)_and_(min-width:480px)]:px-0">
                <div className="flex shrink-0 items-center gap-2 [@media(max-height:480px)]:gap-2.5">
                  <div className="relative shrink-0">
                    <StorySpeakerPortrait
                      speakerId={resolvePlayerPortraitSpeakerId(character.species)}
                      speakerName={seatMetas[0].name}
                      size="xs"
                      tone="amber"
                      className="[@media(max-height:480px)]:!h-7 [@media(max-height:480px)]:!w-7"
                    />
                    {landlordSeat !== null && (
                      <span
                        className={`absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center border border-[var(--px-ink)] ${
                          landlordSeat === 0 ? 'bg-amber-500' : 'bg-emerald-600'
                        }`}
                      >
                        <PixelUiIcon name={landlordSeat === 0 ? 'crown' : 'spring'} size={10} />
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 [@media(max-height:480px)]:gap-1.5">
                    <span className="shrink-0 whitespace-nowrap text-sm [@media(max-height:480px)]:max-w-[72px] [@media(max-height:480px)]:truncate [@media(max-height:480px)]:text-xs font-black text-amber-100">
                      {seatMetas[0].name}
                    </span>
                    {landlordSeat !== null && (
                      <span
                        className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 border border-[var(--px-ink)] px-2 py-0.5 text-[11px] font-black ${
                          landlordSeat === 0
                            ? 'bg-amber-500 text-[#3d2210]'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        <PixelUiIcon name={landlordSeat === 0 ? 'crown' : 'spring'} size={11} />
                        <span>{landlordSeat === 0 ? '地主 (×2)' : '农民'}</span>
                      </span>
                    )}
                    <span className="px-plate shrink-0 whitespace-nowrap text-xs text-amber-200">
                      手牌 {playerHand.length} 张
                    </span>
                  </div>
                </div>

                <div
                  className={`hidden text-[11px] sm:block [@media(max-height:480px)]:hidden ${
                    selectedIds.size > 0 && !selectedEval
                      ? selectedHandEvals.length === 0
                        ? 'font-bold text-rose-300'
                        : 'font-bold text-amber-300'
                      : 'text-emerald-200/75'
                  }`}
                >
                  {selectedIds.size > 0
                    ? selectedEval
                      ? `已选 ${selectedIds.size} 张 · 识别为【${selectedEval.label}】`
                      : selectedHandEvals.length === 0
                        ? `已选 ${selectedIds.size} 张 · 牌型不合法，请调整组合`
                        : lastPlay
                          ? `已选 ${selectedIds.size} 张 (${selectedHandEvals[0].label}) · 点数不足以压过【${lastPlay.label}】`
                          : `已选 ${selectedIds.size} 张 · 牌型不合法，请调整组合`
                    : (
                      <>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          点击/拖动连选 · 右键清选 · [Space]出牌 · [H]提示 · [P]不出
                        </span>
                        <span className="md:hidden [@media(pointer:coarse)]:inline">
                          轻触/滑动连选牌面 · 点击按钮出牌或提示
                        </span>
                      </>
                    )}
                </div>
              </div>
              </div>

              {/* Interactive Card Hand Fan (Fits All 17-20 Cards Without Horizontal Scrollbar) */}
              <div
                ref={handContainerRef}
                onPointerMove={(e) => {
                  if (phase !== 'playing' || !dragModeRef.current) return;
                  const cardId = document
                    .elementFromPoint(e.clientX, e.clientY)
                    ?.closest<HTMLElement>('[data-card-id]')?.dataset.cardId;
                  if (cardId) {
                    handleCardPointerEnter(cardId);
                  }
                }}
                className="flex w-full min-w-0 max-w-full min-h-[96px] touch-none items-end justify-center overflow-x-clip pb-2 pt-3.5 sm:min-h-[124px] [@media(max-height:480px)_and_(min-width:480px)]:min-h-[68px] [@media(max-height:480px)_and_(min-width:480px)]:pt-1.5 [@media(max-height:480px)_and_(min-width:480px)]:pb-0 [@media(max-height:480px)_and_(max-width:479px)]:min-h-[88px] [@media(max-height:480px)_and_(max-width:479px)]:pt-2 [@media(max-height:480px)_and_(max-width:479px)]:pb-0.5"
              >
                <div className="flex min-w-0 max-w-full items-end justify-center px-1 sm:px-2">
                  {playerHand.map((card, idx) => (
                    <PlayingCardView
                      key={card.id}
                      card={card}
                      interactive={phase === 'playing'}
                      selected={selectedIds.has(card.id)}
                      narrowFan={isNarrowHand || isShortLandscape}
                      style={{
                        width: handCardWidth,
                        minWidth: handCardWidth,
                        maxWidth: handCardWidth,
                        height: handCardHeight,
                        marginLeft: idx === 0 ? 0 : cardOverlapPx,
                        zIndex: idx + 1,
                      }}
                      onPointerDown={() => handleCardPointerDown(card.id)}
                      onPointerEnter={() => handleCardPointerEnter(card.id)}
                      onKeyToggle={() => handleCardKeyToggle(card.id)}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* =============================================================== */}
            {/* SETTLEMENT OVERLAY MODAL                                        */}
            {/* =============================================================== */}
            {phase === 'settled' && settlement && (
              <div className="absolute inset-0 z-40 flex items-start justify-center overflow-y-auto bg-[#090814]/88 p-3">
                <div
                  ref={settledOverlayRef}
                  role="region"
                  aria-label="斗地主对局结算"
                  className="stardew-wood my-auto w-full max-w-lg p-4 text-[#3d2210]"
                >
                  {/* Victory / Defeat Header */}
                  <div className="flex flex-col items-center text-center">
                    <div
                      className={`flex h-12 w-12 items-center justify-center border-2 border-[#2a170b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.3),inset_-2px_-2px_0_rgba(12,6,4,0.45),3px_3px_0_0_#2a170b] ${
                        settlement.playerWon
                          ? 'bg-gradient-to-br from-amber-300 to-yellow-500'
                          : 'bg-gradient-to-br from-stone-400 to-stone-600'
                      }`}
                    >
                      <PixelUiIcon name={settlement.playerWon ? 'trophy' : 'skull'} size={28} />
                    </div>
                    <h3 className="mt-2 text-xl font-black tracking-wide">
                      {settlement.playerWon ? '大获全胜！' : '惜败一局，下把翻盘！'}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs font-black">
                      <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#593318] px-2.5 py-0.5 text-amber-200">
                        <PixelUiIcon name={settlement.winnerTeam === 'landlord' ? 'crown' : 'spring'} size={12} />
                        <span>{settlement.winnerTeam === 'landlord' ? '地主方胜出' : '农民方胜出'}</span>
                      </span>
                      <span className="border-2 border-[#2a170b] bg-[#ebd1a1] px-2.5 py-0.5 text-[#593318]">
                        你的身份：{settlement.playerIsLandlord ? '地主' : '农民'}
                      </span>
                      {settlement.springType !== 'none' && (
                        <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-rose-600 px-2.5 py-0.5 text-white">
                          <PixelUiIcon name={settlement.springType === 'spring' ? 'spring' : 'firework'} size={12} />
                          <span>{settlement.springType === 'spring' ? '春天 ×2' : '反春 ×2'}</span>
                        </span>
                      )}
                      {settlement.playerWon && landlordStats.currentStreak >= 2 && (
                        <span className="inline-flex items-center gap-1 border-2 border-yellow-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-2.5 py-0.5 font-black text-[#3d2210] shadow-[2px_2px_0_0_#2a170b]">
                          <Flame className="h-3.5 w-3.5" />
                          <span>连胜 ×{landlordStats.currentStreak}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Transparent Formula Breakdown */}
                  <div className="px-card mt-3 p-3 text-xs">
                    <div className="mb-1.5 flex items-center justify-between border-b-2 border-[#c89454] pb-1.5 font-black text-[#593318]">
                      <span className="flex items-center gap-1">
                        <Trophy className="h-3.5 w-3.5 text-amber-600" />
                        蜜罐币结算明细
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name={arena.icon} size={12} />
                        <span>{arena.name}</span>
                      </span>
                    </div>

                    <div className="space-y-1 font-bold">
                      <div className="flex justify-between">
                        <span className="text-[#78512c]">场馆底分</span>
                        <span className="inline-flex items-center gap-0.5">
                          <span>{settlement.baseStake}</span>
                          <PixelUiIcon name="honey" size={11} />
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#78512c]">叫分倍率</span>
                        <span>× {settlement.bidScore} 分</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#78512c]">
                          炸弹 / 王炸倍率 ({settlement.bombCount} 个)
                        </span>
                        <span className={settlement.bombCount > 0 ? 'text-rose-600' : ''}>
                          × {settlement.bombMultiplier}
                        </span>
                      </div>
                      {settlement.springMultiplier > 1 && (
                        <div className="flex justify-between text-rose-600">
                          <span>{settlement.springType === 'spring' ? '春天奖励' : '反春奖励'}</span>
                          <span>× 2</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-[#78512c]">身份结算系数</span>
                        <span>
                          {settlement.playerIsLandlord ? '地主 × 2' : '农民 × 1'}
                        </span>
                      </div>
                      {settlement.lowBalanceCapped && settlement.winCapLimit !== null && (
                        <div className="flex justify-between text-amber-700">
                          <span>按入局本金封顶（封顶防破产）</span>
                          <span className="inline-flex items-center gap-0.5">
                            <span>上限 +{settlement.winCapLimit}</span>
                            <PixelUiIcon name="honey" size={11} />
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-between border-t-2 border-dashed border-[#c89454] pt-2 text-base font-black">
                      <span className="text-xs font-bold text-[#78512c]">
                        {settlement.baseStake} × {settlement.bidScore} × {settlement.bombMultiplier}
                        {settlement.springMultiplier > 1 ? ` × ${settlement.springMultiplier}` : ''}
                        {settlement.roleMultiplier > 1 ? ` × ${settlement.roleMultiplier}` : ''}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          settlement.coinSaveFailed
                            ? 'text-amber-700'
                            : settlement.playerWon
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                        }`}
                      >
                        <span>
                          {settlement.coinSaveFailed
                            ? '存档失败 (0)'
                            : settlement.actualDelta >= 0
                              ? `+${settlement.actualDelta}`
                              : `${settlement.actualDelta}`}
                        </span>
                        <PixelUiIcon name="honey" size={14} />
                      </span>
                    </div>
                    {settlement.statsSaveFailed && (
                      <div
                        role="alert"
                        className="mt-2 border border-amber-700/60 bg-amber-100 px-2 py-1 text-center text-[11px] font-bold text-amber-900"
                      >
                        ⚠ 浏览器存储空间不足，本次连胜与战绩统计未能写入本地存档
                      </div>
                    )}
                  </div>

                  {/* Reveal Remaining AI Cards */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
                    {([2, 1] as SeatIndex[]).map((s) => (
                      <div
                        key={s}
                        className="border-2 border-[#2a170b] bg-[#f6e3ba] px-2.5 py-1.5"
                      >
                        <div className="font-black text-[#593318]">
                          {seatMetas[s].name}
                          {hands[s].length === 0 ? ' (已出完)' : ` (剩${hands[s].length}张)`}
                        </div>
                        {hands[s].length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-0.5 font-bold">
                            {hands[s].map((c) => (
                              <span
                                key={c.id}
                                className={`border border-[#8a6d43] bg-white px-1 py-0.5 text-[10px] ${
                                  c.isRed ? 'text-rose-600' : 'text-slate-800'
                                }`}
                              >
                                {c.suit === 'joker' ? c.label : `${c.suit}${c.label}`}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Current Wallet + Actions */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 border-2 border-[#2a170b] bg-[#fff5db] px-3 py-1.5 text-xs font-black">
                      <Crown className="h-4 w-4 text-amber-600" />
                      <span className="inline-flex items-center gap-1">
                        <span>当前余额：{settlement.coinsAfter}</span>
                        <PixelUiIcon name="honey" size={12} />
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          activeMatchRef.current.phase = 'lobby';
                          setPhase('lobby');
                          setSettlement(null);
                        }}
                        className="px-btn px-3.5 py-1.5 text-xs"
                      >
                        换场馆
                      </button>
                      <button
                        ref={settledCtaRef}
                        type="button"
                        onClick={() => startNewMatch(arenaId)}
                        className="stardew-btn inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-black"
                      >
                        <PixelUiIcon name="play" size={13} />
                        <span>再来一局</span>
                        <kbd className="hidden border border-[#3d2210]/40 bg-[#3d2210]/15 px-1 font-mono text-[10px] md:inline [@media(pointer:coarse)]:hidden">
                          Space
                        </kbd>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
