import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Crown,
  Lightbulb,
  Lock,
  RotateCcw,
  Sparkles,
  Star,
  Unlock,
  X,
} from 'lucide-react';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon } from './PixelUiIcons';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

// ---------------------------------------------------------------------------
// Props & Persistent Progress Storage
// ---------------------------------------------------------------------------

interface FurryCipherVaultModalProps {
  open: boolean;
  onClose: () => void;
}

const VAULT_STORAGE_KEY = 'dongdong_cipher_vault_v1';
const GRAND_MASTER_BONUS = 60;

interface VaultSaveState {
  clearedIds: number[];
  bestStars: Record<number, number>;
  totalClears: number;
  grandMasterClaimed: boolean;
}

const DEFAULT_VAULT_SAVE: VaultSaveState = {
  clearedIds: [],
  bestStars: {},
  totalClears: 0,
  grandMasterClaimed: false,
};

function loadVaultSave(): VaultSaveState {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_VAULT_SAVE, clearedIds: [], bestStars: {} };
  }
  try {
    const storage = window.localStorage;
    if (!storage) {
      return { ...DEFAULT_VAULT_SAVE, clearedIds: [], bestStars: {} };
    }
    const raw = storage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VAULT_SAVE, clearedIds: [], bestStars: {} };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_VAULT_SAVE, clearedIds: [], bestStars: {} };
    }
    const clearedSet = new Set<number>();
    if (Array.isArray(parsed.clearedIds)) {
      for (const item of parsed.clearedIds) {
        if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 6) {
          clearedSet.add(item);
        }
      }
    }
    const bestStars: Record<number, number> = {};
    if (parsed.bestStars && typeof parsed.bestStars === 'object' && !Array.isArray(parsed.bestStars)) {
      for (const [k, v] of Object.entries(parsed.bestStars as Record<string, unknown>)) {
        const id = Number(k);
        if (Number.isInteger(id) && id >= 1 && id <= 6 && typeof v === 'number' && Number.isFinite(v)) {
          bestStars[id] = Math.max(1, Math.min(3, Math.floor(v)));
        }
      }
    }
    const totalClears =
      typeof parsed.totalClears === 'number' && Number.isFinite(parsed.totalClears)
        ? Math.max(0, Math.floor(parsed.totalClears))
        : clearedSet.size;
    const grandMasterClaimed = parsed.grandMasterClaimed === true;
    return {
      clearedIds: Array.from(clearedSet).sort((a, b) => a - b),
      bestStars,
      totalClears,
      grandMasterClaimed,
    };
  } catch {
    return { ...DEFAULT_VAULT_SAVE, clearedIds: [], bestStars: {} };
  }
}

function saveVaultSave(state: VaultSaveState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    storage.setItem(VAULT_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Chamber Metadata
// ---------------------------------------------------------------------------

interface ChamberMeta {
  readonly id: 1 | 2 | 3 | 4 | 5 | 6;
  readonly shortName: string;
  readonly title: string;
  readonly subtitle: string;
  readonly difficultyLabel: string;
  readonly difficultyStars: number;
  readonly firstClearCoins: number;
  readonly ruleSummary: string;
}

const CHAMBERS: readonly ChamberMeta[] = [
  {
    id: 1,
    shortName: '樱花点灯',
    title: '第 1 室 · 樱花符文点灯阵',
    subtitle: 'Lights Out 3×3 神社灵阵',
    difficultyLabel: '★',
    difficultyStars: 1,
    firstClearCoins: 15,
    ruleSummary: '点击任意石板会同时翻转自身与上下左右相邻石板的明暗状态，点亮全部 9 枚樱花符文即可解锁！',
  },
  {
    id: 2,
    shortName: '柯基密码',
    title: '第 2 室 · 柯基密码破译锁',
    subtitle: '4 槽福瑞符文逻辑推理',
    difficultyLabel: '★★',
    difficultyStars: 2,
    firstClearCoins: 20,
    ruleSummary: '在 8 次机会内破译 4 位无重复福瑞符文密码。绿标=位置与符文全对，黄标=符文存在但位置不对。',
  },
  {
    id: 3,
    shortName: '晶镜激光',
    title: '第 3 室 · 晶镜激光折射阵',
    subtitle: '6×6 实时星光光路折射',
    difficultyLabel: '★★★',
    difficultyStars: 3,
    firstClearCoins: 25,
    ruleSummary: '点击画布上的 45° 晶镜（/ 或 \\）切换偏转角度，让青色星光同时贯穿点亮全部 2 颗黄金晶核！',
  },
  {
    id: 4,
    shortName: '山泉引流',
    title: '第 4 室 · 山泉管道引流阵',
    subtitle: '4×4 像素石渠旋转连通',
    difficultyLabel: '★★★',
    difficultyStars: 3,
    firstClearCoins: 25,
    ruleSummary: '点击石渠砖块顺时针旋转 90°，绕开青苔巨石，将左上山泉的碧波引流至右下星莲！',
  },
  {
    id: 5,
    shortName: '耦合齿轮',
    title: '第 5 室 · 星月耦合齿轮盘',
    subtitle: '4 轮 6 刻度联动机关锁',
    difficultyLabel: '★★★★',
    difficultyStars: 4,
    firstClearCoins: 30,
    ruleSummary: '点击任一黄铜齿轮会让自身与联动齿轮同时顺时针前进 1 格，将全部 4 个表盘对齐 12 点【☾ 新月】！',
  },
  {
    id: 6,
    shortName: '深渊棱镜',
    title: '第 6 室 · 深渊双色棱镜密室',
    subtitle: '7×7 星门跃迁终极光路',
    difficultyLabel: '★★★★★',
    difficultyStars: 5,
    firstClearCoins: 35,
    ruleSummary: '终极试炼！利用紫色星门（A ⇄ B）跃迁光束跨越中轴黑曜石巨墙，一束星光贯穿 2 枚紫晶秘核！',
  },
] as const;

// ---------------------------------------------------------------------------
// Chamber 1: Lights Out 3x3 Helpers (Exact GF(2) Solver)
// ---------------------------------------------------------------------------

// Guaranteed 3-click solvable initial state constructed by toggling (0,1), (1,0), (2,2) from all-lit:
// Row 0: [true, false, false]
// Row 1: [false, true, false]
// Row 2: [false, false, false]
const C1_SCRAMBLE_MOVES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
  [2, 2],
];

function applyLightsOutClick(grid: boolean[], idx: number): boolean[] {
  const next = grid.slice();
  const r = Math.floor(idx / 3);
  const c = idx % 3;
  const targets: Array<[number, number]> = [
    [r, c],
    [r - 1, c],
    [r + 1, c],
    [r, c - 1],
    [r, c + 1],
  ];
  for (const [tr, tc] of targets) {
    if (tr >= 0 && tr < 3 && tc >= 0 && tc < 3) {
      const ti = tr * 3 + tc;
      next[ti] = !next[ti];
    }
  }
  return next;
}

function createInitialLightsOutGrid(): boolean[] {
  let grid = Array<boolean>(9).fill(true);
  for (const [r, c] of C1_SCRAMBLE_MOVES) {
    grid = applyLightsOutClick(grid, r * 3 + c);
  }
  return grid;
}

/**
 * Exact minimum-click solver over all 2^9 = 512 button combinations.
 * Because the 3x3 Lights Out toggle matrix is invertible over GF(2),
 * every reachable board state has a unique exact solution.
 */
function solveLightsOut3x3(grid: boolean[]): number[] {
  let bestMoves: number[] | null = null;
  for (let mask = 0; mask < 512; mask++) {
    const sim = grid.slice();
    const moves: number[] = [];
    for (let i = 0; i < 9; i++) {
      if ((mask & (1 << i)) !== 0) {
        moves.push(i);
        const r = Math.floor(i / 3);
        const c = i % 3;
        sim[i] = !sim[i];
        if (r > 0) sim[(r - 1) * 3 + c] = !sim[(r - 1) * 3 + c];
        if (r < 2) sim[(r + 1) * 3 + c] = !sim[(r + 1) * 3 + c];
        if (c > 0) sim[r * 3 + (c - 1)] = !sim[r * 3 + (c - 1)];
        if (c < 2) sim[r * 3 + (c + 1)] = !sim[r * 3 + (c + 1)];
      }
    }
    if (sim.every(Boolean)) {
      if (!bestMoves || moves.length < bestMoves.length) {
        bestMoves = moves;
      }
    }
  }
  return bestMoves ?? [];
}

// ---------------------------------------------------------------------------
// Chamber 2: Mastermind 4-Rune Code Helpers
// ---------------------------------------------------------------------------

interface RuneOption {
  readonly id: number;
  readonly name: string;
  readonly accent: string;
}

const MASTERMIND_RUNES: readonly RuneOption[] = [
  { id: 0, name: '灵狐', accent: 'border-[#c2410c] bg-[#ffedd5] text-[#7c2d12]' },
  { id: 1, name: '星猫', accent: 'border-[#0369a1] bg-[#e0f2fe] text-[#0c4a6e]' },
  { id: 2, name: '柯基', accent: 'border-[#b45309] bg-[#fef3c7] text-[#78350f]' },
  { id: 3, name: '月兔', accent: 'border-[#be185d] bg-[#fce7f3] text-[#831843]' },
  { id: 4, name: '团子', accent: 'border-[#15803d] bg-[#dcfce7] text-[#14532d]' },
  { id: 5, name: '天龙', accent: 'border-[#6b3d1e] bg-[#f3e4c6] text-[#3b210e]' },
] as const;

/** Crisp 16x16 pixel-art furry rune emblems for Chamber 2 Mastermind */
function MastermindRuneSprite({ id, size = 22 }: { id: number; size?: number }) {
  const renderArt = () => {
    switch (id) {
      case 0: // 灵狐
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
      case 1: // 星猫
        return (
          <>
            <rect x="2" y="2" width="3" height="4" fill="#0f172a" />
            <rect x="11" y="2" width="3" height="4" fill="#0f172a" />
            <rect x="3" y="3" width="1" height="2" fill="#bae6fd" />
            <rect x="12" y="3" width="1" height="2" fill="#bae6fd" />
            <rect x="2" y="5" width="12" height="9" fill="#0f172a" />
            <rect x="3" y="6" width="10" height="7" fill="#38bdf8" />
            <rect x="5" y="8" width="2" height="2" fill="#fef08a" />
            <rect x="9" y="8" width="2" height="2" fill="#fef08a" />
            <rect x="7" y="10" width="2" height="1" fill="#f472b6" />
          </>
        );
      case 2: // 柯基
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
      case 3: // 月兔
        return (
          <>
            <rect x="4" y="1" width="3" height="6" fill="#2a170b" />
            <rect x="9" y="1" width="3" height="6" fill="#2a170b" />
            <rect x="5" y="2" width="1" height="4" fill="#f9a8d4" />
            <rect x="10" y="2" width="1" height="4" fill="#f9a8d4" />
            <rect x="3" y="6" width="10" height="8" fill="#2a170b" />
            <rect x="4" y="7" width="8" height="6" fill="#fdf2f8" />
            <rect x="5" y="9" width="2" height="2" fill="#db2777" />
            <rect x="9" y="9" width="2" height="2" fill="#db2777" />
            <rect x="7" y="11" width="2" height="1" fill="#f472b6" />
          </>
        );
      case 4: // 团子
        return (
          <>
            <rect x="2" y="2" width="4" height="4" fill="#064e3b" />
            <rect x="10" y="2" width="4" height="4" fill="#064e3b" />
            <rect x="2" y="5" width="12" height="9" fill="#064e3b" />
            <rect x="3" y="6" width="10" height="7" fill="#ecfdf5" />
            <rect x="4" y="8" width="3" height="3" fill="#064e3b" />
            <rect x="9" y="8" width="3" height="3" fill="#064e3b" />
            <rect x="5" y="9" width="1" height="1" fill="#34d399" />
            <rect x="10" y="9" width="1" height="1" fill="#34d399" />
            <rect x="7" y="11" width="2" height="1" fill="#064e3b" />
          </>
        );
      default: // 天龙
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
    }
  };
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="pointer-events-none inline-block shrink-0 align-middle"
    >
      {renderArt()}
    </svg>
  );
}

const MASTERMIND_MAX_ATTEMPTS = 8;

interface MastermindAttempt {
  readonly guess: readonly [number, number, number, number];
  readonly exact: number;
  readonly misplaced: number;
}

function generateMastermindSecret(): [number, number, number, number] {
  const pool = [0, 1, 2, 3, 4, 5];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return [pool[0], pool[1], pool[2], pool[3]];
}

function evaluateMastermindGuess(
  secret: readonly number[],
  guess: readonly number[]
): { exact: number; misplaced: number } {
  let exact = 0;
  let misplaced = 0;
  for (let i = 0; i < 4; i++) {
    if (guess[i] === secret[i]) {
      exact++;
    } else if (secret.includes(guess[i])) {
      misplaced++;
    }
  }
  return { exact, misplaced };
}

// ---------------------------------------------------------------------------
// Chambers 3 & 6: HiDPI Ray-Tracing Laser Puzzle Engine (Crisp Layered Glow)
// ---------------------------------------------------------------------------

type BeamDir = 0 | 1 | 2 | 3; // 0=UP, 1=RIGHT, 2=DOWN, 3=LEFT
type MirrorSlash = '/' | '\\';

const DIR_DR: readonly [number, number, number, number] = [-1, 0, 1, 0];
const DIR_DC: readonly [number, number, number, number] = [0, 1, 0, -1];

