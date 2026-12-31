import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Crown,
  Flame,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { EDITION } from '../lib/editionConfig';
import { soundEngine } from '../lib/sound';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';

export interface Furry2048ModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

type Direction = 'up' | 'down' | 'left' | 'right';

interface FurryTierMeta {
  readonly value: number;
  readonly name: string;
  readonly shortName: string;
  readonly milestoneCoins?: number;
  readonly tileBg: string;
  readonly tileBorder: string;
  readonly tileText: string;
  readonly badgeBg: string;
  readonly badgeText: string;
  readonly codexAccent: string;
}

interface TileItem {
  id: number;
  value: number;
  row: number;
  col: number;
  isNew: boolean;
  isMerged: boolean;
}

interface UndoSnapshot {
  tiles: TileItem[];
  score: number;
  moves: number;
  highestTileInRun: number;
}

interface Furry2048SaveData {
  bestScore: number;
  highestTile: number;
  discoveredTiers: number[];
  gamesPlayed: number;
  wins2048: number;
}

interface RewardToast {
  id: number;
  icon: PixelUiIconName;
  title: string;
  coins: number;
  accent: 'gold' | 'violet' | 'emerald' | 'rose';
}

const GRID_SIZE = 4;
const MAX_UNDOS = 3;
const STORAGE_KEY = 'dongdong_furry2048_best_v1';

const FURRY_TIERS: readonly FurryTierMeta[] = [
  {
    value: 2,
    name: '仓鼠团子',
    shortName: '仓鼠团子',
    tileBg: 'linear-gradient(155deg, #fff7e2 0%, #f5dfb0 100%)',
    tileBorder: '#c99b56',
    tileText: '#4a2b13',
    badgeBg: 'rgba(92, 54, 22, 0.16)',
    badgeText: '#5c3616',
    codexAccent: '#eab308',
  },
  {
    value: 4,
    name: '温泉小鸭',
    shortName: '温泉小鸭',
    tileBg: 'linear-gradient(155deg, #fef3b5 0%, #f8cf61 100%)',
    tileBorder: '#c7881d',
    tileText: '#4a2a07',
    badgeBg: 'rgba(120, 63, 8, 0.18)',
    badgeText: '#683606',
    codexAccent: '#f59e0b',
  },
  {
    value: 8,
    name: '橘猫学徒',
    shortName: '橘猫学徒',
    tileBg: 'linear-gradient(155deg, #ffd49c 0%, #f79d4b 100%)',
    tileBorder: '#b85314',
    tileText: '#431a04',
    badgeBg: 'rgba(90, 32, 4, 0.2)',
    badgeText: '#4c1d05',
    codexAccent: '#f97316',
  },
  {
    value: 16,
    name: '月兔甜心',
    shortName: '月兔甜心',
    tileBg: 'linear-gradient(155deg, #ffd3e8 0%, #f472b6 100%)',
    tileBorder: '#be185d',
    tileText: '#4a0725',
    badgeBg: 'rgba(95, 11, 49, 0.2)',
    badgeText: '#580a2d',
    codexAccent: '#ec4899',
  },
  {
    value: 32,
    name: '柯基教官',
    shortName: '柯基教官',
    tileBg: 'linear-gradient(155deg, #ffb488 0%, #ea580c 100%)',
    tileBorder: '#9a3412',
    tileText: '#fff7ed',
    badgeBg: 'rgba(42, 13, 4, 0.34)',
    badgeText: '#ffedd5',
    codexAccent: '#ea580c',
  },
  {
    value: 64,
    name: EDITION.isPureGame ? '赤狐向导' : '东东赤狐',
    shortName: EDITION.isPureGame ? '赤狐向导' : '东东赤狐',
    tileBg: 'linear-gradient(155deg, #ff7b6b 0%, #dc2626 100%)',
    tileBorder: '#991b1b',
    tileText: '#fff5f5',
    badgeBg: 'rgba(55, 7, 7, 0.36)',
    badgeText: '#fee2e2',
    codexAccent: '#ef4444',
  },
  {
    value: 128,
    name: '竹林熊猫',
    shortName: '竹林熊猫',
    milestoneCoins: 10,
    tileBg: 'linear-gradient(155deg, #6ee7b7 0%, #059669 100%)',
    tileBorder: '#065f46',
    tileText: '#ecfdf5',
    badgeBg: 'rgba(2, 44, 34, 0.4)',
    badgeText: '#d1fae5',
    codexAccent: '#10b981',
  },
  {
    value: 256,
    name: '极光雪狼',
    shortName: '极光雪狼',
    milestoneCoins: 15,
    tileBg: 'linear-gradient(155deg, #67e8f9 0%, #0284c7 100%)',
    tileBorder: '#075985',
    tileText: '#f0f9ff',
    badgeBg: 'rgba(7, 36, 62, 0.42)',
    badgeText: '#e0f2fe',
    codexAccent: '#0ea5e9',
  },
  {
    value: 512,
    name: '黄金狮王',
    shortName: '黄金狮王',
    milestoneCoins: 25,
    tileBg: 'linear-gradient(155deg, #fde047 0%, #d97706 100%)',
    tileBorder: '#92400e',
    tileText: '#3b1903',
    badgeBg: 'rgba(78, 34, 4, 0.25)',
    badgeText: '#451a03',
    codexAccent: '#eab308',
  },
  {
    value: 1024,
    name: '星辰幼龙',
    shortName: '星辰幼龙',
    milestoneCoins: 45,
    tileBg: 'linear-gradient(155deg, #c084fc 0%, #6d28d9 100%)',
    tileBorder: '#4c1d95',
    tileText: '#faf5ff',
    badgeBg: 'rgba(30, 9, 66, 0.44)',
    badgeText: '#f3e8ff',
    codexAccent: '#a855f7',
  },
  {
    value: 2048,
    name: '星穹九尾狐',
    shortName: '星穹九尾狐',
    milestoneCoins: 100,
    tileBg: 'linear-gradient(145deg, #fef08a 0%, #f472b6 50%, #7c3aed 100%)',
    tileBorder: '#fde047',
    tileText: '#ffffff',
    badgeBg: 'rgba(32, 10, 56, 0.5)',
    badgeText: '#fef08a',
    codexAccent: '#f472b6',
  },
] as const;

const ENDLESS_CROWN_TIER: FurryTierMeta = {
  value: 4096,
  name: '万兽之王',
  shortName: '万兽之王',
  tileBg: 'linear-gradient(145deg, #fef08a 0%, #fb923c 45%, #be123c 100%)',
  tileBorder: '#fef08a',
  tileText: '#ffffff',
  badgeBg: 'rgba(42, 6, 18, 0.54)',
  badgeText: '#fef08a',
  codexAccent: '#fbbf24',
};

