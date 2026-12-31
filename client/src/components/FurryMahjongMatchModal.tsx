import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  Flame,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { soundEngine } from '../lib/sound';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export interface FurryMahjongMatchModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

type LayoutId = 'sakura' | 'market' | 'palace';
type TileSuit = 'wan' | 'pin' | 'wind' | 'dragon' | 'furry';
type FurryFlowerEmblemId = 'fox' | 'corgi' | 'cat' | 'bunny' | 'sakura' | 'honey';
type GameStatus = 'playing' | 'won' | 'deadlock';

interface TileSlot {
  readonly slotId: number;
  readonly x: number; // half-tile grid units; each tile spans [x, x + 2)
  readonly y: number; // half-tile grid units; each tile spans [y, y + 2)
  readonly z: number; // layer index (0 = base)
}

interface TileKindDef {
  readonly id: string;
  readonly suit: TileSuit;
  readonly label: string;
  readonly shortBadge: string;
  readonly primaryText?: string;
  readonly subText?: string;
  readonly flowerEmblem?: FurryFlowerEmblemId;
  readonly dotsCount?: number;
  readonly accentColor: string;
  readonly secondaryColor: string;
  readonly badgeBg: string;
}

interface BoardTile extends TileSlot {
  readonly tileId: string;
  kindId: string;
  removed: boolean;
}

interface LayoutConfig {
  readonly id: LayoutId;
  readonly name: string;
  readonly icon: PixelUiIconName;
  readonly tierLabel: string;
  readonly totalTiles: number;
  readonly totalPairs: number;
  readonly baseReward: number;
  readonly parSeconds: number;
  readonly layers: number;
  readonly accentClass: string;
  readonly slots: readonly TileSlot[];
}

interface LayoutBestRecord {
  bestTime: number | null;
  clears: number;
}

type MahjongBestSave = Record<LayoutId, LayoutBestRecord>;

interface UndoEntry {
  readonly tileAId: string;
  readonly tileBId: string;
  readonly scoreDelta: number;
  readonly prevMaxCombo: number;
}

interface SparkleBurst {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly tone: 'gold' | 'jade' | 'pink';
}

interface VictorySummary {
  readonly layout: LayoutConfig;
  readonly elapsedSec: number;
  readonly score: number;
  readonly maxCombo: number;
  readonly hintsUsed: number;
  readonly shufflesUsed: number;
  readonly baseCoins: number;
  readonly speedBonusCoins: number;
  readonly comboBonusCoins: number;
  readonly totalCoins: number;
  readonly isNewBestTime: boolean;
  readonly coinSaveFailed?: boolean;
  readonly recordSaveFailed?: boolean;
}

const STORAGE_KEY = 'dongdong_mahjong_best_v1';
const MAX_SHUFFLES_PER_GAME = 2;
const COMBO_WINDOW_MS = 6500;
const MATCH_POP_MS = 230;

// ---------------------------------------------------------------------------
// 1. Tile Catalog (31 Crisp Illustrated Pixel Mahjong Tile Kinds)
// ---------------------------------------------------------------------------

const WAN_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'] as const;

const WAN_TILES: readonly TileKindDef[] = WAN_NUMERALS.map((char, idx) => ({
  id: `wan_${idx + 1}`,
  suit: 'wan',
  label: `${char}万`,
  shortBadge: `${idx + 1}万`,
  primaryText: char,
  subText: '萬',
  accentColor: '#1e3a8a',
  secondaryColor: '#dc2626',
  badgeBg: '#fee2e2',
}));

const PIN_TILES: readonly TileKindDef[] = WAN_NUMERALS.map((char, idx) => ({
  id: `pin_${idx + 1}`,
  suit: 'pin',
  label: `${char}筒`,
  shortBadge: `${idx + 1}筒`,
  dotsCount: idx + 1,
  accentColor: '#047857',
  secondaryColor: '#dc2626',
  badgeBg: '#d1fae5',
}));

const WIND_TILES: readonly TileKindDef[] = [
  {
    id: 'wind_east',
    suit: 'wind',
    label: '东风',
    shortBadge: '东',
    primaryText: '東',
    subText: '风',
    accentColor: '#1e293b',
    secondaryColor: '#0369a1',
    badgeBg: '#e0f2fe',
  },
  {
    id: 'wind_south',
    suit: 'wind',
    label: '南风',
    shortBadge: '南',
    primaryText: '南',
    subText: '风',
    accentColor: '#1e293b',
    secondaryColor: '#b45309',
    badgeBg: '#fef3c7',
  },
  {
    id: 'wind_west',
    suit: 'wind',
    label: '西风',
    shortBadge: '西',
    primaryText: '西',
    subText: '风',
    accentColor: '#1e293b',
    secondaryColor: '#7c3aed',
    badgeBg: '#ede9fe',
  },
  {
    id: 'wind_north',
    suit: 'wind',
    label: '北风',
    shortBadge: '北',
    primaryText: '北',
    subText: '风',
    accentColor: '#1e293b',
    secondaryColor: '#0f766e',
    badgeBg: '#ccfbf1',
  },
];

const DRAGON_TILES: readonly TileKindDef[] = [
  {
    id: 'dragon_red',
    suit: 'dragon',
    label: '红中',
    shortBadge: '中',
    primaryText: '中',
    subText: '箭',
    accentColor: '#dc2626',
    secondaryColor: '#991b1b',
    badgeBg: '#fee2e2',
  },
  {
    id: 'dragon_green',
    suit: 'dragon',
    label: '发财',
    shortBadge: '发',
    primaryText: '發',
    subText: '箭',
    accentColor: '#059669',
    secondaryColor: '#065f46',
    badgeBg: '#d1fae5',
  },
  {
    id: 'dragon_white',
    suit: 'dragon',
    label: '白板',
    shortBadge: '白',
    primaryText: '白',
    subText: '箭',
    accentColor: '#1d4ed8',
    secondaryColor: '#3b82f6',
    badgeBg: '#dbeafe',
  },
];

const FURRY_FLOWER_TILES: readonly TileKindDef[] = [
  {
    id: 'furry_fox',
    suit: 'furry',
    label: '赤狐',
    shortBadge: '花',
    flowerEmblem: 'fox',
    subText: '赤狐',
    accentColor: '#ea580c',
    secondaryColor: '#c2410c',
    badgeBg: '#ffedd5',
  },
  {
    id: 'furry_corgi',
    suit: 'furry',
    label: '柯基',
    shortBadge: '花',
    flowerEmblem: 'corgi',
    subText: '柯基',
    accentColor: '#b45309',
    secondaryColor: '#92400e',
    badgeBg: '#fef3c7',
  },
  {
    id: 'furry_cat',
    suit: 'furry',
    label: '橘猫',
    shortBadge: '花',
    flowerEmblem: 'cat',
    subText: '橘猫',
    accentColor: '#d97706',
    secondaryColor: '#b45309',
    badgeBg: '#fef9c3',
  },
  {
    id: 'furry_bunny',
    suit: 'furry',
    label: '月兔',
    shortBadge: '花',
    flowerEmblem: 'bunny',
    subText: '月兔',
    accentColor: '#db2777',
    secondaryColor: '#9d174d',
    badgeBg: '#fce7f3',
  },
  {
    id: 'furry_sakura',
    suit: 'furry',
    label: '樱花',
    shortBadge: '花',
    flowerEmblem: 'sakura',
    subText: '樱花',
    accentColor: '#e11d48',
    secondaryColor: '#be123c',
    badgeBg: '#ffe4e6',
  },
  {
    id: 'furry_honey',
    suit: 'furry',
    label: '蜜罐',
    shortBadge: '花',
    flowerEmblem: 'honey',
    subText: '蜜罐',
    accentColor: '#ca8a04',
    secondaryColor: '#a16207',
    badgeBg: '#fef08a',
  },
];

const ALL_TILE_KINDS: readonly TileKindDef[] = [
  ...FURRY_FLOWER_TILES,
  ...DRAGON_TILES,
  ...WIND_TILES,
  ...WAN_TILES,
  ...PIN_TILES,
];

const TILE_KIND_MAP: Readonly<Record<string, TileKindDef>> = Object.fromEntries(
  ALL_TILE_KINDS.map((k) => [k.id, k])
);

// ---------------------------------------------------------------------------
// 2. Three Progressive Handcrafted Multi-Layer Layouts (40 / 64 / 88 tiles)
// ---------------------------------------------------------------------------

function buildSlots(coords: readonly [number, number, number][]): TileSlot[] {
  return coords.map(([x, y, z], idx) => ({ slotId: idx, x, y, z }));
}

function createSakuraSlots(): TileSlot[] {
  // 40 tiles (20 pairs), 3 layers: 28 + 10 + 2
  const coords: [number, number, number][] = [];
  // Layer 0 (28)
  for (const x of [4, 6, 8, 10]) coords.push([x, 0, 0]);
  for (const x of [2, 4, 6, 8, 10, 12]) coords.push([x, 2, 0]);
  for (const x of [0, 2, 4, 6, 8, 10, 12, 14]) coords.push([x, 4, 0]);
  for (const x of [2, 4, 6, 8, 10, 12]) coords.push([x, 6, 0]);
  for (const x of [4, 6, 8, 10]) coords.push([x, 8, 0]);
  // Layer 1 (10)
  for (const x of [5, 7, 9]) coords.push([x, 2, 1]);
  for (const x of [4, 6, 8, 10]) coords.push([x, 4, 1]);
  for (const x of [5, 7, 9]) coords.push([x, 6, 1]);
  // Layer 2 (2)
  coords.push([7, 3, 2], [7, 5, 2]);
  return buildSlots(coords);
}

function createMarketSlots(): TileSlot[] {
  // 64 tiles (32 pairs), 4 layers: 40 + 16 + 6 + 2
  const coords: [number, number, number][] = [];
  // Layer 0 (40)
  for (const x of [4, 6, 8, 10, 12, 14]) coords.push([x, 0, 0]);
  for (const x of [2, 4, 6, 8, 10, 12, 14, 16]) coords.push([x, 2, 0]);
  for (const x of [2, 4, 6, 8, 10, 12, 14, 16]) coords.push([x, 4, 0]);
  for (const x of [2, 4, 6, 8, 10, 12, 14, 16]) coords.push([x, 6, 0]);
  for (const x of [4, 6, 8, 10, 12, 14]) coords.push([x, 8, 0]);
  // Side lantern wings (4)
  coords.push([0, 3, 0], [0, 5, 0], [18, 3, 0], [18, 5, 0]);
  // Layer 1 (16)
  for (const y of [1, 3, 5, 7]) {
    for (const x of [6, 8, 10, 12]) {
      coords.push([x, y, 1]);
    }
  }
  // Layer 2 (6)
  for (const y of [3, 5]) {
    for (const x of [7, 9, 11]) {
      coords.push([x, y, 2]);
    }
  }
  // Layer 3 (2)
  coords.push([8, 4, 3], [10, 4, 3]);
  return buildSlots(coords);
}

function createPalaceSlots(): TileSlot[] {
  // 88 tiles (44 pairs), 5 layers: 52 + 22 + 9 + 4 + 1
  const coords: [number, number, number][] = [];
  // Layer 0 (52)
  for (const x of [4, 6, 8, 10, 12, 14, 16]) coords.push([x, 0, 0]);
  for (const y of [2, 4, 6, 8]) {
    for (const x of [2, 4, 6, 8, 10, 12, 14, 16, 18]) {
      coords.push([x, y, 0]);
    }
  }
  for (const x of [4, 6, 8, 10, 12, 14, 16]) coords.push([x, 10, 0]);
  // Grand palace side gates (2)
  coords.push([0, 5, 0], [20, 5, 0]);
  // Layer 1 (22)
  for (const x of [6, 8, 10, 12, 14]) coords.push([x, 2, 1]);
  for (const x of [5, 7, 9, 11, 13, 15]) coords.push([x, 4, 1]);
  for (const x of [5, 7, 9, 11, 13, 15]) coords.push([x, 6, 1]);
  for (const x of [6, 8, 10, 12, 14]) coords.push([x, 8, 1]);
  // Layer 2 (9)
  for (const y of [3, 5, 7]) {
    for (const x of [8, 10, 12]) {
      coords.push([x, y, 2]);
    }
  }
  // Layer 3 (4)
  for (const y of [4, 6]) {
    for (const x of [9, 11]) {
      coords.push([x, y, 3]);
    }
  }
  // Layer 4 (1 golden crown capstone)
  coords.push([10, 5, 4]);
  return buildSlots(coords);
}