function reflectBeam(dir: BeamDir, slash: MirrorSlash): BeamDir {
  if (slash === '/') {
    // '/' goes bottom-left to top-right:
    // UP(0)->RIGHT(1), RIGHT(1)->UP(0), DOWN(2)->LEFT(3), LEFT(3)->DOWN(2)
    if (dir === 0) return 1;
    if (dir === 1) return 0;
    if (dir === 2) return 3;
    return 2;
  }
  // '\\' goes top-left to bottom-right:
  // UP(0)->LEFT(3), LEFT(3)->UP(0), DOWN(2)->RIGHT(1), RIGHT(1)->DOWN(2)
  if (dir === 0) return 3;
  if (dir === 3) return 0;
  if (dir === 2) return 1;
  return 2;
}

interface MirrorDef {
  readonly id: string;
  readonly r: number;
  readonly c: number;
  readonly initial: MirrorSlash;
  readonly solution: MirrorSlash;
}

interface PortalPairDef {
  readonly a: { readonly r: number; readonly c: number };
  readonly b: { readonly r: number; readonly c: number };
}

interface LaserLevelDef {
  readonly gridSize: number;
  readonly emitter: { readonly r: number; readonly c: number; readonly dir: BeamDir };
  readonly walls: ReadonlyArray<readonly [number, number]>;
  readonly receivers: ReadonlyArray<{ readonly id: string; readonly r: number; readonly c: number; readonly label: string }>;
  readonly mirrors: readonly MirrorDef[];
  readonly portal?: PortalPairDef;
  readonly beamColor: string;
  readonly beamGlow: string;
  readonly receiverColor: string;
  readonly receiverGlow: string;
  readonly parMoves: number;
}

/**
 * Chamber 3 (6x6) Mathematical Path Verification:
 * Emitter: (0,0) shooting RIGHT (dir=1)
 * 1. (0,0) -> (0,1) -> (0,2) -> (0,3) -> (0,4)
 * 2. M1 at (0,4) = '\': RIGHT -> DOWN
 * 3. (0,4) -> (1,4) [Receiver R1 HIT! Translucent crystal continues DOWN] -> (2,4)
 * 4. M2 at (2,4) = '/': DOWN -> LEFT
 * 5. (2,4) -> (2,3) -> (2,2) -> (2,1)
 * 6. M3 at (2,1) = '/': LEFT -> DOWN
 * 7. (2,1) -> (3,1) -> (4,1) -> (5,1)
 * 8. M4 at (5,1) = '\': DOWN -> RIGHT
 * 9. (5,1) -> (5,2) -> (5,3) -> (5,4)
 * 10. M5 at (5,4) = '/': RIGHT -> UP
 * 11. (5,4) -> (4,4) -> (3,4)
 * 12. M6 at (3,4) = '/': UP -> RIGHT
 * 13. (3,4) -> (3,5) [Receiver R2 HIT!] -> exits right edge
 * Walls: (1,1), (1,2), (3,2), (4,3), (1,5), (0,5) — zero overlap with path.
 * Initial scrambled state flips 4 mirrors (M1, M2, M4, M6) -> optimal solution = 4 clicks.
 */
const CHAMBER3_LASER_LEVEL: LaserLevelDef = {
  gridSize: 6,
  emitter: { r: 0, c: 0, dir: 1 },
  walls: [
    [1, 1],
    [1, 2],
    [3, 2],
    [4, 3],
    [1, 5],
    [0, 5],
  ],
  receivers: [
    { id: 'R1', r: 1, c: 4, label: '金核 I' },
    { id: 'R2', r: 3, c: 5, label: '金核 II' },
  ],
  mirrors: [
    { id: 'M1', r: 0, c: 4, initial: '/', solution: '\\' },
    { id: 'M2', r: 2, c: 4, initial: '\\', solution: '/' },
    { id: 'M3', r: 2, c: 1, initial: '/', solution: '/' },
    { id: 'M4', r: 5, c: 1, initial: '/', solution: '\\' },
    { id: 'M5', r: 5, c: 4, initial: '/', solution: '/' },
    { id: 'M6', r: 3, c: 4, initial: '\\', solution: '/' },
  ],
  beamColor: '#38f8ff',
  beamGlow: 'rgba(34, 211, 238, 0.35)',
  receiverColor: '#fbbf24',
  receiverGlow: 'rgba(251, 191, 36, 0.42)',
  parMoves: 6,
};

/**
 * Chamber 6 (7x7 Finale with Violet Star Portals A <-> B) Mathematical Path Verification:
 * Solid Obsidian Barrier divides chamber down column c=3: (0,3) through (6,3).
 * Emitter: (0,0) shooting DOWN (dir=2)
 * Left Half (c = 0..2):
 * 1. (0,0) -> (1,0) -> (2,0) -> (3,0) -> (4,0) -> (5,0)
 * 2. M1 at (5,0) = '\': DOWN -> RIGHT
 * 3. (5,0) -> (5,1) -> (5,2)
 * 4. M2 at (5,2) = '/': RIGHT -> UP
 * 5. (5,2) -> (4,2) -> (3,2) [Amethyst Core R1 HIT! Continues UP] -> (2,2)
 * 6. M3 at (2,2) = '\': UP -> LEFT
 * 7. (2,2) -> (2,1)
 * 8. M4 at (2,1) = '\': LEFT -> UP
 * 9. (2,1) -> (1,1) [Star Portal A entered going UP -> teleports to Star Portal B at (5,4) exiting UP!]
 * Right Half (c = 4..6):
 * 10. (5,4) -> (4,4) -> (3,4) -> (2,4) -> (1,4)
 * 11. M5 at (1,4) = '/': UP -> RIGHT
 * 12. (1,4) -> (1,5) -> (1,6)
 * 13. M6 at (1,6) = '\': RIGHT -> DOWN
 * 14. (1,6) -> (2,6) -> (3,6)
 * 15. M7 at (3,6) = '/': DOWN -> LEFT
 * 16. (3,6) -> (3,5)
 * 17. M8 at (3,5) = '/': LEFT -> DOWN
 * 18. (3,5) -> (4,5) -> (5,5) [Amethyst Core R2 HIT! Continues DOWN] -> stops at wall (6,5)
 * All extra walls (0,2), (3,1), (6,1), (0,5), (4,6), (6,5) have zero conflict with path.
 * Initial scrambled state flips 6 mirrors (M1, M3, M4, M5, M6, M8) -> optimal solution = 6 clicks.
 */
const CHAMBER6_LASER_LEVEL: LaserLevelDef = {
  gridSize: 7,
  emitter: { r: 0, c: 0, dir: 2 },
  walls: [
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 3],
    [4, 3],
    [5, 3],
    [6, 3],
    [0, 2],
    [3, 1],
    [6, 1],
    [0, 5],
    [4, 6],
    [6, 5],
  ],
  receivers: [
    { id: 'R1', r: 3, c: 2, label: '紫晶 I' },
    { id: 'R2', r: 5, c: 5, label: '紫晶 II' },
  ],
  mirrors: [
    { id: 'M1', r: 5, c: 0, initial: '/', solution: '\\' },
    { id: 'M2', r: 5, c: 2, initial: '/', solution: '/' },
    { id: 'M3', r: 2, c: 2, initial: '/', solution: '\\' },
    { id: 'M4', r: 2, c: 1, initial: '/', solution: '\\' },
    { id: 'M5', r: 1, c: 4, initial: '\\', solution: '/' },
    { id: 'M6', r: 1, c: 6, initial: '/', solution: '\\' },
    { id: 'M7', r: 3, c: 6, initial: '/', solution: '/' },
    { id: 'M8', r: 3, c: 5, initial: '\\', solution: '/' },
  ],
  portal: {
    a: { r: 1, c: 1 },
    b: { r: 5, c: 4 },
  },
  beamColor: '#e879f9',
  beamGlow: 'rgba(217, 70, 239, 0.36)',
  receiverColor: '#c084fc',
  receiverGlow: 'rgba(192, 132, 252, 0.45)',
  parMoves: 8,
};

interface BeamSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly teleported: boolean;
}

interface LaserTraceResult {
  readonly segments: BeamSegment[];
  readonly sparkles: Array<{ readonly x: number; readonly y: number; readonly kind: 'reflect' | 'portal' | 'hit' | 'wall' }>;
  readonly litReceivers: Set<string>;
}

const LASER_CANVAS_SIZE = 420;

function traceLaserBeam(level: LaserLevelDef, mirrorMap: Record<string, MirrorSlash>): LaserTraceResult {
  const n = level.gridSize;
  const cell = LASER_CANVAS_SIZE / n;
  const center = (r: number, c: number) => ({
    x: c * cell + cell * 0.5,
    y: r * cell + cell * 0.5,
  });

  const wallSet = new Set(level.walls.map(([r, c]) => `${r},${c}`));
  const mirrorByPos = new Map<string, MirrorDef>();
  for (const m of level.mirrors) {
    mirrorByPos.set(`${m.r},${m.c}`, m);
  }
  const receiverByPos = new Map<string, string>();
  for (const rec of level.receivers) {
    receiverByPos.set(`${rec.r},${rec.c}`, rec.id);
  }

  const segments: BeamSegment[] = [];
  const sparkles: Array<{ x: number; y: number; kind: 'reflect' | 'portal' | 'hit' | 'wall' }> = [];
  const litReceivers = new Set<string>();
  const visitedStates = new Set<string>();

  let r = level.emitter.r;
  let c = level.emitter.c;
  let dir: BeamDir = level.emitter.dir;
  let teleported = false;
  let steps = 0;
  const MAX_STEPS = 80;

  while (steps < MAX_STEPS) {
    steps++;
    const stateKey = `${r},${c},${dir}`;
    if (visitedStates.has(stateKey)) break;
    visitedStates.add(stateKey);

    const nr = r + DIR_DR[dir];
    const nc = c + DIR_DC[dir];
    const fromPt = center(r, c);

    // Exits board edge
    if (nr < 0 || nr >= n || nc < 0 || nc >= n) {
      const edgeX = fromPt.x + DIR_DC[dir] * (cell * 0.5);
      const edgeY = fromPt.y + DIR_DR[dir] * (cell * 0.5);
      segments.push({ x1: fromPt.x, y1: fromPt.y, x2: edgeX, y2: edgeY, teleported });
      sparkles.push({ x: edgeX, y: edgeY, kind: 'wall' });
      break;
    }

    const posKey = `${nr},${nc}`;
    const toPt = center(nr, nc);

    // Hits solid obsidian pillar
    if (wallSet.has(posKey)) {
      const hitX = fromPt.x + DIR_DC[dir] * (cell * 0.5);
      const hitY = fromPt.y + DIR_DR[dir] * (cell * 0.5);
      segments.push({ x1: fromPt.x, y1: fromPt.y, x2: hitX, y2: hitY, teleported });
      sparkles.push({ x: hitX, y: hitY, kind: 'wall' });
      break;
    }

    // Travels into next cell center
    segments.push({ x1: fromPt.x, y1: fromPt.y, x2: toPt.x, y2: toPt.y, teleported });
    r = nr;
    c = nc;

    // Checks crystal receiver (translucent resonator: illuminates and passes through!)
    const recId = receiverByPos.get(posKey);
    if (recId) {
      litReceivers.add(recId);
      sparkles.push({ x: toPt.x, y: toPt.y, kind: 'hit' });
    }

    // Checks mirror reflection
    const mirror = mirrorByPos.get(posKey);
    if (mirror) {
      const slash = mirrorMap[mirror.id] ?? mirror.initial;
      dir = reflectBeam(dir, slash);
      sparkles.push({ x: toPt.x, y: toPt.y, kind: 'reflect' });
      continue;
    }

    // Checks Star Portal teleportation (A <-> B)
    if (level.portal) {
      const { a, b } = level.portal;
      if (r === a.r && c === a.c) {
        sparkles.push({ x: toPt.x, y: toPt.y, kind: 'portal' });
        r = b.r;
        c = b.c;
        const bPt = center(b.r, b.c);
        sparkles.push({ x: bPt.x, y: bPt.y, kind: 'portal' });
        teleported = true;
        continue;
      }
      if (r === b.r && c === b.c) {
        sparkles.push({ x: toPt.x, y: toPt.y, kind: 'portal' });
        r = a.r;
        c = a.c;
        const aPt = center(a.r, a.c);
        sparkles.push({ x: aPt.x, y: aPt.y, kind: 'portal' });
        teleported = true;
        continue;
      }
    }
  }

  return { segments, sparkles, litReceivers };
}

