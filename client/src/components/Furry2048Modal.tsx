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
import { SPECIES_OPTIONS, type CharacterConfig } from '../lib/character';
import { soundEngine } from '../lib/sound';
import { addTownHoneyCoins, getTownHoneyCoins } from '../lib/townEconomy';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export interface Furry2048ModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

type Direction = 'up' | 'down' | 'left' | 'right';

interface FurryTierMeta {
  readonly value: number;
  readonly emoji: string;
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
  emoji: string;
  title: string;
  coins: number;
  accent: 'gold' | 'violet' | 'emerald';
}

const GRID_SIZE = 4;
const MAX_UNDOS = 3;
const STORAGE_KEY = 'dongdong_furry2048_best_v1';

const FURRY_TIERS: readonly FurryTierMeta[] = [
  {
    value: 2,
    emoji: '🐹',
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
    emoji: '🐤',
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
    emoji: '🐱',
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
    emoji: '🐰',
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
    emoji: '🐶',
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
    emoji: '🦊',
    name: '东东赤狐',
    shortName: '东东赤狐',
    tileBg: 'linear-gradient(155deg, #ff7b6b 0%, #dc2626 100%)',
    tileBorder: '#991b1b',
    tileText: '#fff5f5',
    badgeBg: 'rgba(55, 7, 7, 0.36)',
    badgeText: '#fee2e2',
    codexAccent: '#ef4444',
  },
  {
    value: 128,
    emoji: '🐼',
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
    emoji: '🐺',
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
    emoji: '🦁',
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
    emoji: '🐉',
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
    emoji: '✨',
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
  emoji: '👑',
  name: '万兽之王',
  shortName: '万兽之王',
  tileBg: 'linear-gradient(145deg, #fef08a 0%, #fb923c 45%, #be123c 100%)',
  tileBorder: '#fef08a',
  tileText: '#ffffff',
  badgeBg: 'rgba(42, 6, 18, 0.54)',
  badgeText: '#fef08a',
  codexAccent: '#fbbf24',
};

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

function persistSaveData(data: Furry2048SaveData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota/private-mode errors gracefully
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
  const nextTileIdRef = useRef<number>(1);
  const nextToastIdRef = useRef<number>(1);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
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
  const [gameOverRewardClaimed, setGameOverRewardClaimed] = useState<boolean>(false);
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
    gameOverRewardClaimed,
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
    gameOverRewardClaimed,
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
    (emoji: string, title: string, coins: number, accent: RewardToast['accent'] = 'gold') => {
      const id = nextToastIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, emoji, title, coins, accent }]);
      scheduleTimer(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3000);
    },
    [scheduleTimer]
  );

  // Sync unified town wallet and initial discovered tiles whenever modal opens; clear timers on close/unmount
  useEffect(() => {
    if (!open) {
      clearAllTimers();
      setBoardShake(false);
      return;
    }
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
      persistSaveData(updated);
      setSaveData(updated);
    } else {
      setSaveData(freshSave);
    }
    return () => {
      clearAllTimers();
    };
  }, [open, clearAllTimers]);

  const handleRestart = useCallback(() => {
    soundEngine.playClick();
    const freshTiles = createInitialTiles();
    const maxInit = freshTiles.reduce((m, t) => Math.max(m, t.value), 2);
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
    setGameOverRewardClaimed(false);
    setShowVictoryOverlay(false);
    setReached2048InRun(false);
    setReached4096InRun(false);
    setLastScoreGain(null);

    setSaveData((prev) => {
      const nextDiscovered = Array.from(
        new Set([...prev.discoveredTiers, ...freshTiles.map((t) => t.value)])
      ).sort((a, b) => a - b);
      const next: Furry2048SaveData = {
        ...prev,
        highestTile: Math.max(prev.highestTile, maxInit),
        discoveredTiers: nextDiscovered,
        gamesPlayed: prev.gamesPlayed + 1,
      };
      persistSaveData(next);
      return next;
    });
  }, [createInitialTiles]);

  const handleUndo = useCallback(() => {
    const cur = stateRef.current;
    if (cur.undosLeft <= 0 || cur.history.length === 0) return;
    soundEngine.playLampSwitch(false);
    const previous = cur.history[cur.history.length - 1];
    setTiles(cloneTilesForUndo(previous.tiles));
    setScore(previous.score);
    setMoves(previous.moves);
    setHighestTileInRun(previous.highestTileInRun);
    setHistory((prev) => prev.slice(0, -1));
    setUndosLeft((prev) => Math.max(0, prev - 1));
    setGameOver(false);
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
      let milestoneCoinsTotal = 0;
      const uniqueMerged = Array.from(new Set(result.mergedValues)).sort((a, b) => a - b);

      for (const val of uniqueMerged) {
        const reward = MILESTONE_REWARDS[val];
        if (reward && !cur.claimedMilestones.includes(val)) {
          newlyClaimedMilestones.push(val);
          milestoneCoinsTotal += reward;
          const tier = getTierMeta(val);
          pushToast(
            tier.emoji,
            `首次进化 · ${tier.name} (${val})`,
            reward,
            val >= 1024 ? 'violet' : 'gold'
          );
        }
      }

      if (newlyClaimedMilestones.length > 0) {
        const updatedBalance = addTownHoneyCoins(milestoneCoinsTotal);
        setHoneyCoins(updatedBalance);
        setClaimedMilestones((prev) => [...prev, ...newlyClaimedMilestones]);
        setRunCoinsEarned((prev) => prev + milestoneCoinsTotal);
        soundEngine.playSecretUnlock();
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
      let newlyWon2048 = false;
      if (!cur.reached2048InRun && uniqueMerged.includes(2048)) {
        newlyWon2048 = true;
        setReached2048InRun(true);
        setShowVictoryOverlay(true);
        koiRef.current?.victoryShower(0.5, 0.72, 34);
        koiRef.current?.victoryShower(0.28, 0.75, 22);
        koiRef.current?.victoryShower(0.72, 0.75, 22);
      }
      if (!cur.reached4096InRun && uniqueMerged.some((v) => v >= 4096)) {
        setReached4096InRun(true);
        soundEngine.playSecretUnlock();
        pushToast('👑', '无尽巅峰 · 万兽之王诞生！', 0, 'violet');
        koiRef.current?.victoryShower(0.5, 0.72, 34);
      }
      // New high-score milestone shower (once per run when crossing previous personal best)
      if (
        !newlyWon2048 &&
        cur.saveData.bestScore > 0 &&
        cur.score <= cur.saveData.bestScore &&
        nextScore > cur.saveData.bestScore
      ) {
        koiRef.current?.victoryShower(0.5, 0.72, 34);
      }

      // Persist best score & discovered tiers
      const allSeenValues = [...result.mergedValues, spawnedVal];
      setSaveData((prev) => {
        const nextDiscoveredSet = new Set<number>(prev.discoveredTiers);
        for (const v of allSeenValues) {
          if (v >= 2) nextDiscoveredSet.add(v);
        }
        const nextSave: Furry2048SaveData = {
          bestScore: Math.max(prev.bestScore, nextScore),
          highestTile: Math.max(prev.highestTile, nextHighestInRun),
          discoveredTiers: Array.from(nextDiscoveredSet).sort((a, b) => a - b),
          gamesPlayed: prev.gamesPlayed,
          wins2048: prev.wins2048 + (newlyWon2048 ? 1 : 0),
        };
        persistSaveData(nextSave);
        return nextSave;
      });

      // Check Game Over
      if (!hasAnyMoves(nextTiles)) {
        setGameOver(true);
        if (!cur.gameOverRewardClaimed) {
          const perfCoins = nextScore >= 400 ? Math.min(30, Math.floor(nextScore / 400)) : 0;
          setGameOverRewardClaimed(true);
          setGameOverPerfCoins(perfCoins);
          if (perfCoins > 0) {
            const updatedBalance = addTownHoneyCoins(perfCoins);
            setHoneyCoins(updatedBalance);
            setRunCoinsEarned((prev) => prev + perfCoins);
            soundEngine.playHeal();
            pushToast('🍯', '本局结算表现奖励', perfCoins, 'emerald');
          } else {
            soundEngine.playSleepChime();
          }
        } else {
          soundEngine.playSleepChime();
        }
      }
    },
    [allocTileId, pushToast, scheduleTimer]
  );

  // Keyboard controls: WASD + Arrow keys + ESC
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
        return;
      }

      // Ignore if typing in an input or holding modifier keys
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') {
        e.preventDefault();
        handleMove('up');
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        handleMove('down');
      } else if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        handleMove('left');
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        handleMove('right');
      }
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [open, onClose, handleMove]);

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

  const playerSpecies = useMemo(
    () => SPECIES_OPTIONS.find((s) => s.id === character.species) ?? SPECIES_OPTIONS[1],
    [character.species]
  );

  const currentMaxTier = useMemo(() => getTierMeta(highestTileInRun), [highestTileInRun]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-sm p-2 sm:p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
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
      `}</style>

      <div
        role="dialog"
        aria-modal="true"
        aria-label="福瑞萌宠 2048 进化合成"
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border-2 border-amber-400/80 bg-gradient-to-br from-[#241712] via-[#1c1324] to-[#171120] text-amber-50 shadow-2xl"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Floating Milestone / Coin Reward Toasts */}
        {toasts.length > 0 && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 w-full max-w-sm px-3">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`f2048-toast flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold shadow-lg ${
                  toast.accent === 'violet'
                    ? 'border-fuchsia-300/90 bg-gradient-to-r from-violet-950/95 via-fuchsia-950/95 to-amber-950/95 text-amber-100'
                    : toast.accent === 'emerald'
                      ? 'border-emerald-300/85 bg-emerald-950/95 text-emerald-100'
                      : 'border-amber-300/90 bg-gradient-to-r from-[#3f2209]/95 to-[#2b1538]/95 text-amber-100'
                }`}
              >
                <span className="text-base leading-none">{toast.emoji}</span>
                <span className="truncate">{toast.title}</span>
                {toast.coins > 0 && (
                  <span className="shrink-0 rounded-full bg-amber-400/25 border border-amber-300/60 px-2 py-0.5 text-amber-200">
                    +{toast.coins} 🍯
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Top Header Bar */}
        <div className="flex items-center justify-between gap-2.5 px-3.5 sm:px-4 py-2.5 border-b border-amber-400/35 bg-gradient-to-r from-[#341f12]/95 via-[#261835]/95 to-[#1f142c]/95 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-amber-300/70 bg-gradient-to-br from-amber-500/30 to-orange-600/30 text-xl shrink-0">
              🐾
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base md:text-lg font-extrabold tracking-wide text-amber-100 truncate">
                  福瑞萌宠 2048 进化合成
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-amber-300/50 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                  <Sparkles className="w-3 h-3" /> 11 阶萌宠进化
                </span>
              </div>
              <p className="text-[11px] text-amber-200/75 truncate">
                {playerSpecies.emoji} {character.nickname} · 合成高阶萌宠解锁里程碑蜜罐币奖励
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-950/75 px-2.5 py-1 text-xs sm:text-sm font-extrabold text-amber-200"
              title="小镇统一蜜罐币余额"
            >
              <span>🍯</span>
              <span>{honeyCoins}</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-violet-400/45 bg-violet-950/65 px-2.5 py-1 text-xs font-bold text-violet-100">
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              <span>最高分 {saveData.bestScore}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-300/45 bg-slate-900/75 text-amber-100 hover:bg-rose-600/85 hover:border-rose-300 transition-colors cursor-pointer"
              title="关闭 (ESC)"
              aria-label="关闭福瑞萌宠 2048"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row items-center md:items-stretch justify-center gap-3.5 p-3 sm:p-4 overflow-y-auto md:overflow-hidden">
          {/* Left Column: HUD + 4x4 Board + D-Pad */}
          <div className="flex-1 min-w-0 flex flex-col items-center justify-between gap-2.5 w-full">
            {/* Compact HUD & Action Row */}
            <div className="w-full max-w-[440px] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {/* Score Card */}
                <div className="relative rounded-xl border border-amber-400/45 bg-[#2d1c14]/90 px-3 py-1.5 min-w-[84px]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
                    当前得分
                  </div>
                  <div className="text-base sm:text-lg font-black leading-tight text-amber-100 tabular-nums">
                    {score}
                  </div>
                  {lastScoreGain && (
                    <span
                      key={lastScoreGain.id}
                      className="f2048-score-pop pointer-events-none absolute -top-1 right-2 text-xs font-black text-amber-300"
                    >
                      +{lastScoreGain.amount}
                    </span>
                  )}
                </div>

                {/* Current Max Furry & Run Coins */}
                <div className="rounded-xl border border-amber-400/35 bg-[#24182f]/85 px-2.5 py-1.5 min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-bold text-violet-200/80">
                    <Flame className="w-3 h-3 text-amber-300 shrink-0" />
                    <span className="truncate">本局最高 · {moves}步</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-amber-100 truncate">
                    <span>{currentMaxTier.emoji}</span>
                    <span className="truncate">{currentMaxTier.shortName}</span>
                    {runCoinsEarned > 0 && (
                      <span className="rounded-md bg-amber-400/20 border border-amber-300/45 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200 shrink-0">
                        +{runCoinsEarned}🍯
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons: Undo (3x) & Restart */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undosLeft <= 0 || history.length === 0}
                  className="flex items-center gap-1 rounded-xl border-2 border-amber-300/55 bg-gradient-to-b from-[#3f294d] to-[#291a36] px-2.5 py-2 text-xs font-extrabold text-amber-100 hover:brightness-110 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  title="悔棋（每局最多 3 次）"
                >
                  <Undo2 className="w-3.5 h-3.5 text-amber-300" />
                  <span>悔棋</span>
                  <span className="rounded-md bg-amber-400/20 px-1 text-[10px] text-amber-200">
                    {undosLeft}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-gradient-to-b from-amber-500/85 to-orange-600/90 px-2.5 py-2 text-xs font-extrabold text-[#2b1204] hover:brightness-110 active:translate-y-0.5 transition cursor-pointer"
                  title="重新开始一局"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重开</span>
                </button>
              </div>
            </div>

            {/* 4x4 Warm Stardew-meets-Neon Wooden Game Board */}
            <div
              className={`relative rounded-2xl p-2 sm:p-2.5 border-[3px] border-[#8b5a2b] bg-gradient-to-br from-[#4d2f1a] via-[#3c2313] to-[#2d1810] select-none touch-none ${
                boardShake ? 'f2048-shake' : ''
              }`}
              style={{
                width: 'min(432px, 54vh, calc(100vw - 36px))',
                height: 'min(432px, 54vh, calc(100vw - 36px))',
                boxShadow:
                  'inset 0 0 0 2px rgba(251, 191, 36, 0.25), 0 8px 24px rgba(0, 0, 0, 0.45)',
              }}
              onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                touchStartRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                };
              }}
              onTouchEnd={(e) => {
                const start = touchStartRef.current;
                touchStartRef.current = null;
                if (!start || e.changedTouches.length === 0) return;
                const dx = e.changedTouches[0].clientX - start.x;
                const dy = e.changedTouches[0].clientY - start.y;
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
                if (Math.abs(dx) > Math.abs(dy)) {
                  handleMove(dx > 0 ? 'right' : 'left');
                } else {
                  handleMove(dy > 0 ? 'down' : 'up');
                }
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') return;
                pointerStartRef.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={(e) => {
                if (e.pointerType === 'touch') return;
                const start = pointerStartRef.current;
                pointerStartRef.current = null;
                if (!start) return;
                const dx = e.clientX - start.x;
                const dy = e.clientY - start.y;
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 32) return;
                if (Math.abs(dx) > Math.abs(dy)) {
                  handleMove(dx > 0 ? 'right' : 'left');
                } else {
                  handleMove(dy > 0 ? 'down' : 'up');
                }
              }}
            >
              {/* Inner relative container for pixel-aligned background slots & animated tiles */}
              <div ref={boardRef} className="relative w-full h-full">
                {/* 16 Recessed Wooden Slots */}
                <div className="grid grid-cols-4 grid-rows-4 w-full h-full">
                  {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => (
                    <div key={idx} className="p-1 sm:p-1.5">
                      <div
                        className="w-full h-full rounded-xl border border-[#6e4526]/70 bg-[#25150d]/85"
                        style={{
                          boxShadow: 'inset 0 2px 5px rgba(0, 0, 0, 0.45)',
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
                        className="absolute top-0 left-0 w-1/4 h-1/4 p-1 sm:p-1.5"
                        style={{
                          transform: `translate3d(${tile.col * 100}%, ${tile.row * 100}%, 0)`,
                          transition: 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)',
                          zIndex: tile.isMerged ? 12 : tile.isNew ? 8 : 10,
                        }}
                      >
                        <div
                          className={`relative w-full h-full rounded-xl flex flex-col items-center justify-between py-1 px-1 overflow-hidden ${
                            tile.isMerged ? 'f2048-merge' : tile.isNew ? 'f2048-spawn' : ''
                          }`}
                          style={{
                            background: meta.tileBg,
                            border: `2px solid ${meta.tileBorder}`,
                            color: meta.tileText,
                            boxShadow: isLegendary
                              ? 'inset 0 2px 0 rgba(255,255,255,0.5), 0 0 0 1px rgba(254, 240, 138, 0.85)'
                              : 'inset 0 2px 0 rgba(255,255,255,0.38), 0 2px 0 rgba(24, 10, 4, 0.42)',
                          }}
                        >
                          {/* Top row: Value badge */}
                          <div className="w-full flex items-center justify-between px-0.5 leading-none">
                            <span
                              className="rounded-md px-1.5 py-0.5 text-[10px] sm:text-[11px] font-black tabular-nums leading-none"
                              style={{
                                backgroundColor: meta.badgeBg,
                                color: meta.badgeText,
                              }}
                            >
                              {tile.value}
                            </span>
                            {tile.value >= 128 && (
                              <span className="text-[10px] leading-none opacity-85">
                                {tile.value >= 2048 ? '🌟' : '✦'}
                              </span>
                            )}
                          </div>

                          {/* Center: Large readable Furry Emoji */}
                          <div className="text-2xl sm:text-[32px] leading-none my-auto select-none">
                            {meta.emoji}
                          </div>

                          {/* Bottom: Crisp Chinese Furry Tier Name */}
                          <div className="w-full text-center text-[10px] sm:text-[11px] font-extrabold leading-tight tracking-tight truncate px-0.5">
                            {meta.name}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 2048 Victory Overlay (Continue to Endless 4096 or Restart) */}
                {showVictoryOverlay && (
                  <div className="absolute inset-0 z-20 rounded-xl bg-slate-950/82 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-4">
                    <div className="text-4xl mb-1.5">✨🦊✨</div>
                    <h3 className="text-lg sm:text-xl font-black text-amber-200">
                      进化巅峰 · 星穹九尾狐！
                    </h3>
                    <p className="text-xs sm:text-sm text-amber-100/90 mt-1 max-w-xs">
                      恭喜合成 <span className="font-black text-amber-300">2048</span>！里程碑奖励{' '}
                      <span className="font-black text-amber-300">+100 🍯</span> 已存入小镇钱包！
                    </p>
                    <p className="text-[11px] text-violet-200/85 mt-1">
                      还可继续无尽模式，挑战传说中的 <span className="font-bold text-amber-300">4096 👑 万兽之王</span>！
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setShowVictoryOverlay(false);
                        }}
                        className="flex items-center gap-1.5 rounded-xl border-2 border-amber-300 bg-gradient-to-r from-fuchsia-600 to-amber-500 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-white hover:brightness-110 transition cursor-pointer"
                      >
                        <Crown className="w-4 h-4" />
                        <span>继续无尽模式</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleRestart}
                        className="flex items-center gap-1.5 rounded-xl border-2 border-amber-300/60 bg-slate-900/90 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-amber-100 hover:bg-slate-800 transition cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>开启新一局</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Game Over Overlay */}
                {gameOver && !showVictoryOverlay && (
                  <div className="absolute inset-0 z-20 rounded-xl bg-slate-950/84 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-4">
                    <div className="text-4xl mb-1.5">{currentMaxTier.emoji}</div>
                    <h3 className="text-lg sm:text-xl font-black text-amber-200">
                      棋盘已满 · 本局结算
                    </h3>
                    <div className="mt-2 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-amber-100">
                      <span className="rounded-lg border border-amber-400/40 bg-amber-950/70 px-2.5 py-1">
                        得分 {score}
                      </span>
                      <span className="rounded-lg border border-violet-400/40 bg-violet-950/70 px-2.5 py-1">
                        最高 {currentMaxTier.name}
                      </span>
                    </div>
                    <div className="mt-2.5 rounded-xl border border-emerald-400/50 bg-emerald-950/70 px-3 py-1.5 text-xs font-bold text-emerald-200">
                      {gameOverPerfCoins > 0 ? (
                        <span>
                          🎉 表现结算奖励 <span className="text-amber-300 font-black">+{gameOverPerfCoins} 🍯</span>
                          {runCoinsEarned > gameOverPerfCoins && (
                            <span className="text-emerald-100/90">（本局共获 +{runCoinsEarned} 🍯）</span>
                          )}
                        </span>
                      ) : runCoinsEarned > 0 ? (
                        <span>本局累计获得 +{runCoinsEarned} 🍯 蜜罐币</span>
                      ) : (
                        <span>达到 400 分即可解锁结算蜜罐币奖励，再来一局冲刺吧！</span>
                      )}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {undosLeft > 0 && history.length > 0 && (
                        <button
                          type="button"
                          onClick={handleUndo}
                          className="flex items-center gap-1.5 rounded-xl border-2 border-violet-300/70 bg-violet-900/80 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-violet-100 hover:brightness-110 transition cursor-pointer"
                        >
                          <Undo2 className="w-4 h-4" />
                          <span>悔棋续命 ({undosLeft})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleRestart}
                        className="flex items-center gap-1.5 rounded-xl border-2 border-amber-300 bg-gradient-to-b from-amber-400 to-orange-500 px-4 py-2 text-xs sm:text-sm font-black text-[#2b1204] hover:brightness-110 transition cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>再来一局</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Sleek On-Screen Directional Pad + Controls Hint */}
            <div className="w-full max-w-[440px] flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-[#231628]/85 px-3 py-2">
              <div className="min-w-0 text-[11px] leading-snug text-amber-200/80">
                <div className="font-bold text-amber-100">操作方式</div>
                <div className="truncate">WASD / 方向键 / 触屏或鼠标滑动</div>
                <div className="text-[10px] text-amber-300/75 truncate">
                  结算满 400 分起额外赠 1~30 🍯 · ESC 退出
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleMove('left')}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-amber-400/60 bg-gradient-to-b from-[#3d281c] to-[#271810] text-amber-100 hover:border-amber-300 hover:brightness-110 active:translate-y-0.5 transition cursor-pointer"
                  aria-label="向左滑动"
                  title="向左 (A / ←)"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => handleMove('up')}
                    className="flex h-8 w-9 items-center justify-center rounded-lg border-2 border-amber-400/60 bg-gradient-to-b from-[#3d281c] to-[#271810] text-amber-100 hover:border-amber-300 hover:brightness-110 active:translate-y-0.5 transition cursor-pointer"
                    aria-label="向上滑动"
                    title="向上 (W / ↑)"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove('down')}
                    className="flex h-8 w-9 items-center justify-center rounded-lg border-2 border-amber-400/60 bg-gradient-to-b from-[#3d281c] to-[#271810] text-amber-100 hover:border-amber-300 hover:brightness-110 active:translate-y-0.5 transition cursor-pointer"
                    aria-label="向下滑动"
                    title="向下 (S / ↓)"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleMove('right')}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-amber-400/60 bg-gradient-to-b from-[#3d281c] to-[#271810] text-amber-100 hover:border-amber-300 hover:brightness-110 active:translate-y-0.5 transition cursor-pointer"
                  aria-label="向右滑动"
                  title="向右 (D / →)"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: 📖 Evolution Codex & Progress Bar */}
          <div className="w-full md:w-[308px] lg:w-[324px] shrink-0 flex flex-col rounded-2xl border border-amber-400/40 bg-gradient-to-b from-[#291b22]/92 via-[#20162b]/92 to-[#191224]/92 p-3 min-h-0">
            {/* Codex Header + Progress Bar */}
            <div className="shrink-0 mb-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-amber-100">
                  <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>进化图鉴进度</span>
                </div>
                <span className="rounded-full border border-amber-300/50 bg-amber-500/15 px-2 py-0.5 text-[11px] font-black text-amber-200 tabular-nums">
                  {discoveredCoreCount} / {FURRY_TIERS.length} ({discoveredProgressPct}%)
                </span>
              </div>

              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full border border-amber-400/40 bg-slate-950/80">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 via-pink-400 to-violet-400 transition-all duration-300"
                  style={{ width: `${discoveredProgressPct}%` }}
                />
              </div>
            </div>

            {/* 11 Evolution Tiers List */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-1">
              {FURRY_TIERS.map((tier) => {
                const discovered = discoveredSet.has(tier.value);
                const isCurrentBest = highestTileInRun === tier.value;
                const milestoneClaimed = claimedMilestones.includes(tier.value);

                return (
                  <div
                    key={tier.value}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 transition-colors ${
                      discovered
                        ? isCurrentBest
                          ? 'border-amber-300/90 bg-gradient-to-r from-amber-500/20 via-fuchsia-500/15 to-transparent'
                          : 'border-amber-400/30 bg-white/[0.05]'
                        : 'border-white/10 bg-slate-950/45 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-lg border text-base shrink-0"
                        style={
                          discovered
                            ? {
                                background: tier.tileBg,
                                borderColor: tier.tileBorder,
                              }
                            : {
                                backgroundColor: 'rgba(15, 23, 42, 0.85)',
                                borderColor: 'rgba(148, 163, 184, 0.25)',
                              }
                        }
                      >
                        {discovered ? tier.emoji : '❔'}
                      </span>

                      <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-xs font-extrabold truncate ${
                              discovered ? 'text-amber-50' : 'text-slate-400'
                            }`}
                          >
                            {discovered ? tier.name : '未解锁萌宠'}
                          </span>
                          {isCurrentBest && (
                            <span className="rounded bg-amber-400/25 px-1 py-0.5 text-[9px] font-black text-amber-200 shrink-0">
                              本局最高
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-bold text-amber-200/65 tabular-nums">
                          进化等级 {tier.value}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {tier.milestoneCoins ? (
                        <span
                          className={`rounded-lg border px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                            milestoneClaimed
                              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                              : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                          }`}
                          title={
                            milestoneClaimed
                              ? '本局已领取此里程碑奖励'
                              : `本局首次合成 ${tier.value} 奖励 +${tier.milestoneCoins} 蜜罐币`
                          }
                        >
                          {milestoneClaimed ? `✓ +${tier.milestoneCoins}🍯` : `+${tier.milestoneCoins}🍯`}
                        </span>
                      ) : (
                        <span
                          className={`text-[10px] font-bold ${
                            discovered ? 'text-emerald-300/90' : 'text-slate-500'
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
            <div className="shrink-0 mt-2 pt-2 border-t border-amber-400/25 flex items-center justify-between gap-2 text-[11px]">
              <div
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 min-w-0 ${
                  hasEndlessKing
                    ? 'border-amber-300/80 bg-gradient-to-r from-amber-500/25 to-rose-500/25 text-amber-100'
                    : 'border-violet-400/30 bg-violet-950/50 text-violet-200/85'
                }`}
              >
                <span className="shrink-0">👑</span>
                <span className="font-bold truncate">
                  {hasEndlessKing ? '4096 万兽之王 · 已加冕' : '无尽彩蛋: 4096 万兽之王'}
                </span>
              </div>
              <span className="text-[10px] font-bold text-amber-200/75 shrink-0 tabular-nums">
                2048通关 {saveData.wins2048}次
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
