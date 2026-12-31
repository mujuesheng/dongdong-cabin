import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { StorySpeakerPortrait, resolvePlayerPortraitSpeakerId } from './PixelPortrait';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  drawPixelfxEffect,
  type PixelfxEffectEntity,
  type PixelfxKind,
} from '../lib/pixelfxKineticVfx';
import {
  emitKoiBurst,
  emitKoiElectricHit,
  emitKoiExplosion,
  emitKoiTrail,
  emitKoiVictoryShower,
  renderKoiParticles,
  spawnKoiParticle,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { useVisibilityPause } from '../lib/useVisibilityPause';

// ---------------------------------------------------------------------------
// Constants & Storage
// ---------------------------------------------------------------------------

const CANVAS_W = 680;
const CANVAS_H = 500;
const WALL_T = 12;

const BRICK_COLS = 11;
const BRICK_W = 54;
const BRICK_H = 22;
const BRICK_GAP_X = 4;
const BRICK_GAP_Y = 4;
const GRID_LEFT = Math.floor(
  (CANVAS_W - (BRICK_COLS * BRICK_W + (BRICK_COLS - 1) * BRICK_GAP_X)) / 2
); // 23
const GRID_TOP = 58;

const PADDLE_Y = 456;
const PADDLE_H = 16;
const PADDLE_BASE_W = 108;
const PADDLE_WIDE_W = 162;
const PADDLE_KEY_SPEED = 540; // px/s

const BALL_RADIUS = 6.5;
const MAX_BALLS = 6;
const MAX_LIVES = 5;
const STARTING_LIVES = 3;

const LASER_COOLDOWN_SEC = 0.24;
const LASER_SPEED = 660;
const POWERUP_FALL_SPEED = 128;

const BEST_STORAGE_KEY = 'dongdong_breakout_best_v1';

// Module-level linear gradient cache keyed per CanvasRenderingContext2D to eliminate
// hot-loop ctx.createLinearGradient allocations across bricks, capsules, and paddle.
const breakoutLinearGradCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function getCachedBreakoutLinearGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  x1: number,
  y1: number,
  stops: readonly (readonly [number, string])[]
): CanvasGradient {
  let map = breakoutLinearGradCache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    breakoutLinearGradCache.set(ctx, map);
  }
  let grad = map.get(key);
  if (!grad) {
    if (map.size > 256) map.clear();
    grad = ctx.createLinearGradient(0, 0, x1, y1);
    for (let i = 0; i < stops.length; i++) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    map.set(key, grad);
  }
  return grad;
}

const DASH_4_5: number[] = [4, 5];

const breakoutRadialGradCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function getCachedBreakoutRadialGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  r0: number,
  r1: number,
  stops: readonly (readonly [number, string])[]
): CanvasGradient {
  let map = breakoutRadialGradCache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    breakoutRadialGradCache.set(ctx, map);
  }
  let grad = map.get(key);
  if (!grad) {
    if (map.size > 128) map.clear();
    grad = ctx.createRadialGradient(0, 0, r0, 0, 0, r1);
    for (let i = 0; i < stops.length; i++) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    map.set(key, grad);
  }
  return grad;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type GamePhase = 'ready' | 'playing' | 'paused' | 'stageClear' | 'victory' | 'gameover';
type BreakoutRank = 'S' | 'A' | 'B' | 'C';
type PowerUpType = 'multi' | 'wide' | 'fire' | 'laser' | 'magnet' | 'life';
type BrickKind =
  | 'normal'
  | 'reinforced'
  | 'armored'
  | 'bumper'
  | 'prism'
  | 'tnt'
  | 'boss'
  | 'shield';

interface BreakoutBestRecord {
  bestScore: number;
  maxStage: number;
}

interface StageMeta {
  index: number; // 0..4
  number: number; // 1..5
  icon: PixelUiIconName;
  name: string;
  subtitle: string;
  baseBallSpeed: number;
  dropChance: number;
  clearCoins: number;
  bgTop: string;
  bgMid: string;
  bgBot: string;
  gridColor: string;
  accentHex: string;
  accentGlow: string;
}

interface Brick {
  id: number;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  kind: BrickKind;
  indestructible: boolean;
  color: string;
  highlight: string;
  dark: string;
  glowRgba: string;
  points: number;
  hitFlash: number;
  spawnAnim: number;
  moveVx?: number;
  minX?: number;
  maxX?: number;
}

interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  stuckToPaddle: boolean;
  stuckOffset: number;
  launchAngle: number;
  trail: Array<{ x: number; y: number }>;
  staleBounces: number;
}

interface PowerUpDrop {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  vy: number;
  pulse: number;
}

interface LaserBolt {
  x: number;
  y: number;
  vy: number;
}