function createInitialMirrors(level: LaserLevelDef): Record<string, MirrorSlash> {
  const out: Record<string, MirrorSlash> = {};
  for (const m of level.mirrors) {
    out[m.id] = m.initial;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Chamber 4: 4x4 Pixel Aqueduct Pipe Rotation Helpers
// ---------------------------------------------------------------------------

type PipeKind = 'I' | 'L' | 'rock';

interface PipeCellDef {
  readonly r: number;
  readonly c: number;
  readonly kind: PipeKind;
  readonly initRot: number; // 0..3 clockwise 90-degree turns
  readonly solRot: number;
}

// Bitmask: N=1, E=2, S=4, W=8
const PIPE_N = 1;
const PIPE_E = 2;
const PIPE_S = 4;
const PIPE_W = 8;

function getPipeMask(kind: PipeKind, rot: number): number {
  if (kind === 'rock') return 0;
  const r = ((rot % 4) + 4) % 4;
  if (kind === 'I') {
    return r % 2 === 0 ? PIPE_N | PIPE_S : PIPE_E | PIPE_W;
  }
  // 'L': rot=0 -> N+E, rot=1 -> E+S, rot=2 -> S+W, rot=3 -> W+N
  if (r === 0) return PIPE_N | PIPE_E;
  if (r === 1) return PIPE_E | PIPE_S;
  if (r === 2) return PIPE_S | PIPE_W;
  return PIPE_W | PIPE_N;
}

/**
 * Guaranteed unique winding solution path (9 tiles):
 * (0,0)[SRC E] -> (0,1)[W+S] -> (1,1)[N+E] -> (1,2)[W+E] -> (1,3)[W+S]
 *   -> (2,3)[N+W] -> (2,2)[E+S] -> (3,2)[N+E] -> (3,3)[DST W]
 * Boulders at (0,2) and (2,1) block shortcuts; L-elbows at (1,0), (1,1), (2,3) prevent bypasses.
 */
const CHAMBER4_PIPE_DEFS: readonly PipeCellDef[] = [
  // Row 0
  { r: 0, c: 0, kind: 'I', initRot: 0, solRot: 1 },
  { r: 0, c: 1, kind: 'L', initRot: 0, solRot: 2 },
  { r: 0, c: 2, kind: 'rock', initRot: 0, solRot: 0 },
  { r: 0, c: 3, kind: 'L', initRot: 1, solRot: 2 },
  // Row 1
  { r: 1, c: 0, kind: 'L', initRot: 2, solRot: 0 },
  { r: 1, c: 1, kind: 'L', initRot: 2, solRot: 0 },
  { r: 1, c: 2, kind: 'I', initRot: 0, solRot: 1 },
  { r: 1, c: 3, kind: 'L', initRot: 3, solRot: 2 },
  // Row 2
  { r: 2, c: 0, kind: 'I', initRot: 1, solRot: 0 },
  { r: 2, c: 1, kind: 'rock', initRot: 0, solRot: 0 },
  { r: 2, c: 2, kind: 'L', initRot: 3, solRot: 1 },
  { r: 2, c: 3, kind: 'L', initRot: 1, solRot: 3 },
  // Row 3
  { r: 3, c: 0, kind: 'L', initRot: 3, solRot: 0 },
  { r: 3, c: 1, kind: 'I', initRot: 0, solRot: 1 },
  { r: 3, c: 2, kind: 'L', initRot: 2, solRot: 0 },
  { r: 3, c: 3, kind: 'I', initRot: 0, solRot: 1 },
];

const CHAMBER4_SOLUTION_PATH: readonly number[] = [0, 1, 5, 6, 7, 11, 10, 14, 15];

function computeWetPipes(rots: readonly number[]): Set<number> {
  const wet = new Set<number>([0]); // (0,0) Spring is always water-filled
  const queue: number[] = [0];
  const dirs: ReadonlyArray<{ dr: number; dc: number; bit: number; opp: number }> = [
    { dr: -1, dc: 0, bit: PIPE_N, opp: PIPE_S },
    { dr: 0, dc: 1, bit: PIPE_E, opp: PIPE_W },
    { dr: 1, dc: 0, bit: PIPE_S, opp: PIPE_N },
    { dr: 0, dc: -1, bit: PIPE_W, opp: PIPE_E },
  ];

  while (queue.length > 0) {
    const idx = queue.shift()!;
    const r = Math.floor(idx / 4);
    const c = idx % 4;
    const curMask = getPipeMask(CHAMBER4_PIPE_DEFS[idx].kind, rots[idx]);

    for (const d of dirs) {
      if ((curMask & d.bit) === 0) continue;
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= 4 || nc < 0 || nc >= 4) continue;
      const nIdx = nr * 4 + nc;
      if (wet.has(nIdx)) continue;
      const nextMask = getPipeMask(CHAMBER4_PIPE_DEFS[nIdx].kind, rots[nIdx]);
      if ((nextMask & d.opp) !== 0) {
        wet.add(nIdx);
        queue.push(nIdx);
      }
    }
  }
  return wet;
}

// ---------------------------------------------------------------------------
// Chamber 5: 4-Gear Coupled Clockwork Lock (Invertible Mod-6 Matrix)
// ---------------------------------------------------------------------------

const CLOCKWORK_GLYPH_LABELS: readonly string[] = ['新月', '金星', '烈日', '星环', '彗星', '星辉'];

/** Crisp 16x16 pixel-art celestial dial emblems for Chamber 5 Clockwork Lock */
function ClockworkCelestialGlyph({ index, size = 18 }: { index: number; size?: number }) {
  const renderArt = () => {
    switch (index) {
      case 0: // 新月 (Target 12 o'clock)
        return (
          <>
            <rect x="5" y="2" width="7" height="12" fill="#0f172a" />
            <rect x="4" y="4" width="6" height="8" fill="#0f172a" />
            <rect x="6" y="3" width="5" height="10" fill="#fde047" />
            <rect x="5" y="5" width="4" height="6" fill="#fef08a" />
            <rect x="9" y="5" width="4" height="6" fill="#0f1226" />
          </>
        );
      case 1: // 金星
        return (
          <>
            <rect x="7" y="1" width="2" height="14" fill="#facc15" />
            <rect x="1" y="7" width="14" height="2" fill="#facc15" />
            <rect x="5" y="5" width="6" height="6" fill="#fef08a" />
            <rect x="7" y="7" width="2" height="2" fill="#ffffff" />
          </>
        );
      case 2: // 烈日
        return (
          <>
            <rect x="7" y="1" width="2" height="2" fill="#f97316" />
            <rect x="7" y="13" width="2" height="2" fill="#f97316" />
            <rect x="1" y="7" width="2" height="2" fill="#f97316" />
            <rect x="13" y="7" width="2" height="2" fill="#f97316" />
            <rect x="4" y="4" width="8" height="8" fill="#f59e0b" />
            <rect x="5" y="5" width="6" height="6" fill="#fde047" />
            <rect x="6" y="6" width="2" height="2" fill="#ffffff" />
          </>
        );
      case 3: // 星环行星
        return (
          <>
            <rect x="5" y="4" width="6" height="8" fill="#c084fc" />
            <rect x="4" y="5" width="8" height="6" fill="#a855f7" />
            <rect x="1" y="7" width="14" height="2" fill="#fde047" />
            <rect x="6" y="6" width="2" height="2" fill="#f5d0fe" />
          </>
        );
      case 4: // 彗星
        return (
          <>
            <rect x="2" y="10" width="4" height="4" fill="#38bdf8" />
            <rect x="5" y="7" width="4" height="4" fill="#7dd3fc" />
            <rect x="8" y="3" width="5" height="5" fill="#fde047" />
            <rect x="9" y="4" width="3" height="3" fill="#ffffff" />
          </>
        );
      default: // 星辉
        return (
          <>
            <rect x="7" y="2" width="2" height="12" fill="#f472b6" />
            <rect x="2" y="7" width="12" height="2" fill="#f472b6" />
            <rect x="6" y="6" width="4" height="4" fill="#fbcfe8" />
            <rect x="7" y="7" width="2" height="2" fill="#ffffff" />
          </>
        );
    }
  };
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-label={CLOCKWORK_GLYPH_LABELS[index] ?? '✦'}
      className="pointer-events-none inline-block shrink-0 align-middle"
    >
      {renderArt()}
    </svg>
  );
}

interface ClockworkGearMeta {
  readonly id: number;
  readonly name: string;
  readonly coupled: readonly number[];
  readonly linkLabel: string;
  readonly ringColor: string;
}

// Coupling matrix M has det(M) = 1 over Z_6 -> every state has a unique exact solution!
const CLOCKWORK_GEARS: readonly ClockworkGearMeta[] = [
  { id: 0, name: '太阳轮', coupled: [0, 1], linkLabel: '联动 1·2', ringColor: '#f59e0b' },
  { id: 1, name: '星辰轮', coupled: [1, 2], linkLabel: '联动 2·3', ringColor: '#38bdf8' },
  { id: 2, name: '银河轮', coupled: [2, 3], linkLabel: '联动 3·4', ringColor: '#c084fc' },
  { id: 3, name: '月蚀轮', coupled: [3, 0, 1], linkLabel: '联动 4·1·2', ringColor: '#f472b6' },
];

// Starting state [4, 2, 3, 4] has exact 5-click solution: G0 x1, G1 x2, G2 x1, G3 x1 -> [0, 0, 0, 0].
const CHAMBER5_INITIAL_GEARS: readonly [number, number, number, number] = [4, 2, 3, 4];

function applyClockworkClick(
  state: readonly [number, number, number, number],
  gearIdx: number
): [number, number, number, number] {
  const next: [number, number, number, number] = [state[0], state[1], state[2], state[3]];
  for (const target of CLOCKWORK_GEARS[gearIdx].coupled) {
    next[target] = (next[target] + 1) % 6;
  }
  return next;
}

/**
 * Exact closed-form inverse mod 6 for M:
 *   s0 + c0 + c3 = 0 (mod 6)
 *   s1 + c0 + c1 + c3 = 0 (mod 6)  => c1 = (s0 - s1) mod 6
 *   s2 + c1 + c2 = 0 (mod 6)       => c2 = (-s2 - c1) mod 6
 *   s3 + c2 + c3 = 0 (mod 6)       => c3 = (-s3 - c2) mod 6
 *   c0 = (-s0 - c3) mod 6
 */
function solveClockworkMod6(
  state: readonly [number, number, number, number]
): [number, number, number, number] {
  const [s0, s1, s2, s3] = state;
  const mod6 = (v: number) => ((v % 6) + 6) % 6;
  const c1 = mod6(s0 - s1);
  const c2 = mod6(-s2 - c1);
  const c3 = mod6(-s3 - c2);
  const c0 = mod6(-s0 - c3);
  return [c0, c1, c2, c3];
}

// ---------------------------------------------------------------------------
// HiDPI Laser Ray-Tracing Canvas Subcomponent (Chambers 3 & 6)
// ---------------------------------------------------------------------------

const DASH_4_14: number[] = [4, 14];

const cipherVaultBgGradCache = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();
const cipherVaultRadialGradCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function getCachedCipherBgGrad(ctx: CanvasRenderingContext2D): CanvasGradient {
  let grad = cipherVaultBgGradCache.get(ctx);
  if (!grad) {
    grad = ctx.createLinearGradient(0, 0, LASER_CANVAS_SIZE, LASER_CANVAS_SIZE);
    grad.addColorStop(0, '#070918');
    grad.addColorStop(0.5, '#0d1026');
    grad.addColorStop(1, '#090b1d');
    cipherVaultBgGradCache.set(ctx, grad);
  }
  return grad;
}

function getCachedCipherRadialGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  innerRatio: number,
  stops: readonly (readonly [number, string])[]
): CanvasGradient {
  let map = cipherVaultRadialGradCache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    cipherVaultRadialGradCache.set(ctx, map);
  }
  let grad = map.get(key);
  if (!grad) {
    if (map.size > 64) map.clear();
    grad = ctx.createRadialGradient(0, 0, innerRatio, 0, 0, 1);
    for (let i = 0; i < stops.length; i++) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    map.set(key, grad);
  }
  return grad;
}

interface LaserCanvasProps {
  level: LaserLevelDef;
  mirrors: Record<string, MirrorSlash>;
  hintMirrorId: string | null;
  solved: boolean;
  onToggleMirror: (mirrorId: string) => void;
}