const LAYOUTS: readonly LayoutConfig[] = [
  {
    id: 'sakura',
    name: '樱花小筑',
    icon: 'spring',
    tierLabel: '入门',
    totalTiles: 40,
    totalPairs: 20,
    baseReward: 25,
    parSeconds: 110,
    layers: 3,
    accentClass: 'border-pink-300 bg-gradient-to-b from-pink-400/90 to-rose-500/90 text-slate-950',
    slots: createSakuraSlots(),
  },
  {
    id: 'market',
    name: '夜市灯楼',
    icon: 'hall',
    tierLabel: '进阶',
    totalTiles: 64,
    totalPairs: 32,
    baseReward: 55,
    parSeconds: 185,
    layers: 4,
    accentClass: 'border-amber-300 bg-gradient-to-b from-amber-400/90 to-orange-500/90 text-slate-950',
    slots: createMarketSlots(),
  },
  {
    id: 'palace',
    name: '黄金皇宫',
    icon: 'crown',
    tierLabel: '大师',
    totalTiles: 88,
    totalPairs: 44,
    baseReward: 95,
    parSeconds: 270,
    layers: 5,
    accentClass: 'border-yellow-200 bg-gradient-to-b from-yellow-300/95 to-amber-500/95 text-slate-950',
    slots: createPalaceSlots(),
  },
];

// ---------------------------------------------------------------------------
// 3. Shanghai Mahjong Solitaire Rules & Reverse-Peel Guaranteed Solvable Deal
// ---------------------------------------------------------------------------

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Authentic Shanghai Mahjong "Free Tile" rule:
 * A tile is free iff:
 *   1. No active tile sits above it (z' > z) with an overlapping 2D footprint (|dx| < 2 && |dy| < 2).
 *   2. Either its left side (x' === x - 2, |dy| < 2, z' === z) OR its right side (x' === x + 2, |dy| < 2, z' === z) is completely open.
 */
function isTileSlotFree(target: TileSlot, activeSlots: readonly TileSlot[]): boolean {
  let blockedLeft = false;
  let blockedRight = false;

  for (let i = 0; i < activeSlots.length; i++) {
    const other = activeSlots[i];
    if (other.slotId === target.slotId) continue;

    // Overlap check on any higher layer
    if (other.z > target.z) {
      if (Math.abs(other.x - target.x) < 2 && Math.abs(other.y - target.y) < 2) {
        return false;
      }
      continue;
    }

    // Same-layer left / right neighbor check
    if (other.z === target.z && Math.abs(other.y - target.y) < 2) {
      if (other.x === target.x - 2) {
        blockedLeft = true;
      } else if (other.x === target.x + 2) {
        blockedRight = true;
      }
      if (blockedLeft && blockedRight) {
        return false;
      }
    }
  }

  return true;
}

function getFreeTileIds(tiles: readonly BoardTile[]): Set<string> {
  const active = tiles.filter((t) => !t.removed);
  const freeSet = new Set<string>();
  for (let i = 0; i < active.length; i++) {
    if (isTileSlotFree(active[i], active)) {
      freeSet.add(active[i].tileId);
    }
  }
  return freeSet;
}

function countTilesDirectlyUnder(slot: TileSlot, activeSlots: readonly TileSlot[]): number {
  let count = 0;
  for (let i = 0; i < activeSlots.length; i++) {
    const other = activeSlots[i];
    if (
      other.z < slot.z &&
      Math.abs(other.x - slot.x) < 2 &&
      Math.abs(other.y - slot.y) < 2
    ) {
      count++;
    }
  }
  return count;
}

function pickWeightedSlot(
  freeSlots: readonly TileSlot[],
  remaining: readonly TileSlot[],
  excludeSlotId?: number
): TileSlot {
  const candidates =
    excludeSlotId !== undefined
      ? freeSlots.filter((s) => s.slotId !== excludeSlotId)
      : freeSlots;
  const weights = candidates.map((s) => {
    const under = countTilesDirectlyUnder(s, remaining);
    return 1 + s.z * 3 + under * 1.5;
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let r = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

/**
 * Reverse-peel solver:
 * Peels pairs of currently-free positions from the layout geometry until empty.
 * Assigning matching tile faces to each peeled pair guarantees 100% solvability!
 */
function computeReversePeelPairs(
  slots: readonly TileSlot[],
  maxAttempts = 60
): [TileSlot, TileSlot][] | null {
  if (slots.length % 2 !== 0) return null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let remaining = [...slots];
    const peeledPairs: [TileSlot, TileSlot][] = [];
    let failed = false;

    while (remaining.length > 0) {
      const freeSlots = remaining.filter((s) => isTileSlotFree(s, remaining));
      if (freeSlots.length < 2) {
        failed = true;
        break;
      }

      const first = pickWeightedSlot(freeSlots, remaining);
      const second = pickWeightedSlot(freeSlots, remaining, first.slotId);
      peeledPairs.push([first, second]);

      remaining = remaining.filter(
        (s) => s.slotId !== first.slotId && s.slotId !== second.slotId
      );
    }

    if (!failed && peeledPairs.length === slots.length / 2) {
      return peeledPairs;
    }
  }

  return null;
}

/**
 * Selects a rich, thematic list of `pairCount` tile kinds for the layout:
 * always includes adorable Furry Flower tiles + Dragons + Winds + classic Wan & Dots,
 * with natural 1-pair / 2-pair multiplicity for authentic Mahjong Solitaire strategy.
 */
function buildPairKindPool(pairCount: number): string[] {
  const guaranteedFlowers =
    pairCount <= 20
      ? shuffleArray(FURRY_FLOWER_TILES).slice(0, 4)
      : [...FURRY_FLOWER_TILES];
  const guaranteedHonors = [...DRAGON_TILES, ...WIND_TILES];
  const suitPool = shuffleArray([...WAN_TILES, ...PIN_TILES]);

  const distinctTarget =
    pairCount <= 20 ? 14 : pairCount <= 32 ? 20 : 26;

  const chosenDistinct: TileKindDef[] = [
    ...guaranteedFlowers,
    ...guaranteedHonors,
  ];
  for (const tile of suitPool) {
    if (chosenDistinct.length >= distinctTarget) break;
    chosenDistinct.push(tile);
  }

  // First give every chosen distinct tile 1 pair
  const pairIds: string[] = chosenDistinct.slice(0, pairCount).map((k) => k.id);

  // Fill remaining pairs by adding a second pair (4 tiles total) of selected kinds
  const dupCandidates = shuffleArray(chosenDistinct.map((k) => k.id));
  let cursor = 0;
  while (pairIds.length < pairCount) {
    pairIds.push(dupCandidates[cursor % dupCandidates.length]);
    cursor++;
  }

  return shuffleArray(pairIds);
}

function generateSolvableBoard(layout: LayoutConfig): BoardTile[] {
  const pairKinds = buildPairKindPool(layout.totalPairs);
  const peeled = computeReversePeelPairs(layout.slots, 80);

  const assignment = new Map<number, string>();
  if (peeled) {
    peeled.forEach(([a, b], idx) => {
      const kindId = pairKinds[idx];
      assignment.set(a.slotId, kindId);
      assignment.set(b.slotId, kindId);
    });
  } else {
    // Fallback (should never trigger on our handcrafted layouts)
    const flatKinds = shuffleArray([...pairKinds, ...pairKinds]);
    layout.slots.forEach((slot, idx) => {
      assignment.set(slot.slotId, flatKinds[idx]);
    });
  }

  return layout.slots.map((slot) => ({
    ...slot,
    tileId: `${layout.id}-${slot.slotId}`,
    kindId: assignment.get(slot.slotId) ?? ALL_TILE_KINDS[0].id,
    removed: false,
  }));
}

function findAvailableFreePairs(
  tiles: readonly BoardTile[],
  freeIds: ReadonlySet<string>
): [BoardTile, BoardTile][] {
  const freeByKind = new Map<string, BoardTile[]>();
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (t.removed || !freeIds.has(t.tileId)) continue;
    const list = freeByKind.get(t.kindId);
    if (list) {
      list.push(t);
    } else {
      freeByKind.set(t.kindId, [t]);
    }
  }

  const pairs: [BoardTile, BoardTile][] = [];
  freeByKind.forEach((group) => {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        pairs.push([group[i], group[j]]);
      }
    }
  });

  // Sort hints to prioritize higher layers (unlocking more buried tiles!)
  pairs.sort((a, b) => b[0].z + b[1].z - (a[0].z + a[1].z));
  return pairs;
}

/**
 * Guaranteed-solvable mid-game shuffle:
 * Preserves exact remaining tile coordinates & remaining face pairs,
 * re-assigning them via reverse-peel so the board is immediately playable and solvable!
 */
function shuffleRemainingBoard(tiles: readonly BoardTile[]): BoardTile[] | null {
  const active = tiles.filter((t) => !t.removed);
  if (active.length < 2 || active.length % 2 !== 0) return null;

  // Extract remaining face pairs accurately
  const countByKind = new Map<string, number>();
  for (const t of active) {
    countByKind.set(t.kindId, (countByKind.get(t.kindId) ?? 0) + 1);
  }
  const remainingPairKinds: string[] = [];
  countByKind.forEach((count, kindId) => {
    const pairs = Math.floor(count / 2);
    for (let i = 0; i < pairs; i++) {
      remainingPairKinds.push(kindId);
    }
  });
  const shuffledKinds = shuffleArray(remainingPairKinds);

  const peeled = computeReversePeelPairs(active, 60);
  if (peeled) {
    const nextKindBySlot = new Map<number, string>();
    peeled.forEach(([a, b], idx) => {
      const kind = shuffledKinds[idx];
      nextKindBySlot.set(a.slotId, kind);
      nextKindBySlot.set(b.slotId, kind);
    });
    return tiles.map((t) =>
      t.removed
        ? t
        : {
            ...t,
            kindId: nextKindBySlot.get(t.slotId) ?? t.kindId,
          }
    );
  }

  // Edge-case fallback if player created an un-peelable geometry:
  // If >= 2 free tiles exist, ensure at least 1 immediate free matching pair.
  const freeNow = active.filter((t) => isTileSlotFree(t, active));
  if (freeNow.length < 2) return null;

  const pickedFree = shuffleArray(freeNow).slice(0, 2);
  const firstKind = shuffledKinds[0];
  const restSlots = shuffleArray(
    active.filter(
      (s) => s.slotId !== pickedFree[0].slotId && s.slotId !== pickedFree[1].slotId
    )
  );
  const restKinds = shuffleArray(
    shuffledKinds.slice(1).flatMap((k) => [k, k])
  );

  const nextKindBySlot = new Map<number, string>();
  nextKindBySlot.set(pickedFree[0].slotId, firstKind);
  nextKindBySlot.set(pickedFree[1].slotId, firstKind);
  restSlots.forEach((slot, idx) => {
    nextKindBySlot.set(slot.slotId, restKinds[idx] ?? firstKind);
  });

  return tiles.map((t) =>
    t.removed
      ? t
      : {
          ...t,
          kindId: nextKindBySlot.get(t.slotId) ?? t.kindId,
        }
  );
}

// ---------------------------------------------------------------------------
// 4. Persistence Helpers (`dongdong_mahjong_best_v1`)
// ---------------------------------------------------------------------------

function createDefaultSave(): MahjongBestSave {
  return {
    sakura: { bestTime: null, clears: 0 },
    market: { bestTime: null, clears: 0 },
    palace: { bestTime: null, clears: 0 },
  };
}

function sanitizeBestRecord(raw: unknown): LayoutBestRecord {
  if (!raw || typeof raw !== 'object') {
    return { bestTime: null, clears: 0 };
  }
  const obj = raw as Record<string, unknown>;
  const bestTime =
    typeof obj.bestTime === 'number' && Number.isFinite(obj.bestTime) && obj.bestTime > 0
      ? Math.floor(obj.bestTime)
      : null;
  const clears =
    typeof obj.clears === 'number' && Number.isFinite(obj.clears) && obj.clears >= 0
      ? Math.floor(obj.clears)
      : 0;
  return { bestTime, clears };
}

function loadMahjongBestSave(): MahjongBestSave {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultSave();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createDefaultSave();
    const obj = parsed as Record<string, unknown>;
    return {
      sakura: sanitizeBestRecord(obj.sakura),
      market: sanitizeBestRecord(obj.market),
      palace: sanitizeBestRecord(obj.palace),
    };
  } catch {
    return createDefaultSave();
  }
}

function saveMahjongBestSave(save: MahjongBestSave): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {}
    }
    return true;
  } catch {
    // Ignore storage quota or private mode errors gracefully
    return false;
  }
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// 5. Crisp Illustrated Pixel Mahjong Tile Face SVG / Renderer
// ---------------------------------------------------------------------------

