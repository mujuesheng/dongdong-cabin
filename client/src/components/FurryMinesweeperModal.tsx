import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flag, Radar, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { addTownHoneyCoins, getTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export interface FurryMinesweeperModalProps {
  open: boolean;
  onClose: () => void;
}

type DifficultyId = 'easy' | 'medium' | 'hard' | 'nightmare';
type GameStatus = 'ready' | 'playing' | 'won' | 'lost';
type CellMark = 'none' | 'flag' | 'question';

interface DifficultyConfig {
  readonly id: DifficultyId;
  readonly label: string;
  readonly emoji: string;
  readonly cols: number;
  readonly rows: number;
  readonly mines: number;
  readonly reward: number;
  readonly freeHints: number;
  readonly cellSizePx: number;
  readonly fontSizeClass: string;
  readonly subtitle: string;
  readonly badgeClass: string;
  readonly activeTabClass: string;
  readonly boardFrameBg: string;
  readonly unrevealedEven: string;
  readonly unrevealedOdd: string;
  readonly revealedEven: string;
  readonly revealedOdd: string;
}

const DIFFICULTIES: readonly DifficultyConfig[] = [
  {
    id: 'easy',
    label: '萌新草地',
    emoji: '🐾',
    cols: 9,
    rows: 9,
    mines: 10,
    reward: 15,
    freeHints: 1,
    cellSizePx: 36,
    fontSizeClass: 'text-base',
    subtitle: '轻松热身 · 含 1 次免费雷达',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-500',
    activeTabClass:
      'bg-gradient-to-b from-[#6ee7b7] to-[#10b981] text-[#064e3b] border-[#065f46]',
    boardFrameBg: 'from-[#234d2c] via-[#1b3c22] to-[#142d1a]',
    unrevealedEven: '#86d66b',
    unrevealedOdd: '#79ca5e',
    revealedEven: '#f5e8c8',
    revealedOdd: '#ecddb8',
  },
  {
    id: 'medium',
    label: '森林探险',
    emoji: '🌲',
    cols: 14,
    rows: 11,
    mines: 24,
    reward: 35,
    freeHints: 1,
    cellSizePx: 32,
    fontSizeClass: 'text-sm',
    subtitle: '逻辑进阶 · 含 1 次免费雷达',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-500',
    activeTabClass:
      'bg-gradient-to-b from-[#5eead4] to-[#0d9488] text-[#042f2e] border-[#115e59]',
    boardFrameBg: 'from-[#1a3f3a] via-[#13312d] to-[#0d2421]',
    unrevealedEven: '#58b99c',
    unrevealedOdd: '#4ca98d',
    revealedEven: '#f1e7cf',
    revealedOdd: '#e7dabf',
  },
  {
    id: 'hard',
    label: '晶窟专家',
    emoji: '🔮',
    cols: 18,
    rows: 13,
    mines: 44,
    reward: 70,
    freeHints: 0,
    cellSizePx: 28,
    fontSizeClass: 'text-[13px]',
    subtitle: '高密雷区 · 硬核推理挑战',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-500',
    activeTabClass:
      'bg-gradient-to-b from-[#c4b5fd] to-[#7c3aed] text-white border-[#4c1d95]',
    boardFrameBg: 'from-[#2e1e4f] via-[#23163d] to-[#190f2e]',
    unrevealedEven: '#8c7ae6',
    unrevealedOdd: '#7c69d6',
    revealedEven: '#efe8fb',
    revealedOdd: '#e4daf6',
  },
  {
    id: 'nightmare',
    label: '深渊噩梦',
    emoji: '👑',
    cols: 22,
    rows: 15,
    mines: 72,
    reward: 130,
    freeHints: 0,
    cellSizePx: 26,
    fontSizeClass: 'text-xs',
    subtitle: '终极试炼 · 丰厚蜜罐大奖',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-500',
    activeTabClass:
      'bg-gradient-to-b from-[#fda4af] to-[#e11d48] text-white border-[#881337]',
    boardFrameBg: 'from-[#3b1520] via-[#2b0f18] to-[#1e0a11]',
    unrevealedEven: '#c45b74',
    unrevealedOdd: '#b34d66',
    revealedEven: '#f8e6e2',
    revealedOdd: '#efd8d2',
  },
] as const;

const DIFFICULTY_MAP: Record<DifficultyId, DifficultyConfig> = {
  easy: DIFFICULTIES[0],
  medium: DIFFICULTIES[1],
  hard: DIFFICULTIES[2],
  nightmare: DIFFICULTIES[3],
};

const BEST_TIMES_STORAGE_KEY = 'dongdong_minesweeper_best_v1';
const RADAR_HINT_COST = 5;

const NUMBER_COLORS: Record<number, string> = {
  1: '#2563eb',
  2: '#15803d',
  3: '#dc2626',
  4: '#4338ca',
  5: '#991b1b',
  6: '#0f766e',
  7: '#334155',
  8: '#64748b',
};

interface CellState {
  row: number;
  col: number;
  isMine: boolean;
  adjacentMines: number;
  revealed: boolean;
  mark: CellMark;
  exploded: boolean;
  wrongFlag: boolean;
  /** Wave distance for staggered ripple animation on reveal */
  rippleDist: number;
  /** Monotonic batch id so newly revealed cells animate cleanly */
  revealBatch: number;
  /** True when revealed by radar scan */
  radarMarked: boolean;
}

type BestTimesRecord = Partial<Record<DifficultyId, number>>;

interface ConfettiPiece {
  id: number;
  leftPct: number;
  color: string;
  size: number;
  delayMs: number;
  durationMs: number;
  driftX: number;
  rotateDeg: number;
  shape: 'square' | 'rect' | 'diamond';
}

const CONFETTI_COLORS = [
  '#fbbf24',
  '#f43f5e',
  '#38bdf8',
  '#34d399',
  '#a855f7',
  '#fb923c',
  '#fde047',
  '#ec4899',
] as const;

function loadBestTimes(): BestTimesRecord {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(BEST_TIMES_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const obj = parsed as Record<string, unknown>;
    const out: BestTimesRecord = {};
    for (const id of ['easy', 'medium', 'hard', 'nightmare'] as const) {
      const val = obj[id];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        out[id] = Math.round(val * 10) / 10;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveBestTimes(records: BestTimesRecord): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(BEST_TIMES_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota or private-browsing errors gracefully
  }
}

function createEmptyBoard(rows: number, cols: number): CellState[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({
      row,
      col,
      isMine: false,
      adjacentMines: 0,
      revealed: false,
      mark: 'none' as CellMark,
      exploded: false,
      wrongFlag: false,
      rippleDist: 0,
      revealBatch: 0,
      radarMarked: false,
    }))
  );
}

function cloneBoard(board: CellState[][]): CellState[][] {
  return board.map((row) => row.map((cell) => ({ ...cell })));
}

function getNeighbors(
  row: number,
  col: number,
  rows: number,
  cols: number
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        out.push([nr, nc]);
      }
    }
  }
  return out;
}