interface DebrisParticle {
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

interface FloatingText {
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

interface ActiveBuffHud {
  wide: number;
  fire: number;
  laser: number;
  magnet: number;
}

interface HudSnapshot {
  phase: GamePhase;
  stageIndex: number;
  loop: number;
  score: number;
  lives: number;
  combo: number;
  maxCombo: number;
  ballCount: number;
  bricksRemaining: number;
  bossHp: number;
  bossMaxHp: number;
  buffs: ActiveBuffHud;
  lastRewardCoins: number;
  totalSessionCoins: number;
  coinSaveFailed: boolean;
  bestSaveFailed: boolean;
  isNewBest: boolean;
}

// ---------------------------------------------------------------------------
// Power-Up & Stage Definitions
// ---------------------------------------------------------------------------

interface PowerUpMeta {
  type: PowerUpType;
  icon: PixelUiIconName;
  label: string;
  shortLabel: string;
  color: string;
  light: string;
  dark: string;
  glowRgba: string;
  durationSec: number;
  weight: number;
}

const POWERUP_META: Readonly<Record<PowerUpType, PowerUpMeta>> = {
  multi: {
    type: 'multi',
    icon: 'sparkle',
    label: '三球分裂',
    shortLabel: '三球',
    color: '#38bdf8',
    light: '#bae6fd',
    dark: '#0369a1',
    glowRgba: 'rgba(56, 189, 248, 0.34)',
    durationSec: 0,
    weight: 22,
  },
  wide: {
    type: 'wide',
    icon: 'shield',
    label: '加宽滑板',
    shortLabel: '加宽',
    color: '#34d399',
    light: '#a7f3d0',
    dark: '#047857',
    glowRgba: 'rgba(52, 211, 153, 0.34)',
    durationSec: 12,
    weight: 20,
  },
  fire: {
    type: 'fire',
    icon: 'firework',
    label: '穿透火球',
    shortLabel: '火球',
    color: '#fb923c',
    light: '#fed7aa',
    dark: '#c2410c',
    glowRgba: 'rgba(251, 146, 60, 0.38)',
    durationSec: 8,
    weight: 18,
  },
  laser: {
    type: 'laser',
    icon: 'wand',
    label: '霓虹双炮',
    shortLabel: '双炮',
    color: '#e879f9',
    light: '#f5d0fe',
    dark: '#a21caf',
    glowRgba: 'rgba(232, 121, 249, 0.36)',
    durationSec: 10,
    weight: 17,
  },
  magnet: {
    type: 'magnet',
    icon: 'compass',
    label: '磁力接板',
    shortLabel: '磁力',
    color: '#22d3ee',
    light: '#cffafe',
    dark: '#0e7490',
    glowRgba: 'rgba(34, 211, 238, 0.34)',
    durationSec: 14,
    weight: 15,
  },
  life: {
    type: 'life',
    icon: 'heart',
    label: '额外生命',
    shortLabel: '+1命',
    color: '#fb7185',
    light: '#fecdd3',
    dark: '#be123c',
    glowRgba: 'rgba(251, 113, 133, 0.38)',
    durationSec: 0,
    weight: 8,
  },
};

const POWERUP_LIST: readonly PowerUpMeta[] = [
  POWERUP_META.multi,
  POWERUP_META.wide,
  POWERUP_META.fire,
  POWERUP_META.laser,
  POWERUP_META.magnet,
  POWERUP_META.life,
];

const STAGES: readonly StageMeta[] = [
  {
    index: 0,
    number: 1,
    icon: 'spring',
    name: '樱花猫爪阵',
    subtitle: '轻柔球速 · 1HP 粉嫩砖块 · 超高道具掉率',
    baseBallSpeed: 315,
    dropChance: 0.36,
    clearCoins: 20,
    bgTop: '#190d28',
    bgMid: '#131331',
    bgBot: '#0c0f22',
    gridColor: 'rgba(244, 114, 182, 0.11)',
    accentHex: '#f472b6',
    accentGlow: 'rgba(244, 114, 182, 0.25)',
  },
  {
    index: 1,
    number: 2,
    icon: 'honey',
    name: '绒花蜜罐桥',
    subtitle: '2HP 琥珀强化砖 · 蜂巢拱桥阵型',
    baseBallSpeed: 345,
    dropChance: 0.3,
    clearCoins: 30,
    bgTop: '#1f150c',
    bgMid: '#18142a',
    bgBot: '#0d0e1e',
    gridColor: 'rgba(251, 191, 36, 0.11)',
    accentHex: '#fbbf24',
    accentGlow: 'rgba(251, 191, 36, 0.25)',
  },
  {
    index: 2,
    number: 3,
    icon: 'sparkle',
    name: '赛博霓虹矩阵',
    subtitle: '3HP 装甲砖 · 不可摧毁镀铬挡板（双侧通路）',
    baseBallSpeed: 375,
    dropChance: 0.27,
    clearCoins: 45,
    bgTop: '#081b2e',
    bgMid: '#101534',
    bgBot: '#090d1f',
    gridColor: 'rgba(56, 189, 248, 0.12)',
    accentHex: '#38bdf8',
    accentGlow: 'rgba(56, 189, 248, 0.26)',
  },
  {
    index: 3,
    number: 4,
    icon: 'fortune',
    name: '晶辉星穹堡垒',
    subtitle: '移动棱镜核心砖 · TNT 3×3 连锁爆破',
    baseBallSpeed: 405,
    dropChance: 0.26,
    clearCoins: 60,
    bgTop: '#1b0d38',
    bgMid: '#121336',
    bgBot: '#0a0b1d',
    gridColor: 'rgba(192, 132, 252, 0.13)',
    accentHex: '#c084fc',
    accentGlow: 'rgba(192, 132, 252, 0.28)',
  },
  {
    index: 4,
    number: 5,
    icon: 'crown',
    name: '暗影机甲首领墙',
    subtitle: '横向巡航机甲首领 · 周期召唤能量护盾砖',
    baseBallSpeed: 425,
    dropChance: 0.28,
    clearCoins: 80,
    bgTop: '#290b24',
    bgMid: '#160d2d',
    bgBot: '#0b0a1c',
    gridColor: 'rgba(244, 63, 94, 0.13)',
    accentHex: '#fb7185',
    accentGlow: 'rgba(244, 63, 94, 0.28)',
  },
];

// ---------------------------------------------------------------------------
// Helper Functions
// ---------------------------------------------------------------------------

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function computeBreakoutRank(
  score: number,
  stageIndex: number,
  loop: number,
  phase: GamePhase
): BreakoutRank {
  if (phase === 'victory' || loop > 0 || score >= 8500) return 'S';
  if (stageIndex >= 3 || score >= 4500) return 'A';
  if (stageIndex >= 1 || score >= 1800) return 'B';
  return 'C';
}

const BREAKOUT_RANK_STYLES: Readonly<
  Record<BreakoutRank, { badgeClass: string; subtitle: string }>
> = {
  S: {
    badgeClass: 'from-amber-300 via-yellow-200 to-orange-400 text-slate-950 border-yellow-200',
    subtitle: '霓虹大师',
  },
  A: {
    badgeClass: 'from-sky-300 via-cyan-200 to-blue-400 text-slate-950 border-sky-200',
    subtitle: '破壁精英',
  },
  B: {
    badgeClass: 'from-emerald-300 via-teal-200 to-green-400 text-slate-950 border-emerald-200',
    subtitle: '稳健街机手',
  },
  C: {
    badgeClass: 'from-rose-400 via-pink-300 to-rose-500 text-slate-950 border-rose-200',
    subtitle: '初试锋芒',
  },
};

function loadBestRecord(): BreakoutBestRecord {
  try {
    const raw = localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { bestScore: 0, maxStage: 1 };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { bestScore: 0, maxStage: 1 };
    }
    const rec = parsed as Record<string, unknown>;
    const bestScoreVal = Object.prototype.hasOwnProperty.call(rec, 'bestScore') ? rec.bestScore : undefined;
    const maxStageVal = Object.prototype.hasOwnProperty.call(rec, 'maxStage') ? rec.maxStage : undefined;
    return {
      bestScore:
        typeof bestScoreVal === 'number' && Number.isFinite(bestScoreVal)
          ? Math.max(0, Math.floor(bestScoreVal))
          : 0,
      maxStage:
        typeof maxStageVal === 'number' && Number.isFinite(maxStageVal)
          ? Math.max(1, Math.floor(maxStageVal))
          : 1,
    };
  } catch {
    return { bestScore: 0, maxStage: 1 };
  }
}

function saveBestRecord(rec: BreakoutBestRecord): boolean {
  try {
    localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(rec));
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

function createBgStars(): BgStar[] {
  const palette = ['#f8fafc', '#bae6fd', '#fbcfe8', '#fde68a', '#ddd6fe'];
  const stars: BgStar[] = [];
  for (let i = 0; i < 42; i++) {
    stars.push({
      x: WALL_T + 8 + Math.random() * (CANVAS_W - WALL_T * 2 - 16),
      y: WALL_T + 8 + Math.random() * (CANVAS_H - WALL_T * 2 - 60),
      size: i % 5 === 0 ? 3 : 2,
      phase: Math.random() * Math.PI * 2,
      speed: 1.4 + Math.random() * 2.4,
      color: palette[i % palette.length],
    });
  }
  return stars;
}

function rollPowerUpType(currentLives: number): PowerUpType {
  const entries = POWERUP_LIST.map((p) => ({
    type: p.type,
    weight: p.type === 'life' && currentLives >= MAX_LIVES ? 3 : p.weight,
  }));
  const total = entries.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * total;
  for (const entry of entries) {
    r -= entry.weight;
    if (r <= 0) return entry.type;
  }
  return 'multi';
}

function getBrickCellX(col: number): number {
  return GRID_LEFT + col * (BRICK_W + BRICK_GAP_X);
}

function getBrickCellY(row: number): number {
  return GRID_TOP + row * (BRICK_H + BRICK_GAP_Y);
}

interface BrickPalette {
  color: string;
  highlight: string;
  dark: string;
  glowRgba: string;
}

const BRICK_PALETTES: Record<string, BrickPalette> = {
  sakura: {
    color: '#f472b6',
    highlight: '#fbcfe8',
    dark: '#be185d',
    glowRgba: 'rgba(244, 114, 182, 0.28)',
  },
  peach: {
    color: '#fb923c',
    highlight: '#fed7aa',
    dark: '#c2410c',
    glowRgba: 'rgba(251, 146, 60, 0.28)',
  },
  lavender: {
    color: '#c084fc',
    highlight: '#e9d5ff',
    dark: '#7e22ce',
    glowRgba: 'rgba(192, 132, 252, 0.28)',
  },
  mint: {
    color: '#34d399',
    highlight: '#a7f3d0',
    dark: '#047857',
    glowRgba: 'rgba(52, 211, 153, 0.28)',
  },
  honey: {
    color: '#fbbf24',
    highlight: '#fef08a',
    dark: '#b45309',
    glowRgba: 'rgba(251, 191, 36, 0.30)',
  },
  amber2: {
    color: '#f59e0b',
    highlight: '#fde68a',
    dark: '#92400e',
    glowRgba: 'rgba(245, 158, 11, 0.34)',
  },
  cream: {
    color: '#fde047',
    highlight: '#fef9c3',
    dark: '#a16207',
    glowRgba: 'rgba(253, 224, 71, 0.26)',
  },
  cyan: {
    color: '#38bdf8',
    highlight: '#bae6fd',
    dark: '#0369a1',
    glowRgba: 'rgba(56, 189, 248, 0.32)',
  },
  magenta: {
    color: '#e879f9',
    highlight: '#f5d0fe',
    dark: '#a21caf',
    glowRgba: 'rgba(232, 121, 249, 0.32)',
  },
  armor: {
    color: '#6366f1',
    highlight: '#c7d2fe',
    dark: '#312e81',
    glowRgba: 'rgba(99, 102, 241, 0.36)',
  },
  bumper: {
    color: '#94a3b8',
    highlight: '#f1f5f9',
    dark: '#334155',
    glowRgba: 'rgba(203, 213, 225, 0.26)',
  },
  prism: {
    color: '#22d3ee',
    highlight: '#ecfeff',
    dark: '#0e7490',
    glowRgba: 'rgba(34, 211, 238, 0.40)',
  },
  tnt: {
    color: '#ef4444',
    highlight: '#fecaca',
    dark: '#991b1b',
    glowRgba: 'rgba(239, 68, 68, 0.42)',
  },
  shield: {
    color: '#a855f7',
    highlight: '#f3e8ff',
    dark: '#581c87',
    glowRgba: 'rgba(168, 85, 247, 0.38)',
  },
  boss: {
    color: '#f43f5e',
    highlight: '#fda4af',
    dark: '#881337',
    glowRgba: 'rgba(244, 63, 94, 0.45)',
  },
};

function buildStageBricks(
  stageIndex: number,
  loop: number,
  nextId: () => number
): Brick[] {
  const bricks: Brick[] = [];
  const loopArmorBonus = loop > 0 ? Math.min(2, loop) : 0;

  const pushGridBrick = (
    row: number,
    col: number,
    kind: BrickKind,
    paletteKey: keyof typeof BRICK_PALETTES,
    hp: number,
    points: number
  ) => {
    const pal = BRICK_PALETTES[paletteKey];
    bricks.push({
      id: nextId(),
      col,
      row,
      x: getBrickCellX(col),
      y: getBrickCellY(row),
      w: BRICK_W,
      h: BRICK_H,
      hp,
      maxHp: hp,
      kind,
      indestructible: kind === 'bumper',
      color: pal.color,
      highlight: pal.highlight,
      dark: pal.dark,
      glowRgba: pal.glowRgba,
      points,
      hitFlash: 0,
      spawnAnim: 0,
    });
  };

  if (stageIndex === 0) {
    // Stage 1: 樱花猫爪阵 (Giant Cute Cat Paw Formation)
    const layout = [
      '...P...P...',
      '.L.P...P.L.',
      '.L.......L.',
      '...SSSSS...',
      '..SMMMMMS..',
      '..SCCCCCS..',
      '...SS.SS...',
    ];
    layout.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        const ch = line[col];
        if (ch === '.') continue;
        const hp = 1 + (loop >= 2 && ch === 'M' ? 1 : 0);
        if (ch === 'P') pushGridBrick(row, col, 'normal', 'peach', hp, 100);
        else if (ch === 'L') pushGridBrick(row, col, 'normal', 'lavender', hp, 100);
        else if (ch === 'S') pushGridBrick(row, col, 'normal', 'sakura', hp, 110);
        else if (ch === 'M') pushGridBrick(row, col, 'normal', 'mint', hp, 120);
        else if (ch === 'C') pushGridBrick(row, col, 'normal', 'cream', hp, 120);
      }
    });
  } else if (stageIndex === 1) {
    // Stage 2: 绒花蜜罐桥 (2-HP Amber Reinforced + Honeycomb Bridge)
    const layout = [
      '.H.H.H.H.H.',
      'H.R.R.R.R.H',
      '.R.Y.Y.Y.R.',
      'R.Y.R.R.Y.R',
      '.H.R.H.R.H.',
      'H.R.....R.H',
      'RR.......RR',
    ];
    layout.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        const ch = line[col];
        if (ch === '.') continue;
        if (ch === 'R') {
          pushGridBrick(row, col, 'reinforced', 'amber2', 2 + loopArmorBonus, 180);
        } else if (ch === 'H') {
          pushGridBrick(row, col, 'normal', 'honey', 1, 110);
        } else if (ch === 'Y') {
          pushGridBrick(row, col, 'normal', 'cream', 1, 120);
        }
      }
    });
  } else if (stageIndex === 2) {
    // Stage 3: 赛博霓虹矩阵 (3-HP Armored + Indestructible Chrome Bumpers with wide side & center channels)
    const layout = [
      '.A.C.A.C.A.',
      'C.M.A.A.M.C',
      '.A.C.M.C.A.',
      '..BB...BB..',
      '.C.M.C.M.C.',
      'M..C.A.C..M',
      '...C...C...',
    ];
    layout.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        const ch = line[col];
        if (ch === '.') continue;
        if (ch === 'A') {
          pushGridBrick(row, col, 'armored', 'armor', 3 + loopArmorBonus, 260);
        } else if (ch === 'M') {
          pushGridBrick(row, col, 'reinforced', 'magenta', 2 + Math.min(1, loop), 180);
        } else if (ch === 'C') {
          pushGridBrick(row, col, 'normal', 'cyan', 1, 130);
        } else if (ch === 'B') {
          pushGridBrick(row, col, 'bumper', 'bumper', 999, 0);
        }
      }
    });
  } else if (stageIndex === 3) {
    // Stage 4: 晶辉星穹堡垒 (Moving Prism Core Bricks + Explosive TNT 3x3 Chain Bricks)
    const layout = [
      '..M.A.A.M..',
      '.C.T.M.T.C.',
      'M.C.A.A.C.M',
      '...........', // Row 3 reserved for 2 horizontal gliding Prism Core bricks
      '.C.M.T.M.C.',
      'C.T.C.C.T.C',
      '..M..C..M..',
    ];
    layout.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        const ch = line[col];
        if (ch === '.') continue;
        if (ch === 'A') {
          pushGridBrick(row, col, 'armored', 'armor', 3 + loopArmorBonus, 260);
        } else if (ch === 'M') {
          pushGridBrick(row, col, 'reinforced', 'magenta', 2 + Math.min(1, loop), 190);
        } else if (ch === 'C') {
          pushGridBrick(row, col, 'normal', 'lavender', 1, 140);
        } else if (ch === 'T') {
          pushGridBrick(row, col, 'tnt', 'tnt', 1, 220);
        }
      }
    });

    // Add 2 Moving Prism Core bricks in row 3 lane
    const prismPal = BRICK_PALETTES.prism;
    const prismY = getBrickCellY(3);
    const prismW = 82;
    const prismHp = 2 + loopArmorBonus;
    bricks.push(
      {
        id: nextId(),
        col: 2,
        row: 3,
        x: 96,
        y: prismY,
        w: prismW,
        h: BRICK_H,
        hp: prismHp,
        maxHp: prismHp,
        kind: 'prism',
        indestructible: false,
        color: prismPal.color,
        highlight: prismPal.highlight,
        dark: prismPal.dark,
        glowRgba: prismPal.glowRgba,
        points: 320,
        hitFlash: 0,
        spawnAnim: 0,
        moveVx: 105 + loop * 14,
        minX: WALL_T + 14,
        maxX: CANVAS_W / 2 - 14 - prismW,
      },
      {
        id: nextId(),
        col: 8,
        row: 3,
        x: CANVAS_W - 96 - prismW,
        y: prismY,
        w: prismW,
        h: BRICK_H,
        hp: prismHp,
        maxHp: prismHp,
        kind: 'prism',
        indestructible: false,
        color: prismPal.color,
        highlight: prismPal.highlight,
        dark: prismPal.dark,
        glowRgba: prismPal.glowRgba,
        points: 320,
        hitFlash: 0,
        spawnAnim: 0,
        moveVx: -(105 + loop * 14),
        minX: CANVAS_W / 2 + 14,
        maxX: CANVAS_W - WALL_T - 14 - prismW,
      }
    );
  } else {
    // Stage 5: 暗影机甲首领墙 (Mini-Boss Energy Core + Shield Spawner + Flanking TNT)
    const bossPal = BRICK_PALETTES.boss;
    const bossW = 132;
    const bossH = 38;
    const bossHp = 18 + loop * 6;
    bricks.push({
      id: nextId(),
      col: 5,
      row: 0,
      x: Math.floor((CANVAS_W - bossW) / 2),
      y: 66,
      w: bossW,
      h: bossH,
      hp: bossHp,
      maxHp: bossHp,
      kind: 'boss',
      indestructible: false,
      color: bossPal.color,
      highlight: bossPal.highlight,
      dark: bossPal.dark,
      glowRgba: bossPal.glowRgba,
      points: 1500,
      hitFlash: 0,
      spawnAnim: 0,
      moveVx: 92 + loop * 12,
      minX: WALL_T + 20,
      maxX: CANVAS_W - WALL_T - 20 - bossW,
    });

    const layout = [
      '...........', // row 0 (occupied by Boss)
      '...........', // row 1 (Boss clearance)
      '.S.S...S.S.', // row 2
      '.M.T.C.T.M.', // row 3
      'C.R.S.S.R.C', // row 4
      '..C..M..C..', // row 5
    ];
    layout.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        const ch = line[col];
        if (ch === '.') continue;
        if (ch === 'S') pushGridBrick(row, col, 'shield', 'shield', 1, 140);
        else if (ch === 'M') {
          pushGridBrick(row, col, 'reinforced', 'magenta', 2 + Math.min(1, loop), 200);
        } else if (ch === 'R') {
          pushGridBrick(row, col, 'reinforced', 'amber2', 2 + Math.min(1, loop), 190);
        } else if (ch === 'T') pushGridBrick(row, col, 'tnt', 'tnt', 1, 240);
        else if (ch === 'C') pushGridBrick(row, col, 'normal', 'cyan', 1, 130);
      }
    });
  }

  return bricks;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function FurryNeonBreakoutModal({
  open,
  character,
  onClose,
}: {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropDownRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [best, setBest] = useState<BreakoutBestRecord>(() => loadBestRecord());
  const bestRef = useRef<BreakoutBestRecord>(best);
  const [walletCoins, setWalletCoins] = useState<number>(() => getTownHoneyCoins());

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'ready',
    stageIndex: 0,
    loop: 0,
    score: 0,
    lives: STARTING_LIVES,
    combo: 0,
    maxCombo: 0,
    ballCount: 1,
    bricksRemaining: 0,
    bossHp: 0,
    bossMaxHp: 0,
    buffs: { wide: 0, fire: 0, laser: 0, magnet: 0 },
    lastRewardCoins: 0,
    totalSessionCoins: 0,
    coinSaveFailed: false,
    bestSaveFailed: false,
    isNewBest: false,
  });

  // Mutable simulation state stored in ref for 60fps loop
  const stateRef = useRef({
    phase: 'ready' as GamePhase,
    phaseEnteredAt: 0,
    stageIndex: 0,
    loop: 0,
    score: 0,
    lives: STARTING_LIVES,
    combo: 0,
    maxCombo: 0,
    bricksBrokenRun: 0,
    lastRewardCoins: 0,
    totalSessionCoins: 0,
    runStartBestScore: 0,
    isNewBest: false,
    gameOverRewardPaid: false,
    coinSaveFailed: false,
    bestSaveFailed: false,

    paddleX: (CANVAS_W - PADDLE_BASE_W) / 2,
    paddleW: PADDLE_BASE_W,
    paddleTargetW: PADDLE_BASE_W,
    paddleBounceKick: 0,
    mouseActive: false,
    mouseTargetX: CANVAS_W / 2,

    keys: { left: false, right: false, space: false },

    wideTimer: 0,
    fireTimer: 0,
    laserTimer: 0,
    magnetTimer: 0,
    laserCooldown: 0,

    bossSpawnTimer: 6.5,
    bossChargeTime: 0,

    hitstopTimer: 0,
    shakeTime: 0,
    shakeMag: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',
    lastSfxAt: 0,

    nextEntityId: 1,
    bricks: [] as Brick[],
    balls: [] as Ball[],
    drops: [] as PowerUpDrop[],
    lasers: [] as LaserBolt[],
    particles: [] as DebrisParticle[],
    koiParticles: [] as KoiParticle[],
    trailTick: 0,
    trailAccum: 0,
    fxList: [] as PixelfxEffectEntity[],
    floaters: [] as FloatingText[],
    stars: createBgStars(),
    lastHudSyncAt: 0,
  });
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef<boolean>(false);
  const heldKeysRef = useRef({
    left: new Set<string>(),
    right: new Set<string>(),
  });

  const clearHeldKeys = useCallback(() => {
    heldKeysRef.current.left.clear();
    heldKeysRef.current.right.clear();
    const s = stateRef.current;
    s.keys.left = false;
    s.keys.right = false;
    s.keys.space = false;
  }, []);
  const isCoarsePointerRef = useRef<boolean>(
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: coarse)');
    isCoarsePointerRef.current = mq.matches;
    const handleChange = (event: MediaQueryListEvent) => {
      isCoarsePointerRef.current = event.matches;
    };
    mq.addEventListener('change', handleChange);
    return () => {
      mq.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const playSfx = useCallback(
    (
      kind:
        | 'click'
        | 'hit'
        | 'slash'
        | 'jump'
        | 'dash'
        | 'heal'
        | 'hurt'
        | 'unlock'
        | 'door'
    ) => {
      if (mutedRef.current) return;
      const now = performance.now();
      const s = stateRef.current;
      // Gently throttle rapid multi-brick hits while allowing major cues
      if (
        (kind === 'hit' || kind === 'click' || kind === 'slash') &&
        now - s.lastSfxAt < 34
      ) {
        return;
      }
      s.lastSfxAt = now;
      switch (kind) {
        case 'click':
          soundEngine.playClick();
          break;
        case 'hit':
          soundEngine.playHit();
          break;
        case 'slash':
          soundEngine.playSlash();
          break;
        case 'jump':
          soundEngine.playJump();
          break;
        case 'dash':
          soundEngine.playDash();
          break;
        case 'heal':
          soundEngine.playHeal();
          break;
        case 'hurt':
          soundEngine.playHurt();
          break;
        case 'unlock':
          soundEngine.playSecretUnlock();
          break;
        case 'door':
          soundEngine.playDoorOpen();
          break;
      }
    },
    []
  );

  const allocId = useCallback(() => {
    const s = stateRef.current;
    s.nextEntityId += 1;
    return s.nextEntityId;
  }, []);

  const syncHudNow = useCallback(() => {
    const s = stateRef.current;
    const boss = s.bricks.find((b) => b.kind === 'boss');
    const breakable = s.bricks.filter((b) => !b.indestructible).length;
    const ballCount = s.balls.length;
    const bossHp = boss ? boss.hp : 0;
    const bossMaxHp = boss ? boss.maxHp : 0;
    const wide = Math.max(0, s.wideTimer);
    const fire = Math.max(0, s.fireTimer);
    const laser = Math.max(0, s.laserTimer);
    const magnet = Math.max(0, s.magnetTimer);
    setHud((prev) => {
      if (
        prev.phase === s.phase &&
        prev.stageIndex === s.stageIndex &&
        prev.loop === s.loop &&
        prev.score === s.score &&
        prev.lives === s.lives &&
        prev.combo === s.combo &&
        prev.maxCombo === s.maxCombo &&
        prev.ballCount === ballCount &&
        prev.bricksRemaining === breakable &&
        prev.bossHp === bossHp &&
        prev.bossMaxHp === bossMaxHp &&
        prev.buffs.wide === wide &&
        prev.buffs.fire === fire &&
        prev.buffs.laser === laser &&
        prev.buffs.magnet === magnet &&
        prev.lastRewardCoins === s.lastRewardCoins &&
        prev.totalSessionCoins === s.totalSessionCoins &&
        prev.coinSaveFailed === s.coinSaveFailed &&
        prev.bestSaveFailed === s.bestSaveFailed &&
        prev.isNewBest === s.isNewBest
      ) {
        return prev;
      }
      return {
        phase: s.phase,
        stageIndex: s.stageIndex,
        loop: s.loop,
        score: s.score,
        lives: s.lives,
        combo: s.combo,
        maxCombo: s.maxCombo,
        ballCount,
        bricksRemaining: breakable,
        bossHp,
        bossMaxHp,
        buffs: {
          wide,
          fire,
          laser,
          magnet,
        },
        lastRewardCoins: s.lastRewardCoins,
        totalSessionCoins: s.totalSessionCoins,
        coinSaveFailed: s.coinSaveFailed,
        bestSaveFailed: s.bestSaveFailed,
        isNewBest: s.isNewBest,
      };
    });
  }, []);

  const updateBestIfNeeded = useCallback((score: number, reachedStageNumber: number) => {
    const s = stateRef.current;
    const fresh = loadBestRecord();
    if (score > fresh.bestScore || reachedStageNumber > fresh.maxStage) {
      const next: BreakoutBestRecord = {
        bestScore: Math.max(fresh.bestScore, score),
        maxStage: Math.max(fresh.maxStage, reachedStageNumber),
      };
      const saved = saveBestRecord(next);
      if (!saved) {
        s.bestSaveFailed = true;
        s.isNewBest = false;
        bestRef.current = fresh;
        setBest(fresh);
        return;
      }
      s.bestSaveFailed = false;
      bestRef.current = next;
      setBest(next);
      if (score > 0 && score > s.runStartBestScore) {
        s.isNewBest = true;
      }
    } else {
      s.bestSaveFailed = false;
      if (
        fresh.bestScore !== bestRef.current.bestScore ||
        fresh.maxStage !== bestRef.current.maxStage
      ) {
        bestRef.current = fresh;
        setBest(fresh);
      }
      if (score > 0 && score > s.runStartBestScore && fresh.bestScore >= score) {
        s.isNewBest = true;
      }
    }
  }, []);

  const getBallSpeed = useCallback((stageIdx: number, loop: number) => {
    const base = STAGES[stageIdx]?.baseBallSpeed ?? 340;
    const loopMult = Math.min(1.38, 1 + loop * 0.08);
    return base * loopMult;
  }, []);

  const createStuckBall = useCallback(
    (paddleX: number, paddleW: number, offset = 0): Ball => {
      const clampedOff = clamp(offset, -paddleW * 0.36, paddleW * 0.36);
      const ratio = clampedOff / Math.max(1, paddleW * 0.5);
      const angle = -Math.PI / 2 + ratio * 0.52;
      return {
        id: allocId(),
        x: paddleX + paddleW / 2 + clampedOff,
        y: PADDLE_Y - BALL_RADIUS - 1,
        vx: 0,
        vy: 0,
        radius: BALL_RADIUS,
        stuckToPaddle: true,
        stuckOffset: clampedOff,
        launchAngle: angle,
        trail: [],
        staleBounces: 0,
      };
    },
    [allocId]
  );

  const loadStage = useCallback(
    (stageIdx: number, loop: number, nextPhase: GamePhase) => {
      const s = stateRef.current;
      s.stageIndex = stageIdx;
      s.loop = loop;
      s.phase = nextPhase;
      s.coinSaveFailed = false;
      s.combo = 0;
      s.paddleW = PADDLE_BASE_W;
      s.paddleTargetW = PADDLE_BASE_W;
      s.paddleX = (CANVAS_W - PADDLE_BASE_W) / 2;
      s.paddleBounceKick = 0;
      s.wideTimer = 0;
      s.fireTimer = 0;
      s.laserTimer = 0;
      s.magnetTimer = 0;
      s.laserCooldown = 0;
      s.bossSpawnTimer = 6.5;
      s.bossChargeTime = 0;
      s.shakeTime = 0;
      s.shakeMag = 0;
      s.flashAlpha = 0;
      s.hitstopTimer = 0;
      clearHeldKeys();
      s.drops = [];
      s.lasers = [];
      s.particles = [];
      s.koiParticles = [];
      s.trailTick = 0;
      s.trailAccum = 0;
      s.fxList = [];
      s.floaters = [];
      s.bricks = buildStageBricks(stageIdx, loop, allocId);
      s.balls = [createStuckBall(s.paddleX, s.paddleW, 0)];
      updateBestIfNeeded(s.score, loop * 5 + stageIdx + 1);
      syncHudNow();
      wakeLoopRef.current?.();
    },
    [allocId, clearHeldKeys, createStuckBall, syncHudNow, updateBestIfNeeded]
  );

  const startFreshRun = useCallback(
    (startStageIndex = 0) => {
      const s = stateRef.current;
      s.score = 0;
      s.lives = STARTING_LIVES;
      s.combo = 0;
      s.maxCombo = 0;
      s.bricksBrokenRun = 0;
      s.totalSessionCoins = 0;
      s.lastRewardCoins = 0;
      s.runStartBestScore = loadBestRecord().bestScore;
      s.isNewBest = false;
      s.gameOverRewardPaid = false;
      s.coinSaveFailed = false;
      s.bestSaveFailed = false;
      loadStage(startStageIndex, 0, 'playing');
      playSfx('door');
    },
    [loadStage, playSfx]
  );

  const advanceNextStage = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'stageClear') return;
    if (s.stageIndex < STAGES.length - 1) {
      loadStage(s.stageIndex + 1, s.loop, 'playing');
    } else {
      loadStage(0, s.loop + 1, 'playing');
    }
    playSfx('door');
  }, [loadStage, playSfx]);

  const startEndlessLoop = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'victory') return;
    s.lives = Math.min(MAX_LIVES, s.lives + 1);
    loadStage(0, s.loop + 1, 'playing');
    playSfx('unlock');
  }, [loadStage, playSfx]);

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'playing') {
      s.phase = 'paused';
      clearHeldKeys();
      playSfx('click');
      syncHudNow();
    } else if (s.phase === 'paused') {
      clearHeldKeys();
      s.phase = 'playing';
      playSfx('click');
      syncHudNow();
      wakeLoopRef.current?.();
    }
  }, [clearHeldKeys, playSfx, syncHudNow]);

  const pauseIfPlaying = useCallback(() => {
    const s = stateRef.current;
    clearHeldKeys();
    if (s.phase !== 'playing') return;
    s.phase = 'paused';
    syncHudNow();
  }, [clearHeldKeys, syncHudNow]);

  useVisibilityPause(pauseIfPlaying, open, { includeBlur: true });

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
        pauseIfPlaying();
        stopLoopRef.current?.();
      } else if (wasOccluded) {
        wakeLoopRef.current?.();
      }
    };
    checkOcclusion();
    return subscribeVisibleDialogs(checkOcclusion);
  }, [open, pauseIfPlaying]);

  const spawnPixelfx = useCallback(
    (
      kind: PixelfxKind,
      x: number,
      y: number,
      colorOuter: string,
      colorCore: string,
      scale = 1.0,
      maxLife = 0.32,
      angle = 0
    ) => {
      const s = stateRef.current;
      if (s.fxList.length >= 28) {
        s.fxList.shift();
      }
      s.fxList.push({
        kind,
        x,
        y,
        angle,
        colorOuter,
        colorCore,
        scale,
        life: maxLife,
        maxLife,
        seed: Math.random() * 1000,
      });
    },
    []
  );

  const spawnDebris = useCallback(
    (x: number, y: number, colors: string[], count: number, speedMult = 1) => {
      const s = stateRef.current;
      for (let i = 0; i < count; i++) {
        if (s.particles.length >= 160) s.particles.shift();
        const ang = Math.random() * Math.PI * 2;
        const spd = (55 + Math.random() * 175) * speedMult;
        const maxLife = 0.34 + Math.random() * 0.36;
        s.particles.push({
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          size: i % 3 === 0 ? 5 : 3,
          color: colors[i % colors.length],
          life: maxLife,
          maxLife,
          gravity: 340,
        });
      }
    },
    []
  );

  const spawnFloater = useCallback(
    (x: number, y: number, text: string, color: string, scale = 1) => {
      const s = stateRef.current;
      if (s.floaters.length >= 18) s.floaters.shift();
      s.floaters.push({
        x: clamp(x, 56, CANVAS_W - 56),
        y: clamp(y, 44, CANVAS_H - 44),
        vy: -42,
        text,
        color,
        life: 0.92,
        maxLife: 0.92,
        scale,
      });
    },
    []
  );

  const triggerShake = useCallback((mag: number, duration: number) => {
    if (isPixelcoreReducedMotion()) return;
    const s = stateRef.current;
    s.shakeMag = Math.max(s.shakeMag, mag);
    s.shakeTime = Math.max(s.shakeTime, duration);
  }, []);

  const launchStuckBalls = useCallback((): boolean => {
    const s = stateRef.current;
    const speed = getBallSpeed(s.stageIndex, s.loop);
    let launchedAny = false;
    for (const ball of s.balls) {
      if (ball.stuckToPaddle) {
        const ang = clamp(ball.launchAngle, -Math.PI * 0.82, -Math.PI * 0.18);
        ball.vx = Math.cos(ang) * speed;
        ball.vy = Math.sin(ang) * speed;
        ball.stuckToPaddle = false;
        launchedAny = true;
      }
    }
    if (launchedAny) {
      playSfx('jump');
    }
    return launchedAny;
  }, [getBallSpeed, playSfx]);

  const fireLasers = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'playing' || s.laserTimer <= 0 || s.laserCooldown > 0) return;
    s.laserCooldown = LASER_COOLDOWN_SEC;
    const leftX = s.paddleX + 12;
    const rightX = s.paddleX + s.paddleW - 12;
    s.lasers.push(
      { x: leftX, y: PADDLE_Y - 6, vy: -LASER_SPEED },
      { x: rightX, y: PADDLE_Y - 6, vy: -LASER_SPEED }
    );
    // Crisp neon turret muzzle flash sparks
    for (const tx of [leftX, rightX]) {
      emitKoiTrail(s.koiParticles, tx, PADDLE_Y - 8, '#e879f9', 'slashSpark', 3.5);
      spawnKoiParticle(s.koiParticles, {
        kind: 'starGlint',
        x: tx,
        y: PADDLE_Y - 10,
        vx: (Math.random() - 0.5) * 36,
        vy: -90 - Math.random() * 60,
        color: '#f5d0fe',
        coreColor: '#ffffff',
        size: 3.8,
        maxLife: 0.2,
        drag: 0.9,
      });
    }
    playSfx('slash');
  }, [playSfx]);

  const handlePrimaryAction = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'ready') {
      startFreshRun(0);
      return;
    }
    if (s.phase === 'stageClear') {
      advanceNextStage();
      return;
    }
    if (s.phase === 'victory') {
      startEndlessLoop();
      return;
    }
    if (s.phase === 'gameover') {
      startFreshRun(0);
      return;
    }
    if (s.phase !== 'playing') return;

    const launched = launchStuckBalls();
    if (!launched && s.laserTimer > 0) {
      fireLasers();
    }
  }, [advanceNextStage, fireLasers, launchStuckBalls, startEndlessLoop, startFreshRun]);

  // Reset to ready preview whenever modal opens or save slot changes
  useEffect(() => {
    backdropDownRef.current = false;
    if (!open) return;

    const resetToReadyPreview = () => {
      setWalletCoins(getTownHoneyCoins());
      const freshBest = loadBestRecord();
      bestRef.current = freshBest;
      setBest(freshBest);
      const s = stateRef.current;
      s.score = 0;
      s.lives = STARTING_LIVES;
      s.maxCombo = 0;
      s.bricksBrokenRun = 0;
      s.totalSessionCoins = 0;
      s.lastRewardCoins = 0;
      s.runStartBestScore = freshBest.bestScore;
      s.isNewBest = false;
      s.gameOverRewardPaid = false;
      s.coinSaveFailed = false;
      s.bestSaveFailed = false;
      clearHeldKeys();
      loadStage(0, 0, 'ready');
    };

    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === BEST_STORAGE_KEY) {
        const freshBest = loadBestRecord();
        bestRef.current = freshBest;
        setBest(freshBest);
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        setWalletCoins(getTownHoneyCoins());
      }
    };

    resetToReadyPreview();
    window.addEventListener('furrytown:save-slot-changed', resetToReadyPreview);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', resetToReadyPreview);
      window.removeEventListener('storage', handleStorage);
    };
  }, [open, clearHeldKeys, loadStage]);

  // Keyboard Listeners (A/D, Left/Right, Space, P, R, Esc)
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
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
      const s = stateRef.current;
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
          playSfx('click');
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (s.phase === 'playing') {
          togglePause();
          return;
        }
        onCloseRef.current();
        return;
      }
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
          startFreshRun(0);
        }
        return;
      }
      if (s.phase === 'paused') return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        heldKeysRef.current.left.add(e.code);
        s.keys.left = true;
        s.mouseActive = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        heldKeysRef.current.right.add(e.code);
        s.keys.right = true;
        s.mouseActive = false;
      } else if (e.code === 'Space') {
        if (s.phase === 'playing') {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          if (e.repeat) return;
          if (!s.keys.space) {
            handlePrimaryAction();
          }
          s.keys.space = true;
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
        if (
          (s.phase === 'stageClear' || s.phase === 'gameover' || s.phase === 'victory') &&
          performance.now() - s.phaseEnteredAt < 550
        ) {
          return;
        }
        if (!s.keys.space) {
          handlePrimaryAction();
        }
        s.keys.space = true;
      } else if ((e.code === 'Enter' || e.key === 'Enter') && s.phase === 'playing') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        heldKeysRef.current.left.delete(e.code);
        s.keys.left = heldKeysRef.current.left.size > 0;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        heldKeysRef.current.right.delete(e.code);
        s.keys.right = heldKeysRef.current.right.size > 0;
      } else if (e.code === 'Space') {
        s.keys.space = false;
      }
    };

    const onBlur = () => {
      clearHeldKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      clearHeldKeys();
    };
  }, [open, clearHeldKeys, playSfx, togglePause, startFreshRun, handlePrimaryAction]);

  // Main 60fps Game & Render Loop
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

    // Cache static stage/HUD gradients & ball glow sprites to avoid per-frame allocations
    let cachedCtx: CanvasRenderingContext2D | null = null;
    let cachedStageIdx = -1;
    let cachedBgGrad: CanvasGradient | null = null;
    let cachedNebGrad: CanvasGradient | null = null;
    let cachedHpGrad: CanvasGradient | null = null;

    const createBallAuraSprite = (fire: boolean): HTMLCanvasElement | null => {
      if (typeof document === 'undefined') return null;
      const size = Math.ceil(BALL_RADIUS * 6.4) + 2;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d');
      if (!octx) return null;
      const half = size / 2;
      const grad = octx.createRadialGradient(half, half, 2, half, half, BALL_RADIUS * 3.1);
      if (fire) {
        grad.addColorStop(0, 'rgba(254, 240, 138, 0.7)');
        grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.35)');
        grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      } else {
        grad.addColorStop(0, 'rgba(224, 242, 254, 0.65)');
        grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.28)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      }
      octx.fillStyle = grad;
      octx.fillRect(0, 0, size, size);
      return off;
    };
    const normalBallAuraSprite = createBallAuraSprite(false);
    const fireBallAuraSprite = createBallAuraSprite(true);

    const maybeDropPowerUp = (brick: Brick) => {
      const s = stateRef.current;
      const stage = STAGES[s.stageIndex] ?? STAGES[0];
      const bonus = brick.kind === 'prism' || brick.kind === 'tnt' ? 0.2 : 0;
      if (Math.random() > stage.dropChance + bonus) return;
      if (s.drops.length >= 5) return;
      const type = rollPowerUpType(s.lives);
      s.drops.push({
        id: allocId(),
        type,
        x: brick.x + brick.w / 2,
        y: brick.y + brick.h / 2,
        vy: POWERUP_FALL_SPEED,
        pulse: Math.random() * Math.PI * 2,
      });
    };

    const applyPowerUp = (drop: PowerUpDrop) => {
      const s = stateRef.current;
      const meta = POWERUP_META[drop.type];
      spawnPixelfx('magicNova', drop.x, PADDLE_Y, meta.color, meta.light, 0.95, 0.34);
      spawnDebris(drop.x, PADDLE_Y, [meta.color, meta.light, '#ffffff'], 10, 0.9);
      emitKoiBurst(s.koiParticles, drop.x, PADDLE_Y, meta.color, {
        kind: 'goldCoin',
        coreColor: meta.light,
        count: 8,
        speed: 135,
        ringRadius: 24,
        withPaw: true,
      });
      emitKoiVictoryShower(s.koiParticles, drop.x, PADDLE_Y - 4, 14);

      switch (drop.type) {
        case 'multi': {
          playSfx('unlock');
          const speed = getBallSpeed(s.stageIndex, s.loop);
          // Launch any stuck balls first so split feels instantaneous
          for (const b of s.balls) {
            if (b.stuckToPaddle) {
              b.vx = Math.cos(b.launchAngle) * speed;
              b.vy = Math.sin(b.launchAngle) * speed;
              b.stuckToPaddle = false;
            }
          }
          const existing = [...s.balls];
          for (const src of existing) {
            if (s.balls.length >= MAX_BALLS) break;
            const baseAng = Math.atan2(src.vy, src.vx);
            const offsets = [-0.36, 0.36];
            for (const off of offsets) {
              if (s.balls.length >= MAX_BALLS) break;
              const newAng = baseAng + off;
              let nvx = Math.cos(newAng) * speed;
              let nvy = Math.sin(newAng) * speed;
              if (Math.abs(nvy) < speed * 0.34) {
                nvy = (nvy < 0 ? -1 : 1) * speed * 0.42;
                nvx = (nvx < 0 ? -1 : 1) * Math.sqrt(Math.max(1, speed * speed - nvy * nvy));
              }
              s.balls.push({
                id: allocId(),
                x: src.x,
                y: src.y,
                vx: nvx,
                vy: nvy,
                radius: BALL_RADIUS,
                stuckToPaddle: false,
                stuckOffset: 0,
                launchAngle: -Math.PI / 2,
                trail: [],
                staleBounces: 0,
              });
            }
          }
          spawnFloater(drop.x, PADDLE_Y - 18, '✦ 三球分裂!', meta.light, 1.15);
          break;
        }
        case 'wide': {
          playSfx('heal');
          s.wideTimer = meta.durationSec;
          s.paddleTargetW = PADDLE_WIDE_W;
          spawnFloater(drop.x, PADDLE_Y - 18, '▲ 加宽滑板 12s', meta.light, 1.05);
          break;
        }
        case 'fire': {
          playSfx('dash');
          s.fireTimer = meta.durationSec;
          spawnFloater(drop.x, PADDLE_Y - 18, '★ 穿透火球 8s', meta.light, 1.1);
          break;
        }
        case 'laser': {
          playSfx('unlock');
          s.laserTimer = meta.durationSec;
          spawnFloater(drop.x, PADDLE_Y - 18, '◆ 霓虹双炮 10s', meta.light, 1.1);
          break;
        }
        case 'magnet': {
          playSfx('heal');
          s.magnetTimer = meta.durationSec;
          spawnFloater(drop.x, PADDLE_Y - 18, '◇ 磁力接板 14s', meta.light, 1.05);
          break;
        }
        case 'life': {
          playSfx('heal');
          if (s.lives < MAX_LIVES) {
            s.lives += 1;
            spawnFloater(drop.x, PADDLE_Y - 18, '+1 生命!', meta.light, 1.15);
          } else {
            s.score += 350;
            spawnFloater(drop.x, PADDLE_Y - 18, '★ 满命奖励 +350', meta.light, 1.1);
          }
          break;
        }
      }
      syncHudNow();
    };

    const handleStageCleared = () => {
      const s = stateRef.current;
      if (s.phase !== 'playing') return;
      const stageMeta = STAGES[s.stageIndex] ?? STAGES[0];
      const coinReward = clamp(
        stageMeta.clearCoins + s.loop * 10,
        15,
        80
      );
      const credit = tryAddTownHoneyCoins(coinReward);
      setWalletCoins(credit.coins);
      s.coinSaveFailed = !credit.ok;
      const awardedCoins = credit.ok ? credit.appliedDelta : 0;
      s.lastRewardCoins = awardedCoins;
      if (awardedCoins > 0) {
        s.totalSessionCoins += awardedCoins;
      }

      // Clear bonus score
      const stageBonus = 500 + s.stageIndex * 250 + s.lives * 150;
      s.score += stageBonus;
      const reachedStage = s.loop * 5 + s.stageIndex + 2;
      updateBestIfNeeded(s.score, Math.min(99, reachedStage));

      playSfx('unlock');
      s.flashColor = stageMeta.accentHex;
      s.flashAlpha = 0.28;
      spawnPixelfx('magicNova', CANVAS_W / 2, CANVAS_H * 0.4, stageMeta.accentHex, '#ffffff', 1.65, 0.55);
      emitKoiVictoryShower(s.koiParticles, CANVAS_W * 0.28, CANVAS_H * 0.46, 20);
      emitKoiVictoryShower(s.koiParticles, CANVAS_W * 0.72, CANVAS_H * 0.46, 20);
      emitKoiVictoryShower(s.koiParticles, CANVAS_W * 0.5, CANVAS_H * 0.36, 26);

      if (s.stageIndex === STAGES.length - 1 && s.loop === 0) {
        s.phase = 'victory';
      } else {
        s.phase = 'stageClear';
      }
      s.phaseEnteredAt = performance.now();
      syncHudNow();
    };

    const destroyBrick = (brick: Brick, depth = 0) => {
      const s = stateRef.current;
      const idx = s.bricks.findIndex((b) => b.id === brick.id);
      if (idx === -1) return;
      s.bricks.splice(idx, 1);

      s.bricksBrokenRun += 1;
      s.combo += 1;
      if (s.combo > s.maxCombo) s.maxCombo = s.combo;

      const loopMult = 1 + s.loop * 0.5;
      const comboMult = 1 + Math.min(2.5, (s.combo - 1) * 0.15);
      const earned = Math.round(brick.points * loopMult * comboMult);
      s.score += earned;
      updateBestIfNeeded(s.score, s.loop * 5 + s.stageIndex + 1);

      const cx = brick.x + brick.w / 2;
      const cy = brick.y + brick.h / 2;

      if (brick.kind === 'boss') {
        // Grand Boss Defeat Celebration!
        playSfx('unlock');
        triggerShake(10, 0.42);
        s.hitstopTimer = 0.055;
        s.flashColor = '#fda4af';
        s.flashAlpha = 0.34;
        spawnPixelfx('weaponExplosion', cx, cy, '#f43f5e', '#fef08a', 1.75, 0.52);
        spawnPixelfx('magicNova', cx - 32, cy, '#e879f9', '#ffffff', 1.35, 0.46);
        spawnPixelfx('magicNova', cx + 32, cy, '#38bdf8', '#ffffff', 1.35, 0.46);
        spawnDebris(cx, cy, ['#f43f5e', '#fbbf24', '#f8fafc', '#e879f9'], 34, 1.45);
        emitKoiExplosion(s.koiParticles, cx, cy, '#f43f5e', 1.65);
        emitKoiBurst(s.koiParticles, cx, cy, '#f43f5e', {
          kind: 'crystalShard',
          coreColor: '#fef08a',
          count: 18,
          speed: 190,
          ringRadius: 40,
          withPaw: true,
        });
        emitKoiVictoryShower(s.koiParticles, cx, cy, 28);
        spawnFloater(cx, cy, `★ 首领击破 +${earned}!`, '#fde047', 1.35);

        // Detonate remaining bricks in a victory sweep
        const leftover = [...s.bricks];
        for (const other of leftover) {
          if (other.indestructible) continue;
          const ox = other.x + other.w / 2;
          const oy = other.y + other.h / 2;
          spawnPixelfx('critImpact', ox, oy, other.color, '#ffffff', 0.9, 0.28);
          spawnDebris(ox, oy, [other.color, other.highlight], 6, 0.9);
          emitKoiBurst(s.koiParticles, ox, oy, other.color, {
            kind: 'crystalShard',
            coreColor: other.highlight,
            count: 6,
            speed: 120,
            ringRadius: 16,
          });
        }
        s.bricks = s.bricks.filter((b) => b.indestructible);
        handleStageCleared();
        return;
      }

      if (brick.kind === 'tnt') {
        playSfx('hurt');
        triggerShake(7.5, 0.24);
        s.hitstopTimer = Math.max(s.hitstopTimer, 0.026);
        s.flashColor = '#fb923c';
        s.flashAlpha = Math.max(s.flashAlpha, 0.18);
        spawnPixelfx('weaponExplosion', cx, cy, '#f97316', '#fef08a', 1.55, 0.42);
        spawnDebris(cx, cy, ['#ef4444', '#fb923c', '#fde047', '#ffffff'], 20, 1.3);
        emitKoiExplosion(s.koiParticles, cx, cy, '#f97316', 1.3);
        emitKoiBurst(s.koiParticles, cx, cy, '#ef4444', {
          kind: 'crystalShard',
          coreColor: '#fef08a',
          count: 10,
          speed: 165,
          ringRadius: 28,
          withPaw: s.combo >= 3,
        });
        spawnFloater(cx, cy - 4, `✦ BOOM +${earned}`, '#fde047', 1.2);
        maybeDropPowerUp(brick);

        // Blast 3x3 neighbors!
        if (depth < 4) {
          const blastRadiusX = BRICK_W * 1.65;
          const blastRadiusY = BRICK_H * 2.15;
          const targets = s.bricks.filter((other) => {
            if (other.indestructible) return false;
            const ocx = other.x + other.w / 2;
            const ocy = other.y + other.h / 2;
            return (
              Math.abs(ocx - cx) <= blastRadiusX &&
              Math.abs(ocy - cy) <= blastRadiusY
            );
          });
          for (const neighbor of targets) {
            if (neighbor.kind === 'boss') {
              damageBrick(neighbor, 3, depth + 1);
            } else {
              destroyBrick(neighbor, depth + 1);
            }
          }
        }
      } else {
        playSfx(s.combo >= 4 ? 'dash' : 'hit');
        triggerShake(s.combo >= 5 ? 3.8 : 2.1, 0.09);
        if (s.combo >= 6) {
          s.hitstopTimer = Math.max(s.hitstopTimer, 0.014);
        }
        spawnPixelfx(
          brick.kind === 'prism' ? 'magicNova' : 'critImpact',
          cx,
          cy,
          brick.color,
          brick.highlight,
          brick.kind === 'prism' ? 1.15 : 0.85,
          0.26,
          Math.random() * Math.PI
        );
        spawnDebris(cx, cy, [brick.color, brick.highlight, '#ffffff'], 9, 0.95);
        emitKoiBurst(s.koiParticles, cx, cy, brick.color, {
          kind: 'crystalShard',
          coreColor: brick.highlight,
          count: brick.kind === 'prism' ? 16 : 12,
          speed: brick.kind === 'prism' ? 165 : 140,
          ringRadius: brick.kind === 'prism' ? 26 : 20,
          withPaw: s.combo >= 3,
        });
        if (s.combo >= 3) {
          spawnFloater(cx, cy, `${s.combo}x +${earned}`, '#fde047', 1.05);
        } else {
          spawnFloater(cx, cy, `+${earned}`, brick.highlight, 0.92);
        }
        maybeDropPowerUp(brick);
      }

      // Check stage clear condition
      if (s.phase === 'playing') {
        const hasBossStage = s.stageIndex === 4;
        if (!hasBossStage) {
          const remaining = s.bricks.some((b) => !b.indestructible);
          if (!remaining) {
            handleStageCleared();
          }
        }
      }
    };

    const damageBrick = (brick: Brick, dmg: number, depth = 0) => {
      const s = stateRef.current;
      if (brick.indestructible) {
        brick.hitFlash = 1;
        playSfx('click');
        spawnPixelfx(
          'critImpact',
          brick.x + brick.w / 2,
          brick.y + brick.h / 2,
          '#e2e8f0',
          '#ffffff',
          0.7,
          0.18
        );
        emitKoiElectricHit(
          s.koiParticles,
          brick.x + brick.w / 2,
          brick.y + brick.h / 2,
          '#cbd5e1',
          5
        );
        triggerShake(1.6, 0.06);
        return;
      }
      brick.hp -= dmg;
      brick.hitFlash = 1;
      if (brick.hp <= 0) {
        destroyBrick(brick, depth);
      } else {
        playSfx(brick.kind === 'boss' ? 'slash' : 'click');
        const cx = brick.x + brick.w / 2;
        const cy = brick.y + brick.h / 2;
        spawnPixelfx(
          'critImpact',
          cx,
          cy,
          brick.highlight,
          '#ffffff',
          brick.kind === 'boss' ? 1.05 : 0.72,
          0.22
        );
        spawnDebris(cx, cy, [brick.highlight, '#ffffff'], 4, 0.65);
        if (brick.kind === 'boss') {
          emitKoiElectricHit(s.koiParticles, cx, cy, '#fb7185', 7);
        } else {
          emitKoiBurst(s.koiParticles, cx, cy, brick.color, {
            kind: 'crystalShard',
            coreColor: brick.highlight,
            count: 5,
            speed: 95,
            ringRadius: 13,
          });
        }
        triggerShake(brick.kind === 'boss' ? 3.5 : 1.5, 0.07);
        if (brick.kind === 'boss') {
          s.score += 65;
          spawnFloater(cx, cy + 12, `-${dmg}`, '#fda4af', 0.95);
        }
      }
    };

    const spawnBossShields = (boss: Brick) => {
      const s = stateRef.current;
      const activeShields = s.bricks.filter((b) => b.kind === 'shield').length;
      if (activeShields >= 10) return;

      const candidateSlots: Array<{ row: number; col: number }> = [];
      for (let row = 2; row <= 4; row++) {
        for (let col = 1; col <= 9; col++) {
          const occupied = s.bricks.some(
            (b) => !b.moveVx && b.row === row && b.col === col
          );
          if (!occupied) {
            candidateSlots.push({ row, col });
          }
        }
      }
      if (candidateSlots.length === 0) return;

      const count = Math.min(
        boss.hp <= boss.maxHp * 0.5 ? 3 : 2,
        10 - activeShields,
        candidateSlots.length
      );
      const pal = BRICK_PALETTES.shield;
      for (let i = 0; i < count; i++) {
        const pickIdx = Math.floor(Math.random() * candidateSlots.length);
        const slot = candidateSlots.splice(pickIdx, 1)[0];
        const bx = getBrickCellX(slot.col);
        const by = getBrickCellY(slot.row);
        s.bricks.push({
          id: allocId(),
          col: slot.col,
          row: slot.row,
          x: bx,
          y: by,
          w: BRICK_W,
          h: BRICK_H,
          hp: 1,
          maxHp: 1,
          kind: 'shield',
          indestructible: false,
          color: pal.color,
          highlight: pal.highlight,
          dark: pal.dark,
          glowRgba: pal.glowRgba,
          points: 140,
          hitFlash: 0.6,
          spawnAnim: 0,
        });
        spawnPixelfx(
          'magicNova',
          bx + BRICK_W / 2,
          by + BRICK_H / 2,
          '#c084fc',
          '#ffffff',
          0.85,
          0.32
        );
      }
      playSfx('dash');
      spawnFloater(
        boss.x + boss.w / 2,
        boss.y + boss.h + 14,
        '◆ 护盾展开!',
        '#e9d5ff',
        1.0
      );
    };

    const normalizeBallVelocity = (ball: Ball, targetSpeed: number) => {
      const mag = Math.hypot(ball.vx, ball.vy);
      if (mag < 0.001) {
        ball.vx = targetSpeed * 0.35;
        ball.vy = -targetSpeed * 0.93;
        return;
      }
      ball.vx = (ball.vx / mag) * targetSpeed;
      ball.vy = (ball.vy / mag) * targetSpeed;

      // Prevent shallow endless horizontal bouncing
      const minVy = targetSpeed * 0.32;
      if (Math.abs(ball.vy) < minVy) {
        ball.vy = (ball.vy >= 0 ? 1 : -1) * minVy;
        const remX = Math.sqrt(Math.max(1, targetSpeed * targetSpeed - ball.vy * ball.vy));
        ball.vx = (ball.vx >= 0 ? 1 : -1) * remX;
      }
    };

    const handleLifeLost = () => {
      const s = stateRef.current;
      s.lives -= 1;
      s.combo = 0;
      playSfx('hurt');
      triggerShake(7, 0.25);
      s.flashColor = '#ef4444';
      s.flashAlpha = 0.25;

      if (s.lives <= 0) {
        s.phase = 'gameover';
        s.phaseEnteredAt = performance.now();
        s.coinSaveFailed = false;
        if (!s.gameOverRewardPaid && (s.bricksBrokenRun >= 10 || s.score >= 600)) {
          s.gameOverRewardPaid = true;
          const consolation = clamp(Math.floor(s.score / 180), 3, 45);
          const credit = tryAddTownHoneyCoins(consolation);
          setWalletCoins(credit.coins);
          if (!credit.ok) {
            s.gameOverRewardPaid = false;
            s.coinSaveFailed = true;
            s.lastRewardCoins = 0;
          } else {
            const awardedCoins = credit.appliedDelta;
            s.lastRewardCoins = awardedCoins;
            if (awardedCoins > 0) {
              s.totalSessionCoins += awardedCoins;
            }
          }
        } else {
          s.lastRewardCoins = 0;
        }
        updateBestIfNeeded(s.score, s.loop * 5 + s.stageIndex + 1);
        syncHudNow();
        return;
      }

      // Reset timed offensive buffs gently on life loss, keep paddle centered
      s.wideTimer = 0;
      s.fireTimer = 0;
      s.laserTimer = 0;
      s.magnetTimer = 0;
      s.paddleTargetW = PADDLE_BASE_W;
      s.balls = [createStuckBall(s.paddleX, s.paddleW, 0)];
      syncHudNow();
    };

    const stepSimulation = (dt: number) => {
      const s = stateRef.current;
      if (s.phase === 'paused') return;

      // Always animate background stars, particles, pixelfx, floaters & brick pop-in
      for (const b of s.bricks) {
        if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5.2);
        if (b.spawnAnim < 1) b.spawnAnim = Math.min(1, b.spawnAnim + dt * 4.5);
      }

      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      updateKoiParticles(s.koiParticles, dt);

      for (let i = s.fxList.length - 1; i >= 0; i--) {
        const fx = s.fxList[i];
        fx.life -= dt;
        if (fx.life <= 0) {
          s.fxList.splice(i, 1);
        }
      }

      for (let i = s.floaters.length - 1; i >= 0; i--) {
        const fl = s.floaters[i];
        fl.life -= dt;
        if (fl.life <= 0) {
          s.floaters.splice(i, 1);
          continue;
        }
        fl.y += fl.vy * dt;
      }

      if (s.shakeTime > 0) {
        s.shakeTime = Math.max(0, s.shakeTime - dt);
        if (s.shakeTime === 0) s.shakeMag = 0;
      }
      if (s.flashAlpha > 0) {
        s.flashAlpha = Math.max(0, s.flashAlpha - dt * 1.5);
      }
      if (s.paddleBounceKick > 0) {
        s.paddleBounceKick = Math.max(0, s.paddleBounceKick - dt * 6);
      }

      if (s.phase !== 'playing') return;

      // Hitstop pause for juicy impact punch
      if (s.hitstopTimer > 0) {
        s.hitstopTimer = Math.max(0, s.hitstopTimer - dt);
        return;
      }

      // 1. Buff timers
      if (s.wideTimer > 0) {
        s.wideTimer = Math.max(0, s.wideTimer - dt);
        if (s.wideTimer === 0) s.paddleTargetW = PADDLE_BASE_W;
      }
      if (s.fireTimer > 0) s.fireTimer = Math.max(0, s.fireTimer - dt);
      if (s.laserTimer > 0) s.laserTimer = Math.max(0, s.laserTimer - dt);
      if (s.magnetTimer > 0) {
        s.magnetTimer = Math.max(0, s.magnetTimer - dt);
        if (s.magnetTimer === 0) {
          // Auto-release magnet-caught balls cleanly
          launchStuckBalls();
        }
      }
      if (s.laserCooldown > 0) {
        s.laserCooldown = Math.max(0, s.laserCooldown - dt);
      }
      if (s.keys.space && s.laserTimer > 0 && s.laserCooldown === 0) {
        fireLasers();
      }

      // 2. Smooth paddle width interpolation + position control
      const prevCenter = s.paddleX + s.paddleW / 2;
      s.paddleW += (s.paddleTargetW - s.paddleW) * (1 - Math.exp(-11 * dt));
      s.paddleX = prevCenter - s.paddleW / 2;

      if (s.keys.left) {
        s.paddleX -= PADDLE_KEY_SPEED * dt;
      }
      if (s.keys.right) {
        s.paddleX += PADDLE_KEY_SPEED * dt;
      }
      if (s.mouseActive) {
        const desiredX = s.mouseTargetX - s.paddleW / 2;
        s.paddleX += (desiredX - s.paddleX) * (1 - Math.exp(-26 * dt));
      }
      s.paddleX = clamp(s.paddleX, WALL_T + 4, CANVAS_W - WALL_T - 4 - s.paddleW);

      // 3. Moving bricks (Stage 4 Prism Cores & Stage 5 Boss Core)
      for (const brick of s.bricks) {
        if (brick.moveVx && brick.minX !== undefined && brick.maxX !== undefined) {
          const speedBoost =
            brick.kind === 'boss' && brick.hp <= brick.maxHp * 0.5 ? 1.32 : 1;
          brick.x += brick.moveVx * speedBoost * dt;
          if (brick.x <= brick.minX) {
            brick.x = brick.minX;
            brick.moveVx = Math.abs(brick.moveVx);
          } else if (brick.x >= brick.maxX) {
            brick.x = brick.maxX;
            brick.moveVx = -Math.abs(brick.moveVx);
          }
        }
      }

      // Stage 5 Boss periodic shield spawner
      const boss = s.bricks.find((b) => b.kind === 'boss');
      if (boss) {
        s.bossSpawnTimer -= dt;
        if (s.bossSpawnTimer <= 0.85 && s.bossSpawnTimer > 0) {
          s.bossChargeTime = (0.85 - s.bossSpawnTimer) / 0.85;
        } else if (s.bossSpawnTimer <= 0) {
          s.bossChargeTime = 0;
          spawnBossShields(boss);
          s.bossSpawnTimer = boss.hp <= boss.maxHp * 0.5 ? 5.8 : 7.5;
        } else {
          s.bossChargeTime = 0;
        }
      }

      // 4. Update Lasers
      for (let i = s.lasers.length - 1; i >= 0; i--) {
        const bolt = s.lasers[i];
        bolt.y += bolt.vy * dt;
        if (bolt.y < WALL_T) {
          s.lasers.splice(i, 1);
          continue;
        }
        let hit = false;
        for (const brick of [...s.bricks]) {
          if (
            bolt.x >= brick.x - 2 &&
            bolt.x <= brick.x + brick.w + 2 &&
            bolt.y <= brick.y + brick.h &&
            bolt.y + 12 >= brick.y
          ) {
            damageBrick(brick, 1);
            hit = true;
            break;
          }
        }
        if (hit) {
          s.lasers.splice(i, 1);
          if (s.phase !== 'playing') return;
        }
      }

      if (s.phase !== 'playing') return;

      // 5. Update Falling Power-Ups
      for (let i = s.drops.length - 1; i >= 0; i--) {
        const drop = s.drops[i];
        drop.y += drop.vy * dt;
        drop.pulse += dt * 6;
        if (
          drop.y + 9 >= PADDLE_Y &&
          drop.y - 9 <= PADDLE_Y + PADDLE_H &&
          drop.x + 19 >= s.paddleX &&
          drop.x - 19 <= s.paddleX + s.paddleW
        ) {
          s.drops.splice(i, 1);
          applyPowerUp(drop);
          continue;
        }
        if (drop.y - 12 > CANVAS_H) {
          s.drops.splice(i, 1);
        }
      }

      // 6. Update Balls (Sub-stepped collision for zero tunneling!)
      const targetSpeed = getBallSpeed(s.stageIndex, s.loop);
      const isFire = s.fireTimer > 0;
      const isMagnet = s.magnetTimer > 0;
      s.trailAccum += dt;
      let emitTrailStep = false;
      if (s.trailAccum >= 1 / 60) {
        s.trailAccum %= 1 / 60;
        s.trailTick += 1;
        emitTrailStep = true;
      }

      for (let bIdx = s.balls.length - 1; bIdx >= 0; bIdx--) {
        const ball = s.balls[bIdx];
        if (ball.stuckToPaddle) {
          ball.stuckOffset = clamp(
            ball.stuckOffset,
            -s.paddleW * 0.4,
            s.paddleW * 0.4
          );
          ball.x = s.paddleX + s.paddleW / 2 + ball.stuckOffset;
          ball.y = PADDLE_Y - ball.radius - 1;
          const ratio = ball.stuckOffset / Math.max(1, s.paddleW * 0.5);
          ball.launchAngle = -Math.PI / 2 + ratio * 0.58;
          continue;
        }

        // Record crisp trail at fixed 60Hz cadence (invariant on 144Hz/240Hz monitors)
        if (emitTrailStep) {
          ball.trail.push({ x: ball.x, y: ball.y });
          if (ball.trail.length > 10) ball.trail.shift();

          // Continuous subtle koi-density glittering ball trail (~30Hz)
          if (s.trailTick % 2 === 0) {
            const trailCol = isFire ? '#fb923c' : '#38bdf8';
            const trailKind = isFire
              ? 'ember'
              : s.trailTick % 4 === 0
                ? 'starGlint'
                : 'slashSpark';
            emitKoiTrail(
              s.koiParticles,
              ball.x,
              ball.y,
              trailCol,
              trailKind,
              isFire ? 3.8 : 3.2
            );
          }
        }

        const moveDist = Math.hypot(ball.vx * dt, ball.vy * dt);
        const steps = Math.max(1, Math.ceil(moveDist / 4));
        const subDt = dt / steps;

        for (let step = 0; step < steps; step++) {
          if (s.phase !== 'playing') break;

          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;

          // Left / Right Walls
          if (ball.x - ball.radius < WALL_T) {
            ball.x = WALL_T + ball.radius;
            ball.vx = Math.abs(ball.vx);
            ball.staleBounces += 1;
            playSfx('click');
          } else if (ball.x + ball.radius > CANVAS_W - WALL_T) {
            ball.x = CANVAS_W - WALL_T - ball.radius;
            ball.vx = -Math.abs(ball.vx);
            ball.staleBounces += 1;
            playSfx('click');
          }

          // Top Wall
          if (ball.y - ball.radius < WALL_T) {
            ball.y = WALL_T + ball.radius;
            ball.vy = Math.abs(ball.vy);
            ball.staleBounces += 1;
            playSfx('click');
          }

          // Anti-infinite-loop escape for both near-vertical (wall <-> bumper) and near-horizontal loops
          if (ball.staleBounces >= 12) {
            ball.staleBounces = 0;
            if (Math.abs(ball.vx) < targetSpeed * 0.25) {
              ball.vx += (ball.x < CANVAS_W * 0.5 ? 1 : -1) * 65;
            } else {
              ball.vy += ball.vy > 0 ? 45 : -45;
            }
            normalizeBallVelocity(ball, targetSpeed);
          }

          // Paddle Collision
          if (
            ball.vy > 0 &&
            ball.y + ball.radius >= PADDLE_Y &&
            ball.y - ball.radius <= PADDLE_Y + PADDLE_H &&
            ball.x + ball.radius >= s.paddleX - 2 &&
            ball.x - ball.radius <= s.paddleX + s.paddleW + 2
          ) {
            const paddleCenter = s.paddleX + s.paddleW / 2;
            const rel = clamp((ball.x - paddleCenter) / (s.paddleW / 2), -1, 1);
            s.combo = 0;
            s.paddleBounceKick = 1;
            ball.staleBounces = 0;

            if (isMagnet) {
              ball.stuckToPaddle = true;
              ball.stuckOffset = clamp(ball.x - paddleCenter, -s.paddleW * 0.4, s.paddleW * 0.4);
              ball.launchAngle = -Math.PI / 2 + rel * 0.62;
              ball.vx = 0;
              ball.vy = 0;
              ball.y = PADDLE_Y - ball.radius - 1;
              emitKoiElectricHit(s.koiParticles, ball.x, PADDLE_Y, '#22d3ee', 6);
              playSfx('click');
              break;
            } else {
              const bounceAngle = -Math.PI / 2 + rel * 1.06; // max ~60° off vertical
              ball.vx = Math.cos(bounceAngle) * targetSpeed;
              ball.vy = Math.sin(bounceAngle) * targetSpeed;
              ball.y = PADDLE_Y - ball.radius - 0.5;
              playSfx('jump');
              spawnDebris(
                ball.x,
                PADDLE_Y,
                ['#38bdf8', '#f472b6', '#ffffff'],
                5,
                0.55
              );
              emitKoiElectricHit(
                s.koiParticles,
                ball.x,
                PADDLE_Y,
                isFire ? '#fb923c' : '#38bdf8',
                7
              );
              for (let k = 0; k < 4; k++) {
                const sa = bounceAngle + (Math.random() - 0.5) * 0.9;
                const ss = 95 + Math.random() * 110;
                spawnKoiParticle(s.koiParticles, {
                  kind: 'slashSpark',
                  x: ball.x,
                  y: PADDLE_Y - 1,
                  vx: Math.cos(sa) * ss,
                  vy: Math.sin(sa) * ss,
                  color: k % 2 === 0 ? '#f472b6' : '#38bdf8',
                  coreColor: '#ffffff',
                  size: 4,
                  maxLife: 0.28 + Math.random() * 0.14,
                  gravity: 80,
                  drag: 0.92,
                });
              }
            }
          }

          // Brick Collisions
          for (const brick of [...s.bricks]) {
            const closestX = clamp(ball.x, brick.x, brick.x + brick.w);
            const closestY = clamp(ball.y, brick.y, brick.y + brick.h);
            const dx = ball.x - closestX;
            const dy = ball.y - closestY;
            if (dx * dx + dy * dy <= ball.radius * ball.radius) {
              if (brick.indestructible) {
                ball.staleBounces += 1;
              } else {
                ball.staleBounces = 0;
              }

              const dmg = isFire ? 2 : 1;
              // Fireball tears straight through any non-boss destructible brick it one-shots without bouncing!
              const pierceThrough =
                isFire && !brick.indestructible && brick.hp <= dmg && brick.kind !== 'boss';

              if (!pierceThrough) {
                const overlapLeft = ball.x + ball.radius - brick.x;
                const overlapRight = brick.x + brick.w - (ball.x - ball.radius);
                const overlapTop = ball.y + ball.radius - brick.y;
                const overlapBottom = brick.y + brick.h - (ball.y - ball.radius);
                const minHoriz = Math.min(overlapLeft, overlapRight);
                const minVert = Math.min(overlapTop, overlapBottom);

                if (minHoriz < minVert) {
                  ball.vx = overlapLeft < overlapRight ? -Math.abs(ball.vx) : Math.abs(ball.vx);
                  ball.x += overlapLeft < overlapRight ? -minHoriz - 0.5 : minHoriz + 0.5;
                } else {
                  ball.vy = overlapTop < overlapBottom ? -Math.abs(ball.vy) : Math.abs(ball.vy);
                  ball.y += overlapTop < overlapBottom ? -minVert - 0.5 : minVert + 0.5;
                }
                normalizeBallVelocity(ball, targetSpeed);
                if (brick.indestructible && ball.staleBounces >= 12) {
                  ball.staleBounces = 0;
                  if (Math.abs(ball.vx) < targetSpeed * 0.25) {
                    ball.vx += (ball.x < CANVAS_W * 0.5 ? 1 : -1) * 65;
                  } else {
                    ball.vy += ball.vy > 0 ? 45 : -45;
                  }
                  normalizeBallVelocity(ball, targetSpeed);
                }
              }

              damageBrick(brick, dmg);
              break;
            }
          }
        }

        // Bottom pit check
        if (ball.y - ball.radius > CANVAS_H + 10) {
          s.balls.splice(bIdx, 1);
        }
      }

      if (s.phase === 'playing' && s.balls.length === 0) {
        handleLifeLost();
      }
    };

    const renderScene = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (canvas.width <= 0 || canvas.height <= 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = stateRef.current;
      const stage = STAGES[s.stageIndex] ?? STAGES[0];
      const reducedMotion = isPixelcoreReducedMotion();

      ctx.save();
      try {
      // Screen shake offset
      if (s.shakeTime > 0 && s.shakeMag > 0 && !reducedMotion) {
        const sx = (Math.random() - 0.5) * 2 * s.shakeMag;
        const sy = (Math.random() - 0.5) * 2 * s.shakeMag;
        ctx.translate(sx, sy);
      }

      // 1. Layered Cyber-Pixel Background Gradient (cached per stage & context)
      if (cachedCtx !== ctx || cachedStageIdx !== s.stageIndex || !cachedBgGrad || !cachedNebGrad) {
        cachedCtx = ctx;
        cachedStageIdx = s.stageIndex;
        const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        bg.addColorStop(0, stage.bgTop);
        bg.addColorStop(0.55, stage.bgMid);
        bg.addColorStop(1, stage.bgBot);
        cachedBgGrad = bg;

        const neb = ctx.createRadialGradient(
          CANVAS_W / 2,
          140,
          24,
          CANVAS_W / 2,
          180,
          340
        );
        neb.addColorStop(0, stage.accentGlow);
        neb.addColorStop(1, 'rgba(10, 12, 28, 0)');
        cachedNebGrad = neb;

        const barW = 340;
        const barX = Math.floor((CANVAS_W - barW) / 2);
        const hp = ctx.createLinearGradient(barX, 22, barX + barW, 22);
        hp.addColorStop(0, '#f43f5e');
        hp.addColorStop(0.5, '#fb7185');
        hp.addColorStop(1, '#fbbf24');
        cachedHpGrad = hp;
      }
      ctx.fillStyle = cachedBgGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle radial nebula glow behind upper playfield
      ctx.fillStyle = cachedNebGrad;
      ctx.fillRect(WALL_T, WALL_T, CANVAS_W - WALL_T * 2, CANVAS_H - WALL_T);

      // Subtle neon pixel grid
      ctx.strokeStyle = stage.gridColor;
      ctx.lineWidth = 1;
      for (let gx = WALL_T + 28; gx < CANVAS_W - WALL_T; gx += 34) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, WALL_T);
        ctx.lineTo(gx + 0.5, CANVAS_H);
        ctx.stroke();
      }
      for (let gy = WALL_T + 28; gy < CANVAS_H; gy += 34) {
        ctx.beginPath();
        ctx.moveTo(WALL_T, gy + 0.5);
        ctx.lineTo(CANVAS_W - WALL_T, gy + 0.5);
        ctx.stroke();
      }

      // Twinkling pixel stars
      const tSec = now * 0.001;
      for (const st of s.stars) {
        const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * st.speed + st.phase));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = st.color;
        ctx.fillRect(Math.round(st.x), Math.round(st.y), st.size, st.size);
      }
      ctx.globalAlpha = 1;

      // 2. Crisp Neon Arena Border Walls (layered radial & solid glow)
      ctx.fillStyle = '#090b19';
      ctx.fillRect(0, 0, WALL_T, CANVAS_H);
      ctx.fillRect(CANVAS_W - WALL_T, 0, WALL_T, CANVAS_H);
      ctx.fillRect(0, 0, CANVAS_W, WALL_T);

      // Outer translucent glow strips inside walls
      ctx.fillStyle = stage.accentGlow;
      ctx.fillRect(WALL_T, WALL_T, 4, CANVAS_H - WALL_T);
      ctx.fillRect(CANVAS_W - WALL_T - 4, WALL_T, 4, CANVAS_H - WALL_T);
      ctx.fillRect(WALL_T, WALL_T, CANVAS_W - WALL_T * 2, 4);

      // Razor 2px inner neon rim
      ctx.fillStyle = stage.accentHex;
      ctx.fillRect(WALL_T - 2, WALL_T - 2, 2, CANVAS_H - WALL_T + 2);
      ctx.fillRect(CANVAS_W - WALL_T, WALL_T - 2, 2, CANVAS_H - WALL_T + 2);
      ctx.fillRect(WALL_T - 2, WALL_T - 2, CANVAS_W - WALL_T * 2 + 4, 2);

      // 3. Boss HP Bar (Stage 5)
      const boss = s.bricks.find((b) => b.kind === 'boss');
      if (boss) {
        const barW = 340;
        const barH = 14;
        const barX = Math.floor((CANVAS_W - barW) / 2);
        const barY = 22;
        const ratio = clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);

        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        drawRoundedRectPath(ctx, barX - 3, barY - 3, barW + 6, barH + 6, 6);
        ctx.fill();

        ctx.fillStyle = cachedHpGrad ?? '#fb7185';
        drawRoundedRectPath(ctx, barX, barY, Math.max(4, barW * ratio), barH, 4);
        ctx.fill();

        // Highlight top strip
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(barX + 2, barY + 2, Math.max(0, barW * ratio - 4), 3);

        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 1.5;
        drawRoundedRectPath(ctx, barX - 2, barY - 2, barW + 4, barH + 4, 5);
        ctx.stroke();

        ctx.fillStyle = '#fff1f2';
        ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `★ 暗影机甲首领核心  HP ${boss.hp}/${boss.maxHp}`,
          CANVAS_W / 2,
          barY + barH / 2 + 0.5
        );
      }

      // 4. Bricks with Glowing Neon Bevels & Custom Details
      for (const brick of s.bricks) {
        const scale = 0.5 + 0.5 * brick.spawnAnim;
        const bw = brick.w * scale;
        const bh = brick.h * scale;
        const bx = brick.x + (brick.w - bw) / 2;
        const by = brick.y + (brick.h - bh) / 2;

        // Soft outer halo rect for crisp neon glow
        ctx.fillStyle = brick.glowRgba;
        ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);

        // Dark outer pixel outline
        ctx.fillStyle = '#090d1a';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);

        // Main brick body gradient (cached per context + color/height, translated into place)
        const bhKey = Math.max(1, Math.round(bh));
        const bGrad =
          brick.hitFlash > 0.35
            ? getCachedBreakoutLinearGrad(ctx, `bf:${bhKey}:${brick.highlight}`, 0, bhKey, [
                [0, '#ffffff'],
                [1, brick.highlight],
              ])
            : getCachedBreakoutLinearGrad(
                ctx,
                `b:${bhKey}:${brick.highlight}:${brick.color}:${brick.dark}`,
                0,
                bhKey,
                [
                  [0, brick.highlight],
                  [0.26, brick.color],
                  [1, brick.dark],
                ]
              );
        ctx.save();
        try {
          ctx.translate(bx, by);
          ctx.fillStyle = bGrad;
          ctx.fillRect(0, 0, bw, bh);
        } finally {
          ctx.restore();
        }

        // Top & left bright bevel
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fillRect(bx + 1, by + 1, bw - 2, 2);
        ctx.fillRect(bx + 1, by + 1, 2, bh - 2);

        // Bottom & right deep bevel
        ctx.fillStyle = 'rgba(9, 13, 26, 0.45)';
        ctx.fillRect(bx + 1, by + bh - 3, bw - 2, 2);
        ctx.fillRect(bx + bw - 3, by + 1, 2, bh - 2);

        // Special brick type visual identity
        if (brick.kind === 'bumper') {
          // Indestructible Chrome Bumper rivets + metallic diagonal stripe
          ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.fillRect(bx + 6, by + 4, bw - 12, 3);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(bx + 4, by + 4, 3, 3);
          ctx.fillRect(bx + bw - 7, by + 4, 3, 3);
          ctx.fillRect(bx + 4, by + bh - 7, 3, 3);
          ctx.fillRect(bx + bw - 7, by + bh - 7, 3, 3);
        } else if (brick.kind === 'tnt') {
          // Pulsing TNT hazard glyph
          const pulse = 0.65 + 0.35 * Math.sin(tSec * 7 + brick.id);
          ctx.fillStyle = `rgba(254, 240, 138, ${pulse})`;
          ctx.fillRect(bx + 3, by + 3, 4, 4);
          ctx.fillRect(bx + bw - 7, by + 3, 4, 4);
          ctx.fillStyle = '#fef08a';
          ctx.font = '900 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('TNT', bx + bw / 2, by + bh / 2 + 0.5);
        } else if (brick.kind === 'prism') {
          // Gliding Prism diamond core
          const cx = bx + bw / 2;
          const cy = by + bh / 2;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(cx, cy - 6);
          ctx.lineTo(cx + 10, cy);
          ctx.lineTo(cx, cy + 6);
          ctx.lineTo(cx - 10, cy);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(cx - 3, cy - 2, 6, 4);
        } else if (brick.kind === 'boss') {
          // Shadow Mecha Boss Core with glowing visor eyes & reactor
          const cx = bx + bw / 2;
          const cy = by + bh / 2;
          // Boss charging aura (cached unit-radius radial gradient)
          if (s.bossChargeTime > 0) {
            const chargeR = 64 + s.bossChargeTime * 22;
            const cRad = getCachedBreakoutRadialGrad(ctx, 'boss:charge', 0.14, 1, [
              [0, 'rgba(232, 121, 249, 1)'],
              [1, 'rgba(232, 121, 249, 0)'],
            ]);
            ctx.save();
            try {
              ctx.globalAlpha *= Math.min(1, 0.42 * s.bossChargeTime);
              ctx.translate(cx, cy);
              ctx.scale(chargeR, chargeR);
              ctx.fillStyle = cRad;
              ctx.fillRect(-90 / chargeR, -50 / chargeR, 180 / chargeR, 100 / chargeR);
            } finally {
              ctx.restore();
            }
          }
          // Mecha armor plates
          ctx.fillStyle = '#1e1b4b';
          ctx.fillRect(bx + 8, by + 6, bw - 16, bh - 12);
          // Glowing crimson/amber twin eyes
          const angry = brick.hp <= brick.maxHp * 0.5;
          const eyeColor = angry ? '#fde047' : '#38bdf8';
          ctx.fillStyle = eyeColor;
          ctx.fillRect(bx + 20, by + 13, 16, 8);
          ctx.fillRect(bx + bw - 36, by + 13, 16, 8);
          // Central pulsing energy reactor
          const corePulse = 0.7 + 0.3 * Math.sin(tSec * 9);
          ctx.fillStyle = angry ? '#ef4444' : '#e879f9';
          ctx.fillRect(cx - 12, cy - 8, 24, 16);
          ctx.fillStyle = `rgba(255, 255, 255, ${corePulse})`;
          ctx.fillRect(cx - 6, cy - 4, 12, 8);
          // Mini crown pips on top
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(cx - 14, by - 4, 6, 4);
          ctx.fillRect(cx - 3, by - 6, 6, 6);
          ctx.fillRect(cx + 8, by - 4, 6, 4);
        } else if (brick.kind === 'shield') {
          // Energy shield horizontal scan bars
          ctx.fillStyle = 'rgba(243, 232, 255, 0.55)';
          ctx.fillRect(bx + 6, by + Math.floor(bh / 2) - 1, bw - 12, 2);
        } else {
          // Specular glossy dot on standard/reinforced/armored bricks
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.fillRect(bx + 5, by + 4, 6, 2);
        }

        // Progressive pixel crack lines on multi-HP damaged bricks
        if (!brick.indestructible && brick.kind !== 'boss' && brick.maxHp > 1 && brick.hp < brick.maxHp) {
          ctx.fillStyle = '#090d1a';
          const dmgRatio = 1 - brick.hp / brick.maxHp;
          ctx.fillRect(bx + bw * 0.35, by + 4, 2, 6);
          ctx.fillRect(bx + bw * 0.35 + 2, by + 9, 4, 2);
          ctx.fillRect(bx + bw * 0.35 + 6, by + 11, 2, 6);
          if (dmgRatio >= 0.6) {
            ctx.fillRect(bx + bw * 0.68, by + 5, 2, 7);
            ctx.fillRect(bx + bw * 0.68 - 4, by + 11, 4, 2);
            ctx.fillRect(bx + bw * 0.68 - 4, by + 13, 2, 5);
          }
        }
      }

      // 5. Falling Power-Up Capsules
      for (const drop of s.drops) {
        const meta = POWERUP_META[drop.type];
        const pw = 42;
        const ph = 18;
        const px = drop.x - pw / 2;
        const py = drop.y - ph / 2;

        // Radial glow aura (cached origin-centered gradient)
        const aura = getCachedBreakoutRadialGrad(ctx, `dropAura:${meta.glowRgba}`, 4, 26, [
          [0, meta.glowRgba],
          [1, 'rgba(0,0,0,0)'],
        ]);
        ctx.save();
        try {
          ctx.translate(drop.x, drop.y);
          ctx.fillStyle = aura;
          ctx.fillRect(-26, -26, 52, 52);
        } finally {
          ctx.restore();
        }

        // Capsule body (cached per context + powerup palette)
        const pGrad = getCachedBreakoutLinearGrad(
          ctx,
          `drop:${ph}:${meta.light}:${meta.color}:${meta.dark}`,
          0,
          ph,
          [
            [0, meta.light],
            [0.35, meta.color],
            [1, meta.dark],
          ]
        );
        ctx.save();
        try {
          ctx.translate(px, py);
          ctx.fillStyle = pGrad;
          drawRoundedRectPath(ctx, 0, 0, pw, ph, 9);
          ctx.fill();
        } finally {
          ctx.restore();
        }

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        drawRoundedRectPath(ctx, px, py, pw, ph, 9);
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.shortLabel, drop.x, drop.y + 0.5);
      }

      // 6. Twin Neon Laser Bolts
      for (const bolt of s.lasers) {
        ctx.fillStyle = 'rgba(232, 121, 249, 0.35)';
        ctx.fillRect(bolt.x - 4, bolt.y - 2, 8, 16);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(bolt.x - 2, bolt.y, 4, 12);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bolt.x - 1, bolt.y + 1, 2, 10);
      }

      // 7. Furry-Paw Neon Paddle
      const kickY = s.paddleBounceKick * 3;
      const py = PADDLE_Y + kickY;
      const px = s.paddleX;
      const pw = s.paddleW;
      const ph = PADDLE_H;

      // Core energy accent based on active buff
      let coreColor = '#38bdf8';
      let coreLight = '#bae6fd';
      let coreGlow = 'rgba(56, 189, 248, 0.35)';
      if (s.laserTimer > 0) {
        coreColor = '#e879f9';
        coreLight = '#f5d0fe';
        coreGlow = 'rgba(232, 121, 249, 0.38)';
      } else if (s.wideTimer > 0) {
        coreColor = '#34d399';
        coreLight = '#a7f3d0';
        coreGlow = 'rgba(52, 211, 153, 0.36)';
      } else if (s.magnetTimer > 0) {
        coreColor = '#22d3ee';
        coreLight = '#cffafe';
        coreGlow = 'rgba(34, 211, 238, 0.38)';
      }

      // Magnetic field arcs above paddle when magnet is active
      if (s.magnetTimer > 0) {
        const pulse = 0.45 + 0.35 * Math.sin(tSec * 10);
        ctx.strokeStyle = `rgba(34, 211, 238, ${pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 18, py - 5);
        ctx.quadraticCurveTo(px + pw / 2, py - 13, px + pw - 18, py - 5);
        ctx.stroke();
      }

      // Paddle underglow gradient (cached unit-radius radial gradient)
      const padGlowR = Math.max(1, pw * 0.65);
      const padGlow = getCachedBreakoutRadialGrad(ctx, `padGlow:${coreGlow}`, 0.14, 1, [
        [0, coreGlow],
        [1, 'rgba(0,0,0,0)'],
      ]);
      ctx.save();
      try {
        ctx.translate(px + pw / 2, py + ph / 2);
        ctx.scale(padGlowR, padGlowR);
        ctx.fillStyle = padGlow;
        ctx.fillRect(
          -(pw / 2 + 18) / padGlowR,
          -(ph / 2 + 14) / padGlowR,
          (pw + 36) / padGlowR,
          (ph + 28) / padGlowR
        );
      } finally {
        ctx.restore();
      }

      // Twin Laser Turrets mounted on paddle shoulders
      if (s.laserTimer > 0) {
        const leftTurret = px + 9;
        const rightTurret = px + pw - 15;
        ctx.fillStyle = '#f5d0fe';
        ctx.fillRect(leftTurret, py - 7, 6, 8);
        ctx.fillRect(rightTurret, py - 7, 6, 8);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(leftTurret + 1, py - 9, 4, 4);
        ctx.fillRect(rightTurret + 1, py - 9, 4, 4);
      }

      // Main metallic neon chassis (cached per context + paddle height)
      const padGrad = getCachedBreakoutLinearGrad(ctx, `pad:${ph}`, 0, ph, [
        [0, '#475569'],
        [0.45, '#1e293b'],
        [1, '#0f172a'],
      ]);
      ctx.save();
      try {
        ctx.translate(px, py);
        ctx.fillStyle = padGrad;
        drawRoundedRectPath(ctx, 0, 0, pw, ph, 8);
        ctx.fill();
      } finally {
        ctx.restore();
      }

      // Glowing Energy Core bar inside paddle (cached per context + width + buff color)
      const coreW = Math.max(30, pw - 42);
      const coreX = px + (pw - coreW) / 2;
      const coreWKey = Math.max(1, Math.round(coreW));
      const coreGrad = getCachedBreakoutLinearGrad(
        ctx,
        `core:${coreWKey}:${coreColor}:${coreLight}`,
        coreWKey,
        0,
        [
          [0, coreColor],
          [0.5, coreLight],
          [1, coreColor],
        ]
      );
      ctx.save();
      try {
        ctx.translate(coreX, py + 4);
        ctx.fillStyle = coreGrad;
        drawRoundedRectPath(ctx, 0, 0, coreW, ph - 8, 4);
        ctx.fill();
      } finally {
        ctx.restore();
      }

      // Cute Furry-Paw Bumper Caps on both ends (using character fur & skin/pad colors!)
      const furColor =
        character.hairColor && character.hairColor !== 'native' ? character.hairColor : '#f97316';
      const padPink =
        character.skinColor && character.skinColor !== 'native' ? character.skinColor : '#fbcfe8';
      const drawPawCap = (capX: number, isRight: boolean) => {
        ctx.fillStyle = furColor;
        drawRoundedRectPath(ctx, capX, py - 1, 18, ph + 2, 7);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        drawRoundedRectPath(ctx, capX, py - 1, 18, ph + 2, 7);
        ctx.stroke();

        // Main paw pad + 3 tiny toe beans!
        const cx = capX + (isRight ? 10 : 8);
        ctx.fillStyle = padPink;
        ctx.fillRect(cx - 3, py + 7, 6, 5);
        ctx.fillRect(cx - 5, py + 3, 2, 2);
        ctx.fillRect(cx - 1, py + 2, 2, 2);
        ctx.fillRect(cx + 3, py + 3, 2, 2);
      };
      drawPawCap(px, false);
      drawPawCap(px + pw - 18, true);

      // Top highlight rim on paddle chassis
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(px + 20, py + 1, pw - 40, 2);

      // 8. Balls + Pixel Trails + Aim Guide
      const isFire = s.fireTimer > 0;
      for (const ball of s.balls) {
        // Aim guide when ball is stuck on paddle
        if (ball.stuckToPaddle && (s.phase === 'playing' || s.phase === 'ready')) {
          ctx.save();
          try {
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
            ctx.lineWidth = 2;
            ctx.setLineDash(DASH_4_5);
            ctx.beginPath();
            ctx.moveTo(ball.x, ball.y);
            ctx.lineTo(
              ball.x + Math.cos(ball.launchAngle) * 72,
              ball.y + Math.sin(ball.launchAngle) * 72
            );
            ctx.stroke();
          } finally {
            ctx.restore();
          }
        }

        // Pixelated shrinking trail
        for (let i = 0; i < ball.trail.length; i++) {
          const tp = ball.trail[i];
          const frac = (i + 1) / (ball.trail.length + 1);
          const sz = Math.max(2, Math.round(ball.radius * 1.45 * frac));
          ctx.globalAlpha = frac * 0.45;
          ctx.fillStyle = isFire ? (i % 2 === 0 ? '#fb923c' : '#fde047') : '#38bdf8';
          ctx.fillRect(Math.round(tp.x - sz / 2), Math.round(tp.y - sz / 2), sz, sz);
        }
        ctx.globalAlpha = 1;

        // Radial glow behind ball (pre-rendered sprite avoids per-ball gradient allocations)
        const auraSprite = isFire ? fireBallAuraSprite : normalBallAuraSprite;
        if (auraSprite && auraSprite.width > 0 && auraSprite.height > 0) {
          ctx.drawImage(
            auraSprite,
            ball.x - auraSprite.width / 2,
            ball.y - auraSprite.height / 2
          );
        }

        // Crisp ball core
        ctx.fillStyle = isFire ? '#f97316' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isFire ? '#fef08a' : '#e0f2fe';
        ctx.beginPath();
        ctx.arc(ball.x - 1, ball.y - 1, ball.radius * 0.68, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(ball.x - 3), Math.round(ball.y - 3), 3, 3);
      }

      // 9. Pixel Debris Particles
      for (const p of s.particles) {
        const alpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#090d1a';
        ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, p.size + 2, p.size + 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // 10. High-Juice Pixelfx Kinetic Bursts + Koi-Density Micro-Pixel Particles
      for (const fx of s.fxList) {
        drawPixelfxEffect(ctx, fx, now);
      }
      renderKoiParticles(ctx, s.koiParticles, now);

      // 11. Floating Pixel Score & Power-Up Texts
      for (const fl of s.floaters) {
        const alpha = clamp(fl.life / fl.maxLife, 0, 1);
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          ctx.font = `900 ${Math.max(10, Math.round(12 * fl.scale))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#090d1a';
          ctx.fillText(fl.text, Math.round(fl.x) + 1.5, Math.round(fl.y) + 1.5);
          ctx.fillStyle = fl.color;
          ctx.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
        } finally {
          ctx.restore();
        }
      }

      // 12. Subtle Impact Screen Flash
      if (s.flashAlpha > 0 && !reducedMotion) {
        ctx.globalAlpha = s.flashAlpha;
        ctx.fillStyle = s.flashColor;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.globalAlpha = 1;
      }

      // Launch prompt banner when ball is waiting on paddle during active play
      if (s.phase === 'playing' && s.balls.some((b) => b.stuckToPaddle)) {
        const pulse = 0.65 + 0.35 * Math.sin(tSec * 6);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        drawRoundedRectPath(ctx, CANVAS_W / 2 - 118, 396, 236, 26, 13);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
        ctx.lineWidth = 1.2;
        drawRoundedRectPath(ctx, CANVAS_W / 2 - 118, 396, 236, 26, 13);
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const isTouchOrNarrow =
          typeof window !== 'undefined' &&
          (window.innerWidth < 768 || isCoarsePointerRef.current);
        ctx.fillText(
          isTouchOrNarrow ? '轻触画面发射弹球' : '按 Space 或点击画面发射弹球',
          CANVAS_W / 2,
          409
        );
        ctx.globalAlpha = 1;
      }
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
          renderScene(now);
          return;
        }

        pausedFrameDrawn = false;
        const dt = Math.min(0.035, Math.max(0, (now - lastTime) / 1000));
        lastTime = now;

        if (dt > 0) stepSimulation(dt);
        renderScene(now);

        if (!document.hidden && s.phase === 'playing' && now - s.lastHudSyncAt > 100) {
          s.lastHudSyncAt = now;
          syncHudNow();
        }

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

    stopLoopRef.current = stopLoop;
    wakeLoopRef.current = startLoop;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleResize = () => {
      pausedFrameDrawn = false;
      startLoop();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('resize', handleResize);
    if (!document.hidden && !occludedRef.current) {
      startLoop();
    }

    return () => {
      disposed = true;
      stopLoopRef.current = null;
      wakeLoopRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', handleResize);
      stopLoop();
      if (normalBallAuraSprite) {
        normalBallAuraSprite.width = 0;
        normalBallAuraSprite.height = 0;
      }
      if (fireBallAuraSprite) {
        fireBallAuraSprite.width = 0;
        fireBallAuraSprite.height = 0;
      }
    };
  }, [
    open,
    character.hairColor,
    character.skinColor,
    allocId,
    createStuckBall,
    fireLasers,
    getBallSpeed,
    launchStuckBalls,
    playSfx,
    spawnDebris,
    spawnFloater,
    spawnPixelfx,
    syncHudNow,
    triggerShake,
    updateBestIfNeeded,
  ]);

  const handleCanvasPointerMove = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const scaleX = CANVAS_W / rect.width;
    const s = stateRef.current;
    s.mouseTargetX = clamp((clientX - rect.left) * scaleX, WALL_T, CANVAS_W - WALL_T);
    s.mouseActive = true;
  };

  if (!open) return null;

  const currentStage = STAGES[hud.stageIndex] ?? STAGES[0];
  const maxUnlockedIdx = Math.min(STAGES.length - 1, Math.max(0, best.maxStage - 1));
  const runRank = computeBreakoutRank(hud.score, hud.stageIndex, hud.loop, hud.phase);
  const runRankStyle = BREAKOUT_RANK_STYLES[runRank];

  return (
    <div
      data-px-theme="arcade"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞霓虹像素打砖块"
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
        className="px-modal max-h-[96dvh] w-full max-w-[960px] text-slate-100 h-[min(94dvh,720px)] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Top Header */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-3 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="breakout" size={24} className="!h-6 !w-6 shrink-0 sm:!h-7 sm:!w-7" />
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              福瑞霓虹像素打砖块
            </h2>
            <span className="px-plate hidden shrink-0 items-center gap-1 text-[10px] sm:inline-flex">
              <PixelUiIcon name={currentStage.icon} size={11} />
              <span>
                {hud.loop > 0 ? `无尽 Loop+${hud.loop + 1}` : `第 ${currentStage.number}/5 关`}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="px-plate hidden py-1 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={14} />
              <span>{walletCoins}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                togglePause();
              }}
              disabled={hud.phase !== 'playing' && hud.phase !== 'paused'}
              className="px-btn shrink-0 px-2 py-1 text-[11px] max-sm:w-[28px] max-sm:px-0 disabled:opacity-40"
              title="暂停 / 继续 (P)"
              aria-label={hud.phase === 'paused' ? '继续游戏 (P)' : '暂停游戏 (P)'}
            >
              {hud.phase === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {hud.phase === 'paused' ? '继续' : '暂停'}
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
              </span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                startFreshRun(0);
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
              className="px-btn px-btn-icon"
              title={muted ? '开启音效' : '静音'}
              aria-label={muted ? '开启音效' : '静音'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-close"
              title="关闭 (Esc)"
              aria-label="关闭窗口"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Body: Canvas + Compact Side HUD */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2 sm:flex-row [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:p-1.5">
          {/* Playfield Canvas Container */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-1.5">
            <div className="px-arcade-stage relative min-h-0 w-full">
              <div
                className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#090b18] shadow-[4px_4px_0_0_#070412]"
                style={{ '--px-aspect': String(CANVAS_W / CANVAS_H) } as CSSProperties}
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onMouseMove={(e) => handleCanvasPointerMove(e.clientX)}
                  onTouchStart={(e) => {
                    if (e.touches[0]) handleCanvasPointerMove(e.touches[0].clientX);
                  }}
                  onTouchMove={(e) => {
                    if (e.touches[0]) handleCanvasPointerMove(e.touches[0].clientX);
                  }}
                  onClick={handlePrimaryAction}
                  className="block h-full w-full cursor-crosshair select-none touch-none"
                />
              </div>

              {/* Ready / Title Overlay */}
              {hud.phase === 'ready' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2.5 text-center sm:p-4 [@media(max-height:480px)]:!p-2">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <PixelArcadeCartridgeIcon id="breakout" size={32} className="mb-1 sm:mb-1.5 [@media(max-height:480px)]:!hidden" />
                  <div className="px-plate mb-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] text-pink-200 sm:px-3 sm:text-[11px] [@media(max-height:480px)]:!mb-0.5 [@media(max-height:480px)]:!py-0">
                    <Sparkles className="h-3.5 w-3.5" />
                    <StorySpeakerPortrait
                      speakerId={resolvePlayerPortraitSpeakerId(character.species)}
                      speakerName={character.nickname}
                      size="xs"
                      className="!h-5 !w-5"
                    />
                    <span>{character.nickname} 的霓虹弹球挑战</span>
                  </div>
                  <h3 className="text-lg font-black tracking-wide text-white sm:text-3xl [@media(max-height:480px)]:!text-base [@media(max-height:480px)]:!leading-tight">
                    福瑞霓虹像素打砖块
                  </h3>
                  <p className="mt-1 max-w-md text-[11px] text-slate-300 sm:mt-1.5 sm:text-xs [@media(max-height:480px)]:!mt-0.5 [@media(max-height:480px)]:!text-[11px]">
                    5大渐进手工关卡 · 6种强力霓虹道具 · 连锁 TNT 爆破与机甲首领战！
                  </p>

                  {/* Quick Stage Selector */}
                  <div className="mt-2 flex flex-wrap justify-center gap-1 sm:mt-3.5 sm:gap-1.5 [@media(max-height:480px)]:!mt-1.5 [@media(max-height:480px)]:!gap-1">
                    {STAGES.map((st) => {
                      const unlocked = st.index <= maxUnlockedIdx;
                      return (
                        <button
                          key={st.index}
                          type="button"
                          disabled={!unlocked}
                          onClick={(e) => {
                            e.stopPropagation();
                            startFreshRun(st.index);
                          }}
                          className={`px-btn text-[11px] [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-1 ${
                            unlocked
                              ? ''
                              : 'cursor-not-allowed opacity-45'
                          }`}
                        >
                          <PixelUiIcon name={st.icon} size={13} />
                          <span>{st.number}关</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startFreshRun(0);
                    }}
                    className="px-btn px-btn-accent mt-2.5 px-5 py-2 text-xs sm:mt-4 sm:px-6 sm:py-2.5 sm:text-sm [@media(max-height:480px)]:!mt-2 [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!px-4 [@media(max-height:480px)]:!py-1 [@media(max-height:480px)]:!text-xs"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>开始挑战（第 1 关）</span>
                  </button>

                  <p className="mt-1.5 text-[10px] text-slate-400 sm:mt-2.5 sm:text-[11px] [@media(max-height:480px)]:!hidden">
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      鼠标滑动 / A·D / ←·→ 控制毛爪滑板 · Space 发射弹球与双炮
                    </span>
                    <span className="md:hidden [@media(pointer:coarse)]:inline">
                      指尖滑动控制毛爪滑板 · 轻触画面发射弹球与双炮
                    </span>
                  </p>
                  </div>
                </div>
              )}

              {/* Pause Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2.5 text-center sm:p-4">
                  <div className="px-card m-auto flex max-w-sm flex-col items-center bg-[#120d26]/95 px-5 py-4 shadow-[4px_4px_0_0_#070412] sm:px-6 sm:py-5">
                    <div className="mb-1.5 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#2c1140] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-cyan-200" />
                    </div>
                    <h3 className="mt-0.5 text-lg font-black tracking-wide text-white">
                      游戏已暂停
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> · [P] 继续 · [R] 重开</span>
                    </h3>
                    <p className="mt-1 inline-flex items-center justify-center gap-1 text-xs text-slate-300">
                      <span>当前关卡：</span>
                      <PixelUiIcon name={currentStage.icon} size={13} />
                      <span>
                        {currentStage.name} · 得分 {hud.score.toLocaleString()}
                      </span>
                    </p>
                    <div className="mt-4 flex gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePause();
                        }}
                        className="px-btn px-btn-accent px-5 py-2 text-xs"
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
                          startFreshRun(0);
                        }}
                        className="px-btn px-4 py-2 text-xs"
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
              )}

              {/* Stage Clear Overlay */}
              {hud.phase === 'stageClear' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-1.5 flex h-12 w-12 items-center justify-center border-2 border-[#1c1018] bg-[#2c1140] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <PixelUiIcon name="sparkle" size={28} />
                  </div>
                  <h3 className="mt-1 text-2xl font-black text-cyan-200">
                    {currentStage.name} 通关！
                  </h3>
                  <div className="mt-2 flex items-center gap-3 text-xs font-bold">
                    <span className="px-plate inline-flex items-center gap-1 px-3 py-1 text-amber-200">
                      <PixelUiIcon name="honey" size={14} />
                      <span>获得 +{hud.lastRewardCoins} 蜜罐币</span>
                    </span>
                    <span className="px-plate px-3 py-1 text-cyan-200">
                      总分 {hud.score}
                    </span>
                  </div>
                  {hud.coinSaveFailed && (
                    <div className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-rose-400 px-3 py-1 text-[11px] font-bold text-rose-200">
                      <span>× 账本存储写入失败，本关蜜罐币暂未入账，请释放存储空间后重试</span>
                    </div>
                  )}
                  {hud.bestSaveFailed && (
                    <div
                      role="alert"
                      className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-amber-400 px-3 py-1 text-[11px] font-bold text-amber-200"
                    >
                      <span>⚠ 浏览器存储空间不足，本次最高纪录与关卡进度未能写入本地存档</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      advanceNextStage();
                    }}
                    className="px-btn px-btn-accent mt-4 px-6 py-2.5 text-sm"
                  >
                    <Zap className="h-4 w-4 fill-current" />
                    <span>
                      {hud.stageIndex < STAGES.length - 1
                        ? `进入第 ${hud.stageIndex + 2} 关：${STAGES[hud.stageIndex + 1].name}`
                        : `进入无尽 Loop+${hud.loop + 2}！`}
                    </span>
                  </button>
                  </div>
                </div>
              )}

              {/* Full 5-Stage Victory Overlay */}
              {hud.phase === 'victory' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#120922]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-2 flex items-center justify-center gap-3">
                    <div
                      className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center border-2 bg-gradient-to-br shadow-[3px_3px_0_0_#070412] ${runRankStyle.badgeClass}`}
                    >
                      <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">
                        RANK
                      </span>
                      <span className="font-mono text-3xl font-black leading-none">{runRank}</span>
                    </div>
                    <div className="text-left">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-plate inline-flex items-center gap-1 border-amber-300 px-2 py-0.5 text-[10px] text-amber-200">
                          <PixelUiIcon name="crown" size={12} />
                          <span>{runRankStyle.subtitle}</span>
                        </span>
                        {hud.isNewBest && (
                          <span className="inline-flex items-center gap-1 border-2 border-yellow-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-[2px_2px_0_0_#070412]">
                            ★ 刷新最高纪录!
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-xl font-black text-amber-200 sm:text-2xl">
                        全 5 关制霸！暗影机甲首领已击破！
                      </h3>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    最终得分 <strong className="text-white">{hud.score.toLocaleString()}</strong> · 最高连击{' '}
                    <strong className="text-pink-300">{hud.maxCombo}x</strong> · 本关奖励{' '}
                    <strong className="inline-flex items-center gap-0.5 align-bottom text-amber-300">
                      <span>+{hud.lastRewardCoins}</span>
                      <PixelUiIcon name="honey" size={13} />
                    </strong>
                  </p>
                  {hud.coinSaveFailed && (
                    <div className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-rose-400 px-3 py-1 text-[11px] font-bold text-rose-200">
                      <span>× 账本存储写入失败，本关蜜罐币暂未入账，请释放存储空间后重试</span>
                    </div>
                  )}
                  {hud.bestSaveFailed && (
                    <div
                      role="alert"
                      className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-amber-400 px-3 py-1 text-[11px] font-bold text-amber-200"
                    >
                      <span>⚠ 浏览器存储空间不足，本次最高纪录与关卡进度未能写入本地存档</span>
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startEndlessLoop();
                      }}
                      className="px-btn px-btn-accent px-5 py-2 text-xs"
                    >
                      <Zap className="h-4 w-4" />
                      <span>继续挑战无尽 Loop+ (+1命)</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startFreshRun(0);
                      }}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        重新从第 1 关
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

              {/* Game Over Overlay */}
              {hud.phase === 'gameover' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#180a16]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-2 flex items-center justify-center gap-3">
                    <div
                      className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center border-2 bg-gradient-to-br shadow-[3px_3px_0_0_#070412] ${runRankStyle.badgeClass}`}
                    >
                      <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">
                        RANK
                      </span>
                      <span className="font-mono text-3xl font-black leading-none">{runRank}</span>
                    </div>
                    <div className="text-left">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-plate inline-flex items-center gap-1 px-2 py-0.5 text-[10px] text-rose-200">
                          <PixelUiIcon name="skull" size={12} />
                          <span>{runRankStyle.subtitle}</span>
                        </span>
                        {hud.isNewBest && (
                          <span className="inline-flex items-center gap-1 border-2 border-yellow-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-[2px_2px_0_0_#070412]">
                            ★ 刷新最高纪录!
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-xl font-black text-rose-200 sm:text-2xl">
                        弹球能量耗尽
                      </h3>
                    </div>
                  </div>
                  <p className="mt-1 inline-flex flex-wrap items-center justify-center gap-1 text-xs text-slate-300">
                    <span>止步于</span>
                    <PixelUiIcon name={currentStage.icon} size={13} />
                    <span>
                      {currentStage.name}
                      {hud.loop > 0 ? ` (Loop+${hud.loop + 1})` : ''} · 得分{' '}
                    </span>
                    <strong className="text-white">{hud.score.toLocaleString()}</strong>
                    <span>· 最高连击</span>
                    <strong className="text-cyan-300">{hud.maxCombo}x</strong>
                  </p>
                  {hud.lastRewardCoins > 0 && (
                    <div className="px-plate mt-2 inline-flex items-center gap-1 px-3 py-1 text-xs text-amber-200">
                      <PixelUiIcon name="honey" size={14} />
                      <span>
                        结算奖励 +{hud.lastRewardCoins} 蜜罐币（本局累计 +{hud.totalSessionCoins} 币）
                      </span>
                    </div>
                  )}
                  {hud.coinSaveFailed && (
                    <div className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-rose-400 px-3 py-1 text-[11px] font-bold text-rose-200">
                      <span>× 账本存储写入失败，本局蜜罐币暂未入账，请释放存储空间后重试</span>
                    </div>
                  )}
                  {hud.bestSaveFailed && (
                    <div
                      role="alert"
                      className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-amber-400 px-3 py-1 text-[11px] font-bold text-amber-200"
                    >
                      <span>⚠ 浏览器存储空间不足，本次最高纪录与关卡进度未能写入本地存档</span>
                    </div>
                  )}
                  <div className="mt-4 flex gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startFreshRun(0);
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

          {/* Right Compact Side Panel */}
          <div className="flex min-h-0 w-full shrink-0 flex-col gap-1.5 overflow-y-auto pr-0.5 max-sm:max-h-[34%] sm:w-[220px] md:w-[236px] [@media(max-height:480px)_and_(min-width:520px)]:!max-h-none [@media(max-height:480px)_and_(min-width:520px)]:w-[176px] [@media(max-height:480px)_and_(min-width:520px)]:gap-1">
            {/* Score & Lives Card */}
            <div className="px-card p-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--px-muted)]">当前得分</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                  <Trophy className="h-3 w-3" />
                  最高 {best.bestScore}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-xl font-black leading-tight tracking-tight text-white">
                {hud.score.toLocaleString()}
              </div>

              <div className="mt-1.5 flex items-center justify-between border-t-2 border-[var(--px-ink)] pt-1.5">
                <span className="text-[11px] font-bold text-[var(--px-muted)]">生命</span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: MAX_LIVES }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className={`h-3.5 w-3.5 transition ${
                        idx < hud.lives
                          ? 'fill-rose-500 text-rose-400'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-1 flex items-center justify-between text-[10px]">
                <span className="text-[var(--px-muted)]">
                  连击 <strong className="text-amber-300">{hud.combo}x</strong>
                </span>
                <span className="text-[var(--px-muted)]">
                  在场弹球 <strong className="text-cyan-300">{hud.ballCount}/{MAX_BALLS}</strong>
                </span>
              </div>
            </div>

            {/* Active Buff Timers */}
            <div className="px-card p-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="sparkle" size={11} />
                  <span>生效道具</span>
                </span>
                <span className="text-[10px] text-[var(--px-muted)]">
                  剩砖 {hud.bricksRemaining}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { key: 'wide', val: hud.buffs.wide, max: 12, meta: POWERUP_META.wide },
                    { key: 'fire', val: hud.buffs.fire, max: 8, meta: POWERUP_META.fire },
                    { key: 'laser', val: hud.buffs.laser, max: 10, meta: POWERUP_META.laser },
                    { key: 'magnet', val: hud.buffs.magnet, max: 14, meta: POWERUP_META.magnet },
                  ] as const
                ).map((item) => {
                  const active = item.val > 0.05;
                  const pct = active ? clamp((item.val / item.max) * 100, 0, 100) : 0;
                  return (
                    <div
                      key={item.key}
                      className={`border-2 px-1.5 py-1 transition ${
                        active
                          ? 'border-cyan-400 bg-[#1a1338]'
                          : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span className="inline-flex items-center gap-1 text-slate-100">
                          <PixelUiIcon name={item.meta.icon} size={11} />
                          <span>{item.meta.shortLabel}</span>
                        </span>
                        <span className="font-mono text-cyan-200">
                          {active ? `${item.val.toFixed(1)}s` : '--'}
                        </span>
                      </div>
                      <div className="px-bar mt-0.5 h-1">
                        <div
                          className="px-bar-fill transition-all duration-100"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: item.meta.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 6 Power-Ups Legend */}
            <div className="px-card p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-slate-300">
                <PixelUiIcon name="chest" size={11} />
                <span>6种掉落道具</span>
              </div>
              <div className="grid grid-cols-2 gap-x-1.5 gap-y-0.5 text-[10px] text-slate-300">
                {POWERUP_LIST.map((p) => (
                  <div key={p.type} className="flex items-center gap-1 truncate">
                    <PixelUiIcon name={p.icon} size={11} />
                    <span className="truncate font-semibold" style={{ color: p.light }}>
                      {p.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 5-Stage Roadmap */}
            <div className="px-card p-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="map" size={11} />
                  <span>关卡进度</span>
                </span>
                <span className="text-[10px] text-amber-300">最高第 {best.maxStage} 关</span>
              </div>
              <div className="space-y-0.5">
                {STAGES.map((st) => {
                  const isCurrent = st.index === hud.stageIndex;
                  const isCleared = st.index < hud.stageIndex || hud.loop > 0;
                  return (
                    <div
                      key={st.index}
                      className={`flex items-center justify-between gap-1 border px-1.5 py-0.5 text-[10px] font-bold ${
                        isCurrent
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : isCleared
                            ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                            : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1 truncate">
                        <PixelUiIcon name={st.icon} size={11} />
                        <span className="truncate">
                          {st.number}. {st.name}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-amber-300">
                        <span>+{st.clearCoins}</span>
                        <PixelUiIcon name="honey" size={10} />
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Hint Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5 text-[11px] text-[var(--px-muted)] [@media(max-height:480px)]:!hidden">
          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
            控制：<strong className="text-slate-200">鼠标移动</strong> /{' '}
            <strong className="text-slate-200">A·D</strong> /{' '}
            <strong className="text-slate-200">←·→</strong> ·{' '}
            <strong className="text-cyan-300">Space / 点击</strong> 发射弹球与双炮 ·{' '}
            <strong className="text-slate-200">P</strong> 暂停 ·{' '}
            <strong className="text-slate-200">Esc</strong> 退出
          </span>
          <span className="md:hidden [@media(pointer:coarse)]:inline">
            指尖滑动控板 · 轻触画面发射弹球与双炮
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300/90">
            <span>本局蜜罐币收益：+{hud.totalSessionCoins}</span>
            <PixelUiIcon name="honey" size={12} />
          </span>
        </div>
      </div>
    </div>
  );
}