interface DotPoint {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly color: string;
}

const PIN_DOT_LAYOUTS: Readonly<Record<number, readonly DotPoint[]>> = {
  1: [{ cx: 24, cy: 26, r: 12.5, color: '#dc2626' }],
  2: [
    { cx: 24, cy: 15, r: 7.4, color: '#059669' },
    { cx: 24, cy: 37, r: 7.4, color: '#1d4ed8' },
  ],
  3: [
    { cx: 13, cy: 13, r: 6.2, color: '#1d4ed8' },
    { cx: 24, cy: 26, r: 6.2, color: '#dc2626' },
    { cx: 35, cy: 39, r: 6.2, color: '#059669' },
  ],
  4: [
    { cx: 14, cy: 15, r: 6.4, color: '#1d4ed8' },
    { cx: 34, cy: 15, r: 6.4, color: '#059669' },
    { cx: 14, cy: 37, r: 6.4, color: '#059669' },
    { cx: 34, cy: 37, r: 6.4, color: '#1d4ed8' },
  ],
  5: [
    { cx: 13, cy: 13, r: 5.5, color: '#1d4ed8' },
    { cx: 35, cy: 13, r: 5.5, color: '#059669' },
    { cx: 24, cy: 26, r: 5.8, color: '#dc2626' },
    { cx: 13, cy: 39, r: 5.5, color: '#059669' },
    { cx: 35, cy: 39, r: 5.5, color: '#1d4ed8' },
  ],
  6: [
    { cx: 15, cy: 11, r: 5.3, color: '#059669' },
    { cx: 33, cy: 11, r: 5.3, color: '#059669' },
    { cx: 15, cy: 27, r: 5.3, color: '#dc2626' },
    { cx: 33, cy: 27, r: 5.3, color: '#dc2626' },
    { cx: 15, cy: 41, r: 5.3, color: '#dc2626' },
    { cx: 33, cy: 41, r: 5.3, color: '#dc2626' },
  ],
  7: [
    { cx: 12, cy: 10, r: 4.7, color: '#059669' },
    { cx: 24, cy: 14, r: 4.7, color: '#059669' },
    { cx: 36, cy: 18, r: 4.7, color: '#059669' },
    { cx: 15, cy: 30, r: 5.0, color: '#dc2626' },
    { cx: 33, cy: 30, r: 5.0, color: '#dc2626' },
    { cx: 15, cy: 42, r: 5.0, color: '#dc2626' },
    { cx: 33, cy: 42, r: 5.0, color: '#dc2626' },
  ],
  8: [
    { cx: 15, cy: 9, r: 4.7, color: '#1d4ed8' },
    { cx: 33, cy: 9, r: 4.7, color: '#1d4ed8' },
    { cx: 15, cy: 20.5, r: 4.7, color: '#1d4ed8' },
    { cx: 33, cy: 20.5, r: 4.7, color: '#1d4ed8' },
    { cx: 15, cy: 32, r: 4.7, color: '#1d4ed8' },
    { cx: 33, cy: 32, r: 4.7, color: '#1d4ed8' },
    { cx: 15, cy: 43.5, r: 4.7, color: '#1d4ed8' },
    { cx: 33, cy: 43.5, r: 4.7, color: '#1d4ed8' },
  ],
  9: [
    { cx: 12, cy: 11, r: 4.9, color: '#059669' },
    { cx: 24, cy: 11, r: 4.9, color: '#059669' },
    { cx: 36, cy: 11, r: 4.9, color: '#059669' },
    { cx: 12, cy: 26, r: 4.9, color: '#dc2626' },
    { cx: 24, cy: 26, r: 4.9, color: '#dc2626' },
    { cx: 36, cy: 26, r: 4.9, color: '#dc2626' },
    { cx: 12, cy: 41, r: 4.9, color: '#1d4ed8' },
    { cx: 24, cy: 41, r: 4.9, color: '#1d4ed8' },
    { cx: 36, cy: 41, r: 4.9, color: '#1d4ed8' },
  ],
};

function PinDotsSvg({ count }: { count: number }) {
  const dots = PIN_DOT_LAYOUTS[count] ?? PIN_DOT_LAYOUTS[1];
  const isOnePin = count === 1;
  return (
    <svg
      viewBox="0 0 48 52"
      className="h-full w-full"
      shapeRendering="geometricPrecision"
      aria-hidden="true"
    >
      {dots.map((d, idx) => (
        <g key={idx}>
          <circle cx={d.cx} cy={d.cy} r={d.r} fill={d.color} />
          <circle
            cx={d.cx}
            cy={d.cy}
            r={d.r * 0.66}
            fill="none"
            stroke="#fffdf5"
            strokeWidth={isOnePin ? 1.8 : 1.15}
          />
          {isOnePin ? (
            <>
              <circle
                cx={d.cx}
                cy={d.cy}
                r={d.r * 0.42}
                fill="#059669"
                stroke="#fde68a"
                strokeWidth={1.4}
              />
              <circle cx={d.cx} cy={d.cy} r={2.3} fill="#fffdf5" />
            </>
          ) : (
            <circle cx={d.cx} cy={d.cy} r={Math.max(1.3, d.r * 0.24)} fill="#fffdf5" />
          )}
        </g>
      ))}
    </svg>
  );
}

/**
 * Handcrafted 16x16 integer-grid pixel-art emblems for the 6 Furry Flower tiles.
 * Zero raw OS emojis — crisp, unmistakable silhouettes at every viewport scale.
 */
function FurryFlowerEmblemSvg({ emblem }: { emblem: FurryFlowerEmblemId }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-full w-full"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {emblem === 'fox' && (
        <>
          {/* Ears with dark tips */}
          <rect x="2" y="1" width="3" height="5" fill="#2a170b" />
          <rect x="11" y="1" width="3" height="5" fill="#2a170b" />
          <rect x="3" y="2" width="2" height="3" fill="#ea580c" />
          <rect x="11" y="2" width="2" height="3" fill="#ea580c" />
          <rect x="3" y="2" width="1" height="1" fill="#1e1b4b" />
          <rect x="12" y="2" width="1" height="1" fill="#1e1b4b" />
          {/* Head silhouette */}
          <rect x="2" y="5" width="12" height="7" fill="#2a170b" />
          <rect x="4" y="12" width="8" height="2" fill="#2a170b" />
          <rect x="6" y="14" width="4" height="1" fill="#2a170b" />
          {/* Orange fur crown & forehead */}
          <rect x="3" y="5" width="10" height="5" fill="#f97316" />
          <rect x="4" y="4" width="8" height="2" fill="#ea580c" />
          {/* Cream cheek tufts & snout */}
          <rect x="3" y="9" width="3" height="2" fill="#fffbeb" />
          <rect x="10" y="9" width="3" height="2" fill="#fffbeb" />
          <rect x="5" y="10" width="6" height="3" fill="#fffbeb" />
          {/* Bright eyes & nose */}
          <rect x="5" y="7" width="2" height="2" fill="#1e1b4b" />
          <rect x="9" y="7" width="2" height="2" fill="#1e1b4b" />
          <rect x="5" y="7" width="1" height="1" fill="#fde047" />
          <rect x="9" y="7" width="1" height="1" fill="#fde047" />
          <rect x="7" y="11" width="2" height="2" fill="#2a170b" />
        </>
      )}

      {emblem === 'corgi' && (
        <>
          {/* Tall rounded corgi ears */}
          <rect x="2" y="1" width="4" height="5" fill="#2a170b" />
          <rect x="10" y="1" width="4" height="5" fill="#2a170b" />
          <rect x="3" y="2" width="2" height="3" fill="#d97706" />
          <rect x="11" y="2" width="2" height="3" fill="#d97706" />
          <rect x="4" y="3" width="1" height="2" fill="#fda4af" />
          <rect x="11" y="3" width="1" height="2" fill="#fda4af" />
          {/* Round happy head */}
          <rect x="2" y="5" width="12" height="8" fill="#2a170b" />
          <rect x="4" y="13" width="8" height="2" fill="#2a170b" />
          {/* Golden-tan fur */}
          <rect x="3" y="6" width="10" height="6" fill="#f59e0b" />
          {/* Classic white forehead blaze & muzzle */}
          <rect x="7" y="6" width="2" height="3" fill="#fffbeb" />
          <rect x="4" y="9" width="8" height="4" fill="#fffbeb" />
          {/* Eyes, nose & happy pink tongue */}
          <rect x="5" y="7" width="2" height="2" fill="#2a170b" />
          <rect x="9" y="7" width="2" height="2" fill="#2a170b" />
          <rect x="5" y="7" width="1" height="1" fill="#ffffff" />
          <rect x="9" y="7" width="1" height="1" fill="#ffffff" />
          <rect x="7" y="10" width="2" height="1" fill="#2a170b" />
          <rect x="7" y="12" width="2" height="2" fill="#fb7185" />
        </>
      )}

      {emblem === 'cat' && (
        <>
          {/* Pointed ears */}
          <rect x="2" y="2" width="3" height="4" fill="#2a170b" />
          <rect x="11" y="2" width="3" height="4" fill="#2a170b" />
          <rect x="3" y="3" width="2" height="2" fill="#f59e0b" />
          <rect x="11" y="3" width="2" height="2" fill="#f59e0b" />
          <rect x="3" y="4" width="1" height="1" fill="#fda4af" />
          <rect x="12" y="4" width="1" height="1" fill="#fda4af" />
          {/* Round tabby face */}
          <rect x="2" y="5" width="12" height="8" fill="#2a170b" />
          <rect x="4" y="13" width="8" height="1" fill="#2a170b" />
          <rect x="3" y="6" width="10" height="6" fill="#fbbf24" />
          {/* Tabby stripes */}
          <rect x="6" y="6" width="1" height="2" fill="#b45309" />
          <rect x="8" y="6" width="1" height="2" fill="#b45309" />
          <rect x="9" y="6" width="1" height="2" fill="#b45309" />
          {/* Whiskers */}
          <rect x="1" y="9" width="2" height="1" fill="#2a170b" />
          <rect x="1" y="11" width="2" height="1" fill="#2a170b" />
          <rect x="13" y="9" width="2" height="1" fill="#2a170b" />
          <rect x="13" y="11" width="2" height="1" fill="#2a170b" />
          {/* Emerald eyes & pink nose */}
          <rect x="4" y="8" width="2" height="2" fill="#059669" />
          <rect x="10" y="8" width="2" height="2" fill="#059669" />
          <rect x="5" y="8" width="1" height="2" fill="#1e293b" />
          <rect x="10" y="8" width="1" height="2" fill="#1e293b" />
          <rect x="7" y="10" width="2" height="1" fill="#f43f5e" />
          <rect x="6" y="11" width="4" height="1" fill="#fffbeb" />
        </>
      )}

      {emblem === 'bunny' && (
        <>
          {/* Tall bunny ears */}
          <rect x="3" y="0" width="4" height="7" fill="#2a170b" />
          <rect x="9" y="0" width="4" height="7" fill="#2a170b" />
          <rect x="4" y="1" width="2" height="6" fill="#fffdf7" />
          <rect x="10" y="1" width="2" height="6" fill="#fffdf7" />
          <rect x="5" y="2" width="1" height="4" fill="#f472b6" />
          <rect x="10" y="2" width="1" height="4" fill="#f472b6" />
          {/* Fluffy white head */}
          <rect x="2" y="6" width="12" height="8" fill="#2a170b" />
          <rect x="4" y="14" width="8" height="1" fill="#2a170b" />
          <rect x="3" y="7" width="10" height="6" fill="#ffffff" />
          <rect x="4" y="13" width="8" height="1" fill="#fce7f3" />
          {/* Ruby eyes, pink cheeks & tiny nose */}
          <rect x="5" y="9" width="2" height="2" fill="#db2777" />
          <rect x="9" y="9" width="2" height="2" fill="#db2777" />
          <rect x="5" y="9" width="1" height="1" fill="#ffffff" />
          <rect x="9" y="9" width="1" height="1" fill="#ffffff" />
          <rect x="3" y="11" width="2" height="1" fill="#fbcfe8" />
          <rect x="11" y="11" width="2" height="1" fill="#fbcfe8" />
          <rect x="7" y="11" width="2" height="1" fill="#f43f5e" />
        </>
      )}

      {emblem === 'sakura' && (
        <>
          {/* 5-petal crisp pixel sakura blossom */}
          <rect x="6" y="1" width="4" height="5" fill="#881337" />
          <rect x="1" y="5" width="5" height="4" fill="#881337" />
          <rect x="10" y="5" width="5" height="4" fill="#881337" />
          <rect x="3" y="10" width="4" height="5" fill="#881337" />
          <rect x="9" y="10" width="4" height="5" fill="#881337" />
          <rect x="4" y="4" width="8" height="8" fill="#881337" />
          {/* Pink petals */}
          <rect x="7" y="2" width="2" height="4" fill="#f472b6" />
          <rect x="2" y="6" width="4" height="2" fill="#f472b6" />
          <rect x="10" y="6" width="4" height="2" fill="#f472b6" />
          <rect x="4" y="10" width="2" height="4" fill="#f472b6" />
          <rect x="10" y="10" width="2" height="4" fill="#f472b6" />
          {/* Soft blush inner petals */}
          <rect x="5" y="5" width="6" height="6" fill="#fbcfe8" />
          <rect x="6" y="3" width="2" height="2" fill="#fda4af" />
          <rect x="3" y="6" width="2" height="2" fill="#fda4af" />
          <rect x="11" y="6" width="2" height="2" fill="#fda4af" />
          {/* Golden stamen center */}
          <rect x="7" y="7" width="2" height="2" fill="#facc15" />
          <rect x="6" y="7" width="1" height="1" fill="#be123c" />
          <rect x="9" y="8" width="1" height="1" fill="#be123c" />
        </>
      )}

      {emblem === 'honey' && (
        <>
          {/* Wooden rim lid */}
          <rect x="4" y="1" width="8" height="3" fill="#2a170b" />
          <rect x="5" y="2" width="6" height="1" fill="#b45309" />
          {/* Honey jar body */}
          <rect x="3" y="4" width="10" height="10" fill="#2a170b" />
          <rect x="2" y="6" width="12" height="7" fill="#2a170b" />
          <rect x="4" y="5" width="8" height="8" fill="#f59e0b" />
          <rect x="3" y="7" width="10" height="5" fill="#f59e0b" />
          {/* Thick dripping golden honey glaze */}
          <rect x="4" y="5" width="8" height="3" fill="#fde047" />
          <rect x="6" y="8" width="2" height="2" fill="#fde047" />
          <rect x="10" y="8" width="1" height="2" fill="#fde047" />
          {/* Glossy specular & warm bottom shade */}
          <rect x="4" y="6" width="2" height="2" fill="#fffbeb" />
          <rect x="4" y="11" width="8" height="2" fill="#b45309" />
        </>
      )}
    </svg>
  );
}