function LaserPuzzleCanvas({
  level,
  mirrors,
  hintMirrorId,
  solved,
  onToggleMirror,
}: LaserCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverMirrorRef = useRef<string | null>(null);
  const [hoveringMirror, setHoveringMirror] = useState(false);

  const trace = useMemo(() => traceLaserBeam(level, mirrors), [level, mirrors]);
  const renderStateRef = useRef({ level, mirrors, trace, hintMirrorId, solved });
  renderStateRef.current = { level, mirrors, trace, hintMirrorId, solved };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncDpr = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.round(LASER_CANVAS_SIZE * dpr));
      const nextH = Math.max(1, Math.round(LASER_CANVAS_SIZE * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
    };
    syncDpr();

    const modalEl = canvas.closest<HTMLElement>(
      '.px-modal, [role="dialog"], [role="alertdialog"], [aria-modal="true"]'
    );
    const isOccluded = () => isElementOccludedByBlockingDialog(modalEl);

    let rafId = 0;
    let disposed = false;
    let occluded = isOccluded();

    const render = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || occluded) return;
      syncDpr();
      if (canvas.width <= 0 || canvas.height <= 0) return;
      const { level, mirrors, trace, hintMirrorId, solved } = renderStateRef.current;
      const t = now * 0.001;
      ctx.save();
      try {
        ctx.setTransform(
          canvas.width / LASER_CANVAS_SIZE,
          0,
          0,
          canvas.height / LASER_CANVAS_SIZE,
          0,
          0
        );

      const n = level.gridSize;
      const cell = LASER_CANVAS_SIZE / n;

      // 1. Midnight alchemy chamber backdrop
      ctx.fillStyle = getCachedCipherBgGrad(ctx);
      ctx.fillRect(0, 0, LASER_CANVAS_SIZE, LASER_CANVAS_SIZE);

      // Subtle checkerboard stone tiles + brass grout lines
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const x = c * cell;
          const y = r * cell;
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(30, 41, 78, 0.34)' : 'rgba(18, 24, 52, 0.34)';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
          ctx.fillStyle = 'rgba(217, 170, 82, 0.14)';
          ctx.fillRect(x, y, cell, 1);
          ctx.fillRect(x, y + cell - 1, cell, 1);
          ctx.fillRect(x, y + 1, 1, cell - 2);
          ctx.fillRect(x + cell - 1, y + 1, 1, cell - 2);
        }
      }

      // 2. Solid obsidian pillars
      for (const [wr, wc] of level.walls) {
        const x = wc * cell;
        const y = wr * cell;
        const pad = 4;
        ctx.fillStyle = '#14172b';
        ctx.fillRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);

        // Chiseled obsidian highlight + recessed core
        ctx.fillStyle = '#252b4a';
        ctx.fillRect(x + pad, y + pad, cell - pad * 2, 4);
        ctx.fillRect(x + pad, y + pad, 4, cell - pad * 2);
        ctx.fillStyle = '#090b16';
        ctx.fillRect(x + pad, y + cell - pad - 4, cell - pad * 2, 4);
        ctx.fillRect(x + cell - pad - 4, y + pad, 4, cell - pad * 2);

        // Carved rune diamond in center of pillar
        const cx = x + cell * 0.5;
        const cy = y + cell * 0.5;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx + 8, cy);
        ctx.lineTo(cx, cy + 8);
        ctx.lineTo(cx - 8, cy);
        ctx.closePath();
        ctx.stroke();
      }

      // 3. Violet Star Portals (Chamber 6)
      if (level.portal) {
        const portalList: Array<{ pos: { r: number; c: number }; tag: string }> = [
          { pos: level.portal.a, tag: 'A' },
          { pos: level.portal.b, tag: 'B' },
        ];
        for (const p of portalList) {
          const cx = p.pos.c * cell + cell * 0.5;
          const cy = p.pos.r * cell + cell * 0.5;
          const rad = cell * 0.38;

          const pR = rad * 1.25;
          const pGrad = getCachedCipherRadialGrad(ctx, 'portal:violet', 0.06, [
            [0, 'rgba(232, 121, 249, 0.72)'],
            [0.55, 'rgba(139, 92, 246, 0.35)'],
            [1, 'rgba(139, 92, 246, 0)'],
          ]);
          ctx.save();
          try {
            ctx.translate(cx, cy);
            ctx.scale(pR, pR);
            ctx.fillStyle = pGrad;
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, Math.PI * 2);
            ctx.fill();
          } finally {
            ctx.restore();
          }

          // Rotating arcane vortex arcs
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, cy, rad * 0.85, t * 2.4, t * 2.4 + Math.PI * 1.35);
          ctx.stroke();

          ctx.strokeStyle = '#f0abfc';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, rad * 0.56, -t * 3.1, -t * 3.1 + Math.PI * 1.2);
          ctx.stroke();

          // Portal letter tag
          ctx.fillStyle = '#fdf4ff';
          ctx.font = 'bold 12px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.tag, cx, cy);
        }
      }

      // 4. Crystal Receivers (under-glow + crystalline octagon)
      for (const rec of level.receivers) {
        const cx = rec.c * cell + cell * 0.5;
        const cy = rec.r * cell + cell * 0.5;
        const isLit = trace.litReceivers.has(rec.id);
        const pulse = 0.88 + Math.sin(t * 5.2) * 0.12;
        const rad = cell * 0.33;

        if (isLit) {
          const rR = cell * 0.58 * pulse;
          const rGrad = getCachedCipherRadialGrad(ctx, `rec:${level.receiverGlow}`, 0.05, [
            [0, 'rgba(255, 255, 255, 0.85)'],
            [0.4, level.receiverGlow],
            [1, 'rgba(0, 0, 0, 0)'],
          ]);
          ctx.save();
          try {
            ctx.translate(cx, cy);
            ctx.scale(rR, rR);
            ctx.fillStyle = rGrad;
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, Math.PI * 2);
            ctx.fill();
          } finally {
            ctx.restore();
          }
        }

        // Brass pedestal ring
        ctx.strokeStyle = isLit ? level.receiverColor : 'rgba(217, 170, 82, 0.45)';
        ctx.lineWidth = isLit ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, rad + 4, 0, Math.PI * 2);
        ctx.stroke();

        // Faceted crystal diamond
        ctx.fillStyle = isLit ? level.receiverColor : 'rgba(100, 116, 139, 0.35)';
        ctx.beginPath();
        ctx.moveTo(cx, cy - rad);
        ctx.lineTo(cx + rad * 0.82, cy);
        ctx.lineTo(cx, cy + rad);
        ctx.lineTo(cx - rad * 0.82, cy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isLit ? '#fef9c3' : '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Inner pixel core
        ctx.fillStyle = isLit ? '#ffffff' : '#475569';
        ctx.fillRect(cx - 3, cy - 3, 6, 6);
      }

      // 5. Animated Starlight Laser Beam (multi-layer crisp neon glow, 60fps)
      for (const seg of trace.segments) {
        const outerColor = seg.teleported ? 'rgba(232, 121, 249, 0.18)' : 'rgba(56, 248, 255, 0.16)';
        const midColor = seg.teleported ? 'rgba(217, 70, 239, 0.45)' : level.beamGlow;
        const mainColor = seg.teleported ? '#f0abfc' : level.beamColor;

        ctx.lineCap = 'round';
        // Outer halo
        ctx.strokeStyle = outerColor;
        ctx.lineWidth = solved ? 16 : 13;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        // Mid neon sheath
        ctx.strokeStyle = midColor;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        // Crisp colored beam
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        // Hot white laser core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        // Animated flowing photon pulses
        ctx.save();
        try {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 2.2;
          ctx.setLineDash(DASH_4_14);
          ctx.lineDashOffset = -(t * 58);
          ctx.beginPath();
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }

      // 6. Crisp Pixel Sparkles at every reflection vertex / portal / core hit
      for (let i = 0; i < trace.sparkles.length; i++) {
        const sp = trace.sparkles[i];
        const phase = t * 5.5 + i * 1.3;
        const size = 3 + Math.sin(phase) * 1.4;
        const color =
          sp.kind === 'portal'
            ? '#f0abfc'
            : sp.kind === 'hit'
              ? '#fef08a'
              : sp.kind === 'wall'
                ? '#94a3b8'
                : '#a5f3fc';

        // Core flash
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(sp.x - 2), Math.round(sp.y - 2), 4, 4);

        // Orbiting pixel sparkles
        const orbitCount = sp.kind === 'wall' ? 2 : 4;
        ctx.fillStyle = color;
        for (let k = 0; k < orbitCount; k++) {
          const ang = phase * 0.9 + (k * Math.PI * 2) / orbitCount;
          const dist = 5 + ((i + k) % 3) * 2.5;
          const px = Math.round(sp.x + Math.cos(ang) * dist);
          const py = Math.round(sp.y + Math.sin(ang) * dist);
          ctx.fillRect(px - 1, py - 1, Math.max(2, Math.round(size * 0.65)), Math.max(2, Math.round(size * 0.65)));
        }
      }

      // 7. Emitter Turret
      {
        const ex = level.emitter.c * cell + cell * 0.5;
        const ey = level.emitter.r * cell + cell * 0.5;
        const rBase = cell * 0.34;

        // Glow radial behind emitter
        const eR = rBase * 1.45;
        const eGrad = getCachedCipherRadialGrad(ctx, `emit:${level.beamGlow}`, 0.06, [
          [0, level.beamGlow],
          [1, 'rgba(0,0,0,0)'],
        ]);
        ctx.save();
        try {
          ctx.translate(ex, ey);
          ctx.scale(eR, eR);
          ctx.fillStyle = eGrad;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
        } finally {
          ctx.restore();
        }

        // Brass housing
        ctx.fillStyle = '#3b2b16';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(ex, ey, rBase * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Direction nozzle
        const nx = ex + DIR_DC[level.emitter.dir] * (rBase * 0.95);
        const ny = ey + DIR_DR[level.emitter.dir] * (rBase * 0.95);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 6;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        // Glowing starlight lens
        ctx.fillStyle = level.beamColor;
        ctx.beginPath();
        ctx.arc(ex, ey, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      }

      // 8. Rotatable 45-degree Mirrors
      for (const m of level.mirrors) {
        const cx = m.c * cell + cell * 0.5;
        const cy = m.r * cell + cell * 0.5;
        const slash = mirrors[m.id] ?? m.initial;
        const isHint = hintMirrorId === m.id;
        const isHover = hoverMirrorRef.current === m.id;

        // Interactive brass socket plate
        const pad = 5;
        ctx.fillStyle = isHover ? 'rgba(245, 158, 11, 0.22)' : 'rgba(245, 158, 11, 0.08)';
        ctx.fillRect(m.c * cell + pad, m.r * cell + pad, cell - pad * 2, cell - pad * 2);

        const bx = m.c * cell + pad;
        const by = m.r * cell + pad;
        const bw = cell - pad * 2;
        const bh = cell - pad * 2;
        const bt = isHint ? 3 : 2;
        ctx.fillStyle = isHint
          ? `rgba(250, 204, 21, ${0.55 + Math.sin(t * 8) * 0.45})`
          : isHover
            ? 'rgba(251, 191, 36, 0.85)'
            : 'rgba(217, 170, 82, 0.42)';
        ctx.fillRect(bx, by, bw, bt);
        ctx.fillRect(bx, by + bh - bt, bw, bt);
        ctx.fillRect(bx, by + bt, bt, bh - bt * 2);
        ctx.fillRect(bx + bw - bt, by + bt, bt, bh - bt * 2);

        // Corner brass bolts
        ctx.fillStyle = '#d97706';
        ctx.fillRect(m.c * cell + pad + 2, m.r * cell + pad + 2, 3, 3);
        ctx.fillRect(m.c * cell + cell - pad - 5, m.r * cell + pad + 2, 3, 3);
        ctx.fillRect(m.c * cell + pad + 2, m.r * cell + cell - pad - 5, 3, 3);
        ctx.fillRect(m.c * cell + cell - pad - 5, m.r * cell + cell - pad - 5, 3, 3);

        // Mirror crystal blade
        const half = cell * 0.32;
        const x1 = slash === '/' ? cx - half : cx - half;
        const y1 = slash === '/' ? cy + half : cy - half;
        const x2 = slash === '/' ? cx + half : cx + half;
        const y2 = slash === '/' ? cy - half : cy + half;

        // Brass backing
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Polished silver-cyan crystal face
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Specular highlight stripe
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Solved celebration golden frame shimmer
      if (solved) {
        const ft = 4;
        ctx.fillStyle = `rgba(250, 204, 21, ${0.55 + Math.sin(t * 6) * 0.35})`;
        ctx.fillRect(0, 0, LASER_CANVAS_SIZE, ft);
        ctx.fillRect(0, LASER_CANVAS_SIZE - ft, LASER_CANVAS_SIZE, ft);
        ctx.fillRect(0, ft, ft, LASER_CANVAS_SIZE - ft * 2);
        ctx.fillRect(LASER_CANVAS_SIZE - ft, ft, ft, LASER_CANVAS_SIZE - ft * 2);
      }
      } finally {
        ctx.restore();
      }
      if (!disposed && !document.hidden && !occluded) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const startLoop = () => {
      if (disposed || document.hidden || occluded || rafId !== 0) return;
      rafId = window.requestAnimationFrame(render);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const syncLoopState = () => {
      occluded = isOccluded();
      if (document.hidden || occluded) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    window.addEventListener('resize', syncDpr);
    document.addEventListener('visibilitychange', syncLoopState);
    const unsubDialogs = subscribeVisibleDialogs(syncLoopState);
    syncLoopState();
    return () => {
      disposed = true;
      stopLoop();
      window.removeEventListener('resize', syncDpr);
      document.removeEventListener('visibilitychange', syncLoopState);
      unsubDialogs();
    };
  }, []);

  const findMirrorAtPointer = useCallback(
    (clientX: number, clientY: number): MirrorDef | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const x = ((clientX - rect.left) / rect.width) * LASER_CANVAS_SIZE;
      const y = ((clientY - rect.top) / rect.height) * LASER_CANVAS_SIZE;
      const cell = LASER_CANVAS_SIZE / level.gridSize;
      const c = Math.floor(x / cell);
      const r = Math.floor(y / cell);
      return level.mirrors.find((m) => m.r === r && m.c === c) ?? null;
    },
    [level]
  );

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const mirror = findMirrorAtPointer(e.clientX, e.clientY);
    if (mirror) {
      onToggleMirror(mirror.id);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const mirror = findMirrorAtPointer(e.clientX, e.clientY);
    const nextId = mirror ? mirror.id : null;
    if (hoverMirrorRef.current !== nextId) {
      hoverMirrorRef.current = nextId;
      setHoveringMirror(nextId !== null);
    }
  };

  const handleMouseLeave = () => {
    hoverMirrorRef.current = null;
    setHoveringMirror(false);
  };

  return (
    <div className="flex w-full flex-col items-center gap-2 [@media(max-height:480px)]:gap-1">
      <div className="relative aspect-square w-full max-w-[min(396px,52dvh)] border-2 border-[#6b3d1e] bg-[#2a170b] p-1.5 shadow-[4px_4px_0_rgba(42,23,11,0.45)] [@media(max-height:480px)]:max-w-[min(210px,54dvh)] [@media(max-height:480px)]:p-1">
        <canvas
          ref={canvasRef}
          onClick={handleClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className={`px-fs-expand block h-full w-full touch-manipulation ${hoveringMirror ? 'cursor-pointer' : 'cursor-default'}`}
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-[#3b210e] [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:text-[10px]">
        {level.receivers.map((rec) => {
          const lit = trace.litReceivers.has(rec.id);
          return (
            <span
              key={rec.id}
              className={`inline-flex items-center gap-1.5 border-2 px-2.5 py-0.5 font-semibold transition-all ${
                lit
                  ? 'border-[#b45309] bg-[#fef3c7] text-[#6e450d]'
                  : 'border-[#b88246] bg-[var(--px-card-bg)] text-[#754a26]'
              }`}
            >
              <span>{lit ? '✦' : '◇'}</span>
              <span>{rec.label}</span>
              <span>{lit ? '已点亮' : '未激活'}</span>
            </span>
          );
        })}
        {level.portal && (
          <span className="inline-flex items-center gap-1 border-2 border-[#8c5a14] bg-[#f6ebd4] px-2.5 py-0.5 font-semibold text-[#6e450d]">
            <PixelUiIcon name="sparkle" size={12} />
            <span>星门 A ⇄ B（同向跃迁）</span>
          </span>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Modal Component
// ---------------------------------------------------------------------------

export function FurryCipherVaultModal({ open, onClose }: FurryCipherVaultModalProps) {
  const [vaultSave, setVaultSave] = useState<VaultSaveState>(() => loadVaultSave());
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [activeChamber, setActiveChamber] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);

  // Per-attempt banner & per-chamber hint tracking (cannot reset by tab-switching!)
  const [hintText, setHintText] = useState<string | null>(null);
  const [hintsUsedByChamber, setHintsUsedByChamber] = useState<Record<1 | 2 | 3 | 4 | 5 | 6, number>>({
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
  });
  const activeHintsUsed = hintsUsedByChamber[activeChamber];
  const [clearBanner, setClearBanner] = useState<{
    chamberId: number;
    stars: number;
    firstClearCoins: number;
    grandMasterTriggered: boolean;
    awardedCoins: number;
    storageError?: string;
  } | null>(null);

  // Chamber 1 (Lights Out 3x3) state
  const [c1Grid, setC1Grid] = useState<boolean[]>(() => createInitialLightsOutGrid());
  const [c1Moves, setC1Moves] = useState<number>(0);
  const [c1HintIdx, setC1HintIdx] = useState<number | null>(null);
  const [c1Solved, setC1Solved] = useState<boolean>(false);

  // Chamber 2 (Mastermind 4-Rune Code) state
  const [c2Secret, setC2Secret] = useState<[number, number, number, number]>(() =>
    generateMastermindSecret()
  );
  const [c2Attempts, setC2Attempts] = useState<MastermindAttempt[]>([]);
  const [c2Draft, setC2Draft] = useState<Array<number | null>>([null, null, null, null]);
  const [c2RevealedSlots, setC2RevealedSlots] = useState<Record<number, number>>({});
  const [c2Status, setC2Status] = useState<'playing' | 'won' | 'lost'>('playing');

  // Chamber 3 (6x6 Laser) state
  const [c3Mirrors, setC3Mirrors] = useState<Record<string, MirrorSlash>>(() =>
    createInitialMirrors(CHAMBER3_LASER_LEVEL)
  );
  const [c3Moves, setC3Moves] = useState<number>(0);
  const [c3HintMirror, setC3HintMirror] = useState<string | null>(null);
  const [c3Solved, setC3Solved] = useState<boolean>(false);

  // Chamber 4 (4x4 Pipe Aqueduct) state
  const [c4Rots, setC4Rots] = useState<number[]>(() => CHAMBER4_PIPE_DEFS.map((p) => p.initRot));
  const [c4Moves, setC4Moves] = useState<number>(0);
  const [c4HintIdx, setC4HintIdx] = useState<number | null>(null);
  const [c4Solved, setC4Solved] = useState<boolean>(false);

  // Chamber 5 (4-Gear Coupled Clockwork) state
  const [c5Gears, setC5Gears] = useState<[number, number, number, number]>(() => [
    ...CHAMBER5_INITIAL_GEARS,
  ]);
  const [c5Moves, setC5Moves] = useState<number>(0);
  const [c5HintGear, setC5HintGear] = useState<number | null>(null);
  const [c5Solved, setC5Solved] = useState<boolean>(false);

  // Chamber 6 (7x7 Portal Laser Finale) state
  const [c6Mirrors, setC6Mirrors] = useState<Record<string, MirrorSlash>>(() =>
    createInitialMirrors(CHAMBER6_LASER_LEVEL)
  );
  const [c6Moves, setC6Moves] = useState<number>(0);
  const [c6HintMirror, setC6HintMirror] = useState<string | null>(null);
  const [c6Solved, setC6Solved] = useState<boolean>(false);

  const unlockSoundTimerRef = useRef<number | null>(null);
  const solvedChambersRef = useRef<Set<number>>(new Set());
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  // Sync wallet & save when opened; clear pending chime timer on close/unmount
  useEffect(() => {
    backdropDownRef.current = false;
    if (!open) {
      if (unlockSoundTimerRef.current !== null) {
        window.clearTimeout(unlockSoundTimerRef.current);
        unlockSoundTimerRef.current = null;
      }
      return;
    }
    setCoins(getTownHoneyCoins());
    setVaultSave(loadVaultSave());
    const onStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === VAULT_STORAGE_KEY) {
        setVaultSave(loadVaultSave());
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        setCoins(getTownHoneyCoins());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      if (unlockSoundTimerRef.current !== null) {
        window.clearTimeout(unlockSoundTimerRef.current);
        unlockSoundTimerRef.current = null;
      }
    };
  }, [open]);

  // Unconditionally reset chamber state & reload wallet/save on save-slot change (even when closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      if (unlockSoundTimerRef.current !== null) {
        window.clearTimeout(unlockSoundTimerRef.current);
        unlockSoundTimerRef.current = null;
      }
      solvedChambersRef.current.clear();
      setCoins(getTownHoneyCoins());
      setVaultSave(loadVaultSave());
      setHintText(null);
      setClearBanner(null);
      setHintsUsedByChamber({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 });
      setC1Grid(createInitialLightsOutGrid());
      setC1Moves(0);
      setC1HintIdx(null);
      setC1Solved(false);
      setC2Secret(generateMastermindSecret());
      setC2Attempts([]);
      setC2Draft([null, null, null, null]);
      setC2RevealedSlots({});
      setC2Status('playing');
      setC3Mirrors(createInitialMirrors(CHAMBER3_LASER_LEVEL));
      setC3Moves(0);
      setC3HintMirror(null);
      setC3Solved(false);
      setC4Rots(CHAMBER4_PIPE_DEFS.map((p) => p.initRot));
      setC4Moves(0);
      setC4HintIdx(null);
      setC4Solved(false);
      setC5Gears([...CHAMBER5_INITIAL_GEARS]);
      setC5Moves(0);
      setC5HintGear(null);
      setC5Solved(false);
      setC6Mirrors(createInitialMirrors(CHAMBER6_LASER_LEVEL));
      setC6Moves(0);
      setC6HintMirror(null);
      setC6Solved(false);
    };

    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, []);

  // Fullscreen-first Escape key cleanly exits fullscreen before closing modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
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
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const currentMeta = useMemo(
    () => CHAMBERS.find((ch) => ch.id === activeChamber) ?? CHAMBERS[0],
    [activeChamber]
  );

  const c4WetSet = useMemo(() => computeWetPipes(c4Rots), [c4Rots]);

  // Unified chamber completion handler (persists progress + awards Honey Coins)
  const recordChamberClear = useCallback(
    (chamberId: 1 | 2 | 3 | 4 | 5 | 6, moves: number, parMoves: number, hintsCount: number): boolean => {
      const stars =
        hintsCount === 0 && moves <= parMoves ? 3 : hintsCount <= 1 && moves <= parMoves + 5 ? 2 : 1;
      const meta = CHAMBERS.find((c) => c.id === chamberId)!;

      const prev = loadVaultSave();
      const isFirstClear = !prev.clearedIds.includes(chamberId);
      const nextCleared = isFirstClear
        ? [...prev.clearedIds, chamberId].sort((a, b) => a - b)
        : prev.clearedIds;
      const prevStar = prev.bestStars[chamberId] ?? 0;
      const nextStars = { ...prev.bestStars, [chamberId]: Math.max(prevStar, stars) };
      const allSixCleared = nextCleared.length === 6;
      const grandMasterTriggered = allSixCleared && !prev.grandMasterClaimed;

      const nextSave: VaultSaveState = {
        clearedIds: nextCleared,
        bestStars: nextStars,
        totalClears: prev.totalClears + 1,
        grandMasterClaimed: prev.grandMasterClaimed || grandMasterTriggered,
      };
      const savedOk = saveVaultSave(nextSave);
      if (!savedOk) {
        solvedChambersRef.current.delete(chamberId);
        setVaultSave(prev);
        setClearBanner({
          chamberId,
          stars,
          firstClearCoins: 0,
          grandMasterTriggered: false,
          awardedCoins: 0,
          storageError: '本地存档写入失败，本次通关记录与奖励未能保存，请清理存储空间后重试。',
        });
        return false;
      }

      let awardedCoins = 0;
      if (isFirstClear) {
        awardedCoins += meta.firstClearCoins;
      }
      if (grandMasterTriggered) {
        awardedCoins += GRAND_MASTER_BONUS;
      }

      let appliedCoins = 0;
      if (awardedCoins > 0) {
        const credit = tryAddTownHoneyCoins(awardedCoins);
        setCoins(credit.coins);
        if (!credit.ok) {
          saveVaultSave(prev);
          setVaultSave(prev);
          solvedChambersRef.current.delete(chamberId);
          setClearBanner({
            chamberId,
            stars,
            firstClearCoins: 0,
            grandMasterTriggered: false,
            awardedCoins: 0,
            storageError: '本地存储写入失败，蜜罐币奖励未入账，已回滚本次首通记录。',
          });
          return false;
        }
        appliedCoins = credit.appliedDelta;
      }

      setVaultSave(nextSave);
      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(new Event('dongdong:achievement-check'));
        } catch {}
      }
      setClearBanner({
        chamberId,
        stars,
        firstClearCoins: isFirstClear ? meta.firstClearCoins : 0,
        grandMasterTriggered,
        awardedCoins: appliedCoins,
      });

      soundEngine.playDoorOpen();
      koiRef.current?.victoryShower(0.5, 0.72, 36);
      koiRef.current?.burst(0.5, 0.45, '#facc15', { count: 20, kind: 'goldCoin', withPaw: true });
      if (unlockSoundTimerRef.current !== null) {
        window.clearTimeout(unlockSoundTimerRef.current);
      }
      unlockSoundTimerRef.current = window.setTimeout(() => {
        unlockSoundTimerRef.current = null;
        soundEngine.playSecretUnlock();
      }, 180);
      return true;
    },
    []
  );

  // Switch chamber helper (preserves per-chamber hint counts to prevent 3-star exploit)
  const selectChamber = useCallback((id: 1 | 2 | 3 | 4 | 5 | 6) => {
    soundEngine.playClick();
    setActiveChamber(id);
    setHintText(null);
    setClearBanner(null);
    setC1HintIdx(null);
    setC3HintMirror(null);
    setC4HintIdx(null);
    setC5HintGear(null);
    setC6HintMirror(null);
  }, []);

  // Reset active chamber
  const resetCurrentChamber = useCallback(() => {
    soundEngine.playClick();
    solvedChambersRef.current.delete(activeChamber);
    setHintText(null);
    setHintsUsedByChamber((prev) => ({ ...prev, [activeChamber]: 0 }));
    setClearBanner(null);

    if (activeChamber === 1) {
      setC1Grid(createInitialLightsOutGrid());
      setC1Moves(0);
      setC1HintIdx(null);
      setC1Solved(false);
    } else if (activeChamber === 2) {
      setC2Secret(generateMastermindSecret());
      setC2Attempts([]);
      setC2Draft([null, null, null, null]);
      setC2RevealedSlots({});
      setC2Status('playing');
    } else if (activeChamber === 3) {
      setC3Mirrors(createInitialMirrors(CHAMBER3_LASER_LEVEL));
      setC3Moves(0);
      setC3HintMirror(null);
      setC3Solved(false);
    } else if (activeChamber === 4) {
      setC4Rots(CHAMBER4_PIPE_DEFS.map((p) => p.initRot));
      setC4Moves(0);
      setC4HintIdx(null);
      setC4Solved(false);
    } else if (activeChamber === 5) {
      setC5Gears([...CHAMBER5_INITIAL_GEARS]);
      setC5Moves(0);
      setC5HintGear(null);
      setC5Solved(false);
    } else if (activeChamber === 6) {
      setC6Mirrors(createInitialMirrors(CHAMBER6_LASER_LEVEL));
      setC6Moves(0);
      setC6HintMirror(null);
      setC6Solved(false);
    }
  }, [activeChamber]);

  // Trigger genuinely helpful, accurate per-chamber hint
  const triggerHint = useCallback(() => {
    soundEngine.playHeal();
    setHintsUsedByChamber((prev) => ({ ...prev, [activeChamber]: prev[activeChamber] + 1 }));

    if (activeChamber === 1) {
      if (c1Solved) {
        setHintText('本室已点亮全部樱花符文，可前往下一密室！');
        return;
      }
      const sol = solveLightsOut3x3(c1Grid);
      if (sol.length > 0) {
        const idx = sol[0];
        const r = Math.floor(idx / 3) + 1;
        const c = (idx % 3) + 1;
        setC1HintIdx(idx);
        setHintText(`精准推演：点击第 ${r} 行第 ${c} 列石板（当前最优解仅需 ${sol.length} 步）。`);
      }
      return;
    }

    if (activeChamber === 2) {
      if (c2Status !== 'playing') {
        setHintText('本局已结束，点击【重置本室】可生成全新密码！');
        return;
      }
      const unrevealed = [0, 1, 2, 3].filter((slot) => c2RevealedSlots[slot] === undefined);
      if (unrevealed.length === 0) {
        const codeStr = c2Secret.map((id) => `【${MASTERMIND_RUNES[id].name}】`).join(' ');
        setHintText(`全部 4 位符文均已揭示：${codeStr}`);
        return;
      }
      const slot = unrevealed[0];
      const runeId = c2Secret[slot];
      const rune = MASTERMIND_RUNES[runeId];
      setC2RevealedSlots((prev) => ({ ...prev, [slot]: runeId }));
      setHintText(`符文侦测：第 ${slot + 1} 号密码槽必定是【${rune.name}】！`);
      return;
    }

    if (activeChamber === 3) {
      if (c3Solved) {
        setHintText('双黄金晶核已全部激活！');
        return;
      }
      const mismatch = CHAMBER3_LASER_LEVEL.mirrors.find(
        (m) => (c3Mirrors[m.id] ?? m.initial) !== m.solution
      );
      if (mismatch) {
        setC3HintMirror(mismatch.id);
        setHintText(
          `光路校准：点击高亮的第 ${mismatch.r + 1} 行第 ${mismatch.c + 1} 列晶镜，调整为「${mismatch.solution}」方向！`
        );
      }
      return;
    }

    if (activeChamber === 4) {
      if (c4Solved) {
        setHintText('山泉碧波已成功引流至星莲！');
        return;
      }
      const mismatchIdx = CHAMBER4_SOLUTION_PATH.find((idx) => {
        const def = CHAMBER4_PIPE_DEFS[idx];
        return getPipeMask(def.kind, c4Rots[idx]) !== getPipeMask(def.kind, def.solRot);
      });
      if (mismatchIdx !== undefined) {
        const r = Math.floor(mismatchIdx / 4) + 1;
        const c = (mismatchIdx % 4) + 1;
        setC4HintIdx(mismatchIdx);
        setHintText(`水渠勘测：旋转高亮的第 ${r} 行第 ${c} 列石渠，令水流顺利向下游连通！`);
      }
      return;
    }

    if (activeChamber === 5) {
      if (c5Solved) {
        setHintText('4 枚星月齿轮已全部归零对齐！');
        return;
      }
      const clicksNeeded = solveClockworkMod6(c5Gears);
      const targetIdx = clicksNeeded.findIndex((cnt) => cnt > 0);
      if (targetIdx !== -1) {
        const gear = CLOCKWORK_GEARS[targetIdx];
        setC5HintGear(targetIdx);
        setHintText(
          `齿轮逆解：点击高亮的第 ${targetIdx + 1} 号【${gear.name}】（总计还需点击该轮 ${clicksNeeded[targetIdx]} 次）。`
        );
      }
      return;
    }

    if (activeChamber === 6) {
      if (c6Solved) {
        setHintText('深渊双紫晶已贯穿点亮，密室大门敞开！');
        return;
      }
      const mismatch = CHAMBER6_LASER_LEVEL.mirrors.find(
        (m) => (c6Mirrors[m.id] ?? m.initial) !== m.solution
      );
      if (mismatch) {
        setC6HintMirror(mismatch.id);
        const side = mismatch.c < 3 ? '左侧光室' : '右侧光室';
        setHintText(
          `棱镜校准：点击${side}高亮的第 ${mismatch.r + 1} 行第 ${mismatch.c + 1} 列晶镜，调整为「${mismatch.solution}」方向！`
        );
      }
    }
  }, [
    activeChamber,
    c1Grid,
    c1Solved,
    c2RevealedSlots,
    c2Secret,
    c2Status,
    c3Mirrors,
    c3Solved,
    c4Rots,
    c4Solved,
    c5Gears,
    c5Solved,
    c6Mirrors,
    c6Solved,
  ]);

  // --- Chamber 1 Handler ---
  const handleC1Click = (idx: number) => {
    if (c1Solved || solvedChambersRef.current.has(1)) return;
    const next = applyLightsOutClick(c1Grid, idx);
    const nextMoves = c1Moves + 1;
    setC1Grid(next);
    setC1Moves(nextMoves);
    if (c1HintIdx === idx) setC1HintIdx(null);
    soundEngine.playLampSwitch(next[idx]);

    if (next.every(Boolean)) {
      solvedChambersRef.current.add(1);
      if (recordChamberClear(1, nextMoves, 4, hintsUsedByChamber[1])) {
        setC1Solved(true);
      }
    }
  };

  // --- Chamber 2 Handlers ---
  const handleC2PickRune = (runeId: number) => {
    if (c2Status !== 'playing') return;
    if (c2Draft.includes(runeId)) return; // enforce unique runes for crisp logic
    const emptySlot = c2Draft.findIndex((v) => v === null);
    if (emptySlot === -1) return;
    soundEngine.playClick();
    const next = c2Draft.slice();
    next[emptySlot] = runeId;
    setC2Draft(next);
  };

  const handleC2ClearSlot = (slotIdx: number) => {
    if (c2Status !== 'playing') return;
    if (c2Draft[slotIdx] === null) return;
    soundEngine.playClick();
    const next = c2Draft.slice();
    next[slotIdx] = null;
    setC2Draft(next);
  };

  const handleC2Submit = () => {
    if (c2Status !== 'playing' || solvedChambersRef.current.has(2)) return;
    if (c2Draft.some((v) => v === null)) return;
    const guess = c2Draft as [number, number, number, number];
    const { exact, misplaced } = evaluateMastermindGuess(c2Secret, guess);
    const nextAttempts: MastermindAttempt[] = [...c2Attempts, { guess, exact, misplaced }];
    setC2Attempts(nextAttempts);
    setC2Draft([null, null, null, null]);

    if (exact === 4) {
      solvedChambersRef.current.add(2);
      if (recordChamberClear(2, nextAttempts.length, 5, hintsUsedByChamber[2])) {
        setC2Status('won');
      }
    } else if (nextAttempts.length >= MASTERMIND_MAX_ATTEMPTS) {
      setC2Status('lost');
      soundEngine.playHurt();
      koiRef.current?.explosion(0.5, 0.5, '#ef4444', 1.0);
    } else {
      soundEngine.playLampSwitch(exact > 0);
      if (exact > 0) {
        koiRef.current?.electricHit(0.5, 0.45, '#34d399', 8);
        koiRef.current?.burst(0.5, 0.45, '#34d399', {
          count: 6 + exact * 5,
          kind: 'crystalShard',
          withPaw: exact >= 2,
        });
      }
    }
  };

  // --- Chamber 3 Handler ---
  const handleC3ToggleMirror = useCallback(
    (mirrorId: string) => {
      if (c3Solved || solvedChambersRef.current.has(3)) return;
      soundEngine.playLampSwitch(true);
      const nextMirrors: Record<string, MirrorSlash> = {
        ...c3Mirrors,
        [mirrorId]: (c3Mirrors[mirrorId] ?? '/') === '/' ? '\\' : '/',
      };
      const nextMoves = c3Moves + 1;
      setC3Mirrors(nextMirrors);
      setC3Moves(nextMoves);
      if (c3HintMirror === mirrorId) setC3HintMirror(null);

      const trace = traceLaserBeam(CHAMBER3_LASER_LEVEL, nextMirrors);
      if (trace.litReceivers.size === CHAMBER3_LASER_LEVEL.receivers.length) {
        solvedChambersRef.current.add(3);
        if (recordChamberClear(3, nextMoves, CHAMBER3_LASER_LEVEL.parMoves, hintsUsedByChamber[3])) {
          setC3Solved(true);
        }
      }
    },
    [c3Mirrors, c3Moves, c3HintMirror, c3Solved, hintsUsedByChamber, recordChamberClear]
  );

  // --- Chamber 4 Handler ---
  const handleC4RotateTile = (idx: number) => {
    if (c4Solved || solvedChambersRef.current.has(4)) return;
    if (CHAMBER4_PIPE_DEFS[idx].kind === 'rock') return;
    soundEngine.playClick();
    const nextRots = c4Rots.slice();
    nextRots[idx] = (nextRots[idx] + 1) % 4;
    const nextMoves = c4Moves + 1;
    setC4Rots(nextRots);
    setC4Moves(nextMoves);

    if (c4HintIdx === idx) {
      const def = CHAMBER4_PIPE_DEFS[idx];
      if (getPipeMask(def.kind, nextRots[idx]) === getPipeMask(def.kind, def.solRot)) {
        setC4HintIdx(null);
      }
    }

    const wet = computeWetPipes(nextRots);
    if (wet.has(15)) {
      solvedChambersRef.current.add(4);
      if (recordChamberClear(4, nextMoves, 20, hintsUsedByChamber[4])) {
        setC4Solved(true);
      }
    }
  };

  // --- Chamber 5 Handler ---
  const handleC5ClickGear = (gearIdx: number) => {
    if (c5Solved || solvedChambersRef.current.has(5)) return;
    soundEngine.playLampSwitch(true);
    const nextGears = applyClockworkClick(c5Gears, gearIdx);
    const nextMoves = c5Moves + 1;
    setC5Gears(nextGears);
    setC5Moves(nextMoves);
    if (c5HintGear === gearIdx) {
      const remaining = solveClockworkMod6(nextGears);
      if (remaining[gearIdx] === 0) setC5HintGear(null);
    }

    if (nextGears.every((v) => v === 0)) {
      solvedChambersRef.current.add(5);
      if (recordChamberClear(5, nextMoves, 6, hintsUsedByChamber[5])) {
        setC5Solved(true);
      }
    }
  };

  // --- Chamber 6 Handler ---
  const handleC6ToggleMirror = useCallback(
    (mirrorId: string) => {
      if (c6Solved || solvedChambersRef.current.has(6)) return;
      soundEngine.playLampSwitch(true);
      const nextMirrors: Record<string, MirrorSlash> = {
        ...c6Mirrors,
        [mirrorId]: (c6Mirrors[mirrorId] ?? '/') === '/' ? '\\' : '/',
      };
      const nextMoves = c6Moves + 1;
      setC6Mirrors(nextMirrors);
      setC6Moves(nextMoves);
      if (c6HintMirror === mirrorId) setC6HintMirror(null);

      const trace = traceLaserBeam(CHAMBER6_LASER_LEVEL, nextMirrors);
      if (trace.litReceivers.size === CHAMBER6_LASER_LEVEL.receivers.length) {
        solvedChambersRef.current.add(6);
        if (recordChamberClear(6, nextMoves, CHAMBER6_LASER_LEVEL.parMoves, hintsUsedByChamber[6])) {
          setC6Solved(true);
        }
      }
    },
    [c6Mirrors, c6Moves, c6HintMirror, c6Solved, hintsUsedByChamber, recordChamberClear]
  );

  if (!open) return null;

  const allSixCleared = vaultSave.clearedIds.length === 6;
  const totalStarsEarned = Object.values(vaultSave.bestStars).reduce((sum, s) => sum + s, 0);

  const activeMovesDisplay =
    activeChamber === 1
      ? `步数 ${c1Moves}`
      : activeChamber === 2
        ? `尝试 ${c2Attempts.length}/${MASTERMIND_MAX_ATTEMPTS}`
        : activeChamber === 3
          ? `旋转 ${c3Moves}`
          : activeChamber === 4
            ? `旋转 ${c4Moves}`
            : activeChamber === 5
              ? `拨动 ${c5Moves}`
              : `旋转 ${c6Moves}`;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#18120c]/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞星穹机关密室"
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
      <div
        ref={modalRef}
        className="px-modal relative h-[min(95dvh,760px)] max-h-full w-full max-w-[980px] text-[var(--px-fg)] [@media(max-height:480px)]:h-full"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Top Brass Alchemy Header */}
        <div className="px-modal-head flex-nowrap items-center justify-between gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-3.5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <PixelArcadeCartridgeIcon id="cipher" size={24} className="hidden !h-7 !w-7 shrink-0 sm:inline-block" />
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2 flex-nowrap">
              <h2 className="truncate whitespace-nowrap text-sm sm:text-base font-extrabold tracking-wide text-[var(--px-head-fg)]">
                福瑞星穹机关密室
              </h2>
              <span className="px-badge shrink-0 whitespace-nowrap text-[11px] tabular-nums">
                <span className="hidden sm:inline">已破译 </span>
                {vaultSave.clearedIds.length}/6
              </span>
              <span className="px-plate hidden shrink-0 whitespace-nowrap text-[11px] sm:inline-flex">
                <Star className="h-3 w-3 fill-[#f6cf70] text-[#f6cf70]" />
                {totalStarsEarned}/18
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 whitespace-nowrap">
            <div className="px-plate hidden items-center gap-1 text-xs text-[#fde59c] sm:inline-flex">
              <PixelUiIcon name="honey" size={12} />
              <span>{coins}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              aria-label="关闭密室"
              title="关闭 (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 6-Chamber Selector Bar */}
        <div className="grid shrink-0 grid-cols-3 gap-1 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-0.5 sm:grid-cols-6 sm:gap-1.5 sm:px-2.5 sm:py-1.5 [@media(min-width:520px)_and_(max-height:480px)]:!grid-cols-6 [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5">
          {CHAMBERS.map((ch) => {
            const cleared = vaultSave.clearedIds.includes(ch.id);
            const stars = vaultSave.bestStars[ch.id] ?? 0;
            const active = activeChamber === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => selectChamber(ch.id)}
                className={`group relative flex flex-col items-center border-2 px-1 py-0.5 text-center transition-all cursor-pointer sm:px-1.5 sm:py-1 [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:!py-0.5 ${
                  active
                    ? 'border-[var(--px-ink)] bg-[#f8d47c] text-[#351b09] shadow-[2px_2px_0_var(--px-ink)]'
                    : cleared
                      ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#14532d] hover:border-[#14532d]'
                      : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] text-[#4a321b] hover:border-[#6b3d1e] hover:text-[#2a170b]'
                }`}
              >
                <div className="flex items-center gap-1 text-[11px] font-bold sm:text-xs">
                  <PixelUiIcon
                    name={
                      ch.id === 1
                        ? 'spring'
                        : ch.id === 2
                          ? 'paw'
                          : ch.id === 3
                            ? 'star'
                            : ch.id === 4
                              ? 'rain'
                              : ch.id === 5
                                ? 'settings'
                                : 'sparkle'
                    }
                    size={12}
                  />
                  <span>第{ch.id}室</span>
                  {cleared ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#1e6b52]" />
                  ) : (
                    <Lock className="h-3 w-3 text-[#8a6d4b]" />
                  )}
                </div>
                <div className="mt-0.5 text-[10px] font-medium opacity-90 sm:text-[11px] [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:leading-tight">{ch.shortName}</div>
                <div className="mt-0.5 hidden items-center gap-0.5 text-[11px] leading-none sm:flex [@media(max-height:480px)]:!hidden">
                  {[1, 2, 3].map((s) => (
                    <span key={s} className={s <= stars ? 'text-[#b45309]' : 'text-[#c9b492]'}>
                      ★
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Grand Master Crown Banner when all 6 chambers cleared */}
        {allSixCleared && (
          <div className="flex shrink-0 items-center justify-center gap-2 border-b-2 border-[var(--px-ink)] bg-[#fef3c7] px-4 py-1.5 text-xs font-extrabold text-[#6e450d]">
            <Crown className="h-4 w-4 text-[#b45309]" />
            <span>星穹密室破解大师 · 全 6 室终极通关荣耀达成！（总星级 {totalStarsEarned}/18 ★）</span>
            <Sparkles className="h-4 w-4 text-[#b45309]" />
          </div>
        )}

        {/* Main Workspace Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 sm:flex-row sm:gap-2.5 sm:p-3 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden">
          {/* Left / Center Puzzle Stage */}
          <div className="px-card flex shrink-0 flex-col items-center !bg-[#efe0be] p-2 sm:min-h-0 sm:flex-1 sm:shrink sm:overflow-y-auto sm:p-3 [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:shrink [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto">
            <div className="my-auto flex w-full flex-col items-center">
            {/* CHAMBER 1: Lights Out 3x3 */}
            {activeChamber === 1 && (
              <div className="flex flex-col items-center gap-2 sm:gap-2.5 [@media(max-height:480px)]:gap-1">
                <div className="text-xs font-bold text-[#6b3d1e]">
                  已点亮：{c1Grid.filter(Boolean).length} / 9 枚樱花符文
                </div>
                <div className="grid w-max grid-cols-3 gap-2 border-2 border-[#6b3d1e] bg-[#dfc596] p-2.5 shadow-[4px_4px_0_rgba(42,23,11,0.35)] sm:gap-2.5 sm:p-3 [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!p-1">
                  {c1Grid.map((lit, idx) => {
                    const isHint = c1HintIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleC1Click(idx)}
                        className={`relative flex h-14 w-14 shrink-0 flex-col items-center justify-center border-2 transition-all duration-150 active:scale-95 cursor-pointer sm:h-[90px] sm:w-[90px] [@media(max-height:480px)]:!h-[48px] [@media(max-height:480px)]:!w-[48px] ${
                          lit
                            ? 'border-[#b45309] bg-[#fef3c7] text-[#6e450d] shadow-[3px_3px_0_rgba(42,23,11,0.35)]'
                            : 'border-[#9c7a52] bg-[#f7ebd1] text-[#754a26] hover:border-[#6b3d1e]'
                        } ${isHint ? 'ring-4 ring-[#d97706]' : ''}`}
                      >
                        <span className={`inline-flex items-center justify-center transition-transform [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-6 [@media(max-height:480px)]:scale-75 ${lit ? 'scale-110' : 'opacity-40 grayscale'}`}>
                          <PixelUiIcon name="spring" size={30} />
                        </span>
                        <span className="mt-0.5 text-[10px] font-bold sm:mt-1 sm:text-[11px] [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-none">
                          {lit ? '已点亮' : '熄灭'}
                        </span>
                        {isHint && (
                          <span className="absolute -right-1.5 -top-1.5 border border-[#2a170b] bg-[#f59e0b] px-1.5 py-0.5 text-[11px] font-extrabold text-[#2a170b]">
                            点此
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CHAMBER 2: Mastermind 4-Rune Code */}
            {activeChamber === 2 && (
              <div className="flex w-full max-w-[490px] flex-col gap-3">
                {/* Active Draft Row + Submit */}
                <div className="border-2 border-[#b88246] bg-[var(--px-card-bg)] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs text-[#3b210e]">
                    <span className="min-w-0 font-bold">输入 4 位无重复符文（点槽清空）</span>
                    <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#754a26]">
                      剩余 {Math.max(0, MASTERMIND_MAX_ATTEMPTS - c2Attempts.length)} 次
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
                    <div className="flex items-center gap-2">
                      {[0, 1, 2, 3].map((slotIdx) => {
                        const val = c2Draft[slotIdx];
                        const revealedId = c2RevealedSlots[slotIdx];
                        return (
                          <div key={slotIdx} className="flex flex-col items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleC2ClearSlot(slotIdx)}
                              aria-label={`第 ${slotIdx + 1} 号符文槽${val !== null ? '，点击清空' : '（空）'}`}
                              className={`flex h-11 w-11 sm:h-13 sm:w-13 items-center justify-center border-2 text-2xl transition cursor-pointer ${
                                val !== null
                                  ? 'border-[#b45309] bg-[#fef3c7] hover:bg-[#fee2e2]'
                                  : revealedId !== undefined
                                    ? 'border-[#1e6b52] border-dashed bg-[#e6f2ec]'
                                    : 'border-[#b88246] border-dashed bg-[#f6e6c4]'
                              }`}
                              title="点击清空此槽"
                            >
                              {val !== null ? (
                                <MastermindRuneSprite id={val} size={28} />
                              ) : revealedId !== undefined ? (
                                <span className="opacity-55">
                                  <MastermindRuneSprite id={revealedId} size={24} />
                                </span>
                              ) : (
                                <span className="text-xs font-bold text-[#8a6d4b]">#{slotIdx + 1}</span>
                              )}
                            </button>
                            {revealedId !== undefined && (
                              <span className="inline-flex items-center gap-0.5 border border-[#1e6b52] bg-[#e6f2ec] px-1 text-[11px] font-bold text-[#14532d]">
                                <span>提示:</span>
                                <MastermindRuneSprite id={revealedId} size={12} />
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={c2Status !== 'playing' || c2Draft.some((v) => v === null)}
                      onClick={handleC2Submit}
                      className="px-btn px-btn-accent px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      验证密码
                    </button>
                  </div>

                  {/* 6 Rune Picker Buttons */}
                  <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {MASTERMIND_RUNES.map((rune) => {
                      const alreadyPicked = c2Draft.includes(rune.id);
                      return (
                        <button
                          key={rune.id}
                          type="button"
                          disabled={c2Status !== 'playing' || alreadyPicked}
                          onClick={() => handleC2PickRune(rune.id)}
                          className={`flex flex-col items-center border-2 px-1 py-1.5 transition active:scale-95 ${rune.accent} ${
                            alreadyPicked ? 'opacity-40 cursor-not-allowed' : 'hover:brightness-95 cursor-pointer'
                          }`}
                        >
                          <MastermindRuneSprite id={rune.id} size={22} />
                          <span className="mt-0.5 text-[11px] font-bold">{rune.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* History Rows */}
                <div className="flex max-h-[168px] flex-col gap-1.5 overflow-y-auto border-2 border-[#b88246] bg-[#faf0d7] p-2">
                  {c2Attempts.length === 0 ? (
                    <div className="px-2 py-6 text-center text-xs text-[#754a26] [text-wrap:balance]">
                      选 4 枚不同符文，点「验证密码」开始推演
                    </div>
                  ) : (
                    c2Attempts.map((att, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between border border-[#d8be92] bg-[var(--px-card-bg)] px-3 py-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-6 font-mono text-xs font-bold text-[#754a26]">#{idx + 1}</span>
                          <div className="flex items-center gap-1.5">
                            {att.guess.map((rid, sIdx) => (
                              <span
                                key={sIdx}
                                className="flex h-8 w-8 items-center justify-center border border-[#b88246] bg-[#f6e6c4]"
                                title={MASTERMIND_RUNES[rid].name}
                              >
                                <MastermindRuneSprite id={rid} size={20} />
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold">
                          <span className="inline-flex items-center gap-1 border border-[#1e6b52] bg-[#e6f2ec] px-2 py-0.5 text-[#14532d]">
                            <span className="inline-block h-2.5 w-2.5 border border-[#14532d] bg-[#1e6b52]" />
                            <span>{att.exact}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-[#78350f]">
                            <span className="inline-block h-2.5 w-2.5 border border-[#78350f] bg-[#d97706]" />
                            <span>{att.misplaced}</span>
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {c2Status === 'lost' && (
                  <div className="flex items-center justify-between border-2 border-[#b83b3b] bg-[#fbeceb] px-3 py-2 text-xs text-[#8f2d2d]">
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <span>次数耗尽！本次谜底：</span>
                      <strong className="inline-flex items-center gap-1.5">
                        {c2Secret.map((id, idx) => (
                          <span key={idx} className="inline-flex items-center gap-0.5">
                            <MastermindRuneSprite id={id} size={16} />
                            <span>{MASTERMIND_RUNES[id].name}</span>
                          </span>
                        ))}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={resetCurrentChamber}
                      className="px-btn px-btn-accent px-3 py-1 text-xs"
                    >
                      再试一次
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* CHAMBER 3: 6x6 Crystal Mirror Laser Canvas */}
            {activeChamber === 3 && (
              <LaserPuzzleCanvas
                level={CHAMBER3_LASER_LEVEL}
                mirrors={c3Mirrors}
                hintMirrorId={c3HintMirror}
                solved={c3Solved}
                onToggleMirror={handleC3ToggleMirror}
              />
            )}

            {/* CHAMBER 4: 4x4 Pixel Aqueduct Pipe Rotation */}
            {activeChamber === 4 && (
              <div className="flex w-full flex-col items-center gap-2 [@media(max-height:480px)]:gap-1">
                <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:text-[10px]">
                  <span className="inline-flex items-center gap-1 border-2 border-[#0369a1] bg-[#e0f2fe] px-2.5 py-0.5 font-bold text-[#0c4a6e]">
                    <PixelUiIcon name="rain" size={12} />
                    <span>起点：左上山泉</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 border-2 px-2.5 py-0.5 font-bold ${
                      c4WetSet.has(15)
                        ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#14532d]'
                        : 'border-[#b88246] bg-[var(--px-card-bg)] text-[#754a26]'
                    }`}
                  >
                    <PixelUiIcon name="spring" size={12} />
                    <span>终点：右下星莲（{c4WetSet.has(15) ? '已绽放！' : '待通水'}）</span>
                  </span>
                </div>

                <div className="grid w-full max-w-[332px] grid-cols-4 gap-1.5 border-2 border-[#6b3d1e] bg-[#dfc596] p-2.5 shadow-[4px_4px_0_rgba(42,23,11,0.35)] [@media(max-height:480px)]:max-w-[196px] [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:p-1.5">
                  {CHAMBER4_PIPE_DEFS.map((cellDef, idx) => {
                    const isWet = c4WetSet.has(idx);
                    const isSpring = idx === 0;
                    const isLotus = idx === 15;
                    const isHint = c4HintIdx === idx;
                    const mask = getPipeMask(cellDef.kind, c4Rots[idx]);

                    if (cellDef.kind === 'rock') {
                      return (
                        <div
                          key={idx}
                          className="flex aspect-square w-full flex-col items-center justify-center border-2 border-[#8a6d4b] bg-[#d3be9a] text-[#4a321b]"
                          title="青苔巨石（不可旋转）"
                        >
                          <svg viewBox="0 0 16 16" width="24" height="24" shapeRendering="crispEdges" aria-hidden="true">
                            <rect x="4" y="3" width="8" height="10" fill="#2a170b" />
                            <rect x="2" y="6" width="12" height="7" fill="#2a170b" />
                            <rect x="5" y="4" width="6" height="8" fill="#78716c" />
                            <rect x="3" y="7" width="10" height="5" fill="#57534e" />
                            <rect x="5" y="4" width="4" height="2" fill="#a8a29e" />
                            <rect x="4" y="6" width="3" height="2" fill="#22c55e" />
                            <rect x="9" y="8" width="2" height="2" fill="#16a34a" />
                          </svg>
                          <span className="mt-0.5 text-[11px] font-bold text-[#4a321b]">巨石</span>
                        </div>
                      );
                    }

                    const pipeColor = isWet ? '#0284c7' : '#8a6d4b';
                    const pipeCore = isWet ? '#7dd3fc' : '#c2a680';
                    const hasN = (mask & PIPE_N) !== 0;
                    const hasE = (mask & PIPE_E) !== 0;
                    const hasS = (mask & PIPE_S) !== 0;
                    const hasW = (mask & PIPE_W) !== 0;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleC4RotateTile(idx)}
                        aria-label={`旋转水渠管道格子 #${idx + 1}${isWet ? '（已通水）' : ''}`}
                        className={`relative flex aspect-square w-full items-center justify-center border-2 transition-all active:scale-95 cursor-pointer ${
                          isWet
                            ? 'border-[#0369a1] bg-[#dceff6]'
                            : 'border-[#9c7a52] bg-[#f7ebd1] hover:border-[#6b3d1e]'
                        } ${isHint ? 'ring-4 ring-[#d97706]' : ''}`}
                      >
                        {/* Crisp Pixel-Style SVG Aqueduct Conduit */}
                        <svg viewBox="0 0 64 64" className="h-full w-full">
                          {/* Stone trench border */}
                          {hasN && <rect x="21" y="0" width="22" height="36" fill="#4a321b" />}
                          {hasS && <rect x="21" y="28" width="22" height="36" fill="#4a321b" />}
                          {hasW && <rect x="0" y="21" width="36" height="22" fill="#4a321b" />}
                          {hasE && <rect x="28" y="21" width="36" height="22" fill="#4a321b" />}
                          <circle cx="32" cy="32" r="11" fill="#4a321b" />

                          {/* Main channel */}
                          {hasN && <rect x="24" y="0" width="16" height="34" fill={pipeColor} />}
                          {hasS && <rect x="24" y="30" width="16" height="34" fill={pipeColor} />}
                          {hasW && <rect x="0" y="24" width="34" height="16" fill={pipeColor} />}
                          {hasE && <rect x="30" y="24" width="34" height="16" fill={pipeColor} />}
                          <circle cx="32" cy="32" r="8" fill={pipeColor} />

                          {/* Bright turquoise center current */}
                          {hasN && <rect x="29" y="0" width="6" height="32" fill={pipeCore} />}
                          {hasS && <rect x="29" y="32" width="6" height="32" fill={pipeCore} />}
                          {hasW && <rect x="0" y="29" width="32" height="6" fill={pipeCore} />}
                          {hasE && <rect x="32" y="29" width="32" height="6" fill={pipeCore} />}
                          <circle cx="32" cy="32" r="4" fill={isWet ? '#e0f2fe' : '#e5d4b6'} />
                        </svg>

                        {isSpring && (
                          <span className="pointer-events-none absolute flex h-7 w-7 items-center justify-center rounded-full px-keep-circle border border-[#0369a1] bg-[#e0f2fe]">
                            <PixelUiIcon name="rain" size={16} />
                          </span>
                        )}
                        {isLotus && (
                          <span
                            className={`pointer-events-none absolute flex h-7 w-7 items-center justify-center rounded-full px-keep-circle border transition-transform ${
                              isWet
                                ? 'scale-110 border-[#1e6b52] bg-[#e6f2ec]'
                                : 'border-[#8a6d4b] bg-[#f6e6c4]'
                            }`}
                          >
                            <PixelUiIcon name="spring" size={16} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CHAMBER 5: 4-Gear Coupled Clockwork Lock */}
            {activeChamber === 5 && (
              <div className="flex w-full flex-col items-center gap-4 [@media(max-height:480px)]:gap-1.5">
                <div className="inline-flex flex-wrap items-center justify-center gap-1.5 border-2 border-[#b88246] bg-[#fef3c7] px-3.5 py-1 text-xs font-bold text-[#451a03] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px]">
                  <span>目标：全部 4 枚表盘指针归位至 12 点</span>
                  <span className="inline-flex items-center gap-0.5 border border-[#b45309] bg-[#fff6e0] px-1.5 py-0.5">
                    <ClockworkCelestialGlyph index={0} size={13} />
                    <span>新月</span>
                  </span>
                  <span>（当前已对齐 {c5Gears.filter((v) => v === 0).length}/4）</span>
                </div>

                <div className="grid w-full max-w-[540px] grid-cols-2 gap-3 sm:grid-cols-4 [@media(max-height:480px)]:gap-1.5">
                  {CLOCKWORK_GEARS.map((gear, idx) => {
                    const pos = c5Gears[idx];
                    const aligned = pos === 0;
                    const isHint = c5HintGear === idx;
                    const angleDeg = pos * 60;

                    return (
                      <button
                        key={gear.id}
                        type="button"
                        onClick={() => handleC5ClickGear(idx)}
                        className={`group relative flex flex-col items-center border-2 p-3 transition-all active:scale-95 cursor-pointer [@media(max-height:480px)]:p-1.5 ${
                          aligned
                            ? 'border-[#1e6b52] bg-[#e6f2ec] shadow-[3px_3px_0_rgba(42,23,11,0.28)]'
                            : 'border-[#b88246] bg-[var(--px-card-bg)] hover:border-[#6b3d1e]'
                        } ${isHint ? 'ring-4 ring-[#d97706]' : ''}`}
                      >
                        <div className="mb-1 text-xs font-extrabold text-[#3b210e] [@media(max-height:480px)]:mb-0.5 [@media(max-height:480px)]:text-[11px]">
                          #{idx + 1} {gear.name}
                        </div>

                        {/* Clockwork Brass Dial */}
                        <div className="relative my-1 flex h-24 w-24 items-center justify-center [@media(max-height:480px)]:my-0.5 [@media(max-height:480px)]:h-14 [@media(max-height:480px)]:w-14">
                          {/* Top 12 o'clock target notch */}
                          <div className="absolute -top-1.5 z-10 h-3 w-3 rotate-45 border border-[#2a170b] bg-[#e7a93b]" />

                          {/* Gear SVG */}
                          <svg
                            viewBox="0 0 100 100"
                            className="h-full w-full transition-transform duration-200"
                            style={{ transform: `rotate(${angleDeg}deg)` }}
                          >
                            {/* Outer gear teeth */}
                            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                              <rect
                                key={deg}
                                x="45"
                                y="2"
                                width="10"
                                height="12"
                                rx="2"
                                fill={aligned ? '#1e6b52' : gear.ringColor}
                                transform={`rotate(${deg} 50 50)`}
                              />
                            ))}
                            {/* Main brass ring */}
                            <circle
                              cx="50"
                              cy="50"
                              r="39"
                              fill="#2a170b"
                              stroke={aligned ? '#1e6b52' : gear.ringColor}
                              strokeWidth="5"
                            />
                            {/* Inner dashed ring */}
                            <circle
                              cx="50"
                              cy="50"
                              r="26"
                              fill="none"
                              stroke="rgba(251, 191, 36, 0.45)"
                              strokeWidth="1.5"
                              strokeDasharray="4 4"
                            />
                            {/* Pointer needle pointing at 12 o'clock when pos=0 */}
                            <polygon points="50,14 44,34 56,34" fill={aligned ? '#6ee7b7' : '#fef08a'} />
                            <circle cx="50" cy="50" r="8" fill={aligned ? '#10b981' : '#d97706'} />
                          </svg>

                          {/* Center Glyph */}
                          <span className="pointer-events-none absolute flex items-center justify-center">
                            <ClockworkCelestialGlyph index={pos} size={20} />
                          </span>
                        </div>

                        <div className="mt-1 font-mono text-xs font-bold text-[#3b210e]">
                          刻度 {pos}/6 {aligned ? '✓' : ''}
                        </div>
                        <span className="mt-1 border border-[#b88246] bg-[#f6e6c4] px-2 py-0.5 text-[11px] font-semibold text-[#6e450d]">
                          {gear.linkLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CHAMBER 6: 7x7 Dual-Mirror + Star Portal Finale */}
            {activeChamber === 6 && (
              <LaserPuzzleCanvas
                level={CHAMBER6_LASER_LEVEL}
                mirrors={c6Mirrors}
                hintMirrorId={c6HintMirror}
                solved={c6Solved}
                onToggleMirror={handleC6ToggleMirror}
              />
            )}
            </div>
          </div>

          {/* Right Info, Hint & Clear Panel */}
          <div className="px-card flex w-full shrink-0 flex-col justify-between gap-2 p-2.5 sm:w-[286px] sm:p-3 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:w-[236px] [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:overflow-y-auto [@media(max-height:480px)]:p-2">
            <div className="flex flex-col gap-2 sm:gap-2.5 [@media(max-height:480px)]:gap-1.5">
              {/* Chamber Title & Stats */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="px-badge text-[11px]">
                    难度 {currentMeta.difficultyLabel}
                  </span>
                  <span className="px-plate inline-flex items-center gap-1 text-[11px] text-[#fde59c]">
                    {vaultSave.clearedIds.includes(currentMeta.id) ? (
                      '已领首通'
                    ) : (
                      <>
                        <span>首通 +{currentMeta.firstClearCoins}</span>
                        <PixelUiIcon name="honey" size={11} />
                      </>
                    )}
                  </span>
                </div>
                <h3 className="mt-1.5 text-base font-extrabold text-[#3b210e] [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-sm">{currentMeta.title}</h3>
                <p className="text-xs font-medium text-[#754a26] [@media(max-height:480px)]:hidden">{currentMeta.subtitle}</p>
              </div>

              {/* Rule Card */}
              <div className="border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] p-2.5 text-xs leading-relaxed text-[#3b210e] [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)]:text-[11px] [@media(max-height:480px)]:leading-snug">
                <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#8c5a14]">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="guide" size={12} />
                    <span>机关说明</span>
                  </span>
                  <span className="font-mono font-bold text-[#1e6b52]">{activeMovesDisplay}</span>
                </div>
                {currentMeta.ruleSummary}
              </div>

              {/* Hint Box */}
              {hintText && (
                <div className="border-2 border-[#b45309] bg-[#fef3c7] p-2.5 text-xs leading-relaxed text-[#451a03]">
                  <div className="mb-0.5 flex items-center gap-1 font-extrabold text-[#8c5a14]">
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>机关提示</span>
                  </div>
                  {hintText}
                </div>
              )}

              {/* Clear Celebration Banner */}
              {clearBanner && clearBanner.chamberId === activeChamber && (
                clearBanner.storageError ? (
                  <div
                    role="alert"
                    className="border-2 border-[#b91c1c] bg-[#fef2f2] p-3 text-center"
                  >
                    <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold text-[#991b1b]">
                      <Lock className="h-4 w-4 text-[#b91c1c]" />
                      <span>存档写入失败</span>
                    </div>
                    <p className="mt-1 text-xs font-semibold leading-relaxed text-[#7f1d1d]">
                      {clearBanner.storageError}
                    </p>
                  </div>
                ) : (
                  <div
                    role="status"
                    aria-live="polite"
                    className="border-2 border-[#1e6b52] bg-[#e6f2ec] p-3 text-center"
                  >
                    <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold text-[#14532d]">
                      <Unlock className="h-4 w-4 text-[#1e6b52]" />
                      <span>机关破译成功！</span>
                    </div>
                    <div className="mt-1 text-lg tracking-widest text-[#d97706]">
                      {'★'.repeat(clearBanner.stars)}
                      <span className="text-[#c9b492]">{'★'.repeat(3 - clearBanner.stars)}</span>
                    </div>
                    {clearBanner.awardedCoins > 0 && (
                      <div className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#8c5a14]">
                        <span>实际入账 +{clearBanner.awardedCoins}</span>
                        <PixelUiIcon name="honey" size={11} />
                        <span>蜜罐币！</span>
                      </div>
                    )}
                    {clearBanner.grandMasterTriggered && (
                      <div className="mt-1.5 inline-flex items-center gap-1 border border-[#b45309] bg-[#fef3c7] px-2 py-1 text-xs font-extrabold text-[#6e450d]">
                        <PixelUiIcon name="crown" size={12} />
                        <span>荣膺【星穹密室破解大师】全 6 室通关！</span>
                      </div>
                    )}
                    {activeChamber < 6 && (
                      <button
                        type="button"
                        onClick={() => selectChamber((activeChamber + 1) as 1 | 2 | 3 | 4 | 5 | 6)}
                        className="px-btn px-btn-accent mt-2.5 w-full py-1.5 text-xs"
                      >
                        <span>进入第 {activeChamber + 1} 室</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )
              )}
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-1.5 pt-1 [@media(min-width:640px)_and_(min-height:481px)]:flex [@media(min-width:640px)_and_(min-height:481px)]:flex-col [@media(min-width:640px)_and_(min-height:481px)]:gap-2 [@media(min-width:640px)_and_(min-height:481px)]:pt-2">
              <button
                type="button"
                onClick={triggerHint}
                className="px-btn px-btn-accent w-full py-1.5 text-xs sm:py-2 [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!py-1"
              >
                <Lightbulb className="h-4 w-4" />
                <span>机关提示 {activeHintsUsed > 0 ? `(已用 ${activeHintsUsed})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={resetCurrentChamber}
                className="px-btn w-full py-1.5 text-xs sm:py-2 [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!py-1"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重置本室</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