/** Handcrafted 16x16 integer-grid pixel sprites for all 12 Furry 2048 evolution tiers */
function Furry2048PixelSprite({ value, className }: { value: number; className: string }) {
  const renderArt = () => {
    switch (value) {
      case 2: // 仓鼠团子
        return (
          <>
            <rect x="2" y="3" width="4" height="4" fill="#2a170b" />
            <rect x="10" y="3" width="4" height="4" fill="#2a170b" />
            <rect x="3" y="4" width="2" height="2" fill="#fda4af" />
            <rect x="11" y="4" width="2" height="2" fill="#fda4af" />
            <rect x="2" y="5" width="12" height="9" fill="#2a170b" />
            <rect x="3" y="6" width="10" height="7" fill="#f59e0b" />
            <rect x="4" y="9" width="8" height="4" fill="#fffbeb" />
            <rect x="5" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="9" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="4" y="10" width="2" height="1" fill="#fb7185" />
            <rect x="10" y="10" width="2" height="1" fill="#fb7185" />
          </>
        );
      case 4: // 温泉小鸭
        return (
          <>
            <rect x="5" y="2" width="6" height="2" fill="#ffffff" />
            <rect x="4" y="4" width="8" height="9" fill="#2a170b" />
            <rect x="3" y="6" width="10" height="6" fill="#2a170b" />
            <rect x="5" y="5" width="6" height="7" fill="#facc15" />
            <rect x="4" y="7" width="8" height="4" fill="#fde047" />
            <rect x="5" y="7" width="2" height="2" fill="#2a170b" />
            <rect x="9" y="7" width="2" height="2" fill="#2a170b" />
            <rect x="6" y="9" width="4" height="2" fill="#f97316" />
          </>
        );
      case 8: // 橘猫学徒
        return (
          <>
            <rect x="2" y="2" width="3" height="4" fill="#2a170b" />
            <rect x="11" y="2" width="3" height="4" fill="#2a170b" />
            <rect x="3" y="3" width="1" height="2" fill="#fda4af" />
            <rect x="12" y="3" width="1" height="2" fill="#fda4af" />
            <rect x="2" y="5" width="12" height="9" fill="#2a170b" />
            <rect x="3" y="6" width="10" height="7" fill="#fb923c" />
            <rect x="7" y="6" width="2" height="2" fill="#c2410c" />
            <rect x="4" y="8" width="2" height="2" fill="#15803d" />
            <rect x="10" y="8" width="2" height="2" fill="#15803d" />
            <rect x="7" y="10" width="2" height="1" fill="#fb7185" />
          </>
        );
      case 16: // 月兔甜心
        return (
          <>
            <rect x="4" y="1" width="3" height="6" fill="#2a170b" />
            <rect x="9" y="1" width="3" height="6" fill="#2a170b" />
            <rect x="5" y="2" width="1" height="4" fill="#f9a8d4" />
            <rect x="10" y="2" width="1" height="4" fill="#f9a8d4" />
            <rect x="3" y="6" width="10" height="8" fill="#2a170b" />
            <rect x="4" y="7" width="8" height="6" fill="#fff1f2" />
            <rect x="5" y="9" width="2" height="2" fill="#be185d" />
            <rect x="9" y="9" width="2" height="2" fill="#be185d" />
            <rect x="7" y="11" width="2" height="1" fill="#f472b6" />
          </>
        );
      case 32: // 柯基教官
        return (
          <>
            <rect x="2" y="1" width="4" height="5" fill="#2a170b" />
            <rect x="10" y="1" width="4" height="5" fill="#2a170b" />
            <rect x="3" y="2" width="2" height="3" fill="#f59e0b" />
            <rect x="11" y="2" width="2" height="3" fill="#f59e0b" />
            <rect x="2" y="5" width="12" height="9" fill="#2a170b" />
            <rect x="3" y="6" width="10" height="7" fill="#f59e0b" />
            <rect x="6" y="6" width="4" height="7" fill="#fffbeb" />
            <rect x="4" y="10" width="8" height="3" fill="#fffbeb" />
            <rect x="5" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="9" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="7" y="10" width="2" height="1" fill="#2a170b" />
          </>
        );
      case 64: // 东东赤狐
        return (
          <>
            <rect x="2" y="2" width="4" height="5" fill="#2a170b" />
            <rect x="10" y="2" width="4" height="5" fill="#2a170b" />
            <rect x="3" y="3" width="2" height="3" fill="#fb923c" />
            <rect x="11" y="3" width="2" height="3" fill="#fb923c" />
            <rect x="2" y="6" width="12" height="8" fill="#2a170b" />
            <rect x="3" y="6" width="10" height="5" fill="#ea580c" />
            <rect x="4" y="10" width="8" height="3" fill="#fff7ed" />
            <rect x="5" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="9" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="7" y="11" width="2" height="1" fill="#2a170b" />
          </>
        );
      case 128: // 竹林熊猫
        return (
          <>
            <rect x="2" y="2" width="4" height="4" fill="#0f172a" />
            <rect x="10" y="2" width="4" height="4" fill="#0f172a" />
            <rect x="2" y="5" width="12" height="9" fill="#0f172a" />
            <rect x="3" y="6" width="10" height="7" fill="#f8fafc" />
            <rect x="4" y="8" width="3" height="3" fill="#0f172a" />
            <rect x="9" y="8" width="3" height="3" fill="#0f172a" />
            <rect x="5" y="9" width="1" height="1" fill="#ffffff" />
            <rect x="10" y="9" width="1" height="1" fill="#ffffff" />
            <rect x="7" y="11" width="2" height="1" fill="#0f172a" />
          </>
        );
      case 256: // 极光雪狼
        return (
          <>
            <rect x="2" y="1" width="4" height="5" fill="#0f172a" />
            <rect x="10" y="1" width="4" height="5" fill="#0f172a" />
            <rect x="3" y="2" width="2" height="3" fill="#bae6fd" />
            <rect x="11" y="2" width="2" height="3" fill="#bae6fd" />
            <rect x="2" y="5" width="12" height="9" fill="#0f172a" />
            <rect x="3" y="6" width="10" height="7" fill="#38bdf8" />
            <rect x="4" y="9" width="8" height="4" fill="#f0f9ff" />
            <rect x="5" y="7" width="2" height="2" fill="#fef08a" />
            <rect x="9" y="7" width="2" height="2" fill="#fef08a" />
            <rect x="7" y="10" width="2" height="2" fill="#0f172a" />
          </>
        );
      case 512: // 黄金狮王
        return (
          <>
            <rect x="1" y="2" width="14" height="12" fill="#78350f" />
            <rect x="2" y="3" width="12" height="10" fill="#b45309" />
            <rect x="4" y="5" width="8" height="7" fill="#fde047" />
            <rect x="5" y="7" width="2" height="2" fill="#2a170b" />
            <rect x="9" y="7" width="2" height="2" fill="#2a170b" />
            <rect x="7" y="9" width="2" height="2" fill="#78350f" />
            <rect x="6" y="1" width="4" height="2" fill="#fef08a" />
          </>
        );
      case 1024: // 星辰幼龙
        return (
          <>
            <rect x="2" y="2" width="3" height="3" fill="#fde047" />
            <rect x="11" y="2" width="3" height="3" fill="#fde047" />
            <rect x="3" y="4" width="10" height="10" fill="#2e1065" />
            <rect x="4" y="5" width="8" height="8" fill="#a855f7" />
            <rect x="5" y="7" width="2" height="2" fill="#fef08a" />
            <rect x="9" y="7" width="2" height="2" fill="#fef08a" />
            <rect x="6" y="10" width="4" height="2" fill="#e9d5ff" />
            <rect x="7" y="2" width="2" height="3" fill="#fde047" />
          </>
        );
      case 2048: // 星穹九尾狐
        return (
          <>
            <rect x="1" y="5" width="3" height="6" fill="#fef08a" />
            <rect x="12" y="5" width="3" height="6" fill="#fef08a" />
            <rect x="3" y="1" width="3" height="5" fill="#4c1d95" />
            <rect x="10" y="1" width="3" height="5" fill="#4c1d95" />
            <rect x="4" y="2" width="1" height="3" fill="#f9a8d4" />
            <rect x="11" y="2" width="1" height="3" fill="#f9a8d4" />
            <rect x="3" y="5" width="10" height="9" fill="#4c1d95" />
            <rect x="4" y="6" width="8" height="7" fill="#ffffff" />
            <rect x="5" y="8" width="2" height="2" fill="#7c3aed" />
            <rect x="9" y="8" width="2" height="2" fill="#7c3aed" />
            <rect x="7" y="5" width="2" height="2" fill="#fde047" />
            <rect x="7" y="11" width="2" height="1" fill="#ec4899" />
          </>
        );
      default: // 4096+ 万兽之王
        return (
          <>
            <rect x="2" y="4" width="12" height="9" fill="#2a170b" />
            <rect x="2" y="2" width="3" height="4" fill="#2a170b" />
            <rect x="6" y="1" width="4" height="5" fill="#2a170b" />
            <rect x="11" y="2" width="3" height="4" fill="#2a170b" />
            <rect x="3" y="3" width="10" height="9" fill="#facc15" />
            <rect x="7" y="2" width="2" height="3" fill="#fef08a" />
            <rect x="4" y="7" width="2" height="2" fill="#ef4444" />
            <rect x="7" y="6" width="2" height="3" fill="#38bdf8" />
            <rect x="10" y="7" width="2" height="2" fill="#a855f7" />
            <rect x="3" y="10" width="10" height="2" fill="#b45309" />
          </>
        );
    }
  };
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pointer-events-none shrink-0 ${className}`}
    >
      {renderArt()}
    </svg>
  );
}

const TIER_MAP = new Map<number, FurryTierMeta>(FURRY_TIERS.map((t) => [t.value, t]));

const MILESTONE_REWARDS: Readonly<Record<number, number>> = {
  128: 10,
  256: 15,
  512: 25,
  1024: 45,
  2048: 100,
};

function getTierMeta(value: number): FurryTierMeta {
  const exact = TIER_MAP.get(value);
  if (exact) return exact;
  if (value >= 4096) {
    return {
      ...ENDLESS_CROWN_TIER,
      value,
    };
  }
  return FURRY_TIERS[0];
}

function loadSaveData(): Furry2048SaveData {
  const fallback: Furry2048SaveData = {
    bestScore: 0,
    highestTile: 2,
    discoveredTiers: [2],
    gamesPlayed: 0,
    wins2048: 0,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const obj = parsed as Record<string, unknown>;
    const bestScore =
      typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore)
        ? Math.max(0, Math.floor(obj.bestScore))
        : 0;
    const highestTile =
      typeof obj.highestTile === 'number' && Number.isFinite(obj.highestTile)
        ? Math.max(2, Math.floor(obj.highestTile))
        : 2;
    const gamesPlayed =
      typeof obj.gamesPlayed === 'number' && Number.isFinite(obj.gamesPlayed)
        ? Math.max(0, Math.floor(obj.gamesPlayed))
        : 0;
    const wins2048 =
      typeof obj.wins2048 === 'number' && Number.isFinite(obj.wins2048)
        ? Math.max(0, Math.floor(obj.wins2048))
        : 0;
    const rawTiers = Array.isArray(obj.discoveredTiers) ? obj.discoveredTiers : [2];
    const discoveredSet = new Set<number>([2]);
    for (const v of rawTiers) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 2) {
        discoveredSet.add(Math.floor(v));
      }
    }
    if (highestTile >= 2) {
      discoveredSet.add(highestTile);
    }
    return {
      bestScore,
      highestTile,
      discoveredTiers: Array.from(discoveredSet).sort((a, b) => a - b),
      gamesPlayed,
      wins2048,
    };
  } catch {
    return fallback;
  }
}

function persistSaveData(data: Furry2048SaveData): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {}
    }
    return true;
  } catch {
    // Ignore quota/private-mode errors gracefully
    return false;
  }
}

function buildGridFromTiles(tiles: readonly TileItem[]): (TileItem | null)[][] {
  const grid: (TileItem | null)[][] = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null)
  );
  for (const tile of tiles) {
    if (tile.row >= 0 && tile.row < GRID_SIZE && tile.col >= 0 && tile.col < GRID_SIZE) {
      grid[tile.row][tile.col] = tile;
    }
  }
  return grid;
}

function findEmptyCells(tiles: readonly TileItem[]): Array<{ row: number; col: number }> {
  const occupied = new Set<string>();
  for (const t of tiles) {
    occupied.add(`${t.row},${t.col}`);
  }
  const empty: Array<{ row: number; col: number }> = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!occupied.has(`${r},${c}`)) {
        empty.push({ row: r, col: c });
      }
    }
  }
  return empty;
}

function hasAnyMoves(tiles: readonly TileItem[]): boolean {
  if (tiles.length < GRID_SIZE * GRID_SIZE) return true;
  const grid = buildGridFromTiles(tiles);
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const val = grid[r][c]?.value;
      if (val == null) return true;
      if (c + 1 < GRID_SIZE && grid[r][c + 1]?.value === val) return true;
      if (r + 1 < GRID_SIZE && grid[r + 1][c]?.value === val) return true;
    }
  }
  return false;
}

function cloneTilesForUndo(tiles: readonly TileItem[]): TileItem[] {
  return tiles.map((t) => ({
    ...t,
    isNew: false,
    isMerged: false,
  }));
}

interface SlideResult {
  moved: boolean;
  tiles: TileItem[];
  scoreGain: number;
  mergedValues: number[];
}

function executeSlide(
  currentTiles: readonly TileItem[],
  direction: Direction,
  allocId: () => number
): SlideResult {
  const grid = buildGridFromTiles(currentTiles);
  const nextTiles: TileItem[] = [];
  let moved = false;
  let scoreGain = 0;
  const mergedValues: number[] = [];

  for (let lineIdx = 0; lineIdx < GRID_SIZE; lineIdx++) {
    // Extract tiles along this row/column in traversal order (closest to target edge first)
    const line: TileItem[] = [];
    for (let step = 0; step < GRID_SIZE; step++) {
      const r =
        direction === 'up'
          ? step
          : direction === 'down'
            ? GRID_SIZE - 1 - step
            : lineIdx;
      const c =
        direction === 'left'
          ? step
          : direction === 'right'
            ? GRID_SIZE - 1 - step
            : lineIdx;
      const tile = grid[r][c];
      if (tile) line.push(tile);
    }

    let writeIdx = 0;
    let i = 0;
    while (i < line.length) {
      const targetRow =
        direction === 'up'
          ? writeIdx
          : direction === 'down'
            ? GRID_SIZE - 1 - writeIdx
            : lineIdx;
      const targetCol =
        direction === 'left'
          ? writeIdx
          : direction === 'right'
            ? GRID_SIZE - 1 - writeIdx
            : lineIdx;

      const current = line[i];
      const next = i + 1 < line.length ? line[i + 1] : null;

      if (next && current.value === next.value) {
        const mergedVal = current.value * 2;
        scoreGain += mergedVal;
        mergedValues.push(mergedVal);
        moved = true;
        nextTiles.push({
          id: allocId(),
          value: mergedVal,
          row: targetRow,
          col: targetCol,
          isNew: false,
          isMerged: true,
        });
        i += 2;
      } else {
        if (current.row !== targetRow || current.col !== targetCol) {
          moved = true;
        }
        nextTiles.push({
          id: current.id,
          value: current.value,
          row: targetRow,
          col: targetCol,
          isNew: false,
          isMerged: false,
        });
        i += 1;
      }
      writeIdx += 1;
    }
  }

  return {
    moved,
    tiles: nextTiles,
    scoreGain,
    mergedValues,
  };
}

export function Furry2048Modal({ open, character, onClose }: Furry2048ModalProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const nextTileIdRef = useRef<number>(1);
  const nextToastIdRef = useRef<number>(1);
  const pointerStartRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);

  const allocTileId = useCallback(() => {
    const id = nextTileIdRef.current;
    nextTileIdRef.current += 1;
    return id;
  }, []);

  const createInitialTiles = useCallback((): TileItem[] => {
    const tiles: TileItem[] = [];
    for (let i = 0; i < 2; i++) {
      const empty = findEmptyCells(tiles);
      if (empty.length === 0) break;
      const spot = empty[Math.floor(Math.random() * empty.length)];
      const value = Math.random() < 0.9 ? 2 : 4;
      tiles.push({
        id: allocTileId(),
        value,
        row: spot.row,
        col: spot.col,
        isNew: true,
        isMerged: false,
      });
    }
    return tiles;
  }, [allocTileId]);

  const [saveData, setSaveData] = useState<Furry2048SaveData>(() => loadSaveData());
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [tiles, setTiles] = useState<TileItem[]>(() => createInitialTiles());
  const [score, setScore] = useState<number>(0);
  const [moves, setMoves] = useState<number>(0);
  const [highestTileInRun, setHighestTileInRun] = useState<number>(() =>
    tiles.reduce((m, t) => Math.max(m, t.value), 2)
  );
  const [history, setHistory] = useState<UndoSnapshot[]>([]);
  const [undosLeft, setUndosLeft] = useState<number>(MAX_UNDOS);
  const [claimedMilestones, setClaimedMilestones] = useState<number[]>([]);
  const [runCoinsEarned, setRunCoinsEarned] = useState<number>(0);
  const [gameOver, setGameOver] = useState<boolean>(false);
  const [gameOverPerfCoins, setGameOverPerfCoins] = useState<number>(0);
  const [gameOverCoinsAwarded, setGameOverCoinsAwarded] = useState<number>(0);
  const [gameOverStorageFailed, setGameOverStorageFailed] = useState<boolean>(false);
  const [showVictoryOverlay, setShowVictoryOverlay] = useState<boolean>(false);
  const [reached2048InRun, setReached2048InRun] = useState<boolean>(false);
  const [reached4096InRun, setReached4096InRun] = useState<boolean>(false);
  const [boardShake, setBoardShake] = useState<boolean>(false);
  const [lastScoreGain, setLastScoreGain] = useState<{ id: number; amount: number } | null>(null);
  const [toasts, setToasts] = useState<RewardToast[]>([]);

  // Refs for stable event-handler access without stale closures
  const stateRef = useRef({
    tiles,
    score,
    moves,
    highestTileInRun,
    history,
    undosLeft,
    claimedMilestones,
    gameOver,
    gameOverCoinsAwarded,
    showVictoryOverlay,
    reached2048InRun,
    reached4096InRun,
    saveData,
  });

  stateRef.current = {
    tiles,
    score,
    moves,
    highestTileInRun,
    history,
    undosLeft,
    claimedMilestones,
    gameOver,
    gameOverCoinsAwarded,
    showVictoryOverlay,
    reached2048InRun,
    reached4096InRun,
    saveData,
  };

  const timersRef = useRef<Set<number>>(new Set());

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const pushToast = useCallback(
    (icon: PixelUiIconName, title: string, coins: number, accent: RewardToast['accent'] = 'gold') => {
      const id = nextToastIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, icon, title, coins, accent }]);
      scheduleTimer(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3000);
    },
    [scheduleTimer]
  );

  // Sync unified town wallet and initial discovered tiles whenever modal opens; clear timers on close/unmount
  useEffect(() => {
    backdropDownRef.current = false;
    pointerStartRef.current = null;
    if (!open) {
      clearAllTimers();
      setBoardShake(false);
      return;
    }
    const clearPointerStart = () => {
      pointerStartRef.current = null;
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === STORAGE_KEY) {
        const syncedSave = loadSaveData();
        stateRef.current = {
          ...stateRef.current,
          saveData: syncedSave,
        };
        setSaveData(syncedSave);
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        setHoneyCoins(getTownHoneyCoins());
      }
    };
    window.addEventListener('blur', clearPointerStart);
    document.addEventListener('visibilitychange', clearPointerStart);
    window.addEventListener('storage', onStorage);
    setHoneyCoins(getTownHoneyCoins());
    const freshSave = loadSaveData();
    const initialVals = stateRef.current.tiles.map((t) => t.value);
    const mergedDiscovered = Array.from(new Set([...freshSave.discoveredTiers, ...initialVals])).sort(
      (a, b) => a - b
    );
    const maxVal = Math.max(freshSave.highestTile, ...initialVals, 2);
    if (mergedDiscovered.length !== freshSave.discoveredTiers.length || maxVal !== freshSave.highestTile) {
      const updated: Furry2048SaveData = {
        ...freshSave,
        highestTile: maxVal,
        discoveredTiers: mergedDiscovered,
      };
      if (persistSaveData(updated)) {
        stateRef.current = {
          ...stateRef.current,
          saveData: updated,
        };
        setSaveData(updated);
      } else {
        stateRef.current = {
          ...stateRef.current,
          saveData: freshSave,
        };
        setSaveData(freshSave);
        pushToast('warning', '存储空间不足，图鉴记录未能保存', 0, 'rose');
      }
    } else {
      stateRef.current = {
        ...stateRef.current,
        saveData: freshSave,
      };
      setSaveData(freshSave);
    }
    return () => {
      window.removeEventListener('blur', clearPointerStart);
      document.removeEventListener('visibilitychange', clearPointerStart);
      window.removeEventListener('storage', onStorage);
      pointerStartRef.current = null;
      clearAllTimers();
    };
  }, [open, clearAllTimers, pushToast]);

  // Reload fresh slot save + wallet and reset board whenever the active save slot changes
  useEffect(() => {
    const onSaveSlotChanged = () => {
      pointerStartRef.current = null;
      clearAllTimers();
      setToasts([]);
      setBoardShake(false);
      const slotSave = loadSaveData();
      const freshTiles = createInitialTiles();
      const maxInit = freshTiles.reduce((m, t) => Math.max(m, t.value), 2);
      stateRef.current = {
        ...stateRef.current,
        tiles: freshTiles,
        score: 0,
        moves: 0,
        highestTileInRun: maxInit,
        history: [],
        undosLeft: MAX_UNDOS,
        claimedMilestones: [],
        gameOver: false,
        gameOverCoinsAwarded: 0,
        showVictoryOverlay: false,
        reached2048InRun: false,
        reached4096InRun: false,
        saveData: slotSave,
      };
      setHoneyCoins(getTownHoneyCoins());
      setSaveData(slotSave);
      setTiles(freshTiles);
      setScore(0);
      setMoves(0);
      setHighestTileInRun(maxInit);
      setHistory([]);
      setUndosLeft(MAX_UNDOS);
      setClaimedMilestones([]);
      setRunCoinsEarned(0);
      setGameOver(false);
      setGameOverPerfCoins(0);
      setGameOverCoinsAwarded(0);
      setGameOverStorageFailed(false);
      setShowVictoryOverlay(false);
      setReached2048InRun(false);
      setReached4096InRun(false);
      setLastScoreGain(null);
    };

    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [clearAllTimers, createInitialTiles]);

  const handleRestart = useCallback(() => {
    pointerStartRef.current = null;
    clearAllTimers();
    setToasts([]);
    setBoardShake(false);
    soundEngine.playClick();
    const freshTiles = createInitialTiles();
    const maxInit = freshTiles.reduce((m, t) => Math.max(m, t.value), 2);
    const prevSave = loadSaveData();
    const nextDiscovered = Array.from(
      new Set([...prevSave.discoveredTiers, ...freshTiles.map((t) => t.value)])
    ).sort((a, b) => a - b);
    const nextSave: Furry2048SaveData = {
      ...prevSave,
      highestTile: Math.max(prevSave.highestTile, maxInit),
      discoveredTiers: nextDiscovered,
      gamesPlayed: prevSave.gamesPlayed + 1,
    };
    const savedOk = persistSaveData(nextSave);
    const effectiveSave = savedOk ? nextSave : prevSave;

    // Synchronously update stateRef so a same-tick key press never reads stale pre-restart state
    stateRef.current = {
      ...stateRef.current,
      tiles: freshTiles,
      score: 0,
      moves: 0,
      highestTileInRun: maxInit,
      history: [],
      undosLeft: MAX_UNDOS,
      claimedMilestones: [],
      gameOver: false,
      gameOverCoinsAwarded: 0,
      showVictoryOverlay: false,
      reached2048InRun: false,
      reached4096InRun: false,
      saveData: effectiveSave,
    };

    setTiles(freshTiles);
    setScore(0);
    setMoves(0);
    setHighestTileInRun(maxInit);
    setHistory([]);
    setUndosLeft(MAX_UNDOS);
    setClaimedMilestones([]);
    setRunCoinsEarned(0);
    setGameOver(false);
    setGameOverPerfCoins(0);
    setGameOverCoinsAwarded(0);
    setGameOverStorageFailed(false);
    setShowVictoryOverlay(false);
    setReached2048InRun(false);
    setReached4096InRun(false);
    setLastScoreGain(null);
    setSaveData(effectiveSave);
    if (!savedOk) {
      pushToast('warning', '存储空间不足，游玩次数未能保存', 0, 'rose');
    }
  }, [clearAllTimers, createInitialTiles, pushToast]);

  const handleUndo = useCallback(() => {
    const cur = stateRef.current;
    if (cur.undosLeft <= 0 || cur.history.length === 0) return;
    soundEngine.playLampSwitch(false);
    const previous = cur.history[cur.history.length - 1];
    const restoredTiles = cloneTilesForUndo(previous.tiles);
    const nextHistory = cur.history.slice(0, -1);
    const nextUndosLeft = Math.max(0, cur.undosLeft - 1);
    stateRef.current = {
      ...cur,
      tiles: restoredTiles,
      score: previous.score,
      moves: previous.moves,
      highestTileInRun: previous.highestTileInRun,
      history: nextHistory,
      undosLeft: nextUndosLeft,
      gameOver: false,
      showVictoryOverlay: false,
    };
    setTiles(restoredTiles);
    setScore(previous.score);
    setMoves(previous.moves);
    setHighestTileInRun(previous.highestTileInRun);
    setHistory(nextHistory);
    setUndosLeft(nextUndosLeft);
    setGameOver(false);
    setGameOverStorageFailed(false);
    setShowVictoryOverlay(false);
  }, []);

  const handleMove = useCallback(
    (direction: Direction) => {
      const cur = stateRef.current;
      if (cur.gameOver || cur.showVictoryOverlay) return;

      const result = executeSlide(cur.tiles, direction, allocTileId);
      if (!result.moved) {
        setBoardShake(true);
        scheduleTimer(() => setBoardShake(false), 180);
        return;
      }

      // Save snapshot for Undo (keep up to 8 recent turns)
      const snapshot: UndoSnapshot = {
        tiles: cloneTilesForUndo(cur.tiles),
        score: cur.score,
        moves: cur.moves,
        highestTileInRun: cur.highestTileInRun,
      };
      const nextHistory = [...cur.history.slice(-7), snapshot];
      setHistory((prev) => [...prev.slice(-7), snapshot]);

      // Spawn 1 new tile in a random empty slot
      const nextTiles = [...result.tiles];
      const empty = findEmptyCells(nextTiles);
      let spawnedVal = 2;
      if (empty.length > 0) {
        const spot = empty[Math.floor(Math.random() * empty.length)];
        spawnedVal = Math.random() < 0.9 ? 2 : 4;
        nextTiles.push({
          id: allocTileId(),
          value: spawnedVal,
          row: spot.row,
          col: spot.col,
          isNew: true,
          isMerged: false,
        });
      }

      const nextScore = cur.score + result.scoreGain;
      const nextMoves = cur.moves + 1;
      const maxMerged = result.mergedValues.reduce((m, v) => Math.max(m, v), 0);
      const nextHighestInRun = Math.max(
        cur.highestTileInRun,
        maxMerged,
        spawnedVal
      );

      setTiles(nextTiles);
      setScore(nextScore);
      setMoves(nextMoves);
      setHighestTileInRun(nextHighestInRun);

      if (result.scoreGain > 0) {
        setLastScoreGain({ id: nextMoves, amount: result.scoreGain });
      }

      // Koi-fish micro-pixel merge bursts scaled by merged tile tier
      const mergedTiles = result.tiles.filter((t) => t.isMerged);
      if (mergedTiles.length > 0 && koiRef.current) {
        const boardRect = boardRef.current?.getBoundingClientRect() ?? null;
        for (const tile of mergedTiles) {
          const meta = getTierMeta(tile.value);
          const emitTierBurst = (
            color: string,
            opts: { count: number; speed: number; kind: 'starGlint' | 'crystalShard' | 'goldCoin'; withPaw?: boolean }
          ) => {
            if (boardRect) {
              const cx = boardRect.left + ((tile.col + 0.5) / GRID_SIZE) * boardRect.width;
              const cy = boardRect.top + ((tile.row + 0.5) / GRID_SIZE) * boardRect.height;
              koiRef.current?.burstAtClientPoint(cx, cy, color, opts);
            } else {
              const nx = 0.16 + ((tile.col + 0.5) / GRID_SIZE) * 0.44;
              const ny = 0.24 + ((tile.row + 0.5) / GRID_SIZE) * 0.56;
              koiRef.current?.burst(nx, ny, color, opts);
            }
          };

          if (tile.value <= 16) {
            emitTierBurst(tile.value === 16 ? '#f472b6' : '#f59e0b', {
              kind: 'starGlint',
              count: tile.value >= 8 ? 11 : 8,
              speed: 100,
            });
          } else if (tile.value <= 256) {
            emitTierBurst(meta.codexAccent, {
              kind: 'crystalShard',
              count: tile.value >= 128 ? 18 : 14,
              speed: tile.value >= 128 ? 145 : 125,
              withPaw: true,
            });
          } else {
            emitTierBurst('#facc15', {
              kind: 'goldCoin',
              count: 14,
              speed: 155,
              withPaw: true,
            });
            emitTierBurst(meta.codexAccent, {
              kind: 'crystalShard',
              count: 18,
              speed: 170,
              withPaw: true,
            });
          }
        }
      }

      // Milestone Honey Coin rewards (first time reaching each milestone in this run)
      const newlyClaimedMilestones: number[] = [];
      const uniqueMerged = Array.from(new Set(result.mergedValues)).sort((a, b) => a - b);

      for (const val of uniqueMerged) {
        const reward = MILESTONE_REWARDS[val];
        if (reward && !cur.claimedMilestones.includes(val)) {
          newlyClaimedMilestones.push(val);
        }
      }

      const nextClaimedMilestones =
        newlyClaimedMilestones.length > 0
          ? [...cur.claimedMilestones, ...newlyClaimedMilestones]
          : cur.claimedMilestones;
      const newlyWon2048 = !cur.reached2048InRun && uniqueMerged.includes(2048);
      const newlyWon4096 = !cur.reached4096InRun && uniqueMerged.some((v) => v >= 4096);
      const isNowGameOver = !hasAnyMoves(nextTiles);

      // Synchronously update stateRef BEFORE awarding coins so same-tick moves cannot double-pay
      stateRef.current = {
        ...cur,
        tiles: nextTiles,
        score: nextScore,
        moves: nextMoves,
        highestTileInRun: nextHighestInRun,
        history: nextHistory,
        claimedMilestones: nextClaimedMilestones,
        gameOver: isNowGameOver,
        gameOverCoinsAwarded: cur.gameOverCoinsAwarded,
        showVictoryOverlay: cur.showVictoryOverlay || newlyWon2048,
        reached2048InRun: cur.reached2048InRun || newlyWon2048,
        reached4096InRun: cur.reached4096InRun || newlyWon4096,
      };

      if (newlyClaimedMilestones.length > 0) {
        let actualMilestoneCoinsTotal = 0;
        let updatedBalance = getTownHoneyCoins();
        const paidMilestones: number[] = [];
        let milestoneCreditFailed = false;
        for (const val of newlyClaimedMilestones) {
          const reward = MILESTONE_REWARDS[val];
          if (!reward) continue;
          const credit = tryAddTownHoneyCoins(reward);
          updatedBalance = credit.coins;
          if (!credit.ok) {
            milestoneCreditFailed = true;
            continue;
          }
          if (credit.appliedDelta > 0) {
            paidMilestones.push(val);
            actualMilestoneCoinsTotal += credit.appliedDelta;
            const tier = getTierMeta(val);
            pushToast(
              val >= 2048 ? 'crown' : val >= 1024 ? 'star' : 'sparkle',
              `首次进化 · ${tier.name} (${val})`,
              credit.appliedDelta,
              val >= 1024 ? 'violet' : 'gold'
            );
          }
        }
        setHoneyCoins(updatedBalance);
        stateRef.current = {
          ...stateRef.current,
          claimedMilestones: [...cur.claimedMilestones, ...paidMilestones],
        };
        if (paidMilestones.length > 0) {
          setClaimedMilestones((prev) => [...prev, ...paidMilestones]);
          setRunCoinsEarned((prev) => prev + actualMilestoneCoinsTotal);
          soundEngine.playSecretUnlock();
        }
        if (milestoneCreditFailed) {
          soundEngine.playHurt();
          pushToast('warning', '存储空间不足，里程碑蜜罐币未入账', 0, 'rose');
        }
      } else if (result.mergedValues.length > 0) {
        if (maxMerged >= 128) {
          soundEngine.playHeal();
        } else {
          soundEngine.playJump();
        }
      } else {
        soundEngine.playLampSwitch(true);
      }

      // Victory 2048 & Endless 4096 celebrations
      if (newlyWon2048) {
        setReached2048InRun(true);
        setShowVictoryOverlay(true);
        koiRef.current?.victoryShower(0.5, 0.72, 34);
        koiRef.current?.victoryShower(0.28, 0.75, 22);
        koiRef.current?.victoryShower(0.72, 0.75, 22);
      }
      if (newlyWon4096) {
        setReached4096InRun(true);
        soundEngine.playSecretUnlock();
        pushToast('crown', '无尽巅峰 · 万兽之王诞生！', 0, 'violet');
        koiRef.current?.victoryShower(0.5, 0.72, 34);
      }

      // Persist best score & discovered tiers (reload fresh storage before merging to avoid cross-slot overwrite)
      const allSeenValues = [...result.mergedValues, spawnedVal];
      const freshSave = loadSaveData();
      const nextDiscoveredSet = new Set<number>(freshSave.discoveredTiers);
      for (const v of allSeenValues) {
        if (v >= 2) nextDiscoveredSet.add(v);
      }
      const nextSave: Furry2048SaveData = {
        bestScore: Math.max(freshSave.bestScore, nextScore),
        highestTile: Math.max(freshSave.highestTile, nextHighestInRun),
        discoveredTiers: Array.from(nextDiscoveredSet).sort((a, b) => a - b),
        gamesPlayed: freshSave.gamesPlayed,
        wins2048: freshSave.wins2048 + (newlyWon2048 ? 1 : 0),
      };
      const saveNeedsWrite =
        nextSave.bestScore !== freshSave.bestScore ||
        nextSave.highestTile !== freshSave.highestTile ||
        nextSave.discoveredTiers.length !== freshSave.discoveredTiers.length ||
        nextSave.wins2048 !== freshSave.wins2048;
      const savedBestOk = saveNeedsWrite ? persistSaveData(nextSave) : true;
      if (savedBestOk) {
        // New high-score milestone shower (only when best score actually persisted)
        if (
          !newlyWon2048 &&
          freshSave.bestScore > 0 &&
          cur.score <= freshSave.bestScore &&
          nextScore > freshSave.bestScore
        ) {
          koiRef.current?.victoryShower(0.5, 0.72, 34);
        }
        stateRef.current = {
          ...stateRef.current,
          saveData: nextSave,
        };
        setSaveData(nextSave);
      } else {
        stateRef.current = {
          ...stateRef.current,
          saveData: freshSave,
        };
        setSaveData(freshSave);
        pushToast('warning', '存储空间不足，最高分与图鉴未能保存', 0, 'rose');
      }

      // Check Game Over (incremental delta above already-awarded performance coins to reward Undo-rescued runs without farming)
      if (isNowGameOver) {
        setGameOver(true);
        const perfCoins = nextScore >= 400 ? Math.min(30, Math.floor(nextScore / 400)) : 0;
        const delta = Math.max(0, perfCoins - cur.gameOverCoinsAwarded);
        if (delta > 0) {
          const credit = tryAddTownHoneyCoins(delta);
          setHoneyCoins(credit.coins);
          if (!credit.ok) {
            setGameOverPerfCoins(0);
            setGameOverStorageFailed(true);
            soundEngine.playHurt();
            pushToast('warning', '存储空间不足，结算蜜罐币未入账', 0, 'rose');
          } else {
            setGameOverStorageFailed(false);
            const awardedPerfCoins = credit.appliedDelta;
            const nextAwardedTotal = cur.gameOverCoinsAwarded + awardedPerfCoins;
            stateRef.current = {
              ...stateRef.current,
              gameOverCoinsAwarded: nextAwardedTotal,
            };
            setGameOverCoinsAwarded(nextAwardedTotal);
            setGameOverPerfCoins(awardedPerfCoins);
            if (awardedPerfCoins > 0) {
              setRunCoinsEarned((prev) => prev + awardedPerfCoins);
              soundEngine.playHeal();
              pushToast('honey', '本局结算表现奖励', awardedPerfCoins, 'emerald');
            } else {
              soundEngine.playSleepChime();
            }
          }
        } else {
          setGameOverStorageFailed(false);
          setGameOverPerfCoins(0);
          soundEngine.playSleepChime();
        }
      }
    },
    [allocTileId, pushToast, scheduleTimer]
  );

  // Keyboard controls: Fullscreen-first ESC + WASD + Arrow keys
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const modalEl = modalRef.current;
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
        if (stateRef.current.showVictoryOverlay) {
          stateRef.current.showVictoryOverlay = false;
          setShowVictoryOverlay(false);
          return;
        }
        onCloseRef.current();
        return;
      }

      // Ignore if typing in an input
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

      const key = e.key.toLowerCase();
      if (
        key === 'arrowup' ||
        key === 'w' ||
        key === 'arrowdown' ||
        key === 's' ||
        key === 'arrowleft' ||
        key === 'a' ||
        key === 'arrowright' ||
        key === 'd'
      ) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        if (key === 'arrowup' || key === 'w') {
          handleMove('up');
        } else if (key === 'arrowdown' || key === 's') {
          handleMove('down');
        } else if (key === 'arrowleft' || key === 'a') {
          handleMove('left');
        } else {
          handleMove('right');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleMove]);

  const discoveredSet = useMemo(() => new Set<number>(saveData.discoveredTiers), [saveData.discoveredTiers]);
  const discoveredCoreCount = useMemo(
    () => FURRY_TIERS.filter((t) => discoveredSet.has(t.value)).length,
    [discoveredSet]
  );
  const discoveredProgressPct = Math.round((discoveredCoreCount / FURRY_TIERS.length) * 100);
  const hasEndlessKing = useMemo(
    () => saveData.discoveredTiers.some((v) => v >= 4096) || saveData.highestTile >= 4096,
    [saveData.discoveredTiers, saveData.highestTile]
  );

  const currentMaxTier = useMemo(() => getTierMeta(highestTileInRun), [highestTileInRun]);

  if (!open) return null;

  return (
    <div
      data-px-theme="arcade"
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
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <style>{`
        @keyframes f2048Spawn {
          0% { transform: scale(0.35); opacity: 0.25; }
          70% { transform: scale(1.07); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes f2048Merge {
          0% { transform: scale(0.84); }
          52% { transform: scale(1.14); }
          100% { transform: scale(1); }
        }
        @keyframes f2048Shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
        @keyframes f2048ToastIn {
          0% { transform: translateY(10px) scale(0.92); opacity: 0; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes f2048ScorePop {
          0% { transform: translateY(4px) scale(0.85); opacity: 0; }
          25% { transform: translateY(-2px) scale(1.05); opacity: 1; }
          100% { transform: translateY(-14px) scale(0.95); opacity: 0; }
        }
        .f2048-spawn {
          animation: f2048Spawn 165ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .f2048-merge {
          animation: f2048Merge 210ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .f2048-shake {
          animation: f2048Shake 180ms ease-in-out;
        }
        .f2048-toast {
          animation: f2048ToastIn 200ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .f2048-score-pop {
          animation: f2048ScorePop 750ms ease-out forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .f2048-spawn,
          .f2048-merge,
          .f2048-shake,
          .f2048-toast,
          .f2048-score-pop {
            animation: none !important;
          }
        }
        .f2048-board-stage {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .f2048-board-box {
          position: relative;
          width: min(100%, 360px, calc(94dvh - 148px));
          aspect-ratio: 1 / 1;
        }
        @media (max-height: 480px) and (max-width: 519px) {
          .f2048-board-box {
            width: min(100%, 304px, calc(100dvh - 168px));
          }
        }
        @media (max-height: 480px) and (min-width: 520px) and (max-width: 767px) {
          .f2048-board-box {
            width: min(100%, 360px, calc(100dvh - 142px));
          }
        }
        @media (min-width: 768px) {
          .f2048-board-stage {
            container-type: size;
            flex: 1 1 0%;
            flex-shrink: 1;
            min-height: 160px;
            overflow: hidden;
          }
          .f2048-board-box {
            max-width: none;
            width: min(100cqw, 100cqh, 440px);
            height: min(100cqw, 100cqh, 440px);
          }
          .px-modal[data-px-fullscreen='true'] .f2048-board-box {
            width: min(100cqw, 100cqh, 560px);
            height: min(100cqw, 100cqh, 560px);
          }
        }
        @media (min-width: 1024px) {
          .f2048-board-stage {
            min-height: 240px;
          }
        }
      `}</style>

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="福瑞萌宠 2048 进化合成"
        className="px-modal w-full max-w-4xl h-[min(94dvh,720px)] [@media(max-height:480px)]:h-full max-h-full text-amber-50"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Floating Milestone / Coin Reward Toasts */}
        {toasts.length > 0 && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 w-full max-w-sm px-3">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                role={toast.accent === 'rose' ? 'alert' : 'status'}
                aria-live={toast.accent === 'rose' ? 'assertive' : 'polite'}
                className={`f2048-toast flex items-center gap-2 border-2 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold shadow-[4px_4px_0_0_#070412] ${
                  toast.accent === 'rose'
                    ? 'border-rose-300 bg-rose-950 text-rose-100'
                    : toast.accent === 'violet'
                      ? 'border-fuchsia-300 bg-violet-950 text-amber-100'
                      : toast.accent === 'emerald'
                        ? 'border-emerald-300 bg-emerald-950 text-emerald-100'
                        : 'border-amber-300 bg-[#2b1538] text-amber-100'
                }`}
              >
                <PixelUiIcon name={toast.icon} size={15} />
                <span className="truncate">{toast.title}</span>
                {toast.coins > 0 && (
                  <span className="inline-flex items-center gap-0.5 shrink-0 border border-amber-300/70 bg-amber-950 px-2 py-0.5 text-amber-200">
                    <span>+{toast.coins}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Top Header Bar */}
        <div className="px-modal-head flex-nowrap items-center justify-between gap-1.5 px-2.5 sm:gap-2 sm:px-4 py-2 [@media(min-height:481px)_and_(max-height:500px)]:py-1 [@media(max-height:480px)]:py-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <PixelArcadeCartridgeIcon id="furry2048" size={24} className="!h-7 !w-7 shrink-0" />
            <div className="min-w-0 flex items-center gap-2 flex-nowrap">
              <h2 className="text-sm sm:text-base font-extrabold tracking-wide text-[var(--px-head-fg)] truncate whitespace-nowrap">
                福瑞萌宠 2048<span className="hidden min-[420px]:inline"> 进化合成</span>
              </h2>
              <span className="px-plate hidden sm:inline-flex shrink-0 whitespace-nowrap text-[11px] text-amber-200">
                <Sparkles className="w-3 h-3" /> 11 阶萌宠进化
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 whitespace-nowrap">
            <div
              className="px-plate py-1 text-xs sm:text-sm text-amber-200"
              title="小镇统一蜜罐币余额"
            >
              <PixelUiIcon name="honey" size={14} />
              <span>{honeyCoins}</span>
            </div>
            <div className="px-plate hidden sm:inline-flex py-1 text-xs text-violet-100">
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              <span>最高分 {saveData.bestScore}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              title="关闭 (ESC)"
              aria-label="关闭福瑞萌宠 2048"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden p-2.5 sm:p-3 [@media(max-height:500px)]:p-1.5">
          <div className="grid grid-cols-1 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:767px)]:grid-cols-[minmax(0,1fr)_212px] md:grid-cols-[minmax(0,1fr)_248px] lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_308px] gap-3 [@media(max-height:500px)]:gap-2 md:h-full md:min-h-0 items-start md:items-stretch">
          {/* Left Column: HUD + 4x4 Board + D-Pad */}
          <div className="min-w-0 w-full flex flex-col items-center gap-2 [@media(max-height:500px)]:gap-1 md:h-full md:min-h-0">
            {/* Compact HUD & Action Row */}
            <div className="w-full max-w-[440px] shrink-0 flex flex-wrap [@media(max-height:500px)]:flex-nowrap items-center justify-between gap-2 [@media(max-height:500px)]:gap-1">
              <div className="flex items-center gap-2 [@media(max-height:500px)]:gap-1 min-w-0">
                {/* Score Card */}
                <div className="relative border-2 border-[var(--px-ink)] bg-[var(--px-card-bg)] px-3 py-1.5 min-w-[84px] [@media(max-height:500px)]:px-1.5 [@media(max-height:500px)]:py-0.5 [@media(max-height:500px)]:min-w-[60px] shrink-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/85">
                    当前得分
                  </div>
                  <div className="text-base sm:text-lg [@media(max-height:500px)]:text-sm font-black leading-tight text-amber-100 tabular-nums">
                    {score}
                  </div>
                  {lastScoreGain && (
                    <span
                      key={lastScoreGain.id}
                      className="f2048-score-pop pointer-events-none absolute -top-1 right-2 text-xs font-black tabular-nums text-amber-300"
                    >
                      +{lastScoreGain.amount}
                    </span>
                  )}
                </div>

                {/* Current Max Furry & Run Coins */}
                <div className="border-2 border-[var(--px-ink)] bg-[var(--px-card-bg)] px-2.5 py-1.5 [@media(max-height:500px)]:px-1.5 [@media(max-height:500px)]:py-0.5 min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-bold text-violet-200/85">
                    <Flame className="w-3 h-3 text-amber-300 shrink-0" />
                    <span className="truncate tabular-nums">
                      <span className="[@media(max-height:500px)]:hidden">本局最高 · </span>
                      {moves}步
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 [@media(max-height:500px)]:gap-1 text-xs sm:text-sm [@media(max-height:500px)]:text-xs font-extrabold text-amber-100 truncate">
                    <PixelUiIcon
                      name={highestTileInRun >= 2048 ? 'crown' : highestTileInRun >= 128 ? 'star' : 'paw'}
                      size={14}
                    />
                    <span className="truncate">{currentMaxTier.shortName}</span>
                    {runCoinsEarned > 0 && (
                      <span className="inline-flex items-center gap-0.5 border border-amber-300/60 bg-amber-950 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-amber-200 shrink-0">
                        <span>+{runCoinsEarned}</span>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons: Undo (3x) & Restart */}
              <div className="flex items-center gap-1.5 [@media(max-height:500px)]:gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undosLeft <= 0 || history.length === 0}
                  className="px-btn px-2.5 py-2 text-xs [@media(max-height:500px)]:px-1.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:!min-h-[26px] [@media(max-height:500px)]:text-[11px] disabled:opacity-40 disabled:cursor-not-allowed"
                  title="悔棋（每局最多 3 次）"
                >
                  <Undo2 className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden [@media(min-width:420px)_and_(min-height:501px)]:inline [@media(min-width:640px)_and_(max-height:500px)]:inline">悔棋</span>
                  <span className="border border-[var(--px-ink)] bg-black/35 px-1 text-[10px] text-amber-200">
                    {undosLeft}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="px-btn px-btn-accent px-2.5 py-2 text-xs [@media(max-height:500px)]:px-1.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:!min-h-[26px] [@media(max-height:500px)]:text-[11px]"
                  title="重新开始一局"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重开</span>
                </button>
              </div>
            </div>

            {/* 4x4 Warm Stardew-meets-Neon Wooden Game Board */}
            <div className="f2048-board-stage">
            <div
              className={`f2048-board-box aspect-square p-2 sm:p-2.5 [@media(max-height:500px)]:p-1.5 border-[3px] border-[#8b5a2b] bg-gradient-to-br from-[#4d2f1a] via-[#3c2313] to-[#2d1810] select-none touch-none ${
                boardShake ? 'f2048-shake' : ''
              }`}
              style={{
                boxShadow:
                  'inset 0 0 0 2px rgba(251, 191, 36, 0.25), 5px 5px 0 0 rgba(8, 5, 4, 0.72)',
              }}
              onPointerDown={(e) => {
                if (showVictoryOverlay || gameOver) return;
                if (
                  (e.target as HTMLElement | null)?.closest(
                    'button, a, input, select, textarea, [role="button"]'
                  )
                ) {
                  return;
                }
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                if (pointerStartRef.current !== null) return;
                pointerStartRef.current = {
                  pointerId: e.pointerId,
                  x: e.clientX,
                  y: e.clientY,
                };
                try {
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                } catch {
                  // Ignore pointer capture errors on synthetic/unsupported pointers
                }
              }}
              onPointerUp={(e) => {
                const start = pointerStartRef.current;
                if (!start || e.pointerId !== start.pointerId) return;
                pointerStartRef.current = null;
                const dx = e.clientX - start.x;
                const dy = e.clientY - start.y;
                const threshold = e.pointerType === 'touch' ? 26 : 32;
                if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
                if (Math.abs(dx) > Math.abs(dy)) {
                  handleMove(dx > 0 ? 'right' : 'left');
                } else {
                  handleMove(dy > 0 ? 'down' : 'up');
                }
              }}
              onPointerCancel={(e) => {
                if (pointerStartRef.current?.pointerId === e.pointerId) {
                  pointerStartRef.current = null;
                }
              }}
              onLostPointerCapture={(e) => {
                if (pointerStartRef.current?.pointerId === e.pointerId) {
                  pointerStartRef.current = null;
                }
              }}
            >
              {/* Inner relative container for pixel-aligned background slots & animated tiles */}
              <div ref={boardRef} className="relative w-full h-full">
                {/* 16 Recessed Wooden Slots */}
                <div className="grid grid-cols-4 grid-rows-4 w-full h-full">
                  {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => (
                    <div key={idx} className="p-1 sm:p-1.5 [@media(max-height:480px)]:p-0.5">
                      <div
                        className="w-full h-full border-2 border-[#2a170b] bg-[#25150d]"
                        style={{
                          boxShadow: 'inset 0 2px 0 rgba(0, 0, 0, 0.55)',
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* Live Animated Tiles Layer */}
                <div className="absolute inset-0 pointer-events-none">
                  {tiles.map((tile) => {
                    const meta = getTierMeta(tile.value);
                    const isLegendary = tile.value >= 2048;
                    return (
                      <div
                        key={tile.id}
                        className="absolute top-0 left-0 w-1/4 h-1/4 p-1 sm:p-1.5 [@media(max-height:480px)]:p-0.5"
                        style={{
                          transform: `translate3d(${tile.col * 100}%, ${tile.row * 100}%, 0)`,
                          transition: 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)',
                          zIndex: tile.isMerged ? 12 : tile.isNew ? 8 : 10,
                        }}
                      >
                        <div
                          className={`relative w-full h-full flex flex-col items-center justify-between py-0.5 px-0.5 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:px-0 overflow-hidden ${
                            tile.isMerged ? 'f2048-merge' : tile.isNew ? 'f2048-spawn' : ''
                          }`}
                          style={{
                            background: meta.tileBg,
                            border: `2px solid ${meta.tileBorder}`,
                            color: meta.tileText,
                            boxShadow: isLegendary
                              ? 'inset 0 2px 0 rgba(255,255,255,0.5), 0 0 0 1px rgba(254, 240, 138, 0.85)'
                              : 'inset 0 2px 0 rgba(255,255,255,0.38), 2px 2px 0 rgba(24, 10, 4, 0.55)',
                          }}
                        >
                          {/* Top row: Value badge */}
                          <div className="w-full shrink-0 flex items-center justify-between px-0.5 leading-none">
                            <span
                              className="px-1 py-[1px] [@media(max-height:480px)]:px-0.5 [@media(max-height:480px)]:py-0 text-[10px] font-black tabular-nums leading-none"
                              style={{
                                backgroundColor: meta.badgeBg,
                                color: meta.badgeText,
                              }}
                            >
                              {tile.value}
                            </span>
                            {tile.value >= 128 && (
                              <span className="inline-flex items-center leading-none opacity-90">
                                <PixelUiIcon name={tile.value >= 2048 ? 'crown' : 'sparkle'} size={10} />
                              </span>
                            )}
                          </div>

                          {/* Center: Crisp Pixel Furry Sprite */}
                          <div className="min-h-0 flex-1 flex items-center justify-center select-none">
                            <Furry2048PixelSprite
                              value={meta.value}
                              className="h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:767px)]:h-3 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:767px)]:w-3"
                            />
                          </div>

                          {/* Bottom: Crisp Chinese Furry Tier Name */}
                          <div className="w-full shrink-0 pb-[1px] [@media(max-height:480px)]:pb-0 text-center text-[10px] font-extrabold leading-none tracking-tight truncate px-0.5">
                            {meta.name}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 2048 Victory Overlay (Continue to Endless 4096 or Restart) */}
                {showVictoryOverlay && (
                  <div className="absolute inset-0 z-20 bg-[#0e0c1d]/94 flex flex-col items-center justify-center text-center p-4">
                    <div className="mb-2 flex items-center justify-center gap-2">
                      <PixelUiIcon name="sparkle" size={22} />
                      <div className="flex h-12 w-12 items-center justify-center border-2 border-[#1c1018] bg-[#36200b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                        <PixelUiIcon name="crown" size={28} />
                      </div>
                      <PixelUiIcon name="sparkle" size={22} />
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-amber-200">
                      进化巅峰 · 星穹九尾狐！
                    </h3>
                    <p className="text-xs sm:text-sm text-amber-100/90 mt-1 max-w-xs">
                      恭喜合成 <span className="font-black text-amber-300">2048</span>！里程碑奖励{' '}
                      <span className="inline-flex items-center gap-0.5 align-middle font-black text-amber-300">
                        <span>+100</span>
                        <PixelUiIcon name="honey" size={13} />
                      </span>{' '}
                      已存入小镇钱包！
                    </p>
                    <p className="text-[11px] text-violet-200/85 mt-1">
                      还可继续无尽模式，挑战传说中的{' '}
                      <span className="inline-flex items-center gap-0.5 align-middle font-bold text-amber-300">
                        <span>4096</span>
                        <PixelUiIcon name="crown" size={12} />
                        <span>万兽之王</span>
                      </span>
                      ！
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setShowVictoryOverlay(false);
                        }}
                        className="px-btn px-btn-accent px-3.5 py-2 text-xs sm:text-sm"
                      >
                        <Crown className="w-4 h-4" />
                        <span>继续无尽模式</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleRestart}
                        className="px-btn px-3.5 py-2 text-xs sm:text-sm"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>开启新一局</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Game Over Overlay */}
                {gameOver && !showVictoryOverlay && (
                  <div className="absolute inset-0 z-20 bg-[#0e0c1d]/94 flex flex-col items-center justify-center text-center p-4">
                    <PixelArcadeCartridgeIcon id="furry2048" size={32} className="mb-2" />
                    <h3 className="text-lg sm:text-xl font-black text-amber-200">
                      棋盘已满 · 本局结算
                    </h3>
                    <div className="mt-2 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-amber-100">
                      <span className="px-plate px-2.5 py-1 text-amber-200">
                        得分 {score}
                      </span>
                      <span className="px-plate px-2.5 py-1 text-violet-200">
                        最高 {currentMaxTier.name}
                      </span>
                    </div>
                    <div
                      role={gameOverStorageFailed ? 'alert' : 'status'}
                      aria-live={gameOverStorageFailed ? 'assertive' : 'polite'}
                      className={`mt-2.5 border-2 px-3 py-1.5 text-xs font-bold ${
                        gameOverStorageFailed
                          ? 'border-rose-400/80 bg-rose-950/90 text-rose-100'
                          : 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200'
                      }`}
                    >
                      {gameOverStorageFailed ? (
                        <span className="inline-flex flex-wrap items-center justify-center gap-1">
                          <PixelUiIcon name="warning" size={13} />
                          <span>存档写入失败，本局结算蜜罐币未入账，请检查浏览器存储空间！</span>
                        </span>
                      ) : gameOverPerfCoins > 0 ? (
                        <span className="inline-flex flex-wrap items-center justify-center gap-1">
                          <PixelUiIcon name="firework" size={13} />
                          <span>表现结算奖励</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-300 font-black">
                            <span>+{gameOverPerfCoins}</span>
                            <PixelUiIcon name="honey" size={12} />
                          </span>
                          {runCoinsEarned > gameOverPerfCoins && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-100/90">
                              <span>（本局共获 +{runCoinsEarned}</span>
                              <PixelUiIcon name="honey" size={11} />
                              <span>）</span>
                            </span>
                          )}
                        </span>
                      ) : gameOverCoinsAwarded > 0 || runCoinsEarned > 0 ? (
                        <span className="inline-flex flex-wrap items-center justify-center gap-1">
                          <span>本局累计获得 +{runCoinsEarned}</span>
                          <PixelUiIcon name="honey" size={12} />
                          <span>蜜罐币</span>
                          {gameOverCoinsAwarded > 0 && runCoinsEarned > gameOverCoinsAwarded && (
                            <span className="text-emerald-100/85">
                              （含表现结算 +{gameOverCoinsAwarded}）
                            </span>
                          )}
                        </span>
                      ) : score >= 400 ? (
                        <span>本局表现已达结算线（{score} 分），再来一局冲刺更高进化阶位吧！</span>
                      ) : (
                        <span>达到 400 分即可解锁结算蜜罐币奖励，再来一局冲刺吧！</span>
                      )}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {undosLeft > 0 && history.length > 0 && (
                        <button
                          type="button"
                          onClick={handleUndo}
                          className="px-btn px-3.5 py-2 text-xs sm:text-sm"
                        >
                          <Undo2 className="w-4 h-4" />
                          <span>悔棋续命 ({undosLeft})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleRestart}
                        className="px-btn px-btn-accent px-4 py-2 text-xs sm:text-sm"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>再来一局</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            </div>

            {/* Sleek On-Screen Directional Pad (mobile/touch) + Controls Hint */}
            <div className="px-card w-full max-w-[440px] shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5">
              <div className="min-w-0 flex flex-wrap [@media(max-height:500px)]:flex-nowrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-snug text-[var(--px-muted)]">
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden font-bold text-amber-100 truncate">
                  WASD / 方向键 / 滑动
                </span>
                <span className="inline md:hidden [@media(pointer:coarse)]:inline font-bold text-amber-100 truncate">
                  滑动或点右侧方向键合并
                </span>
                <span className="inline-flex [@media(max-height:500px)]:hidden items-center gap-1 text-[10px] text-amber-300/85">
                  <span>400分起结算 +1~30</span>
                  <PixelUiIcon name="honey" size={11} />
                </span>
              </div>

              <div className="flex lg:hidden items-center gap-1.5 shrink-0 [@media(max-height:500px)]:gap-1">
                <button
                  type="button"
                  onClick={() => handleMove('left')}
                  className="px-btn h-9 w-9 p-0 [@media(max-height:500px)]:h-6 [@media(max-height:500px)]:w-6 [@media(max-height:500px)]:!min-h-[24px]"
                  aria-label="向左滑动"
                  title="向左 (A / ←)"
                >
                  <ArrowLeft className="w-4 h-4 [@media(max-height:500px)]:w-3.5 [@media(max-height:500px)]:h-3.5" />
                </button>
                <div className="flex flex-col gap-1 [@media(max-height:500px)]:flex-row">
                  <button
                    type="button"
                    onClick={() => handleMove('up')}
                    className="px-btn h-8 w-9 p-0 [@media(max-height:500px)]:h-6 [@media(max-height:500px)]:w-6 [@media(max-height:500px)]:!min-h-[24px]"
                    aria-label="向上滑动"
                    title="向上 (W / ↑)"
                  >
                    <ArrowUp className="w-4 h-4 [@media(max-height:500px)]:w-3.5 [@media(max-height:500px)]:h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove('down')}
                    className="px-btn h-8 w-9 p-0 [@media(max-height:500px)]:h-6 [@media(max-height:500px)]:w-6 [@media(max-height:500px)]:!min-h-[24px]"
                    aria-label="向下滑动"
                    title="向下 (S / ↓)"
                  >
                    <ArrowDown className="w-4 h-4 [@media(max-height:500px)]:w-3.5 [@media(max-height:500px)]:h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleMove('right')}
                  className="px-btn h-9 w-9 p-0 [@media(max-height:500px)]:h-6 [@media(max-height:500px)]:w-6 [@media(max-height:500px)]:!min-h-[24px]"
                  aria-label="向右滑动"
                  title="向右 (D / →)"
                >
                  <ArrowRight className="w-4 h-4 [@media(max-height:500px)]:w-3.5 [@media(max-height:500px)]:h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Evolution Codex & Progress Bar */}
          <div className="px-card min-w-0 w-full flex flex-col p-2.5 [@media(max-height:500px)]:p-1.5 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:767px)]:max-h-[calc(100dvh-60px)] md:h-full md:min-h-0">
            {/* Codex Header + Progress Bar */}
            <div className="shrink-0 mb-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-amber-100">
                  <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>进化图鉴进度</span>
                </div>
                <span className="px-plate !py-0.5 text-[11px] text-amber-200 tabular-nums">
                  {discoveredCoreCount} / {FURRY_TIERS.length} ({discoveredProgressPct}%)
                </span>
              </div>

              <div className="px-bar mt-1 h-2 w-full">
                <div
                  className="px-bar-fill bg-gradient-to-r from-amber-400 via-orange-400 to-amber-300 transition-all duration-300"
                  style={{ width: `${discoveredProgressPct}%` }}
                />
              </div>
            </div>

            {/* 11 Evolution Tiers List (compactly sized so 2048 row never clips at 1280×720) */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-0.5">
              {FURRY_TIERS.map((tier) => {
                const discovered = discoveredSet.has(tier.value);
                const isCurrentBest = highestTileInRun === tier.value;
                const milestoneClaimed = claimedMilestones.includes(tier.value);

                return (
                  <div
                    key={tier.value}
                    className={`flex items-center justify-between gap-2 border-2 px-2 py-1 transition-colors ${
                      discovered
                        ? isCurrentBest
                          ? 'border-amber-300 bg-amber-950/70'
                          : 'border-[var(--px-ink)] bg-[var(--px-bg-2)]'
                        : 'border-[#6b4628] bg-[#2a1b12]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-6 w-6 items-center justify-center border-2 shrink-0"
                        style={
                          discovered
                            ? {
                                background: tier.tileBg,
                                borderColor: tier.tileBorder,
                              }
                            : {
                                backgroundColor: '#1c110a',
                                borderColor: '#8b5a2b',
                              }
                        }
                      >
                        {discovered ? (
                          <Furry2048PixelSprite value={tier.value} className="h-4 w-4" />
                        ) : (
                          <PixelUiIcon name="lock" size={12} />
                        )}
                      </span>

                      <div className="min-w-0 leading-none">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-xs font-extrabold truncate ${
                              discovered ? 'text-amber-50' : 'text-amber-100/90'
                            }`}
                          >
                            {discovered ? tier.name : '未解锁萌宠'}
                          </span>
                          {isCurrentBest && (
                            <span className="border border-amber-300/80 bg-amber-950 px-1 py-0.5 text-[10px] font-black leading-none text-amber-200 shrink-0">
                              本局最高
                            </span>
                          )}
                        </div>
                        <div
                          className={`mt-0.5 text-[11px] font-bold tabular-nums leading-none ${
                            discovered ? 'text-amber-200/80' : 'text-amber-200/75'
                          }`}
                        >
                          进化等级 {tier.value}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {tier.milestoneCoins ? (
                        <span
                          className={`inline-flex items-center gap-0.5 border px-1.5 py-0.5 text-[11px] font-extrabold leading-none tabular-nums ${
                            milestoneClaimed
                              ? 'border-emerald-400 bg-emerald-950 text-emerald-200'
                              : 'border-amber-400/80 bg-amber-950 text-amber-200'
                          }`}
                          title={
                            milestoneClaimed
                              ? '本局已领取此里程碑奖励'
                              : `本局首次合成 ${tier.value} 奖励 +${tier.milestoneCoins} 蜜罐币`
                          }
                        >
                          {milestoneClaimed && <PixelUiIcon name="check" size={10} />}
                          <span>+{tier.milestoneCoins}</span>
                          <PixelUiIcon name="honey" size={11} />
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-bold ${
                            discovered ? 'text-emerald-300' : 'text-amber-200/75'
                          }`}
                        >
                          {discovered ? '已收录' : '未收录'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Endless 4096 Bonus Strip & Lifetime Stats */}
            <div className="shrink-0 mt-1.5 pt-1.5 border-t-2 border-[var(--px-ink)] flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 text-[10px] lg:text-[11px]">
              <div
                className={`flex items-center gap-1 border-2 px-1.5 py-0.5 min-w-0 ${
                  hasEndlessKing
                    ? 'border-amber-300 bg-amber-950 text-amber-100'
                    : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-amber-100/90'
                }`}
              >
                <PixelUiIcon name="crown" size={12} className="shrink-0" />
                <span className="font-bold whitespace-nowrap">
                  {hasEndlessKing ? '4096 万兽之王 · 已加冕' : '无尽彩蛋: 4096 万兽之王'}
                </span>
              </div>
              <span className="text-[10px] lg:text-[11px] font-bold text-amber-200/85 shrink-0 tabular-nums">
                2048通关 {saveData.wins2048}次
              </span>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