/**
 * Places `mineCount` mines strictly excluding `(safeRow, safeCol)` AND all 8 of its neighbors,
 * guaranteeing a juicy zero-island opening on the player's very first click!
 */
function populateMinesWithSafeOpening(
  board: CellState[][],
  mineCount: number,
  safeRow: number,
  safeCol: number
): void {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;

  const candidates: Array<[number, number]> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (Math.abs(r - safeRow) <= 1 && Math.abs(c - safeCol) <= 1) {
        // Clear any accidental mark inside the guaranteed 3x3 safe opening
        board[r][c].mark = 'none';
        continue;
      }
      candidates.push([r, c]);
    }
  }

  // Fisher-Yates partial shuffle for uniform mine distribution
  const toPlace = Math.min(mineCount, candidates.length);
  for (let i = 0; i < toPlace; i++) {
    const j = i + Math.floor(Math.random() * (candidates.length - i));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
    const [mr, mc] = candidates[i];
    board[mr][mc].isMine = true;
  }

  // Compute adjacent mine numbers
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].isMine) {
        board[r][c].adjacentMines = 0;
        continue;
      }
      let count = 0;
      for (const [nr, nc] of getNeighbors(r, c, rows, cols)) {
        if (board[nr][nc].isMine) count++;
      }
      board[r][c].adjacentMines = count;
    }
  }
}

interface RevealResult {
  revealedCount: number;
  hitMineAt: [number, number] | null;
}

/**
 * BFS flood-fill reveal starting from one or more origin cells, recording Manhattan/Chebyshev
 * wave distance for staggered ripple animation.
 */
function revealFromOrigins(
  board: CellState[][],
  origins: Array<[number, number]>,
  batchId: number
): RevealResult {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;

  const queue: Array<[number, number, number]> = [];
  const queued = new Set<string>();
  let revealedCount = 0;
  let hitMineAt: [number, number] | null = null;

  for (const [r, c] of origins) {
    const cell = board[r][c];
    if (cell.revealed || cell.mark === 'flag') continue;
    if (cell.isMine) {
      cell.revealed = true;
      cell.exploded = true;
      cell.rippleDist = 0;
      cell.revealBatch = batchId;
      hitMineAt = [r, c];
      return { revealedCount: 0, hitMineAt };
    }
    const key = `${r},${c}`;
    if (!queued.has(key)) {
      queued.add(key);
      queue.push([r, c, 0]);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const [r, c, dist] = queue[head++];
    const cell = board[r][c];
    if (cell.revealed || cell.mark === 'flag' || cell.isMine) continue;

    cell.revealed = true;
    cell.mark = 'none';
    cell.rippleDist = dist;
    cell.revealBatch = batchId;
    revealedCount++;

    if (cell.adjacentMines === 0) {
      for (const [nr, nc] of getNeighbors(r, c, rows, cols)) {
        const neighbor = board[nr][nc];
        if (!neighbor.revealed && neighbor.mark !== 'flag' && !neighbor.isMine) {
          const nKey = `${nr},${nc}`;
          if (!queued.has(nKey)) {
            queued.add(nKey);
            queue.push([nr, nc, dist + 1]);
          }
        }
      }
    }
  }

  return { revealedCount, hitMineAt };
}

function finalizeLossBoard(board: CellState[][]): void {
  for (const row of board) {
    for (const cell of row) {
      if (cell.isMine && cell.mark !== 'flag') {
        cell.revealed = true;
      } else if (!cell.isMine && cell.mark === 'flag') {
        cell.wrongFlag = true;
      }
    }
  }
}

function finalizeWinBoard(board: CellState[][]): void {
  for (const row of board) {
    for (const cell of row) {
      if (cell.isMine) {
        cell.mark = 'flag';
      }
    }
  }
}

function checkWinCondition(board: CellState[][], totalMines: number): boolean {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const targetSafe = rows * cols - totalMines;
  let revealedSafe = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell.revealed && !cell.isMine) revealedSafe++;
    }
  }
  return revealedSafe >= targetSafe;
}

function formatLedNumber(value: number): string {
  const clamped = Math.max(-99, Math.min(999, Math.trunc(value)));
  if (clamped < 0) {
    return `-${String(Math.abs(clamped)).padStart(2, '0')}`;
  }
  return String(clamped).padStart(3, '0');
}

function formatBestTime(seconds: number): string {
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = (seconds % 60).toFixed(1).padStart(4, '0');
  return `${mins}m${rem}s`;
}

function generateConfettiBurst(count = 44): ConfettiPiece[] {
  const shapes: ReadonlyArray<'square' | 'rect' | 'diamond'> = [
    'square',
    'rect',
    'diamond',
  ];
  return Array.from({ length: count }, (_, idx) => ({
    id: idx,
    leftPct: 6 + Math.random() * 88,
    color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
    size: 6 + Math.floor(Math.random() * 7),
    delayMs: Math.floor(Math.random() * 240),
    durationMs: 1100 + Math.floor(Math.random() * 850),
    driftX: Math.round((Math.random() - 0.5) * 140),
    rotateDeg: Math.round((Math.random() - 0.5) * 720),
    shape: shapes[idx % shapes.length],
  }));
}