function TileFaceArtwork({
  kind,
  tileW,
}: {
  kind: TileKindDef;
  tileW: number;
}) {
  const compact = tileW < 54;
  const tiny = tileW < 36;

  if (kind.suit === 'pin' && kind.dotsCount) {
    return (
      <div className={`relative flex h-full w-full flex-col items-center justify-center ${tiny ? 'p-0.5' : 'p-1'}`}>
        <span
          className={`absolute font-mono font-bold leading-none opacity-75 ${tiny ? 'right-0.5 top-0' : 'right-1 top-0.5'}`}
          style={{
            fontSize: '10px',
            color: kind.accentColor,
          }}
        >
          {kind.dotsCount}
        </span>
        <div className="h-[88%] w-[88%]">
          <PinDotsSvg count={kind.dotsCount} />
        </div>
      </div>
    );
  }

  if (kind.suit === 'wan') {
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center leading-none">
        <span
          className={`absolute font-mono font-bold opacity-75 ${tiny ? 'right-0.5 top-0' : 'right-1 top-0.5'}`}
          style={{
            fontSize: '10px',
            color: kind.accentColor,
          }}
        >
          {kind.shortBadge.replace('万', '')}
        </span>
        <span
          className="font-black tracking-tight"
          style={{
            fontSize: tiny ? '11px' : compact ? '17px' : '21px',
            color: kind.accentColor,
            lineHeight: 1.05,
          }}
        >
          {kind.primaryText}
        </span>
        <span
          className={tiny ? 'font-black' : 'mt-0.5 font-black'}
          style={{
            fontSize: tiny ? '10px' : compact ? '15px' : '19px',
            color: kind.secondaryColor,
            lineHeight: 1,
          }}
        >
          {kind.subText}
        </span>
      </div>
    );
  }

  if (kind.suit === 'wind') {
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center">
        <span
          className={`absolute rounded px-0.5 font-bold leading-tight ${tiny ? 'left-0.5 top-0' : 'left-1 top-0.5'}`}
          style={{
            fontSize: '10px',
            backgroundColor: kind.badgeBg,
            color: kind.secondaryColor,
          }}
        >
          风
        </span>
        <span
          className="font-black"
          style={{
            fontSize: tiny ? '14px' : compact ? '23px' : '28px',
            color: kind.accentColor,
            lineHeight: 1,
          }}
        >
          {kind.primaryText}
        </span>
      </div>
    );
  }

  if (kind.suit === 'dragon') {
    if (kind.id === 'dragon_white') {
      return (
        <div className={`relative flex h-full w-full items-center justify-center ${tiny ? 'p-0.5' : 'p-1.5'}`}>
          <div
            className={`flex h-full w-full items-center justify-center rounded-sm ${tiny ? 'border' : 'border-2'}`}
            style={{
              borderColor: kind.accentColor,
              backgroundColor: 'rgba(219, 234, 254, 0.35)',
            }}
          >
            <div
              className="flex h-[78%] w-[78%] items-center justify-center border border-dashed"
              style={{ borderColor: kind.secondaryColor }}
            >
              <span
                className="font-black"
                style={{
                  fontSize: tiny ? '10px' : compact ? '12px' : '14px',
                  color: kind.accentColor,
                }}
              >
                白
              </span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative flex h-full w-full items-center justify-center">
        <span
          className={`absolute rounded-full ${tiny ? 'left-0.5 top-0.5 h-1 w-1' : 'left-1 top-0.5 h-1.5 w-1.5'}`}
          style={{ backgroundColor: kind.accentColor }}
        />
        <span
          className={`absolute rounded-full ${tiny ? 'bottom-0.5 right-0.5 h-1 w-1' : 'bottom-0.5 right-1 h-1.5 w-1.5'}`}
          style={{ backgroundColor: kind.accentColor }}
        />
        <span
          className="font-black"
          style={{
            fontSize: tiny ? '15px' : compact ? '24px' : '29px',
            color: kind.accentColor,
            lineHeight: 1,
          }}
        >
          {kind.primaryText}
        </span>
      </div>
    );
  }

  // Furry Town Special Flower Tiles!
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center px-0.5">
      <div
        className={`pointer-events-none absolute rounded-[3px] border ${tiny ? 'inset-[2px]' : 'inset-[3px]'}`}
        style={{
          borderColor: `${kind.accentColor}55`,
          backgroundColor: `${kind.badgeBg}66`,
        }}
      />
      <span
        className={`absolute rounded-sm px-0.5 font-extrabold leading-none ${tiny ? 'left-0.5 top-0' : 'left-1 top-0.5'}`}
        style={{
          fontSize: '10px',
          backgroundColor: kind.accentColor,
          color: '#fffdf7',
        }}
      >
        花
      </span>
      <div
        className="relative z-10 flex items-center justify-center"
        style={{
          width: tiny ? '15px' : compact ? '24px' : '30px',
          height: tiny ? '15px' : compact ? '24px' : '30px',
        }}
      >
        {kind.flowerEmblem && <FurryFlowerEmblemSvg emblem={kind.flowerEmblem} />}
      </div>
      <span
        className={`relative z-10 font-black leading-none tracking-tight ${tiny ? '' : 'mt-0.5'}`}
        style={{
          fontSize: '10px',
          color: kind.secondaryColor,
        }}
      >
        {kind.subText}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Main Component: FurryMahjongMatchModal
// ---------------------------------------------------------------------------

export function FurryMahjongMatchModal({
  open,
  character,
  onClose,
}: FurryMahjongMatchModalProps) {
  const [layoutId, setLayoutId] = useState<LayoutId>('sakura');
  const layoutIdRef = useRef<LayoutId>(layoutId);
  layoutIdRef.current = layoutId;
  const [tiles, setTiles] = useState<BoardTile[]>(() => generateSolvableBoard(LAYOUTS[0]));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hintIds, setHintIds] = useState<[string, string] | null>(null);
  const [matchingIds, setMatchingIds] = useState<[string, string] | null>(null);
  const [shakingIds, setShakingIds] = useState<string[]>([]);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);

  const [status, setStatus] = useState<GameStatus>('playing');
  const [shufflesLeft, setShufflesLeft] = useState<number>(MAX_SHUFFLES_PER_GAME);
  const [shufflesUsed, setShufflesUsed] = useState<number>(0);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [maxCombo, setMaxCombo] = useState<number>(0);
  const [comboUntilMs, setComboUntilMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => performance.now());

  const [bestSave, setBestSave] = useState<MahjongBestSave>(() => loadMahjongBestSave());
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [victory, setVictory] = useState<VictorySummary | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [bursts, setBursts] = useState<SparkleBurst[]>([]);

  const boardWrapRef = useRef<HTMLDivElement | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const victoryOverlayRef = useRef<HTMLDivElement | null>(null);
  const victoryCtaRef = useRef<HTMLButtonElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const [boardSize, setBoardSize] = useState<{ w: number; h: number }>(() => ({
    w: Math.min(880, typeof window !== 'undefined' ? Math.max(260, window.innerWidth - 40) : 880),
    h: 450,
  }));
  const popTimerRef = useRef<number | null>(null);
  const pendingMatchRef = useRef<{
    readonly tileAId: string;
    readonly tileBId: string;
    readonly scoreDelta: number;
    readonly prevMaxCombo: number;
    readonly remainingAfter: number;
    readonly nextScore: number;
    readonly nextMaxCombo: number;
  } | null>(null);
  const completeVictoryRef = useRef<(finalScore: number, finalMaxCombo: number) => void>(() => {});
  const shakeTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const burstTimersRef = useRef<Set<number>>(new Set());
  const burstIdRef = useRef<number>(1);
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const hiddenAtRef = useRef<number | null>(null);

  const currentLayout = useMemo(
    () => LAYOUTS.find((l) => l.id === layoutId) ?? LAYOUTS[0],
    [layoutId]
  );
  const victoryMetaRef = useRef<{ layout: LayoutConfig; elapsedSec: number }>({
    layout: currentLayout,
    elapsedSec,
  });
  victoryMetaRef.current = { layout: currentLayout, elapsedSec };

  const flushPendingMatch = useCallback(() => {
    const pending = pendingMatchRef.current;
    if (!pending) return;
    pendingMatchRef.current = null;
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
      popTimerRef.current = null;
    }
    setTiles((prev) =>
      prev.map((t) =>
        t.tileId === pending.tileAId || t.tileId === pending.tileBId
          ? { ...t, removed: true }
          : t
      )
    );
    setUndoStack((prev) => [
      ...prev,
      {
        tileAId: pending.tileAId,
        tileBId: pending.tileBId,
        scoreDelta: pending.scoreDelta,
        prevMaxCombo: pending.prevMaxCombo,
      },
    ]);
    setMatchingIds(null);
    if (pending.remainingAfter <= 0) {
      completeVictoryRef.current(pending.nextScore, pending.nextMaxCombo);
    }
  }, []);

  const clearPendingTimers = useCallback(() => {
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
      popTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    burstTimersRef.current.forEach((id) => window.clearTimeout(id));
    burstTimersRef.current.clear();
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const startNewGame = useCallback(
    (targetLayoutId: LayoutId, silent = false) => {
      if (pendingMatchRef.current && pendingMatchRef.current.remainingAfter <= 0) {
        flushPendingMatch();
      }
      pendingMatchRef.current = null;
      clearPendingTimers();
      const layout = LAYOUTS.find((l) => l.id === targetLayoutId) ?? LAYOUTS[0];
      setLayoutId(layout.id);
      setTiles(generateSolvableBoard(layout));
      setSelectedId(null);
      setHintIds(null);
      setMatchingIds(null);
      setShakingIds([]);
      setUndoStack([]);
      setStatus('playing');
      setShufflesLeft(MAX_SHUFFLES_PER_GAME);
      setShufflesUsed(0);
      setHintsUsed(0);
      setElapsedSec(0);
      setScore(0);
      setCombo(0);
      setMaxCombo(0);
      setComboUntilMs(0);
      setVictory(null);
      setBursts([]);
      setHoneyCoins(getTownHoneyCoins());
      if (!silent) {
        soundEngine.playDoorOpen();
      }
    },
    [clearPendingTimers, flushPendingMatch]
  );

  // Sync wallet & best records when modal opens and across browser tabs
  useEffect(() => {
    if (!open) return;
    setHoneyCoins(getTownHoneyCoins());
    setBestSave(loadMahjongBestSave());
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (
        ev.key !== null &&
        ev.key !== STORAGE_KEY &&
        ev.key !== 'dongdong_lying_flat_v1'
      ) {
        return;
      }
      setBestSave(loadMahjongBestSave());
      setHoneyCoins(getTownHoneyCoins());
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [open]);

  // Always isolate save slots even when closed so Slot A state never leaks into Slot B
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      pendingMatchRef.current = null;
      clearPendingTimers();
      setBestSave(loadMahjongBestSave());
      setHoneyCoins(getTownHoneyCoins());
      startNewGame(layoutIdRef.current, true);
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [clearPendingTimers, startNewGame]);

  // Flush any in-flight 230ms match removal & clean up timers on close so reopen never freezes
  useEffect(() => {
    if (!open) {
      flushPendingMatch();
      clearPendingTimers();
      setMatchingIds(null);
      setShakingIds([]);
    }
  }, [open, flushPendingMatch, clearPendingTimers]);

  useEffect(() => {
    return () => {
      const pending = pendingMatchRef.current;
      if (pending && pending.remainingAfter <= 0) {
        pendingMatchRef.current = null;
        const { layout, elapsedSec: finalSec } = victoryMetaRef.current;
        const speedBonus =
          finalSec <= Math.round(layout.parSeconds * 0.65)
            ? 20
            : finalSec <= layout.parSeconds
              ? 10
              : 5;
        const comboBonus = Math.min(20, Math.max(0, pending.nextMaxCombo - 1) * 3);
        const totalCoins = layout.baseReward + speedBonus + comboBonus;
        const credit = tryAddTownHoneyCoins(totalCoins);
        if (credit.ok) {
          const prevSave = loadMahjongBestSave();
          const prevRecord = prevSave[layout.id];
          const isNewBestTime =
            prevRecord.bestTime === null || finalSec < prevRecord.bestTime;
          saveMahjongBestSave({
            ...prevSave,
            [layout.id]: {
              bestTime: isNewBestTime ? finalSec : prevRecord.bestTime,
              clears: prevRecord.clears + 1,
            },
          });
        }
      }
      clearPendingTimers();
    };
  }, [clearPendingTimers]);

  // Measure board felt container for crisp auto-scaling across viewports
  useEffect(() => {
    if (!open) return;
    const el = boardWrapRef.current;
    if (!el) return;

    const measure = () => {
      const cs = window.getComputedStyle(el);
      const padH = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padV = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const innerW = Math.max(0, el.clientWidth - padH);
      const innerH = Math.max(0, el.clientHeight - padV);
      if (innerW > 120 && innerH > 80) {
        setBoardSize({ w: innerW, h: innerH });
      }
    };
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open]);

  // Pause elapsed time & combo window while tab is hidden, window loses focus, or modal is occluded by another dialog
  useEffect(() => {
    if (!open || status !== 'playing') {
      hiddenAtRef.current = null;
      setIsTabHidden(typeof document !== 'undefined' ? document.hidden : false);
      return;
    }
    let windowBlurred = false;
    const isOccluded = (): boolean => {
      const ownDialog =
        modalCardRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalCardRef.current;
      return isElementOccludedByBlockingDialog(ownDialog);
    };
    const isBlocked = (): boolean => document.hidden || windowBlurred || isOccluded();

    const pauseClock = () => {
      if (hiddenAtRef.current === null) {
        hiddenAtRef.current = performance.now();
      }
      setIsTabHidden(true);
    };
    const resumeClock = () => {
      if (isBlocked()) return;
      if (hiddenAtRef.current !== null) {
        const pausedDur = Math.max(0, performance.now() - hiddenAtRef.current);
        hiddenAtRef.current = null;
        if (pausedDur > 0) {
          setComboUntilMs((prev) => (prev > 0 ? prev + pausedDur : prev));
          setNowMs(performance.now());
        }
      }
      setIsTabHidden(false);
    };
    const syncClockState = () => {
      if (isBlocked()) {
        pauseClock();
      } else {
        resumeClock();
      }
    };
    const handleVisibilityChange = () => syncClockState();
    const handleWindowBlur = () => {
      windowBlurred = true;
      pauseClock();
    };
    const handleWindowFocus = () => {
      windowBlurred = false;
      syncClockState();
    };
    syncClockState();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    const unsubDialogs = subscribeVisibleDialogs(syncClockState);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      unsubDialogs();
    };
  }, [open, status]);

  // Game clock + combo decay ticker
  useEffect(() => {
    if (!open || status !== 'playing' || isTabHidden) return;
    const secInterval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(secInterval);
  }, [open, status, isTabHidden]);

  useEffect(() => {
    if (!open || status !== 'playing' || isTabHidden || combo <= 0) return;
    const tick = window.setInterval(() => {
      const t = performance.now();
      setNowMs(t);
      if (t >= comboUntilMs) {
        setCombo(0);
      }
    }, 120);
    return () => window.clearInterval(tick);
  }, [open, status, isTabHidden, combo, comboUntilMs]);

  // Derived free tiles & available pairs
  const freeTileIds = useMemo(() => getFreeTileIds(tiles), [tiles]);
  const availablePairs = useMemo(
    () => findAvailableFreePairs(tiles, freeTileIds),
    [tiles, freeTileIds]
  );
  const remainingTilesCount = useMemo(
    () => tiles.reduce((acc, t) => acc + (t.removed ? 0 : 1), 0),
    [tiles]
  );

  // Auto-detect deadlock whenever active tiles > 0 and no free matching pairs remain
  useEffect(() => {
    if (!open || status !== 'playing' || matchingIds !== null) return;
    if (remainingTilesCount > 0 && availablePairs.length === 0) {
      if (shufflesLeft > 0) {
        soundEngine.playHurt();
        showToast('当前无可用配对！点击「洗牌重排」即可继续！');
      } else {
        soundEngine.playHurt();
        setStatus('deadlock');
      }
    }
  }, [open, status, matchingIds, remainingTilesCount, availablePairs.length, shufflesLeft, showToast]);

  // Compute responsive tile geometry & board bounding box
  const boardMetrics = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let maxZ = 0;

    for (const s of currentLayout.slots) {
      if (s.x < minX) minX = s.x;
      if (s.x + 2 > maxX) maxX = s.x + 2;
      if (s.y < minY) minY = s.y;
      if (s.y + 2 > maxY) maxY = s.y + 2;
      if (s.z > maxZ) maxZ = s.z;
    }

    const spanCols = (maxX - minX) / 2;
    const spanRows = (maxY - minY) / 2;
    const isCompact = boardSize.w < 500 || boardSize.h < 280;
    const extrusionExtraX = 10; // includes 6px right extrusion shadow + breathing room
    const extrusionExtraY = 10;
    const basePadX = isCompact ? 12 + extrusionExtraX : 28;
    const basePadY = isCompact ? 12 + extrusionExtraY : 24;

    const computeTileW = (sx: number, sy: number) => {
      const padX = basePadX + maxZ * sx;
      const padY = basePadY + maxZ * sy;
      const availW = Math.max(isCompact ? 160 : 260, boardSize.w - padX);
      const availH = Math.max(80, boardSize.h - padY);
      const maxTileWByWidth = availW / spanCols;
      const maxTileWByHeight = availH / (spanRows * 1.24);
      return Math.max(
        isCompact ? 18 : 30,
        Math.min(86, Math.floor(Math.min(maxTileWByWidth, maxTileWByHeight)))
      );
    };

    const initShiftX = isCompact ? 3 : 5;
    const initShiftY = isCompact ? 4 : 6;
    let tileW = computeTileW(initShiftX, initShiftY);
    const layerShiftX = tileW < 36 ? 3 : 5;
    const layerShiftY = tileW < 36 ? 4 : 6;
    if (layerShiftX !== initShiftX || layerShiftY !== initShiftY) {
      tileW = computeTileW(layerShiftX, layerShiftY);
    }
    const tileH = Math.round(tileW * 1.24);

    const halfW = tileW / 2;
    const halfH = tileH / 2;
    const stageW = spanCols * tileW + maxZ * layerShiftX + extrusionExtraX;
    const stageH = spanRows * tileH + maxZ * layerShiftY + extrusionExtraY;

    return {
      minX,
      minY,
      maxZ,
      tileW,
      tileH,
      halfW,
      halfH,
      layerShiftX,
      layerShiftY,
      stageW,
      stageH,
    };
  }, [currentLayout.slots, boardSize]);

  const getTileClientCenter = useCallback(
    (tile: BoardTile) => {
      const stage = stageRef.current;
      if (!stage) return null;
      const rect = stage.getBoundingClientRect();
      const left =
        (tile.x - boardMetrics.minX) * boardMetrics.halfW +
        (boardMetrics.maxZ - tile.z) * boardMetrics.layerShiftX;
      const top =
        (tile.y - boardMetrics.minY) * boardMetrics.halfH +
        (boardMetrics.maxZ - tile.z) * boardMetrics.layerShiftY;
      return {
        clientX: rect.left + left + boardMetrics.tileW * 0.5,
        clientY: rect.top + top + boardMetrics.tileH * 0.5,
      };
    },
    [boardMetrics]
  );

  const emitTileElectric = useCallback(
    (tile: BoardTile) => {
      const card = modalCardRef.current;
      const pt = getTileClientCenter(tile);
      if (card && pt) {
        const cardRect = card.getBoundingClientRect();
        koiRef.current?.electricHit(
          pt.clientX - cardRect.left,
          pt.clientY - cardRect.top,
          '#38bdf8',
          8,
          false
        );
      } else {
        koiRef.current?.electricHit(0.5, 0.52, '#38bdf8', 8);
      }
    },
    [getTileClientCenter]
  );

  const spawnBurst = useCallback(
    (tileA: BoardTile, tileB: BoardTile, label: string, tone: 'gold' | 'jade' | 'pink') => {
      const avgZ = (tileA.z + tileB.z) / 2;
      const midX =
        ((tileA.x + tileB.x) / 2 - boardMetrics.minX) * boardMetrics.halfW +
        boardMetrics.tileW * 0.5 +
        (boardMetrics.maxZ - avgZ) * boardMetrics.layerShiftX;
      const midY =
        ((tileA.y + tileB.y) / 2 - boardMetrics.minY) * boardMetrics.halfH +
        boardMetrics.tileH * 0.35 +
        (boardMetrics.maxZ - avgZ) * boardMetrics.layerShiftY;

      const id = burstIdRef.current++;
      setBursts((prev) => [...prev.slice(-4), { id, x: midX, y: midY, label, tone }]);
      const timerId = window.setTimeout(() => {
        burstTimersRef.current.delete(timerId);
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 950);
      burstTimersRef.current.add(timerId);
    },
    [boardMetrics]
  );

  const completeVictory = useCallback(
    (finalScore: number, finalMaxCombo: number) => {
      setStatus('won');

      const speedBonus =
        elapsedSec <= Math.round(currentLayout.parSeconds * 0.65)
          ? 20
          : elapsedSec <= currentLayout.parSeconds
            ? 10
            : 5;
      const comboBonus = Math.min(20, Math.max(0, finalMaxCombo - 1) * 3);
      const totalCoins = currentLayout.baseReward + speedBonus + comboBonus;

      const credit = tryAddTownHoneyCoins(totalCoins);
      setHoneyCoins(credit.coins);

      let isNewBestTime = false;
      let recordSaveFailed = false;
      if (credit.ok) {
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.3, 0.72, 28);
        koiRef.current?.victoryShower(0.5, 0.68, 34);
        koiRef.current?.victoryShower(0.7, 0.72, 28);

        const prevSave = loadMahjongBestSave();
        const prevRecord = prevSave[currentLayout.id];
        const beatBestTime =
          prevRecord.bestTime === null || elapsedSec < prevRecord.bestTime;

        const nextSave: MahjongBestSave = {
          ...prevSave,
          [currentLayout.id]: {
            bestTime: beatBestTime ? elapsedSec : prevRecord.bestTime,
            clears: prevRecord.clears + 1,
          },
        };
        const savedBest = saveMahjongBestSave(nextSave);
        if (savedBest) {
          isNewBestTime = beatBestTime;
          setBestSave(nextSave);
        } else {
          recordSaveFailed = true;
          showToast('最佳纪录写入失败，请检查浏览器存储空间！');
        }
      } else {
        soundEngine.playHurt();
        showToast('存档写入失败，本局蜜罐币未能入账，请检查浏览器存储空间！');
      }

      setVictory({
        layout: currentLayout,
        elapsedSec,
        score: finalScore,
        maxCombo: finalMaxCombo,
        hintsUsed,
        shufflesUsed,
        baseCoins: currentLayout.baseReward,
        speedBonusCoins: speedBonus,
        comboBonusCoins: comboBonus,
        totalCoins: credit.ok ? credit.appliedDelta : 0,
        isNewBestTime,
        coinSaveFailed: !credit.ok,
        recordSaveFailed,
      });
    },
    [currentLayout, elapsedSec, hintsUsed, shufflesUsed, showToast]
  );

  completeVictoryRef.current = completeVictory;

  const triggerShake = useCallback((ids: string[]) => {
    setShakingIds(ids);
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
    }
    shakeTimerRef.current = window.setTimeout(() => {
      setShakingIds([]);
      shakeTimerRef.current = null;
    }, 340);
  }, []);

  const handleTileClick = useCallback(
    (tile: BoardTile) => {
      if (
        status !== 'playing' ||
        tile.removed ||
        matchingIds !== null ||
        pendingMatchRef.current !== null
      ) {
        return;
      }

      if (!freeTileIds.has(tile.tileId)) {
        soundEngine.playHit();
        triggerShake([tile.tileId]);
        return;
      }

      setHintIds(null);

      // Clicking the already selected tile deselects it
      if (selectedId === tile.tileId) {
        soundEngine.playClick();
        setSelectedId(null);
        return;
      }

      // First tile selection
      if (selectedId === null) {
        soundEngine.playClick();
        setSelectedId(tile.tileId);
        return;
      }

      const firstTile = tiles.find((t) => t.tileId === selectedId && !t.removed);
      if (!firstTile) {
        soundEngine.playClick();
        setSelectedId(tile.tileId);
        return;
      }

      // Check match!
      if (firstTile.kindId === tile.kindId) {
        const now = performance.now();
        const nextCombo = now < comboUntilMs ? Math.min(8, combo + 1) : 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const isFlower = TILE_KIND_MAP[tile.kindId]?.suit === 'furry';
        const scoreDelta = (isFlower ? 150 : 100) * nextCombo;
        const nextScore = score + scoreDelta;

        setSelectedId(null);
        setMatchingIds([firstTile.tileId, tile.tileId]);
        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        setComboUntilMs(now + COMBO_WINDOW_MS);
        setNowMs(now);
        setScore(nextScore);

        if (nextCombo >= 4) {
          soundEngine.playSecretUnlock();
        } else if (nextCombo >= 2 || isFlower) {
          soundEngine.playHeal();
        } else {
          soundEngine.playJump();
        }

        const burstLabel =
          nextCombo >= 5
            ? `★ ${nextCombo}连雀神! +${scoreDelta}`
            : nextCombo >= 3
              ? `✦ ${nextCombo}连消! +${scoreDelta}`
              : isFlower
                ? `✦ 花牌配对! +${scoreDelta}`
                : `+${scoreDelta}`;
        const burstTone: 'gold' | 'jade' | 'pink' =
          nextCombo >= 4 ? 'gold' : isFlower ? 'pink' : 'jade';
        spawnBurst(firstTile, tile, burstLabel, burstTone);

        // Koi-fish emerald/gold crystalShard bursts on both eliminated Mahjong tiles
        const pairColor = nextCombo >= 3 ? '#facc15' : isFlower ? '#f472b6' : '#10b981';
        const ptA = getTileClientCenter(firstTile);
        const ptB = getTileClientCenter(tile);
        const shardCount = Math.min(20, 12 + nextCombo * 2);
        if (ptA) {
          koiRef.current?.burstAtClientPoint(ptA.clientX, ptA.clientY, pairColor, {
            kind: 'crystalShard',
            count: shardCount,
            speed: 130,
            withPaw: nextCombo >= 2,
          });
        }
        if (ptB) {
          koiRef.current?.burstAtClientPoint(ptB.clientX, ptB.clientY, pairColor, {
            kind: 'crystalShard',
            count: shardCount,
            speed: 130,
            withPaw: nextCombo >= 2,
          });
        }
        if (!ptA && !ptB) {
          koiRef.current?.burst(0.5, 0.52, pairColor, {
            kind: 'crystalShard',
            count: shardCount,
            speed: 130,
            withPaw: nextCombo >= 2,
          });
        }
        if (nextCombo >= 3) {
          if (ptA && ptB) {
            koiRef.current?.burstAtClientPoint(
              (ptA.clientX + ptB.clientX) * 0.5,
              (ptA.clientY + ptB.clientY) * 0.5,
              '#facc15',
              {
                kind: 'goldCoin',
                count: Math.min(22, 10 + nextCombo * 2),
                speed: 155,
                withPaw: true,
              }
            );
          } else {
            koiRef.current?.burst(0.5, 0.5, '#facc15', {
              kind: 'goldCoin',
              count: 14,
              speed: 155,
              withPaw: true,
            });
          }
        }

        const remainingAfter = remainingTilesCount - 2;
        pendingMatchRef.current = {
          tileAId: firstTile.tileId,
          tileBId: tile.tileId,
          scoreDelta,
          prevMaxCombo: maxCombo,
          remainingAfter,
          nextScore,
          nextMaxCombo,
        };
        if (popTimerRef.current !== null) {
          window.clearTimeout(popTimerRef.current);
        }
        popTimerRef.current = window.setTimeout(() => {
          flushPendingMatch();
        }, MATCH_POP_MS);
      } else {
        // Mismatch: gently shake both and switch selection to the newly clicked tile for smooth play
        soundEngine.playHit();
        triggerShake([firstTile.tileId, tile.tileId]);
        setSelectedId(tile.tileId);
      }
    },
    [
      status,
      matchingIds,
      freeTileIds,
      selectedId,
      tiles,
      comboUntilMs,
      combo,
      maxCombo,
      score,
      remainingTilesCount,
      getTileClientCenter,
      spawnBurst,
      flushPendingMatch,
      triggerShake,
    ]
  );

  const handleHint = useCallback(() => {
    if (status !== 'playing' || matchingIds !== null || pendingMatchRef.current !== null) return;
    if (availablePairs.length === 0) {
      soundEngine.playHit();
      showToast(
        shufflesLeft > 0
          ? '没有可消除的牌对，请点击「洗牌重排」！'
          : '已经没有可用步数啦，请重新开局！'
      );
      return;
    }

    const [a, b] = availablePairs[0];
    soundEngine.playLampSwitch(true);
    setSelectedId(null);
    setHintIds([a.tileId, b.tileId]);
    setHintsUsed((prev) => prev + 1);
    emitTileElectric(a);
    emitTileElectric(b);

    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setHintIds(null);
      hintTimerRef.current = null;
    }, 3200);
  }, [status, matchingIds, availablePairs, shufflesLeft, showToast, emitTileElectric]);

  const handleShuffle = useCallback(() => {
    if (
      (status !== 'playing' && status !== 'deadlock') ||
      matchingIds !== null ||
      pendingMatchRef.current !== null
    ) {
      return;
    }
    if (shufflesLeft <= 0) {
      soundEngine.playHit();
      showToast('本局洗牌次数已用完！');
      return;
    }

    const nextTiles = shuffleRemainingBoard(tiles);
    if (!nextTiles) {
      soundEngine.playHurt();
      showToast('剩余牌堆已形成单列叠放死局，请重开本局！');
      setStatus('deadlock');
      return;
    }

    soundEngine.playDash();
    koiRef.current?.electricHit(0.36, 0.52, '#38bdf8', 8);
    koiRef.current?.electricHit(0.5, 0.5, '#22d3ee', 10);
    koiRef.current?.electricHit(0.64, 0.52, '#38bdf8', 8);
    setTiles(nextTiles);
    setUndoStack([]);
    setSelectedId(null);
    setHintIds(null);
    setCombo(0);
    setShufflesLeft((prev) => prev - 1);
    setShufflesUsed((prev) => prev + 1);
    setStatus('playing');
    showToast('已重新洗牌（保证有解），继续消除吧！');
  }, [status, matchingIds, shufflesLeft, tiles, showToast]);

  const handleUndo = useCallback(() => {
    if (
      (status !== 'playing' && status !== 'deadlock') ||
      matchingIds !== null ||
      pendingMatchRef.current !== null ||
      undoStack.length === 0
    ) {
      return;
    }
    const last = undoStack[undoStack.length - 1];
    soundEngine.playClick();
    setTiles((prev) =>
      prev.map((t) =>
        t.tileId === last.tileAId || t.tileId === last.tileBId
          ? { ...t, removed: false }
          : t
      )
    );
    setUndoStack((prev) => prev.slice(0, -1));
    setScore((prev) => Math.max(0, prev - last.scoreDelta));
    setMaxCombo(last.prevMaxCombo);
    setSelectedId(null);
    setHintIds(null);
    setCombo(0);
    if (status === 'deadlock') {
      setStatus('playing');
    }
  }, [status, matchingIds, undoStack]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  useEffect(() => {
    if (!open || status !== 'won' || !victory) return;
    const rafId = window.requestAnimationFrame(() => {
      const modalEl = modalCardRef.current;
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
        victoryCtaRef.current &&
        victoryCtaRef.current.isConnected &&
        !victoryCtaRef.current.disabled
          ? victoryCtaRef.current
          : modalEl;
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, status, victory]);

  const keydownStateRef = useRef({
    handleHint,
    handleShuffle,
    handleUndo,
    startNewGame,
    layoutId,
    status,
  });
  keydownStateRef.current = {
    handleHint,
    handleShuffle,
    handleUndo,
    startNewGame,
    layoutId,
    status,
  };

  // Keyboard shortcuts: Fullscreen-first ESC, H = hint, S = shuffle, Z = undo, R = restart
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const ownDialog =
        modalCardRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalCardRef.current;
      if (!isElementTopmostDialog(ownDialog)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const { handleHint, handleShuffle, handleUndo, startNewGame, layoutId, status } =
        keydownStateRef.current;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const modalEl = modalCardRef.current;
        if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalEl.removeAttribute('data-px-fullscreen');
          const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onCloseRef.current();
        return;
      }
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
      if (e.repeat) return;
      const lower = e.key.toLowerCase();
      if (lower === 'h') {
        e.preventDefault();
        handleHint();
      } else if (lower === 's') {
        e.preventDefault();
        handleShuffle();
      } else if (lower === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.code === 'KeyR' || lower === 'r') {
        if (status !== 'playing' || e.shiftKey) {
          e.preventDefault();
          startNewGame(layoutId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  const comboProgressPct =
    combo > 0 && comboUntilMs > nowMs
      ? Math.max(0, Math.min(100, ((comboUntilMs - nowMs) / COMBO_WINDOW_MS) * 100))
      : 0;

  const currentBest = bestSave[layoutId];
  const isDeadlockWithShuffle =
    status === 'playing' && remainingTilesCount > 0 && availablePairs.length === 0 && shufflesLeft > 0;

  return (
    <div
      data-px-theme="train"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#0b0a16]/88 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalCardRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropDownRef.current &&
          e.target === e.currentTarget &&
          modalCardRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropDownRef.current = false;
        if (shouldClose) {
          soundEngine.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="福瑞像素麻将连连看"
    >
      {/* Scoped keyframes for tile feedback (zero blur) */}
      <style>{`
        @keyframes mahjongShake {
          0%, 100% { transform: translateX(0); }
          22% { transform: translateX(-4px); }
          50% { transform: translateX(4px); }
          78% { transform: translateX(-2px); }
        }
        @keyframes mahjongPop {
          0% { transform: scale(1); opacity: 1; }
          45% { transform: scale(1.13) translateY(-5px); opacity: 1; }
          100% { transform: scale(0.72) translateY(-14px); opacity: 0; }
        }
        @keyframes mahjongHintPulse {
          0%, 100% { transform: translateY(-3px); }
          50% { transform: translateY(-7px); }
        }
        @keyframes mahjongBurstFloat {
          0% { transform: translate(-50%, 0) scale(0.88); opacity: 0; }
          18% { transform: translate(-50%, -8px) scale(1.04); opacity: 1; }
          100% { transform: translate(-50%, -34px) scale(0.96); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .mahjong-tile-anim,
          .mahjong-burst-anim {
            animation: none !important;
          }
        }
      `}</style>

      <div
        ref={modalCardRef}
        tabIndex={-1}
        className="px-modal relative w-full max-w-5xl h-[min(95dvh,720px)] max-h-[96dvh] text-amber-50 outline-none [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Strictly Single-Line Top Header Bar */}
        <div className="px-modal-head flex-nowrap items-center justify-between gap-2 px-3 py-1.5 sm:px-4 [@media(max-height:480px)]:!px-2.5 [@media(max-height:480px)]:!py-1 lg:[[data-px-fullscreen=true]_&]:px-5 lg:[[data-px-fullscreen=true]_&]:py-2">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="mahjong" size={24} className="!h-7 !w-7 shrink-0" />
            <h2 className="truncate whitespace-nowrap text-sm sm:text-base font-black tracking-wide text-[var(--px-head-fg)]">
              福瑞像素麻将连连看
            </h2>
            <span className="px-badge hidden md:inline-flex shrink-0 whitespace-nowrap text-[10px]">
              上海立体麻将 · 100%有解发牌
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            {/* Unified Honey Coin Balance */}
            <div className="px-plate inline-flex shrink-0 items-center gap-1 text-xs text-amber-200">
              <PixelUiIcon name="honey" size={14} />
              <span className="font-mono text-sm text-amber-100 tabular-nums">{honeyCoins}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              aria-label="关闭窗口"
              title="关闭 (ESC)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Layout Selector + Live HUD Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b-2 border-[var(--px-ink)] bg-[#0d1d17] px-3 py-1.5 max-sm:gap-1 max-sm:px-2 max-sm:py-1 [@media(max-height:480px)_and_(min-width:520px)]:!flex-nowrap [@media(max-height:480px)_and_(min-width:520px)]:overflow-x-auto [@media(max-height:480px)_and_(min-width:520px)]:no-scrollbar [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5 lg:[[data-px-fullscreen=true]_&]:px-5 lg:[[data-px-fullscreen=true]_&]:py-2">
          {/* 3 Progressive Layouts */}
          <div className="flex flex-wrap items-center gap-1.5 max-sm:gap-1 [@media(max-height:480px)_and_(min-width:520px)]:!flex-nowrap [@media(max-height:480px)_and_(min-width:520px)]:shrink-0 [@media(max-height:480px)_and_(max-width:519px)]:grid [@media(max-height:480px)_and_(max-width:519px)]:w-full [@media(max-height:480px)_and_(max-width:519px)]:grid-cols-3 [@media(max-height:480px)]:!gap-1">
            {LAYOUTS.map((layout) => {
              const active = layout.id === layoutId;
              const rec = bestSave[layout.id];
              return (
                <button
                  key={layout.id}
                  type="button"
                  onClick={() => startNewGame(layout.id)}
                  className={`flex items-center gap-1.5 border-2 px-2.5 py-1.5 text-left transition cursor-pointer max-sm:gap-1 max-sm:px-1.5 max-sm:py-1 [@media(max-height:480px)_and_(min-width:520px)]:shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:!px-1.5 [@media(max-height:480px)_and_(max-width:519px)]:min-w-0 [@media(max-height:480px)_and_(max-width:519px)]:justify-center [@media(max-height:480px)_and_(max-width:519px)]:!px-1 [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!py-0.5 ${
                    active
                      ? `${layout.accentClass} font-black`
                      : 'border-[var(--px-ink)] bg-[#142c23] text-emerald-100 hover:border-amber-300/70 hover:bg-[#1a3a2e]'
                  }`}
                >
                  <PixelUiIcon name={layout.icon} size={16} className="shrink-0 max-sm:h-3.5 max-sm:w-3.5" />
                  <div className="min-w-0 leading-tight">
                    <div className="flex items-center gap-1 max-sm:gap-0.5 text-xs font-extrabold max-sm:text-[11px] [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!text-[11px]">
                      <span className="truncate">{layout.name}</span>
                      <span
                        className={`shrink-0 px-1 text-[10px] font-bold max-sm:px-0.5 ${
                          active
                            ? 'bg-[#0c251c]/20 text-[#0c251c]'
                            : 'bg-emerald-950 text-emerald-200'
                        }`}
                      >
                        {layout.totalTiles}张
                      </span>
                    </div>
                    <div
                      className={`flex items-center gap-0.5 text-[10px] font-semibold max-sm:hidden [@media(max-height:480px)]:!hidden ${
                        active ? 'text-slate-900/85' : 'text-amber-300/85'
                      }`}
                    >
                      <span>
                        {layout.tierLabel} · +{layout.baseReward}
                      </span>
                      <PixelUiIcon name="honey" size={11} />
                      {rec.clears > 0 && (
                        <span className="ml-1 opacity-85">
                          · 通关{rec.clears}次
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Counters */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs max-sm:gap-1 max-sm:text-[11px] [@media(max-height:480px)_and_(min-width:520px)]:!flex-nowrap [@media(max-height:480px)_and_(min-width:520px)]:shrink-0 [@media(max-height:480px)_and_(max-width:519px)]:w-full [@media(max-height:480px)_and_(max-width:519px)]:justify-between [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!text-[11px]">
            <div className="px-plate max-sm:!px-1.5 max-sm:!py-0.5 [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5">
              <span className="text-emerald-300/80 max-sm:hidden [@media(max-height:480px)]:!hidden">剩余</span>
              <span className="font-mono font-black text-amber-100">
                {remainingTilesCount}/{currentLayout.totalTiles}
              </span>
            </div>

            <div
              className={`px-plate max-sm:!px-1.5 max-sm:!py-0.5 [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 ${
                availablePairs.length === 0 && remainingTilesCount > 0
                  ? 'border-rose-400 bg-rose-950 text-rose-200'
                  : ''
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300 max-sm:h-3 max-sm:w-3" />
              <span className="text-emerald-200/85 max-sm:hidden [@media(max-height:480px)]:!hidden">可消</span>
              <span className="font-mono font-black text-amber-200">
                {availablePairs.length}对
              </span>
            </div>

            <div className="relative overflow-hidden border-2 border-[var(--px-ink)] bg-[#2b1a08] px-2.5 py-1 max-sm:px-1.5 max-sm:py-0.5 [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5">
              <div
                className="pointer-events-none absolute inset-y-0 left-0 bg-amber-400/25 transition-all duration-100"
                style={{ width: `${comboProgressPct}%` }}
              />
              <div className="relative flex items-center gap-1">
                <Flame
                  className={`h-3.5 w-3.5 max-sm:h-3 max-sm:w-3 ${
                    combo >= 3 ? 'text-orange-400' : 'text-amber-300/80'
                  }`}
                />
                <span className="font-mono font-black text-amber-200">
                  x{Math.max(1, combo)}
                </span>
              </div>
            </div>

            <div className="px-plate font-mono text-emerald-100 max-sm:!px-1.5 max-sm:!py-0.5 [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5">
              <Clock className="h-3.5 w-3.5 text-emerald-300 max-sm:h-3 max-sm:w-3" />
              <span>{formatClock(elapsedSec)}</span>
            </div>

            <div className="px-plate hidden font-mono text-amber-200 md:inline-flex [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5">
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              <span>{score}</span>
            </div>
          </div>
        </div>

        {/* Main Green-Baize Mahjong Table */}
        <div
          ref={boardWrapRef}
          className="relative isolate flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 [@media(max-height:480px)]:!p-1 lg:[[data-px-fullscreen=true]_&]:p-4 select-none"
          style={{
            backgroundColor: '#133a2c',
            backgroundImage:
              'radial-gradient(circle at 50% 45%, #1d523f 0%, #12362a 65%, #0c251c 100%)',
          }}
        >
          {/* Subtle woven table inner trim */}
          <div className="pointer-events-none absolute inset-2.5 border-2 border-amber-300/20" />
          <div className="pointer-events-none absolute inset-3.5 border border-dashed border-emerald-200/15" />

          {/* Corner best-time stamp */}
          <div className="pointer-events-none absolute left-5 top-4 z-10 flex items-center gap-2 text-[11px] font-bold text-emerald-100/75 max-sm:left-2.5 max-sm:top-2 max-sm:text-[10px]">
            <span className="inline-flex items-center gap-1">
              <PixelUiIcon name={currentLayout.icon} size={13} />
              <span>
                {currentLayout.name} · {currentLayout.layers}层牌阵
              </span>
            </span>
            {currentBest.bestTime !== null && (
              <span className="border border-[var(--px-ink)] bg-[#091711] px-1.5 py-0.5 font-mono text-amber-200/90">
                最佳 {formatClock(currentBest.bestTime)}
              </span>
            )}
          </div>

          {/* Deadlock gentle inline banner when shuffles remain */}
          {isDeadlockWithShuffle && (
            <div className="absolute top-3.5 z-30 flex items-center gap-2 border-2 border-amber-300 bg-[#2b1a08] px-3.5 py-1.5 text-xs font-extrabold text-amber-100">
              <span className="inline-flex items-center gap-1">
                <PixelUiIcon name="warning" size={14} />
                <span>局势陷入死局啦！</span>
              </span>
              <button
                type="button"
                onClick={handleShuffle}
                className="px-btn px-btn-accent text-xs"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>免费洗牌 ({shufflesLeft})</span>
              </button>
            </div>
          )}

          {/* Floating Toast (docked in top-right baize corner so it never covers top tiles) */}
          {toastMsg && !isDeadlockWithShuffle && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute right-5 top-4 z-30 flex max-w-[300px] items-center gap-1.5 border-2 border-amber-300/80 bg-[#0c251c]/95 px-2.5 py-1 text-[11px] font-bold text-amber-100 shadow-[2px_2px_0_0_#071510]"
            >
              <PixelUiIcon name="sparkle" size={12} />
              <span className="truncate">{toastMsg}</span>
            </div>
          )}

          {/* 3D Layered Mahjong Tile Stage */}
          <div
            ref={stageRef}
            className="relative shrink-0"
            style={{
              width: `${boardMetrics.stageW}px`,
              height: `${boardMetrics.stageH}px`,
            }}
          >
            {tiles.map((tile) => {
              if (tile.removed) return null;

              const kind = TILE_KIND_MAP[tile.kindId] ?? ALL_TILE_KINDS[0];
              const isFree = freeTileIds.has(tile.tileId);
              const isSelected = selectedId === tile.tileId;
              const isHinted =
                hintIds !== null &&
                (hintIds[0] === tile.tileId || hintIds[1] === tile.tileId);
              const isMatching =
                matchingIds !== null &&
                (matchingIds[0] === tile.tileId || matchingIds[1] === tile.tileId);
              const isShaking = shakingIds.includes(tile.tileId);

              const left =
                (tile.x - boardMetrics.minX) * boardMetrics.halfW +
                (boardMetrics.maxZ - tile.z) * boardMetrics.layerShiftX;
              const top =
                (tile.y - boardMetrics.minY) * boardMetrics.halfH +
                (boardMetrics.maxZ - tile.z) * boardMetrics.layerShiftY;
              const zIndex = tile.z * 1000 + tile.y * 30 + tile.x + (isSelected ? 40 : 0);

              // Crisp 3D ivory + emerald-jade stepped extrusion (zero blur)
              const extrusionShadow = isSelected
                ? '2px 2px 0 #d97706, 4px 5px 0 #047857, 6px 8px 0 rgba(0,0,0,0.42)'
                : isFree
                  ? '2px 2px 0 #d6c5a3, 4px 5px 0 #059669, 6px 7px 0 rgba(0,0,0,0.34)'
                  : '2px 2px 0 #a89c84, 4px 5px 0 #065f46, 5px 6px 0 rgba(0,0,0,0.28)';

              const faceBg = isSelected
                ? 'linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%)'
                : isHinted
                  ? 'linear-gradient(180deg, #ecfdf5 0%, #d1fae5 100%)'
                  : isFree
                    ? 'linear-gradient(180deg, #fffdf7 0%, #f6ecd5 100%)'
                    : 'linear-gradient(180deg, #dcd3be 0%, #c7bda6 100%)';

              const borderColor = isSelected
                ? '#f59e0b'
                : isHinted
                  ? '#10b981'
                  : isFree
                    ? '#e7d7b6'
                    : '#b3a78f';

              return (
                <button
                  key={tile.tileId}
                  type="button"
                  onClick={() => handleTileClick(tile)}
                  aria-label={
                    isFree
                      ? `${kind.label}（可选择）`
                      : `${kind.label}（被上方或左右压住）`
                  }
                  aria-pressed={isSelected}
                  title={
                    isFree
                      ? `${kind.label}（可选择）`
                      : `${kind.label}（被上方或左右压住）`
                  }
                  className={`mahjong-tile-anim group absolute flex items-center justify-center border-2 p-0 transition-transform duration-100 focus:outline-none ${
                    isFree
                      ? 'cursor-pointer hover:-translate-y-1'
                      : 'cursor-not-allowed'
                  }`}
                  style={{
                    left: `${left}px`,
                    top: `${top}px`,
                    width: `${boardMetrics.tileW}px`,
                    height: `${boardMetrics.tileH}px`,
                    zIndex,
                    background: faceBg,
                    borderColor,
                    boxShadow: extrusionShadow,
                    transform: isSelected
                      ? 'translate(-2px, -4px)'
                      : undefined,
                    animation: isPixelcoreReducedMotion()
                      ? undefined
                      : isMatching
                        ? `mahjongPop ${MATCH_POP_MS}ms ease-out forwards`
                        : isShaking
                          ? 'mahjongShake 0.32s ease-in-out'
                          : isHinted
                            ? 'mahjongHintPulse 0.85s ease-in-out infinite'
                            : undefined,
                  }}
                >
                  {/* Warm ivory highlight ring on hover for free tiles */}
                  {isFree && !isSelected && !isHinted && (
                    <span className="pointer-events-none absolute -inset-[2px] border-2 border-transparent transition group-hover:border-amber-300" />
                  )}

                  {/* Selected / Hinted crisp indicator corners */}
                  {isSelected && (
                    <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-20 flex h-4 w-4 items-center justify-center border border-amber-100 bg-amber-500 text-[10px] font-black text-slate-950">
                      ✦
                    </span>
                  )}
                  {isHinted && !isSelected && (
                    <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-20 flex h-4 w-4 items-center justify-center border border-emerald-100 bg-emerald-500 text-[10px] font-black text-slate-950">
                      !
                    </span>
                  )}

                  {/* Layer height micro pip on upper layers */}
                  {tile.z > 0 && (
                    <span
                      className={`pointer-events-none absolute font-mono font-bold leading-none ${
                        boardMetrics.tileW < 36
                          ? 'bottom-0 left-0.5 text-[10px] leading-none'
                          : 'bottom-0.5 left-1 text-[10px]'
                      }`}
                      style={{
                        color: isFree ? 'rgba(6, 95, 70, 0.55)' : 'rgba(51, 65, 85, 0.45)',
                      }}
                    >
                      L{tile.z + 1}
                    </span>
                  )}

                  {/* Subtle dimmed veil for blocked tiles */}
                  <div
                    className="h-full w-full"
                    style={{
                      opacity: isFree ? 1 : 0.72,
                    }}
                  >
                    <TileFaceArtwork kind={kind} tileW={boardMetrics.tileW} />
                  </div>
                </button>
              );
            })}

            {/* Match Sparkle Feedback Bursts */}
            {bursts.map((burst) => (
              <div
                key={burst.id}
                className={`mahjong-burst-anim pointer-events-none absolute z-[9999] whitespace-nowrap border-2 px-2.5 py-0.5 text-xs font-black ${
                  burst.tone === 'gold'
                    ? 'border-yellow-200 bg-amber-500 text-slate-950'
                    : burst.tone === 'pink'
                      ? 'border-pink-200 bg-rose-500 text-white'
                      : 'border-emerald-200 bg-emerald-500 text-slate-950'
                }`}
                style={{
                  left: `${burst.x}px`,
                  top: `${burst.y}px`,
                  animation: isPixelcoreReducedMotion()
                    ? undefined
                    : 'mahjongBurstFloat 0.92s ease-out forwards',
                }}
              >
                {burst.label}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Action & Rule Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[#0f211a] px-3 py-1.5 max-sm:gap-1 max-sm:px-2 max-sm:py-1 [@media(max-height:480px)]:!flex-nowrap [@media(max-height:480px)]:overflow-x-auto [@media(max-height:480px)]:no-scrollbar [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5 lg:[[data-px-fullscreen=true]_&]:px-5 lg:[[data-px-fullscreen=true]_&]:py-2.5">
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-between max-sm:gap-1 [@media(max-height:480px)]:!flex-nowrap [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:!gap-1">
            <button
              type="button"
              onClick={handleHint}
              disabled={status !== 'playing'}
              className="px-btn text-xs max-sm:px-2 max-sm:py-1 max-sm:text-[11px] [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px] disabled:cursor-not-allowed disabled:opacity-45"
              title="智能高亮一对可消牌 (快捷键 H)"
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
              <span>智能提示</span>
              <span className="hidden bg-[#0c251c]/75 px-1 font-mono text-[10px] text-emerald-200/80 sm:inline">
                H
              </span>
            </button>

            <button
              type="button"
              onClick={handleShuffle}
              disabled={(status !== 'playing' && status !== 'deadlock') || shufflesLeft <= 0}
              className={`px-btn text-xs max-sm:px-2 max-sm:py-1 max-sm:text-[11px] [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px] disabled:cursor-not-allowed disabled:opacity-45 ${
                isDeadlockWithShuffle ? 'px-btn-accent' : ''
              }`}
              title="保证有解地重新洗牌剩余牌面 (快捷键 S)"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>洗牌<span className="max-sm:hidden">重排</span></span>
              <span className="bg-[#0c251c]/65 px-1.5 font-mono text-[10px] max-sm:px-1">
                {shufflesLeft}/{MAX_SHUFFLES_PER_GAME}
              </span>
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={(status !== 'playing' && status !== 'deadlock') || undoStack.length === 0}
              className="px-btn text-xs max-sm:px-2 max-sm:py-1 max-sm:text-[11px] [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px] disabled:cursor-not-allowed disabled:opacity-45"
              title="撤销上一步消除 (快捷键 Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>悔棋</span>
              <span className="hidden bg-[#0c251c]/75 px-1 font-mono text-[10px] text-sky-200/80 sm:inline">
                Z
              </span>
            </button>

            <button
              type="button"
              onClick={() => startNewGame(layoutId)}
              className="px-btn text-xs max-sm:px-2 max-sm:py-1 max-sm:text-[11px] [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:whitespace-nowrap [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px]"
              title="重新发牌 (快捷键 R)"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重开</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-emerald-200/75 max-sm:hidden [@media(max-height:480px)]:!hidden">
            <span className="inline-block h-2.5 w-2.5 border border-amber-200 bg-[#fffdf7]" />
            <span>亮色牌 = 可选（无压顶且左或右空出）</span>
            <span className="hidden text-emerald-300/50 md:inline">|</span>
            <span className="hidden items-center gap-1 text-amber-200/80 md:inline-flex">
              <PixelUiIcon name="paw" size={12} />
              <span>含 6 种福瑞专属花牌</span>
            </span>
          </div>
        </div>

        {/* Deadlock Overlay (hoisted to modalCardRef so short viewports never clip) */}
        {status === 'deadlock' && (
          <div className="absolute inset-0 z-30 flex items-start sm:items-center justify-center overflow-y-auto bg-[#0b0a16]/88 p-2">
            <div
              role="region"
              aria-label="牌局死局提示"
              className="px-modal my-auto w-full max-w-sm p-5 text-center [@media(max-height:480px)]:!p-3"
            >
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center border-2 border-rose-400/70 bg-rose-950 [@media(max-height:480px)]:!mb-1.5 [@media(max-height:480px)]:!h-9 [@media(max-height:480px)]:!w-9">
                <PixelUiIcon name="warning" size={24} />
              </div>
              <h3 className="text-lg font-black text-rose-200 [@media(max-height:480px)]:!text-base">牌局陷入死局啦</h3>
              <p className="mt-1 text-xs text-slate-300">
                {shufflesLeft > 0
                  ? `剩余 ${remainingTilesCount} 张牌已形成单列叠放几何死局，无法通过洗牌解开。`
                  : `剩余 ${remainingTilesCount} 张牌已无可用配对，且洗牌次数已用完。`}
                小技巧：优先消除高层与边缘长列牌更容易通关哦！
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 [@media(max-height:480px)]:!mt-2.5">
                {undoStack.length > 0 && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="px-btn px-4 py-2 text-xs [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!py-1"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    悔棋退一步
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startNewGame(layoutId)}
                  className="px-btn px-btn-accent px-4 py-2 text-xs [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!py-1"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  再来一局
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Victory Celebration Overlay (hoisted to modalCardRef so short viewports never clip) */}
        {status === 'won' && victory && (
          <div className="absolute inset-0 z-30 flex items-start sm:items-center justify-center overflow-y-auto bg-[#0b0a16]/88 p-2">
            <div
              ref={victoryOverlayRef}
              role="region"
              aria-label="牌阵清空胜利结算"
              className="px-modal my-auto w-full max-w-md p-5 text-center [@media(max-height:480px)]:!p-3"
            >
              <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center border-2 border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 text-3xl text-slate-950 [@media(max-height:480px)]:!hidden">
                <Crown className="h-8 w-8" />
              </div>
              <div className="px-badge inline-flex items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name={victory.layout.icon} size={13} />
                  <span>{victory.layout.name} · 全清达成！</span>
                </span>
                {victory.isNewBestTime && (
                  <span className="bg-amber-300 px-1.5 text-[10px] font-black text-slate-950">
                    新纪录!
                  </span>
                )}
              </div>
              <h3 className="mt-2 text-xl font-black text-amber-100 [@media(max-height:480px)]:!mt-1 [@media(max-height:480px)]:!text-base">
                雀神附体！牌阵圆满清空
              </h3>

              {/* Stats Grid */}
              <div className="mt-3 grid grid-cols-3 gap-2 text-xs [@media(max-height:480px)]:!mt-1.5 [@media(max-height:480px)]:!gap-1.5">
                <div className="px-card p-2 [@media(max-height:480px)]:!p-1">
                  <div className="text-[10px] text-emerald-300/80">通关用时</div>
                  <div className="mt-0.5 font-mono text-sm font-black text-amber-100">
                    {formatClock(victory.elapsedSec)}
                  </div>
                </div>
                <div className="px-card p-2 [@media(max-height:480px)]:!p-1">
                  <div className="text-[10px] text-emerald-300/80">最高连击</div>
                  <div className="mt-0.5 font-mono text-sm font-black text-orange-300">
                    x{Math.max(1, victory.maxCombo)}
                  </div>
                </div>
                <div className="px-card p-2 [@media(max-height:480px)]:!p-1">
                  <div className="text-[10px] text-emerald-300/80">本局得分</div>
                  <div className="mt-0.5 font-mono text-sm font-black text-amber-200">
                    {victory.score}
                  </div>
                </div>
              </div>

              {/* Honey Coin Reward Breakdown */}
              <div className="mt-3 border-2 border-amber-300/60 bg-[#2b1a08] px-3.5 py-2.5 text-xs [@media(max-height:480px)]:!mt-1.5 [@media(max-height:480px)]:!px-2.5 [@media(max-height:480px)]:!py-1.5">
                <div className="flex items-center justify-between text-amber-100/90">
                  <span>通关基础奖励</span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold">
                    <span>+{victory.baseCoins}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-emerald-200/90 [@media(max-height:480px)]:!mt-0.5">
                  <span>速通奖励</span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold">
                    <span>+{victory.speedBonusCoins}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-orange-200/90 [@media(max-height:480px)]:!mt-0.5">
                  <span>连击倍率奖励</span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold">
                    <span>+{victory.comboBonusCoins}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-amber-300/30 pt-2 text-sm font-black text-amber-200 [@media(max-height:480px)]:!mt-1 [@media(max-height:480px)]:!pt-1">
                  <span>
                    {victory.coinSaveFailed ? '存档写入失败（未入账）' : '总计入账蜜罐币'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-base text-yellow-300">
                    <span>{victory.coinSaveFailed ? '+0' : `+${victory.totalCoins}`}</span>
                    <PixelUiIcon name="honey" size={14} />
                  </span>
                </div>
                {(victory.coinSaveFailed || victory.recordSaveFailed) && (
                  <div
                    role="alert"
                    className="mt-1.5 border border-rose-400/60 bg-rose-950/70 px-2 py-1 text-[11px] font-bold text-rose-200"
                  >
                    × 浏览器存储空间不足，{victory.coinSaveFailed ? '本局蜜罐币与最佳纪录未能保存' : '本局最佳纪录未能保存'}，请释放空间后重试。
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap justify-center gap-2 [@media(max-height:480px)]:!mt-2">
                <button
                  ref={victoryCtaRef}
                  type="button"
                  onClick={() => startNewGame(layoutId)}
                  className="px-btn px-btn-accent px-4 py-2 text-xs [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!py-1"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  再玩本关
                </button>
                {layoutId !== 'palace' && (
                  <button
                    type="button"
                    onClick={() =>
                      startNewGame(layoutId === 'sakura' ? 'market' : 'palace')
                    }
                    className="px-btn px-4 py-2 text-xs [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!py-1"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    挑战下一关
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
