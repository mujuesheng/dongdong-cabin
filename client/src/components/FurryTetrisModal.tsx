import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Flame,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  drawPixelfxEffect,
  type PixelfxEffectEntity,
  type PixelfxKind,
} from '../lib/pixelfxKineticVfx';
import {
  emitKoiBurst,
  emitKoiExplosion,
  emitKoiTrail,
  emitKoiVictoryShower,
  renderKoiParticles,
  spawnKoiParticle,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';
import { soundEngine } from '../lib/sound';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { useVisibilityPause } from '../lib/useVisibilityPause';

// ---------------------------------------------------------------------------
// Constants & Storage
// ---------------------------------------------------------------------------

const COLS = 10;
const ROWS = 20;
const CELL = 26;
const BOARD_PAD = 12;
const CANVAS_W = COLS * CELL + BOARD_PAD * 2; // 284
const CANVAS_H = ROWS * CELL + BOARD_PAD * 2; // 544

const tetrisBgGradCache = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();
const tetrisTrailGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedTetrisBgGrad(ctx: CanvasRenderingContext2D): CanvasGradient {
  let grad = tetrisBgGradCache.get(ctx);
  if (!grad) {
    grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, '#090d1f');
    grad.addColorStop(0.55, '#0c1129');
    grad.addColorStop(1, '#120d26');
    tetrisBgGradCache.set(ctx, grad);
  }
  return grad;
}

function getCachedTetrisTrailGrad(ctx: CanvasRenderingContext2D, color: string): CanvasGradient {
  let map = tetrisTrailGradCache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    tetrisTrailGradCache.set(ctx, map);
  }
  let grad = map.get(color);
  if (!grad) {
    if (map.size > 64) map.clear();
    grad = ctx.createLinearGradient(0, 0, 0, 1);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, color);
    map.set(color, grad);
  }
  return grad;
}

const MAX_LEVEL = 15;
const LINES_PER_LEVEL = 10;
const LOCK_DELAY_SEC = 0.45; // 450ms grace window when touching floor
const MAX_LOCK_RESETS = 15;
const CLEAR_FLASH_SEC = 0.19;
const TETRIS_INSTANT_COINS = 8;

const DAS_SEC = 0.145;
const ARR_SEC = 0.04;
const SOFT_DROP_INTERVAL_SEC = 0.042;

const BEST_STORAGE_KEY = 'dongdong_tetris_best_v1';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
type RotationState = 0 | 1 | 2 | 3;
type GamePhase = 'ready' | 'playing' | 'paused' | 'gameover';
type StartPresetId = 1 | 4 | 8;

interface ArcadeHonorGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  badgeClass: string;
  letterClass: string;
}

function getTetrisHonorGrade(score: number): ArcadeHonorGrade {
  if (score >= 15000) {
    return {
      grade: 'S',
      title: '霓虹宗师',
      badgeClass: 'border-amber-300 bg-[#3a2408] text-amber-200',
      letterClass: 'border-amber-200 bg-amber-400 text-[#1c1004]',
    };
  }
  if (score >= 7500) {
    return {
      grade: 'A',
      title: '连消高手',
      badgeClass: 'border-cyan-300 bg-[#0b2638] text-cyan-200',
      letterClass: 'border-cyan-200 bg-cyan-400 text-[#051824]',
    };
  }
  if (score >= 2500) {
    return {
      grade: 'B',
      title: '叠块新锐',
      badgeClass: 'border-emerald-400 bg-[#0a2b20] text-emerald-200',
      letterClass: 'border-emerald-200 bg-emerald-400 text-[#041a12]',
    };
  }
  return {
    grade: 'C',
    title: '霓虹萌新',
    badgeClass: 'border-indigo-400/80 bg-[#191836] text-indigo-200',
    letterClass: 'border-indigo-200 bg-indigo-400 text-[#0f0e24]',
  };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

interface PieceStyle {
  readonly type: TetrominoType;
  readonly main: string;
  readonly light: string;
  readonly dark: string;
  readonly rim: string;
  readonly ghostStroke: string;
  readonly ghostFill: string;
  readonly pawTint: string;
}

interface ActivePiece {
  type: TetrominoType;
  rot: RotationState;
  x: number;
  y: number;
}

interface StartPreset {
  readonly level: StartPresetId;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: PixelUiIconName;
  readonly desc: string;
  readonly badgeClass: string;
}

interface TetrisBestRecord {
  bestScore: number;
  maxLines: number;
  bestLevel: number;
}

interface BlockParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface DropTrail {
  x: number;
  yTop: number;
  yBot: number;
  w: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingBanner {
  text: string;
  subtext: string;
  color: string;
  accent: string;
  life: number;
  maxLife: number;
  big: boolean;
}

interface FloatingScore {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface BgStar {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
  color: string;
}

interface HudSnapshot {
  phase: GamePhase;
  startLevel: StartPresetId;
  score: number;
  lines: number;
  level: number;
  combo: number;
  maxCombo: number;
  backToBack: boolean;
  tetrisCount: number;
  holdPiece: TetrominoType | null;
  canHold: boolean;
  nextPieces: readonly TetrominoType[];
  sessionCoins: number;
  tetrisBonusCoins: number;
  settlementCoins: number;
  coinSaveFailed: boolean;
  bestSaveFailed: boolean;
  isNewBestScore: boolean;
  isNewMaxLines: boolean;
  isNewBestLevel: boolean;
}

// ---------------------------------------------------------------------------
// Speed Presets & Piece Palettes
// ---------------------------------------------------------------------------

const START_PRESETS: readonly StartPreset[] = [
  {
    level: 1,
    label: 'Lv.1 休闲入门',
    shortLabel: 'Lv.1 入门',
    icon: 'spring',
    desc: '轻松上手，稳扎稳打冲连消',
    badgeClass: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
  },
  {
    level: 4,
    label: 'Lv.4 进阶冲刺',
    shortLabel: 'Lv.4 进阶',
    icon: 'sparkle',
    desc: '经典街机节奏，高倍得分起步',
    badgeClass: 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200',
  },
  {
    level: 8,
    label: 'Lv.8 高手狂飙',
    shortLabel: 'Lv.8 狂飙',
    icon: 'firework',
    desc: '极速霓虹瀑布，挑战极限手速',
    badgeClass: 'border-rose-400/60 bg-rose-500/15 text-rose-200',
  },
];

const ALL_TYPES: readonly TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

const PIECE_STYLES: Readonly<Record<TetrominoType, PieceStyle>> = {
  I: {
    type: 'I',
    main: '#06b6d4',
    light: '#67e8f9',
    dark: '#0e7490',
    rim: '#cffafe',
    ghostStroke: 'rgba(103, 232, 249, 0.85)',
    ghostFill: 'rgba(6, 182, 212, 0.13)',
    pawTint: 'rgba(236, 254, 255, 0.72)',
  },
  O: {
    type: 'O',
    main: '#eab308',
    light: '#fde047',
    dark: '#a16207',
    rim: '#fef9c3',
    ghostStroke: 'rgba(253, 224, 71, 0.85)',
    ghostFill: 'rgba(234, 179, 8, 0.13)',
    pawTint: 'rgba(254, 252, 232, 0.75)',
  },
  T: {
    type: 'T',
    main: '#a855f7',
    light: '#d8b4fe',
    dark: '#6b21a8',
    rim: '#f3e8ff',
    ghostStroke: 'rgba(216, 180, 254, 0.85)',
    ghostFill: 'rgba(168, 85, 247, 0.14)',
    pawTint: 'rgba(250, 245, 255, 0.72)',
  },
  S: {
    type: 'S',
    main: '#10b981',
    light: '#6ee7b7',
    dark: '#047857',
    rim: '#d1fae5',
    ghostStroke: 'rgba(110, 231, 183, 0.85)',
    ghostFill: 'rgba(16, 185, 129, 0.14)',
    pawTint: 'rgba(236, 253, 245, 0.72)',
  },
  Z: {
    type: 'Z',
    main: '#f43f5e',
    light: '#fda4af',
    dark: '#9f1239',
    rim: '#ffe4e6',
    ghostStroke: 'rgba(253, 164, 175, 0.85)',
    ghostFill: 'rgba(244, 63, 94, 0.14)',
    pawTint: 'rgba(255, 241, 242, 0.72)',
  },
  J: {
    type: 'J',
    main: '#3b82f6',
    light: '#93c5fd',
    dark: '#1d4ed8',
    rim: '#dbeafe',
    ghostStroke: 'rgba(147, 197, 253, 0.85)',
    ghostFill: 'rgba(59, 130, 246, 0.14)',
    pawTint: 'rgba(239, 246, 255, 0.72)',
  },
  L: {
    type: 'L',
    main: '#f97316',
    light: '#fdba74',
    dark: '#c2410c',
    rim: '#ffedd5',
    ghostStroke: 'rgba(253, 186, 116, 0.85)',
    ghostFill: 'rgba(249, 115, 22, 0.14)',
    pawTint: 'rgba(255, 247, 237, 0.75)',
  },
};

// ---------------------------------------------------------------------------
// Authentic SRS Shapes & Wall-Kick Tables (screen coords: +x right, +y down)
// ---------------------------------------------------------------------------

type CellOffset = readonly [number, number];

const SRS_SHAPES: Readonly<Record<TetrominoType, readonly (readonly CellOffset[])[]>> = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

// Standard SRS JLSTZ wall-kick tests (converted to +y downward screen coordinates)
const JLSTZ_KICKS: Readonly<Record<string, readonly CellOffset[]>> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

// Standard SRS I-piece wall-kick tests (converted to +y downward screen coordinates)
const I_KICKS: Readonly<Record<string, readonly CellOffset[]>> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

// Gravity drop interval in seconds per row for Levels 1..15
const LEVEL_GRAVITY_SEC: readonly number[] = [
  0.84, // Lv.1
  0.72, // Lv.2
  0.61, // Lv.3
  0.51, // Lv.4
  0.42, // Lv.5
  0.34, // Lv.6
  0.27, // Lv.7
  0.21, // Lv.8
  0.165, // Lv.9
  0.13, // Lv.10
  0.105, // Lv.11
  0.088, // Lv.12
  0.074, // Lv.13
  0.064, // Lv.14
  0.055, // Lv.15
];

function getGravityInterval(level: number): number {
  const idx = Math.max(0, Math.min(LEVEL_GRAVITY_SEC.length - 1, level - 1));
  return LEVEL_GRAVITY_SEC[idx];
}

// ---------------------------------------------------------------------------
// Persistence Helpers
// ---------------------------------------------------------------------------

function loadTetrisBest(): TetrisBestRecord {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { bestScore: 0, maxLines: 0, bestLevel: 1 };
    }
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { bestScore: 0, maxLines: 0, bestLevel: 1 };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { bestScore: 0, maxLines: 0, bestLevel: 1 };
    }
    const rec = parsed as Record<string, unknown>;
    const bestScoreVal = Object.prototype.hasOwnProperty.call(rec, 'bestScore') ? rec.bestScore : undefined;
    const maxLinesVal = Object.prototype.hasOwnProperty.call(rec, 'maxLines') ? rec.maxLines : undefined;
    const bestLevelVal = Object.prototype.hasOwnProperty.call(rec, 'bestLevel') ? rec.bestLevel : undefined;
    return {
      bestScore: typeof bestScoreVal === 'number' && Number.isFinite(bestScoreVal) ? Math.max(0, Math.floor(bestScoreVal)) : 0,
      maxLines: typeof maxLinesVal === 'number' && Number.isFinite(maxLinesVal) ? Math.max(0, Math.floor(maxLinesVal)) : 0,
      bestLevel: typeof bestLevelVal === 'number' && Number.isFinite(bestLevelVal) ? Math.max(1, Math.min(MAX_LEVEL, Math.floor(bestLevelVal))) : 1,
    };
  } catch {
    return { bestScore: 0, maxLines: 0, bestLevel: 1 };
  }
}

function saveTetrisBest(rec: TetrisBestRecord): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(rec));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {
        // ignore dispatch errors
      }
    }
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 7-Bag Randomizer & Board Helpers
// ---------------------------------------------------------------------------