/** Cute pixel Furry Fox Mascot badge SVG that reacts to live gameplay mood */
function PixelFoxMascot({
  mood,
}: {
  mood: 'focus' | 'tense' | 'win' | 'boom';
}) {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 16 16"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      {/* Fox ears */}
      <rect x="2" y="1" width="3" height="3" fill="#ea580c" />
      <rect x="11" y="1" width="3" height="3" fill="#ea580c" />
      <rect x="3" y="2" width="1" height="2" fill="#fed7aa" />
      <rect x="12" y="2" width="1" height="2" fill="#fed7aa" />
      {/* Head */}
      <rect x="2" y="4" width="12" height="9" fill="#f97316" />
      <rect x="3" y="3" width="10" height="2" fill="#f97316" />
      {/* Fluffy cream cheeks */}
      <rect x="2" y="9" width="4" height="4" fill="#fff7ed" />
      <rect x="10" y="9" width="4" height="4" fill="#fff7ed" />
      <rect x="5" y="10" width="6" height="4" fill="#fff7ed" />
      {/* Nose */}
      <rect x="7" y="10" width="2" height="1" fill="#29160a" />

      {/* Eyes & Expression by mood */}
      {mood === 'win' && (
        <>
          {/* Cool pixel sunglasses */}
          <rect x="3" y="6" width="10" height="3" fill="#1e1b4b" />
          <rect x="4" y="7" width="3" height="1" fill="#38bdf8" />
          <rect x="9" y="7" width="3" height="1" fill="#38bdf8" />
          {/* Happy grin */}
          <rect x="6" y="12" width="4" height="1" fill="#ea580c" />
        </>
      )}
      {mood === 'boom' && (
        <>
          {/* X-X dizzy eyes */}
          <rect x="4" y="6" width="1" height="1" fill="#1f2937" />
          <rect x="6" y="6" width="1" height="1" fill="#1f2937" />
          <rect x="5" y="7" width="1" height="1" fill="#1f2937" />
          <rect x="4" y="8" width="1" height="1" fill="#1f2937" />
          <rect x="6" y="8" width="1" height="1" fill="#1f2937" />

          <rect x="9" y="6" width="1" height="1" fill="#1f2937" />
          <rect x="11" y="6" width="1" height="1" fill="#1f2937" />
          <rect x="10" y="7" width="1" height="1" fill="#1f2937" />
          <rect x="9" y="8" width="1" height="1" fill="#1f2937" />
          <rect x="11" y="8" width="1" height="1" fill="#1f2937" />
          {/* Dizzy mouth */}
          <rect x="7" y="12" width="2" height="2" fill="#dc2626" />
        </>
      )}
      {mood === 'tense' && (
        <>
          {/* Wide nervous eyes */}
          <rect x="4" y="6" width="2" height="2" fill="#ffffff" />
          <rect x="10" y="6" width="2" height="2" fill="#ffffff" />
          <rect x="5" y="7" width="1" height="1" fill="#1f2937" />
          <rect x="10" y="7" width="1" height="1" fill="#1f2937" />
          {/* Sweat drop */}
          <rect x="13" y="4" width="1" height="2" fill="#38bdf8" />
          {/* Surprised O mouth */}
          <rect x="7" y="12" width="2" height="2" fill="#7c2d12" />
        </>
      )}
      {mood === 'focus' && (
        <>
          {/* Bright focused eyes */}
          <rect x="4" y="6" width="2" height="2" fill="#29160a" />
          <rect x="10" y="6" width="2" height="2" fill="#29160a" />
          <rect x="4" y="6" width="1" height="1" fill="#ffffff" />
          <rect x="10" y="6" width="1" height="1" fill="#ffffff" />
          {/* Rosy blush */}
          <rect x="3" y="9" width="2" height="1" fill="#fda4af" />
          <rect x="11" y="9" width="2" height="1" fill="#fda4af" />
          {/* Cute smile */}
          <rect x="6" y="12" width="1" height="1" fill="#7c2d12" />
          <rect x="9" y="12" width="1" height="1" fill="#7c2d12" />
          <rect x="7" y="13" width="2" height="1" fill="#7c2d12" />
        </>
      )}
    </svg>
  );
}

