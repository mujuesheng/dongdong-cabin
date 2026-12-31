import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Flame,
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

const CANVAS_W = 600;
const CANVAS_H = 440;
const CELL = 20;
const GRID_COLS = CANVAS_W / CELL; // 30
const GRID_ROWS = CANVAS_H / CELL; // 22

const BEST_STORAGE_KEY = 'dongdong_neonsnake_best_v1';
const MAX_RUN_HONEY_COINS = 60;

const SNAKE_GRAD_CACHE_MAX = 128;
const snakeGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedSnakeGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  create: () => CanvasGradient
): CanvasGradient {
  let map = snakeGradCache.get(ctx);
  if (!map) {
    map = new Map();
    snakeGradCache.set(ctx, map);
  }
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size >= SNAKE_GRAD_CACHE_MAX) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  const grad = create();
  map.set(key, grad);
  return grad;
}

function fillSnakeRectBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  color: string
): void {
  const ox = Math.round(x);
  const oy = Math.round(y);
  const ow = Math.round(w);
  const oh = Math.round(h);
  const bt = Math.max(1, Math.round(t));
  if (ow <= 0 || oh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(ox, oy, ow, bt);
  if (oh > bt) {
    ctx.fillRect(ox, oy + oh - bt, ow, bt);
  }
  const sideH = oh - bt * 2;
  if (sideH > 0) {
    ctx.fillRect(ox, oy + bt, bt, sideH);
    if (ow > bt) {
      ctx.fillRect(ox + ow - bt, oy + bt, bt, sideH);
    }
  }
}

const DASH_6_4 = [6, 4];
const DASH_4_3 = [4, 3];
const DASH_EMPTY: number[] = [];

const FEVER_DURATION_SEC = 5.0;
const COMBO_WINDOW_SEC = 4.6;
const HONEY_LIFETIME_SEC = 10.5;
const STAR_LIFETIME_SEC = 9.0;
const TURBO_SPEED_MULT = 1.65;
const STAMINA_DRAIN_PER_SEC = 34;
const STAMINA_REGEN_PER_SEC = 21;
const STAMINA_REENGAGE_MIN = 15;

const LENGTH_MILESTONES: ReadonlyArray<{ length: number; baseCoins: number; label: string }> = [
  { length: 10, baseCoins: 4, label: '初露锋芒 (长度10)' },
  { length: 18, baseCoins: 7, label: '霓虹游龙 (长度18)' },
  { length: 28, baseCoins: 12, label: '星穹霸主 (长度28)' },
  { length: 40, baseCoins: 18, label: '传说长蛇 (长度40)' },
  { length: 55, baseCoins: 28, label: '极光神话 (长度55)' },
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ArenaId = 'meadow' | 'portal' | 'cyber' | 'abyss';
type GamePhase = 'ready' | 'playing' | 'paused' | 'gameover';
type FoodKind = 'berry' | 'honey' | 'star';

interface ArcadeHonorGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  badgeClass: string;
  letterClass: string;
}

function getSnakeHonorGrade(score: number): ArcadeHonorGrade {
  if (score >= 1800) {
    return {
      grade: 'S',
      title: '极光游龙',
      badgeClass: 'border-amber-300 bg-[#3a2408] text-amber-200',
      letterClass: 'border-amber-200 bg-amber-400 text-[#1c1004]',
    };
  }
  if (score >= 900) {
    return {
      grade: 'A',
      title: '霓虹猎手',
      badgeClass: 'border-cyan-300 bg-[#0b2638] text-cyan-200',
      letterClass: 'border-cyan-200 bg-cyan-400 text-[#051824]',
    };
  }
  if (score >= 350) {
    return {
      grade: 'B',
      title: '星穹快蛇',
      badgeClass: 'border-emerald-400 bg-[#0a2b20] text-emerald-200',
      letterClass: 'border-emerald-200 bg-emerald-400 text-[#041a12]',
    };
  }
  return {
    grade: 'C',
    title: '初入霓虹',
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

interface GridPoint {
  x: number;
  y: number;
}

interface PortalPair {
  id: 'A' | 'B';
  a: GridPoint;
  b: GridPoint;
  outerColor: string;
  coreColor: string;
  glowRgba: string;
}

interface ArenaMeta {
  id: ArenaId;
  icon: PixelUiIconName;
  shortName: string;
  name: string;
  badge: string;
  subtitle: string;
  wrapWalls: boolean;
  baseStepSec: number;
  minStepSec: number;
  coinMult: number;
  comboFeverEnabled: boolean;
  goldenBurstEvery: number; // 0 = disabled
  bgTop: string;
  bgBot: string;
  gridLine: string;
  borderOuter: string;
  borderInner: string;
  accentHex: string;
  accentSecondary: string;
  accentSoftRgba: string;
  obstacleFill: string;
  obstacleHighlight: string;
  obstacleGlowRgba: string;
  obstacles: ReadonlyArray<GridPoint>;
  portals: ReadonlyArray<PortalPair>;
}

interface ArenaBest {
  bestScore: number;
  maxLength: number;
}

type SnakeBestStore = Record<ArenaId, ArenaBest>;

interface FoodItem {
  id: number;
  x: number;
  y: number;
  kind: FoodKind;
  spawnTime: number;
  life: number; // <= 0 for permanent normal berry, > 0 for timed specials
  maxLife: number;
}

interface TrailParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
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

interface HudSnapshot {
  phase: GamePhase;
  arenaId: ArenaId;
  score: number;
  length: number;
  stamina: number;
  boosting: boolean;
  feverTime: number;
  combo: number;
  comboTimer: number;
  maxCombo: number;
  berriesEaten: number;
  honeyEaten: number;
  starsEaten: number;
  sessionCoins: number;
  lastEndCoins: number;
  coinSaveFailed: boolean;
  bestSaveFailed: boolean;
  isNewBestScore: boolean;
  isNewMaxLength: boolean;
  deathReason: string;
  bannerText: string;
}

// ---------------------------------------------------------------------------
// 4 Progressive Handcrafted Arenas
// ---------------------------------------------------------------------------

function buildCyberObstacles(): GridPoint[] {
  const pts: GridPoint[] = [];
  const add = (x: number, y: number) => pts.push({ x, y });

  // 4 sleek corner L-brackets (wide 3+ cell outer & inner corridors)
  for (let x = 4; x <= 7; x++) add(x, 3);
  add(4, 4);
  add(4, 5);

  for (let x = 22; x <= 25; x++) add(x, 3);
  add(25, 4);
  add(25, 5);

  for (let x = 4; x <= 7; x++) add(x, 18);
  add(4, 16);
  add(4, 17);

  for (let x = 22; x <= 25; x++) add(x, 18);
  add(25, 16);
  add(25, 17);

  // 4 strategic mid-field energy gates (rows 9..12 completely clear for safe spawn!)
  for (let y = 6; y <= 8; y++) {
    add(10, y);
    add(19, y);
  }
  for (let y = 13; y <= 15; y++) {
    add(10, y);
    add(19, y);
  }

  return pts;
}

function buildAbyssObstacles(): GridPoint[] {
  const pts: GridPoint[] = [];
  const addBlock2x2 = (x: number, y: number) => {
    pts.push({ x, y }, { x: x + 1, y }, { x, y: y + 1 }, { x: x + 1, y: y + 1 });
  };

  // 6 symmetrical starlight crystal pillars
  addBlock2x2(6, 4);
  addBlock2x2(14, 4);
  addBlock2x2(22, 4);
  addBlock2x2(6, 16);
  addBlock2x2(14, 16);
  addBlock2x2(22, 16);

  // 2 outer flank pylons (leaves 10+ cells clear runway from center spawn)
  pts.push({ x: 3, y: 10 }, { x: 3, y: 11 });
  pts.push({ x: 26, y: 10 }, { x: 26, y: 11 });

  return pts;
}

const ARENAS: readonly ArenaMeta[] = [
  {
    id: 'meadow',
    icon: 'spring',
    shortName: '绒草牧场',
    name: '绒草牧场 · 入门 · 围墙循环穿越',
    badge: '入门 · 穿墙循环',
    subtitle: '柔和节奏 · 边界自由穿越，新手轻松冲长龙！',
    wrapWalls: true,
    baseStepSec: 0.152,
    minStepSec: 0.102,
    coinMult: 1.0,
    comboFeverEnabled: false,
    goldenBurstEvery: 0,
    bgTop: '#07191c',
    bgBot: '#0d2624',
    gridLine: 'rgba(52, 211, 153, 0.085)',
    borderOuter: '#34d399',
    borderInner: '#a7f3d0',
    accentHex: '#34d399',
    accentSecondary: '#38bdf8',
    accentSoftRgba: 'rgba(52, 211, 153, 0.22)',
    obstacleFill: '#10b981',
    obstacleHighlight: '#a7f3d0',
    obstacleGlowRgba: 'rgba(52, 211, 153, 0.28)',
    obstacles: [],
    portals: [],
  },
  {
    id: 'portal',
    icon: 'fortune',
    shortName: '霓虹传送门',
    name: '霓虹传送门 · 进阶',
    badge: '进阶 · 双虫洞',
    subtitle: '2组发光量子虫洞瞬移穿梭 · 进阶提速与更高蜜罐币！',
    wrapWalls: false,
    baseStepSec: 0.132,
    minStepSec: 0.086,
    coinMult: 1.25,
    comboFeverEnabled: false,
    goldenBurstEvery: 0,
    bgTop: '#0c0a26',
    bgBot: '#18103c',
    gridLine: 'rgba(139, 92, 246, 0.10)',
    borderOuter: '#a855f7',
    borderInner: '#22d3ee',
    accentHex: '#22d3ee',
    accentSecondary: '#e879f9',
    accentSoftRgba: 'rgba(34, 211, 238, 0.22)',
    obstacleFill: '#7c3aed',
    obstacleHighlight: '#ddd6fe',
    obstacleGlowRgba: 'rgba(168, 85, 247, 0.28)',
    obstacles: [],
    portals: [
      {
        id: 'A',
        a: { x: 6, y: 5 },
        b: { x: 23, y: 16 },
        outerColor: '#06b6d4',
        coreColor: '#a5f3fc',
        glowRgba: 'rgba(34, 211, 238, 0.26)',
      },
      {
        id: 'B',
        a: { x: 23, y: 5 },
        b: { x: 6, y: 16 },
        outerColor: '#d946ef',
        coreColor: '#f5d0fe',
        glowRgba: 'rgba(232, 121, 249, 0.26)',
      },
    ],
  },
  {
    id: 'cyber',
    icon: 'sparkle',
    shortName: '赛博迷宫',
    name: '赛博霓虹迷宫 · 挑战',
    badge: '挑战 · 黄金果雨',
    subtitle: '霓虹能量屏障迷宫 · 每吃5果触发黄金蜜罐爆发！',
    wrapWalls: false,
    baseStepSec: 0.118,
    minStepSec: 0.076,
    coinMult: 1.5,
    comboFeverEnabled: false,
    goldenBurstEvery: 5,
    bgTop: '#070e21',
    bgBot: '#0f1b38',
    gridLine: 'rgba(56, 189, 248, 0.095)',
    borderOuter: '#38bdf8',
    borderInner: '#fbbf24',
    accentHex: '#38bdf8',
    accentSecondary: '#fbbf24',
    accentSoftRgba: 'rgba(56, 189, 248, 0.24)',
    obstacleFill: '#0284c7',
    obstacleHighlight: '#7dd3fc',
    obstacleGlowRgba: 'rgba(56, 189, 248, 0.28)',
    obstacles: buildCyberObstacles(),
    portals: [],
  },
  {
    id: 'abyss',
    icon: 'crown',
    shortName: '星穹狂飙',
    name: '星穹狂飙 · 大师',
    badge: '大师 · 狂热连击 ×2 蜜罐币',
    subtitle: '高速星穹柱阵 · 连续吞果触发最高 ×4 狂热倍率与巨额蜜罐币！',
    wrapWalls: false,
    baseStepSec: 0.102,
    minStepSec: 0.066,
    coinMult: 2.0,
    comboFeverEnabled: true,
    goldenBurstEvery: 6,
    bgTop: '#150723',
    bgBot: '#240c2f',
    gridLine: 'rgba(244, 63, 94, 0.095)',
    borderOuter: '#f43f5e',
    borderInner: '#fde047',
    accentHex: '#fbbf24',
    accentSecondary: '#f43f5e',
    accentSoftRgba: 'rgba(251, 191, 36, 0.24)',
    obstacleFill: '#be123c',
    obstacleHighlight: '#fda4af',
    obstacleGlowRgba: 'rgba(244, 63, 94, 0.30)',
    obstacles: buildAbyssObstacles(),
    portals: [],
  },
] as const;

function getArenaMeta(id: ArenaId): ArenaMeta {
  return ARENAS.find((a) => a.id === id) ?? ARENAS[0];
}

// ---------------------------------------------------------------------------
// Helpers: Storage, Color, Geometry
// ---------------------------------------------------------------------------

function createDefaultBestStore(): SnakeBestStore {
  return {
    meadow: { bestScore: 0, maxLength: 0 },
    portal: { bestScore: 0, maxLength: 0 },
    cyber: { bestScore: 0, maxLength: 0 },
    abyss: { bestScore: 0, maxLength: 0 },
  };
}

function loadBestStore(): SnakeBestStore {
  const fallback = createDefaultBestStore();
  try {
    const raw = localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<ArenaId, Partial<ArenaBest>>>;
    for (const id of ['meadow', 'portal', 'cyber', 'abyss'] as const) {
      const entry = parsed?.[id];
      if (entry && typeof entry === 'object') {
        fallback[id] = {
          bestScore:
            typeof entry.bestScore === 'number' && Number.isFinite(entry.bestScore)
              ? Math.max(0, Math.floor(entry.bestScore))
              : 0,
          maxLength:
            typeof entry.maxLength === 'number' && Number.isFinite(entry.maxLength)
              ? Math.max(0, Math.floor(entry.maxLength))
              : 0,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function saveBestStore(store: SnakeBestStore): boolean {
  try {
    localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(store));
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

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 120,
      parseInt(clean[1] + clean[1], 16) || 180,
      parseInt(clean[2] + clean[2], 16) || 240,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 120,
      parseInt(clean.slice(2, 4), 16) || 180,
      parseInt(clean.slice(4, 6), 16) || 240,
    ];
  }
  return [249, 115, 22];
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const u = clamp(t, 0, 1);
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * u);
  const g = Math.round(g1 + (g2 - g1) * u);
  const b = Math.round(b1 + (b2 - b1) * u);
  return `rgb(${r},${g},${b})`;
}

function createBgStars(): BgStar[] {
  const colors = ['#e2e8f0', '#a5f3fc', '#fde68a', '#f5d0fe', '#a7f3d0'];
  const stars: BgStar[] = [];
  for (let i = 0; i < 44; i++) {
    stars.push({
      x: Math.floor(Math.random() * CANVAS_W),
      y: Math.floor(Math.random() * CANVAS_H),
      size: i % 5 === 0 ? 3 : 2,
      phase: Math.random() * Math.PI * 2,
      speed: 1.2 + Math.random() * 2.4,
      color: colors[i % colors.length],
    });
  }
  return stars;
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

function dirToAngle(dir: GridPoint): number {
  return Math.atan2(dir.y, dir.x);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function createInitialSnake(): GridPoint[] {
  // Centered horizontally on row 11, heading RIGHT
  return [
    { x: 14, y: 11 },
    { x: 13, y: 11 },
    { x: 12, y: 11 },
    { x: 11, y: 11 },
  ];
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function FurryNeonSnakeModal({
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
  const [muted, setMuted] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 640 || Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  });
  const mutedRef = useRef(false);
  const [bestStore, setBestStore] = useState<SnakeBestStore>(() => loadBestStore());
  const bestStoreRef = useRef<SnakeBestStore>(bestStore);
  const [walletCoins, setWalletCoins] = useState<number>(() => getTownHoneyCoins());

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'ready',
    arenaId: 'meadow',
    score: 0,
    length: 4,
    stamina: 100,
    boosting: false,
    feverTime: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    berriesEaten: 0,
    honeyEaten: 0,
    starsEaten: 0,
    sessionCoins: 0,
    lastEndCoins: 0,
    coinSaveFailed: false,
    bestSaveFailed: false,
    isNewBestScore: false,
    isNewMaxLength: false,
    deathReason: '',
    bannerText: '',
  });

  const stateRef = useRef({
    phase: 'ready' as GamePhase,
    phaseEnteredAt: 0,
    arenaId: 'meadow' as ArenaId,
    snake: createInitialSnake(),
    prevSnake: createInitialSnake(),
    dir: { x: 1, y: 0 } as GridPoint,
    dirQueue: [] as GridPoint[],
    visualHeadAngle: 0,
    pendingGrowth: 0,

    stepAccum: 0,
    currentStepSec: ARENAS[0].baseStepSec,

    score: 0,
    berriesEaten: 0,
    honeyEaten: 0,
    starsEaten: 0,
    totalFruitsEaten: 0,
    sessionCoins: 0,
    runHoneyCoins: 0,
    lastEndCoins: 0,
    gameOverRewardPaid: false,
    coinSaveFailed: false,
    bestSaveFailed: false,
    previousBest: 0,
    isNewBestScore: false,
    isNewMaxLength: false,
    deathReason: '',
    milestonesClaimed: new Set<number>(),

    stamina: 100,
    boostLocked: false,
    boostInputKey: false,
    boostInputTouch: false,
    boosting: false,
    boostTrailAccum: 0,
    tailTrailAccum: 0,

    feverTime: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,

    bannerText: '',
    bannerTimer: 0,

    foods: [] as FoodItem[],
    nextEntityId: 1,
    particles: [] as TrailParticle[],
    koiParticles: [] as KoiParticle[],
    fxList: [] as PixelfxEffectEntity[],
    floaters: [] as FloatingText[],
    stars: createBgStars(),

    // Portal ghost entry visual
    portalEntryGhost: null as { x: number; y: number; color: string; life: number; maxLife: number } | null,
    headTeleportScale: 1,

    shakeTime: 0,
    shakeMag: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',
    hitstopTimer: 0,
    lastSfxAt: 0,
    lastHudSyncAt: 0,
  });

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const playSfx = useCallback(
    (kind: 'click' | 'eat' | 'honey' | 'star' | 'portal' | 'dash' | 'milestone' | 'hurt') => {
      if (mutedRef.current) return;
      const now = performance.now();
      const s = stateRef.current;
      if ((kind === 'click' || kind === 'eat') && now - s.lastSfxAt < 32) return;
      s.lastSfxAt = now;
      switch (kind) {
        case 'click':
          soundEngine.playClick();
          break;
        case 'eat':
          soundEngine.playJump();
          break;
        case 'honey':
          soundEngine.playHeal();
          break;
        case 'star':
          soundEngine.playSecretUnlock();
          break;
        case 'portal':
          soundEngine.playDoorOpen();
          break;
        case 'dash':
          soundEngine.playDash();
          break;
        case 'milestone':
          soundEngine.playSecretUnlock();
          break;
        case 'hurt':
          soundEngine.playHurt();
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
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
    const s = stateRef.current;
    setHud({
      phase: s.phase,
      arenaId: s.arenaId,
      score: s.score,
      length: s.snake.length,
      stamina: Math.round(s.stamina),
      boosting: s.boosting,
      feverTime: s.feverTime,
      combo: s.combo,
      comboTimer: s.comboTimer,
      maxCombo: s.maxCombo,
      berriesEaten: s.berriesEaten,
      honeyEaten: s.honeyEaten,
      starsEaten: s.starsEaten,
      sessionCoins: s.sessionCoins,
      lastEndCoins: s.lastEndCoins,
      coinSaveFailed: s.coinSaveFailed,
      bestSaveFailed: s.bestSaveFailed,
      isNewBestScore: s.isNewBestScore,
      isNewMaxLength: s.isNewMaxLength,
      deathReason: s.deathReason,
      bannerText: s.bannerTimer > 0 ? s.bannerText : '',
    });
  }, []);

  useEffect(() => {
    if (open) {
      setWalletCoins(getTownHoneyCoins());
      const freshBest = loadBestStore();
      bestStoreRef.current = freshBest;
      setBestStore(freshBest);
    } else {
      // Auto-pause if modal is hidden while playing
      const s = stateRef.current;
      if (s.phase === 'playing') {
        s.phase = 'paused';
        s.boostInputKey = false;
        s.boostInputTouch = false;
        s.boosting = false;
        syncHudNow();
      }
    }
  }, [open, syncHudNow]);

  const spawnPixelfx = useCallback(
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
      const s = stateRef.current;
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
      if (s.fxList.length > 26) {
        s.fxList.splice(0, s.fxList.length - 26);
      }
    },
    []
  );

  const spawnFloater = useCallback(
    (x: number, y: number, text: string, color: string, scale = 1.0) => {
      const s = stateRef.current;
      s.floaters.push({
        x: clamp(x, 38, CANVAS_W - 38),
        y: clamp(y, 24, CANVAS_H - 18),
        vy: -42,
        text,
        color,
        life: 0.95,
        maxLife: 0.95,
        scale,
      });
      if (s.floaters.length > 18) {
        s.floaters.splice(0, s.floaters.length - 18);
      }
    },
    []
  );

  const spawnBurstParticles = useCallback(
    (x: number, y: number, colorA: string, colorB: string, count = 12, speed = 135) => {
      const s = stateRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const spd = speed * (0.45 + Math.random() * 0.75);
        s.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: i % 3 === 0 ? 4 : 3,
          color: i % 2 === 0 ? colorA : colorB,
          life: 0.34 + Math.random() * 0.24,
          maxLife: 0.58,
        });
      }
      if (s.particles.length > 140) {
        s.particles.splice(0, s.particles.length - 140);
      }
    },
    []
  );

  const findFreeCell = useCallback((arena: ArenaMeta): GridPoint | null => {
    const s = stateRef.current;
    const occupied = new Set<string>();
    for (const seg of s.snake) occupied.add(cellKey(seg.x, seg.y));
    for (const obs of arena.obstacles) occupied.add(cellKey(obs.x, obs.y));
    for (const p of arena.portals) {
      occupied.add(cellKey(p.a.x, p.a.y));
      occupied.add(cellKey(p.b.x, p.b.y));
    }
    for (const f of s.foods) occupied.add(cellKey(f.x, f.y));

    const free: GridPoint[] = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if (!occupied.has(cellKey(x, y))) {
          free.push({ x, y });
        }
      }
    }
    if (free.length === 0) return null;
    return free[Math.floor(Math.random() * free.length)];
  }, []);

  const spawnFood = useCallback(
    (kind: FoodKind, arena: ArenaMeta) => {
      const cell = findFreeCell(arena);
      if (!cell) return;
      const now = performance.now();
      const maxLife =
        kind === 'berry' ? 0 : kind === 'honey' ? HONEY_LIFETIME_SEC : STAR_LIFETIME_SEC;
      stateRef.current.foods.push({
        id: allocId(),
        x: cell.x,
        y: cell.y,
        kind,
        spawnTime: now,
        life: maxLife,
        maxLife,
      });
    },
    [allocId, findFreeCell]
  );

  const commitBestIfNeeded = useCallback((arenaId: ArenaId, score: number, length: number) => {
    const cur = loadBestStore();
    const prev = cur[arenaId];
    const beatScore = score > prev.bestScore;
    const beatLen = length > prev.maxLength;
    if (!beatScore && !beatLen) {
      stateRef.current.bestSaveFailed = false;
      bestStoreRef.current = cur;
      setBestStore(cur);
      if (score > 0 && score > stateRef.current.previousBest && prev.bestScore >= score) {
        stateRef.current.isNewBestScore = true;
      }
      return;
    }
    const next: SnakeBestStore = {
      ...cur,
      [arenaId]: {
        bestScore: Math.max(prev.bestScore, score),
        maxLength: Math.max(prev.maxLength, length),
      },
    };
    const saved = saveBestStore(next);
    if (!saved) {
      stateRef.current.bestSaveFailed = true;
      stateRef.current.isNewBestScore = false;
      stateRef.current.isNewMaxLength = false;
      bestStoreRef.current = cur;
      setBestStore(cur);
      return;
    }
    stateRef.current.bestSaveFailed = false;
    bestStoreRef.current = next;
    setBestStore(next);
    if (beatScore && score > 0 && score > stateRef.current.previousBest) {
      stateRef.current.isNewBestScore = true;
    }
    if (beatLen) stateRef.current.isNewMaxLength = true;
  }, []);

  const depositCoins = useCallback((amount: number): { ok: boolean; appliedDelta: number } => {
    if (amount <= 0) return { ok: true, appliedDelta: 0 };
    const credit = tryAddTownHoneyCoins(amount);
    setWalletCoins(credit.coins);
    if (!credit.ok) {
      return { ok: false, appliedDelta: 0 };
    }
    stateRef.current.sessionCoins += credit.appliedDelta;
    return { ok: true, appliedDelta: credit.appliedDelta };
  }, []);

  const prepareArena = useCallback(
    (arenaId: ArenaId, startImmediately: boolean) => {
      const arena = getArenaMeta(arenaId);
      const s = stateRef.current;
      const initial = createInitialSnake();
      s.arenaId = arenaId;
      s.phase = startImmediately ? 'playing' : 'ready';
      s.snake = initial.map((p) => ({ ...p }));
      s.prevSnake = initial.map((p) => ({ ...p }));
      s.dir = { x: 1, y: 0 };
      s.dirQueue = [];
      s.visualHeadAngle = 0;
      s.pendingGrowth = 0;

      s.stepAccum = 0;
      s.currentStepSec = arena.baseStepSec;

      s.score = 0;
      s.berriesEaten = 0;
      s.honeyEaten = 0;
      s.starsEaten = 0;
      s.totalFruitsEaten = 0;
      s.sessionCoins = 0;
      s.runHoneyCoins = 0;
      s.lastEndCoins = 0;
      s.gameOverRewardPaid = false;
      s.coinSaveFailed = false;
      s.bestSaveFailed = false;
      s.previousBest = loadBestStore()[arenaId].bestScore;
      s.isNewBestScore = false;
      s.isNewMaxLength = false;
      s.deathReason = '';
      s.milestonesClaimed = new Set<number>();

      s.stamina = 100;
      s.boostLocked = false;
      s.boostInputKey = false;
      s.boostInputTouch = false;
      s.boosting = false;
      s.boostTrailAccum = 0;
      s.tailTrailAccum = 0;

      s.feverTime = 0;
      s.combo = 0;
      s.comboTimer = 0;
      s.maxCombo = 0;

      s.bannerText = '';
      s.bannerTimer = 0;

      s.foods = [];
      s.particles = [];
      s.koiParticles = [];
      s.fxList = [];
      s.floaters = [];
      s.portalEntryGhost = null;
      s.headTeleportScale = 1;
      s.shakeTime = 0;
      s.shakeMag = 0;
      s.flashAlpha = 0;
      s.hitstopTimer = 0;

      // Seed 2 berries on frame 0 (honey jars spawn only after eating food to prevent P -> R coin farming)
      spawnFood('berry', arena);
      spawnFood('berry', arena);

      if (startImmediately) {
        playSfx('click');
      }
      syncHudNow();
    },
    [playSfx, spawnFood, syncHudNow]
  );

  // Initialize default ready board on mount
  useEffect(() => {
    prepareArena('meadow', false);
  }, [prepareArena]);

  // Reload wallet, best record & reset active run to ready unconditionally when save slot changes (even when closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      setWalletCoins(getTownHoneyCoins());
      const freshBest = loadBestStore();
      bestStoreRef.current = freshBest;
      setBestStore(freshBest);
      prepareArena(stateRef.current.arenaId, false);
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === BEST_STORAGE_KEY) {
        const freshBest = loadBestStore();
        bestStoreRef.current = freshBest;
        setBestStore(freshBest);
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
  }, [prepareArena]);

  const queueDirection = useCallback(
    (nextDir: GridPoint) => {
      const s = stateRef.current;
      // Allow starting right from ready with a direction key (except immediate reverse left)
      if (s.phase === 'ready') {
        prepareArena(s.arenaId, true);
        if (
          !(nextDir.x === -1 && nextDir.y === 0) &&
          !(nextDir.x === 1 && nextDir.y === 0)
        ) {
          stateRef.current.dirQueue.push(nextDir);
        }
        return;
      }
      if (s.phase !== 'playing') return;

      const refDir = s.dirQueue.length > 0 ? s.dirQueue[s.dirQueue.length - 1] : s.dir;
      // Ignore same direction or 180-degree opposite turn
      if (refDir.x === nextDir.x && refDir.y === nextDir.y) return;
      if (refDir.x + nextDir.x === 0 && refDir.y + nextDir.y === 0) return;

      if (s.dirQueue.length < 2) {
        s.dirQueue.push(nextDir);
      }
    },
    [prepareArena]
  );

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'playing') {
      s.phase = 'paused';
      s.boostInputKey = false;
      s.boostInputTouch = false;
      s.boosting = false;
      playSfx('click');
      syncHudNow();
    } else if (s.phase === 'paused') {
      s.phase = 'playing';
      playSfx('click');
      syncHudNow();
    }
  }, [playSfx, syncHudNow]);

  const pauseOnVisibilityHide = useCallback(() => {
    const s = stateRef.current;
    s.boostInputKey = false;
    s.boostInputTouch = false;
    s.boosting = false;
    if (s.phase !== 'playing') return;
    s.phase = 'paused';
    syncHudNow();
  }, [syncHudNow]);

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

  // Keyboard listener (WASD / Arrows / Shift & Space turbo / P pause / R restart / Fullscreen-First Esc)
  useEffect(() => {
    backdropDownRef.current = false;
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const code = e.code;
      if (code === 'Escape' || e.key === 'Escape') {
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
        onCloseRef.current();
        return;
      }

      if (isTypingTarget(e.target)) {
        return;
      }

      const s = stateRef.current;

      if (code === 'KeyP' && !e.repeat) {
        if (s.phase === 'playing' || s.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (code === 'KeyR' && !e.repeat) {
        if (
          s.phase === 'paused' ||
          (s.phase === 'gameover' && performance.now() - s.phaseEnteredAt >= 550)
        ) {
          e.preventDefault();
          prepareArena(s.arenaId, true);
        }
        return;
      }

      if (s.phase === 'paused') return;

      if (code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        queueDirection({ x: 0, y: -1 });
        return;
      }
      if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        queueDirection({ x: 0, y: 1 });
        return;
      }
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        queueDirection({ x: -1, y: 0 });
        return;
      }
      if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        queueDirection({ x: 1, y: 0 });
        return;
      }

      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        if (s.phase === 'playing') {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          if (!s.boostInputKey && !s.boostLocked && s.stamina > STAMINA_REENGAGE_MIN) {
            playSfx('dash');
            const head = s.snake[0];
            if (head) {
              spawnPixelfx(
                'dashCone',
                head.x * CELL + CELL / 2,
                head.y * CELL + CELL / 2,
                '#22d3ee',
                '#fef08a',
                0.85,
                0.28,
                dirToAngle(s.dir)
              );
            }
          }
          s.boostInputKey = true;
          return;
        }
        if (
          code === 'Space' &&
          Boolean(
            (e.target as HTMLElement | null)?.closest(
              'button, a[href], summary, [role="button"], [role="tab"]'
            )
          )
        ) {
          return;
        }
        e.preventDefault();
        if (s.phase === 'ready' && code === 'Space') {
          if (!e.repeat) prepareArena(s.arenaId, true);
          return;
        }
        if (s.phase === 'gameover' && code === 'Space') {
          if (!e.repeat && performance.now() - s.phaseEnteredAt >= 550) {
            prepareArena(s.arenaId, true);
          }
          return;
        }
        return;
      }

      if (code === 'Enter') {
        if (s.phase === 'playing') {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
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
        if (e.repeat) return;
        if (s.phase === 'ready') {
          e.preventDefault();
          prepareArena(s.arenaId, true);
        } else if (s.phase === 'gameover') {
          e.preventDefault();
          if (performance.now() - s.phaseEnteredAt >= 550) {
            prepareArena(s.arenaId, true);
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        stateRef.current.boostInputKey = false;
      }
    };

    const onBlur = () => {
      stateRef.current.boostInputKey = false;
      stateRef.current.boostInputTouch = false;
      stateRef.current.boosting = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [open, playSfx, prepareArena, queueDirection, spawnPixelfx, togglePause]);

  // -------------------------------------------------------------------------
  // Main 60fps Game Loop + High-Juice Crisp Canvas Renderer
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!open) return;

    let disposed = false;
    let rafId = 0;
    let inTick = false;
    let lastTime = performance.now();
    pausedFrameDrawnRef.current = false;

    const stopRaf = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const triggerGameOver = (reason: string) => {
      const s = stateRef.current;
      if (s.phase === 'gameover') return;
      const arena = getArenaMeta(s.arenaId);
      s.phase = 'gameover';
      s.phaseEnteredAt = performance.now();
      s.deathReason = reason;
      s.boosting = false;
      s.boostInputKey = false;
      s.boostInputTouch = false;
      s.shakeTime = 0.34;
      s.shakeMag = 7;
      s.flashAlpha = 0.38;
      s.flashColor = '#f43f5e';
      s.hitstopTimer = 0.08;

      const head = s.snake[0];
      if (head) {
        const hx = head.x * CELL + CELL / 2;
        const hy = head.y * CELL + CELL / 2;
        spawnPixelfx('weaponExplosion', hx, hy, '#f43f5e', '#fde047', 1.25, 0.52);
        spawnBurstParticles(hx, hy, '#f43f5e', '#fde047', 18, 175);
        emitKoiExplosion(s.koiParticles, hx, hy, '#f43f5e', 1.35);
        emitKoiExplosion(s.koiParticles, hx, hy, '#fbbf24', 0.85);
      }

      playSfx('hurt');
      commitBestIfNeeded(s.arenaId, s.score, s.snake.length);

      if (!s.gameOverRewardPaid) {
        const scoreCoins =
          s.score > 0
            ? Math.max(
                2,
                Math.floor((s.score / 32 + Math.max(0, s.snake.length - 4) * 0.45) * arena.coinMult)
              )
            : 0;
        const clampedCoins = Math.min(180, scoreCoins);
        if (clampedCoins > 0) {
          const credit = depositCoins(clampedCoins);
          if (credit.ok) {
            s.gameOverRewardPaid = true;
            s.lastEndCoins = credit.appliedDelta;
          } else {
            s.gameOverRewardPaid = false;
            s.lastEndCoins = 0;
            s.coinSaveFailed = true;
          }
        } else {
          s.gameOverRewardPaid = true;
          s.lastEndCoins = 0;
        }
      }

      syncHudNow();
    };

    const advanceGridStep = () => {
      const s = stateRef.current;
      const arena = getArenaMeta(s.arenaId);

      // Snapshot previous positions for smooth interpolation
      s.prevSnake = s.snake.map((seg) => ({ ...seg }));

      // Pop one queued direction if available
      if (s.dirQueue.length > 0) {
        const next = s.dirQueue.shift()!;
        if (!(next.x + s.dir.x === 0 && next.y + s.dir.y === 0)) {
          s.dir = next;
        }
      }

      const head = s.snake[0];
      let nx = head.x + s.dir.x;
      let ny = head.y + s.dir.y;

      // Border check / wrap-around
      if (arena.wrapWalls) {
        if (nx < 0) nx = GRID_COLS - 1;
        else if (nx >= GRID_COLS) nx = 0;
        if (ny < 0) ny = GRID_ROWS - 1;
        else if (ny >= GRID_ROWS) ny = 0;
      } else {
        if (nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS) {
          triggerGameOver('撞上了霓虹边界墙！');
          return;
        }
      }

      // Obstacle check
      for (const obs of arena.obstacles) {
        if (obs.x === nx && obs.y === ny) {
          triggerGameOver('撞上了赛博能量屏障！');
          return;
        }
      }

      // Portal teleport check (2 paired wormholes)
      let teleported = false;
      for (const pair of arena.portals) {
        if (nx === pair.a.x && ny === pair.a.y) {
          s.portalEntryGhost = {
            x: pair.a.x * CELL + CELL / 2,
            y: pair.a.y * CELL + CELL / 2,
            color: pair.coreColor,
            life: 0.28,
            maxLife: 0.28,
          };
          nx = pair.b.x;
          ny = pair.b.y;
          teleported = true;
          spawnPixelfx(
            'magicNova',
            pair.a.x * CELL + CELL / 2,
            pair.a.y * CELL + CELL / 2,
            pair.outerColor,
            pair.coreColor,
            0.9,
            0.35
          );
          spawnPixelfx(
            'magicNova',
            pair.b.x * CELL + CELL / 2,
            pair.b.y * CELL + CELL / 2,
            pair.outerColor,
            pair.coreColor,
            1.05,
            0.38
          );
          break;
        }
        if (nx === pair.b.x && ny === pair.b.y) {
          s.portalEntryGhost = {
            x: pair.b.x * CELL + CELL / 2,
            y: pair.b.y * CELL + CELL / 2,
            color: pair.coreColor,
            life: 0.28,
            maxLife: 0.28,
          };
          nx = pair.a.x;
          ny = pair.a.y;
          teleported = true;
          spawnPixelfx(
            'magicNova',
            pair.b.x * CELL + CELL / 2,
            pair.b.y * CELL + CELL / 2,
            pair.outerColor,
            pair.coreColor,
            0.9,
            0.35
          );
          spawnPixelfx(
            'magicNova',
            pair.a.x * CELL + CELL / 2,
            pair.a.y * CELL + CELL / 2,
            pair.outerColor,
            pair.coreColor,
            1.05,
            0.38
          );
          break;
        }
      }

      if (teleported) {
        s.headTeleportScale = 0.45;
        s.flashAlpha = 0.14;
        s.flashColor = '#67e8f9';
        emitKoiBurst(s.koiParticles, nx * CELL + CELL / 2, ny * CELL + CELL / 2, '#22d3ee', {
          kind: 'crystalShard',
          count: 10,
          speed: 120,
          coreColor: '#e0f2fe',
          ringRadius: 22,
          gravity: 0,
        });
        playSfx('portal');
      }

      // Check food at destination before deciding tail collision
      const eatenIndex = s.foods.findIndex((f) => f.x === nx && f.y === ny);
      const eatenFood = eatenIndex >= 0 ? s.foods[eatenIndex] : null;
      const willGrowThisStep = s.pendingGrowth > 0 || eatenFood !== null;

      // Self-collision check (tail tip vacates cleanly when not growing)
      const checkLen = willGrowThisStep ? s.snake.length : s.snake.length - 1;
      for (let i = 0; i < checkLen; i++) {
        if (s.snake[i].x === nx && s.snake[i].y === ny) {
          triggerGameOver('咬到了自己的闪亮长尾！');
          return;
        }
      }

      // Advance snake body
      s.snake.unshift({ x: nx, y: ny });
      if (s.pendingGrowth > 0) {
        s.pendingGrowth -= 1;
        // Duplicate tail in prevSnake so newly added tail segment interpolates cleanly
        const lastPrev = s.prevSnake[s.prevSnake.length - 1];
        if (lastPrev) s.prevSnake.push({ ...lastPrev });
      } else {
        s.snake.pop();
      }

      // Handle eating food
      if (eatenFood) {
        s.foods.splice(eatenIndex, 1);
        s.totalFruitsEaten += 1;

        // Combo tracking
        if (s.comboTimer > 0) {
          s.combo += 1;
        } else {
          s.combo = 1;
        }
        s.comboTimer = COMBO_WINDOW_SEC;
        if (s.combo > s.maxCombo) s.maxCombo = s.combo;

        // Calculate total score multiplier:
        // Turbo Dash = x2, Star Fever = x2, Abyss Combo Fever = up to x3 additional tier!
        const boostMult = s.boosting ? 2 : 1;
        const feverMult = s.feverTime > 0 ? 2 : 1;
        const abyssComboMult = arena.comboFeverEnabled
          ? Math.min(3, 1 + Math.floor((s.combo - 1) / 3) * 0.5)
          : 1;
        const totalMult = boostMult * feverMult * abyssComboMult;

        const fxX = nx * CELL + CELL / 2;
        const fxY = ny * CELL + CELL / 2;

        if (eatenFood.kind === 'berry') {
          s.berriesEaten += 1;
          const pts = Math.round(10 * totalMult);
          s.score += pts;
          s.pendingGrowth += 1;
          s.stamina = Math.min(100, s.stamina + 9);
          spawnPixelfx('critImpact', fxX, fxY, '#f43f5e', '#fda4af', 0.95, 0.36);
          spawnBurstParticles(fxX, fxY, '#fb7185', '#fef08a', 10, 125);
          emitKoiBurst(s.koiParticles, fxX, fxY, '#fb7185', {
            kind: s.combo >= 3 ? 'petal' : 'starGlint',
            count: 14,
            speed: 140,
            coreColor: '#fff1f2',
            ringRadius: 22,
            gravity: 95,
          });
          for (let p = 0; p < 3; p++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 45 + Math.random() * 65;
            spawnKoiParticle(s.koiParticles, {
              kind: 'petal',
              x: fxX,
              y: fxY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 24,
              color: p % 2 === 0 ? '#f472b6' : '#fda4af',
              coreColor: '#fff1f2',
              size: 4.5 + Math.random() * 2,
              maxLife: 0.55 + Math.random() * 0.28,
              gravity: 55,
              drag: 0.95,
            });
          }
          spawnFloater(
            fxX,
            fxY - 6,
            totalMult > 1 ? `+${pts} (×${totalMult})` : `+${pts}`,
            totalMult > 1 ? '#fde047' : '#fda4af',
            totalMult > 1 ? 1.1 : 1.0
          );
          playSfx('eat');
        } else if (eatenFood.kind === 'honey') {
          s.honeyEaten += 1;
          const remainingHoneyCap = Math.max(0, MAX_RUN_HONEY_COINS - s.runHoneyCoins);
          const honeyCoinGrant = s.score >= 10 ? Math.min(3, remainingHoneyCap) : 0;
          const pts = Math.round(30 * totalMult);
          s.score += pts;
          s.pendingGrowth += 2;
          s.stamina = Math.min(100, s.stamina + 28);
          let creditedHoneyCoins = 0;
          if (honeyCoinGrant > 0) {
            const credit = depositCoins(honeyCoinGrant);
            if (credit.ok) {
              creditedHoneyCoins = credit.appliedDelta;
              s.runHoneyCoins += honeyCoinGrant;
            } else {
              s.coinSaveFailed = true;
              s.bannerText = '× 账本存储写入失败，蜜罐币暂未入账';
              s.bannerTimer = 2.4;
            }
          }
          s.shakeTime = 0.14;
          s.shakeMag = 3.2;
          spawnPixelfx('magicNova', fxX, fxY, '#f59e0b', '#fef08a', 1.2, 0.48);
          spawnBurstParticles(fxX, fxY, '#fbbf24', '#ffffff', 16, 155);
          emitKoiBurst(s.koiParticles, fxX, fxY, '#fbbf24', {
            kind: 'starGlint',
            count: 16,
            speed: 160,
            coreColor: '#fef9c3',
            ringRadius: 28,
            gravity: 120,
            withPaw: true,
          });
          const ribbonColors = ['#fbbf24', '#f472b6', '#34d399', '#38bdf8'];
          for (let i = 0; i < 5; i++) {
            const ang = -Math.PI * 0.2 - Math.random() * Math.PI * 0.6;
            const spd = 85 + Math.random() * 110;
            spawnKoiParticle(s.koiParticles, {
              kind: 'goldCoin',
              x: fxX + (Math.random() - 0.5) * 10,
              y: fxY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color: '#facc15',
              coreColor: '#fef08a',
              size: 5.5 + Math.random() * 1.5,
              maxLife: 0.72 + Math.random() * 0.35,
              gravity: 210,
              drag: 0.98,
            });
          }
          for (let i = 0; i < 6; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 70 + Math.random() * 120;
            spawnKoiParticle(s.koiParticles, {
              kind: 'confettiRibbon',
              x: fxX,
              y: fxY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 35,
              color: ribbonColors[i % ribbonColors.length],
              coreColor: '#ffffff',
              size: 5 + Math.random() * 2,
              maxLife: 0.75 + Math.random() * 0.4,
              gravity: 130,
              drag: 0.955,
            });
          }
          spawnFloater(
            fxX,
            fxY - 12,
            creditedHoneyCoins > 0 ? `+${pts} · +${creditedHoneyCoins} 蜜罐币` : `+${pts}`,
            '#fde047',
            1.18
          );
          playSfx('honey');
        } else if (eatenFood.kind === 'star') {
          s.starsEaten += 1;
          const pts = Math.round(50 * totalMult);
          s.score += pts;
          s.pendingGrowth += 1;
          s.feverTime = FEVER_DURATION_SEC;
          s.stamina = 100;
          s.boostLocked = false;
          s.shakeTime = 0.18;
          s.shakeMag = 4.2;
          s.flashAlpha = 0.22;
          s.flashColor = '#38bdf8';
          spawnPixelfx('magicNova', fxX, fxY, '#22d3ee', '#fef08a', 1.35, 0.52);
          spawnPixelfx('doubleJumpWings', fxX, fxY, '#38bdf8', '#e0f2fe', 1.05, 0.44);
          spawnBurstParticles(fxX, fxY, '#22d3ee', '#fde047', 18, 170);
          emitKoiBurst(s.koiParticles, fxX, fxY, '#22d3ee', {
            kind: 'starGlint',
            count: 18,
            speed: 175,
            coreColor: '#fef08a',
            ringRadius: 32,
            gravity: 95,
            withPaw: true,
          });
          const starRibbons = ['#22d3ee', '#fde047', '#c084fc', '#f472b6'];
          for (let i = 0; i < 4; i++) {
            const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
            const spd = 95 + Math.random() * 115;
            spawnKoiParticle(s.koiParticles, {
              kind: 'goldCoin',
              x: fxX + (Math.random() - 0.5) * 12,
              y: fxY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color: '#facc15',
              coreColor: '#fef08a',
              size: 5.5 + Math.random() * 1.5,
              maxLife: 0.78 + Math.random() * 0.35,
              gravity: 200,
              drag: 0.98,
            });
          }
          for (let i = 0; i < 8; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 85 + Math.random() * 130;
            spawnKoiParticle(s.koiParticles, {
              kind: 'confettiRibbon',
              x: fxX,
              y: fxY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 40,
              color: starRibbons[i % starRibbons.length],
              coreColor: '#ffffff',
              size: 5.5 + Math.random() * 2,
              maxLife: 0.8 + Math.random() * 0.4,
              gravity: 120,
              drag: 0.955,
            });
          }
          spawnFloater(fxX, fxY - 12, `✦ FEVER ×2! +${pts}`, '#67e8f9', 1.22);
          s.bannerText = '✦ 加速星果狂热！5秒 ×2 双倍积分！';
          s.bannerTimer = 2.4;
          playSfx('star');
        }

        // Check length milestones for bonus Honey Coins
        const effectiveLen = s.snake.length + s.pendingGrowth;
        for (const ms of LENGTH_MILESTONES) {
          if (effectiveLen >= ms.length && !s.milestonesClaimed.has(ms.length)) {
            const bonus = Math.round(ms.baseCoins * arena.coinMult);
            const credit = depositCoins(bonus);
            if (credit.ok) {
              s.milestonesClaimed.add(ms.length);
              if (credit.appliedDelta > 0) {
                s.bannerText = `★ ${ms.label} 达成！+${credit.appliedDelta} 蜜罐币`;
                s.bannerTimer = 2.6;
                spawnFloater(fxX, fxY - 24, `★ +${credit.appliedDelta} 蜜罐币`, '#34d399', 1.25);
                emitKoiVictoryShower(s.koiParticles, fxX, fxY, 22);
                playSfx('milestone');
              }
            } else {
              s.coinSaveFailed = true;
              s.bannerText = '× 账本存储写入失败，蜜罐币暂未入账';
              s.bannerTimer = 2.6;
            }
          }
        }

        // Ensure at least 1 normal berry stays on the board
        const berryCount = s.foods.filter((f) => f.kind === 'berry').length;
        if (berryCount === 0) {
          spawnFood('berry', arena);
          if (arena.id === 'meadow' && s.foods.length < 2) {
            spawnFood('berry', arena);
          }
        }

        // Spawn special fruits on fun cadence
        const hasSpecial = s.foods.some((f) => f.kind !== 'berry');
        if (!hasSpecial && s.totalFruitsEaten % 3 === 0) {
          spawnFood(Math.random() < 0.62 ? 'honey' : 'star', arena);
        }

        // Cyber & Abyss bonus Golden Fruit Burst!
        if (
          arena.goldenBurstEvery > 0 &&
          s.totalFruitsEaten % arena.goldenBurstEvery === 0
        ) {
          spawnFood('honey', arena);
          spawnFood('honey', arena);
          if (arena.id === 'abyss') {
            spawnFood('star', arena);
          }
          s.bannerText = '★ 黄金蜜罐爆发！限时冲刺收割！';
          s.bannerTimer = 2.3;
          s.flashAlpha = 0.16;
          s.flashColor = '#fbbf24';
        }

        // Update best score/length live
        commitBestIfNeeded(s.arenaId, s.score, s.snake.length);
      }

      // Compute progressive step speed based on length
      const growthSteps = Math.max(0, s.snake.length - 4);
      const paceLerp = clamp(growthSteps / 34, 0, 1);
      s.currentStepSec = arena.baseStepSec - (arena.baseStepSec - arena.minStepSec) * paceLerp;
    };

    const updateSimulation = (dt: number) => {
      const s = stateRef.current;
      if (s.phase === 'paused') return;

      // Update VFX, particles, floaters even on gameover/ready for juicy feel
      for (let i = s.fxList.length - 1; i >= 0; i--) {
        s.fxList[i].life -= dt;
        if (s.fxList[i].life <= 0) s.fxList.splice(i, 1);
      }
      const ptDrag = Math.pow(0.94, dt * 60);
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= ptDrag;
        pt.vy *= ptDrag;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }
      updateKoiParticles(s.koiParticles, dt);
      const flDrag = Math.pow(0.96, dt * 60);
      for (let i = s.floaters.length - 1; i >= 0; i--) {
        const fl = s.floaters[i];
        fl.life -= dt;
        fl.y += fl.vy * dt;
        fl.vy *= flDrag;
        if (fl.life <= 0) s.floaters.splice(i, 1);
      }
      if (s.portalEntryGhost) {
        s.portalEntryGhost.life -= dt;
        if (s.portalEntryGhost.life <= 0) s.portalEntryGhost = null;
      }
      if (s.headTeleportScale < 1) {
        s.headTeleportScale = Math.min(1, s.headTeleportScale + dt * 4.5);
      }
      if (s.shakeTime > 0) s.shakeTime = Math.max(0, s.shakeTime - dt);
      if (s.flashAlpha > 0) s.flashAlpha = Math.max(0, s.flashAlpha - dt * 1.45);
      if (s.bannerTimer > 0) s.bannerTimer = Math.max(0, s.bannerTimer - dt);

      if (s.phase !== 'playing') return;

      if (s.hitstopTimer > 0) {
        s.hitstopTimer = Math.max(0, s.hitstopTimer - dt);
        return;
      }

      // Fever & combo timers
      if (s.feverTime > 0) s.feverTime = Math.max(0, s.feverTime - dt);
      if (s.comboTimer > 0) {
        s.comboTimer = Math.max(0, s.comboTimer - dt);
        if (s.comboTimer <= 0) s.combo = 0;
      }

      // Timed special foods decay
      for (let i = s.foods.length - 1; i >= 0; i--) {
        const f = s.foods[i];
        if (f.maxLife > 0) {
          f.life -= dt;
          if (f.life <= 0) {
            s.foods.splice(i, 1);
          }
        }
      }

      // Turbo Dash stamina handling
      const wantsBoost = s.boostInputKey || s.boostInputTouch;
      if (wantsBoost && !s.boostLocked && s.stamina > 0.5) {
        s.boosting = true;
        s.stamina = Math.max(0, s.stamina - STAMINA_DRAIN_PER_SEC * dt);
        if (s.stamina <= 0.1) {
          s.boosting = false;
          s.boostLocked = true;
        }
      } else {
        s.boosting = false;
        s.stamina = Math.min(100, s.stamina + STAMINA_REGEN_PER_SEC * dt);
        if (s.boostLocked && s.stamina >= STAMINA_REENGAGE_MIN) {
          s.boostLocked = false;
        }
      }

      // Smoothly lerp visual head angle toward actual heading
      const targetAngle = dirToAngle(s.dir);
      s.visualHeadAngle = lerpAngle(s.visualHeadAngle, targetAngle, Math.min(1, dt * 22));

      // Step accumulator with turbo boost speed multiplier
      const effectiveStepSec = s.boosting
        ? s.currentStepSec / TURBO_SPEED_MULT
        : s.currentStepSec;
      s.stepAccum += dt;

      // Speed-boost trail particles emitted smoothly at interpolated head & tail positions
      if (s.boosting || s.feverTime > 0) {
        s.boostTrailAccum += dt;
        const interval = s.boosting ? 0.024 : 0.055;
        if (s.boostTrailAccum >= interval) {
          s.boostTrailAccum = 0;
          const head = s.snake[0];
          const prev = s.prevSnake[0] ?? head;
          if (head && prev) {
            const t = clamp(s.stepAccum / effectiveStepSec, 0, 1);
            const jump = Math.abs(head.x - prev.x) > 1 || Math.abs(head.y - prev.y) > 1;
            const ix = (jump ? head.x : prev.x + (head.x - prev.x) * t) * CELL + CELL / 2;
            const iy = (jump ? head.y : prev.y + (head.y - prev.y) * t) * CELL + CELL / 2;
            const perpX = -s.dir.y;
            const perpY = s.dir.x;
            const spread = (Math.random() - 0.5) * 10;
            const trailColor = s.feverTime > 0 ? '#fde047' : '#22d3ee';
            s.particles.push({
              x: ix - s.dir.x * 8 + perpX * spread,
              y: iy - s.dir.y * 8 + perpY * spread,
              vx: -s.dir.x * (50 + Math.random() * 65) + perpX * (Math.random() - 0.5) * 28,
              vy: -s.dir.y * (50 + Math.random() * 65) + perpY * (Math.random() - 0.5) * 28,
              size: s.boosting ? 4 : 3,
              color: trailColor,
              life: 0.24 + Math.random() * 0.14,
              maxLife: 0.38,
            });
            emitKoiTrail(
              s.koiParticles,
              ix - s.dir.x * 9 + perpX * spread * 0.8,
              iy - s.dir.y * 9 + perpY * spread * 0.8,
              trailColor,
              s.boosting && Math.random() < 0.45 ? 'slashSpark' : 'starGlint',
              s.boosting ? 4.0 : 3.2
            );
          }
        }
      }

      // Smooth subtle glitter trail along the snake's tail when gliding fast or boosting
      const arenaMeta = getArenaMeta(s.arenaId);
      const isMovingFast =
        s.boosting || s.feverTime > 0 || s.currentStepSec < arenaMeta.baseStepSec * 0.88;
      s.tailTrailAccum += dt;
      const tailInterval = s.boosting ? 0.045 : isMovingFast ? 0.085 : 0.15;
      if (s.tailTrailAccum >= tailInterval && s.snake.length >= 2) {
        s.tailTrailAccum = 0;
        const tailIdx = s.snake.length - 1;
        const tailCurr = s.snake[tailIdx];
        const tailPrev = s.prevSnake[tailIdx] ?? tailCurr;
        const t = clamp(s.stepAccum / effectiveStepSec, 0, 1);
        const jump = Math.abs(tailCurr.x - tailPrev.x) > 1 || Math.abs(tailCurr.y - tailPrev.y) > 1;
        const tx = (jump ? tailCurr.x : tailPrev.x + (tailCurr.x - tailPrev.x) * t) * CELL + CELL / 2;
        const ty = (jump ? tailCurr.y : tailPrev.y + (tailCurr.y - tailPrev.y) * t) * CELL + CELL / 2;
        emitKoiTrail(
          s.koiParticles,
          tx,
          ty,
          s.feverTime > 0 ? '#fde047' : s.boosting ? '#22d3ee' : arenaMeta.accentHex,
          s.feverTime > 0 ? 'petal' : 'starGlint',
          isMovingFast ? 3.4 : 2.6
        );
      }

      // Cap catch-up steps to avoid tunneling on tab switch
      let guard = 0;
      while (s.stepAccum >= effectiveStepSec && s.phase === 'playing' && guard < 3) {
        s.stepAccum -= effectiveStepSec;
        advanceGridStep();
        guard++;
      }
    };

    const getInterpolatedSegmentPos = (
      curr: GridPoint,
      prev: GridPoint,
      t: number,
      wrapWalls: boolean
    ): { x: number; y: number; jumped: boolean } => {
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;

      // Normal 1-cell step
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
        return {
          x: (prev.x + dx * t) * CELL + CELL / 2,
          y: (prev.y + dy * t) * CELL + CELL / 2,
          jumped: false,
        };
      }

      // Smooth wrap-around step (e.g. col 29 -> col 0)
      if (wrapWalls) {
        let wx = prev.x;
        let wy = prev.y;
        if (Math.abs(dx) === GRID_COLS - 1) {
          const stepX = dx > 0 ? -1 : 1;
          wx = (prev.x + stepX * t + GRID_COLS) % GRID_COLS;
        } else {
          wx = prev.x + dx * t;
        }
        if (Math.abs(dy) === GRID_ROWS - 1) {
          const stepY = dy > 0 ? -1 : 1;
          wy = (prev.y + stepY * t + GRID_ROWS) % GRID_ROWS;
        } else {
          wy = prev.y + dy * t;
        }
        return {
          x: wx * CELL + CELL / 2,
          y: wy * CELL + CELL / 2,
          jumped: true,
        };
      }

      // Portal teleportation jump: emerge smoothly at destination portal
      return {
        x: curr.x * CELL + CELL / 2,
        y: curr.y * CELL + CELL / 2,
        jumped: true,
      };
    };

    const drawFruit = (ctx: CanvasRenderingContext2D, food: FoodItem, now: number) => {
      const cx = food.x * CELL + CELL / 2;
      const cy = food.y * CELL + CELL / 2;
      const age = (now - food.spawnTime) * 0.001;
      const pop = clamp(age * 5.5, 0.2, 1);
      const pulse = 1 + Math.sin(now * 0.0075 + food.id) * 0.1;
      const scale = pop * pulse;

      // Blink warning when timed fruit is about to expire
      if (food.maxLife > 0 && food.life < 2.2 && Math.floor(now / 120) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }

      ctx.save();
      try {
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);

        if (food.kind === 'berry') {
          // Layered neon halo (no blur!)
          ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
          ctx.beginPath();
          ctx.arc(0, 1, 11.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(251, 113, 133, 0.26)';
          ctx.beginPath();
          ctx.arc(0, 1, 8.5, 0, Math.PI * 2);
          ctx.fill();

          // Dark pixel rim + berry body
          ctx.fillStyle = '#0f172a';
          drawRoundedRectPath(ctx, -7, -5, 14, 13, 5);
          ctx.fill();

          ctx.fillStyle = '#e11d48';
          drawRoundedRectPath(ctx, -6, -4, 12, 11, 4.5);
          ctx.fill();

          ctx.fillStyle = '#fb7185';
          drawRoundedRectPath(ctx, -5, -3, 9, 7, 3.5);
          ctx.fill();

          // Pixel seeds & glossy specular glint
          ctx.fillStyle = '#fff1f2';
          ctx.fillRect(-3.5, -2.5, 2.5, 2.5);
          ctx.fillStyle = '#fecdd3';
          ctx.fillRect(1.5, 0, 1.8, 1.8);
          ctx.fillRect(-2, 2.5, 1.8, 1.8);

          // Fresh emerald leaf crown
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-5, -8, 10, 4);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(-4, -7, 3, 2.5);
          ctx.fillRect(1, -7, 3, 2.5);
          ctx.fillStyle = '#86efac';
          ctx.fillRect(-1, -8, 2, 3);
        } else if (food.kind === 'honey') {
          // Pulsing golden honey halo
          ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
          ctx.beginPath();
          ctx.arc(0, 0, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 10.5 + Math.sin(now * 0.01) * 1.4, 0, Math.PI * 2);
          ctx.stroke();

          // Golden Honey Jar pixel icon
          ctx.fillStyle = '#0f172a';
          drawRoundedRectPath(ctx, -7.5, -6.5, 15, 14.5, 4);
          ctx.fill();

          // Amber jar body
          ctx.fillStyle = '#d97706';
          drawRoundedRectPath(ctx, -6.5, -3.5, 13, 10.5, 3.5);
          ctx.fill();
          ctx.fillStyle = '#fbbf24';
          drawRoundedRectPath(ctx, -5.5, -2.5, 11, 7.5, 3);
          ctx.fill();

          // Dripping honey lid
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(-5.5, -5.5, 11, 3);
          ctx.fillRect(-3, -2.5, 2.2, 3.2);
          ctx.fillRect(2, -2.5, 2, 2.2);

          // Specular shine
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-4, -1, 2, 3);
        } else {
          // Star Fruit (Fever x2)
          const spin = now * 0.0045;
          ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
          ctx.beginPath();
          ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          try {
            ctx.rotate(spin);
            // Outer 4-point electric star
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
              const r = i % 2 === 0 ? 11 : 4.6;
              const a = (i * Math.PI) / 4;
              if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#22d3ee';
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
              const r = i % 2 === 0 ? 9.4 : 3.8;
              const a = (i * Math.PI) / 4;
              if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
              const r = i % 2 === 0 ? 6.2 : 2.5;
              const a = (i * Math.PI) / 4;
              if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-1.8, -1.8, 3.6, 3.6);
          } finally {
            ctx.restore();
          }
        }
      } finally {
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // Tiny countdown bar underneath timed special fruits
      if (food.maxLife > 0) {
        const pct = clamp(food.life / food.maxLife, 0, 1);
        const bw = 16;
        const bx = cx - bw / 2;
        const by = cy + 10;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
        ctx.fillStyle = food.kind === 'honey' ? '#fbbf24' : '#22d3ee';
        ctx.fillRect(bx, by, bw * pct, 2);
      }
    };

    const drawFurryHead = (
      ctx: CanvasRenderingContext2D,
      hx: number,
      hy: number,
      angle: number,
      now: number,
      isFever: boolean,
      isBoosting: boolean,
      nearFood: boolean,
      scaleExtra: number
    ) => {
      const furPrimary = isFever ? '#fbbf24' : character.hairColor || '#f97316';
      const muzzleTint = character.skinColor || '#fff7ed';
      const accentGlow = isFever ? '#fde047' : isBoosting ? '#22d3ee' : '#38bdf8';

      ctx.save();
      try {
        ctx.translate(hx, hy);
        ctx.rotate(angle);
        ctx.scale(scaleExtra, scaleExtra);

        // Soft neon aura behind furry head
        ctx.fillStyle = isFever
          ? 'rgba(253, 224, 71, 0.28)'
          : isBoosting
            ? 'rgba(34, 211, 238, 0.28)'
            : 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
        ctx.fill();

        // Blinking animated forked tongue sticking out of the front snout!
        const tongueCycle = (now * 0.0042) % 3.2;
        const tongueOut = nearFood || tongueCycle < 0.72;
        if (tongueOut) {
          const wag = Math.sin(now * 0.032) * 1.6;
          const tLen = nearFood ? 7.5 : 6.2;
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.lineTo(8 + tLen * 0.65, wag * 0.4);
          ctx.moveTo(8 + tLen * 0.6, wag * 0.4);
          ctx.lineTo(8 + tLen, wag - 2.3);
          ctx.moveTo(8 + tLen * 0.6, wag * 0.4);
          ctx.lineTo(8 + tLen, wag + 2.3);
          ctx.stroke();
        }

        // Cute furry ears / dragon horns according to species
        const sp = character.species;
        for (const side of [-1, 1]) {
          ctx.save();
          try {
            ctx.scale(1, side);
            if (sp === 'bunny') {
              // Long fluffy bunny ears swept slightly back
              ctx.fillStyle = '#0f172a';
              drawRoundedRectPath(ctx, -10.5, -13.5, 8.5, 6.5, 3);
              ctx.fill();
              ctx.fillStyle = furPrimary;
              drawRoundedRectPath(ctx, -9.5, -12.5, 6.5, 4.5, 2.2);
              ctx.fill();
              ctx.fillStyle = '#fbcfe8';
              drawRoundedRectPath(ctx, -8.5, -11.5, 4.5, 2.5, 1.2);
              ctx.fill();
            } else if (sp === 'bear') {
              // Round cozy bear ears
              ctx.fillStyle = '#0f172a';
              ctx.beginPath();
              ctx.arc(-4.5, -9, 4.6, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = furPrimary;
              ctx.beginPath();
              ctx.arc(-4.5, -9, 3.4, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = muzzleTint;
              ctx.beginPath();
              ctx.arc(-4.3, -9, 1.8, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // Pointed fox / wolf / cat / furry-dragon ears!
              ctx.fillStyle = '#0f172a';
              ctx.beginPath();
              ctx.moveTo(-1, -6.5);
              ctx.lineTo(-9.5, -13.5);
              ctx.lineTo(-8.5, -4);
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = furPrimary;
              ctx.beginPath();
              ctx.moveTo(-2, -6.8);
              ctx.lineTo(-8.3, -12);
              ctx.lineTo(-7.6, -4.8);
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = muzzleTint;
              ctx.beginPath();
              ctx.moveTo(-3.4, -7.2);
              ctx.lineTo(-7.2, -10.4);
              ctx.lineTo(-6.8, -6);
              ctx.closePath();
              ctx.fill();
            }
          } finally {
            ctx.restore();
          }
        }

        // Main head silhouette with dark pixel outline
        ctx.fillStyle = '#0f172a';
        drawRoundedRectPath(ctx, -9.5, -9.5, 20, 19, 7.5);
        ctx.fill();

        // Primary fur head body
        ctx.fillStyle = furPrimary;
        drawRoundedRectPath(ctx, -8.2, -8.2, 17.4, 16.4, 6.5);
        ctx.fill();

        // Cute cheek tufts + snout muzzle highlight
        ctx.fillStyle = muzzleTint;
        drawRoundedRectPath(ctx, 1.2, -5.2, 7.5, 10.4, 4.2);
        ctx.fill();

        // Forehead neon crest diamond
        ctx.fillStyle = accentGlow;
        ctx.beginPath();
        ctx.moveTo(-1, 0);
        ctx.lineTo(-3.8, -2.5);
        ctx.lineTo(-6.5, 0);
        ctx.lineTo(-3.8, 2.5);
        ctx.closePath();
        ctx.fill();

        // Glowing expressive eyes (periodic blink)
        const blinkPhase = (now * 0.001) % 4.1;
        const isBlinking = blinkPhase > 3.94 && !nearFood;

        for (const ey of [-4.2, 4.2]) {
          if (isBlinking) {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(0.5, ey - 0.8, 3.8, 1.6);
          } else {
            // Outer dark eye socket
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(2.2, ey, nearFood ? 3.0 : 2.6, 0, Math.PI * 2);
            ctx.fill();
            // Glowing iris
            ctx.fillStyle = isFever ? '#fde047' : isBoosting ? '#22d3ee' : '#38bdf8';
            ctx.beginPath();
            ctx.arc(2.5, ey, nearFood ? 2.1 : 1.7, 0, Math.PI * 2);
            ctx.fill();
            // Crisp white glint
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(2.6, ey - 1.4, 1.4, 1.4);
          }
        }

        // Cute little dark nose at tip of snout
        ctx.fillStyle = '#0f172a';
        drawRoundedRectPath(ctx, 7.2, -2, 2.6, 4, 1.2);
        ctx.fill();
      } finally {
        ctx.restore();
      }
    };

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = stateRef.current;
      const arena = getArenaMeta(s.arenaId);
      const effectiveStepSec = s.boosting
        ? s.currentStepSec / TURBO_SPEED_MULT
        : s.currentStepSec;
      const moveT =
        s.phase === 'playing' ? clamp(s.stepAccum / Math.max(0.01, effectiveStepSec), 0, 1) : 1;

      const reducedMotion = isPixelcoreReducedMotion();

      ctx.save();
      try {
      // Screen shake
      if (s.shakeTime > 0 && !reducedMotion) {
        const mag = s.shakeMag * (s.shakeTime / 0.34);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // 1. Deep neon gradient backdrop
      const bgGrad = getCachedSnakeGrad(ctx, `${arena.bgTop}|${arena.bgBot}`, () => {
        const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        g.addColorStop(0, arena.bgTop);
        g.addColorStop(1, arena.bgBot);
        return g;
      });
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // 2. Subtle twinkling background starlight / fireflies
      for (const st of s.stars) {
        const a = 0.16 + 0.32 * (0.5 + 0.5 * Math.sin(now * 0.001 * st.speed + st.phase));
        ctx.globalAlpha = a;
        ctx.fillStyle = st.color;
        ctx.fillRect(st.x, st.y, st.size, st.size);
      }
      ctx.globalAlpha = 1;

      // 3. Subtle checkerboard + crisp neon grid lines
      ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
      for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = (row % 2); col < GRID_COLS; col += 2) {
          ctx.fillRect(col * CELL, row * CELL, CELL, CELL);
        }
      }
      ctx.strokeStyle = arena.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = CELL; x < CANVAS_W; x += CELL) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, CANVAS_H);
      }
      for (let y = CELL; y < CANVAS_H; y += CELL) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(CANVAS_W, y + 0.5);
      }
      ctx.stroke();

      // 4. Arena perimeter neon frame (dashed wrap-around indicator for Meadow, solid energy wall for others)
      if (arena.wrapWalls) {
        const ox = 1;
        const oy = 1;
        const ow = CANVAS_W - 2;
        const oh = CANVAS_H - 2;
        const t = 2;
        const dash = 8;
        const period = 14;
        const phase = Math.floor(now * 0.018) % period;
        const botPhase = (period - phase) % period;
        const innerH = oh - t * 2;
        ctx.fillStyle = 'rgba(52, 211, 153, 0.42)';
        for (let d = phase - period; d < ow; d += period) {
          const sx = Math.max(0, d);
          const ex = Math.min(ow, d + dash);
          if (ex > sx) ctx.fillRect(ox + sx, oy, ex - sx, t);
        }
        for (let d = botPhase - period; d < ow; d += period) {
          const sx = Math.max(0, d);
          const ex = Math.min(ow, d + dash);
          if (ex > sx) ctx.fillRect(ox + sx, oy + oh - t, ex - sx, t);
        }
        for (let d = phase - period; d < innerH; d += period) {
          const sy = Math.max(0, d);
          const ey = Math.min(innerH, d + dash);
          if (ey > sy) ctx.fillRect(ox + ow - t, oy + t + sy, t, ey - sy);
        }
        for (let d = botPhase - period; d < innerH; d += period) {
          const sy = Math.max(0, d);
          const ey = Math.min(innerH, d + dash);
          if (ey > sy) ctx.fillRect(ox, oy + t + sy, t, ey - sy);
        }
      } else {
        fillSnakeRectBorder(ctx, 0, 0, CANVAS_W, CANVAS_H, 6, arena.accentSoftRgba);
        fillSnakeRectBorder(ctx, 1, 1, CANVAS_W - 2, CANVAS_H - 2, 2, arena.borderOuter);
      }

      // Fever / Turbo edge energy sheen
      if (s.feverTime > 0 || s.boosting) {
        const pulseA = 0.14 + 0.08 * Math.sin(now * 0.015);
        const sheenColor =
          s.feverTime > 0
            ? `rgba(253, 224, 71, ${pulseA + 0.15})`
            : `rgba(34, 211, 238, ${pulseA + 0.12})`;
        fillSnakeRectBorder(ctx, 0, 0, CANVAS_W, CANVAS_H, 8, sheenColor);
      }

      // 5. Handcrafted Neon Obstacles (Cyber / Abyss)
      for (const obs of arena.obstacles) {
        const ox = obs.x * CELL;
        const oy = obs.y * CELL;
        // Soft outer glow halo (no blur!)
        ctx.fillStyle = arena.obstacleGlowRgba;
        ctx.fillRect(ox - 2, oy - 2, CELL + 4, CELL + 4);
        // Dark rim
        ctx.fillStyle = '#0f172a';
        drawRoundedRectPath(ctx, ox + 0.5, oy + 0.5, CELL - 1, CELL - 1, 4);
        ctx.fill();
        // Main neon crystal block
        ctx.fillStyle = arena.obstacleFill;
        drawRoundedRectPath(ctx, ox + 2, oy + 2, CELL - 4, CELL - 4, 3);
        ctx.fill();
        // Top-left bevel highlight + pulsing inner core
        ctx.fillStyle = arena.obstacleHighlight;
        ctx.fillRect(ox + 4, oy + 3.5, CELL - 8, 2);
        const corePulse = 0.55 + 0.45 * Math.sin(now * 0.005 + obs.x * 0.6 + obs.y * 0.4);
        ctx.globalAlpha = corePulse;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox + 8, oy + 8, 4, 4);
        ctx.globalAlpha = 1;
      }

      // 6. Paired Wormhole Portals (Portal Arena)
      for (const pair of arena.portals) {
        for (const pt of [pair.a, pair.b]) {
          const px = pt.x * CELL + CELL / 2;
          const py = pt.y * CELL + CELL / 2;
          const rot = now * 0.004 * (pair.id === 'A' ? 1 : -1);

          // Concentric swirling halo
          ctx.fillStyle = pair.glowRgba;
          ctx.beginPath();
          ctx.arc(px, py, 14.5 + Math.sin(now * 0.008) * 1.6, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          try {
            ctx.translate(px, py);
            ctx.rotate(rot);
            ctx.strokeStyle = pair.outerColor;
            ctx.lineWidth = 2.6;
            ctx.setLineDash(DASH_6_4);
            ctx.beginPath();
            ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
            ctx.stroke();

            ctx.rotate(-rot * 2.1);
            ctx.strokeStyle = pair.coreColor;
            ctx.lineWidth = 2;
            ctx.setLineDash(DASH_4_3);
            ctx.beginPath();
            ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash(DASH_EMPTY);

            ctx.fillStyle = '#090b1d';
            ctx.beginPath();
            ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
          } finally {
            ctx.restore();
          }
        }
      }

      // Portal entry ghost flash
      if (s.portalEntryGhost) {
        const g = s.portalEntryGhost;
        const frac = clamp(g.life / g.maxLife, 0, 1);
        ctx.globalAlpha = frac * 0.8;
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.arc(g.x, g.y, 11 * frac, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // 7. Special & Normal Pulsing Pixel Fruits
      for (const food of s.foods) {
        drawFruit(ctx, food, now);
      }

      // 8. Speed / Burst Trail Particles
      for (const pt of s.particles) {
        const alpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x - pt.size / 2), Math.round(pt.y - pt.size / 2), pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      // 9. Smooth Interpolated Shimmering Furry Snake
      const interpPts: Array<{ x: number; y: number; jumped: boolean }> = [];
      for (let i = 0; i < s.snake.length; i++) {
        const curr = s.snake[i];
        const prev = s.prevSnake[i] ?? curr;
        interpPts.push(getInterpolatedSegmentPos(curr, prev, moveT, arena.wrapWalls));
      }

      const baseHeadColor = character.hairColor || '#f97316';
      const tailColor = arena.accentHex;
      const feverMode = s.feverTime > 0;
      const boostMode = s.boosting;

      // Draw body from tail to neck so head overlaps cleanly on top
      for (let i = interpPts.length - 1; i >= 1; i--) {
        const p = interpPts[i];
        const pAhead = interpPts[i - 1];
        const frac = i / Math.max(1, interpPts.length - 1);
        const radius = 8.4 - frac * 3.1; // gracefully tapers toward the tail

        // Shimmer wave traveling down the snake spine
        const wave = 0.5 + 0.5 * Math.sin(now * 0.011 - i * 0.52);
        const segColor = feverMode
          ? lerpColor('#fde047', '#22d3ee', (frac + wave * 0.45) % 1)
          : boostMode
            ? lerpColor(baseHeadColor, '#22d3ee', clamp(frac * 0.7 + wave * 0.35, 0, 1))
            : lerpColor(baseHeadColor, tailColor, clamp(frac * 0.85, 0, 1));

        // Draw smooth connecting capsule if adjacent segment did not wrap/teleport
        const dist = Math.hypot(pAhead.x - p.x, pAhead.y - p.y);
        if (dist > 0.5 && dist < CELL * 1.65) {
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = radius * 2 + 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(pAhead.x, pAhead.y);
          ctx.stroke();

          ctx.strokeStyle = segColor;
          ctx.lineWidth = radius * 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(pAhead.x, pAhead.y);
          ctx.stroke();
        } else {
          // Standalone rounded segment (e.g., right across a wrap/portal boundary)
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius + 1.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = segColor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Cute dorsal shimmer dot / scale highlight along the spine
        if (i % 2 === 1 || wave > 0.78) {
          ctx.fillStyle = feverMode
            ? '#ffffff'
            : boostMode
              ? 'rgba(165, 243, 252, 0.85)'
              : 'rgba(255, 255, 255, 0.42)';
          const dotR = Math.max(1.5, radius * 0.36);
          ctx.beginPath();
          ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Cute fluffy tail tuft at the very end!
      if (interpPts.length >= 2) {
        const tail = interpPts[interpPts.length - 1];
        const beforeTail = interpPts[interpPts.length - 2];
        const td = Math.hypot(beforeTail.x - tail.x, beforeTail.y - tail.y);
        if (td > 0.5 && td < CELL * 1.65) {
          const tailAng = Math.atan2(tail.y - beforeTail.y, tail.x - beforeTail.x);
          const wag = Math.sin(now * 0.015) * 0.25;
          ctx.save();
          try {
            ctx.translate(tail.x, tail.y);
            ctx.rotate(tailAng + wag);
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.moveTo(0, -4);
            ctx.lineTo(8.5, 0);
            ctx.lineTo(0, 4);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = feverMode ? '#fde047' : character.skinColor || '#fff7ed';
            ctx.beginPath();
            ctx.moveTo(0.8, -2.5);
            ctx.lineTo(6.8, 0);
            ctx.lineTo(0.8, 2.5);
            ctx.closePath();
            ctx.fill();
          } finally {
            ctx.restore();
          }
        }
      }

      // Draw Cute Furry Head on top
      if (interpPts.length > 0) {
        const headPt = interpPts[0];
        const nearFood = s.foods.some(
          (f) => Math.hypot(f.x * CELL + CELL / 2 - headPt.x, f.y * CELL + CELL / 2 - headPt.y) < 52
        );
        drawFurryHead(
          ctx,
          headPt.x,
          headPt.y,
          s.visualHeadAngle,
          now,
          feverMode,
          boostMode,
          nearFood,
          s.headTeleportScale
        );
      }

      // 10. Pixelfx Kinetic VFX Bursts & Koi-Density Micro-Pixel Particles
      for (const fx of s.fxList) {
        drawPixelfxEffect(ctx, fx, now);
      }
      renderKoiParticles(ctx, s.koiParticles, now);

      // 11. Floating Score / Coin Popups
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const fl of s.floaters) {
        const alpha = clamp(fl.life / fl.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        const fontSize = Math.max(10, Math.round(12 * fl.scale));
        ctx.font = `900 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillStyle = '#0f172a';
        ctx.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
      }
      ctx.globalAlpha = 1;

      // 12. Subtle In-Canvas Status Banner (Fever / Burst / Milestone)
      if (s.bannerTimer > 0 && s.bannerText) {
        const bAlpha = clamp(s.bannerTimer * 1.4, 0, 1);
        ctx.globalAlpha = bAlpha;
        ctx.font = '800 12px system-ui, -apple-system, sans-serif';
        const textW = ctx.measureText(s.bannerText).width;
        const pillW = Math.min(CANVAS_W - 40, textW + 28);
        const pillX = (CANVAS_W - pillW) / 2;
        ctx.fillStyle = 'rgba(11, 14, 31, 0.86)';
        drawRoundedRectPath(ctx, pillX, 10, pillW, 24, 12);
        ctx.fill();
        ctx.strokeStyle = arena.accentHex;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.fillText(s.bannerText, CANVAS_W / 2, 22);
        ctx.globalAlpha = 1;
      }

      // 13. Full-canvas impact/powerup flash
      if (s.flashAlpha > 0.005 && !reducedMotion) {
        ctx.globalAlpha = s.flashAlpha;
        ctx.fillStyle = s.flashColor;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.globalAlpha = 1;
      }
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
        const s = stateRef.current;
        if (s.phase === 'paused' && pausedFrameDrawnRef.current) {
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
        lastTime = now;

        updateSimulation(dt);
        renderFrame(now);

        if (s.phase === 'paused') {
          pausedFrameDrawnRef.current = true;
          return;
        }
        pausedFrameDrawnRef.current = false;

        // Throttled HUD sync (~16fps) only during active simulation phase
        if (s.phase === 'playing' && now - s.lastHudSyncAt > 62) {
          s.lastHudSyncAt = now;
          syncHudNow();
        }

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
  }, [
    open,
    character.hairColor,
    character.skinColor,
    character.species,
    commitBestIfNeeded,
    depositCoins,
    playSfx,
    spawnBurstParticles,
    spawnFloater,
    spawnFood,
    spawnPixelfx,
    syncHudNow,
  ]);

  if (!open) return null;

  const currentArena = getArenaMeta(hud.arenaId);
  const arenaBest = bestStore[hud.arenaId];
  const honorGrade = getSnakeHonorGrade(hud.score);

  const activeMultiplier =
    (hud.boosting ? 2 : 1) *
    (hud.feverTime > 0 ? 2 : 1) *
    (currentArena.comboFeverEnabled ? Math.min(3, 1 + Math.floor(Math.max(0, hud.combo - 1) / 3) * 0.5) : 1);

  return (
    <div
      data-px-theme="arcade"
      role="dialog"
      aria-modal="true"
      aria-label="霓虹星穹福瑞贪吃蛇"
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
        className="px-modal max-h-[96dvh] w-full max-w-4xl text-slate-100 h-[min(94dvh,720px)] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Top Header */}
        <div className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-4 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="neonsnake" size={24} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6" />
            <h2 className="truncate whitespace-nowrap text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              霓虹星穹福瑞贪吃蛇
            </h2>
            <span className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap text-[10px] sm:inline-flex">
              <PixelUiIcon name={currentArena.icon} size={11} />
              <span>{currentArena.badge}</span>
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
              {hud.phase === 'paused' ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {hud.phase === 'paused' ? '继续' : '暂停'}
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
              </span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                prepareArena(hud.arenaId, true);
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

        {/* Main Body: 600x440 Canvas + Compact Side HUD */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-1.5 sm:flex-row sm:overflow-hidden [@media(max-height:480px)_and_(min-width:480px)]:flex-row [@media(max-height:480px)_and_(min-width:480px)]:overflow-hidden [[data-px-fullscreen=true]_&]:lg:gap-3 [[data-px-fullscreen=true]_&]:lg:p-3">
          {/* Playfield Canvas Container */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 [@media(max-width:639px)_and_(min-height:481px)]:flex-none [@media(max-width:479px)_and_(max-height:480px)]:flex-none [@media(max-height:480px)_and_(min-width:480px)]:h-full">
            <div
              className={`px-arcade-stage relative w-full sm:min-h-0 [@media(max-width:639px)_and_(min-height:481px)]:!flex-none [@media(max-width:639px)_and_(min-height:481px)]:min-h-[240px] [@media(max-width:479px)_and_(max-height:480px)]:!flex-none [@media(min-width:480px)_and_(max-height:480px)]:flex-1 [@media(min-width:480px)_and_(max-height:480px)]:min-h-0 [@media(min-width:480px)_and_(max-height:480px)]:h-full ${
                hud.phase === 'ready'
                  ? '[@media(max-width:639px)_and_(min-height:481px)]:h-[min(58dvh,300px)] [@media(max-width:479px)_and_(max-height:480px)]:min-h-[208px] [@media(max-width:479px)_and_(max-height:480px)]:h-[232px]'
                  : '[@media(max-width:639px)_and_(min-height:481px)]:h-[min(46dvh,360px)] [@media(max-width:479px)_and_(max-height:480px)]:min-h-[168px] [@media(max-width:479px)_and_(max-height:480px)]:h-[180px]'
              }`}
            >
              <div
                className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#080d1a] shadow-[4px_4px_0_0_#070412]"
                style={{ '--px-aspect': String(CANVAS_W / CANVAS_H) } as CSSProperties}
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  className="block h-full w-full select-none"
                />
              </div>

              {/* Ready / Arena Select Overlay */}
              {hud.phase === 'ready' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2.5 text-center sm:p-4 [@media(max-height:480px)]:p-2">
                  <div className="m-auto flex w-full max-w-[490px] [@media(max-height:480px)]:max-w-[520px] flex-col items-center">
                  <PixelArcadeCartridgeIcon id="neonsnake" size={32} className="mb-1 sm:mb-1.5 [@media(max-height:480px)]:hidden" />
                  <div className="px-plate mb-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] text-emerald-200 sm:px-3 sm:text-[11px] [@media(max-height:480px)]:hidden">
                    <Sparkles className="h-3.5 w-3.5" />
                    <PixelUiIcon name="paw" size={12} />
                    <span>{character.nickname} 的星穹贪吃蛇</span>
                  </div>
                  <h3 className="text-lg font-black tracking-wide text-white sm:text-2xl [@media(max-height:480px)]:text-base [@media(max-height:480px)]:leading-tight">
                    霓虹星穹福瑞贪吃蛇
                  </h3>
                  <p className="mt-0.5 max-w-md text-[10px] text-slate-300 sm:mt-1 sm:text-[11px] [@media(max-height:480px)]:hidden">
                    {currentArena.subtitle}
                  </p>

                  {/* 4 Progressive Arena Cards */}
                  <div className="mt-2 grid w-full max-w-[490px] grid-cols-2 gap-1 text-left sm:mt-3 sm:gap-1.5 [@media(max-height:480px)]:mt-1.5 [@media(max-height:480px)]:max-w-[520px] [@media(max-height:480px)]:gap-1">
                    {ARENAS.map((ar) => {
                      const selected = ar.id === hud.arenaId;
                      const rec = bestStore[ar.id];
                      return (
                        <button
                          key={ar.id}
                          type="button"
                          onClick={() => prepareArena(ar.id, false)}
                          className={`border-2 px-2 py-1 transition sm:px-2.5 sm:py-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:px-1.5 ${
                            selected
                              ? 'border-emerald-300 bg-emerald-950/75 text-white shadow-[3px_3px_0_0_#070412]'
                              : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-black">
                            <span className="inline-flex items-center gap-1">
                              <PixelUiIcon name={ar.icon} size={13} />
                              <span>{ar.shortName}</span>
                            </span>
                            <span className="inline-flex items-center gap-0.5 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-[10px] text-amber-300">
                              <span>×{ar.coinMult}</span>
                              <PixelUiIcon name="honey" size={10} />
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400 [@media(max-height:480px)]:truncate">
                            {ar.badge} · 最高 {rec.bestScore}分 / {rec.maxLength}节
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => prepareArena(hud.arenaId, true)}
                    className="px-btn px-btn-accent mt-2.5 px-5 py-1.5 text-xs sm:mt-3.5 sm:px-6 sm:py-2 sm:text-sm [@media(max-height:480px)]:mt-2 [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:px-4 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span className="inline-flex items-center gap-1">
                      <span>开始冲刺（</span>
                      <PixelUiIcon name={currentArena.icon} size={13} />
                      <span>{currentArena.shortName}）</span>
                    </span>
                  </button>

                  <p className="mt-1.5 text-[10px] text-slate-400 sm:mt-2 [@media(max-height:480px)]:hidden">
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      WASD / 方向键转向 · 按住 Shift / Space 极速冲刺（×2高风险积分！）
                    </span>
                    <span className="md:hidden [@media(pointer:coarse)]:inline">
                      触控方向键转向 · 长按冲刺键极速冲刺（×2高风险积分！）
                    </span>
                  </p>
                  </div>
                </div>
              )}

              {/* Pause Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#09061a]/90 p-2.5 text-center sm:p-4">
                  <div className="px-card m-auto w-full max-w-[320px] bg-[#0e0a24]/96 px-4 py-4 text-center sm:py-5">
                    <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#0e302a] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-emerald-200" />
                    </div>
                    <h3 className="text-lg font-black tracking-wide text-white">游戏已暂停</h3>
                    <p className="mt-1 hidden font-mono text-[10px] font-bold text-slate-300 md:block [@media(pointer:coarse)]:hidden">
                      [P] 继续 · [R] 重开
                    </p>
                    <p className="mt-1 inline-flex items-center justify-center gap-1 text-[11px] text-slate-400">
                      <PixelUiIcon name={currentArena.icon} size={12} />
                      <span className="tabular-nums">{currentArena.shortName} · 得分 {hud.score.toLocaleString()} · 长度 {hud.length}</span>
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={togglePause}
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
                        onClick={() => prepareArena(hud.arenaId, true)}
                        className="px-btn px-3.5 py-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>
                          重开
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => prepareArena(hud.arenaId, false)}
                        className="px-btn px-3 py-1.5 text-xs"
                      >
                        <span>切换赛场</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Game Over Overlay */}
              {hud.phase === 'gameover' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#160a1c]/94 p-2.5 text-center sm:p-4 [@media(max-height:480px)]:p-2">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div
                    className={`mb-1 flex h-11 w-11 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8 items-center justify-center border-2 border-[#1c1018] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018] ${
                      hud.isNewBestScore || hud.isNewMaxLength ? 'bg-[#36200b]' : 'bg-[#3a1220]'
                    }`}
                  >
                    <PixelUiIcon
                      name={hud.isNewBestScore || hud.isNewMaxLength ? 'trophy' : 'skull'}
                      size={26}
                      className="[@media(max-height:480px)]:!h-5 [@media(max-height:480px)]:!w-5"
                    />
                  </div>
                  <h3 className="mt-0.5 text-xl font-black text-rose-200 sm:text-2xl [@media(max-height:480px)]:text-lg [@media(max-height:480px)]:leading-tight">
                    冲刺结束！
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">{hud.deathReason}</p>

                  <div className="mt-2 [@media(max-height:480px)]:mt-1 flex flex-wrap items-center justify-center gap-1.5">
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
                    {hud.isNewBestScore && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-2 py-0.5 text-[11px] font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>

                  <div className="mt-2 [@media(max-height:480px)]:mt-1 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
                    <span className="px-plate px-2.5 py-1 [@media(max-height:480px)]:py-0.5 text-cyan-100">
                      得分 <strong className="text-white">{hud.score.toLocaleString()}</strong>
                    </span>
                    <span className="px-plate px-2.5 py-1 [@media(max-height:480px)]:py-0.5 text-emerald-100">
                      长度 <strong className="text-white">{hud.length}</strong> 节
                    </span>
                    <span className="px-plate inline-flex items-center gap-1 px-2.5 py-1 [@media(max-height:480px)]:py-0.5 text-amber-200">
                      <span>本局收益</span>
                      <strong>+{hud.sessionCoins}</strong>
                      <PixelUiIcon name="honey" size={12} />
                    </span>
                  </div>

                  {!hud.isNewBestScore && hud.isNewMaxLength && (
                    <div className="px-plate mt-1.5 [@media(max-height:480px)]:mt-1 inline-flex items-center gap-1 border-amber-300 px-3 py-0.5 text-[11px] text-amber-200">
                      <Trophy className="h-3.5 w-3.5" />
                      <span>刷新赛场最长身躯纪录！</span>
                    </div>
                  )}

                  {hud.lastEndCoins > 0 && (
                    <p className="mt-1.5 [@media(max-height:480px)]:mt-1 inline-flex items-center justify-center gap-1 text-[11px] text-amber-300/90">
                      <span>结算奖励 +{hud.lastEndCoins}</span>
                      <PixelUiIcon name="honey" size={12} />
                      <span>已自动存入小镇蜜罐钱包！</span>
                    </p>
                  )}

                  {hud.coinSaveFailed && (
                    <div className="px-plate mt-1.5 [@media(max-height:480px)]:mt-1 inline-flex flex-wrap items-center justify-center gap-1 border-rose-400 px-3 py-1 [@media(max-height:480px)]:py-0.5 text-[11px] font-bold text-rose-200">
                      <span>× 账本存储写入失败，本局蜜罐币暂未入账，请释放存储空间后重试</span>
                    </div>
                  )}
                  {hud.bestSaveFailed && (
                    <div
                      role="alert"
                      className="px-plate mt-1.5 [@media(max-height:480px)]:mt-1 inline-flex flex-wrap items-center justify-center gap-1 border-amber-400 px-3 py-1 [@media(max-height:480px)]:py-0.5 text-[11px] font-bold text-amber-200"
                    >
                      <span>⚠ 浏览器存储空间不足，本次最高纪录未能写入本地存档</span>
                    </div>
                  )}

                  <div className="mt-3 [@media(max-height:480px)]:mt-1.5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => prepareArena(hud.arenaId, true)}
                      className="px-btn px-btn-accent px-5 py-2 [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:py-1 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        再来一局
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => prepareArena(hud.arenaId, false)}
                      className="px-btn px-4 py-2 [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:py-1 text-xs"
                    >
                      <span>选其他赛场</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-btn px-4 py-2 [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:py-1 text-xs"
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
          <div className="flex min-h-0 w-full shrink-0 flex-col gap-1.5 [@media(max-height:480px)]:gap-1 overflow-y-auto pr-0.5 [@media(max-width:639px)_and_(min-height:481px)]:max-h-none [@media(max-width:639px)_and_(min-height:481px)]:overflow-visible [@media(max-width:479px)_and_(max-height:480px)]:max-h-none [@media(max-width:479px)_and_(max-height:480px)]:overflow-visible [@media(max-height:480px)_and_(min-width:480px)_and_(max-width:639px)]:w-[206px] [@media(max-height:480px)_and_(min-width:480px)]:h-full [@media(max-height:480px)_and_(min-width:480px)]:overflow-y-auto sm:w-[228px] md:w-[238px] [[data-px-fullscreen=true]_&]:md:w-[264px]">
            {/* Score, Length, Stamina & Fever Card */}
            <div className="px-card order-1 p-2 [@media(max-height:480px)]:p-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--px-muted)]">当前得分</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                  <Trophy className="h-3 w-3" />
                  最高 {arenaBest.bestScore}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between">
                <span className="font-mono text-xl [@media(max-height:480px)]:text-base font-black tracking-tight text-white">
                  {hud.score.toLocaleString()}
                </span>
                <span className="text-xs font-black text-emerald-300">
                  长度 {hud.length}{' '}
                  <span className="text-[10px] font-normal text-slate-400">
                    (最长 {arenaBest.maxLength})
                  </span>
                </span>
              </div>

              {/* Stamina / Turbo Dash Bar */}
              <div className="mt-1.5 [@media(max-height:480px)]:mt-1 border-t-2 border-[var(--px-ink)] pt-1.5 [@media(max-height:480px)]:pt-1">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className={`inline-flex items-center gap-1 ${hud.boosting ? 'text-cyan-300' : 'text-slate-300'}`}>
                    <Zap className="h-3 w-3 text-amber-300" />
                    <span>冲刺体力 {hud.boosting ? '(×2激活!)' : ''}</span>
                  </span>
                  <span className="font-mono text-cyan-200">{hud.stamina}%</span>
                </div>
                <div className="px-bar mt-1 [@media(max-height:480px)]:mt-0.5 h-2 [@media(max-height:480px)]:h-1.5">
                  <div
                    className={`px-bar-fill transition-all duration-75 ${
                      hud.boosting
                        ? 'bg-gradient-to-r from-cyan-400 to-amber-300'
                        : 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                    }`}
                    style={{ width: `${hud.stamina}%` }}
                  />
                </div>
              </div>

              {/* Fever & Combo Badges */}
              <div
                className={`mt-1.5 [@media(max-height:480px)]:mt-1 flex items-center justify-between gap-1 text-[10px] font-bold ${
                  hud.feverTime === 0 && activeMultiplier === 1 ? '[@media(max-height:480px)]:hidden' : ''
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 tabular-nums ${
                    hud.feverTime > 0
                      ? 'border-amber-300 bg-amber-950/70 text-amber-200'
                      : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400'
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  {hud.feverTime > 0 ? `星果 ${hud.feverTime.toFixed(1)}s` : '星果未激活'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 tabular-nums ${
                    activeMultiplier > 1
                      ? 'border-pink-400 bg-pink-950/70 text-pink-200'
                      : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  倍率 ×{activeMultiplier}
                </span>
              </div>
            </div>

            {/* 4 Arena Quick Switcher */}
            <div className={`px-card order-3 p-2 ${hud.phase === 'ready' ? 'hidden sm:block' : ''}`}>
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="map" size={12} />
                  <span>4大渐进赛场</span>
                </span>
                <span className="text-[10px] text-amber-300">点击切换</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {ARENAS.map((ar) => {
                  const active = ar.id === hud.arenaId;
                  return (
                    <button
                      key={ar.id}
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        prepareArena(ar.id, hud.phase === 'playing');
                      }}
                      className={`border-2 px-1.5 py-1 text-left transition ${
                        active
                          ? 'border-emerald-400 bg-emerald-950/75 text-white'
                          : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400 hover:border-slate-500 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1 truncate text-[10px] font-black">
                        <PixelUiIcon name={ar.icon} size={12} />
                        <span className="truncate">{ar.shortName}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        高{bestStore[ar.id].bestScore} · {bestStore[ar.id].maxLength}节
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Special Fruits Legend */}
            <div className="px-card order-4 p-2">
              <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
                <PixelUiIcon name="treasure" size={12} />
                <span>特殊果实与奖励</span>
              </div>
              <div className="space-y-0.5 text-[10px]">
                <div className="flex items-center justify-between text-rose-200">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="heart" size={11} />
                    <span>普通浆果</span>
                  </span>
                  <span className="text-slate-300">+10分 · +1节</span>
                </div>
                <div className="flex items-center justify-between text-amber-200">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="honey" size={11} />
                    <span>金蜜罐</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
                    <span>+30分 · +3</span>
                    <PixelUiIcon name="honey" size={10} />
                    <span>直发</span>
                  </span>
                </div>
                <div className="flex items-center justify-between text-cyan-200">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="star" size={11} />
                    <span>加速星果</span>
                  </span>
                  <span className="text-cyan-300 font-bold">+50分 · 5s ×2狂热</span>
                </div>
              </div>
            </div>

            {/* Desktop Clean 1-Line Keyboard Hint */}
            <div className="px-card order-5 hidden items-center justify-between gap-1 px-2 py-1.5 text-[10px] text-slate-300 md:flex [@media(pointer:coarse)]:hidden">
              <span className="inline-flex items-center gap-1 font-bold text-cyan-200">
                <PixelUiIcon name="keyboard" size={12} />
                <span>WASD / 方向键转向</span>
              </span>
              <span className="font-mono text-[10px] font-bold text-amber-300">Shift/Space 冲刺</span>
            </div>

            {/* Compact Touch / Click D-Pad + Turbo (Auto on mobile/coarse; toggleable on all viewports) */}
            {(hud.phase === 'playing' || hud.phase === 'paused') && showTouchPad && (
              <div className="px-card order-2 block p-2 [@media(max-height:480px)]:p-1.5 [@media(min-width:640px)_and_(min-height:481px)]:order-last">
                <div className="flex items-center justify-between gap-2 [@media(max-height:480px)]:gap-1.5">
                  <div className="grid grid-cols-3 gap-1">
                    <div />
                    <button
                      type="button"
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        queueDirection({ x: 0, y: -1 });
                      }}
                      className="px-btn h-10 w-10 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8 [@media(max-height:480px)]:!min-h-[32px] touch-none select-none p-0"
                      aria-label="向上"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <div />
                    <button
                      type="button"
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        queueDirection({ x: -1, y: 0 });
                      }}
                      className="px-btn h-10 w-10 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8 [@media(max-height:480px)]:!min-h-[32px] touch-none select-none p-0"
                      aria-label="向左"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        queueDirection({ x: 0, y: 1 });
                      }}
                      className="px-btn h-10 w-10 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8 [@media(max-height:480px)]:!min-h-[32px] touch-none select-none p-0"
                      aria-label="向下"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        queueDirection({ x: 1, y: 0 });
                      }}
                      className="px-btn h-10 w-10 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8 [@media(max-height:480px)]:!min-h-[32px] touch-none select-none p-0"
                      aria-label="向右"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors on synthetic/unsupported pointers
                      }
                      stateRef.current.boostInputTouch = true;
                    }}
                    onPointerUp={() => {
                      stateRef.current.boostInputTouch = false;
                    }}
                    onPointerCancel={() => {
                      stateRef.current.boostInputTouch = false;
                    }}
                    onLostPointerCapture={() => {
                      stateRef.current.boostInputTouch = false;
                    }}
                    className={`px-btn h-[84px] [@media(max-height:480px)]:h-[68px] flex-1 flex-col touch-none select-none text-xs ${
                      hud.boosting ? 'px-btn-accent' : ''
                    }`}
                  >
                    <Zap className="h-5 w-5" />
                    <span className="mt-0.5">按住冲刺</span>
                    <span className="hidden text-[10px] font-semibold opacity-80 md:inline [@media(pointer:coarse)]:hidden">
                      Shift/Space
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Hint Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5 text-[11px] text-[var(--px-muted)] [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px]">
          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
            控制：<strong className="text-slate-200">WASD / 方向键</strong> 转向 ·{' '}
            <strong className="text-cyan-300">按住 Shift / Space</strong> 极速冲刺(×2分) ·{' '}
            <strong className="text-slate-200">P</strong> 暂停 ·{' '}
            <strong className="text-slate-200">Esc</strong> 退出
          </span>
          <span className="md:hidden [@media(pointer:coarse)]:inline">
            触控：方向键转向 · 长按冲刺键加速（×2分）
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                setShowTouchPad((prev) => !prev);
              }}
              className="px-btn inline-flex shrink-0 px-2 py-0.5 text-[10px] [@media(max-height:480px)]:!min-h-[22px]"
              title="显示或隐藏屏幕方向键"
            >
              {showTouchPad ? '隐藏方向键' : '触控方向键'}
            </button>
            <span className="inline-flex items-center gap-1 tabular-nums text-amber-300/90">
              <span>本局蜜罐币收益：+{hud.sessionCoins}</span>
              <PixelUiIcon name="honey" size={12} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
