import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  Infinity as InfinityIcon,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { getCharacterSpriteCanvas } from '../lib/pixelRenderer';
import { drawNb3ActionPose, drawNb3Sprite } from '../lib/nb3SpriteEngine';
import { resolvePlayerNb3ActionId, resolvePlayerNb3SpriteId } from '../lib/nb3Customization';
import {
  drawPixelfxEffect,
  type PixelfxEffectEntity,
  type PixelfxKind,
} from '../lib/pixelfxKineticVfx';
import {
  emitKoiBurst,
  emitKoiSplash,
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
// Constants & Grid Geometry (480 x 520, R = 20px, 11 even / 10 odd cols)
// ---------------------------------------------------------------------------

const CANVAS_W = 480;
const CANVAS_H = 520;

const PLAY_LEFT = 20;
const PLAY_RIGHT = 460;
const BUBBLE_R = 20;
const BUBBLE_D = BUBBLE_R * 2;
const ROW_H = BUBBLE_R * Math.sqrt(3); // ~34.641px true hex vertical pitch

const EVEN_COLS = 11;
const ODD_COLS = 10;
const MAX_GRID_ROWS = 15;

const BASE_CEILING_Y = 26;
const DANGER_Y = 416;
const CANNON_X = CANVAS_W / 2; // 240
const CANNON_Y = 468;

const MIN_AIM_ANGLE = -Math.PI + 0.14;
const MAX_AIM_ANGLE = -0.14;
const KEY_AIM_SPEED = 1.85; // rad/s
const SHOT_SPEED = 780; // px/s
const COLLIDE_DIST = BUBBLE_R * 1.82;
const CASCADE_BONUS_PER_BUBBLE = 150;

const BEST_STORAGE_KEY = 'dongdong_bubble_best_v1';

const BUBBLE_GRAD_CACHE_MAX = 128;
const bubbleGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedBubbleGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  create: () => CanvasGradient
): CanvasGradient {
  let map = bubbleGradCache.get(ctx);
  if (!map) {
    map = new Map();
    bubbleGradCache.set(ctx, map);
  }
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size >= BUBBLE_GRAD_CACHE_MAX) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  const grad = create();
  map.set(key, grad);
  return grad;
}

const DASH_4_4 = [4, 4];
const DASH_EMPTY: number[] = [];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type GamePhase = 'ready' | 'playing' | 'paused' | 'stageClear' | 'victory' | 'gameover';
type GameMode = 'stages' | 'endless';
type BubbleColorId = 0 | 1 | 2 | 3 | 4 | 5;

interface ArcadeHonorGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  badgeClass: string;
  letterClass: string;
}

function getBubbleHonorGrade(score: number): ArcadeHonorGrade {
  if (score >= 10000) {
    return {
      grade: 'S',
      title: '星穹泡王',
      badgeClass: 'border-amber-300 bg-[#3a2408] text-amber-200',
      letterClass: 'border-amber-200 bg-amber-400 text-[#1c1004]',
    };
  }
  if (score >= 5500) {
    return {
      grade: 'A',
      title: '连锁大师',
      badgeClass: 'border-cyan-300 bg-[#0b2638] text-cyan-200',
      letterClass: 'border-cyan-200 bg-cyan-400 text-[#051824]',
    };
  }
  if (score >= 2500) {
    return {
      grade: 'B',
      title: '星光射手',
      badgeClass: 'border-emerald-400 bg-[#0a2b20] text-emerald-200',
      letterClass: 'border-emerald-200 bg-emerald-400 text-[#041a12]',
    };
  }
  return {
    grade: 'C',
    title: '泡泡萌新',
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

interface BubbleBestRecord {
  bestScore: number;
  maxStage: number;
}

interface BubbleColorMeta {
  readonly id: BubbleColorId;
  readonly icon: PixelUiIconName;
  readonly name: string;
  readonly base: string;
  readonly light: string;
  readonly dark: string;
  readonly rim: string;
  readonly core: string;
}

interface StageDef {
  readonly index: number; // 0..3
  readonly number: number; // 1..4
  readonly icon: PixelUiIconName;
  readonly name: string;
  readonly subtitle: string;
  readonly colorCount: number;
  readonly shotsPerDrop: number;
  readonly baseCoins: number;
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBot: string;
  readonly accent: string;
  readonly pattern: readonly string[];
}

interface ShotProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: BubbleColorId;
  trail: Array<{ x: number; y: number }>;
  bounces: number;
}

interface FallingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: BubbleColorId;
  rot: number;
  vrot: number;
  life: number;
}

interface PopRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

interface SparkParticle {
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

interface FloatingLabel {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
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
  mode: GameMode;
  stageIndex: number; // 0..3
  endlessWave: number;
  score: number;
  combo: number;
  maxCombo: number;
  poppedTotal: number;
  droppedTotal: number;
  remainingBubbles: number;
  shotsUntilDrop: number;
  shotsPerDrop: number;
  currentColor: BubbleColorId;
  nextColor: BubbleColorId;
  lastRewardCoins: number;
  sessionCoins: number;
  isNewRecord: boolean;
}

// ---------------------------------------------------------------------------
// Bubble Palette (6 Furry Starlight Colors)
// ---------------------------------------------------------------------------

const BUBBLE_COLORS: readonly BubbleColorMeta[] = [
  {
    id: 0,
    icon: 'spring',
    name: '樱花粉',
    base: '#f472b6',
    light: '#fbcfe8',
    dark: '#be185d',
    rim: '#831843',
    core: '#fff1f2',
  },
  {
    id: 1,
    icon: 'rain',
    name: '晴溪蓝',
    base: '#38bdf8',
    light: '#bae6fd',
    dark: '#0369a1',
    rim: '#0c4a6e',
    core: '#f0f9ff',
  },
  {
    id: 2,
    icon: 'honey',
    name: '蜂蜜黄',
    base: '#facc15',
    light: '#fef08a',
    dark: '#ca8a04',
    rim: '#713f12',
    core: '#fefce8',
  },
  {
    id: 3,
    icon: 'summer',
    name: '森林绿',
    base: '#34d399',
    light: '#a7f3d0',
    dark: '#047857',
    rim: '#064e3b',
    core: '#ecfdf5',
  },
  {
    id: 4,
    icon: 'sparkle',
    name: '紫水晶',
    base: '#a855f7',
    light: '#e9d5ff',
    dark: '#6b21a8',
    rim: '#3b0764',
    core: '#faf5ff',
  },
  {
    id: 5,
    icon: 'firework',
    name: '绯红莓',
    base: '#fb7185',
    light: '#fecdd3',
    dark: '#be123c',
    rim: '#881337',
    core: '#fff1f2',
  },
] as const;

// ---------------------------------------------------------------------------
// 4 Handcrafted Progressive Stages + Endless Theme
// Pattern chars: '0'..'5' = bubble color, '.' = empty
// Even rows have up to 11 chars, odd rows up to 10 chars.
// ---------------------------------------------------------------------------

const STAGES: readonly StageDef[] = [
  {
    index: 0,
    number: 1,
    icon: 'spring',
    name: '樱花初绽',
    subtitle: '4色 · 温和下压',
    colorCount: 4,
    shotsPerDrop: 7,
    baseCoins: 20,
    bgTop: '#1a1030',
    bgMid: '#1f153a',
    bgBot: '#120d26',
    accent: '#f472b6',
    pattern: [
      '00112221100',
      '0112332110',
      '.012333210.',
      '..120021..',
      '...20002...',
    ],
  },
  {
    index: 1,
    number: 2,
    icon: 'honey',
    name: '蜂蜜蜂巢',
    subtitle: '5色 · 菱形阵',
    colorCount: 5,
    shotsPerDrop: 6,
    baseCoins: 35,
    bgTop: '#21150c',
    bgMid: '#231926',
    bgBot: '#140f1d',
    accent: '#facc15',
    pattern: [
      '22.44144.22',
      '23.4114.32',
      '.330111033.',
      '..003300..',
      '...43234...',
      '....44....',
    ],
  },
  {
    index: 2,
    number: 3,
    icon: 'star',
    name: '星夜晶塔',
    subtitle: '6色 · 悬空桥',
    colorCount: 6,
    shotsPerDrop: 6,
    baseCoins: 55,
    bgTop: '#0b102c',
    bgMid: '#13183d',
    bgBot: '#090c20',
    accent: '#38bdf8',
    pattern: [
      '114.....411',
      '144....441',
      '.450020054.',
      '.55022055.',
      '..3025203..',
      '...3553...',
      '....313....',
    ],
  },
  {
    index: 3,
    number: 4,
    icon: 'crown',
    name: '彩虹泡泡城堡',
    subtitle: '6色 · 极速挑战',
    colorCount: 6,
    shotsPerDrop: 5,
    baseCoins: 80,
    bgTop: '#1c0f2e',
    bgMid: '#21143d',
    bgBot: '#0e0b22',
    accent: '#c084fc',
    pattern: [
      '55.22422.55',
      '5024444205',
      '00113331100',
      '0113223110',
      '.132545231.',
      '..324423..',
      '...50105...',
    ],
  },
] as const;

const ENDLESS_META = {
  icon: 'sparkle' as PixelUiIconName,
  name: '无尽星光海',
  subtitle: '6色 · 持续下压冲高分',
  colorCount: 6,
  bgTop: '#0d102b',
  bgMid: '#191339',
  bgBot: '#090b1d',
  accent: '#34d399',
} as const;

// ---------------------------------------------------------------------------
// Helpers & Persistence
// ---------------------------------------------------------------------------

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function loadBestRecord(): BubbleBestRecord {
  try {
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { bestScore: 0, maxStage: 1 };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { bestScore: 0, maxStage: 1 };
    }
    const obj = parsed as Record<string, unknown>;
    const rawBestScore = Object.prototype.hasOwnProperty.call(obj, 'bestScore')
      ? obj.bestScore
      : undefined;
    const rawMaxStage = Object.prototype.hasOwnProperty.call(obj, 'maxStage')
      ? obj.maxStage
      : undefined;
    return {
      bestScore:
        typeof rawBestScore === 'number' && Number.isFinite(rawBestScore)
          ? Math.max(0, Math.floor(rawBestScore))
          : 0,
      maxStage:
        typeof rawMaxStage === 'number' && Number.isFinite(rawMaxStage)
          ? clamp(Math.floor(rawMaxStage), 1, 99)
          : 1,
    };
  } catch {
    return { bestScore: 0, maxStage: 1 };
  }
}

function saveBestRecord(rec: BubbleBestRecord): boolean {
  try {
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

function isRowOdd(row: number, parityOffset: number): boolean {
  return ((row + parityOffset) & 1) === 1;
}

function colsForRow(row: number, parityOffset: number): number {
  return isRowOdd(row, parityOffset) ? ODD_COLS : EVEN_COLS;
}

function createEmptyGrid(): Array<Array<BubbleColorId | null>> {
  const g: Array<Array<BubbleColorId | null>> = [];
  for (let r = 0; r < MAX_GRID_ROWS; r++) {
    g.push(new Array<BubbleColorId | null>(EVEN_COLS).fill(null));
  }
  return g;
}

function getCellCenter(
  row: number,
  col: number,
  parityOffset: number,
  ceilingY: number
): { x: number; y: number } {
  const odd = isRowOdd(row, parityOffset);
  return {
    x: PLAY_LEFT + BUBBLE_R + (odd ? BUBBLE_R : 0) + col * BUBBLE_D,
    y: ceilingY + BUBBLE_R + row * ROW_H,
  };
}

function getHexNeighbors(
  row: number,
  col: number,
  parityOffset: number
): Array<{ r: number; c: number }> {
  const odd = isRowOdd(row, parityOffset);
  const candidates: Array<[number, number]> = odd
    ? [
        [row, col - 1],
        [row, col + 1],
        [row - 1, col],
        [row - 1, col + 1],
        [row + 1, col],
        [row + 1, col + 1],
      ]
    : [
        [row, col - 1],
        [row, col + 1],
        [row - 1, col - 1],
        [row - 1, col],
        [row + 1, col - 1],
        [row + 1, col],
      ];

  const out: Array<{ r: number; c: number }> = [];
  for (const [nr, nc] of candidates) {
    if (nr < 0 || nr >= MAX_GRID_ROWS) continue;
    const maxC = colsForRow(nr, parityOffset);
    if (nc < 0 || nc >= maxC) continue;
    out.push({ r: nr, c: nc });
  }
  return out;
}

function countGridBubbles(
  grid: Array<Array<BubbleColorId | null>>,
  parityOffset: number
): number {
  let total = 0;
  for (let r = 0; r < MAX_GRID_ROWS; r++) {
    const cols = colsForRow(r, parityOffset);
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== null) total++;
    }
  }
  return total;
}

function getPresentColors(
  grid: Array<Array<BubbleColorId | null>>,
  parityOffset: number,
  fallbackCount: number
): BubbleColorId[] {
  const set = new Set<BubbleColorId>();
  for (let r = 0; r < MAX_GRID_ROWS; r++) {
    const cols = colsForRow(r, parityOffset);
    for (let c = 0; c < cols; c++) {
      const val = grid[r][c];
      if (val !== null) set.add(val);
    }
  }
  if (set.size > 0) return Array.from(set);
  const arr: BubbleColorId[] = [];
  for (let i = 0; i < clamp(fallbackCount, 1, 6); i++) {
    arr.push(i as BubbleColorId);
  }
  return arr;
}

function pickRandomColor(pool: readonly BubbleColorId[]): BubbleColorId {
  if (pool.length === 0) return 0;
  return pool[Math.floor(Math.random() * pool.length)];
}