export function FurryMinesweeperModal({ open, onClose }: FurryMinesweeperModalProps) {
  const [difficultyId, setDifficultyId] = useState<DifficultyId>('easy');
  const config = DIFFICULTY_MAP[difficultyId];

  const [board, setBoard] = useState<CellState[][]>(() =>
    createEmptyBoard(DIFFICULTY_MAP.easy.rows, DIFFICULTY_MAP.easy.cols)
  );
  const [status, setStatus] = useState<GameStatus>('ready');
  const [flagMode, setFlagMode] = useState(false);
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [bestTimes, setBestTimes] = useState<BestTimesRecord>(() => loadBestTimes());
  const [freeHintsLeft, setFreeHintsLeft] = useState<number>(DIFFICULTY_MAP.easy.freeHints);

  const [elapsedMs, setElapsedMs] = useState(0);
  const startTimeRef = useRef<number | null>(null);
  const revealBatchRef = useRef(0);

  const [isPressingCell, setIsPressingCell] = useState(false);
  const [nudgeCells, setNudgeCells] = useState<Set<string>>(() => new Set());
  const [radarFlashKey, setRadarFlashKey] = useState<string | null>(null);
  const [shockwaveKey, setShockwaveKey] = useState<string | null>(null);
  const [boardShakeTick, setBoardShakeTick] = useState(0);

  const [confetti, setConfetti] = useState<ConfettiPiece[]>([]);
  const [lastReward, setLastReward] = useState<number | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [statusTip, setStatusTip] = useState<string | null>(null);

  const nudgeTimerRef = useRef<number | null>(null);
  const radarTimerRef = useRef<number | null>(null);
  const tipTimerRef = useRef<number | null>(null);
  const lossHitTimerRef = useRef<number | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const getCellOverlayPoint = useCallback(
    (row: number, col: number) => {
      const card = modalCardRef.current;
      const grid = gridRef.current;
      if (card && grid) {
        const cardRect = card.getBoundingClientRect();
        const gridRect = grid.getBoundingClientRect();
        const x = gridRect.left - cardRect.left + ((col + 0.5) / config.cols) * gridRect.width;
        const y = gridRect.top - cardRect.top + ((row + 0.5) / config.rows) * gridRect.height;
        return { x, y, normalized: false as const };
      }
      return {
        x: 0.14 + ((col + 0.5) / config.cols) * 0.72,
        y: 0.36 + ((row + 0.5) / config.rows) * 0.54,
        normalized: true as const,
      };
    },
    [config.cols, config.rows]
  );

  const showToastTip = useCallback((msg: string) => {
    setStatusTip(msg);
    if (tipTimerRef.current !== null) {
      window.clearTimeout(tipTimerRef.current);
    }
    tipTimerRef.current = window.setTimeout(() => {
      setStatusTip(null);
      tipTimerRef.current = null;
    }, 2400);
  }, []);

  const resetGame = useCallback(
    (targetDiffId: DifficultyId = difficultyId) => {
      const target = DIFFICULTY_MAP[targetDiffId];
      setDifficultyId(targetDiffId);
      setBoard(createEmptyBoard(target.rows, target.cols));
      setStatus('ready');
      setElapsedMs(0);
      startTimeRef.current = null;
      revealBatchRef.current = 0;
      setFreeHintsLeft(target.freeHints);
      setIsPressingCell(false);
      setNudgeCells(new Set());
      setRadarFlashKey(null);
      setShockwaveKey(null);
      setConfetti([]);
      setLastReward(null);
      setIsNewRecord(false);
      setStatusTip(null);
      setCoins(getTownHoneyCoins());
    },
    [difficultyId]
  );

  // Sync wallet & best records whenever modal opens
  useEffect(() => {
    if (!open) return;
    setCoins(getTownHoneyCoins());
    setBestTimes(loadBestTimes());
  }, [open]);

  // Global mouseup guard so mascot never gets stuck in "tense" face
  useEffect(() => {
    if (!open) return;
    const handlePointerUp = () => setIsPressingCell(false);
    window.addEventListener('mouseup', handlePointerUp);
    window.addEventListener('touchend', handlePointerUp);
    return () => {
      window.removeEventListener('mouseup', handlePointerUp);
      window.removeEventListener('touchend', handlePointerUp);
    };
  }, [open]);

  // Keyboard shortcuts: Esc to close, F to toggle flag mode, R to quick restart
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'f' || e.key === 'F') {
        soundEngine.playClick();
        setFlagMode((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        soundEngine.playClick();
        resetGame();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, resetGame]);

  // High-precision game timer while playing & modal is open
  useEffect(() => {
    if (!open || status !== 'playing') return;
    if (startTimeRef.current === null) {
      startTimeRef.current = performance.now() - elapsedMs;
    }
    const timer = window.setInterval(() => {
      if (startTimeRef.current !== null) {
        setElapsedMs(performance.now() - startTimeRef.current);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [open, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup ephemeral timeouts on close and unmount
  useEffect(() => {
    const clearAll = () => {
      if (nudgeTimerRef.current !== null) {
        window.clearTimeout(nudgeTimerRef.current);
        nudgeTimerRef.current = null;
      }
      if (radarTimerRef.current !== null) {
        window.clearTimeout(radarTimerRef.current);
        radarTimerRef.current = null;
      }
      if (tipTimerRef.current !== null) {
        window.clearTimeout(tipTimerRef.current);
        tipTimerRef.current = null;
      }
      if (lossHitTimerRef.current !== null) {
        window.clearTimeout(lossHitTimerRef.current);
        lossHitTimerRef.current = null;
      }
    };
    if (!open) {
      clearAll();
      return;
    }
    return clearAll;
  }, [open]);

  // Derived counters
  const { flaggedCount, revealedSafeCount } = useMemo(() => {
    let flags = 0;
    let safe = 0;
    for (const row of board) {
      for (const cell of row) {
        if (cell.mark === 'flag') flags++;
        if (cell.revealed && !cell.isMine) safe++;
      }
    }
    return { flaggedCount: flags, revealedSafeCount: safe };
  }, [board]);

  const totalSafeCells = config.rows * config.cols - config.mines;
  const remainingMines = config.mines - flaggedCount;
  const clearProgressPct =
    totalSafeCells > 0 ? Math.min(100, Math.round((revealedSafeCount / totalSafeCells) * 100)) : 0;
  const elapsedSecondsInt = Math.floor(elapsedMs / 1000);
  const currentBest = bestTimes[difficultyId];

  const triggerVictory = useCallback(
    (nextBoard: CellState[][]) => {
      finalizeWinBoard(nextBoard);
      const finalMs =
        startTimeRef.current !== null ? performance.now() - startTimeRef.current : elapsedMs;
      const finalSec = Math.max(0.1, Math.round(finalMs / 100) / 10);
      setElapsedMs(finalMs);
      setStatus('won');

      // Award real Honey Coins
      const updatedCoins = addTownHoneyCoins(config.reward);
      setCoins(updatedCoins);
      setLastReward(config.reward);

      // Update persistent best clear time
      const prevBest = bestTimes[config.id];
      if (prevBest === undefined || finalSec < prevBest) {
        const updatedBest: BestTimesRecord = { ...bestTimes, [config.id]: finalSec };
        setBestTimes(updatedBest);
        saveBestTimes(updatedBest);
        setIsNewRecord(true);
      } else {
        setIsNewRecord(false);
      }

      setConfetti(generateConfettiBurst(48));
      soundEngine.playSecretUnlock();
      koiRef.current?.victoryShower(0.28, 0.74, 24);
      koiRef.current?.victoryShower(0.5, 0.68, 32);
      koiRef.current?.victoryShower(0.72, 0.74, 24);
    },
    [bestTimes, config.id, config.reward, elapsedMs]
  );

  const triggerLoss = useCallback(
    (nextBoard: CellState[][], hitRow: number, hitCol: number) => {
      finalizeLossBoard(nextBoard);
      setStatus('lost');
      setShockwaveKey(`${hitRow},${hitCol}`);
      setBoardShakeTick((t) => t + 1);
      soundEngine.playHurt();
      const pt = getCellOverlayPoint(hitRow, hitCol);
      koiRef.current?.explosion(pt.x, pt.y, '#f97316', 1.25, pt.normalized);
      koiRef.current?.explosion(pt.x, pt.y, '#ef4444', 0.9, pt.normalized);
      if (lossHitTimerRef.current !== null) {
        window.clearTimeout(lossHitTimerRef.current);
      }
      lossHitTimerRef.current = window.setTimeout(() => {
        lossHitTimerRef.current = null;
        soundEngine.playHit();
      }, 70);
    },
    [getCellOverlayPoint]
  );

  const cycleCellMark = useCallback(
    (row: number, col: number) => {
      if (status === 'won' || status === 'lost') return;
      const target = board[row]?.[col];
      if (!target || target.revealed) return;

      const nextBoard = cloneBoard(board);
      const cell = nextBoard[row][col];
      const nextMark: CellMark =
        cell.mark === 'none' ? 'flag' : cell.mark === 'flag' ? 'question' : 'none';
      cell.mark = nextMark;
      cell.radarMarked = false;

      setBoard(nextBoard);
      if (nextMark === 'flag') {
        soundEngine.playLampSwitch(true);
        const pt = getCellOverlayPoint(row, col);
        koiRef.current?.burst(pt.x, pt.y, '#facc15', {
          kind: 'starGlint',
          count: 8,
          speed: 82,
          normalized: pt.normalized,
        });
      } else {
        soundEngine.playLampSwitch(false);
      }
    },
    [board, getCellOverlayPoint, status]
  );

  const handleChordClick = useCallback(
    (row: number, col: number) => {
      if (status !== 'playing') return;
      const cell = board[row]?.[col];
      if (!cell || !cell.revealed || cell.adjacentMines <= 0) return;

      const neighbors = getNeighbors(row, col, config.rows, config.cols);
      let surroundingFlags = 0;
      const unflaggedUnrevealed: Array<[number, number]> = [];

      for (const [nr, nc] of neighbors) {
        const nCell = board[nr][nc];
        if (nCell.mark === 'flag') {
          surroundingFlags++;
        } else if (!nCell.revealed) {
          unflaggedUnrevealed.push([nr, nc]);
        }
      }

      if (unflaggedUnrevealed.length === 0) return;

      if (surroundingFlags !== cell.adjacentMines) {
        // Tactile nudge highlight on remaining unflagged neighbors
        const nextNudge = new Set<string>(unflaggedUnrevealed.map(([nr, nc]) => `${nr},${nc}`));
        setNudgeCells(nextNudge);
        soundEngine.playLampSwitch(false);
        if (nudgeTimerRef.current !== null) window.clearTimeout(nudgeTimerRef.current);
        nudgeTimerRef.current = window.setTimeout(() => {
          setNudgeCells(new Set());
          nudgeTimerRef.current = null;
        }, 280);
        return;
      }

      const nextBoard = cloneBoard(board);
      const batchId = ++revealBatchRef.current;
      const { revealedCount, hitMineAt } = revealFromOrigins(
        nextBoard,
        unflaggedUnrevealed,
        batchId
      );

      if (hitMineAt) {
        triggerLoss(nextBoard, hitMineAt[0], hitMineAt[1]);
        setBoard(nextBoard);
        return;
      }

      if (revealedCount > 0) {
        const pt = getCellOverlayPoint(row, col);
        if (revealedCount >= 4) {
          koiRef.current?.splash(
            pt.x,
            pt.y,
            '#38bdf8',
            Math.min(24, 12 + Math.floor(revealedCount / 2)),
            pt.normalized
          );
          koiRef.current?.burst(pt.x, pt.y, '#34d399', {
            kind: 'petal',
            count: 10,
            speed: 115,
            normalized: pt.normalized,
          });
        } else {
          koiRef.current?.burst(pt.x, pt.y, '#6ee7b7', {
            kind: 'petal',
            count: 6,
            speed: 85,
            normalized: pt.normalized,
          });
        }
        if (revealedCount >= 6) {
          soundEngine.playDoorOpen();
        } else {
          soundEngine.playClick();
        }
        if (checkWinCondition(nextBoard, config.mines)) {
          triggerVictory(nextBoard);
        }
        setBoard(nextBoard);
      }
    },
    [board, config.cols, config.mines, config.rows, getCellOverlayPoint, status, triggerLoss, triggerVictory]
  );

  const handleCellLeftClick = useCallback(
    (row: number, col: number) => {
      if (status === 'won' || status === 'lost') return;
      const cell = board[row]?.[col];
      if (!cell) return;

      // Chord-click always works when clicking an already revealed numbered cell
      if (cell.revealed) {
        handleChordClick(row, col);
        return;
      }

      // If Flag Mode toggle is active, left-click cycles flag/question mark
      if (flagMode) {
        cycleCellMark(row, col);
        return;
      }

      // Cannot directly left-click a flagged cell (prevents accidental detonation)
      if (cell.mark === 'flag') return;

      const nextBoard = cloneBoard(board);

      // Guaranteed Safe First-Click Opening!
      if (status === 'ready') {
        populateMinesWithSafeOpening(nextBoard, config.mines, row, col);
        startTimeRef.current = performance.now();
        setElapsedMs(0);
        setStatus('playing');
      }

      const batchId = ++revealBatchRef.current;
      const { revealedCount, hitMineAt } = revealFromOrigins(nextBoard, [[row, col]], batchId);

      if (hitMineAt) {
        triggerLoss(nextBoard, hitMineAt[0], hitMineAt[1]);
        setBoard(nextBoard);
        return;
      }

      if (revealedCount > 0) {
        const pt = getCellOverlayPoint(row, col);
        if (revealedCount >= 4) {
          koiRef.current?.splash(
            pt.x,
            pt.y,
            '#38bdf8',
            Math.min(26, 14 + Math.floor(revealedCount / 2)),
            pt.normalized
          );
          koiRef.current?.burst(pt.x, pt.y, '#34d399', {
            kind: 'petal',
            count: 10,
            speed: 120,
            normalized: pt.normalized,
          });
        } else {
          koiRef.current?.burst(pt.x, pt.y, '#6ee7b7', {
            kind: 'petal',
            count: 6,
            speed: 82,
            normalized: pt.normalized,
          });
        }
      }

      if (revealedCount >= 8) {
        soundEngine.playDoorOpen();
      } else if (revealedCount > 0) {
        soundEngine.playClick();
      }

      if (checkWinCondition(nextBoard, config.mines)) {
        triggerVictory(nextBoard);
      }

      setBoard(nextBoard);
    },
    [
      board,
      config.mines,
      cycleCellMark,
      flagMode,
      getCellOverlayPoint,
      handleChordClick,
      status,
      triggerLoss,
      triggerVictory,
    ]
  );

  const handleRadarHint = useCallback(() => {
    if (status === 'won' || status === 'lost') return;
    if (status === 'ready') {
      soundEngine.playClick();
      showToastTip('首击必定安全，先随意点开一格再启用雷达吧！');
      return;
    }

    const isFree = freeHintsLeft > 0;
    const currentCoins = getTownHoneyCoins();
    setCoins(currentCoins);

    if (!isFree && currentCoins < RADAR_HINT_COST) {
      soundEngine.playHurt();
      showToastTip(`蜜罐币不足！安全雷达需要 ${RADAR_HINT_COST} 🍯`);
      return;
    }

    // Prefer an unflagged real mine along the revealed frontier; fall back to any unflagged mine
    const frontierMines: Array<[number, number]> = [];
    const hiddenMines: Array<[number, number]> = [];
    const wrongFlags: Array<[number, number]> = [];

    for (let r = 0; r < config.rows; r++) {
      for (let c = 0; c < config.cols; c++) {
        const cell = board[r][c];
        if (cell.isMine && !cell.revealed && cell.mark !== 'flag') {
          const touchesRevealed = getNeighbors(r, c, config.rows, config.cols).some(
            ([nr, nc]) => board[nr][nc].revealed
          );
          if (touchesRevealed) {
            frontierMines.push([r, c]);
          } else {
            hiddenMines.push([r, c]);
          }
        } else if (!cell.isMine && cell.mark === 'flag') {
          wrongFlags.push([r, c]);
        }
      }
    }

    const targetPool = frontierMines.length > 0 ? frontierMines : hiddenMines;
    if (targetPool.length === 0) {
      if (wrongFlags.length > 0) {
        // Helpfully clear one misplaced flag instead of wasting coins
        const [wr, wc] = wrongFlags[Math.floor(Math.random() * wrongFlags.length)];
        const nextBoard = cloneBoard(board);
        nextBoard[wr][wc].mark = 'none';
        setBoard(nextBoard);
        setRadarFlashKey(`${wr},${wc}`);
        if (radarTimerRef.current !== null) window.clearTimeout(radarTimerRef.current);
        radarTimerRef.current = window.setTimeout(() => {
          setRadarFlashKey(null);
          radarTimerRef.current = null;
        }, 1200);
        if (isFree) {
          setFreeHintsLeft((n) => Math.max(0, n - 1));
        } else {
          setCoins(addTownHoneyCoins(-RADAR_HINT_COST));
        }
        soundEngine.playHeal();
        showToastTip('🔍 雷达发现了一枚误插的小旗，已帮你移除！');
        return;
      }
      soundEngine.playClick();
      showToastTip('所有地雷都已经精准标记好啦，直接翻开剩余安全格吧！');
      return;
    }

    const [mr, mc] = targetPool[Math.floor(Math.random() * targetPool.length)];
    const nextBoard = cloneBoard(board);
    nextBoard[mr][mc].mark = 'flag';
    nextBoard[mr][mc].radarMarked = true;
    setBoard(nextBoard);

    if (isFree) {
      setFreeHintsLeft((n) => Math.max(0, n - 1));
    } else {
      setCoins(addTownHoneyCoins(-RADAR_HINT_COST));
    }

    setRadarFlashKey(`${mr},${mc}`);
    if (radarTimerRef.current !== null) window.clearTimeout(radarTimerRef.current);
    radarTimerRef.current = window.setTimeout(() => {
      setRadarFlashKey(null);
      radarTimerRef.current = null;
    }, 1300);

    soundEngine.playHeal();
    const radarPt = getCellOverlayPoint(mr, mc);
    koiRef.current?.electricHit(radarPt.x, radarPt.y, '#22d3ee', 8, radarPt.normalized);
    koiRef.current?.burst(radarPt.x, radarPt.y, '#facc15', {
      kind: 'starGlint',
      count: 8,
      speed: 85,
      normalized: radarPt.normalized,
    });
    showToastTip(
      isFree
        ? '🔍 免费雷达锁定 1 颗真实地雷并已安全插旗！'
        : `🔍 消耗 ${RADAR_HINT_COST} 🍯，雷达已锁定 1 颗真实地雷！`
    );
  }, [board, config.cols, config.rows, freeHintsLeft, getCellOverlayPoint, showToastTip, status]);

  // Mascot mood & label
  const mascotInfo = useMemo(() => {
    if (status === 'won') {
      return { mood: 'win' as const, emoji: '😎', label: '胜利!' };
    }
    if (status === 'lost') {
      return { mood: 'boom' as const, emoji: '😵', label: '踩雷啦' };
    }
    if (isPressingCell || (status === 'playing' && remainingMines <= 3 && remainingMines >= 0)) {
      return { mood: 'tense' as const, emoji: '😮', label: '紧张' };
    }
    return { mood: 'focus' as const, emoji: '🦊', label: '专注' };
  }, [isPressingCell, remainingMines, status]);

  const nextDifficulty: DifficultyConfig | null = useMemo(() => {
    const idx = DIFFICULTIES.findIndex((d) => d.id === difficultyId);
    return idx >= 0 && idx < DIFFICULTIES.length - 1 ? DIFFICULTIES[idx + 1] : null;
  }, [difficultyId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2.5 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      {/* Scoped tactile keyframes for flood-fill ripples, shockwave, radar ping & confetti */}
      <style>{`
        @keyframes msCellRevealPop {
          0% {
            transform: scale(0.72);
            filter: brightness(1.38);
          }
          60% {
            transform: scale(1.06);
            filter: brightness(1.08);
          }
          100% {
            transform: scale(1);
            filter: brightness(1);
          }
        }
        @keyframes msBombShockwave {
          0% {
            transform: scale(0.35);
            opacity: 0.95;
            border-width: 5px;
          }
          100% {
            transform: scale(5.4);
            opacity: 0;
            border-width: 1px;
          }
        }
        @keyframes msBoardShake {
          0%, 100% { transform: translate(0, 0); }
          14% { transform: translate(-6px, -3px) rotate(-0.6deg); }
          28% { transform: translate(6px, 3px) rotate(0.6deg); }
          42% { transform: translate(-5px, 2px) rotate(-0.4deg); }
          56% { transform: translate(5px, -2px) rotate(0.4deg); }
          72% { transform: translate(-3px, 1px); }
          86% { transform: translate(2px, -1px); }
        }
        @keyframes msRadarPing {
          0% {
            transform: scale(0.75);
            opacity: 0.95;
          }
          100% {
            transform: scale(2.4);
            opacity: 0;
          }
        }
        @keyframes msConfettiFall {
          0% {
            transform: translate3d(0, -16px, 0) rotate(0deg) scale(0.8);
            opacity: 1;
          }
          18% {
            opacity: 1;
          }
          100% {
            transform: translate3d(var(--ms-drift-x, 20px), 340px, 0) rotate(var(--ms-rot, 360deg)) scale(1);
            opacity: 0;
          }
        }
        @keyframes msBannerPop {
          0% { transform: scale(0.84) translateY(10px); opacity: 0; }
          68% { transform: scale(1.03) translateY(-2px); opacity: 1; }
          100% { transform: scale(1) translateY(0); opacity: 1; }
        }
        .ms-cell-pop {
          animation: msCellRevealPop 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .ms-board-shake {
          animation: msBoardShake 0.42s ease-in-out both;
        }
        .ms-shockwave {
          animation: msBombShockwave 0.68s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .ms-radar-ring {
          animation: msRadarPing 0.72s ease-out infinite;
        }
        .ms-confetti {
          animation: msConfettiFall var(--ms-dur, 1.4s) cubic-bezier(0.2, 0.75, 0.35, 1) var(--ms-delay, 0ms) forwards;
        }
        .ms-banner-pop {
          animation: msBannerPop 0.34s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
      `}</style>

      <div
        ref={modalCardRef}
        className="stardew-wood relative flex max-h-[92vh] w-full max-w-[920px] flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Confetti Particle Layer on Victory */}
        {confetti.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
            {confetti.map((piece) => (
              <span
                key={piece.id}
                className="ms-confetti absolute top-4 block"
                style={
                  {
                    left: `${piece.leftPct}%`,
                    width: `${piece.shape === 'rect' ? piece.size * 1.45 : piece.size}px`,
                    height: `${piece.shape === 'rect' ? piece.size * 0.65 : piece.size}px`,
                    backgroundColor: piece.color,
                    border: '1px solid rgba(40,20,8,0.45)',
                    borderRadius: piece.shape === 'diamond' ? '1px' : '2px',
                    '--ms-drift-x': `${piece.driftX}px`,
                    '--ms-rot': `${piece.rotateDeg}deg`,
                    '--ms-delay': `${piece.delayMs}ms`,
                    '--ms-dur': `${piece.durationMs}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#c89454] bg-gradient-to-r from-[#f8dfac] via-[#fae7bf] to-[#f8dfac] px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#593318] bg-[#fef3c7] text-xl shadow-[0_2px_0_0_#593318]">
              💣
            </div>
            <div>
              <h2 className="text-base font-black text-[#3d2210] sm:text-lg">
                💣 福瑞像素扫雷
              </h2>
              <p className="text-[11px] font-semibold text-[#754822] sm:text-xs">
                首击必开安全岛 · 点击数字快速连开 · 通关赢取真实蜜罐币！
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="stardew-tag flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-black sm:text-sm">
              <span>🍯</span>
              <span className="tabular-nums">{coins}</span>
              <span className="hidden text-[11px] font-bold text-[#754822] sm:inline">蜜罐币</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="rounded-lg p-1.5 text-[#593318] transition-colors hover:bg-[#593318]/10"
              aria-label="关闭扫雷弹窗"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-[#fbf3df] p-3.5 sm:p-4">
          {/* Difficulty Selector Row */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DIFFICULTIES.map((diff) => {
              const active = diff.id === difficultyId;
              const best = bestTimes[diff.id];
              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    resetGame(diff.id);
                  }}
                  className={`group relative flex flex-col items-start rounded-xl border-2 px-3 py-2 text-left transition-all ${
                    active
                      ? `${diff.activeTabClass} shadow-[inset_0_2px_0_rgba(255,255,255,0.45),0_3px_0_0_#3d2210] -translate-y-0.5`
                      : 'border-[#c89454] bg-[#fff7e2] text-[#4c2c14] shadow-[0_2px_0_0_#b98344] hover:-translate-y-0.5 hover:bg-[#fff2ce]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-xs font-black sm:text-[13px]">
                      {diff.emoji} {diff.label}
                    </span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                        active
                          ? 'bg-black/20 text-white'
                          : 'border border-[#d8ad72] bg-[#fef3c7] text-[#854d0e]'
                      }`}
                    >
                      +{diff.reward}🍯
                    </span>
                  </div>
                  <div
                    className={`mt-0.5 flex w-full items-center justify-between text-[10px] font-bold ${
                      active ? 'opacity-90' : 'text-[#84552d]'
                    }`}
                  >
                    <span>
                      {diff.cols}×{diff.rows} · {diff.mines}雷
                    </span>
                    {best !== undefined && (
                      <span className="inline-flex items-center gap-0.5 tabular-nums">
                        <Trophy className="h-2.5 w-2.5" />
                        {formatBestTime(best)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Arcade HUD Bar: Mine Counter | Mascot Instant-Restart | Timer + Best */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#8c5a2b] bg-gradient-to-b from-[#eed4a1] to-[#e0bc7a] px-3 py-2 shadow-[inset_0_2px_0_rgba(255,250,230,0.7),0_3px_0_0_rgba(61,34,16,0.35)]">
            {/* Left LED: Remaining Mines */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#3d2210] bg-[#1c1310] px-3 py-1.5 shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]">
                <span className="text-sm">💣</span>
                <span
                  className={`font-mono text-lg font-black tracking-wider tabular-nums ${
                    remainingMines < 0 ? 'text-amber-400' : 'text-rose-400'
                  }`}
                >
                  {formatLedNumber(remainingMines)}
                </span>
              </div>
              <div className="hidden flex-col sm:flex">
                <span className="text-[10px] font-extrabold text-[#6b3e1b]">安全区进度</span>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <div className="h-2 w-20 overflow-hidden rounded-full border border-[#593318] bg-[#fff5d6]">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all duration-200"
                      style={{ width: `${clearProgressPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-black text-[#4c2c14] tabular-nums">
                    {clearProgressPct}%
                  </span>
                </div>
              </div>
            </div>

            {/* Center Mascot Button (Click to instant-restart!) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                resetGame();
              }}
              title="点击小狐狸立即重新开始 (快捷键 R)"
              className={`stardew-btn flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-black sm:text-sm ${
                status === 'won'
                  ? 'ring-2 ring-amber-300 ring-offset-1 ring-offset-[#e0bc7a]'
                  : status === 'lost'
                    ? 'ring-2 ring-rose-400 ring-offset-1 ring-offset-[#e0bc7a]'
                    : ''
              }`}
            >
              <PixelFoxMascot mood={mascotInfo.mood} />
              <div className="flex flex-col items-start leading-tight">
                <span className="text-xs font-black text-[#3d2210] sm:text-sm">
                  {mascotInfo.emoji} {mascotInfo.label}
                </span>
                <span className="flex items-center gap-0.5 text-[10px] font-bold text-[#7c4b22]">
                  <RotateCcw className="h-2.5 w-2.5" />
                  点我重开
                </span>
              </div>
            </button>

            {/* Right LED: Timer & Best Record */}
            <div className="flex items-center gap-2">
              {currentBest !== undefined && (
                <div className="hidden flex-col items-end sm:flex">
                  <span className="text-[10px] font-extrabold text-[#6b3e1b]">最佳纪录</span>
                  <span className="inline-flex items-center gap-1 text-xs font-black text-[#92400e] tabular-nums">
                    <Trophy className="h-3 w-3 text-amber-600" />
                    {formatBestTime(currentBest)}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#3d2210] bg-[#1c1310] px-3 py-1.5 shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]">
                <span className="text-sm">⏱️</span>
                <span className="font-mono text-lg font-black tracking-wider text-amber-300 tabular-nums">
                  {formatLedNumber(elapsedSecondsInt)}
                </span>
              </div>
            </div>
          </div>

          {/* Action Toolbar: Flag Mode Toggle + Safety Radar Hint + Dynamic Tip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* Toggleable Flag Mode Button */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setFlagMode((prev) => !prev);
                }}
                className={`flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black transition-all ${
                  flagMode
                    ? 'border-[#991b1b] bg-gradient-to-b from-[#fb7185] to-[#e11d48] text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.4),0_2px_0_0_#7f1d1d]'
                    : 'border-[#593318] bg-[#fff5d6] text-[#4c2c14] shadow-[0_2px_0_0_#593318] hover:bg-[#ffefc2]'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{flagMode ? '🚩 插旗模式：开启 (F)' : '🚩 插旗模式 (F)'}</span>
              </button>

              {/* Safety Radar Hint Button */}
              <button
                type="button"
                disabled={status === 'won' || status === 'lost'}
                onClick={handleRadarHint}
                className={`flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-black transition-all ${
                  status === 'won' || status === 'lost'
                    ? 'cursor-not-allowed border-[#b98344] bg-[#efe2c4] text-[#9b764e] opacity-60'
                    : freeHintsLeft > 0
                      ? 'border-[#0f766e] bg-gradient-to-b from-[#5eead4] to-[#14b8a6] text-[#042f2e] shadow-[inset_0_2px_0_rgba(255,255,255,0.5),0_2px_0_0_#115e59] hover:brightness-105'
                      : 'border-[#593318] bg-gradient-to-b from-[#fde68a] to-[#f59e0b] text-[#451a03] shadow-[inset_0_2px_0_rgba(255,255,255,0.5),0_2px_0_0_#593318] hover:brightness-105'
                }`}
              >
                <Radar className="h-3.5 w-3.5" />
                <span>
                  {freeHintsLeft > 0
                    ? `🔍 免费探测 1 格 (剩 ${freeHintsLeft} 次)`
                    : `🔍 雷达探测 1 格 (${RADAR_HINT_COST} 🍯)`}
                </span>
              </button>
            </div>

            {/* Live Toast / Controls Hint */}
            <div className="text-[11px] font-bold text-[#754822]">
              {statusTip ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/70 bg-amber-100 px-2.5 py-1 text-[#78350f]">
                  <Sparkles className="h-3 w-3 text-amber-600" />
                  {statusTip}
                </span>
              ) : (
                <span>
                  左键翻开 · 右键循环 <strong className="text-[#991b1b]">🚩/❓</strong> · 点击已翻数字自动连开
                </span>
              )}
            </div>
          </div>

          {/* Pixel Board Container */}
          <div className="relative flex flex-col items-center">
            <div
              key={boardShakeTick}
              className={`w-full overflow-x-auto rounded-2xl border-3 border-[#472711] bg-gradient-to-b ${config.boardFrameBg} p-3 shadow-[inset_0_4px_14px_rgba(0,0,0,0.55),0_4px_0_0_rgba(40,20,8,0.4)] ${
                status === 'lost' ? 'ms-board-shake' : ''
              }`}
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="flex min-w-fit justify-center">
                <div
                  ref={gridRef}
                  className="grid select-none rounded-lg border-2 border-black/45 bg-black/35 p-1"
                  style={{
                    gridTemplateColumns: `repeat(${config.cols}, ${config.cellSizePx}px)`,
                    gap: '2px',
                  }}
                >
                  {board.map((rowArr, r) =>
                    rowArr.map((cell, c) => {
                      const key = `${r},${c}`;
                      const isCheckerEven = (r + c) % 2 === 0;
                      const isNudged = nudgeCells.has(key);
                      const isRadarHit = radarFlashKey === key;
                      const isShockOrigin = shockwaveKey === key && cell.exploded;

                      let bgColor = isCheckerEven ? config.unrevealedEven : config.unrevealedOdd;
                      if (cell.revealed) {
                        if (cell.exploded) {
                          bgColor = '#ef4444';
                        } else if (cell.isMine) {
                          bgColor = '#fecaca';
                        } else {
                          bgColor = isCheckerEven ? config.revealedEven : config.revealedOdd;
                        }
                      } else if (cell.wrongFlag) {
                        bgColor = '#fca5a5';
                      }

                      const rippleDelayMs = Math.min(cell.rippleDist * 22, 340);

                      return (
                        <button
                          key={`${key}-${cell.revealed ? cell.revealBatch : 0}`}
                          type="button"
                          onMouseDown={(e) => {
                            if (
                              e.button === 0 &&
                              (status === 'ready' || status === 'playing') &&
                              !cell.revealed &&
                              !flagMode
                            ) {
                              setIsPressingCell(true);
                            }
                          }}
                          onClick={() => handleCellLeftClick(r, c)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            cycleCellMark(r, c);
                          }}
                          style={{
                            width: `${config.cellSizePx}px`,
                            height: `${config.cellSizePx}px`,
                            backgroundColor: bgColor,
                            animationDelay:
                              cell.revealed && !cell.isMine ? `${rippleDelayMs}ms` : undefined,
                          }}
                          className={`relative flex items-center justify-center rounded-[4px] font-black leading-none transition-transform duration-75 ${
                            config.fontSizeClass
                          } ${
                            cell.revealed
                              ? `border border-black/12 ${
                                  !cell.isMine ? 'ms-cell-pop' : ''
                                } ${
                                  cell.adjacentMines > 0 && status === 'playing'
                                    ? 'cursor-pointer hover:brightness-95'
                                    : 'cursor-default'
                                }`
                              : `cursor-pointer border-t-2 border-l-2 border-r-2 border-b-2 border-t-white/60 border-l-white/45 border-r-black/30 border-b-black/35 hover:brightness-110 active:translate-y-[1px] ${
                                  isNudged
                                    ? 'ring-2 ring-amber-300 brightness-125 scale-95'
                                    : ''
                                }`
                          }`}
                          aria-label={`第 ${r + 1} 行第 ${c + 1} 列`}
                        >
                          {/* Bomb Explosion Shockwave Ring */}
                          {isShockOrigin && (
                            <span className="ms-shockwave pointer-events-none absolute inset-0 z-20 rounded-full border-amber-300 bg-rose-500/25" />
                          )}

                          {/* Radar Ping Reticle Ring */}
                          {isRadarHit && (
                            <span className="ms-radar-ring pointer-events-none absolute inset-0 z-20 rounded-full border-2 border-cyan-300 shadow-[0_0_10px_#22d3ee]" />
                          )}

                          {/* Cell Content */}
                          {cell.revealed ? (
                            cell.isMine ? (
                              <span
                                className={
                                  cell.exploded
                                    ? 'scale-115 drop-shadow-[0_0_4px_rgba(254,240,138,0.9)]'
                                    : ''
                                }
                              >
                                {cell.exploded ? '💥' : '💣'}
                              </span>
                            ) : cell.adjacentMines > 0 ? (
                              <span
                                style={{ color: NUMBER_COLORS[cell.adjacentMines] ?? '#1e293b' }}
                                className="font-mono font-black drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]"
                              >
                                {cell.adjacentMines}
                              </span>
                            ) : null
                          ) : cell.wrongFlag ? (
                            <span className="relative flex items-center justify-center">
                              <span className="opacity-45">🚩</span>
                              <span className="absolute text-xs font-black text-rose-700">✖</span>
                            </span>
                          ) : cell.mark === 'flag' ? (
                            <span
                              className={`drop-shadow-[0_1px_0_rgba(0,0,0,0.35)] ${
                                cell.radarMarked ? 'animate-pulse' : ''
                              }`}
                            >
                              🚩
                            </span>
                          ) : cell.mark === 'question' ? (
                            <span className="font-black text-amber-950 drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
                              ❓
                            </span>
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Victory / Loss Result Banner */}
            {(status === 'won' || status === 'lost') && (
              <div
                className={`ms-banner-pop mt-3 flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 shadow-[0_4px_0_0_rgba(40,20,8,0.35)] ${
                  status === 'won'
                    ? 'border-[#b45309] bg-gradient-to-r from-[#fef3c7] via-[#fde68a] to-[#fef3c7] text-[#451a03]'
                    : 'border-[#991b1b] bg-gradient-to-r from-[#fee2e2] via-[#fecaca] to-[#fee2e2] text-[#7f1d1d]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-current/25 bg-white/75 text-2xl">
                    {status === 'won' ? '🎉' : '💥'}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black sm:text-base">
                        {status === 'won'
                          ? `完美排雷！征服【${config.emoji} ${config.label}】！`
                          : '哎呀！踩到隐藏的地雷啦！'}
                      </span>
                      {status === 'won' && isNewRecord && (
                        <span className="rounded-full border border-amber-600 bg-amber-400 px-2 py-0.5 text-[10px] font-black text-[#451a03]">
                          ✨ 新纪录!
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs font-bold opacity-85">
                      {status === 'won' ? (
                        <>
                          耗时 <strong className="tabular-nums">{formatBestTime(elapsedMs / 1000)}</strong>
                          {lastReward !== null && (
                            <>
                              {' '}
                              · 获得 <strong className="text-[#92400e]">+{lastReward} 🍯 蜜罐币</strong>（已同步存入小镇钱包）
                            </>
                          )}
                        </>
                      ) : (
                        '别灰心！标记错了的旗子已标红 ✖，再开一局首击依旧必开安全岛！'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      resetGame();
                    }}
                    className="stardew-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black sm:text-sm"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>再来一局</span>
                  </button>

                  {status === 'won' && nextDifficulty && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        resetGame(nextDifficulty.id);
                      }}
                      className="flex items-center gap-1.5 rounded-xl border-2 border-[#4c1d95] bg-gradient-to-b from-[#a78bfa] to-[#7c3aed] px-3.5 py-2 text-xs font-black text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.4),0_3px_0_0_#3b0764] transition-transform hover:-translate-y-0.5 sm:text-sm"
                    >
                      <span>
                        挑战 {nextDifficulty.emoji} {nextDifficulty.label} (+{nextDifficulty.reward}🍯)
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