function generateShuffledBag(): TetrominoType[] {
  const bag: TetrominoType[] = [...ALL_TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

function createEmptyBoard(): (TetrominoType | null)[][] {
  return Array.from({ length: ROWS }, () => Array<TetrominoType | null>(COLS).fill(null));
}

function createBgStars(): BgStar[] {
  const palette = ['#67e8f9', '#d8b4fe', '#fde047', '#fda4af', '#6ee7b7'];
  const stars: BgStar[] = [];
  for (let i = 0; i < 28; i++) {
    stars.push({
      x: BOARD_PAD + Math.floor(Math.random() * (COLS * CELL)),
      y: BOARD_PAD + Math.floor(Math.random() * (ROWS * CELL)),
      size: i % 4 === 0 ? 2 : 1,
      phase: Math.random() * Math.PI * 2,
      speed: 1.4 + Math.random() * 2.2,
      color: palette[i % palette.length],
    });
  }
  return stars;
}

function getPieceCells(piece: ActivePiece): readonly CellOffset[] {
  return SRS_SHAPES[piece.type][piece.rot];
}

function getPieceBottomY(piece: ActivePiece): number {
  const cells = getPieceCells(piece);
  let maxCy = cells[0][1];
  for (let i = 1; i < cells.length; i++) {
    if (cells[i][1] > maxCy) maxCy = cells[i][1];
  }
  return piece.y + maxCy;
}

function canPlace(board: (TetrominoType | null)[][], piece: ActivePiece): boolean {
  const cells = getPieceCells(piece);
  for (let i = 0; i < cells.length; i++) {
    const cx = piece.x + cells[i][0];
    const cy = piece.y + cells[i][1];
    if (cx < 0 || cx >= COLS || cy >= ROWS) return false;
    if (cy >= 0 && board[cy][cx] !== null) return false;
  }
  return true;
}

function computeGhostY(board: (TetrominoType | null)[][], piece: ActivePiece): number {
  let gy = piece.y;
  while (canPlace(board, { ...piece, y: gy + 1 })) {
    gy++;
  }
  return gy;
}

// ---------------------------------------------------------------------------
// Crisp Pixel Tetromino Renderer (Zero blurred drop-shadows)
// ---------------------------------------------------------------------------

function drawNeonPixelBlock(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  size: number,
  type: TetrominoType,
  alpha = 1,
  flashMix = 0
): void {
  const style = PIECE_STYLES[type];
  const x = Math.round(px);
  const y = Math.round(py);
  const s = Math.round(size);

  ctx.save();
  try {
    if (alpha < 1) ctx.globalAlpha = alpha;

    // 1. Crisp 1px dark outer pixel border
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(x, y, s, s);

    // 2. Main neon fill
    ctx.fillStyle = style.main;
    ctx.fillRect(x + 1, y + 1, s - 2, s - 2);

    // 3. Top & Left bright bevel highlight
    const bev = Math.max(2, Math.floor(s * 0.14));
    ctx.fillStyle = style.light;
    ctx.fillRect(x + 1, y + 1, s - 2, bev);
    ctx.fillRect(x + 1, y + 1, bev, s - 2);

    // 4. Bottom & Right deep bevel shadow
    ctx.fillStyle = style.dark;
    ctx.fillRect(x + 1, y + s - 1 - bev, s - 2, bev);
    ctx.fillRect(x + s - 1 - bev, y + 1, bev, s - 2);

    // 5. Crisp top-left corner specular pixel
    ctx.fillStyle = style.rim;
    ctx.fillRect(x + 1, y + 1, bev, bev);

    // 6. Recessed inner neon panel
    const inset = bev + 2;
    if (s - inset * 2 >= 6) {
      ctx.fillStyle = style.dark;
      ctx.globalAlpha = alpha * 0.24;
      ctx.fillRect(x + inset, y + inset, s - inset * 2, s - inset * 2);
      ctx.globalAlpha = alpha;
    }

    // 7. Subtle Furry paw-highlight pixel glint (3 tiny toe beans + mini pad)
    if (s >= 18) {
      const cx = x + Math.floor(s * 0.5);
      const cy = y + Math.floor(s * 0.52);
      ctx.fillStyle = style.pawTint;
      // 3 tiny toe pixels
      ctx.fillRect(cx - 4, cy - 3, 2, 2);
      ctx.fillRect(cx - 1, cy - 5, 2, 2);
      ctx.fillRect(cx + 2, cy - 3, 2, 2);
      // Mini main paw pad
      ctx.fillRect(cx - 3, cy, 6, 3);
      ctx.fillRect(cx - 2, cy + 3, 4, 1);
    } else if (s >= 10) {
      ctx.fillStyle = style.rim;
      ctx.fillRect(x + 3, y + 3, 2, 2);
    }

    // 8. Lock-delay / line-clear flash overlay
    if (flashMix > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = Math.min(0.9, alpha * flashMix);
      ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    }
  } finally {
    ctx.restore();
  }
}

function drawGhostBlock(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  size: number,
  type: TetrominoType,
  pulse: number
): void {
  const style = PIECE_STYLES[type];
  const x = Math.round(px);
  const y = Math.round(py);
  const s = Math.round(size);

  ctx.save();
  try {
    // Translucent neon landing fill
    ctx.fillStyle = style.ghostFill;
    ctx.fillRect(x + 2, y + 2, s - 4, s - 4);

    // Crisp translucent dashed outline (4-edge integer fillRect, zero strokeRect/setLineDash)
    ctx.fillStyle = style.ghostStroke;
    ctx.globalAlpha = 0.65 + 0.22 * pulse;
    const dash = 4;
    const step = 7;
    const t = 2;
    const ox = x + 2;
    const oy = y + 2;
    const ow = s - 4;
    const oh = s - 4;
    for (let dx = 0; dx < ow; dx += step) {
      const seg = Math.min(dash, ow - dx);
      ctx.fillRect(ox + dx, oy, seg, t);
      ctx.fillRect(ox + dx, oy + oh - t, seg, t);
    }
    for (let dy = t; dy < oh - t; dy += step) {
      const seg = Math.min(dash, oh - t - dy);
      ctx.fillRect(ox, oy + dy, t, seg);
      ctx.fillRect(ox + ow - t, oy + dy, t, seg);
    }

    // Crisp 2px pixel corner ticks
    ctx.fillStyle = style.light;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x + 1, y + 1, 3, 2);
    ctx.fillRect(x + s - 4, y + 1, 3, 2);
    ctx.fillRect(x + 1, y + s - 3, 3, 2);
    ctx.fillRect(x + s - 4, y + s - 3, 3, 2);
  } finally {
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Mini Tetromino Preview Component (Hold & Next 3 Panels)
// ---------------------------------------------------------------------------

function MiniPiecePreview({
  piece,
  cellPx = 15,
  dimmed = false,
  emptyLabel = '空',
}: {
  piece: TetrominoType | null;
  cellPx?: number;
  dimmed?: boolean;
  emptyLabel?: string;
}) {
  if (!piece) {
    return (
      <div className="flex h-full w-full items-center justify-center text-[11px] font-bold text-slate-500">
        {emptyLabel}
      </div>
    );
  }

  const cells = SRS_SHAPES[piece][0];
  let minX = 4;
  let maxX = 0;
  let minY = 4;
  let maxY = 0;
  for (const [cx, cy] of cells) {
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  }

  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;
  const style = PIECE_STYLES[piece];

  return (
    <div
      className={`relative transition-opacity ${dimmed ? 'opacity-35 grayscale-[40%]' : 'opacity-100'}`}
      style={{
        width: cols * cellPx,
        height: rows * cellPx,
      }}
    >
      {cells.map(([cx, cy], idx) => (
        <div
          key={idx}
          className="absolute box-border border border-[#090d1a]"
          style={{
            left: (cx - minX) * cellPx,
            top: (cy - minY) * cellPx,
            width: cellPx,
            height: cellPx,
            backgroundColor: style.main,
            boxShadow: `inset 2px 2px 0 ${style.light}, inset -2px -2px 0 ${style.dark}`,
          }}
        >
          <div
            className="absolute left-[2px] top-[2px] h-[3px] w-[3px]"
            style={{ backgroundColor: style.rim }}
          />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Internal Mutable Engine State
// ---------------------------------------------------------------------------

interface EngineState {
  phase: GamePhase;
  startLevel: StartPresetId;
  board: (TetrominoType | null)[][];
  active: ActivePiece | null;
  holdPiece: TetrominoType | null;
  canHold: boolean;
  queue: TetrominoType[];

  score: number;
  lines: number;
  level: number;
  combo: number;
  maxCombo: number;
  backToBack: boolean;
  tetrisCount: number;

  sessionCoins: number;
  tetrisBonusCoins: number;
  settlementCoins: number;
  coinSaveFailed: boolean;
  bestSaveFailed: boolean;
  previousBest: number;
  isNewBestScore: boolean;
  isNewMaxLines: boolean;
  isNewBestLevel: boolean;

  // Timers
  gravityAcc: number;
  lockTimer: number;
  lockResets: number;
  lowestLockY: number;
  grounded: boolean;

  // Line clear flash phase
  clearingRows: number[];
  clearFlashTimer: number;

  // Input repeat (DAS / ARR)
  heldLeft: boolean;
  heldRight: boolean;
  heldDown: boolean;
  horizDir: -1 | 0 | 1;
  dasTimer: number;
  arrTimer: number;
  softDropAcc: number;

  // Visual juice
  shakeTimer: number;
  shakeIntensity: number;
  dangerPulse: number;
  particles: BlockParticle[];
  koiParticles: KoiParticle[];
  trails: DropTrail[];
  vfx: PixelfxEffectEntity[];
  banner: FloatingBanner | null;
  floaters: FloatingScore[];
  stars: BgStar[];
  endedAtPerfMs: number;
}

// ---------------------------------------------------------------------------
// Module-level session suspend cache (survives ArcadeHub unmount/remount)
// ---------------------------------------------------------------------------
let suspendedTetrisState: EngineState | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('furrytown:save-slot-changed', () => {
    suspendedTetrisState = null;
  });
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function FurryTetrisModal({
  open,
  character,
  onClose,
}: {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropDownRef = useRef<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedFrameDrawnRef = useRef(false);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef(false);
  const mutedRef = useRef(false);
  const bestRef = useRef<TetrisBestRecord>(loadTetrisBest());
  const kbLeftRef = useRef<Set<string>>(new Set());
  const kbRightRef = useRef<Set<string>>(new Set());
  const kbDownRef = useRef<Set<string>>(new Set());
  const touchLeftRef = useRef<Set<number>>(new Set());
  const touchRightRef = useRef<Set<number>>(new Set());
  const touchDownRef = useRef<Set<number>>(new Set());

  const [muted, setMuted] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth < 768 ||
      Boolean(window.matchMedia?.('(pointer: coarse)').matches)
    );
  });
  const [walletCoins, setWalletCoins] = useState<number>(() => getTownHoneyCoins());
  const [bestRecord, setBestRecord] = useState<TetrisBestRecord>(() => bestRef.current);

  const createInitialEngineState = useCallback((startLevel: StartPresetId): EngineState => {
    const queue = [...generateShuffledBag(), ...generateShuffledBag()];
    return {
      phase: 'ready',
      startLevel,
      board: createEmptyBoard(),
      active: null,
      holdPiece: null,
      canHold: true,
      queue,

      score: 0,
      lines: 0,
      level: startLevel,
      combo: 0,
      maxCombo: 0,
      backToBack: false,
      tetrisCount: 0,

      sessionCoins: 0,
      tetrisBonusCoins: 0,
      settlementCoins: 0,
      coinSaveFailed: false,
      bestSaveFailed: false,
      previousBest: bestRef.current.bestScore,
      isNewBestScore: false,
      isNewMaxLines: false,
      isNewBestLevel: false,

      gravityAcc: 0,
      lockTimer: 0,
      lockResets: 0,
      lowestLockY: 0,
      grounded: false,

      clearingRows: [],
      clearFlashTimer: 0,

      heldLeft: false,
      heldRight: false,
      heldDown: false,
      horizDir: 0,
      dasTimer: 0,
      arrTimer: 0,
      softDropAcc: 0,

      shakeTimer: 0,
      shakeIntensity: 0,
      dangerPulse: 0,
      particles: [],
      koiParticles: [],
      trails: [],
      vfx: [],
      banner: null,
      floaters: [],
      stars: createBgStars(),
      endedAtPerfMs: 0,
    };
  }, []);

  const stateRef = useRef<EngineState>(
    suspendedTetrisState &&
      (suspendedTetrisState.phase === 'playing' || suspendedTetrisState.phase === 'paused')
      ? {
          ...suspendedTetrisState,
          phase: 'paused',
          heldLeft: false,
          heldRight: false,
          heldDown: false,
          horizDir: 0,
          dasTimer: 0,
          arrTimer: 0,
          softDropAcc: 0,
        }
      : createInitialEngineState(1)
  );
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number } | null>(null);

  const buildHudSnapshot = useCallback((st: EngineState): HudSnapshot => {
    return {
      phase: st.phase,
      startLevel: st.startLevel,
      score: st.score,
      lines: st.lines,
      level: st.level,
      combo: st.combo,
      maxCombo: st.maxCombo,
      backToBack: st.backToBack,
      tetrisCount: st.tetrisCount,
      holdPiece: st.holdPiece,
      canHold: st.canHold,
      nextPieces: st.queue.slice(0, 3),
      sessionCoins: st.sessionCoins,
      tetrisBonusCoins: st.tetrisBonusCoins,
      settlementCoins: st.settlementCoins,
      coinSaveFailed: st.coinSaveFailed,
      bestSaveFailed: st.bestSaveFailed,
      isNewBestScore: st.isNewBestScore,
      isNewMaxLines: st.isNewMaxLines,
      isNewBestLevel: st.isNewBestLevel,
    };
  }, []);

  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(stateRef.current));

  const syncHud = useCallback(() => {
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
    setHud(buildHudSnapshot(stateRef.current));
  }, [buildHudSnapshot]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Preserve active/paused run across ArcadeHub unmount/remount
  useEffect(() => {
    return () => {
      const st = stateRef.current;
      if (st.phase === 'playing' || st.phase === 'paused') {
        suspendedTetrisState = {
          ...st,
          phase: 'paused',
          heldLeft: false,
          heldRight: false,
          heldDown: false,
          horizDir: 0,
          dasTimer: 0,
          arrTimer: 0,
          softDropAcc: 0,
        };
      } else {
        suspendedTetrisState = null;
      }
    };
  }, []);

  // Refresh wallet & best record when modal opens; preserve active/paused run across close/reopen
  useEffect(() => {
    backdropDownRef.current = false;
    if (!open) {
      const st = stateRef.current;
      st.heldLeft = false;
      st.heldRight = false;
      st.heldDown = false;
      st.horizDir = 0;
      st.dasTimer = 0;
      st.arrTimer = 0;
      st.softDropAcc = 0;
      if (st.phase === 'playing') {
        st.phase = 'paused';
        syncHud();
      }
      return;
    }
    setWalletCoins(getTownHoneyCoins());
    const loaded = loadTetrisBest();
    bestRef.current = loaded;
    setBestRecord(loaded);
    if (stateRef.current.phase === 'gameover') {
      stateRef.current = createInitialEngineState(stateRef.current.startLevel);
    }
    syncHud();
    window.requestAnimationFrame(() => {
      modalRef.current?.focus({ preventScroll: true });
    });
  }, [open, createInitialEngineState, syncHud]);

  // Unconditionally reset paused/suspended run and session coins when save slot changes (even while closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      suspendedTetrisState = null;
      const freshBest = loadTetrisBest();
      bestRef.current = freshBest;
      setBestRecord(freshBest);
      setWalletCoins(getTownHoneyCoins());
      stateRef.current = createInitialEngineState(stateRef.current.startLevel);
      syncHud();
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === BEST_STORAGE_KEY) {
        const freshBest = loadTetrisBest();
        bestRef.current = freshBest;
        setBestRecord(freshBest);
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        setWalletCoins(getTownHoneyCoins());
      }
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('storage', handleStorage);
    };
  }, [createInitialEngineState, syncHud]);

  // Explicitly measure stage container so the 10x20 playfield canvas ALWAYS has positive visible size
  useEffect(() => {
    if (!open) return;
    const stage = stageRef.current;
    if (!stage) return;

    const aspect = CANVAS_W / CANVAS_H;
    const updateFrame = () => {
      pausedFrameDrawnRef.current = false;
      wakeLoopRef.current?.();
      const rect = stage.getBoundingClientRect();
      const availW = Math.floor(rect.width);
      const availH = Math.floor(rect.height);
      if (availW <= 0 && availH <= 0) return;
      const isNarrow = typeof window !== 'undefined' && window.innerWidth < 640;
      const minDesktopH =
        typeof window !== 'undefined' && window.innerHeight < 520 ? 210 : 360;
      const targetH = isNarrow
        ? Math.max(220, Math.min(316, Math.floor(window.innerHeight * 0.39)))
        : Math.max(minDesktopH, availH > 0 ? availH : 544);
      const maxW = availW > 0 ? availW : Math.round(targetH * aspect);
      let h = targetH;
      let w = Math.floor(h * aspect);
      if (w > maxW) {
        w = Math.max(180, maxW);
        h = Math.floor(w / aspect);
      }
      setFrameSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };

    updateFrame();
    const ro = new ResizeObserver(() => updateFrame());
    ro.observe(stage);
    window.addEventListener('resize', updateFrame);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateFrame);
    };
  }, [open]);

  // -------------------------------------------------------------------------
  // Audio & VFX Helpers
  // -------------------------------------------------------------------------

  const playSfx = useCallback(
    (kind: 'move' | 'rotate' | 'hold' | 'softLock' | 'hardDrop' | 'clear' | 'tetris' | 'levelUp' | 'gameOver') => {
      if (mutedRef.current) return;
      switch (kind) {
        case 'move':
          soundEngine.playLampSwitch(false);
          break;
        case 'rotate':
          soundEngine.playLampSwitch(true);
          break;
        case 'hold':
          soundEngine.playDash();
          break;
        case 'softLock':
          soundEngine.playClick();
          break;
        case 'hardDrop':
          soundEngine.playHit();
          break;
        case 'clear':
          soundEngine.playHeal();
          break;
        case 'tetris':
          soundEngine.playSecretUnlock();
          break;
        case 'levelUp':
          soundEngine.playDoorOpen();
          break;
        case 'gameOver':
          soundEngine.playHurt();
          break;
      }
    },
    []
  );

  const awardHoneyCoins = useCallback(
    (amount: number): { ok: boolean; appliedDelta: number } => {
      if (amount <= 0) return { ok: true, appliedDelta: 0 };
      const credit = tryAddTownHoneyCoins(amount);
      setWalletCoins(credit.coins);
      return { ok: credit.ok, appliedDelta: credit.ok ? credit.appliedDelta : 0 };
    },
    []
  );

  const commitBestIfNeeded = useCallback((st: EngineState) => {
    const prev = loadTetrisBest();
    bestRef.current = prev;
    const nextScore = Math.max(prev.bestScore, st.score);
    const nextLines = Math.max(prev.maxLines, st.lines);
    const nextLevel = Math.max(prev.bestLevel, st.level);

    if (
      nextScore !== prev.bestScore ||
      nextLines !== prev.maxLines ||
      nextLevel !== prev.bestLevel
    ) {
      const updated: TetrisBestRecord = {
        bestScore: nextScore,
        maxLines: nextLines,
        bestLevel: nextLevel,
      };
      const saved = saveTetrisBest(updated);
      if (!saved) {
        st.bestSaveFailed = true;
        st.isNewBestScore = false;
        st.isNewMaxLines = false;
        st.isNewBestLevel = false;
        bestRef.current = prev;
        setBestRecord(prev);
        return;
      }
      st.bestSaveFailed = false;
      bestRef.current = updated;
      setBestRecord(updated);
    } else {
      st.bestSaveFailed = false;
    }

    if (st.score > 0 && st.score > st.previousBest) st.isNewBestScore = true;
    if (st.lines > prev.maxLines) st.isNewMaxLines = true;
    if (st.level > prev.bestLevel) st.isNewBestLevel = true;
  }, []);

  const spawnVfx = useCallback(
    (
      kind: PixelfxKind,
      x: number,
      y: number,
      colorOuter: string,
      colorCore: string,
      scale = 1.0,
      maxLife = 0.42,
      angle = 0
    ) => {
      const st = stateRef.current;
      if (st.vfx.length > 26) st.vfx.shift();
      st.vfx.push({
        kind,
        x,
        y,
        angle,
        colorOuter,
        colorCore,
        scale,
        life: maxLife,
        maxLife,
        seed: Math.random() * 10000,
      });
    },
    []
  );

  const spawnBlockParticles = useCallback(
    (x: number, y: number, color: string, count = 5, speedScale = 1) => {
      const st = stateRef.current;
      for (let i = 0; i < count; i++) {
        if (st.particles.length > 160) st.particles.shift();
        const ang = Math.random() * Math.PI * 2;
        const spd = (55 + Math.random() * 145) * speedScale;
        st.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45 * speedScale,
          size: i % 3 === 0 ? 4 : 3,
          color,
          life: 0.34 + Math.random() * 0.28,
          maxLife: 0.62,
          gravity: 340,
        });
      }
    },
    []
  );

  const spawnFloater = useCallback((x: number, y: number, text: string, color: string) => {
    const st = stateRef.current;
    if (st.floaters.length > 12) st.floaters.shift();
    st.floaters.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }, []);

  const showBanner = useCallback(
    (text: string, subtext: string, color: string, accent: string, big = false, duration = 1.35) => {
      stateRef.current.banner = {
        text,
        subtext,
        color,
        accent,
        life: duration,
        maxLife: duration,
        big,
      };
    },
    []
  );

  // -------------------------------------------------------------------------
  // Core Guideline Tetris Engine Operations
  // -------------------------------------------------------------------------

  const ensureQueueFilled = useCallback((st: EngineState) => {
    while (st.queue.length < 7) {
      st.queue.push(...generateShuffledBag());
    }
  }, []);

  const triggerGameOver = useCallback(
    (st: EngineState) => {
      if (st.phase === 'gameover') return;
      st.phase = 'gameover';
      st.endedAtPerfMs = performance.now();
      st.active = null;
      kbLeftRef.current.clear();
      kbRightRef.current.clear();
      kbDownRef.current.clear();
      touchLeftRef.current.clear();
      touchRightRef.current.clear();
      touchDownRef.current.clear();
      st.heldLeft = false;
      st.heldRight = false;
      st.heldDown = false;
      st.horizDir = 0;

      // Settlement Honey Coins: Math.min(90, Math.floor(lines * 2 + score / 500)) when lines >= 1
      if (st.lines >= 1) {
        const settle = Math.min(90, Math.floor(st.lines * 2 + st.score / 500));
        if (settle > 0) {
          const res = awardHoneyCoins(settle);
          if (res.ok) {
            st.settlementCoins = res.appliedDelta;
            st.sessionCoins += res.appliedDelta;
          } else {
            st.settlementCoins = 0;
            st.coinSaveFailed = true;
          }
        }
      }

      commitBestIfNeeded(st);
      emitKoiExplosion(
        st.koiParticles,
        BOARD_PAD + (COLS * CELL) * 0.5,
        BOARD_PAD + CELL * 2,
        '#f43f5e',
        1.15
      );
      playSfx('gameOver');
      syncHud();
    },
    [awardHoneyCoins, commitBestIfNeeded, playSfx, syncHud]
  );

  const spawnNextPiece = useCallback(
    (st: EngineState, forcedType?: TetrominoType): boolean => {
      ensureQueueFilled(st);
      const nextType = forcedType ?? st.queue.shift()!;
      ensureQueueFilled(st);

      const spawnX = 3;
      const primaryY = nextType === 'I' ? -1 : 0;
      const candidate: ActivePiece = {
        type: nextType,
        rot: 0,
        x: spawnX,
        y: primaryY,
      };

      if (canPlace(st.board, candidate)) {
        st.active = candidate;
      } else {
        const fallback: ActivePiece = { ...candidate, y: primaryY - 1 };
        if (canPlace(st.board, fallback)) {
          st.active = fallback;
        } else {
          triggerGameOver(st);
          return false;
        }
      }

      st.gravityAcc = 0;
      st.lockTimer = 0;
      st.lockResets = 0;
      st.lowestLockY = getPieceBottomY(st.active);
      st.grounded = !canPlace(st.board, { ...st.active, y: st.active.y + 1 });
      return true;
    },
    [ensureQueueFilled, triggerGameOver]
  );

  const resetLockIfGrounded = useCallback((st: EngineState) => {
    if (!st.active) return;
    const bottomY = getPieceBottomY(st.active);
    const nowGrounded = !canPlace(st.board, { ...st.active, y: st.active.y + 1 });
    if (bottomY > st.lowestLockY) {
      st.lowestLockY = bottomY;
      st.lockResets = 0;
      st.lockTimer = 0;
    } else if (st.grounded && st.lockResets < MAX_LOCK_RESETS) {
      st.lockTimer = 0;
      st.lockResets += 1;
    }
    st.grounded = nowGrounded;
  }, []);

  const tryMoveHorizontal = useCallback(
    (dx: -1 | 1, playSound = true): boolean => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || !st.active || st.clearingRows.length > 0) return false;
      const moved: ActivePiece = { ...st.active, x: st.active.x + dx };
      if (!canPlace(st.board, moved)) return false;
      st.active = moved;
      pausedFrameDrawnRef.current = false;
      resetLockIfGrounded(st);
      if (playSound) playSfx('move');
      return true;
    },
    [playSfx, resetLockIfGrounded]
  );

  const tryRotate = useCallback(
    (dir: 1 | -1): boolean => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || !st.active || st.clearingRows.length > 0) return false;
      const piece = st.active;
      if (piece.type === 'O') {
        playSfx('rotate');
        return true;
      }

      const fromRot = piece.rot;
      const toRot = (((fromRot + dir) % 4) + 4) % 4 as RotationState;
      const kickKey = `${fromRot}>${toRot}`;
      const kickTable = piece.type === 'I' ? I_KICKS[kickKey] : JLSTZ_KICKS[kickKey];

      for (let i = 0; i < kickTable.length; i++) {
        const [kx, ky] = kickTable[i];
        const candidate: ActivePiece = {
          type: piece.type,
          rot: toRot,
          x: piece.x + kx,
          y: piece.y + ky,
        };
        if (canPlace(st.board, candidate)) {
          st.active = candidate;
          pausedFrameDrawnRef.current = false;
          resetLockIfGrounded(st);
          playSfx('rotate');
          return true;
        }
      }
      return false;
    },
    [playSfx, resetLockIfGrounded]
  );

  const finishLineClearCollapse = useCallback(
    (st: EngineState) => {
      const cleared = [...st.clearingRows].sort((a, b) => a - b);
      const count = cleared.length;
      if (count === 0) return;

      // Remove cleared rows and prepend fresh empty rows
      const clearedSet = new Set(cleared);
      const remaining = st.board.filter((_, idx) => !clearedSet.has(idx));
      while (remaining.length < ROWS) {
        remaining.unshift(Array<TetrominoType | null>(COLS).fill(null));
      }
      st.board = remaining;
      st.clearingRows = [];
      st.clearFlashTimer = 0;

      // Update lines, level, combo, B2B, score
      const prevLevel = st.level;
      st.lines += count;
      st.level = Math.min(MAX_LEVEL, st.startLevel + Math.floor(st.lines / LINES_PER_LEVEL));
      st.combo += 1;
      if (st.combo > st.maxCombo) st.maxCombo = st.combo;

      const isTetris = count === 4;
      const wasB2B = st.backToBack;
      const isB2BTetris = isTetris && wasB2B;

      const basePoints = count === 1 ? 100 : count === 2 ? 300 : count === 3 ? 500 : 800;
      let clearScore = basePoints * prevLevel;
      if (isB2BTetris) {
        clearScore = Math.round(clearScore * 1.5);
      }

      const comboBonus = st.combo >= 2 ? 50 * (st.combo - 1) * prevLevel : 0;
      st.score += clearScore + comboBonus;
      st.backToBack = isTetris;

      // Visual & Coin Rewards
      const midRow = cleared[Math.floor(cleared.length / 2)];
      const midY = BOARD_PAD + midRow * CELL + CELL * 0.5;
      const centerX = BOARD_PAD + (COLS * CELL) * 0.5;

      if (isTetris) {
        st.tetrisCount += 1;
        const res = awardHoneyCoins(TETRIS_INSTANT_COINS);
        const earned = res.ok ? res.appliedDelta : 0;
        if (res.ok) {
          st.tetrisBonusCoins += earned;
          st.sessionCoins += earned;
        } else {
          st.coinSaveFailed = true;
        }

        st.shakeTimer = 0.34;
        st.shakeIntensity = 7.5;

        // Epic magicNova + weaponExplosion VFX bursts + full Koi Victory Shower!
        spawnVfx('magicNova', centerX, midY, '#a855f7', '#67e8f9', 1.55, 0.58, 0);
        spawnVfx('weaponExplosion', centerX - 64, midY - 12, '#f59e0b', '#fef08a', 1.35, 0.52, 0);
        spawnVfx('weaponExplosion', centerX + 64, midY + 12, '#06b6d4', '#cffafe', 1.35, 0.52, 0);
        spawnVfx('critImpact', centerX, midY, '#fde047', '#ffffff', 1.45, 0.44, 0.4);
        emitKoiVictoryShower(st.koiParticles, centerX, midY, 34);
        emitKoiBurst(st.koiParticles, centerX, midY, '#fde047', {
          kind: 'starGlint',
          count: 16,
          speed: 175,
          coreColor: '#ffffff',
          ringRadius: 42,
          gravity: 110,
          withPaw: true,
        });
        emitKoiBurst(st.koiParticles, centerX - 58, midY, '#38bdf8', {
          kind: 'crystalShard',
          count: 10,
          speed: 140,
          ringRadius: 28,
          gravity: 140,
        });
        emitKoiBurst(st.koiParticles, centerX + 58, midY, '#f472b6', {
          kind: 'crystalShard',
          count: 10,
          speed: 140,
          ringRadius: 28,
          gravity: 140,
        });

        const bannerTitle = isB2BTetris
          ? `★ B2B FURRY TETRIS!! +${clearScore}`
          : `★ FURRY TETRIS!! +${clearScore}`;
        const bannerSub = !res.ok
          ? '账本存储写入失败，蜜罐币暂未入账'
          : earned > 0
            ? st.combo >= 2
              ? `+${earned} 蜜罐币直发 · ${st.combo}连消 +${comboBonus}`
              : `+${earned} 蜜罐币立即到账!`
            : st.combo >= 2
              ? `${st.combo}连消 +${comboBonus}`
              : '四行清屏成功！';
        showBanner(bannerTitle, bannerSub, '#fef08a', '#f59e0b', true, 1.85);
        if (earned > 0) {
          spawnFloater(centerX, midY - 18, `+${earned} 蜜罐币`, '#fde047');
        } else {
          spawnFloater(centerX, midY - 18, `+${clearScore + comboBonus}`, '#fde047');
        }
        playSfx('tetris');
      } else {
        st.shakeTimer = 0.14;
        st.shakeIntensity = count >= 2 ? 3.5 : 2.0;

        // critImpact & koi-density crystalShard + starGlint bursts on 1-3 line clears!
        for (let i = 0; i < cleared.length; i++) {
          const ry = BOARD_PAD + cleared[i] * CELL + CELL * 0.5;
          spawnVfx('critImpact', centerX - 52, ry, '#38bdf8', '#e0f2fe', 1.05, 0.36, 0.3);
          spawnVfx('critImpact', centerX + 52, ry, '#d8b4fe', '#f3e8ff', 1.05, 0.36, -0.3);
          emitKoiBurst(st.koiParticles, centerX, ry, count === 3 ? '#c084fc' : count === 2 ? '#34d399' : '#38bdf8', {
            kind: 'crystalShard',
            count: 10 + count * 2,
            speed: 135,
            coreColor: '#ffffff',
            ringRadius: 24 + count * 4,
            gravity: 140,
            withPaw: st.combo >= 2 && i === 0,
          });
        }
        if (st.combo >= 2) {
          emitKoiVictoryShower(st.koiParticles, centerX, midY, Math.min(28, 14 + st.combo * 4));
        }

        const label = count === 1 ? 'SINGLE' : count === 2 ? 'DOUBLE!' : 'TRIPLE!!';
        if (st.combo >= 2) {
          showBanner(
            `${st.combo}x COMBO · ${label}`,
            `+${clearScore + comboBonus} 分`,
            '#67e8f9',
            '#a855f7',
            false,
            1.15
          );
        } else if (count >= 2) {
          showBanner(
            `✦ ${label} +${clearScore}`,
            count === 3 ? '再多一行就是 TETRIS!' : '霓虹连消加速中',
            '#a7f3d0',
            '#10b981',
            false,
            1.0
          );
        }
        spawnFloater(centerX, midY, `+${clearScore + comboBonus}`, '#67e8f9');
        playSfx('clear');
      }

      if (st.level > prevLevel) {
        spawnVfx('magicNova', centerX, BOARD_PAD + 80, '#10b981', '#fde047', 1.15, 0.48, 0);
        emitKoiBurst(st.koiParticles, centerX, BOARD_PAD + 80, '#fde047', {
          kind: 'starGlint',
          count: 14,
          speed: 145,
          coreColor: '#ffffff',
          ringRadius: 28,
          gravity: 90,
          withPaw: true,
        });
        spawnFloater(centerX, BOARD_PAD + 64, `▲ LEVEL UP Lv.${st.level}!`, '#fde047');
        if (!isTetris) playSfx('levelUp');
      }

      commitBestIfNeeded(st);
      spawnNextPiece(st);
      syncHud();
    },
    [
      awardHoneyCoins,
      commitBestIfNeeded,
      playSfx,
      showBanner,
      spawnFloater,
      spawnNextPiece,
      spawnVfx,
      syncHud,
    ]
  );

  const lockActivePiece = useCallback(
    (st: EngineState, wasHardDrop: boolean) => {
      if (!st.active) return;
      const piece = st.active;
      const cells = getPieceCells(piece);
      let allAboveTop = true;

      // Place blocks into board
      let sumX = 0;
      let maxRowY = 0;
      for (let i = 0; i < cells.length; i++) {
        const cx = piece.x + cells[i][0];
        const cy = piece.y + cells[i][1];
        sumX += cx;
        if (cy > maxRowY) maxRowY = cy;
        if (cy >= 0) {
          allAboveTop = false;
          if (cy < ROWS && cx >= 0 && cx < COLS) {
            st.board[cy][cx] = piece.type;
          }
        }
      }

      const avgPx = BOARD_PAD + ((sumX / cells.length) + 0.5) * CELL;
      const impactPy = BOARD_PAD + (Math.min(ROWS - 1, Math.max(0, maxRowY)) + 1) * CELL;
      const style = PIECE_STYLES[piece.type];

      // Crisp koi-density slashSpark & crystalShard dust wave along piece landing bottom edge!
      const bottomByCol = new Map<number, number>();
      for (let i = 0; i < cells.length; i++) {
        const cx = piece.x + cells[i][0];
        const cy = piece.y + cells[i][1];
        if (cy >= 0 && cy < ROWS && cx >= 0 && cx < COLS) {
          const prevBottom = bottomByCol.get(cx);
          if (prevBottom === undefined || cy > prevBottom) {
            bottomByCol.set(cx, cy);
          }
        }
      }
      const edgeCols = Array.from(bottomByCol.entries()).sort((a, b) => a[0] - b[0]);
      const midColIdx = (edgeCols.length - 1) * 0.5;
      edgeCols.forEach(([col, row], idx) => {
        const ex = BOARD_PAD + (col + 0.5) * CELL;
        const ey = BOARD_PAD + (row + 1) * CELL - 1;
        const spreadDir = idx < midColIdx ? -1 : idx > midColIdx ? 1 : (Math.random() < 0.5 ? -1 : 1);
        const burstMult = wasHardDrop ? 1.4 : 0.85;
        // Razor slashSpark skimming outward along landing floor
        spawnKoiParticle(st.koiParticles, {
          kind: 'slashSpark',
          x: ex,
          y: ey,
          vx: spreadDir * (75 + Math.random() * 95) * burstMult,
          vy: -(24 + Math.random() * 48) * burstMult,
          color: style.light,
          coreColor: '#ffffff',
          size: wasHardDrop ? 5 : 3.6,
          maxLife: wasHardDrop ? 0.34 : 0.24,
          gravity: 110,
          drag: 0.91,
        });
        // Sculpted crystalShard dust motes popping along bottom edge
        const shardCount = wasHardDrop ? 3 : 1;
        for (let k = 0; k < shardCount; k++) {
          spawnKoiParticle(st.koiParticles, {
            kind: k === 2 ? 'starGlint' : 'crystalShard',
            x: ex + (Math.random() - 0.5) * CELL * 0.7,
            y: ey - 1,
            vx: (spreadDir * (35 + Math.random() * 75) + (Math.random() - 0.5) * 40) * burstMult,
            vy: -(40 + Math.random() * 75) * burstMult,
            color: k % 2 === 0 ? style.main : style.light,
            coreColor: style.rim,
            size: wasHardDrop ? 4.2 + Math.random() * 1.8 : 3.2 + Math.random() * 1.2,
            maxLife: 0.3 + Math.random() * 0.22,
            gravity: 260,
            drag: 0.95,
          });
        }
      });

      if (wasHardDrop) {
        st.shakeTimer = Math.max(st.shakeTimer, 0.1);
        st.shakeIntensity = Math.max(st.shakeIntensity, 2.8);
        spawnVfx('landSmoke', avgPx, impactPy, style.main, style.light, 0.9, 0.32, 0);
        spawnBlockParticles(avgPx, impactPy - 4, style.light, 6, 0.8);
        spawnKoiParticle(st.koiParticles, {
          kind: 'shockRing',
          x: avgPx,
          y: impactPy - 2,
          color: style.main,
          coreColor: style.rim,
          size: 20,
          maxLife: 0.26,
          drag: 1,
        });
        playSfx('hardDrop');
      } else {
        playSfx('softLock');
      }

      st.active = null;
      st.canHold = true;
      st.lockTimer = 0;
      st.lockResets = 0;
      st.grounded = false;

      // Check full rows BEFORE Lock-Out so clearing lines rescues high stacks
      const fullRows: number[] = [];
      for (let r = 0; r < ROWS; r++) {
        let full = true;
        for (let c = 0; c < COLS; c++) {
          if (st.board[r][c] === null) {
            full = false;
            break;
          }
        }
        if (full) fullRows.push(r);
      }

      if (fullRows.length > 0) {
        st.clearingRows = fullRows;
        st.clearFlashTimer = CLEAR_FLASH_SEC;

        // Immediate celebratory shatter sparks + koi-density crystalShard & starGlint cascade across EVERY cleared row cell!
        for (const r of fullRows) {
          const py = BOARD_PAD + r * CELL + CELL * 0.5;
          for (let c = 0; c < COLS; c++) {
            const cellType = st.board[r][c];
            const cellStyle = cellType ? PIECE_STYLES[cellType] : null;
            const px = BOARD_PAD + c * CELL + CELL * 0.5;
            const colMain = cellStyle ? cellStyle.main : '#38bdf8';
            const colLight = cellStyle ? cellStyle.light : '#ffffff';
            const colRim = cellStyle ? cellStyle.rim : '#ffffff';
            if (c % 2 === 0) {
              spawnBlockParticles(
                px,
                py,
                colLight,
                fullRows.length === 4 ? 4 : 2,
                fullRows.length === 4 ? 1.35 : 0.9
              );
            }
            // Crystal shard cascade for every single cell in cleared row
            const shardN = fullRows.length === 4 ? 2 : 1;
            for (let k = 0; k < shardN; k++) {
              const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
              const spd = (65 + Math.random() * 110) * (fullRows.length === 4 ? 1.25 : 1);
              spawnKoiParticle(st.koiParticles, {
                kind: 'crystalShard',
                x: px + (Math.random() - 0.5) * 10,
                y: py + (Math.random() - 0.5) * 8,
                vx: Math.cos(ang) * spd + (c - COLS * 0.5) * 12,
                vy: Math.sin(ang) * spd,
                color: colMain,
                coreColor: colRim,
                size: 4.5 + Math.random() * 2,
                maxLife: 0.42 + Math.random() * 0.28,
                gravity: 240,
                drag: 0.96,
              });
            }
            // Shimmering starGlint for every cell
            spawnKoiParticle(st.koiParticles, {
              kind: 'starGlint',
              x: px + (Math.random() - 0.5) * 8,
              y: py + (Math.random() - 0.5) * 8,
              vx: (Math.random() - 0.5) * 70,
              vy: -30 - Math.random() * 65,
              color: colLight,
              coreColor: '#ffffff',
              size: fullRows.length === 4 ? 5.2 : 4.2,
              maxLife: 0.38 + Math.random() * 0.24,
              gravity: 40,
              drag: 0.94,
            });
          }
        }
        syncHud();
      } else {
        // Guideline Lock-Out: only game over if ALL 4 locked minos had cy < 0 with zero lines cleared
        if (allAboveTop) {
          triggerGameOver(st);
          return;
        }
        // Reset combo when a piece locks without clearing lines
        st.combo = 0;
        commitBestIfNeeded(st);
        spawnNextPiece(st);
        syncHud();
      }
    },
    [commitBestIfNeeded, playSfx, spawnBlockParticles, spawnNextPiece, spawnVfx, syncHud, triggerGameOver]
  );

  const performSoftDropStep = useCallback((): boolean => {
    const st = stateRef.current;
    if (st.phase !== 'playing' || !st.active || st.clearingRows.length > 0) return false;
    const next: ActivePiece = { ...st.active, y: st.active.y + 1 };
    if (canPlace(st.board, next)) {
      st.active = next;
      const bottomY = getPieceBottomY(st.active);
      const reachedNewLow = bottomY > st.lowestLockY;
      if (reachedNewLow) {
        st.lowestLockY = bottomY;
        st.lockResets = 0;
        st.lockTimer = 0;
      }
      st.score += 1;
      st.gravityAcc = 0;
      st.grounded = !canPlace(st.board, { ...next, y: next.y + 1 });
      if (!st.grounded && (st.lockResets < MAX_LOCK_RESETS || reachedNewLow)) {
        st.lockTimer = 0;
      }
      return true;
    }
    st.grounded = true;
    return false;
  }, []);

  const performHardDrop = useCallback(() => {
    const st = stateRef.current;
    if (st.phase !== 'playing' || !st.active || st.clearingRows.length > 0) return;

    const startY = st.active.y;
    const ghostY = computeGhostY(st.board, st.active);
    const dist = Math.max(0, ghostY - startY);

    if (dist > 0) {
      const cells = getPieceCells(st.active);
      let minCol = COLS;
      let maxCol = 0;
      let minRow = ROWS;
      for (const [cx, cy] of cells) {
        const bx = st.active.x + cx;
        if (bx < minCol) minCol = bx;
        if (bx > maxCol) maxCol = bx;
        if (cy < minRow) minRow = cy;
      }
      st.trails.push({
        x: BOARD_PAD + minCol * CELL,
        yTop: BOARD_PAD + Math.max(0, startY + minRow) * CELL,
        yBot: BOARD_PAD + (ghostY + minRow + 1) * CELL,
        w: (maxCol - minCol + 1) * CELL,
        color: PIECE_STYLES[st.active.type].light,
        life: 0.16,
        maxLife: 0.16,
      });
      // Delicate shimmering hard-drop trail motes
      const trailMidX = BOARD_PAD + ((minCol + maxCol + 1) * 0.5) * CELL;
      const trailSpanW = Math.max(CELL, (maxCol - minCol + 1) * CELL * 0.7);
      const steps = Math.min(6, Math.max(2, Math.floor(dist / 2)));
      for (let i = 0; i < steps; i++) {
        const frac = (i + 0.5) / steps;
        const ty = BOARD_PAD + (startY + minRow + dist * frac) * CELL;
        emitKoiTrail(
          st.koiParticles,
          trailMidX + (Math.random() - 0.5) * trailSpanW,
          ty,
          PIECE_STYLES[st.active.type].light,
          'starGlint',
          3.4
        );
      }
    }

    st.active = { ...st.active, y: ghostY };
    st.score += dist * 2;
    lockActivePiece(st, true);
  }, [lockActivePiece]);

  const performHold = useCallback(() => {
    const st = stateRef.current;
    if (st.phase !== 'playing' || !st.active || !st.canHold || st.clearingRows.length > 0) return;

    const currentType = st.active.type;
    const prevHold = st.holdPiece;
    st.holdPiece = currentType;
    st.canHold = false;
    playSfx('hold');

    if (prevHold) {
      spawnNextPiece(st, prevHold);
    } else {
      spawnNextPiece(st);
    }
    syncHud();
  }, [playSfx, spawnNextPiece, syncHud]);

  const clearAllDirectionalHolds = useCallback(() => {
    kbLeftRef.current.clear();
    kbRightRef.current.clear();
    kbDownRef.current.clear();
    touchLeftRef.current.clear();
    touchRightRef.current.clear();
    touchDownRef.current.clear();
    const st = stateRef.current;
    st.heldLeft = false;
    st.heldRight = false;
    st.heldDown = false;
    st.horizDir = 0;
    st.dasTimer = 0;
    st.arrTimer = 0;
    st.softDropAcc = 0;
  }, []);

  const pressLeftHold = useCallback(
    (source: { kind: 'kb'; code: string } | { kind: 'touch'; pointerId: number }) => {
      const st = stateRef.current;
      if (st.phase !== 'playing') return;
      if (source.kind === 'kb') {
        if (kbLeftRef.current.has(source.code)) return;
        kbLeftRef.current.add(source.code);
      } else {
        if (touchLeftRef.current.has(source.pointerId)) return;
        touchLeftRef.current.add(source.pointerId);
      }
      const wasLeft = st.heldLeft;
      st.heldLeft = kbLeftRef.current.size > 0 || touchLeftRef.current.size > 0;
      if (!wasLeft) {
        st.horizDir = -1;
        st.dasTimer = 0;
        st.arrTimer = 0;
        tryMoveHorizontal(-1, true);
      }
    },
    [tryMoveHorizontal]
  );

  const releaseLeftHold = useCallback(
    (source: { kind: 'kb'; code: string } | { kind: 'touch'; pointerId: number }) => {
      if (source.kind === 'kb') {
        kbLeftRef.current.delete(source.code);
      } else {
        touchLeftRef.current.delete(source.pointerId);
      }
      const st = stateRef.current;
      const nextLeft = kbLeftRef.current.size > 0 || touchLeftRef.current.size > 0;
      const nextRight = kbRightRef.current.size > 0 || touchRightRef.current.size > 0;
      st.heldLeft = nextLeft;
      st.heldRight = nextRight;
      if (!nextLeft) {
        const nextDir = nextRight ? 1 : 0;
        if (st.horizDir !== nextDir) {
          st.horizDir = nextDir;
          st.dasTimer = 0;
          st.arrTimer = 0;
        }
      }
    },
    []
  );

  const pressRightHold = useCallback(
    (source: { kind: 'kb'; code: string } | { kind: 'touch'; pointerId: number }) => {
      const st = stateRef.current;
      if (st.phase !== 'playing') return;
      if (source.kind === 'kb') {
        if (kbRightRef.current.has(source.code)) return;
        kbRightRef.current.add(source.code);
      } else {
        if (touchRightRef.current.has(source.pointerId)) return;
        touchRightRef.current.add(source.pointerId);
      }
      const wasRight = st.heldRight;
      st.heldRight = kbRightRef.current.size > 0 || touchRightRef.current.size > 0;
      if (!wasRight) {
        st.horizDir = 1;
        st.dasTimer = 0;
        st.arrTimer = 0;
        tryMoveHorizontal(1, true);
      }
    },
    [tryMoveHorizontal]
  );

  const releaseRightHold = useCallback(
    (source: { kind: 'kb'; code: string } | { kind: 'touch'; pointerId: number }) => {
      if (source.kind === 'kb') {
        kbRightRef.current.delete(source.code);
      } else {
        touchRightRef.current.delete(source.pointerId);
      }
      const st = stateRef.current;
      const nextLeft = kbLeftRef.current.size > 0 || touchLeftRef.current.size > 0;
      const nextRight = kbRightRef.current.size > 0 || touchRightRef.current.size > 0;
      st.heldLeft = nextLeft;
      st.heldRight = nextRight;
      if (!nextRight) {
        const nextDir = nextLeft ? -1 : 0;
        if (st.horizDir !== nextDir) {
          st.horizDir = nextDir;
          st.dasTimer = 0;
          st.arrTimer = 0;
        }
      }
    },
    []
  );

  const pressDownHold = useCallback(
    (source: { kind: 'kb'; code: string } | { kind: 'touch'; pointerId: number }) => {
      const st = stateRef.current;
      if (st.phase !== 'playing') return;
      if (source.kind === 'kb') {
        if (kbDownRef.current.has(source.code)) return;
        kbDownRef.current.add(source.code);
      } else {
        if (touchDownRef.current.has(source.pointerId)) return;
        touchDownRef.current.add(source.pointerId);
      }
      const wasDown = st.heldDown;
      st.heldDown = kbDownRef.current.size > 0 || touchDownRef.current.size > 0;
      if (!wasDown) {
        st.softDropAcc = 0;
        performSoftDropStep();
        syncHud();
      }
    },
    [performSoftDropStep, syncHud]
  );

  const releaseDownHold = useCallback(
    (source: { kind: 'kb'; code: string } | { kind: 'touch'; pointerId: number }) => {
      if (source.kind === 'kb') {
        kbDownRef.current.delete(source.code);
      } else {
        touchDownRef.current.delete(source.pointerId);
      }
      const st = stateRef.current;
      st.heldDown = kbDownRef.current.size > 0 || touchDownRef.current.size > 0;
      if (!st.heldDown) {
        st.softDropAcc = 0;
      }
    },
    []
  );

  const startGame = useCallback(
    (presetLevel?: StartPresetId) => {
      clearAllDirectionalHolds();
      const targetLevel = presetLevel ?? stateRef.current.startLevel;
      const fresh = createInitialEngineState(targetLevel);
      fresh.phase = 'playing';
      stateRef.current = fresh;
      spawnNextPiece(fresh);
      playSfx('levelUp');
      syncHud();
    },
    [clearAllDirectionalHolds, createInitialEngineState, playSfx, spawnNextPiece, syncHud]
  );

  const selectStartLevel = useCallback(
    (presetLevel: StartPresetId) => {
      const st = stateRef.current;
      if (st.phase === 'ready') {
        st.startLevel = presetLevel;
        st.level = presetLevel;
        playSfx('rotate');
        syncHud();
      } else {
        startGame(presetLevel);
      }
    },
    [playSfx, startGame, syncHud]
  );

  const togglePause = useCallback(() => {
    const st = stateRef.current;
    if (st.phase === 'playing') {
      st.phase = 'paused';
      clearAllDirectionalHolds();
      playSfx('softLock');
      syncHud();
    } else if (st.phase === 'paused') {
      st.phase = 'playing';
      playSfx('softLock');
      syncHud();
    }
  }, [clearAllDirectionalHolds, playSfx, syncHud]);

  const pauseOnVisibilityHide = useCallback(() => {
    clearAllDirectionalHolds();
    const st = stateRef.current;
    if (st.phase !== 'playing') return;
    st.phase = 'paused';
    syncHud();
  }, [clearAllDirectionalHolds, syncHud]);

  useVisibilityPause(pauseOnVisibilityHide, open, { includeBlur: true });

  useEffect(() => {
    if (!open) {
      occludedRef.current = false;
      return;
    }
    const checkOcclusion = () => {
      const occluded = isElementOccludedByBlockingDialog(modalRef.current);
      const wasOccluded = occludedRef.current;
      occludedRef.current = occluded;
      if (occluded) {
        pauseOnVisibilityHide();
        stopLoopRef.current?.();
      } else if (wasOccluded) {
        pausedFrameDrawnRef.current = false;
        wakeLoopRef.current?.();
      }
    };
    checkOcclusion();
    return subscribeVisibleDialogs(checkOcclusion);
  }, [open, pauseOnVisibilityHide]);

  // -------------------------------------------------------------------------
  // Keyboard Controls (Full Cleanup on Unmount / Close)
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'Escape' || e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          playSfx('softLock');
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) {
        return;
      }

      const isInteractiveControl = Boolean(
        (e.target as HTMLElement | null)?.closest(
          'button, a[href], summary, [role="button"], [role="tab"]'
        )
      );

      const st = stateRef.current;

      if (e.code === 'KeyP' && !e.repeat) {
        if (st.phase === 'playing' || st.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      const gameoverGraceReady =
        st.phase !== 'gameover' || performance.now() - st.endedAtPerfMs >= 650;

      if (e.code === 'KeyR' && !e.repeat) {
        if (st.phase === 'paused' || (st.phase === 'gameover' && gameoverGraceReady)) {
          e.preventDefault();
          startGame();
        } else if (st.phase === 'gameover') {
          e.preventDefault();
        }
        return;
      }

      if (st.phase === 'ready' || st.phase === 'gameover') {
        if (e.code === 'Enter' || e.code === 'Space') {
          if (isInteractiveControl) return;
          e.preventDefault();
          if (!e.repeat && gameoverGraceReady) {
            startGame();
          }
        }
        return;
      }

      if (st.phase !== 'playing') return;

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          pressLeftHold({ kind: 'kb', code: e.code });
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          pressRightHold({ kind: 'kb', code: e.code });
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          pressDownHold({ kind: 'kb', code: e.code });
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'KeyX':
          e.preventDefault();
          if (!e.repeat) {
            tryRotate(1);
          }
          break;
        case 'KeyZ':
          e.preventDefault();
          if (!e.repeat) {
            tryRotate(-1);
          }
          break;
        case 'Space':
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          if (!e.repeat) {
            performHardDrop();
          }
          break;
        case 'KeyC':
        case 'ShiftLeft':
        case 'ShiftRight':
          e.preventDefault();
          if (!e.repeat) {
            performHold();
          }
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        releaseLeftHold({ kind: 'kb', code: e.code });
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        releaseRightHold({ kind: 'kb', code: e.code });
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        releaseDownHold({ kind: 'kb', code: e.code });
      }
    };

    const onBlur = () => {
      clearAllDirectionalHolds();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      clearAllDirectionalHolds();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    clearAllDirectionalHolds,
    open,
    performHardDrop,
    performHold,
    playSfx,
    pressDownHold,
    pressLeftHold,
    pressRightHold,
    releaseDownHold,
    releaseLeftHold,
    releaseRightHold,
    startGame,
    togglePause,
    tryRotate,
  ]);

  // -------------------------------------------------------------------------
  // 60fps Game Loop & Canvas Renderer (Zero blurred drop-shadows)
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!open) return;

    let disposed = false;
    let rafId = 0;
    let inTick = false;
    let lastTime = performance.now();
    let hudSyncAcc = 0;
    pausedFrameDrawnRef.current = false;

    const stopRaf = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const renderFrame = (ctx: CanvasRenderingContext2D, st: EngineState, now: number) => {
      if (ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      const reducedMotion = isPixelcoreReducedMotion();

      // Compute screen-shake offset
      let shakeX = 0;
      let shakeY = 0;
      if (st.shakeTimer > 0 && !reducedMotion) {
        const mag = st.shakeIntensity * (st.shakeTimer / 0.34);
        shakeX = Math.round((Math.random() * 2 - 1) * mag);
        shakeY = Math.round((Math.random() * 2 - 1) * mag);
      }

      ctx.save();
      try {
      ctx.translate(shakeX, shakeY);

      // 1. Deep Neon Synthwave Cabinet Background
      ctx.fillStyle = getCachedTetrisBgGrad(ctx);
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Outer arcade bezel
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, 4, CANVAS_W - 8, CANVAS_H - 8);
      ctx.fillStyle = '#070b18';
      ctx.fillRect(BOARD_PAD - 2, BOARD_PAD - 2, COLS * CELL + 4, ROWS * CELL + 4);

      // Neon accent corners on cabinet frame
      const cornerCol = st.backToBack ? '#fde047' : '#38bdf8';
      ctx.fillStyle = cornerCol;
      ctx.fillRect(4, 4, 14, 2);
      ctx.fillRect(4, 4, 2, 14);
      ctx.fillRect(CANVAS_W - 18, 4, 14, 2);
      ctx.fillRect(CANVAS_W - 6, 4, 2, 14);
      ctx.fillRect(4, CANVAS_H - 6, 14, 2);
      ctx.fillRect(4, CANVAS_H - 18, 2, 14);
      ctx.fillRect(CANVAS_W - 18, CANVAS_H - 6, 14, 2);
      ctx.fillRect(CANVAS_W - 6, CANVAS_H - 18, 2, 14);

      // 2. Subtle Twinkling Pixel Starfield inside board
      for (let i = 0; i < st.stars.length; i++) {
        const star = st.stars[i];
        const alpha = 0.14 + 0.24 * (0.5 + 0.5 * Math.sin(now * 0.002 * star.speed + star.phase));
        ctx.fillStyle = star.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(star.x, star.y, star.size, star.size);
      }
      ctx.globalAlpha = 1;

      // 3. Crisp 10x20 Neon Grid Lines
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let c = 1; c < COLS; c++) {
        const gx = BOARD_PAD + c * CELL + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, BOARD_PAD);
        ctx.lineTo(gx, BOARD_PAD + ROWS * CELL);
        ctx.stroke();
      }
      for (let r = 1; r < ROWS; r++) {
        const gy = BOARD_PAD + r * CELL + 0.5;
        ctx.beginPath();
        ctx.moveTo(BOARD_PAD, gy);
        ctx.lineTo(BOARD_PAD + COLS * CELL, gy);
        ctx.stroke();
      }

      // Danger zone tint at top 4 rows if stack reaches row 5 or higher
      let highestOccupied = ROWS;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (st.board[r][c] !== null) {
            highestOccupied = r;
            break;
          }
        }
        if (highestOccupied < ROWS) break;
      }
      if (highestOccupied <= 5 && st.phase === 'playing') {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.01);
        ctx.fillStyle = `rgba(244, 63, 94, ${0.06 + 0.08 * pulse})`;
        ctx.fillRect(BOARD_PAD, BOARD_PAD, COLS * CELL, CELL * 4);
        ctx.fillStyle = `rgba(251, 113, 133, ${0.4 + 0.4 * pulse})`;
        ctx.fillRect(BOARD_PAD, BOARD_PAD + CELL * 4 - 1, COLS * CELL, 1);
      }

      // 4. Hard-drop Neon Trails
      for (let i = 0; i < st.trails.length; i++) {
        const tr = st.trails[i];
        const th = tr.yBot - tr.yTop;
        if (th <= 0) continue;
        const ratio = Math.max(0, tr.life / tr.maxLife);
        ctx.save();
        try {
          ctx.globalAlpha = ratio * 0.28;
          ctx.translate(tr.x + 2, tr.yTop);
          ctx.scale(1, th);
          ctx.fillStyle = getCachedTetrisTrailGrad(ctx, tr.color);
          ctx.fillRect(0, 0, tr.w - 4, 1);
        } finally {
          ctx.restore();
        }
      }

      // 5. Locked Board Cells (with Line Clear Flash Sweep)
      const clearingSet = st.clearingRows.length > 0 ? new Set(st.clearingRows) : null;
      const flashRatio =
        st.clearingRows.length > 0
          ? Math.max(0, st.clearFlashTimer / CLEAR_FLASH_SEC)
          : 0;

      for (let r = 0; r < ROWS; r++) {
        const isClearing = clearingSet ? clearingSet.has(r) : false;
        for (let c = 0; c < COLS; c++) {
          const cellType = st.board[r][c];
          if (!cellType) continue;
          const bx = BOARD_PAD + c * CELL;
          const by = BOARD_PAD + r * CELL;

          if (isClearing) {
            const flashWhite = reducedMotion ? 0 : 0.55 + 0.45 * Math.sin(flashRatio * Math.PI * 3);
            drawNeonPixelBlock(ctx, bx, by, CELL, cellType, 0.35 + 0.65 * flashRatio, flashWhite);
          } else {
            drawNeonPixelBlock(ctx, bx, by, CELL, cellType, 1, 0);
          }
        }

        if (isClearing && !reducedMotion) {
          const by = BOARD_PAD + r * CELL;
          ctx.fillStyle = st.clearingRows.length === 4 ? '#fef08a' : '#e0f2fe';
          ctx.globalAlpha = flashRatio * 0.65;
          ctx.fillRect(BOARD_PAD, by + Math.floor(CELL * 0.35), COLS * CELL, Math.floor(CELL * 0.3));
          ctx.globalAlpha = 1;
        }
      }

      // 6. Ghost Piece Landing Silhouette & Active Piece
      if (st.active && st.clearingRows.length === 0) {
        const piece = st.active;
        const cells = getPieceCells(piece);
        const ghostY = computeGhostY(st.board, piece);
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);

        // Draw Ghost Piece first
        if (ghostY >= piece.y) {
          for (let i = 0; i < cells.length; i++) {
            const gx = piece.x + cells[i][0];
            const gy = ghostY + cells[i][1];
            if (gy < 0 || gy >= ROWS) continue;
            drawGhostBlock(
              ctx,
              BOARD_PAD + gx * CELL,
              BOARD_PAD + gy * CELL,
              CELL,
              piece.type,
              pulse
            );
          }
        }

        // Draw Active Piece (subtle flash tint during lock delay grace window)
        const lockProgress = st.grounded ? Math.min(1, st.lockTimer / LOCK_DELAY_SEC) : 0;
        const lockFlash = st.grounded ? lockProgress * 0.45 * (0.55 + 0.45 * Math.sin(now * 0.03)) : 0;

        for (let i = 0; i < cells.length; i++) {
          const ax = piece.x + cells[i][0];
          const ay = piece.y + cells[i][1];
          if (ay < 0 || ay >= ROWS) continue;
          drawNeonPixelBlock(
            ctx,
            BOARD_PAD + ax * CELL,
            BOARD_PAD + ay * CELL,
            CELL,
            piece.type,
            1,
            lockFlash
          );
        }

        // Crisp Lock-Delay grace bar along bottom border when grounded
        if (st.grounded && lockProgress > 0.02) {
          const remain = Math.max(0, 1 - lockProgress);
          const barW = Math.round(COLS * CELL * remain);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(BOARD_PAD, BOARD_PAD + ROWS * CELL + 2, COLS * CELL, 4);
          ctx.fillStyle = remain > 0.35 ? '#38bdf8' : '#fb7185';
          ctx.fillRect(BOARD_PAD, BOARD_PAD + ROWS * CELL + 2, barW, 4);
        }
      }

      // 7. Pixel Debris Particles
      for (let i = 0; i < st.particles.length; i++) {
        const p = st.particles[i];
        const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.fillStyle = '#090d1a';
        ctx.globalAlpha = alpha * 0.7;
        ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, p.size + 2, p.size + 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // 8. Kinetic Pixelfx VFX & Koi-Density Micro-Pixel Particles
      for (let i = 0; i < st.vfx.length; i++) {
        drawPixelfxEffect(ctx, st.vfx[i], now);
      }
      renderKoiParticles(ctx, st.koiParticles, now);

      // 9. Floating Score Popups
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < st.floaters.length; i++) {
        const fl = st.floaters[i];
        const alpha = Math.max(0, Math.min(1, (fl.life / fl.maxLife) * 1.4));
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          ctx.font = 'bold 13px monospace';
          ctx.fillStyle = '#090d1a';
          ctx.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
          ctx.fillStyle = fl.color;
          ctx.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
        } finally {
          ctx.restore();
        }
      }

      // 10. Crisp Center Celebration Banner ("★ FURRY TETRIS!! +800" / Combo)
      if (st.banner && st.banner.life > 0) {
        const bn = st.banner;
        const progress = 1 - bn.life / bn.maxLife;
        const alpha = progress < 0.12 ? progress / 0.12 : progress > 0.78 ? (1 - progress) / 0.22 : 1;
        const yOff = progress < 0.12 ? (1 - progress / 0.12) * 12 : 0;
        const bx = BOARD_PAD + 6;
        const bw = COLS * CELL - 12;
        const bh = bn.big ? 56 : 44;
        const by = Math.round(BOARD_PAD + (ROWS * CELL) * 0.34 - bh * 0.5 - yOff);

        ctx.save();
        try {
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.fillStyle = 'rgba(9, 13, 28, 0.92)';
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = bn.accent;
          ctx.fillRect(bx, by, bw, 2);
          ctx.fillRect(bx, by + bh - 2, bw, 2);
          ctx.fillRect(bx, by + 2, 2, bh - 4);
          ctx.fillRect(bx + bw - 2, by + 2, 2, bh - 4);

          // Corner accent dots
          ctx.fillStyle = bn.color;
          ctx.fillRect(bx + 3, by + 3, 4, 4);
          ctx.fillRect(bx + bw - 7, by + 3, 4, 4);
          ctx.fillRect(bx + 3, by + bh - 7, 4, 4);
          ctx.fillRect(bx + bw - 7, by + bh - 7, 4, 4);

          ctx.font = bn.big ? '900 13px system-ui, sans-serif' : '800 12px system-ui, sans-serif';
          ctx.fillStyle = bn.color;
          ctx.fillText(bn.text, CANVAS_W / 2, by + (bn.big ? 21 : 17));

          ctx.font = '700 10px system-ui, sans-serif';
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(bn.subtext, CANVAS_W / 2, by + (bn.big ? 40 : 33));
        } finally {
          ctx.restore();
        }
      }

      // Crisp Inner Board Frame Outline (non-overlapping 4-edge integer fillRect, t = 2)
      const fx = BOARD_PAD - 2;
      const fy = BOARD_PAD - 2;
      const fw = COLS * CELL + 4;
      const fh = ROWS * CELL + 4;
      ctx.fillStyle = st.backToBack ? 'rgba(253, 224, 71, 0.55)' : 'rgba(56, 189, 248, 0.4)';
      ctx.fillRect(fx, fy, fw, 2);
      ctx.fillRect(fx, fy + fh - 2, fw, 2);
      ctx.fillRect(fx, fy + 2, 2, fh - 4);
      ctx.fillRect(fx + fw - 2, fy + 2, 2, fh - 4);
      } finally {
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      inTick = true;
      try {
        rafId = 0;
        if (disposed || (typeof document !== 'undefined' && document.hidden) || occludedRef.current) {
          return;
        }
        const st = stateRef.current;
        if (st.phase === 'paused' && pausedFrameDrawnRef.current) {
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        // Update visual timers when not paused (so gameover explosions finish, pause freezes cleanly)
        if (st.phase !== 'paused') {
          if (st.shakeTimer > 0) st.shakeTimer = Math.max(0, st.shakeTimer - dt);

          for (let i = st.particles.length - 1; i >= 0; i--) {
            const p = st.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += p.gravity * dt;
            p.life -= dt;
            if (p.life <= 0) st.particles.splice(i, 1);
          }
          updateKoiParticles(st.koiParticles, dt);

          for (let i = st.trails.length - 1; i >= 0; i--) {
            st.trails[i].life -= dt;
            if (st.trails[i].life <= 0) st.trails.splice(i, 1);
          }

          for (let i = st.vfx.length - 1; i >= 0; i--) {
            st.vfx[i].life -= dt;
            if (st.vfx[i].life <= 0) st.vfx.splice(i, 1);
          }

          for (let i = st.floaters.length - 1; i >= 0; i--) {
            const fl = st.floaters[i];
            fl.y += fl.vy * dt;
            fl.life -= dt;
            if (fl.life <= 0) st.floaters.splice(i, 1);
          }

          if (st.banner) {
            st.banner.life -= dt;
            if (st.banner.life <= 0) st.banner = null;
          }
        }

        // Active gameplay simulation
        if (st.phase === 'playing') {
          if (st.clearingRows.length > 0) {
            st.clearFlashTimer -= dt;
            if (st.clearFlashTimer <= 0) {
              finishLineClearCollapse(st);
            }
          } else if (st.active) {
            // 1. Horizontal DAS / ARR
            if (st.horizDir !== 0) {
              st.dasTimer += dt;
              if (st.dasTimer >= DAS_SEC) {
                st.arrTimer += dt;
                while (st.arrTimer >= ARR_SEC) {
                  st.arrTimer -= ARR_SEC;
                  if (!tryMoveHorizontal(st.horizDir, false)) break;
                }
              }
            }

            // 2. Soft Drop vs Gravity
            if (st.heldDown) {
              st.softDropAcc += dt;
              while (st.softDropAcc >= SOFT_DROP_INTERVAL_SEC) {
                st.softDropAcc -= SOFT_DROP_INTERVAL_SEC;
                if (!performSoftDropStep()) break;
              }
            } else {
              const gravInterval = getGravityInterval(st.level);
              st.gravityAcc += dt;
              while (st.gravityAcc >= gravInterval) {
                st.gravityAcc -= gravInterval;
                if (!st.active) break;
                const down: ActivePiece = { ...st.active, y: st.active.y + 1 };
                if (canPlace(st.board, down)) {
                  st.active = down;
                  const bottomY = getPieceBottomY(st.active);
                  const reachedNewLow = bottomY > st.lowestLockY;
                  if (reachedNewLow) {
                    st.lowestLockY = bottomY;
                    st.lockResets = 0;
                    st.lockTimer = 0;
                  }
                  st.grounded = !canPlace(st.board, { ...down, y: down.y + 1 });
                  if (!st.grounded && (st.lockResets < MAX_LOCK_RESETS || reachedNewLow)) {
                    st.lockTimer = 0;
                  }
                } else {
                  st.grounded = true;
                  break;
                }
              }
            }

            // 3. Lock Delay (450ms grace window when touching floor)
            if (st.active) {
              const touchingFloor = !canPlace(st.board, { ...st.active, y: st.active.y + 1 });
              st.grounded = touchingFloor;
              if (touchingFloor) {
                st.lockTimer += dt;
                if (st.lockTimer >= LOCK_DELAY_SEC) {
                  lockActivePiece(st, false);
                }
              } else if (st.lockResets < MAX_LOCK_RESETS || getPieceBottomY(st.active) > st.lowestLockY) {
                st.lockTimer = 0;
              }
            }
          }

          // Periodic HUD sync (for soft drop score updates)
          hudSyncAcc += dt;
          if (hudSyncAcc >= 0.12) {
            hudSyncAcc = 0;
            syncHud();
          }
        }

        const canvas = canvasRef.current;
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            renderFrame(ctx, st, now);
          }
        }

        if (st.phase === 'paused') {
          pausedFrameDrawnRef.current = true;
          return;
        }
        pausedFrameDrawnRef.current = false;

        if (
          !disposed &&
          !(typeof document !== 'undefined' && document.hidden) &&
          !occludedRef.current &&
          rafId === 0
        ) {
          rafId = window.requestAnimationFrame(tick);
        }
      } finally {
        inTick = false;
      }
    };

    const startRaf = () => {
      if (disposed || inTick || rafId !== 0) return;
      if ((typeof document !== 'undefined' && document.hidden) || occludedRef.current) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    wakeLoopRef.current = startRaf;
    stopLoopRef.current = stopRaf;

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        stopRaf();
      } else {
        occludedRef.current = isElementOccludedByBlockingDialog(modalRef.current);
        if (occludedRef.current) return;
        pausedFrameDrawnRef.current = false;
        startRaf();
      }
    };

    const onResize = () => {
      pausedFrameDrawnRef.current = false;
      startRaf();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    window.addEventListener('resize', onResize);
    occludedRef.current = isElementOccludedByBlockingDialog(modalRef.current);
    startRaf();
    return () => {
      disposed = true;
      wakeLoopRef.current = null;
      stopLoopRef.current = null;
      stopRaf();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      window.removeEventListener('resize', onResize);
    };
  }, [open, finishLineClearCollapse, lockActivePiece, performSoftDropStep, syncHud, tryMoveHorizontal]);

  if (!open) return null;

  const currentPreset = START_PRESETS.find((p) => p.level === hud.startLevel) ?? START_PRESETS[0];
  const linesIntoLevel = hud.lines % LINES_PER_LEVEL;
  const levelProgressPct = hud.level >= MAX_LEVEL ? 100 : (linesIntoLevel / LINES_PER_LEVEL) * 100;
  const honorGrade = getTetrisHonorGrade(hud.score);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="霓虹像素俄罗斯方块"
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
        if (shouldClose) onClose();
      }}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal max-h-[96dvh] h-[min(94dvh,720px)] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full w-full max-w-4xl text-slate-100 focus:outline-none"
      >
        {/* Top Header Bar */}
        <div className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-4 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="tetris" size={24} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6" />
            <h2 className="truncate whitespace-nowrap text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              霓虹像素俄罗斯方块
            </h2>
            <span className="px-plate hidden shrink-0 whitespace-nowrap text-[10px] lg:inline-block">
              Furry Neon Stack
            </span>
            <span className={`hidden shrink-0 whitespace-nowrap border-2 px-1.5 py-0.5 text-[10px] font-bold sm:inline-block ${currentPreset.badgeClass}`}>
              Lv.{hud.level}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap py-1 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={14} />
              <span>{walletCoins}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                togglePause();
              }}
              disabled={hud.phase !== 'playing' && hud.phase !== 'paused'}
              className={`px-btn shrink-0 whitespace-nowrap px-2 py-1 text-[11px] max-sm:w-[28px] max-sm:px-0 disabled:opacity-40 ${
                hud.phase === 'paused' ? 'px-btn-accent' : ''
              }`}
              title="暂停 / 继续 (P)"
              aria-label={hud.phase === 'paused' ? '继续游戏 (P)' : '暂停游戏 (P)'}
            >
              {hud.phase === 'paused' ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {hud.phase === 'paused' ? '继续' : '暂停'}
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
              </span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                startGame();
              }}
              className="px-btn px-btn-icon hidden shrink-0 sm:inline-flex"
              title="重新开始（暂停/结算时按 R）"
              aria-label="重新开始"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-bgm-mute-toggle="true"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                setMuted((m) => !m);
              }}
              className="px-btn px-btn-icon shrink-0"
              title={muted ? '开启音效' : '静音'}
              aria-label={muted ? '开启音效' : '静音'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-close shrink-0"
              title="关闭 (Esc)"
              aria-label="关闭窗口"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main 3-Column Arcade Cabinet Body */}
        <div className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto p-2 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-1.5 sm:flex-row sm:items-stretch sm:justify-center sm:overflow-hidden [[data-px-fullscreen=true]_&]:lg:gap-3 [[data-px-fullscreen=true]_&]:lg:p-3">
          {/* LEFT PANEL: Hold Piece + Scoreboard + Speed Presets */}
          <div className="flex w-full shrink-0 flex-col gap-1.5 [@media(max-height:480px)_and_(min-width:640px)]:gap-1 sm:min-h-0 sm:w-[178px] sm:overflow-y-auto sm:pr-0.5 md:w-[214px] [[data-px-fullscreen=true]_&]:lg:w-[244px]">
            {/* Hold Slot */}
            <div className="px-card p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5">
              <div className="mb-1 flex items-center justify-between text-[11px] font-black [@media(max-height:480px)_and_(min-width:640px)]:mb-0.5 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px]">
                <span className="flex items-center gap-1 text-cyan-200">
                  <Repeat className="h-3.5 w-3.5" />
                  HOLD 暂存
                </span>
                <span className="hidden border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 md:inline [@media(pointer:coarse)]:hidden">
                  C / Shift
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  performHold();
                }}
                disabled={hud.phase !== 'playing' || !hud.canHold}
                className="flex h-[46px] w-full items-center justify-center border-2 border-[var(--px-ink)] bg-[#080c1c] transition hover:border-cyan-400 disabled:cursor-default sm:h-[58px] [@media(max-height:480px)_and_(min-width:640px)]:h-[34px]"
                title="点击或按 C / Shift 暂存当前方块"
                aria-label="暂存当前方块 (C)"
              >
                <MiniPiecePreview
                  piece={hud.holdPiece}
                  cellPx={14}
                  dimmed={!hud.canHold}
                  emptyLabel="点击暂存"
                />
              </button>
            </div>

            {/* Live Stats & Best Record */}
            <div className="px-card p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5">
              <div className="grid grid-cols-2 gap-1.5 [@media(max-height:480px)_and_(min-width:640px)]:gap-1">
                <div className="col-span-2 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-1 [@media(max-height:480px)_and_(min-width:640px)]:px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5">
                  <div className="flex items-center justify-between text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] font-bold text-[var(--px-muted)]">
                    <span>SCORE 当前得分</span>
                    <span className="font-mono text-amber-300">最高 {bestRecord.bestScore}</span>
                  </div>
                  <div className="font-mono text-xl [@media(max-height:480px)_and_(min-width:640px)]:text-base [@media(max-height:480px)_and_(min-width:640px)]:leading-tight font-black tracking-tight text-white">
                    {hud.score.toLocaleString()}
                  </div>
                </div>

                <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-1 [@media(max-height:480px)_and_(min-width:640px)]:px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5">
                  <div className="text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] font-bold text-[var(--px-muted)]">LINES 消行</div>
                  <div className="font-mono text-base [@media(max-height:480px)_and_(min-width:640px)]:text-sm [@media(max-height:480px)_and_(min-width:640px)]:leading-tight font-black text-emerald-300">{hud.lines}</div>
                </div>

                <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-1 [@media(max-height:480px)_and_(min-width:640px)]:px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5">
                  <div className="text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] font-bold text-[var(--px-muted)]">LEVEL 等级</div>
                  <div className="font-mono text-base [@media(max-height:480px)_and_(min-width:640px)]:text-sm [@media(max-height:480px)_and_(min-width:640px)]:leading-tight font-black text-fuchsia-300">
                    Lv.{hud.level}
                  </div>
                </div>
              </div>

              {/* Next Level Progress Bar */}
              <div className="mt-1.5 [@media(max-height:480px)_and_(min-width:640px)]:mt-1">
                <div className="flex items-center justify-between text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] font-bold text-[var(--px-muted)]">
                  <span>升级进度 (每10行)</span>
                  <span className="font-mono text-cyan-200">
                    {hud.level >= MAX_LEVEL ? 'MAX Lv.15' : `${linesIntoLevel}/10`}
                  </span>
                </div>
                <div className="px-bar mt-1 h-2 [@media(max-height:480px)_and_(min-width:640px)]:mt-0.5 [@media(max-height:480px)_and_(min-width:640px)]:h-1.5">
                  <div
                    className="px-bar-fill bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300 transition-all duration-150"
                    style={{ width: `${levelProgressPct}%` }}
                  />
                </div>
              </div>

              {/* Combo & Back-to-Back Badges */}
              <div className="mt-1.5 [@media(max-height:480px)_and_(min-width:640px)]:mt-1 flex items-center justify-between gap-1 text-[10px] font-bold">
                <span
                  className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:px-1 [@media(max-height:480px)_and_(min-width:640px)]:py-0 ${
                    hud.combo >= 2
                      ? 'border-pink-400 bg-pink-950/70 text-pink-200'
                      : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  {hud.combo >= 2 ? `${hud.combo} 连消!` : '连消 ×0'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:px-1 [@media(max-height:480px)_and_(min-width:640px)]:py-0 ${
                    hud.backToBack
                      ? 'border-amber-300 bg-amber-950/70 text-amber-200'
                      : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400'
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  {hud.backToBack ? 'B2B ×1.5' : 'B2B 就绪'}
                </span>
              </div>

              {/* Personal Best Strip */}
              <div className="mt-1.5 [@media(max-height:480px)_and_(min-width:640px)]:mt-1 flex items-center justify-between border-t-2 border-[var(--px-ink)] pt-1 [@media(max-height:480px)_and_(min-width:640px)]:pt-0.5 text-[10px] text-[var(--px-muted)]">
                <span className="inline-flex items-center gap-1 text-amber-300/90 font-bold">
                  <Trophy className="h-3 w-3" />
                  历史最佳
                </span>
                <span className="font-mono text-slate-300">
                  {bestRecord.maxLines}行 · Lv.{bestRecord.bestLevel}
                </span>
              </div>
            </div>

            {/* Starting Speed Selector */}
            <div className="px-card p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300 [@media(max-height:480px)_and_(min-width:640px)]:mb-0.5 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px]">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="play" size={12} />
                  <span>起始速度档位</span>
                </span>
                <span className="text-[10px] text-cyan-300">最高 Lv.15</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {START_PRESETS.map((preset) => {
                  const selected = hud.startLevel === preset.level;
                  return (
                    <button
                      key={preset.level}
                      type="button"
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        selectStartLevel(preset.level);
                      }}
                      className={`border-2 px-1 py-1 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5 text-center transition ${
                        selected
                          ? 'border-cyan-300 bg-cyan-950/75 text-white'
                          : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400 hover:border-slate-500 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex justify-center [@media(max-height:480px)_and_(min-width:640px)]:hidden">
                        <PixelUiIcon name={preset.icon} size={13} />
                      </div>
                      <div className="mt-0.5 [@media(max-height:480px)_and_(min-width:640px)]:mt-0 text-[10px] font-bold leading-tight">
                        {preset.shortLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CENTER PANEL: 10×20 Neon Playfield Canvas */}
          <div className="order-first flex w-full shrink-0 flex-none flex-col items-center justify-center gap-1.5 sm:order-none sm:min-h-0 sm:min-w-0 sm:flex-1 sm:shrink sm:gap-0">
            {/* Compact Mobile Top Mini-HUD Strip (HOLD + SCORE/LINES/Lv + NEXT #1) */}
            {hud.phase !== 'ready' && (
            <div className="grid w-full grid-cols-[auto_1fr_auto] items-stretch gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  performHold();
                }}
                disabled={hud.phase !== 'playing' || !hud.canHold}
                className="px-card flex w-[76px] flex-col items-center justify-between px-1.5 py-1 transition hover:border-cyan-400 disabled:cursor-default"
                aria-label="暂存当前方块 (HOLD)"
              >
                <span className="text-[10px] font-black leading-none text-cyan-200">HOLD</span>
                <div className="flex h-[28px] w-full items-center justify-center">
                  <MiniPiecePreview
                    piece={hud.holdPiece}
                    cellPx={9}
                    dimmed={!hud.canHold}
                    emptyLabel="暂存"
                  />
                </div>
              </button>

              <div className="px-card flex flex-col items-center justify-center px-2 py-1 text-center">
                <div className="flex w-full items-center justify-between text-[10px] font-bold text-[var(--px-muted)]">
                  <span>SCORE</span>
                  <span className="font-mono text-emerald-300">{hud.lines}行</span>
                  <span className="font-mono text-fuchsia-300">Lv.{hud.level}</span>
                </div>
                <div className="mt-0.5 font-mono text-base font-black leading-none tracking-tight text-white">
                  {hud.score.toLocaleString()}
                </div>
              </div>

              <div className="px-card flex w-[76px] flex-col items-center justify-between px-1.5 py-1">
                <span className="text-[10px] font-black leading-none text-fuchsia-200">NEXT #1</span>
                <div className="flex h-[28px] w-full items-center justify-center">
                  <MiniPiecePreview piece={hud.nextPieces[0] ?? null} cellPx={9} emptyLabel="—" />
                </div>
              </div>
            </div>
            )}

            <div
              ref={stageRef}
              className="relative flex w-full items-center justify-center sm:h-full sm:min-h-0 sm:flex-1"
            >
              <div
                className="relative aspect-[284/544] max-sm:h-[min(316px,39dvh)] max-sm:min-h-[220px] sm:h-[min(560px,calc(100dvh-160px))] sm:min-h-[360px] [@media(max-height:520px)]:min-h-[210px] w-auto shrink-0 overflow-hidden border-2 border-[var(--px-ink)] bg-[#070b18] shadow-[4px_4px_0_0_#070412]"
                style={
                  frameSize
                    ? ({ width: `${frameSize.w}px`, height: `${frameSize.h}px` } as CSSProperties)
                    : undefined
                }
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  className="block h-full w-full select-none"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              {/* Ready Overlay */}
              {hud.phase === 'ready' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2 text-center sm:p-4 [@media(max-height:480px)]:!p-2">
                  <div className="m-auto flex w-full max-w-[300px] flex-col items-center">
                  <PixelArcadeCartridgeIcon id="tetris" size={32} className="mb-0.5 !h-6 !w-6 sm:mb-1.5 sm:!h-8 sm:!w-8 [@media(max-height:480px)]:hidden" />
                  <div className="px-plate mb-0.5 inline-flex items-center gap-1 px-2.5 !py-0 text-[10px] text-cyan-200 sm:mb-1.5 sm:!py-0.5 [@media(max-height:480px)]:hidden">
                    <Sparkles className="h-3 w-3" />
                    <PixelUiIcon name="paw" size={12} />
                    <span>{character.nickname}</span>
                  </div>
                  <h3 className="whitespace-nowrap text-sm font-black tracking-wide text-white sm:text-lg [@media(max-height:480px)]:!text-sm">
                    霓虹像素俄罗斯方块
                  </h3>
                  <p className="mt-0 whitespace-normal text-[10px] font-semibold text-fuchsia-200 sm:mt-0.5 sm:whitespace-nowrap [@media(max-height:480px)]:hidden">
                    Furry Neon Stack · 10×20 现代竞技版
                  </p>

                  {/* Starting Speed Cards inside Ready Overlay */}
                  <div className="mt-1.5 flex w-full flex-col gap-1 text-left sm:mt-3 sm:gap-1.5 [@media(max-height:480px)]:!mt-1.5 [@media(max-height:480px)_and_(min-width:520px)]:grid [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-3 [@media(max-height:480px)]:!gap-1">
                    {START_PRESETS.map((preset) => {
                      const active = hud.startLevel === preset.level;
                      return (
                        <button
                          key={preset.level}
                          type="button"
                          onClick={(e) => {
                            if (e.detail > 0) e.currentTarget.blur();
                            selectStartLevel(preset.level);
                          }}
                          className={`border-2 px-2 py-0.5 transition sm:px-2.5 sm:py-1.5 [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:!py-1 ${
                            active
                              ? 'border-cyan-300 bg-cyan-950/75 text-white'
                              : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-black [@media(max-height:480px)]:justify-center [@media(max-height:480px)]:text-[10px]">
                            <span className="inline-flex items-center gap-1">
                              <PixelUiIcon name={preset.icon} size={13} />
                              <span>{preset.label}</span>
                            </span>
                            {active && (
                              <span className="text-[10px] text-cyan-300 [@media(max-height:480px)]:hidden">已选</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 [@media(max-height:480px)]:hidden">{preset.desc}</div>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => startGame()}
                    className="px-btn px-btn-accent mt-2 px-4 py-1.5 text-xs sm:mt-3 sm:py-2 sm:text-sm [@media(max-height:480px)]:!mt-2 [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!py-1.5 [@media(max-height:480px)]:!text-xs"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      开始叠方块
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (Space)</span>
                    </span>
                  </button>
                  </div>
                </div>
              )}

              {/* Paused Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#09061a]/90 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full flex-col items-center">
                  <div className="px-card w-full max-w-[248px] bg-[#0e0a24]/96 px-3.5 py-4 text-center">
                    <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#271342] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-cyan-200" />
                    </div>
                    <h3 className="text-base font-black tracking-wide text-white">游戏已暂停</h3>
                    <p className="mt-1 hidden font-mono text-[10px] font-bold text-slate-300 md:block [@media(pointer:coarse)]:hidden">
                      [P] 继续 · [R] 重开
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      得分 {hud.score.toLocaleString()} · {hud.lines} 行 · Lv.{hud.level}
                    </p>
                    <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={togglePause}
                        className="px-btn px-btn-accent px-3.5 py-1.5 text-xs"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>
                          继续
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startGame()}
                        className="px-btn px-3 py-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>
                          重开
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                        </span>
                      </button>
                    </div>
                  </div>
                  </div>
                </div>
              )}

              {/* Game Over Settlement Overlay */}
              {hud.phase === 'gameover' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-[280px] flex-col items-center">
                  <div className="mb-1 flex h-10 w-10 items-center justify-center border-2 border-[#1c1018] bg-[#36200b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <PixelUiIcon name="trophy" size={24} />
                  </div>
                  <h3 className="mt-0.5 text-base font-black text-white">方块堆顶结算!</h3>
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                    <div
                      className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 shadow-[inset_1px_1px_0_rgba(255,255,255,0.22),2px_2px_0_#070412] ${honorGrade.badgeClass}`}
                    >
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center border-2 font-mono text-[11px] font-black leading-none ${honorGrade.letterClass}`}
                      >
                        {honorGrade.grade}
                      </span>
                      <span className="text-[10px] font-black tracking-wide">
                        RANK {honorGrade.grade} · {honorGrade.title}
                      </span>
                    </div>
                    {hud.isNewBestScore && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-1.5 py-0.5 text-[10px] font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>

                  <div className="px-card mt-2.5 w-full space-y-1 p-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--px-muted)]">最终得分</span>
                      <span className="font-mono font-black text-white">
                        {hud.score.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--px-muted)]">消除行数 / 等级</span>
                      <span className="font-mono font-bold text-emerald-300">
                        {hud.lines} 行 · Lv.{hud.level}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--px-muted)]">4行 TETRIS / 最高连消</span>
                      <span className="font-mono font-bold text-fuchsia-300">
                        {hud.tetrisCount} 次 · {hud.maxCombo}x
                      </span>
                    </div>
                    <div className="mt-1 border-t-2 border-[var(--px-ink)] pt-1.5 flex items-center justify-between">
                      <span className="font-bold text-amber-200">本局蜜罐币收益</span>
                      <span className="inline-flex items-center gap-1 font-mono font-black text-amber-300">
                        <span>+{hud.sessionCoins}</span>
                        <PixelUiIcon name="honey" size={13} />
                      </span>
                    </div>
                    {hud.tetrisBonusCoins > 0 && (
                      <div className="text-right text-[10px] text-amber-200/80">
                        (含 TETRIS 直发 +{hud.tetrisBonusCoins} + 结算 +{hud.settlementCoins} 蜜罐币)
                      </div>
                    )}
                    {hud.coinSaveFailed && (
                      <div className="mt-1 border border-rose-400/70 bg-rose-950/60 px-2 py-1 text-center text-[10px] font-bold text-rose-200">
                        × 账本存储写入失败，本局蜜罐币暂未入账，请释放存储空间后重试
                      </div>
                    )}
                    {hud.bestSaveFailed && (
                      <div
                        role="alert"
                        className="mt-1 border border-amber-400/70 bg-amber-950/70 px-2 py-1 text-center text-[10px] font-bold text-amber-200"
                      >
                        ⚠ 浏览器存储空间不足，本次最高纪录未能写入本地存档
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => startGame()}
                    className="px-btn px-btn-accent mt-2.5 px-4 py-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      再来一局
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [Space / R]</span>
                    </span>
                  </button>
                  </div>
                </div>
              )}
            </div>

            {/* Compact Mobile Touch-Control Bar Directly Beneath Board */}
            {showTouchPad && (hud.phase === 'playing' || hud.phase === 'paused') && (
              <div className="px-card w-full p-1.5 [@media(max-height:480px)]:p-1 sm:hidden">
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      tryRotate(-1);
                    }}
                    className="px-btn h-9 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:!min-h-0 touch-none select-none px-1 text-[11px]"
                    title="逆时针旋转 (Z)"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>逆转</span>
                  </button>
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      tryRotate(1);
                    }}
                    className="px-btn px-btn-accent h-9 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:!min-h-0 touch-none select-none px-1 text-[11px]"
                    title="顺时针旋转 (W / ↑ / X)"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>旋转</span>
                  </button>
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      performHold();
                    }}
                    className="px-btn h-9 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:!min-h-0 touch-none select-none px-1 text-[11px]"
                    title="暂存方块 (C / Shift)"
                  >
                    <Repeat className="h-3.5 w-3.5" />
                    <span>暂存</span>
                  </button>

                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors on synthetic/unsupported pointers
                      }
                      pressLeftHold({ kind: 'touch', pointerId: e.pointerId });
                    }}
                    onPointerUp={(e) => releaseLeftHold({ kind: 'touch', pointerId: e.pointerId })}
                    onPointerCancel={(e) => releaseLeftHold({ kind: 'touch', pointerId: e.pointerId })}
                    onLostPointerCapture={(e) => releaseLeftHold({ kind: 'touch', pointerId: e.pointerId })}
                    className="px-btn h-9 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:!min-h-0 touch-none select-none"
                    aria-label="左移"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors on synthetic/unsupported pointers
                      }
                      pressDownHold({ kind: 'touch', pointerId: e.pointerId });
                    }}
                    onPointerUp={(e) => releaseDownHold({ kind: 'touch', pointerId: e.pointerId })}
                    onPointerCancel={(e) => releaseDownHold({ kind: 'touch', pointerId: e.pointerId })}
                    onLostPointerCapture={(e) => releaseDownHold({ kind: 'touch', pointerId: e.pointerId })}
                    className="px-btn h-9 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:!min-h-0 touch-none select-none"
                    aria-label="缓降"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors on synthetic/unsupported pointers
                      }
                      pressRightHold({ kind: 'touch', pointerId: e.pointerId });
                    }}
                    onPointerUp={(e) => releaseRightHold({ kind: 'touch', pointerId: e.pointerId })}
                    onPointerCancel={(e) => releaseRightHold({ kind: 'touch', pointerId: e.pointerId })}
                    onLostPointerCapture={(e) => releaseRightHold({ kind: 'touch', pointerId: e.pointerId })}
                    className="px-btn h-9 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:!min-h-0 touch-none select-none"
                    aria-label="右移"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      performHardDrop();
                    }}
                    className="px-btn px-btn-accent col-span-3 h-9 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:!min-h-0 touch-none select-none text-xs"
                    title="瞬间落底硬降 (Space)"
                  >
                    <ArrowDownToLine className="h-4 w-4" />
                    <span>瞬间硬降</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANEL: Next 3 Pieces + Rewards + Touch/Click Controls */}
          <div className="flex w-full shrink-0 flex-col gap-1.5 [@media(max-height:480px)_and_(min-width:640px)]:gap-1 sm:min-h-0 sm:w-[180px] sm:overflow-y-auto sm:pr-0.5 md:w-[218px] [[data-px-fullscreen=true]_&]:lg:w-[248px]">
            {/* Next 3 Preview */}
            <div className="px-card p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5">
              <div className="mb-1 flex items-center justify-between text-[11px] font-black [@media(max-height:480px)_and_(min-width:640px)]:mb-0.5 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px]">
                <span className="inline-flex items-center gap-1 text-fuchsia-200">
                  <PixelUiIcon name="fortune" size={13} />
                  <span>NEXT 下3块预览</span>
                </span>
                <span className="text-[10px] text-[var(--px-muted)]">7-Bag 队列</span>
              </div>
              <div className="flex flex-col gap-1">
                {hud.nextPieces.slice(0, 3).map((pieceType, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between border-2 px-2 ${
                      idx === 0
                        ? 'h-[50px] [@media(max-height:480px)_and_(min-width:640px)]:h-[38px] border-cyan-400 bg-[#080d1f]'
                        : 'h-[38px] [@media(max-height:480px)_and_(min-width:640px)]:h-[28px] border-[var(--px-ink)] bg-[#080c1a]'
                    }`}
                  >
                    <span
                      className={`font-mono text-[10px] font-black ${
                        idx === 0 ? 'text-cyan-300' : 'text-slate-500'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="flex flex-1 items-center justify-center">
                      <MiniPiecePreview piece={pieceType} cellPx={idx === 0 ? 13 : 10} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Honey Coin Rules Card */}
            <div className="px-card p-2 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5 text-[10px]">
              <div className="mb-1 [@media(max-height:480px)_and_(min-width:640px)]:mb-0.5 flex items-center justify-between font-black text-amber-200">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="honey" size={13} />
                  <span>蜜罐币直通规则</span>
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono text-amber-300">
                  <span>本局 +{hud.sessionCoins}</span>
                  <PixelUiIcon name="honey" size={11} />
                </span>
              </div>
              <div className="space-y-0.5 text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="star" size={12} />
                    <span>4行 TETRIS 消行</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-bold text-amber-300">
                    <span>+8</span>
                    <PixelUiIcon name="honey" size={11} />
                    <span>直发!</span>
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="trophy" size={12} />
                    <span>结束结算 (≥1行)</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-bold text-emerald-300">
                    <span>最高 +90</span>
                    <PixelUiIcon name="honey" size={11} />
                  </span>
                </div>
              </div>
            </div>

            {/* Desktop Clean 1-Line Keyboard Hint */}
            <div className="px-card hidden items-center justify-between gap-1 px-2 py-1.5 [@media(max-height:480px)_and_(min-width:640px)]:py-1 text-[10px] text-slate-300 md:flex [@media(pointer:coarse)]:hidden">
              <span className="inline-flex items-center gap-1 font-bold text-cyan-200">
                <PixelUiIcon name="keyboard" size={12} />
                <span>AD移 · W转 · C存</span>
              </span>
              <span className="font-mono text-[10px] font-bold text-amber-300">Space 硬降</span>
            </div>

            {/* Compact Touch / Mouse Arcade Pad (Auto on touch/coarse; toggleable on pointer:fine; hidden on <sm since mobile uses beneath-board pad) */}
            {(hud.phase === 'playing' || hud.phase === 'paused') && (
            <div
              className={
                showTouchPad
                  ? 'px-card hidden p-2 sm:block [@media(max-height:520px)]:order-first'
                  : 'px-card hidden p-2 max-sm:!hidden [@media(pointer:coarse)]:block [@media(max-height:520px)]:order-first'
              }
            >
              <div className="mb-1.5 flex items-center justify-between gap-1 text-[10px] font-bold text-[var(--px-muted)]">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <PixelUiIcon name="gamepad" size={12} />
                  <span>触控操作</span>
                </span>
                <span className="whitespace-nowrap">长按连移</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    tryRotate(-1);
                  }}
                  className="px-btn h-10 [@media(max-height:520px)]:h-8 touch-none select-none px-1 text-[11px]"
                  title="逆时针旋转 (Z)"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>逆转</span>
                </button>
                <button
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    tryRotate(1);
                  }}
                  className="px-btn px-btn-accent h-10 [@media(max-height:520px)]:h-8 touch-none select-none px-1 text-[11px]"
                  title="顺时针旋转 (W / ↑ / X)"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>旋转</span>
                </button>
                <button
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    performHold();
                  }}
                  className="px-btn h-10 [@media(max-height:520px)]:h-8 touch-none select-none px-1 text-[11px]"
                  title="暂存方块 (C / Shift)"
                >
                  <Repeat className="h-3.5 w-3.5" />
                  <span>暂存</span>
                </button>

                <button
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore pointer capture errors on synthetic/unsupported pointers
                    }
                    pressLeftHold({ kind: 'touch', pointerId: e.pointerId });
                  }}
                  onPointerUp={(e) => releaseLeftHold({ kind: 'touch', pointerId: e.pointerId })}
                  onPointerCancel={(e) => releaseLeftHold({ kind: 'touch', pointerId: e.pointerId })}
                  onLostPointerCapture={(e) => releaseLeftHold({ kind: 'touch', pointerId: e.pointerId })}
                  className="px-btn h-10 [@media(max-height:520px)]:h-8 touch-none select-none"
                  aria-label="左移"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore pointer capture errors on synthetic/unsupported pointers
                    }
                    pressDownHold({ kind: 'touch', pointerId: e.pointerId });
                  }}
                  onPointerUp={(e) => releaseDownHold({ kind: 'touch', pointerId: e.pointerId })}
                  onPointerCancel={(e) => releaseDownHold({ kind: 'touch', pointerId: e.pointerId })}
                  onLostPointerCapture={(e) => releaseDownHold({ kind: 'touch', pointerId: e.pointerId })}
                  className="px-btn h-10 [@media(max-height:520px)]:h-8 touch-none select-none"
                  aria-label="缓降"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore pointer capture errors on synthetic/unsupported pointers
                    }
                    pressRightHold({ kind: 'touch', pointerId: e.pointerId });
                  }}
                  onPointerUp={(e) => releaseRightHold({ kind: 'touch', pointerId: e.pointerId })}
                  onPointerCancel={(e) => releaseRightHold({ kind: 'touch', pointerId: e.pointerId })}
                  onLostPointerCapture={(e) => releaseRightHold({ kind: 'touch', pointerId: e.pointerId })}
                  className="px-btn h-10 [@media(max-height:520px)]:h-8 touch-none select-none"
                  aria-label="右移"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    performHardDrop();
                  }}
                  className="px-btn px-btn-accent col-span-3 h-10 [@media(max-height:520px)]:h-8 touch-none select-none text-xs"
                  title="瞬间落底硬降 (Space)"
                >
                  <ArrowDownToLine className="h-4 w-4" />
                  <span>
                    瞬间硬降
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (Space)</span>
                  </span>
                </button>
              </div>
            </div>
            )}
          </div>
        </div>

        {/* Footer Controls Legend */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5 text-[11px] text-[var(--px-muted)] [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px]">
          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
            控制：<strong className="text-slate-200">A/D/←/→</strong> 移动 ·{' '}
            <strong className="text-cyan-300">W/↑/X</strong> 顺转 ·{' '}
            <strong className="text-fuchsia-300">Z</strong> 逆转 ·{' '}
            <strong className="text-slate-200">S/↓</strong> 缓降 ·{' '}
            <strong className="text-amber-300">Space</strong> 硬降 ·{' '}
            <strong className="text-emerald-300">C/Shift</strong> 暂存 ·{' '}
            <strong className="text-slate-200">P</strong> 暂停 ·{' '}
            <strong className="text-slate-200">R</strong> 暂停/结算重开 ·{' '}
            <strong className="text-slate-200">Esc</strong> 关闭
          </span>
          <span className="md:hidden [@media(pointer:coarse)]:inline">
            触控：点击下方按键操控 · 轻触暂存槽换块
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                setShowTouchPad((prev) => !prev);
              }}
              className="px-btn hidden shrink-0 px-2 py-0.5 text-[10px] [@media(pointer:fine)]:inline-flex [@media(max-height:480px)]:!min-h-[22px]"
              title="显示或隐藏屏幕触控按键"
            >
              {showTouchPad ? '隐藏触控键' : '触控按键'}
            </button>
            <span className="inline-flex items-center gap-1 font-bold text-amber-300/90">
              <PixelUiIcon name="paw" size={13} />
              <span>{character.nickname}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