function generateEndlessRow(
  cols: number,
  colorCount: number,
  prevRow?: Array<BubbleColorId | null>
): Array<BubbleColorId | null> {
  const row = new Array<BubbleColorId | null>(EVEN_COLS).fill(null);
  const maxColors = clamp(colorCount, 4, 6);
  for (let c = 0; c < cols; c++) {
    // Cluster-friendly generator: 42% chance to match left or upper neighbor for juicy combos
    const roll = Math.random();
    if (roll < 0.24 && c > 0 && row[c - 1] !== null) {
      row[c] = row[c - 1];
    } else if (roll < 0.42 && prevRow && prevRow[c] !== null) {
      row[c] = prevRow[c];
    } else {
      row[c] = Math.floor(Math.random() * maxColors) as BubbleColorId;
    }
  }
  return row;
}

function createBgStars(): BgStar[] {
  const colors = ['#e2e8f0', '#fbcfe8', '#bae6fd', '#fef08a', '#e9d5ff'];
  const stars: BgStar[] = [];
  for (let i = 0; i < 42; i++) {
    stars.push({
      x: PLAY_LEFT + 8 + ((i * 73) % (PLAY_RIGHT - PLAY_LEFT - 16)),
      y: BASE_CEILING_Y + 12 + ((i * 97) % (DANGER_Y - BASE_CEILING_Y - 24)),
      size: i % 5 === 0 ? 3 : 2,
      phase: i * 0.77,
      speed: 1.4 + (i % 4) * 0.65,
      color: colors[i % colors.length],
    });
  }
  return stars;
}

// ---------------------------------------------------------------------------
// Pixel-Art Bubble & Cannon Rendering (Pure Crisp Canvas Primitives)
// ---------------------------------------------------------------------------

function drawBubbleEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  colorId: BubbleColorId
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);

  if (colorId === 0) {
    // Sakura blossom (5-petal crisp pixel flower)
    ctx.fillStyle = '#fff1f2';
    ctx.fillRect(x - 2, y - 6, 4, 3);
    ctx.fillRect(x - 6, y - 2, 4, 3);
    ctx.fillRect(x + 2, y - 2, 4, 3);
    ctx.fillRect(x - 5, y + 2, 4, 3);
    ctx.fillRect(x + 1, y + 2, 4, 3);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  } else if (colorId === 1) {
    // Starlight dewdrop
    ctx.fillStyle = '#f0f9ff';
    ctx.fillRect(x - 1, y - 6, 2, 2);
    ctx.fillRect(x - 2, y - 4, 4, 2);
    ctx.fillRect(x - 4, y - 2, 8, 4);
    ctx.fillRect(x - 3, y + 2, 6, 3);
    ctx.fillRect(x - 1, y + 5, 2, 1);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(x - 2, y + 1, 2, 2);
  } else if (colorId === 2) {
    // Honey 4-point star
    ctx.fillStyle = '#713f12';
    ctx.fillRect(x - 1, y - 6, 2, 12);
    ctx.fillRect(x - 6, y - 1, 12, 2);
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(x - 1, y - 5, 2, 10);
    ctx.fillRect(x - 5, y - 1, 10, 2);
    ctx.fillRect(x - 2, y - 2, 4, 4);
  } else if (colorId === 3) {
    // Forest 4-leaf clover
    ctx.fillStyle = '#ecfdf5';
    ctx.fillRect(x - 4, y - 5, 3, 3);
    ctx.fillRect(x + 1, y - 5, 3, 3);
    ctx.fillRect(x - 4, y, 3, 3);
    ctx.fillRect(x + 1, y, 3, 3);
    ctx.fillStyle = '#065f46';
    ctx.fillRect(x - 1, y - 2, 2, 6);
    ctx.fillRect(x, y + 4, 2, 2);
  } else if (colorId === 4) {
    // Amethyst crystal diamond
    ctx.fillStyle = '#faf5ff';
    ctx.fillRect(x - 1, y - 6, 2, 2);
    ctx.fillRect(x - 3, y - 4, 6, 2);
    ctx.fillRect(x - 5, y - 2, 10, 4);
    ctx.fillRect(x - 3, y + 2, 6, 2);
    ctx.fillRect(x - 1, y + 4, 2, 2);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(x - 1, y - 2, 4, 4);
  } else {
    // Crimson berry / flame heart
    ctx.fillStyle = '#fff1f2';
    ctx.fillRect(x - 5, y - 4, 4, 4);
    ctx.fillRect(x + 1, y - 4, 4, 4);
    ctx.fillRect(x - 4, y, 8, 2);
    ctx.fillRect(x - 2, y + 2, 4, 2);
    ctx.fillRect(x - 1, y + 4, 2, 2);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x - 1, y - 2, 2, 2);
  }
}

function drawPixelBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  colorId: BubbleColorId,
  radius = BUBBLE_R,
  scale = 1,
  dangerPulse = 0
): void {
  const meta = BUBBLE_COLORS[colorId];
  const r = radius * scale;
  const x = Math.round(cx);
  const y = Math.round(cy);

  // Outer crisp dark border
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  // Deep color rim
  ctx.beginPath();
  ctx.arc(x, y, Math.max(2, r - 1.5), 0, Math.PI * 2);
  ctx.fillStyle = meta.rim;
  ctx.fill();

  // Mid shaded body
  ctx.beginPath();
  ctx.arc(x, y - 0.5, Math.max(2, r - 3), 0, Math.PI * 2);
  ctx.fillStyle = meta.dark;
  ctx.fill();

  // Main bright sphere shifted up-left for 3D glossy bubble feel
  ctx.beginPath();
  ctx.arc(x - 1.2 * scale, y - 1.5 * scale, Math.max(2, r - 4.5), 0, Math.PI * 2);
  ctx.fillStyle = meta.base;
  ctx.fill();

  // Upper crescent highlight
  ctx.beginPath();
  ctx.arc(x - 3 * scale, y - 3.5 * scale, Math.max(1.5, r * 0.52), 0, Math.PI * 2);
  ctx.fillStyle = meta.light;
  ctx.fill();

  // Re-blend center so crescent sits nicely on top-left
  ctx.beginPath();
  ctx.arc(x - 0.5 * scale, y - 0.5 * scale, Math.max(1.5, r * 0.55), 0, Math.PI * 2);
  ctx.fillStyle = meta.base;
  ctx.fill();

  // Cute pixel emblem inside bubble
  if (scale >= 0.72) {
    drawBubbleEmblem(ctx, x, y + 1, colorId);
  }

  // Crisp pixel specular shine dots (top-left)
  const sp = Math.max(2, Math.round(4 * scale));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.round(x - r * 0.52), Math.round(y - r * 0.56), sp, sp);
  ctx.fillRect(
    Math.round(x - r * 0.24),
    Math.round(y - r * 0.68),
    Math.max(1, Math.round(2 * scale)),
    Math.max(1, Math.round(2 * scale))
  );

  // Subtle bottom-right bounce rim
  ctx.fillStyle = meta.light;
  ctx.fillRect(
    Math.round(x + r * 0.3),
    Math.round(y + r * 0.38),
    Math.max(2, Math.round(3 * scale)),
    Math.max(1, Math.round(2 * scale))
  );

  // Danger warning flash rim when nearing bottom line
  if (dangerPulse > 0.05) {
    ctx.strokeStyle = `rgba(251, 113, 133, ${dangerPulse.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r - 1, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBrassCannon(
  ctx: CanvasRenderingContext2D,
  angle: number,
  recoil: number,
  currentColor: BubbleColorId,
  nextColor: BubbleColorId,
  swapAnim: number,
  hasActiveShot: boolean
): void {
  // Wooden deck base under cannon
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(CANNON_X - 54, CANNON_Y + 14, 108, 34);
  ctx.fillStyle = '#5c3317';
  ctx.fillRect(CANNON_X - 52, CANNON_Y + 16, 104, 30);
  ctx.fillStyle = '#7c4724';
  ctx.fillRect(CANNON_X - 50, CANNON_Y + 18, 100, 6);
  // Brass rivets on wood deck
  ctx.fillStyle = '#facc15';
  ctx.fillRect(CANNON_X - 46, CANNON_Y + 20, 4, 4);
  ctx.fillRect(CANNON_X + 42, CANNON_Y + 20, 4, 4);
  ctx.fillRect(CANNON_X - 46, CANNON_Y + 38, 4, 4);
  ctx.fillRect(CANNON_X + 42, CANNON_Y + 38, 4, 4);

  // Rotating brass-and-wood pixel cannon barrel
  ctx.save();
  try {
    ctx.translate(CANNON_X, CANNON_Y);
    ctx.rotate(angle + Math.PI / 2);

    const shiftY = recoil * 8;

    // Barrel dark outline
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-16, -46 + shiftY, 32, 46);
    // Brass flared muzzle rim
    ctx.fillRect(-20, -50 + shiftY, 40, 12);

    // Wood + Brass layered barrel body
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-14, -44 + shiftY, 28, 42);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-10, -44 + shiftY, 16, 42);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-8, -44 + shiftY, 6, 42);

    // Brass reinforcement bands
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(-14, -30 + shiftY, 28, 6);
    ctx.fillRect(-14, -14 + shiftY, 28, 6);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-10, -29 + shiftY, 8, 4);
    ctx.fillRect(-10, -13 + shiftY, 8, 4);

    // Flared brass muzzle
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-18, -48 + shiftY, 36, 8);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-14, -48 + shiftY, 14, 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-12, -48 + shiftY, 6, 2);

    // Starlight sighting arrow on top of muzzle
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2, -54 + shiftY, 4, 4);
  } finally {
    ctx.restore();
  }

  // Ornate brass gear hub
  ctx.beginPath();
  ctx.arc(CANNON_X, CANNON_Y, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(CANNON_X, CANNON_Y, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#b45309';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(CANNON_X, CANNON_Y, 21, 0, Math.PI * 2);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(CANNON_X, CANNON_Y, 19, 0, Math.PI * 2);
  ctx.fillStyle = '#1e1b4b';
  ctx.fill();

  // Current Bubble seated in cannon chamber (unless currently in flight)
  const swapBounce = swapAnim > 0 ? 1 + Math.sin(swapAnim * Math.PI) * 0.16 : 1;
  if (!hasActiveShot) {
    drawPixelBubble(ctx, CANNON_X, CANNON_Y, currentColor, BUBBLE_R - 2, swapBounce);
  }

  // Next Bubble cradle on left side of cannon
  const nextX = CANNON_X - 78;
  const nextY = CANNON_Y + 8;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(nextX - 24, nextY - 22, 48, 44);
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(nextX - 22, nextY - 20, 44, 40);
  const bx = Math.round(nextX - 23);
  const by = Math.round(nextY - 21);
  const bw = 46;
  const bh = 42;
  const bt = 2;
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(bx, by, bw, bt);
  ctx.fillRect(bx, by + bh - bt, bw, bt);
  ctx.fillRect(bx, by + bt, bt, bh - bt * 2);
  ctx.fillRect(bx + bw - bt, by + bt, bt, bh - bt * 2);

  drawPixelBubble(ctx, nextX, nextY + 2, nextColor, 14, swapBounce);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NEXT', nextX, nextY - 11);
}

// ---------------------------------------------------------------------------
// Internal Mutable Engine State
// ---------------------------------------------------------------------------

interface EngineState {
  phase: GamePhase;
  mode: GameMode;
  stageIndex: number;
  endlessWave: number;
  grid: Array<Array<BubbleColorId | null>>;
  parityOffset: number;
  dropSteps: number; // Stages 1-4 ceiling press steps
  ceilingY: number;
  targetCeilingY: number;
  shotsSinceClear: number;
  shotsPerDrop: number;
  aimAngle: number;
  currentColor: BubbleColorId;
  nextColor: BubbleColorId;
  shot: ShotProjectile | null;
  falling: FallingBubble[];
  vfx: PixelfxEffectEntity[];
  rings: PopRing[];
  sparks: SparkParticle[];
  koiParticles: KoiParticle[];
  shotTrailAccum: number;
  shotPathTrailAccum: number;
  labels: FloatingLabel[];
  stars: BgStar[];
  score: number;
  previousBest: number;
  bestRecordPersisted: boolean;
  combo: number;
  maxCombo: number;
  poppedTotal: number;
  droppedTotal: number;
  recoil: number;
  swapAnim: number;
  shakeTime: number;
  shakeMag: number;
  mascotCheer: number;
  endlessMilestoneCoinsGiven: number;
  endlessCoinsEarned: number;
  sessionCoins: number;
  lastRewardCoins: number;
  phaseEnteredAt: number;
  keys: { left: Set<string>; right: Set<string> };
  nextSeed: number;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function FurryBubbleShooterModal({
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
  const activePointerIdRef = useRef<number | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [walletCoins, setWalletCoins] = useState<number>(() => getTownHoneyCoins());
  const [coinSaveFailed, setCoinSaveFailed] = useState(false);
  const [bestSaveFailed, setBestSaveFailed] = useState(false);
  const [best, setBest] = useState<BubbleBestRecord>(() => loadBestRecord());
  const bestRef = useRef<BubbleBestRecord>(best);

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'ready',
    mode: 'stages',
    stageIndex: 0,
    endlessWave: 1,
    score: 0,
    combo: 0,
    maxCombo: 0,
    poppedTotal: 0,
    droppedTotal: 0,
    remainingBubbles: 0,
    shotsUntilDrop: STAGES[0].shotsPerDrop,
    shotsPerDrop: STAGES[0].shotsPerDrop,
    currentColor: 0,
    nextColor: 1,
    lastRewardCoins: 0,
    sessionCoins: 0,
    isNewRecord: false,
  });

  const stateRef = useRef<EngineState>({
    phase: 'ready',
    mode: 'stages',
    stageIndex: 0,
    endlessWave: 1,
    grid: createEmptyGrid(),
    parityOffset: 0,
    dropSteps: 0,
    ceilingY: BASE_CEILING_Y,
    targetCeilingY: BASE_CEILING_Y,
    shotsSinceClear: 0,
    shotsPerDrop: STAGES[0].shotsPerDrop,
    aimAngle: -Math.PI / 2,
    currentColor: 0,
    nextColor: 1,
    shot: null,
    falling: [],
    vfx: [],
    rings: [],
    sparks: [],
    koiParticles: [],
    shotTrailAccum: 0,
    shotPathTrailAccum: 0,
    labels: [],
    stars: createBgStars(),
    score: 0,
    previousBest: 0,
    bestRecordPersisted: false,
    combo: 0,
    maxCombo: 0,
    poppedTotal: 0,
    droppedTotal: 0,
    recoil: 0,
    swapAnim: 0,
    shakeTime: 0,
    shakeMag: 0,
    mascotCheer: 0,
    endlessMilestoneCoinsGiven: 0,
    endlessCoinsEarned: 0,
    sessionCoins: 0,
    lastRewardCoins: 0,
    phaseEnteredAt: 0,
    keys: { left: new Set(), right: new Set() },
    nextSeed: 1,
  });
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const playSfx = useCallback(
    (
      kind:
        | 'shoot'
        | 'bounce'
        | 'snap'
        | 'pop'
        | 'cascade'
        | 'swap'
        | 'drop'
        | 'clear'
        | 'gameover'
        | 'click'
    ) => {
      if (mutedRef.current) return;
      switch (kind) {
        case 'shoot':
          soundEngine.playJump();
          break;
        case 'bounce':
          soundEngine.playLampSwitch(true);
          break;
        case 'snap':
          soundEngine.playHit();
          break;
        case 'pop':
          soundEngine.playClick();
          break;
        case 'cascade':
          soundEngine.playHeal();
          break;
        case 'swap':
          soundEngine.playLampSwitch(false);
          break;
        case 'drop':
          soundEngine.playSlash();
          break;
        case 'clear':
          soundEngine.playSecretUnlock();
          break;
        case 'gameover':
          soundEngine.playHurt();
          break;
        case 'click':
          soundEngine.playClick();
          break;
      }
    },
    []
  );

  const syncHud = useCallback(() => {
    const s = stateRef.current;
    setHud({
      phase: s.phase,
      mode: s.mode,
      stageIndex: s.stageIndex,
      endlessWave: s.endlessWave,
      score: s.score,
      combo: s.combo,
      maxCombo: s.maxCombo,
      poppedTotal: s.poppedTotal,
      droppedTotal: s.droppedTotal,
      remainingBubbles: countGridBubbles(s.grid, s.parityOffset),
      shotsUntilDrop: Math.max(0, s.shotsPerDrop - s.shotsSinceClear),
      shotsPerDrop: s.shotsPerDrop,
      currentColor: s.currentColor,
      nextColor: s.nextColor,
      lastRewardCoins: s.lastRewardCoins,
      sessionCoins: s.sessionCoins,
      isNewRecord: s.bestRecordPersisted && s.score > 0 && s.score > s.previousBest,
    });
  }, []);

  const persistProgress = useCallback((score: number, reachedStage: number): boolean => {
    const freshPrev = loadBestRecord();
    const next: BubbleBestRecord = {
      bestScore: Math.max(freshPrev.bestScore, bestRef.current.bestScore, score),
      maxStage: Math.max(freshPrev.maxStage, bestRef.current.maxStage, reachedStage),
    };
    const needsWrite =
      next.bestScore !== freshPrev.bestScore || next.maxStage !== freshPrev.maxStage;
    if (needsWrite) {
      const saved = saveBestRecord(next);
      if (!saved) {
        stateRef.current.bestRecordPersisted = false;
        setBestSaveFailed(true);
        bestRef.current = freshPrev;
        setBest(freshPrev);
        return false;
      }
      setBestSaveFailed(false);
    }
    if (score > 0 && score > stateRef.current.previousBest && next.bestScore >= score) {
      stateRef.current.bestRecordPersisted = true;
    }
    bestRef.current = next;
    setBest(next);
    return true;
  }, []);

  const grantCoins = useCallback(
    (amount: number): { ok: boolean; appliedDelta: number } => {
      const s = stateRef.current;
      let safe = clamp(Math.round(amount), 0, 90);
      if (s.mode === 'endless') {
        const remainingCap = Math.max(0, 90 - s.endlessCoinsEarned);
        safe = Math.min(safe, remainingCap);
      }
      if (safe <= 0) return { ok: true, appliedDelta: 0 };
      const credit = tryAddTownHoneyCoins(safe);
      setWalletCoins(credit.coins);
      if (!credit.ok) {
        s.lastRewardCoins = 0;
        return { ok: false, appliedDelta: 0 };
      }
      setCoinSaveFailed(false);
      if (s.mode === 'endless') {
        s.endlessCoinsEarned = Math.min(90, s.endlessCoinsEarned + safe);
      }
      s.sessionCoins += credit.appliedDelta;
      s.lastRewardCoins = credit.appliedDelta;
      return { ok: true, appliedDelta: credit.appliedDelta };
    },
    []
  );

  const spawnVfx = useCallback(
    (
      kind: PixelfxKind,
      x: number,
      y: number,
      colorOuter: string,
      colorCore: string,
      scale = 1.0,
      maxLife = 0.42
    ) => {
      const s = stateRef.current;
      s.vfx.push({
        kind,
        x,
        y,
        angle: Math.random() * Math.PI * 2,
        colorOuter,
        colorCore,
        scale,
        life: maxLife,
        maxLife,
        seed: (s.nextSeed++) * 13.37,
      });
    },
    []
  );

  const spawnSparks = useCallback(
    (x: number, y: number, color: string, light: string, count = 8) => {
      const s = stateRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const spd = 70 + Math.random() * 145;
        const maxLife = 0.28 + Math.random() * 0.25;
        s.sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 30,
          size: i % 2 === 0 ? 4 : 3,
          color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? light : color,
          life: maxLife,
          maxLife,
          gravity: 340,
        });
      }
    },
    []
  );

  const spawnLabel = useCallback(
    (x: number, y: number, text: string, color: string, scale = 1) => {
      stateRef.current.labels.push({
        x: clamp(x, 68, CANVAS_W - 68),
        y: clamp(y, 44, DANGER_Y - 12),
        vy: -42,
        text,
        color,
        life: 1.05,
        maxLife: 1.05,
        scale,
      });
    },
    []
  );

  const loadStageBoard = useCallback(
    (stageIndex: number, mode: GameMode, resetRunStats: boolean) => {
      const s = stateRef.current;
      const clampedIdx = clamp(stageIndex, 0, STAGES.length - 1);
      const grid = createEmptyGrid();

      s.mode = mode;
      s.stageIndex = clampedIdx;
      s.parityOffset = 0;
      s.dropSteps = 0;
      s.ceilingY = BASE_CEILING_Y;
      s.targetCeilingY = BASE_CEILING_Y;
      s.shotsSinceClear = 0;
      s.shot = null;
      s.falling = [];
      s.vfx = [];
      s.rings = [];
      s.sparks = [];
      s.koiParticles = [];
      s.shotTrailAccum = 0;
      s.shotPathTrailAccum = 0;
      s.labels = [];
      s.aimAngle = -Math.PI / 2;
      s.recoil = 0;
      s.swapAnim = 0;
      s.shakeTime = 0;
      s.mascotCheer = 0;

      if (resetRunStats) {
        setCoinSaveFailed(false);
        setBestSaveFailed(false);
        s.score = 0;
        s.previousBest = Math.max(loadBestRecord().bestScore, bestRef.current.bestScore);
        s.bestRecordPersisted = false;
        s.combo = 0;
        s.maxCombo = 0;
        s.poppedTotal = 0;
        s.droppedTotal = 0;
        s.endlessWave = 1;
        s.endlessMilestoneCoinsGiven = 0;
        s.endlessCoinsEarned = 0;
        s.sessionCoins = 0;
        s.lastRewardCoins = 0;
      } else if (mode === 'endless') {
        s.endlessMilestoneCoinsGiven = Math.floor(s.score / 2500);
        s.endlessCoinsEarned = 0;
      }
      s.keys.left.clear();
      s.keys.right.clear();

      if (mode === 'stages') {
        const stage = STAGES[clampedIdx];
        s.shotsPerDrop = stage.shotsPerDrop;
        for (let r = 0; r < stage.pattern.length; r++) {
          const line = stage.pattern[r];
          const maxC = colsForRow(r, 0);
          for (let c = 0; c < Math.min(line.length, maxC); c++) {
            const ch = line[c];
            if (ch >= '0' && ch <= '5') {
              grid[r][c] = Number(ch) as BubbleColorId;
            }
          }
        }
      } else {
        s.shotsPerDrop = 6;
        for (let r = 0; r < 5; r++) {
          const cols = colsForRow(r, 0);
          grid[r] = generateEndlessRow(
            cols,
            ENDLESS_META.colorCount,
            r > 0 ? grid[r - 1] : undefined
          );
        }
      }

      s.grid = grid;
      const present = getPresentColors(
        grid,
        0,
        mode === 'stages' ? STAGES[clampedIdx].colorCount : ENDLESS_META.colorCount
      );
      s.currentColor = pickRandomColor(present);
      s.nextColor = pickRandomColor(present);
      s.phase = 'playing';
      syncHud();
      wakeLoopRef.current?.();
    },
    [syncHud]
  );

  const startStageRun = useCallback(
    (stageIndex: number) => {
      const unlockedMaxStage = Math.min(
        STAGES.length,
        Math.max(1, loadBestRecord().maxStage, bestRef.current.maxStage, stateRef.current.stageIndex + 1)
      );
      if (stageIndex > unlockedMaxStage - 1) return;
      playSfx('click');
      loadStageBoard(stageIndex, 'stages', true);
    },
    [loadStageBoard, playSfx]
  );

  const startEndlessRun = useCallback(() => {
    playSfx('click');
    loadStageBoard(0, 'endless', true);
  }, [loadStageBoard, playSfx]);

  const advanceNextStage = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'stageClear' && s.phase !== 'victory') return;
    playSfx('click');
    if (s.stageIndex + 1 < STAGES.length) {
      loadStageBoard(s.stageIndex + 1, 'stages', false);
    } else {
      loadStageBoard(0, 'endless', false);
    }
  }, [loadStageBoard, playSfx]);

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'playing') {
      s.phase = 'paused';
      s.keys.left.clear();
      s.keys.right.clear();
      playSfx('click');
      syncHud();
    } else if (s.phase === 'paused') {
      s.phase = 'playing';
      playSfx('click');
      syncHud();
      wakeLoopRef.current?.();
    }
  }, [playSfx, syncHud]);

  const pauseOnVisibilityHide = useCallback(() => {
    const s = stateRef.current;
    s.keys.left.clear();
    s.keys.right.clear();
    if (s.phase !== 'playing') return;
    s.phase = 'paused';
    syncHud();
  }, [syncHud]);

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
        wakeLoopRef.current?.();
      }
    };
    checkOcclusion();
    return subscribeVisibleDialogs(checkOcclusion);
  }, [open, pauseOnVisibilityHide]);

  const swapBubbles = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'playing' || s.shot !== null) return;
    const tmp = s.currentColor;
    s.currentColor = s.nextColor;
    s.nextColor = tmp;
    s.swapAnim = 1;
    playSfx('swap');
    syncHud();
  }, [playSfx, syncHud]);

  const fireBubble = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'playing' || s.shot !== null) return;

    // Finish any in-flight ceiling-drop lerp immediately so visuals and grid snap stay aligned
    s.ceilingY = s.targetCeilingY;

    const muzzleDist = 34;
    const sx = CANNON_X + Math.cos(s.aimAngle) * muzzleDist;
    const sy = CANNON_Y + Math.sin(s.aimAngle) * muzzleDist;

    s.shot = {
      x: sx,
      y: sy,
      vx: Math.cos(s.aimAngle) * SHOT_SPEED,
      vy: Math.sin(s.aimAngle) * SHOT_SPEED,
      color: s.currentColor,
      trail: [{ x: sx, y: sy }],
      bounces: 0,
    };

    const present = getPresentColors(
      s.grid,
      s.parityOffset,
      s.mode === 'stages' ? STAGES[s.stageIndex].colorCount : ENDLESS_META.colorCount
    );
    s.currentColor = s.nextColor;
    s.nextColor = pickRandomColor(present);
    s.recoil = 1;
    playSfx('shoot');
    syncHud();
  }, [playSfx, syncHud]);

  const updateAimFromClientPoint = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const mx = ((clientX - rect.left) / rect.width) * CANVAS_W;
    const my = ((clientY - rect.top) / rect.height) * CANVAS_H;
    const dx = mx - CANNON_X;
    const dy = Math.min(-18, my - CANNON_Y);
    stateRef.current.aimAngle = clamp(Math.atan2(dy, dx), MIN_AIM_ANGLE, MAX_AIM_ANGLE);
  }, []);

  // Reset to ready preview board when opened or when save slot changes
  useEffect(() => {
    if (!open) {
      stateRef.current.keys.left.clear();
      stateRef.current.keys.right.clear();
      return;
    }

    const resetToReadyPreview = () => {
      const loadedBest = loadBestRecord();
      setWalletCoins(getTownHoneyCoins());
      setCoinSaveFailed(false);
      setBestSaveFailed(false);
      bestRef.current = loadedBest;
      setBest(loadedBest);
      activePointerIdRef.current = null;

      const s = stateRef.current;
      const previewGrid = createEmptyGrid();
      const stage0 = STAGES[0];
      for (let r = 0; r < stage0.pattern.length; r++) {
        const line = stage0.pattern[r];
        const maxC = colsForRow(r, 0);
        for (let c = 0; c < Math.min(line.length, maxC); c++) {
          const ch = line[c];
          if (ch >= '0' && ch <= '5') {
            previewGrid[r][c] = Number(ch) as BubbleColorId;
          }
        }
      }
      s.phase = 'ready';
      s.mode = 'stages';
      s.stageIndex = 0;
      s.endlessWave = 1;
      s.grid = previewGrid;
      s.parityOffset = 0;
      s.dropSteps = 0;
      s.ceilingY = BASE_CEILING_Y;
      s.targetCeilingY = BASE_CEILING_Y;
      s.shotsSinceClear = 0;
      s.shotsPerDrop = stage0.shotsPerDrop;
      s.shot = null;
      s.falling = [];
      s.vfx = [];
      s.rings = [];
      s.sparks = [];
      s.koiParticles = [];
      s.shotTrailAccum = 0;
      s.labels = [];
      s.aimAngle = -Math.PI / 2;
      s.currentColor = 0;
      s.nextColor = 1;
      s.score = 0;
      s.previousBest = loadedBest.bestScore;
      s.bestRecordPersisted = false;
      s.combo = 0;
      s.maxCombo = 0;
      s.poppedTotal = 0;
      s.droppedTotal = 0;
      s.endlessMilestoneCoinsGiven = 0;
      s.endlessCoinsEarned = 0;
      s.sessionCoins = 0;
      s.lastRewardCoins = 0;
      s.phaseEnteredAt = 0;
      s.keys.left.clear();
      s.keys.right.clear();
      syncHud();
      wakeLoopRef.current?.();
    };

    const onStorageSync = (e: StorageEvent) => {
      if (e.storageArea !== window.localStorage) return;
      if (e.key === null || e.key === BEST_STORAGE_KEY) {
        const loadedBest = loadBestRecord();
        bestRef.current = loadedBest;
        setBest(loadedBest);
      }
      if (e.key === null || e.key === 'dongdong_lying_flat_v1') {
        setWalletCoins(getTownHoneyCoins());
      }
    };

    resetToReadyPreview();
    window.addEventListener('furrytown:save-slot-changed', resetToReadyPreview);
    window.addEventListener('storage', onStorageSync);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', resetToReadyPreview);
      window.removeEventListener('storage', onStorageSync);
    };
  }, [open, syncHud]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  // Keyboard Controls: A/D or Left/Right aim, W/Up/Enter fire, Space swap, P pause, R restart, Fullscreen-First Esc
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.defaultPrevented) return;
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
          playSfx('click');
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) {
        return;
      }

      const s = stateRef.current;
      if (e.code === 'KeyP' && !e.repeat) {
        if (s.phase === 'playing' || s.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (e.code === 'KeyR' && !e.repeat) {
        if (
          s.phase === 'paused' ||
          ((s.phase === 'gameover' || s.phase === 'victory') &&
            performance.now() - s.phaseEnteredAt >= 550)
        ) {
          e.preventDefault();
          if (s.mode === 'endless') startEndlessRun();
          else if (s.phase === 'victory') startStageRun(0);
          else startStageRun(s.stageIndex);
        }
        return;
      }

      if (s.phase === 'paused') return;

      const keyToken = e.code || e.key.toLowerCase();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        s.keys.left.add(keyToken);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        s.keys.right.add(keyToken);
      } else if (e.key === ' ') {
        if (s.phase === 'playing') {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          if (!e.repeat) {
            swapBubbles();
          }
          return;
        }
        if (
          Boolean(
            (e.target as HTMLElement | null)?.closest(
              'button, a[href], summary, [role="button"], [role="tab"]'
            )
          )
        ) {
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        if (s.phase === 'ready') {
          startStageRun(0);
        }
      } else if (e.key === 'Enter' || e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        if (s.phase === 'playing') {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          if (!e.repeat) {
            fireBubble();
          }
          return;
        }
        if (
          e.key === 'Enter' &&
          Boolean(
            (e.target as HTMLElement | null)?.closest(
              'button, a[href], summary, [role="button"], [role="tab"]'
            )
          )
        ) {
          return;
        }
        e.preventDefault();
        if (s.phase === 'ready') {
          if (!e.repeat) startStageRun(0);
        } else if (s.phase === 'stageClear') {
          if (!e.repeat && performance.now() - s.phaseEnteredAt >= 550) {
            advanceNextStage();
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const s = stateRef.current;
      const keyToken = e.code || e.key.toLowerCase();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        s.keys.left.delete(keyToken);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        s.keys.right.delete(keyToken);
      }
    };

    const onBlur = () => {
      stateRef.current.keys.left.clear();
      stateRef.current.keys.right.clear();
      activePointerIdRef.current = null;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stateRef.current.keys.left.clear();
        stateRef.current.keys.right.clear();
        activePointerIdRef.current = null;
      }
    };

    const onWindowPointerEnd = (e: PointerEvent) => {
      if (activePointerIdRef.current !== null && e.pointerId === activePointerIdRef.current) {
        activePointerIdRef.current = null;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stateRef.current.keys.left.clear();
      stateRef.current.keys.right.clear();
      activePointerIdRef.current = null;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [advanceNextStage, fireBubble, open, playSfx, startEndlessRun, startStageRun, swapBubbles, togglePause]);

  // Main 60fps Game Loop & Renderer
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTime = performance.now();
    let pausedFrameDrawn = false;
    let disposed = false;
    let inTick = false;

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const checkDangerOverflow = (s: EngineState): boolean => {
      for (let r = 0; r < MAX_GRID_ROWS; r++) {
        const cols = colsForRow(r, s.parityOffset);
        for (let c = 0; c < cols; c++) {
          if (s.grid[r][c] === null) continue;
          const pos = getCellCenter(r, c, s.parityOffset, s.targetCeilingY);
          if (pos.y + BUBBLE_R >= DANGER_Y) {
            return true;
          }
        }
      }
      return false;
    };

    const triggerGameOver = (s: EngineState) => {
      s.phase = 'gameover';
      s.phaseEnteredAt = performance.now();
      s.shot = null;
      s.shakeTime = 0.28;
      s.shakeMag = 6;
      playSfx('gameover');

      // Award scaled consolation Honey Coins (+4..+45) only after genuine play (prevents 3s suicide farming)
      if (s.sessionCoins === 0 && s.score >= 600 && s.poppedTotal >= 12) {
        const reward = clamp(Math.floor(s.score / 150), 3, 45);
        const grantRes = grantCoins(reward);
        if (!grantRes.ok) {
          s.lastRewardCoins = 0;
          setCoinSaveFailed(true);
        } else if (grantRes.appliedDelta <= 0) {
          s.lastRewardCoins = 0;
        }
      } else {
        s.lastRewardCoins = 0;
      }

      const reachedStage =
        s.mode === 'stages' ? s.stageIndex + 1 : Math.max(STAGES.length + 1, s.endlessWave);
      persistProgress(s.score, reachedStage);
      syncHud();
    };

    const snapProjectileToGrid = (s: EngineState, shot: ShotProjectile) => {
      // Find closest empty valid cell (anchored to row 0 or adjacent to an occupied bubble)
      let bestR = -1;
      let bestC = -1;
      let bestDistSq = Number.POSITIVE_INFINITY;

      for (let r = 0; r < MAX_GRID_ROWS; r++) {
        const cols = colsForRow(r, s.parityOffset);
        for (let c = 0; c < cols; c++) {
          if (s.grid[r][c] !== null) continue;
          let valid = r === 0;
          if (!valid) {
            const nbrs = getHexNeighbors(r, c, s.parityOffset);
            for (let k = 0; k < nbrs.length; k++) {
              if (s.grid[nbrs[k].r][nbrs[k].c] !== null) {
                valid = true;
                break;
              }
            }
          }
          if (!valid) continue;

          const center = getCellCenter(r, c, s.parityOffset, s.targetCeilingY);
          const dx = center.x - shot.x;
          const dy = center.y - shot.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestR = r;
            bestC = c;
          }
        }
      }

      if (bestR < 0 || bestC < 0) {
        triggerGameOver(s);
        return;
      }

      s.grid[bestR][bestC] = shot.color;
      s.shot = null;

      const snapCenter = getCellCenter(bestR, bestC, s.parityOffset, s.targetCeilingY);
      const colorMeta = BUBBLE_COLORS[shot.color];

      // 1. Connected same-color cluster BFS
      const visited = new Set<string>();
      const cluster: Array<{ r: number; c: number }> = [];
      const queue: Array<{ r: number; c: number }> = [{ r: bestR, c: bestC }];
      visited.add(`${bestR},${bestC}`);

      while (queue.length > 0) {
        const cur = queue.shift()!;
        cluster.push(cur);
        const nbrs = getHexNeighbors(cur.r, cur.c, s.parityOffset);
        for (let i = 0; i < nbrs.length; i++) {
          const nb = nbrs[i];
          const key = `${nb.r},${nb.c}`;
          if (visited.has(key)) continue;
          if (s.grid[nb.r][nb.c] === shot.color) {
            visited.add(key);
            queue.push(nb);
          }
        }
      }

      if (cluster.length >= 3) {
        // POP MATCHING CLUSTER!
        s.combo += 1;
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        s.shotsSinceClear = 0;
        s.mascotCheer = 0.75;

        const comboMult = 1 + (s.combo - 1) * 0.25;
        const clusterPoints = Math.round(
          cluster.length * 50 * comboMult + (cluster.length >= 5 ? (cluster.length - 4) * 80 : 0)
        );
        s.score += clusterPoints;
        s.poppedTotal += cluster.length;

        playSfx('pop');
        s.shakeTime = cluster.length >= 5 ? 0.16 : 0.08;
        s.shakeMag = cluster.length >= 5 ? 4 : 2;

        // Clear cluster & emit Pixelfx + koi-density iridescent bubble pop rings + curved waterDrop splashes + color-matched starGlint bursts!
        let sumX = 0;
        let sumY = 0;
        const perBubbleScale = cluster.length > 6 ? 0.72 : 1;
        for (let i = 0; i < cluster.length; i++) {
          const cell = cluster[i];
          s.grid[cell.r][cell.c] = null;
          const pos = getCellCenter(cell.r, cell.c, s.parityOffset, s.targetCeilingY);
          sumX += pos.x;
          sumY += pos.y;

          s.rings.push({
            x: pos.x,
            y: pos.y,
            r: 8,
            maxR: 30,
            color: colorMeta.light,
            life: 0.26,
            maxLife: 0.26,
          });
          spawnSparks(pos.x, pos.y, colorMeta.base, colorMeta.light, 7);

          // Curved waterDrop splash + iridescent soap bubbles + ripple shockRing
          emitKoiSplash(
            s.koiParticles,
            pos.x,
            pos.y,
            colorMeta.base,
            Math.max(6, Math.round(10 * perBubbleScale))
          );
          // Matching color starGlint burst + crisp concentric pop ring
          emitKoiBurst(s.koiParticles, pos.x, pos.y, colorMeta.base, {
            kind: 'starGlint',
            count: Math.max(5, Math.round(9 * perBubbleScale)),
            speed: 135,
            coreColor: colorMeta.core,
            ringRadius: 22,
            gravity: 135,
            withPaw: i === 0 && (s.combo >= 2 || cluster.length >= 5),
          });
          // Extra iridescent floating mini-bubbles popping outward
          for (let b = 0; b < 2; b++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 40 + Math.random() * 65;
            spawnKoiParticle(s.koiParticles, {
              kind: 'bubble',
              x: pos.x + (Math.random() - 0.5) * 10,
              y: pos.y + (Math.random() - 0.5) * 10,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 20,
              color: b === 0 ? colorMeta.light : colorMeta.base,
              coreColor: '#ffffff',
              size: 4.5 + Math.random() * 2.5,
              maxLife: 0.55 + Math.random() * 0.3,
              gravity: -28,
              drag: 0.94,
            });
          }

          if (i === 0 || i % 2 === 0) {
            spawnVfx(
              cluster.length >= 5 || s.combo >= 2 ? 'magicNova' : 'critImpact',
              pos.x,
              pos.y,
              colorMeta.base,
              colorMeta.light,
              cluster.length >= 5 ? 1.15 : 0.85,
              0.38
            );
          }
        }

        const avgX = sumX / cluster.length;
        const avgY = sumY / cluster.length;
        if (s.combo >= 3 || cluster.length >= 6) {
          emitKoiVictoryShower(s.koiParticles, avgX, avgY, Math.min(28, 16 + s.combo * 3));
        }
        spawnLabel(
          avgX,
          avgY - 6,
          s.combo >= 2 ? `+${clusterPoints} (${s.combo}连击!)` : `+${clusterPoints}`,
          colorMeta.light,
          s.combo >= 2 ? 1.15 : 1.0
        );

        // 2. Floating-Island Cascade BFS (find all bubbles still anchored to row 0)
        const anchored = new Set<string>();
        const anchorQueue: Array<{ r: number; c: number }> = [];
        const topCols = colsForRow(0, s.parityOffset);
        for (let c = 0; c < topCols; c++) {
          if (s.grid[0][c] !== null) {
            const k = `0,${c}`;
            anchored.add(k);
            anchorQueue.push({ r: 0, c });
          }
        }

        while (anchorQueue.length > 0) {
          const cur = anchorQueue.shift()!;
          const nbrs = getHexNeighbors(cur.r, cur.c, s.parityOffset);
          for (let i = 0; i < nbrs.length; i++) {
            const nb = nbrs[i];
            const k = `${nb.r},${nb.c}`;
            if (anchored.has(k)) continue;
            if (s.grid[nb.r][nb.c] !== null) {
              anchored.add(k);
              anchorQueue.push(nb);
            }
          }
        }

        const detached: Array<{ x: number; y: number; color: BubbleColorId }> = [];
        for (let r = 0; r < MAX_GRID_ROWS; r++) {
          const cols = colsForRow(r, s.parityOffset);
          for (let c = 0; c < cols; c++) {
            const colVal = s.grid[r][c];
            if (colVal === null) continue;
            if (!anchored.has(`${r},${c}`)) {
              const pos = getCellCenter(r, c, s.parityOffset, s.targetCeilingY);
              detached.push({ x: pos.x, y: pos.y, color: colVal });
              s.grid[r][c] = null;
            }
          }
        }

        if (detached.length > 0) {
          const cascadePts = detached.length * CASCADE_BONUS_PER_BUBBLE;
          s.score += cascadePts;
          s.droppedTotal += detached.length;
          s.mascotCheer = 1.1;
          s.shakeTime = 0.22;
          s.shakeMag = 5;
          playSfx('cascade');

          let dropSumX = 0;
          let dropSumY = 0;
          for (let i = 0; i < detached.length; i++) {
            const d = detached[i];
            dropSumX += d.x;
            dropSumY += d.y;
            const dMeta = BUBBLE_COLORS[d.color];
            s.falling.push({
              x: d.x,
              y: d.y,
              vx: (Math.random() - 0.5) * 120,
              vy: -95 - Math.random() * 80,
              color: d.color,
              rot: 0,
              vrot: (Math.random() - 0.5) * 6,
              life: 1.6,
            });
            if (i < 4) {
              spawnVfx('magicNova', d.x, d.y, dMeta.base, '#fef08a', 1.05, 0.44);
            }
          }

          spawnLabel(
            dropSumX / detached.length,
            dropSumY / detached.length + 14,
            `+${cascadePts} 连锁坠落 ×${detached.length}!`,
            '#fde047',
            1.22
          );
          // Celebratory victory shower with pawPrint & goldCoin sparkles for unattached bubble cascade!
          const dropAvgX = dropSumX / detached.length;
          const dropAvgY = dropSumY / detached.length;
          emitKoiVictoryShower(
            s.koiParticles,
            dropAvgX,
            dropAvgY,
            Math.min(34, 16 + detached.length * 3)
          );
          for (let i = 0; i < Math.min(detached.length, 6); i++) {
            const d = detached[i];
            const dMeta = BUBBLE_COLORS[d.color];
            spawnKoiParticle(s.koiParticles, {
              kind: i % 2 === 0 ? 'pawPrint' : 'goldCoin',
              x: d.x,
              y: d.y,
              vx: (Math.random() - 0.5) * 90,
              vy: -70 - Math.random() * 75,
              color: i % 2 === 0 ? dMeta.light : '#facc15',
              coreColor: '#fef9c3',
              size: i % 2 === 0 ? 8 : 5.5,
              maxLife: 0.8 + Math.random() * 0.35,
              gravity: 160,
              drag: 0.97,
            });
          }
        }
      } else {
        // Non-clearing shot
        s.combo = 0;
        s.shotsSinceClear += 1;
        playSfx('snap');
        spawnSparks(snapCenter.x, snapCenter.y, colorMeta.base, colorMeta.light, 4);

        if (s.shotsSinceClear >= s.shotsPerDrop) {
          s.shotsSinceClear = 0;
          playSfx('drop');
          s.shakeTime = 0.14;
          s.shakeMag = 3;

          if (s.mode === 'stages') {
            s.dropSteps += 1;
            s.targetCeilingY = BASE_CEILING_Y + s.dropSteps * ROW_H;
          } else {
            // Endless mode: prepend a brand-new full row at the top while preserving parity!
            s.parityOffset = (s.parityOffset + 1) & 1;
            for (let r = MAX_GRID_ROWS - 1; r >= 1; r--) {
              s.grid[r] = s.grid[r - 1];
            }
            const topCols = colsForRow(0, s.parityOffset);
            s.grid[0] = generateEndlessRow(topCols, ENDLESS_META.colorCount, s.grid[1]);
            s.endlessWave += 1;
            s.shotsPerDrop = s.endlessWave >= 10 ? 4 : s.endlessWave >= 5 ? 5 : 6;
            // Animate smooth descent visual bounce
            s.ceilingY = BASE_CEILING_Y - ROW_H * 0.65;
            s.targetCeilingY = BASE_CEILING_Y;
          }
        }
      }

      // Ensure Current/Next bubbles only hold colors that still exist on the board
      const remaining = countGridBubbles(s.grid, s.parityOffset);
      if (remaining > 0) {
        const present = getPresentColors(
          s.grid,
          s.parityOffset,
          s.mode === 'stages' ? STAGES[s.stageIndex].colorCount : ENDLESS_META.colorCount
        );
        if (!present.includes(s.currentColor)) {
          s.currentColor = pickRandomColor(present);
        }
        if (!present.includes(s.nextColor)) {
          s.nextColor = pickRandomColor(present);
        }
      }

      // Endless milestone Honey Coins (+15 per 2500 pts up to +90 per run)
      if (s.mode === 'endless') {
        const targetMilestones = Math.floor(s.score / 2500);
        if (targetMilestones > s.endlessMilestoneCoinsGiven) {
          const gained = (targetMilestones - s.endlessMilestoneCoinsGiven) * 15;
          const grantRes = grantCoins(gained);
          if (grantRes.ok) {
            s.endlessMilestoneCoinsGiven = targetMilestones;
            if (grantRes.appliedDelta > 0) {
              spawnLabel(CANNON_X, 220, `★ 里程碑 +${grantRes.appliedDelta} 蜜罐币`, '#fde047', 1.2);
            }
          } else {
            setCoinSaveFailed(true);
            spawnLabel(CANNON_X, 220, '⚠ 存档写入失败，蜜罐币暂未入账', '#fca5a5', 1.05);
          }
        }
      }

      // Check Stage Clear / All-Clear
      if (remaining === 0) {
        playSfx('clear');
        s.mascotCheer = 1.6;
        for (let i = 0; i < 6; i++) {
          const cMeta = BUBBLE_COLORS[i % BUBBLE_COLORS.length];
          spawnVfx(
            'magicNova',
            100 + i * 56,
            160 + (i % 2) * 52,
            cMeta.base,
            '#fef08a',
            1.35,
            0.7
          );
        }
        emitKoiVictoryShower(s.koiParticles, CANNON_X, 190, 34);

        if (s.mode === 'stages') {
          const stage = STAGES[s.stageIndex];
          const clearBonus = 600 + stage.number * 250;
          s.score += clearBonus;
          const coinReward = clamp(
            stage.baseCoins + Math.min(10, s.maxCombo * 2),
            15,
            90
          );
          const grantRes = grantCoins(coinReward);
          if (!grantRes.ok) {
            setCoinSaveFailed(true);
          }
          persistProgress(s.score, Math.min(STAGES.length + 1, stage.number + 1));
          s.phase = s.stageIndex === STAGES.length - 1 ? 'victory' : 'stageClear';
          s.phaseEnteredAt = performance.now();
          syncHud();
          return;
        } else {
          // Endless all-clear jackpot! Spawn fresh 4-row wave and keep going!
          s.score += 1500;
          const grantRes = grantCoins(25);
          if (!grantRes.ok) {
            setCoinSaveFailed(true);
          }
          spawnLabel(
            CANNON_X,
            200,
            grantRes.ok && grantRes.appliedDelta > 0
              ? `✦ 全清奖励 +1500 · +${grantRes.appliedDelta} 蜜罐币`
              : !grantRes.ok
                ? '✦ 全清奖励 +1500 · 蜜罐币写入失败'
                : '✦ 全清奖励 +1500',
            '#fde047',
            1.25
          );
          s.endlessWave += 1;
          for (let r = 0; r < 4; r++) {
            const cols = colsForRow(r, s.parityOffset);
            s.grid[r] = generateEndlessRow(
              cols,
              ENDLESS_META.colorCount,
              r > 0 ? s.grid[r - 1] : undefined
            );
          }
          const present = getPresentColors(s.grid, s.parityOffset, ENDLESS_META.colorCount);
          s.currentColor = pickRandomColor(present);
          s.nextColor = pickRandomColor(present);
          persistProgress(s.score, Math.max(STAGES.length + 1, s.endlessWave));
          syncHud();
          return;
        }
      }

      // Check Danger Overflow
      if (checkDangerOverflow(s)) {
        triggerGameOver(s);
        return;
      }

      persistProgress(
        s.score,
        s.mode === 'stages' ? s.stageIndex + 1 : Math.max(STAGES.length + 1, s.endlessWave)
      );
      syncHud();
    };

    const computeAimPreview = (
      s: EngineState
    ): { points: Array<{ x: number; y: number }>; endX: number; endY: number } => {
      const minBx = PLAY_LEFT + BUBBLE_R;
      const maxBx = PLAY_RIGHT - BUBBLE_R;
      let px = CANNON_X + Math.cos(s.aimAngle) * 32;
      let py = CANNON_Y + Math.sin(s.aimAngle) * 32;
      let vx = Math.cos(s.aimAngle);
      let vy = Math.sin(s.aimAngle);
      let bounces = 0;

      const points: Array<{ x: number; y: number }> = [{ x: px, y: py }];
      const step = 4;
      const maxSteps = 220;

      for (let i = 0; i < maxSteps; i++) {
        px += vx * step;
        py += vy * step;

        if (px < minBx) {
          px = minBx + (minBx - px);
          vx = -vx;
          bounces++;
          if (bounces > 2) break;
        } else if (px > maxBx) {
          px = maxBx - (px - maxBx);
          vx = -vx;
          bounces++;
          if (bounces > 2) break;
        }

        if (i % 3 === 0) {
          points.push({ x: px, y: py });
        }

        if (py <= s.targetCeilingY + BUBBLE_R) {
          points.push({ x: px, y: s.targetCeilingY + BUBBLE_R });
          return { points, endX: px, endY: s.targetCeilingY + BUBBLE_R };
        }

        let hit = false;
        for (let r = 0; r < MAX_GRID_ROWS && !hit; r++) {
          const cols = colsForRow(r, s.parityOffset);
          for (let c = 0; c < cols; c++) {
            if (s.grid[r][c] === null) continue;
            const center = getCellCenter(r, c, s.parityOffset, s.targetCeilingY);
            const dx = px - center.x;
            const dy = py - center.y;
            if (dx * dx + dy * dy <= COLLIDE_DIST * COLLIDE_DIST) {
              hit = true;
              break;
            }
          }
        }
        if (hit) {
          points.push({ x: px, y: py });
          return { points, endX: px, endY: py };
        }
      }

      return { points, endX: px, endY: py };
    };

    const update = (dt: number) => {
      const s = stateRef.current;
      if (s.phase === 'paused') return;

      // Smooth ceiling animation
      if (Math.abs(s.targetCeilingY - s.ceilingY) > 0.25) {
        s.ceilingY += (s.targetCeilingY - s.ceilingY) * Math.min(1, dt * 14);
      } else {
        s.ceilingY = s.targetCeilingY;
      }

      // Decay UI / kinetic animations
      s.recoil = Math.max(0, s.recoil - dt * 6);
      s.swapAnim = Math.max(0, s.swapAnim - dt * 5);
      s.shakeTime = Math.max(0, s.shakeTime - dt);
      s.mascotCheer = Math.max(0, s.mascotCheer - dt);

      // Update Pixelfx VFX
      for (let i = s.vfx.length - 1; i >= 0; i--) {
        s.vfx[i].life -= dt;
        if (s.vfx[i].life <= 0) s.vfx.splice(i, 1);
      }

      // Update Pop Rings
      for (let i = s.rings.length - 1; i >= 0; i--) {
        const ring = s.rings[i];
        ring.life -= dt;
        if (ring.life <= 0) {
          s.rings.splice(i, 1);
        } else {
          const p = 1 - ring.life / ring.maxLife;
          ring.r = 8 + (ring.maxR - 8) * (1 - (1 - p) * (1 - p));
        }
      }

      // Update Spark & Koi-Density Micro-Pixel Particles
      for (let i = s.sparks.length - 1; i >= 0; i--) {
        const sp = s.sparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          s.sparks.splice(i, 1);
        } else {
          sp.vy += sp.gravity * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
        }
      }
      updateKoiParticles(s.koiParticles, dt);

      // Update Falling Cascade Bubbles
      for (let i = s.falling.length - 1; i >= 0; i--) {
        const fb = s.falling[i];
        fb.life -= dt;
        fb.vy += 940 * dt;
        fb.x += fb.vx * dt;
        fb.y += fb.vy * dt;
        fb.rot += fb.vrot * dt;
        if (fb.y > CANVAS_H + 40 || fb.life <= 0) {
          s.falling.splice(i, 1);
        }
      }

      // Update Floating Score Labels
      for (let i = s.labels.length - 1; i >= 0; i--) {
        const lb = s.labels[i];
        lb.life -= dt;
        lb.y += lb.vy * dt;
        if (lb.life <= 0) s.labels.splice(i, 1);
      }

      if (s.phase !== 'playing') return;

      // Keyboard fine aim
      if (s.keys.left.size > 0) {
        s.aimAngle = clamp(s.aimAngle - KEY_AIM_SPEED * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
      }
      if (s.keys.right.size > 0) {
        s.aimAngle = clamp(s.aimAngle + KEY_AIM_SPEED * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
      }

      // Active Bubble Projectile Integration (Sub-stepped for crisp wall & hex collision)
      if (s.shot) {
        const shot = s.shot;
        const totalDist = Math.hypot(shot.vx * dt, shot.vy * dt);
        const subSteps = Math.max(1, Math.ceil(totalDist / 4));
        const subDt = dt / subSteps;
        const minBx = PLAY_LEFT + BUBBLE_R;
        const maxBx = PLAY_RIGHT - BUBBLE_R;

        let snapped = false;
        for (let step = 0; step < subSteps; step++) {
          shot.x += shot.vx * subDt;
          shot.y += shot.vy * subDt;

          // Left/Right Wall Bounce
          if (shot.x < minBx) {
            shot.x = minBx + (minBx - shot.x);
            shot.vx = Math.abs(shot.vx);
            shot.bounces += 1;
            playSfx('bounce');
            spawnSparks(PLAY_LEFT + 2, shot.y, '#38bdf8', '#e0f2fe', 5);
            emitKoiBurst(s.koiParticles, PLAY_LEFT + 6, shot.y, '#38bdf8', {
              kind: 'starGlint',
              count: 6,
              speed: 95,
              ringRadius: 14,
              gravity: 60,
            });
          } else if (shot.x > maxBx) {
            shot.x = maxBx - (shot.x - maxBx);
            shot.vx = -Math.abs(shot.vx);
            shot.bounces += 1;
            playSfx('bounce');
            spawnSparks(PLAY_RIGHT - 2, shot.y, '#38bdf8', '#e0f2fe', 5);
            emitKoiBurst(s.koiParticles, PLAY_RIGHT - 6, shot.y, '#38bdf8', {
              kind: 'starGlint',
              count: 6,
              speed: 95,
              ringRadius: 14,
              gravity: 60,
            });
          }

          // Top Ceiling Hit
          if (shot.y <= s.targetCeilingY + BUBBLE_R) {
            shot.y = s.targetCeilingY + BUBBLE_R;
            snapProjectileToGrid(s, shot);
            snapped = true;
            break;
          }

          // Grid Bubble Collision
          let hitBubble = false;
          for (let r = 0; r < MAX_GRID_ROWS && !hitBubble; r++) {
            const cols = colsForRow(r, s.parityOffset);
            for (let c = 0; c < cols; c++) {
              if (s.grid[r][c] === null) continue;
              const center = getCellCenter(r, c, s.parityOffset, s.targetCeilingY);
              const dx = shot.x - center.x;
              const dy = shot.y - center.y;
              if (dx * dx + dy * dy <= COLLIDE_DIST * COLLIDE_DIST) {
                hitBubble = true;
                break;
              }
            }
          }

          if (hitBubble) {
            snapProjectileToGrid(s, shot);
            snapped = true;
            break;
          }
        }

        if (!snapped && s.shot) {
          s.shotPathTrailAccum += dt;
          if (s.shotPathTrailAccum >= 1 / 60) {
            s.shotPathTrailAccum %= 1 / 60;
            s.shot.trail.push({ x: s.shot.x, y: s.shot.y });
            if (s.shot.trail.length > 9) s.shot.trail.shift();
          }
          // Delicate bubble / starGlint koi-density trail while flying!
          s.shotTrailAccum += dt;
          if (s.shotTrailAccum >= 0.018) {
            s.shotTrailAccum = 0;
            const shotMeta = BUBBLE_COLORS[s.shot.color];
            const useBubble = Math.random() < 0.55;
            emitKoiTrail(
              s.koiParticles,
              s.shot.x,
              s.shot.y,
              useBubble ? shotMeta.light : shotMeta.base,
              useBubble ? 'bubble' : 'starGlint',
              useBubble ? 3.8 : 3.4
            );
          }
        }
      }
    };

    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;

      const s = stateRef.current;
      const theme = s.mode === 'stages' ? STAGES[s.stageIndex] : ENDLESS_META;
      const tSec = now * 0.001;

      const reducedMotion = isPixelcoreReducedMotion();

      ctx.save();
      try {
      if (s.shakeTime > 0 && !reducedMotion) {
        const sx = (Math.random() - 0.5) * 2 * s.shakeMag;
        const sy = (Math.random() - 0.5) * 2 * s.shakeMag;
        ctx.translate(Math.round(sx), Math.round(sy));
      }

      // 1. Starlight Night Gradient Background
      const bgGrad = getCachedBubbleGrad(
        ctx,
        `${theme.bgTop}|${theme.bgMid}|${theme.bgBot}`,
        () => {
          const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
          g.addColorStop(0, theme.bgTop);
          g.addColorStop(0.55, theme.bgMid);
          g.addColorStop(1, theme.bgBot);
          return g;
        }
      );
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle starlight grid & twinkling stars inside playfield
      for (let i = 0; i < s.stars.length; i++) {
        const st = s.stars[i];
        const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * st.speed + st.phase));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = st.color;
        ctx.fillRect(Math.round(st.x), Math.round(st.y), st.size, st.size);
      }
      ctx.globalAlpha = 1;

      // Faint decorative vertical guide stripes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      for (let x = PLAY_LEFT + 40; x < PLAY_RIGHT; x += 80) {
        ctx.fillRect(x, BASE_CEILING_Y, 2, DANGER_Y - BASE_CEILING_Y);
      }

      // 2. Ornate Brass & Wood Left/Right Playfield Pillars (20px each)
      const drawWallPillar = (wx: number) => {
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(wx, 0, 20, CANVAS_H);
        ctx.fillStyle = '#312e81';
        ctx.fillRect(wx + 2, 0, 16, CANVAS_H);
        ctx.fillStyle = '#4338ca';
        ctx.fillRect(wx + 4, 0, 4, CANVAS_H);
        // Repeating pixel brass trim blocks
        for (let y = 14; y < CANVAS_H; y += 36) {
          ctx.fillStyle = '#b45309';
          ctx.fillRect(wx + 2, y, 16, 8);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(wx + 4, y + 2, 12, 3);
        }
        // Inner reflective crystal edge
        const innerEdge = wx === 0 ? 18 : PLAY_RIGHT;
        ctx.fillStyle = theme.accent;
        ctx.fillRect(innerEdge, 0, 2, CANVAS_H);
      };
      drawWallPillar(0);
      drawWallPillar(PLAY_RIGHT);

      // 3. Top Mechanical Starlight Ceiling Press
      const ceilH = Math.max(BASE_CEILING_Y, Math.round(s.ceilingY));
      ctx.fillStyle = '#171230';
      ctx.fillRect(PLAY_LEFT, 0, PLAY_RIGHT - PLAY_LEFT, ceilH);
      // Piston struts when lowered
      if (ceilH > BASE_CEILING_Y + 4) {
        for (let sx = PLAY_LEFT + 44; sx < PLAY_RIGHT - 20; sx += 96) {
          ctx.fillStyle = '#475569';
          ctx.fillRect(sx, 0, 12, ceilH - 10);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(sx + 2, 0, 4, ceilH - 10);
        }
      }
      // Brass ceiling beam
      const beamY = ceilH - 14;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(PLAY_LEFT, beamY, PLAY_RIGHT - PLAY_LEFT, 14);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(PLAY_LEFT, beamY + 2, PLAY_RIGHT - PLAY_LEFT, 10);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(PLAY_LEFT, beamY + 3, PLAY_RIGHT - PLAY_LEFT, 3);
      // Warning crystal pips showing shots left before ceiling press
      const leftShots = Math.max(0, s.shotsPerDrop - s.shotsSinceClear);
      const pipStartX = CANNON_X - ((s.shotsPerDrop - 1) * 14) / 2;
      for (let i = 0; i < s.shotsPerDrop; i++) {
        const px = Math.round(pipStartX + i * 14);
        const py = beamY + 7;
        const active = i < leftShots;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(px - 4, py - 3, 8, 6);
        ctx.fillStyle = active
          ? leftShots === 1
            ? '#fb7185'
            : '#38bdf8'
          : '#334155';
        ctx.fillRect(px - 3, py - 2, 6, 4);
      }

      // 4. Danger Line (dashed pulsing magenta/amber threshold)
      const isDangerClose = (() => {
        for (let r = 0; r < MAX_GRID_ROWS; r++) {
          const cols = colsForRow(r, s.parityOffset);
          for (let c = 0; c < cols; c++) {
            if (s.grid[r][c] === null) continue;
            const pos = getCellCenter(r, c, s.parityOffset, s.ceilingY);
            if (pos.y + BUBBLE_R >= DANGER_Y - ROW_H * 1.4) return true;
          }
        }
        return false;
      })();

      const dangerPulse = isDangerClose ? 0.55 + 0.45 * Math.sin(tSec * 9) : 0;
      for (let x = PLAY_LEFT + 4; x < PLAY_RIGHT - 4; x += 16) {
        ctx.fillStyle = isDangerClose
          ? `rgba(251, 113, 133, ${(0.45 + 0.5 * dangerPulse).toFixed(2)})`
          : 'rgba(248, 113, 113, 0.34)';
        ctx.fillRect(x, DANGER_Y, 9, 2);
      }

      // 5. Dotted Wall-Bounce Aim Preview Trajectory
      if (s.phase === 'playing' && s.shot === null) {
        const preview = computeAimPreview(s);
        const curMeta = BUBBLE_COLORS[s.currentColor];
        const dashPhase = (tSec * 12) % 3;

        for (let i = 1; i < preview.points.length; i++) {
          const pt = preview.points[i];
          const fade = clamp(1 - (i / preview.points.length) * 0.55, 0.28, 1);
          const isPulseDot = Math.floor((i - dashPhase + 30) % 3) === 0;
          const sz = isPulseDot ? 5 : 3;
          ctx.globalAlpha = fade;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(Math.round(pt.x - sz / 2) - 1, Math.round(pt.y - sz / 2) - 1, sz + 2, sz + 2);
          ctx.fillStyle = isPulseDot ? '#ffffff' : curMeta.light;
          ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
        }
        ctx.globalAlpha = 1;

        // Crisp target reticle at landing end point
        ctx.strokeStyle = curMeta.light;
        ctx.lineWidth = 2;
        ctx.setLineDash(DASH_4_4);
        ctx.beginPath();
        ctx.arc(Math.round(preview.endX), Math.round(preview.endY), BUBBLE_R - 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash(DASH_EMPTY);
      }

      // 6. Grid Bubbles
      const imminentShake =
        !reducedMotion && leftShots === 1 && s.phase === 'playing'
          ? Math.sin(tSec * 28) * 1.2
          : 0;

      for (let r = 0; r < MAX_GRID_ROWS; r++) {
        const cols = colsForRow(r, s.parityOffset);
        for (let c = 0; c < cols; c++) {
          const colId = s.grid[r][c];
          if (colId === null) continue;
          const pos = getCellCenter(r, c, s.parityOffset, s.ceilingY);
          const nearDanger = pos.y + BUBBLE_R >= DANGER_Y - ROW_H * 1.4 ? dangerPulse : 0;
          drawPixelBubble(ctx, pos.x + imminentShake, pos.y, colId, BUBBLE_R, 1, nearDanger);
        }
      }

      // 7. Falling Cascade Bubbles
      for (let i = 0; i < s.falling.length; i++) {
        const fb = s.falling[i];
        drawPixelBubble(ctx, fb.x, fb.y, fb.color, BUBBLE_R, 0.94, 0);
      }

      // 8. Active Shot Projectile + Pixel Trail
      if (s.shot) {
        const shot = s.shot;
        const meta = BUBBLE_COLORS[shot.color];
        for (let i = 0; i < shot.trail.length; i++) {
          const tr = shot.trail[i];
          const ratio = (i + 1) / (shot.trail.length + 1);
          ctx.globalAlpha = ratio * 0.55;
          ctx.fillStyle = meta.light;
          const sz = Math.max(4, Math.round(12 * ratio));
          ctx.fillRect(Math.round(tr.x - sz / 2), Math.round(tr.y - sz / 2), sz, sz);
        }
        ctx.globalAlpha = 1;
        drawPixelBubble(ctx, shot.x, shot.y, shot.color, BUBBLE_R, 1, 0);
      }

      // 9. Cannon Deck Floor Strip
      ctx.fillStyle = '#0c0a20';
      ctx.fillRect(PLAY_LEFT, DANGER_Y + 2, PLAY_RIGHT - PLAY_LEFT, CANVAS_H - (DANGER_Y + 2));
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(PLAY_LEFT, DANGER_Y + 2, PLAY_RIGHT - PLAY_LEFT, 4);

      // 10. Player Furry Mascot Cameo standing beside Cannon (cheers on combos/cascades!)
      const walkPhase = s.mascotCheer > 0 ? Math.floor(now / 120) % 4 : 0;
      const cheerJump = s.mascotCheer > 0 ? Math.abs(Math.sin(tSec * 18)) * 9 : 0;
      const mascotFootX = Math.round(CANNON_X + 91);
      const mascotFootY = Math.round(CANNON_Y + 46 - cheerJump);
      const drewNb3Mascot =
        character.mode !== 'imageSprite' &&
        (s.mascotCheer > 0
          ? drawNb3ActionPose(ctx, resolvePlayerNb3ActionId(character), 'cheer_joy', mascotFootX, mascotFootY, {
              facing: 'left',
              scale: 1.25,
              drawShadow: false,
              characterConfig: character,
            })
          : drawNb3Sprite(ctx, resolvePlayerNb3SpriteId(character), mascotFootX, mascotFootY, {
              facing: 'left',
              moving: false,
              timeMs: now,
              scale: 1.25,
              drawShadow: false,
              entityKey: 'bubble_shooter_mascot',
              characterConfig: character,
            }));
      if (!drewNb3Mascot) {
        const sprite = getCharacterSpriteCanvas(character, walkPhase, false);
        if (sprite.width > 0 && sprite.height > 0) {
          ctx.drawImage(
            sprite,
            Math.round(CANNON_X + 68),
            Math.round(CANNON_Y - 12 - cheerJump),
            46,
            62
          );
        }
      }
      if (s.mascotCheer > 0.25) {
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('NICE!', CANNON_X + 91, Math.round(CANNON_Y - 16 - cheerJump));
      }

      // 11. Rotating Brass & Wood Pixel Cannon + Current/Next Bubbles
      drawBrassCannon(
        ctx,
        s.aimAngle,
        s.recoil,
        s.currentColor,
        s.nextColor,
        s.swapAnim,
        s.shot !== null
      );

      // 12. Pop Rings
      for (let i = 0; i < s.rings.length; i++) {
        const ring = s.rings[i];
        ctx.globalAlpha = clamp(ring.life / ring.maxLife, 0, 1);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(Math.round(ring.x), Math.round(ring.y), Math.round(ring.r), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 13. Pixelfx Kinetic VFX (critImpact / magicNova)
      for (let i = 0; i < s.vfx.length; i++) {
        drawPixelfxEffect(ctx, s.vfx[i], now);
      }

      // 14. Pixel Sparks & Koi-Density Micro-Pixel Particles
      for (let i = 0; i < s.sparks.length; i++) {
        const sp = s.sparks[i];
        ctx.globalAlpha = clamp(sp.life / sp.maxLife, 0, 1);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(Math.round(sp.x) - 1, Math.round(sp.y) - 1, sp.size + 2, sp.size + 2);
        ctx.fillStyle = sp.color;
        ctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
      }
      ctx.globalAlpha = 1;
      renderKoiParticles(ctx, s.koiParticles, now);

      // 15. Floating Score & Cascade Callouts
      for (let i = 0; i < s.labels.length; i++) {
        const lb = s.labels[i];
        ctx.globalAlpha = clamp(lb.life / lb.maxLife, 0, 1);
        ctx.font = `900 ${Math.max(10, Math.round(13 * lb.scale))}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(lb.text, Math.round(lb.x) + 1.5, Math.round(lb.y) + 1.5);
        ctx.fillStyle = lb.color;
        ctx.fillText(lb.text, Math.round(lb.x), Math.round(lb.y));
      }
      ctx.globalAlpha = 1;
      } finally {
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || occludedRef.current) return;
      inTick = true;
      try {
        const s = stateRef.current;
        if (s.phase === 'paused') {
          lastTime = now;
          if (pausedFrameDrawn) return;
          pausedFrameDrawn = true;
          render(now);
          return;
        }

        pausedFrameDrawn = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        update(dt);
        render(now);
        if (
          !disposed &&
          !document.hidden &&
          !occludedRef.current &&
          stateRef.current.phase !== 'paused' &&
          rafId === 0
        ) {
          rafId = window.requestAnimationFrame(tick);
        }
      } finally {
        inTick = false;
      }
    };

    const startLoop = () => {
      if (disposed || inTick || document.hidden || occludedRef.current) return;
      if (stateRef.current.phase === 'paused') {
        pausedFrameDrawn = false;
      }
      if (rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    wakeLoopRef.current = startLoop;
    stopLoopRef.current = stopLoop;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        occludedRef.current = isElementOccludedByBlockingDialog(modalRef.current);
        if (!occludedRef.current) {
          startLoop();
        }
      }
    };

    const handleResize = () => {
      pausedFrameDrawn = false;
      startLoop();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('resize', handleResize);
    occludedRef.current = isElementOccludedByBlockingDialog(modalRef.current);
    if (!document.hidden && !occludedRef.current) {
      startLoop();
    }

    return () => {
      disposed = true;
      wakeLoopRef.current = null;
      stopLoopRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', handleResize);
      stopLoop();
    };
  }, [character, grantCoins, open, persistProgress, playSfx, spawnLabel, spawnSparks, spawnVfx, syncHud]);

  if (!open) return null;

  const activeStage = STAGES[hud.stageIndex] ?? STAGES[0];
  const curBubbleMeta = BUBBLE_COLORS[hud.currentColor];
  const nextBubbleMeta = BUBBLE_COLORS[hud.nextColor];
  const unlockedMaxStage = Math.min(STAGES.length, Math.max(1, best.maxStage));
  const honorGrade = getBubbleHonorGrade(hud.score);

  return (
    <div
      data-px-theme="arcade"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞星光泡泡龙"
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
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="px-modal max-h-[96dvh] w-full max-w-4xl text-slate-100 h-[min(94dvh,720px)] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Top Header Bar */}
        <div className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-3.5 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="bubble" size={24} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8" />
            <h2 className="truncate whitespace-nowrap text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              福瑞星光泡泡龙
            </h2>
            <span className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap text-[10px] sm:inline-flex">
              <PixelUiIcon name={hud.mode === 'endless' ? ENDLESS_META.icon : activeStage.icon} size={11} />
              <span>
                {hud.mode === 'endless'
                  ? `无尽波次 #${hud.endlessWave}`
                  : `Stage ${activeStage.number}/4`}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="px-plate hidden shrink-0 whitespace-nowrap py-1 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={14} />
              <span>{walletCoins}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                swapBubbles();
              }}
              disabled={hud.phase !== 'playing'}
              className="px-btn hidden shrink-0 whitespace-nowrap disabled:opacity-40 sm:inline-flex"
              title="交换当前球与下颗球 (Space / 右键)"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>换球</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                togglePause();
              }}
              disabled={hud.phase !== 'playing' && hud.phase !== 'paused'}
              className={`px-btn shrink-0 whitespace-nowrap px-2 py-1 text-[11px] max-sm:w-[28px] max-sm:px-0 disabled:opacity-40 ${
                hud.phase === 'paused' ? 'px-btn-accent' : ''
              }`}
              title="暂停 / 继续 (P)"
              aria-label={hud.phase === 'paused' ? '继续游戏 (P)' : '暂停游戏 (P)'}
            >
              {hud.phase === 'paused' ? (
                <Play className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Pause className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {hud.phase === 'paused' ? '继续' : '暂停'}
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
              </span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                if (hud.mode === 'endless') startEndlessRun();
                else startStageRun(hud.stageIndex);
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
                e.currentTarget.blur();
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

        {(coinSaveFailed || bestSaveFailed) && (
          <div
            role="alert"
            className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-rose-950/90 px-3 py-1 text-[11px] font-bold text-rose-100"
          >
            <span>
              {coinSaveFailed && bestSaveFailed
                ? '⚠ 浏览器存储空间不足，本局最高纪录与部分蜜罐币奖励暂未写入本地存档'
                : coinSaveFailed
                  ? '⚠ 浏览器存档写入失败，本局部分蜜罐币奖励暂未入账，请检查存储空间'
                  : '⚠ 浏览器存储空间不足，本次最高纪录与关卡进度未能写入本地存档'}
            </span>
            <button
              type="button"
              onClick={() => {
                setCoinSaveFailed(false);
                setBestSaveFailed(false);
              }}
              aria-label="关闭存储提示"
              className="shrink-0 text-rose-200 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main Body: 480x520 Canvas + Compact Right HUD */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2 sm:flex-row [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:p-1.5">
          {/* Playfield Canvas Container */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-1.5">
            <div className="px-arcade-stage relative min-h-0 w-full">
              <div
                className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#09071a] shadow-[4px_4px_0_0_#070412]"
                style={{ '--px-aspect': String(CANVAS_W / CANVAS_H) } as CSSProperties}
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onPointerMove={(e) => {
                    if (e.pointerType === 'mouse' || activePointerIdRef.current === e.pointerId) {
                      updateAimFromClientPoint(e.clientX, e.clientY);
                    }
                  }}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse') {
                      if (e.button !== 0) return;
                      updateAimFromClientPoint(e.clientX, e.clientY);
                      if (stateRef.current.phase === 'playing') {
                        fireBubble();
                      }
                      return;
                    }
                    if (activePointerIdRef.current !== null) return;
                    activePointerIdRef.current = e.pointerId;
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // Ignore capture failures on unsupported/synthetic pointers
                    }
                    updateAimFromClientPoint(e.clientX, e.clientY);
                  }}
                  onPointerUp={(e) => {
                    if (activePointerIdRef.current !== e.pointerId) return;
                    activePointerIdRef.current = null;
                    try {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    } catch {
                      // Ignore capture release errors
                    }
                    updateAimFromClientPoint(e.clientX, e.clientY);
                    if (stateRef.current.phase === 'playing') {
                      fireBubble();
                    }
                  }}
                  onPointerCancel={(e) => {
                    if (activePointerIdRef.current === e.pointerId) {
                      activePointerIdRef.current = null;
                    }
                  }}
                  onLostPointerCapture={(e) => {
                    if (activePointerIdRef.current === e.pointerId) {
                      activePointerIdRef.current = null;
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    swapBubbles();
                  }}
                  className="block h-full w-full cursor-crosshair select-none touch-none"
                />
              </div>

              {/* Ready / Stage Select Overlay */}
              {hud.phase === 'ready' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2.5 text-center sm:p-4 [@media(max-height:480px)]:!p-2">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <PixelArcadeCartridgeIcon id="bubble" size={32} className="mb-1 sm:mb-1.5 [@media(max-height:480px)]:!hidden" />
                  <div className="px-plate mb-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] text-pink-200 sm:px-3 sm:text-[11px] [@media(max-height:480px)]:!mb-0.5 [@media(max-height:480px)]:!py-0">
                    <Sparkles className="h-3.5 w-3.5" />
                    <PixelUiIcon name="paw" size={12} />
                    <span>{character.nickname} · 星光泡泡炮已就位</span>
                  </div>
                  <h3 className="text-lg font-black tracking-wide text-white sm:text-3xl [@media(max-height:480px)]:!text-base [@media(max-height:480px)]:!leading-tight">
                    福瑞星光泡泡龙
                  </h3>
                  <p className="mt-1 max-w-sm text-[11px] text-slate-300 sm:mt-1.5 sm:text-xs [@media(max-height:480px)]:!mt-0.5 [@media(max-height:480px)]:!text-[10px] [@media(max-height:480px)]:!leading-snug">
                    经典六边形墙面反弹瞄准 · 同色三消引爆星芒 · 切断悬空泡泡触发{' '}
                    <strong className="text-amber-300">+150/球 连锁坠落!</strong>
                  </p>

                  {/* 4 Stage Quick Selector */}
                  <div className="mt-2 grid w-full max-w-xs grid-cols-2 gap-1 sm:mt-3.5 sm:gap-1.5 [@media(max-height:480px)]:!mt-1.5 [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)_and_(min-width:640px)]:!max-w-md [@media(max-height:480px)_and_(min-width:640px)]:!grid-cols-4">
                    {STAGES.map((st) => {
                      const unlocked = st.number <= unlockedMaxStage || st.number === 1;
                      return (
                        <button
                          key={st.number}
                          type="button"
                          disabled={!unlocked}
                          title={unlocked ? st.subtitle : '通关前一关后解锁'}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!unlocked) return;
                            startStageRun(st.index);
                          }}
                          className={`border-2 border-[var(--px-ink)] px-2 py-1 text-left transition sm:px-2.5 sm:py-1.5 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-1 ${
                            unlocked
                              ? 'bg-[#2a1444] text-pink-100 hover:brightness-115'
                              : 'cursor-not-allowed bg-[#151030] text-slate-400 opacity-50'
                          }`}
                        >
                          <div className="flex items-center gap-1 text-[11px] font-black">
                            <PixelUiIcon name={st.icon} size={12} />
                            <span>
                              {st.number}. {st.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-300 [@media(max-height:480px)]:!hidden">{st.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex flex-wrap justify-center gap-1.5 sm:mt-3.5 sm:gap-2 [@media(max-height:480px)]:!mt-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startStageRun(0);
                      }}
                      className="px-btn px-btn-accent px-5 py-2 text-xs [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:!px-3.5 [@media(max-height:480px)]:!py-1"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>开始闯关 (Stage 1)</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startEndlessRun();
                      }}
                      className="px-btn px-4 py-2 text-xs [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:!px-3.5 [@media(max-height:480px)]:!py-1"
                    >
                      <InfinityIcon className="h-4 w-4" />
                      <span>无尽模式</span>
                    </button>
                  </div>

                  <p className="mt-1.5 text-[10px] text-slate-400 sm:mt-2.5 [@media(max-height:480px)]:!hidden">
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      鼠标瞄准点击 / A·D 微调 + W·Enter 发射 · Space / 右键 换球
                    </span>
                    <span className="md:hidden [@media(pointer:coarse)]:inline">
                      按住拖动瞄准 · 松手发射 · 点击换球按钮切换
                    </span>
                  </p>
                  </div>
                </div>
              )}

              {/* Pause Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#09061a]/90 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full flex-col items-center">
                  <div className="px-card w-full max-w-[300px] bg-[#0e0a24]/96 px-4 py-5 text-center">
                    <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#1c2044] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-pink-200" />
                    </div>
                    <h3 className="text-lg font-black tracking-wide text-white">游戏已暂停</h3>
                    <p className="mt-1 hidden font-mono text-[10px] font-bold text-slate-300 md:block [@media(pointer:coarse)]:hidden">
                      [P] 继续 · [R] 重开
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      得分 {hud.score.toLocaleString()} · 剩余泡泡 {hud.remainingBubbles}
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePause();
                        }}
                        className="px-btn px-btn-accent px-4 py-1.5 text-xs"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>
                          继续游戏
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (hud.mode === 'endless') startEndlessRun();
                          else startStageRun(hud.stageIndex);
                        }}
                        className="px-btn px-3.5 py-1.5 text-xs"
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

              {/* Stage Clear Overlay (Stages 1..3) */}
              {hud.phase === 'stageClear' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#140b2d]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-1.5 flex h-12 w-12 items-center justify-center border-2 border-[#1c1018] bg-[#2a154d] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <PixelUiIcon name="sparkle" size={28} />
                  </div>
                  <h3 className="mt-1 text-2xl font-black text-amber-200">
                    Stage {activeStage.number} 通关！
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    {activeStage.name} 清空成功 · 当前总分{' '}
                    <strong className="text-white">{hud.score.toLocaleString()}</strong>
                  </p>
                  <div className="px-plate mt-2 inline-flex items-center gap-1 px-3 py-1 text-xs text-amber-200">
                    <PixelUiIcon name="honey" size={14} />
                    <span>通关赏金 +{hud.lastRewardCoins} 蜜罐币！</span>
                  </div>
                  <div className="mt-4 flex gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        advanceNextStage();
                      }}
                      className="px-btn px-btn-accent px-5 py-2 text-xs"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <PixelUiIcon
                        name={STAGES[Math.min(STAGES.length - 1, hud.stageIndex + 1)].icon}
                        size={13}
                      />
                      <span>
                        下一关：{STAGES[Math.min(STAGES.length - 1, hud.stageIndex + 1)].name}
                      </span>
                    </button>
                  </div>
                  </div>
                </div>
              )}

              {/* All 4 Stages Victory Overlay */}
              {hud.phase === 'victory' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#180a2e]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-1 flex items-center justify-center gap-2">
                    <PixelUiIcon name="sparkle" size={20} />
                    <div className="flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#36200b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <PixelUiIcon name="crown" size={26} />
                    </div>
                    <PixelUiIcon name="sparkle" size={20} />
                  </div>
                  <h3 className="mt-1 text-2xl font-black text-amber-200">
                    彩虹泡泡城堡大捷！
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                    <div
                      className={`inline-flex items-center gap-1.5 border-2 px-2 py-0.5 shadow-[inset_1px_1px_0_rgba(255,255,255,0.22),2px_2px_0_#070412] ${honorGrade.badgeClass}`}
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center border-2 font-mono text-xs font-black leading-none ${honorGrade.letterClass}`}
                      >
                        {honorGrade.grade}
                      </span>
                      <span className="text-[11px] font-black tracking-wide">
                        RANK {honorGrade.grade} · {honorGrade.title}
                      </span>
                    </div>
                    {hud.isNewRecord && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-2 py-0.5 text-[11px] font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-300">
                    4大关卡全数通关 · 总分{' '}
                    <strong className="text-white">{hud.score.toLocaleString()}</strong> · 坠落连锁{' '}
                    <strong className="text-cyan-300">{hud.droppedTotal}球</strong>
                  </p>
                  <div className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 px-3 py-1 text-xs text-amber-200">
                    <PixelUiIcon name="honey" size={14} />
                    <span>城堡大奖 +{hud.lastRewardCoins} 蜜罐币（本局累计 +{hud.sessionCoins}</span>
                    <PixelUiIcon name="honey" size={12} />
                    <span>）</span>
                  </div>
                  <div className="mt-3.5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        advanceNextStage();
                      }}
                      className="px-btn px-btn-accent px-5 py-2 text-xs"
                    >
                      <InfinityIcon className="h-4 w-4" />
                      <span>继续挑战无尽模式</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startStageRun(0);
                      }}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        重玩 Stage 1
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                      </span>
                    </button>
                  </div>
                  </div>
                </div>
              )}

              {/* Game Over Overlay */}
              {hud.phase === 'gameover' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#1c0918]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-1 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#3a1220] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <PixelUiIcon name={hud.isNewRecord ? 'trophy' : 'skull'} size={26} />
                  </div>
                  <h3 className="mt-1 text-2xl font-black text-rose-200">泡泡压过警戒线！</h3>
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                    <div
                      className={`inline-flex items-center gap-1.5 border-2 px-2 py-0.5 shadow-[inset_1px_1px_0_rgba(255,255,255,0.22),2px_2px_0_#070412] ${honorGrade.badgeClass}`}
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center border-2 font-mono text-xs font-black leading-none ${honorGrade.letterClass}`}
                      >
                        {honorGrade.grade}
                      </span>
                      <span className="text-[11px] font-black tracking-wide">
                        RANK {honorGrade.grade} · {honorGrade.title}
                      </span>
                    </div>
                    {hud.isNewRecord && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-2 py-0.5 text-[11px] font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-300">
                    最终得分 <strong className="text-white">{hud.score.toLocaleString()}</strong> ·
                    最高连击 <strong className="text-pink-300">{hud.maxCombo}x</strong> · 连锁坠落{' '}
                    <strong className="text-amber-300">{hud.droppedTotal}球</strong>
                  </p>
                  {hud.sessionCoins > 0 && (
                    <div className="px-plate mt-2 inline-flex items-center gap-1 px-3 py-1 text-xs text-amber-200">
                      <PixelUiIcon name="honey" size={14} />
                      <span>本局共收获 +{hud.sessionCoins} 蜜罐币！</span>
                    </div>
                  )}
                  <div className="mt-3.5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (hud.mode === 'endless') startEndlessRun();
                        else startStageRun(hud.stageIndex);
                      }}
                      className="px-btn px-btn-accent px-5 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        再来一局
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClose();
                      }}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      <span>返回游艺厅</span>
                    </button>
                  </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Compact Arcade HUD Panel */}
          <div className="flex min-h-0 w-full shrink-0 flex-col gap-1.5 overflow-y-auto pr-0.5 max-sm:max-h-[34%] sm:w-[228px] md:w-[256px] [@media(max-height:480px)_and_(min-width:520px)]:!max-h-none [@media(max-height:480px)_and_(min-width:520px)]:w-[184px] [@media(max-height:480px)_and_(min-width:520px)]:gap-1">
            {/* Score & Record Card */}
            <div className="px-card p-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--px-muted)]">当前得分</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                  <Trophy className="h-3 w-3" />
                  最高 {best.bestScore.toLocaleString()}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between">
                <span className="font-mono text-xl font-black leading-tight tracking-tight text-white">
                  {hud.score.toLocaleString()}
                </span>
                <span className="text-[11px] font-bold text-pink-300">连击 {hud.combo}x</span>
              </div>

              <div className="mt-1.5 grid grid-cols-2 gap-1 border-t-2 border-[var(--px-ink)] pt-1.5 text-[10px]">
                <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-0.5">
                  <div className="text-[var(--px-muted)]">剩余泡泡</div>
                  <div className="font-mono text-xs font-black text-cyan-200">
                    {hud.remainingBubbles}
                  </div>
                </div>
                <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-0.5">
                  <div className="text-[var(--px-muted)]">连锁坠落</div>
                  <div className="font-mono text-xs font-black text-amber-300">
                    {hud.droppedTotal} 球
                  </div>
                </div>
              </div>
            </div>

            {/* Current / Next Bubble & Ceiling Press Countdown */}
            <div className="px-card p-2">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="compass" size={12} />
                  <span>炮膛装填</span>
                </span>
                <button
                  type="button"
                  disabled={hud.phase !== 'playing'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    swapBubbles();
                  }}
                  className="px-btn min-h-[36px] px-3 py-1 text-[11px] disabled:opacity-40 [@media(max-height:480px)]:!min-h-[26px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>
                    换球
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (Space)</span>
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex items-center gap-1.5 border-2 border-pink-400/70 bg-[var(--px-bg-2)] px-1.5 py-1">
                  <span
                    className="px-keep-circle flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-slate-950"
                    style={{ backgroundColor: curBubbleMeta.base }}
                  >
                    <PixelUiIcon name={curBubbleMeta.icon} size={12} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] leading-tight text-[var(--px-muted)]">当前球</div>
                    <div className="truncate text-[10px] font-black leading-tight text-white">
                      {curBubbleMeta.name}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-1">
                  <span
                    className="px-keep-circle flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-slate-950"
                    style={{ backgroundColor: nextBubbleMeta.base }}
                  >
                    <PixelUiIcon name={nextBubbleMeta.icon} size={12} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] leading-tight text-[var(--px-muted)]">下颗球</div>
                    <div className="truncate text-[10px] font-bold leading-tight text-slate-200">
                      {nextBubbleMeta.name}
                    </div>
                  </div>
                </div>
              </div>

              {/* Ceiling Press Meter */}
              <div className="mt-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1 text-[var(--px-muted)]">
                    <PixelUiIcon name="warning" size={11} />
                    <span>{hud.mode === 'endless' ? '新行下压倒计时' : '天花板下压倒计时'}</span>
                  </span>
                  <span
                    className={
                      hud.shotsUntilDrop <= 1 ? 'text-rose-400' : 'text-cyan-300'
                    }
                  >
                    还剩 {hud.shotsUntilDrop} 发
                  </span>
                </div>
                <div className="mt-0.5 flex gap-1">
                  {Array.from({ length: hud.shotsPerDrop }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 flex-1 border border-[var(--px-ink)] transition-all ${
                        idx < hud.shotsUntilDrop
                          ? hud.shotsUntilDrop <= 1
                            ? 'bg-rose-400'
                            : 'bg-cyan-400'
                          : 'bg-[var(--px-badge-bg)]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* 6 Starlight Bubble Colors Legend */}
            <div className="px-card p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-slate-300">
                <PixelUiIcon name="sparkle" size={11} />
                <span>星光泡泡图鉴（悬空坠落 +150/球）</span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[10px] font-bold">
                {BUBBLE_COLORS.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-1 border border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-0.5"
                  >
                    <span
                      className="px-keep-circle h-2.5 w-2.5 shrink-0 rounded-full border border-slate-950"
                      style={{ backgroundColor: c.base }}
                    />
                    <span className="truncate text-slate-200">{c.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 4 Progressive Stages + Endless Roadmap */}
            <div className="px-card p-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="map" size={12} />
                  <span>关卡路线图</span>
                </span>
                <span className="text-[10px] text-amber-300">最高 Stage {best.maxStage}</span>
              </div>
              <div className="space-y-0.5">
                {STAGES.map((st) => {
                  const isCurrent = hud.mode === 'stages' && hud.stageIndex === st.index;
                  const unlocked = st.number <= unlockedMaxStage || st.number === 1;
                  return (
                    <button
                      key={st.number}
                      type="button"
                      disabled={!unlocked}
                      title={unlocked ? st.subtitle : '通关前一关后解锁'}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        if (!unlocked) return;
                        startStageRun(st.index);
                      }}
                      className={`flex w-full items-center justify-between border px-1.5 py-0.5 text-left text-[10px] font-bold transition ${
                        !unlocked
                          ? 'cursor-not-allowed border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-500 opacity-50'
                          : isCurrent
                            ? 'border-pink-400 bg-pink-500/25 text-white'
                            : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-300 hover:brightness-115'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <PixelUiIcon name={st.icon} size={11} />
                        <span className="truncate">
                          {st.number}. {st.name}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-amber-300">
                        <span>+{st.baseCoins}</span>
                        <PixelUiIcon name="honey" size={10} />
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    startEndlessRun();
                  }}
                  className={`flex w-full items-center justify-between border px-1.5 py-0.5 text-left text-[10px] font-bold transition ${
                    hud.mode === 'endless'
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                      : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-emerald-300/90 hover:brightness-115'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 truncate">
                    <InfinityIcon className="h-3 w-3 shrink-0" />
                    <span className="truncate">无尽模式 · 星光海</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-amber-300">
                    <span>每2500分+15</span>
                    <PixelUiIcon name="honey" size={10} />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Controls Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5 text-[11px] text-[var(--px-muted)] [@media(max-height:480px)]:!hidden">
          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
            控制：<strong className="text-slate-200">鼠标瞄准点击</strong> /{' '}
            <strong className="text-slate-200">A·D·←·→ 微调 + W·Enter 发射</strong> ·{' '}
            <strong className="text-cyan-300">Space / 右键</strong> 换球 ·{' '}
            <strong className="text-slate-200">P</strong> 暂停 ·{' '}
            <strong className="text-slate-200">Esc</strong> 关闭
          </span>
          <span className="md:hidden [@media(pointer:coarse)]:inline">
            按住拖动瞄准 · 松手发射 · 点击换球按钮切换
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300/90">
            <span>本局收益：+{hud.sessionCoins}</span>
            <PixelUiIcon name="honey" size={12} />
          </span>
        </div>
      </div>
    </div>
  );
}
