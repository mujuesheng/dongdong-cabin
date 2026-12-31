import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  Flame,
  Hammer,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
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
  emitKoiVictoryShower,
  renderKoiParticles,
  spawnKoiParticle,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';
import {
  bevelRect,
  drawWorldCharacter,
  rect,
  shadeHex,
} from '../lib/pixelRenderer';
import { soundEngine } from '../lib/sound';
import { useVisibilityPause } from '../lib/useVisibilityPause';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';

// ---------------------------------------------------------------------------
// Constants & Storage
// ---------------------------------------------------------------------------

const CANVAS_W = 580;
const CANVAS_H = 390;
const HORIZON_Y = 104;
const FEVER_THRESHOLD = 12;
const MAX_TIME_CAP = 75;
const MAX_RUN_INSTANT_COINS = 20;
const BEST_STORAGE_KEY = 'dongdong_whack_best_v1';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type WhackModeId = 'cozy' | 'carnival' | 'frenzy';
type GamePhase = 'ready' | 'playing' | 'paused' | 'finished';

interface ArcadeHonorGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  badgeClass: string;
  letterClass: string;
}

function getWhackHonorGrade(score: number, mode: WhackModeId): ArcadeHonorGrade {
  const mult = mode === 'frenzy' ? 1.25 : mode === 'carnival' ? 1.0 : 0.72;
  if (score >= Math.round(1450 * mult)) {
    return {
      grade: 'S',
      title: '疾风锤神',
      badgeClass: 'border-amber-300 bg-[#3a2408] text-amber-200',
      letterClass: 'border-amber-200 bg-amber-400 text-[#1c1004]',
    };
  }
  if (score >= Math.round(950 * mult)) {
    return {
      grade: 'A',
      title: '打地鼠王',
      badgeClass: 'border-cyan-300 bg-[#0b2638] text-cyan-200',
      letterClass: 'border-cyan-200 bg-cyan-400 text-[#051824]',
    };
  }
  if (score >= Math.round(450 * mult)) {
    return {
      grade: 'B',
      title: '闪电锤手',
      badgeClass: 'border-emerald-400 bg-[#0a2b20] text-emerald-200',
      letterClass: 'border-emerald-200 bg-emerald-400 text-[#041a12]',
    };
  }
  return {
    grade: 'C',
    title: '草地萌新',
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
type CritterKind = 'slime' | 'golden_fox' | 'clock_bunny' | 'bomb_goblin' | 'king_slime';
type BurrowState = 'empty' | 'rising' | 'up' | 'whacked' | 'retreating';

interface WhackBestRecord {
  bestScore: number;
  bestCombo: number;
}

interface ModeConfig {
  id: WhackModeId;
  icon: PixelUiIconName;
  name: string;
  fullLabel: string;
  subtitle: string;
  shortSubtitle: string;
  duration: number;
  minCoinBase: number;
  maxCoins: number;
  spawnIntervalStart: number;
  spawnIntervalEnd: number;
  stayMult: number;
  maxConcurrentStart: number;
  maxConcurrentEnd: number;
  doubleSpawnChance: number;
  theme: 'meadow' | 'carnival' | 'frenzy';
  accentHex: string;
  weights: Readonly<Record<CritterKind, number>>;
}

interface CritterSpec {
  kind: CritterKind;
  icon: PixelUiIconName;
  name: string;
  basePoints: number;
  penaltyPoints: number;
  instantCoins: number;
  bonusTime: number;
  hp: number;
  baseStay: number;
  riseSpeed: number;
  retreatSpeed: number;
  badgeText: string;
  badgeColor: string;
}

interface BurrowSlot {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  keyLabel: string;
  digitLabel: string;
  state: BurrowState;
  critter: CritterKind | null;
  pop: number; // 0 (underground) .. 1 (fully popped)
  stayTimer: number;
  maxStay: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  whackTimer: number;
  wasWhacked: boolean;
  cooldown: number;
  seed: number;
}

interface MalletSwing {
  id: number;
  holeIndex: number;
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  outcome: 'hit' | 'miss' | 'bomb' | 'king';
}

interface PixelParticle {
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

interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

interface HudSnapshot {
  phase: GamePhase;
  mode: WhackModeId;
  score: number;
  timeLeft: number;
  maxDuration: number;
  combo: number;
  maxCombo: number;
  isFever: boolean;
  hits: number;
  misses: number;
  bombsHit: number;
  kingsDefeated: number;
  foxesCaught: number;
  bunniesCaught: number;
  instantCoins: number;
  completionCoins: number;
  isNewBestScore: boolean;
  isNewBestCombo: boolean;
  storageSaveFailed: boolean;
  lastCallout: string;
  rankIcon: PixelUiIconName;
  rankTitle: string;
}

interface EngineState {
  phase: GamePhase;
  phaseEnteredAt: number;
  mode: WhackModeId;
  elapsed: number;
  timeLeft: number;
  maxDuration: number;
  score: number;
  combo: number;
  maxCombo: number;
  hits: number;
  misses: number;
  bombsHit: number;
  kingsDefeated: number;
  foxesCaught: number;
  bunniesCaught: number;
  instantCoins: number;
  completionCoins: number;
  previousBest: number;
  isNewBestScore: boolean;
  isNewBestCombo: boolean;
  storageSaveFailed: boolean;
  lastCallout: string;
  spawnTimer: number;
  burrows: BurrowSlot[];
  swings: MalletSwing[];
  effects: PixelfxEffectEntity[];
  particles: PixelParticle[];
  koiParticles: KoiParticle[];
  popups: FloatingPopup[];
  hoverHole: number;
  shakeTimer: number;
  shakeIntensity: number;
  flashTimer: number;
  flashColor: string;
  feverBannerTimer: number;
  nextId: number;
  hudSyncTimer: number;
}

// ---------------------------------------------------------------------------
// Mode & Critter Definitions
// ---------------------------------------------------------------------------

const MODE_ORDER: readonly WhackModeId[] = ['cozy', 'carnival', 'frenzy'];

const MODE_CONFIGS: Readonly<Record<WhackModeId, ModeConfig>> = {
  cozy: {
    id: 'cozy',
    icon: 'spring',
    name: '悠闲草地',
    fullLabel: '悠闲草地 · 45秒 · 温和出洞 · +20 蜜罐币起',
    subtitle: '45秒 · 温和出洞 · +20 蜜罐币起',
    shortSubtitle: '45秒 · +20币起',
    duration: 45,
    minCoinBase: 20,
    maxCoins: 55,
    spawnIntervalStart: 0.94,
    spawnIntervalEnd: 0.60,
    stayMult: 1.24,
    maxConcurrentStart: 2,
    maxConcurrentEnd: 3,
    doubleSpawnChance: 0.08,
    theme: 'meadow',
    accentHex: '#4ade80',
    weights: {
      slime: 58,
      golden_fox: 16,
      clock_bunny: 12,
      bomb_goblin: 6,
      king_slime: 8,
    },
  },
  carnival: {
    id: 'carnival',
    icon: 'firework',
    name: '夜市嘉年华',
    fullLabel: '夜市嘉年华 · 60秒 · 渐进加速 · +35 蜜罐币起',
    subtitle: '60秒 · 渐进加速 · +35 蜜罐币起',
    shortSubtitle: '60秒 · +35币起',
    duration: 60,
    minCoinBase: 35,
    maxCoins: 78,
    spawnIntervalStart: 0.76,
    spawnIntervalEnd: 0.37,
    stayMult: 0.96,
    maxConcurrentStart: 2,
    maxConcurrentEnd: 4,
    doubleSpawnChance: 0.25,
    theme: 'carnival',
    accentHex: '#fbbf24',
    weights: {
      slime: 45,
      golden_fox: 17,
      clock_bunny: 12,
      bomb_goblin: 15,
      king_slime: 11,
    },
  },
  frenzy: {
    id: 'frenzy',
    icon: 'sparkle',
    name: '极速狂潮',
    fullLabel: '极速狂潮 · 60秒 · 双洞齐出 & 炸弹陷阱 · +60 蜜罐币起',
    subtitle: '60秒 · 双洞齐出 & 炸弹陷阱 · +60 蜜罐币起',
    shortSubtitle: '60秒 · +60币起',
    duration: 60,
    minCoinBase: 60,
    maxCoins: 95,
    spawnIntervalStart: 0.56,
    spawnIntervalEnd: 0.27,
    stayMult: 0.80,
    maxConcurrentStart: 3,
    maxConcurrentEnd: 5,
    doubleSpawnChance: 0.58,
    theme: 'frenzy',
    accentHex: '#c084fc',
    weights: {
      slime: 34,
      golden_fox: 18,
      clock_bunny: 11,
      bomb_goblin: 24,
      king_slime: 13,
    },
  },
};

const CRITTER_SPECS: Readonly<Record<CritterKind, CritterSpec>> = {
  slime: {
    kind: 'slime',
    icon: 'spring',
    name: '调皮草史莱姆',
    basePoints: 15,
    penaltyPoints: 0,
    instantCoins: 0,
    bonusTime: 0,
    hp: 1,
    baseStay: 1.52,
    riseSpeed: 6.2,
    retreatSpeed: 5.5,
    badgeText: '+15分 · 1击',
    badgeColor: '#4ade80',
  },
  golden_fox: {
    kind: 'golden_fox',
    icon: 'paw',
    name: '黄金宝藏狐',
    basePoints: 45,
    penaltyPoints: 0,
    instantCoins: 2,
    bonusTime: 0,
    hp: 1,
    baseStay: 0.90,
    riseSpeed: 8.6,
    retreatSpeed: 7.4,
    badgeText: '+45分 +2币 速闪',
    badgeColor: '#fbbf24',
  },
  clock_bunny: {
    kind: 'clock_bunny',
    icon: 'clock',
    name: '发条时钟兔',
    basePoints: 25,
    penaltyPoints: 0,
    instantCoins: 0,
    bonusTime: 4,
    hp: 1,
    baseStay: 1.24,
    riseSpeed: 6.8,
    retreatSpeed: 6.0,
    badgeText: '+25分 +4秒',
    badgeColor: '#38bdf8',
  },
  bomb_goblin: {
    kind: 'bomb_goblin',
    icon: 'warning',
    name: '炸弹哥布林',
    basePoints: 0,
    penaltyPoints: 35,
    instantCoins: 0,
    bonusTime: 0,
    hp: 1,
    baseStay: 1.44,
    riseSpeed: 6.4,
    retreatSpeed: 5.6,
    badgeText: '-35分 · 断连击!',
    badgeColor: '#fb7185',
  },
  king_slime: {
    kind: 'king_slime',
    icon: 'crown',
    name: '彩虹史莱姆王',
    basePoints: 120,
    penaltyPoints: 0,
    instantCoins: 5,
    bonusTime: 0,
    hp: 3,
    baseStay: 2.45,
    riseSpeed: 5.0,
    retreatSpeed: 4.5,
    badgeText: '3HP · +120分 +5币',
    badgeColor: '#e879f9',
  },
};

const BURROW_LAYOUT: ReadonlyArray<{
  row: number;
  col: number;
  x: number;
  y: number;
  keyLabel: string;
  digitLabel: string;
}> = [
  { row: 0, col: 0, x: 135, y: 174, keyLabel: 'Q', digitLabel: '1' },
  { row: 0, col: 1, x: 290, y: 174, keyLabel: 'W', digitLabel: '2' },
  { row: 0, col: 2, x: 445, y: 174, keyLabel: 'E', digitLabel: '3' },
  { row: 1, col: 0, x: 135, y: 256, keyLabel: 'A', digitLabel: '4' },
  { row: 1, col: 1, x: 290, y: 256, keyLabel: 'S', digitLabel: '5' },
  { row: 1, col: 2, x: 445, y: 256, keyLabel: 'D', digitLabel: '6' },
  { row: 2, col: 0, x: 135, y: 338, keyLabel: 'Z', digitLabel: '7' },
  { row: 2, col: 1, x: 290, y: 338, keyLabel: 'X', digitLabel: '8' },
  { row: 2, col: 2, x: 445, y: 338, keyLabel: 'C', digitLabel: '9' },
];

const KEY_TO_HOLE: Readonly<Record<string, number>> = {
  q: 0,
  w: 1,
  e: 2,
  a: 3,
  s: 4,
  d: 5,
  z: 6,
  x: 7,
  c: 8,
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3,
  '5': 4,
  '6': 5,
  '7': 6,
  '8': 7,
  '9': 8,
};

const RAINBOW_COLORS = ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#c084fc'];

// ---------------------------------------------------------------------------
// Utility Helpers
// ---------------------------------------------------------------------------

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function loadBestRecord(): WhackBestRecord {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { bestScore: 0, bestCombo: 0 };
    }
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestCombo: 0 };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { bestScore: 0, bestCombo: 0 };
    }
    const rec = parsed as Record<string, unknown>;
    const bestScoreVal = Object.prototype.hasOwnProperty.call(rec, 'bestScore') ? rec.bestScore : undefined;
    const bestComboVal = Object.prototype.hasOwnProperty.call(rec, 'bestCombo') ? rec.bestCombo : undefined;
    return {
      bestScore:
        typeof bestScoreVal === 'number' && Number.isFinite(bestScoreVal)
          ? Math.max(0, Math.floor(bestScoreVal))
          : 0,
      bestCombo:
        typeof bestComboVal === 'number' && Number.isFinite(bestComboVal)
          ? Math.max(0, Math.floor(bestComboVal))
          : 0,
    };
  } catch {
    return { bestScore: 0, bestCombo: 0 };
  }
}

function saveBestRecord(rec: WhackBestRecord): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(
      BEST_STORAGE_KEY,
      JSON.stringify({
        bestScore: Math.max(0, Math.floor(rec.bestScore)),
        bestCombo: Math.max(0, Math.floor(rec.bestCombo)),
      })
    );
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {}
    }
    return true;
  } catch {
    // ignore storage errors
    return false;
  }
}

function createInitialBurrows(): BurrowSlot[] {
  return BURROW_LAYOUT.map((slot, idx) => ({
    index: idx,
    row: slot.row,
    col: slot.col,
    x: slot.x,
    y: slot.y,
    keyLabel: slot.keyLabel,
    digitLabel: slot.digitLabel,
    state: 'empty',
    critter: null,
    pop: 0,
    stayTimer: 0,
    maxStay: 1,
    hp: 0,
    maxHp: 1,
    hitFlash: 0,
    whackTimer: 0,
    wasWhacked: false,
    cooldown: 0,
    seed: idx * 0.17 + 0.13,
  }));
}

function createInitialEngine(mode: WhackModeId): EngineState {
  const cfg = MODE_CONFIGS[mode];
  return {
    phase: 'ready',
    phaseEnteredAt: 0,
    mode,
    elapsed: 0,
    timeLeft: cfg.duration,
    maxDuration: cfg.duration,
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    misses: 0,
    bombsHit: 0,
    kingsDefeated: 0,
    foxesCaught: 0,
    bunniesCaught: 0,
    instantCoins: 0,
    completionCoins: 0,
    previousBest: 0,
    isNewBestScore: false,
    isNewBestCombo: false,
    storageSaveFailed: false,
    lastCallout:
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches))
        ? '准备就绪！直接轻触地洞极速开敲！'
        : '准备就绪！点击地洞或按 QWE/ASD/ZXC (1-9) 开敲！',
    spawnTimer: 0.35,
    burrows: createInitialBurrows(),
    swings: [],
    effects: [],
    particles: [],
    koiParticles: [],
    popups: [],
    hoverHole: -1,
    shakeTimer: 0,
    shakeIntensity: 0,
    flashTimer: 0,
    flashColor: '#facc15',
    feverBannerTimer: 0,
    nextId: 1,
    hudSyncTimer: 0,
  };
}

function computeRank(score: number, mode: WhackModeId): { icon: PixelUiIconName; title: string } {
  const mult = mode === 'frenzy' ? 1.25 : mode === 'carnival' ? 1.0 : 0.72;
  if (score >= Math.round(1450 * mult)) return { icon: 'crown', title: '传说疾风锤神' };
  if (score >= Math.round(950 * mult)) return { icon: 'trophy', title: '绒谷打地鼠王' };
  if (score >= Math.round(550 * mult)) return { icon: 'star', title: '夜市闪电锤手' };
  if (score >= Math.round(250 * mult)) return { icon: 'sword', title: '草地见习锤手' };
  return { icon: 'spring', title: '悠闲敲地萌新' };
}

function computeCompletionCoins(mode: WhackModeId, score: number, hits: number): number {
  const cfg = MODE_CONFIGS[mode];
  if (hits <= 0 || score < 60) {
    return 0;
  }
  const targetScoreForBase = mode === 'frenzy' ? 600 : mode === 'carnival' ? 420 : 260;
  const targetHitsForBase = mode === 'frenzy' ? 18 : mode === 'carnival' ? 14 : 10;
  const perfRatio = clamp(Math.min(score / targetScoreForBase, hits / targetHitsForBase), 0, 1);
  const scaledBase = Math.round(cfg.minCoinBase * perfRatio);
  const scoreDivisor = mode === 'frenzy' ? 22 : mode === 'carnival' ? 24 : 22;
  const perfBonus = Math.floor((Math.floor(score / scoreDivisor) + Math.floor(hits * 0.5)) * 0.45);
  return clamp(Math.max(5, scaledBase + perfBonus), 0, cfg.maxCoins);
}

function makeHudSnapshot(eng: EngineState): HudSnapshot {
  const rank = computeRank(eng.score, eng.mode);
  return {
    phase: eng.phase,
    mode: eng.mode,
    score: eng.score,
    timeLeft: Math.max(0, eng.timeLeft),
    maxDuration: eng.maxDuration,
    combo: eng.combo,
    maxCombo: eng.maxCombo,
    isFever: eng.combo >= FEVER_THRESHOLD,
    hits: eng.hits,
    misses: eng.misses,
    bombsHit: eng.bombsHit,
    kingsDefeated: eng.kingsDefeated,
    foxesCaught: eng.foxesCaught,
    bunniesCaught: eng.bunniesCaught,
    instantCoins: eng.instantCoins,
    completionCoins: eng.completionCoins,
    isNewBestScore: eng.isNewBestScore,
    isNewBestCombo: eng.isNewBestCombo,
    storageSaveFailed: eng.storageSaveFailed,
    lastCallout: eng.lastCallout,
    rankIcon: rank.icon,
    rankTitle: rank.title,
  };
}

function rollCritterKind(cfg: ModeConfig, activeBurrows: BurrowSlot[]): CritterKind {
  // Limit simultaneous King Slimes to 1 and Bomb Goblins to at most 2
  let activeKings = 0;
  let activeBombs = 0;
  for (const b of activeBurrows) {
    if (b.state !== 'empty') {
      if (b.critter === 'king_slime') activeKings++;
      if (b.critter === 'bomb_goblin') activeBombs++;
    }
  }
  const entries: Array<[CritterKind, number]> = [
    ['slime', cfg.weights.slime],
    ['golden_fox', cfg.weights.golden_fox],
    ['clock_bunny', cfg.weights.clock_bunny],
    ['bomb_goblin', activeBombs >= 2 ? 0 : cfg.weights.bomb_goblin],
    ['king_slime', activeKings >= 1 ? 0 : cfg.weights.king_slime],
  ];
  const total = entries.reduce((acc, [, w]) => acc + w, 0);
  let r = Math.random() * total;
  for (const [kind, w] of entries) {
    r -= w;
    if (r <= 0) return kind;
  }
  return 'slime';
}

// ---------------------------------------------------------------------------
// Pixel Canvas Rendering Helpers (ZERO blur APIs!)
// ---------------------------------------------------------------------------

function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  const scx = Math.round(cx);
  const scy = Math.round(cy);
  const rxi = Math.max(1, Math.round(rx));
  const ryi = Math.max(1, Math.round(ry));
  ctx.fillStyle = color;
  for (let dy = -ryi; dy <= ryi; dy += 2) {
    const ny = dy / ryi;
    const rem = 1 - ny * ny;
    if (rem <= 0) continue;
    const span = Math.round(Math.sqrt(rem) * rxi);
    ctx.fillRect(scx - span, scy + dy, span * 2, 2);
  }
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  mode: ModeConfig,
  elapsed: number,
  isFever: boolean,
  character: CharacterConfig,
  nowMs: number,
  combo: number
): void {
  const theme = mode.theme;

  // 1. Sky Bands (crisp stepped pixel bands)
  if (theme === 'meadow') {
    rect(ctx, 0, 0, CANVAS_W, 24, '#38bdf8');
    rect(ctx, 0, 24, CANVAS_W, 24, '#7dd3fc');
    rect(ctx, 0, 48, CANVAS_W, 28, '#bae6fd');
    rect(ctx, 0, 76, CANVAS_W, 30, '#e0f2fe');
    // Pixel sun
    rect(ctx, 514, 14, 24, 24, '#fde047');
    rect(ctx, 518, 18, 16, 16, '#fef9c3');
    rect(ctx, 510, 24, 4, 4, '#fde047');
    rect(ctx, 540, 24, 4, 4, '#fde047');
    rect(ctx, 524, 8, 4, 4, '#fde047');
    rect(ctx, 524, 40, 4, 4, '#fde047');
  } else if (theme === 'carnival') {
    rect(ctx, 0, 0, CANVAS_W, 24, '#1e1b4b');
    rect(ctx, 0, 24, CANVAS_W, 26, '#312e81');
    rect(ctx, 0, 50, CANVAS_W, 26, '#581c87');
    rect(ctx, 0, 76, CANVAS_W, 30, '#9a3412');
    // Twinkling stars
    const stars = [
      [88, 14], [148, 22], [218, 12], [312, 18], [392, 10], [462, 24], [528, 14],
    ];
    for (let i = 0; i < stars.length; i++) {
      const tw = (Math.floor(elapsed * 4) + i) % 3 === 0;
      rect(ctx, stars[i][0], stars[i][1], tw ? 4 : 2, tw ? 4 : 2, tw ? '#fef08a' : '#e2e8f0');
    }
  } else {
    // Frenzy electric arcade dusk
    rect(ctx, 0, 0, CANVAS_W, 24, '#0f0728');
    rect(ctx, 0, 24, CANVAS_W, 26, '#1e1045');
    rect(ctx, 0, 50, CANVAS_W, 28, '#3b0764');
    rect(ctx, 0, 78, CANVAS_W, 28, '#581c87');
    // Electric lightning/star glints
    for (let i = 0; i < 12; i++) {
      const sx = (i * 53 + 22) % (CANVAS_W - 20);
      const sy = 10 + ((i * 29) % 52);
      const pulse = (Math.floor(elapsed * 7) + i) % 4 === 0;
      rect(ctx, sx, sy, 2, 2, pulse ? '#f0abfc' : '#a855f7');
    }
  }

  // 2. Drifting pixel clouds (meadow) or festive bunting & lanterns (carnival / frenzy)
  if (theme === 'meadow') {
    for (let i = 0; i < 3; i++) {
      const cx = ((elapsed * (9 + i * 3) + i * 190) % (CANVAS_W + 90)) - 45;
      const cy = 18 + (i % 2) * 16;
      rect(ctx, cx, cy + 6, 44, 10, '#ffffff');
      rect(ctx, cx + 8, cy, 26, 8, '#ffffff');
      rect(ctx, cx + 2, cy + 14, 40, 2, '#cbd5e1');
    }
  } else {
    // Bunting rope & flags across top
    const flagCols =
      theme === 'carnival'
        ? ['#f43f5e', '#facc15', '#38bdf8', '#4ade80', '#fb923c']
        : ['#e879f9', '#38bdf8', '#facc15', '#f43f5e', '#a855f7'];
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const fx = 20 + t * (CANVAS_W - 40);
      const sag = Math.sin(t * Math.PI) * 14;
      const fy = 10 + sag;
      rect(ctx, fx, fy, 36, 2, '#fef08a');
      if (i < 15) {
        const sway = Math.round(Math.sin(elapsed * 4 + i) * 1.5);
        const fc = flagCols[i % flagCols.length];
        rect(ctx, fx + 6 + sway, fy + 2, 12, 6, fc);
        rect(ctx, fx + 8 + sway, fy + 8, 8, 4, fc);
        rect(ctx, fx + 10 + sway, fy + 12, 4, 4, fc);
      }
    }
  }

  // 3. Distant Rolling Pixel Hills & Pines
  const hillBack = theme === 'meadow' ? '#4ade80' : theme === 'carnival' ? '#1e3a2f' : '#2e1065';
  const hillFront = theme === 'meadow' ? '#22c55e' : theme === 'carnival' ? '#14532d' : '#3b0764';
  drawPixelEllipse(ctx, 130, HORIZON_Y + 8, 165, 36, hillBack);
  drawPixelEllipse(ctx, 430, HORIZON_Y + 10, 195, 42, hillBack);
  drawPixelEllipse(ctx, 285, HORIZON_Y + 14, 210, 32, hillFront);

  // Cute pixel pine silhouettes
  const pineCol = theme === 'meadow' ? '#15803d' : theme === 'carnival' ? '#0f3d26' : '#1e1b4b';
  const pineXs = [118, 152, 232, 344, 436, 480, 536];
  for (let i = 0; i < pineXs.length; i++) {
    const px0 = pineXs[i];
    const py0 = HORIZON_Y - 6 - (i % 2) * 5;
    rect(ctx, px0 + 4, py0, 4, 10, '#5c3317');
    rect(ctx, px0 - 4, py0 - 8, 20, 8, pineCol);
    rect(ctx, px0 - 2, py0 - 14, 16, 6, pineCol);
    rect(ctx, px0 + 2, py0 - 20, 8, 6, pineCol);
  }

  // 4. Wooden Meadow Fence along horizon
  const fenceWood = theme === 'frenzy' ? '#4c1d95' : theme === 'carnival' ? '#78350f' : '#92400e';
  const fenceHi = theme === 'frenzy' ? '#7c3aed' : theme === 'carnival' ? '#b45309' : '#d97706';
  rect(ctx, 0, HORIZON_Y - 12, CANVAS_W, 4, fenceWood);
  rect(ctx, 0, HORIZON_Y - 5, CANVAS_W, 3, fenceWood);
  for (let x = 14; x < CANVAS_W; x += 28) {
    rect(ctx, x, HORIZON_Y - 18, 6, 20, fenceWood);
    rect(ctx, x + 1, HORIZON_Y - 17, 2, 17, fenceHi);
  }

  // 5. Cheerleader Podium + Customized Pixel Furry Character on Top-Left!
  bevelRect(ctx, 20, HORIZON_Y - 14, 62, 16, '#b45309', '#23140e');
  rect(ctx, 24, HORIZON_Y - 11, 54, 2, '#f59e0b');
  const bounceY = isFever ? Math.abs(Math.sin(elapsed * 14)) * 7 : combo >= 5 ? Math.abs(Math.sin(elapsed * 8)) * 3 : 0;
  drawWorldCharacter(ctx, 51, HORIZON_Y - 14 - bounceY, character, 'right', isFever, nowMs);

  // Tiny cheering speech tag when combo >= 5 or Fever
  if (isFever) {
    bevelRect(ctx, 84, HORIZON_Y - 46, 92, 18, '#7c2d12', '#fde047');
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('★ FEVER ×2!', 130, HORIZON_Y - 34);
  } else if (combo >= 5) {
    bevelRect(ctx, 84, HORIZON_Y - 44, 78, 16, '#0f172a', '#38bdf8');
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`${combo} COMBO!`, 123, HORIZON_Y - 33);
  }

  // 6. Carnival Lantern Posts (Carnival / Frenzy)
  if (theme !== 'meadow') {
    const lanternXs = [204, 376, 542];
    for (const lx of lanternXs) {
      rect(ctx, lx, HORIZON_Y - 34, 4, 36, '#451a03');
      rect(ctx, lx - 6, HORIZON_Y - 42, 16, 14, theme === 'frenzy' ? 'rgba(232, 121, 249, 0.24)' : 'rgba(253, 224, 71, 0.24)');
      bevelRect(
        ctx,
        lx - 3,
        HORIZON_Y - 39,
        10,
        10,
        theme === 'frenzy' ? '#e879f9' : '#facc15',
        '#23140e'
      );
      rect(ctx, lx, HORIZON_Y - 36, 4, 4, '#ffffff');
    }
  }

  // 7. Main Playable 3x3 Burrow Meadow Lawn (checkered pixel grass stripes!)
  const grassA = theme === 'meadow' ? '#4ade80' : theme === 'carnival' ? '#166534' : '#1e1b4b';
  const grassB = theme === 'meadow' ? '#22c55e' : theme === 'carnival' ? '#14532d' : '#2e1065';
  const grassStripe = theme === 'meadow' ? '#86efac' : theme === 'carnival' ? '#15803d' : '#3b0764';

  rect(ctx, 0, HORIZON_Y, CANVAS_W, CANVAS_H - HORIZON_Y, grassA);
  // Subtle horizontal grass mowing stripes
  for (let y = HORIZON_Y; y < CANVAS_H; y += 28) {
    if (((y - HORIZON_Y) / 28) % 2 === 1) {
      rect(ctx, 0, y, CANVAS_W, 28, grassB);
    }
  }
  // Top grass rim trim
  rect(ctx, 0, HORIZON_Y, CANVAS_W, 4, grassStripe);
  rect(ctx, 0, HORIZON_Y + 4, CANVAS_W, 2, '#0f172a');

  // Decorative wildflowers & pixel grass tufts around edges (avoiding burrows)
  const tuftCoords: ReadonlyArray<[number, number, string]> = [
    [28, 148, '#fef08a'],
    [542, 146, '#f43f5e'],
    [36, 232, '#f8fafc'],
    [536, 228, '#38bdf8'],
    [26, 318, '#f43f5e'],
    [544, 326, '#facc15'],
    [212, 130, '#fef08a'],
    [368, 130, '#f43f5e'],
    [212, 298, '#f8fafc'],
    [368, 298, '#c084fc'],
  ];
  for (let i = 0; i < tuftCoords.length; i++) {
    const [tx, ty, fc] = tuftCoords[i];
    const lean = Math.round(Math.sin(elapsed * 3.5 + i) * 1.5);
    rect(ctx, tx, ty, 2, 6, grassStripe);
    rect(ctx, tx + 4 + lean, ty - 2, 2, 8, grassStripe);
    rect(ctx, tx + 2, ty - 2, 4, 4, fc);
  }
}

function drawBurrowBack(
  ctx: CanvasRenderingContext2D,
  b: BurrowSlot,
  isHovered: boolean,
  elapsed: number
): void {
  const { x, y } = b;
  const isBombUp = b.state !== 'empty' && b.critter === 'bomb_goblin' && b.pop > 0.15;

  // Pulsing red hazard ring around burrow when Bomb Goblin is active!
  if (isBombUp) {
    const pulse = Math.sin(elapsed * 18) > 0;
    drawPixelEllipse(ctx, x, y + 4, 54, 21, pulse ? 'rgba(239, 68, 68, 0.52)' : 'rgba(248, 113, 113, 0.25)');
    drawPixelEllipse(ctx, x, y + 4, 50, 19, '#dc2626');
  } else if (isHovered) {
    drawPixelEllipse(ctx, x, y + 4, 52, 20, 'rgba(253, 224, 71, 0.45)');
  }

  // Outer dirt ring rim
  drawPixelEllipse(ctx, x, y + 4, 48, 18, '#3b2214');
  drawPixelEllipse(ctx, x, y + 3, 45, 16, '#78350f');
  drawPixelEllipse(ctx, x, y + 2, 42, 14, '#92400e');

  // Deep dark burrow cavity
  drawPixelEllipse(ctx, x, y + 3, 36, 12, '#090d16');
  drawPixelEllipse(ctx, x, y + 5, 32, 9, '#17121f');
}

function drawCritterSprite(
  ctx: CanvasRenderingContext2D,
  b: BurrowSlot,
  elapsed: number
): void {
  if (!b.critter || b.pop <= 0.02) return;

  const { x, y, critter, pop, state, hitFlash, hp, maxHp } = b;
  const isWhacked = state === 'whacked';
  const squashY = isWhacked ? 0.56 : hitFlash > 0 ? 0.78 : 1.0;
  const stretchX = isWhacked ? 1.24 : hitFlash > 0 ? 1.12 : 1.0;

  // Clip cleanly at the burrow mouth line so critter genuinely emerges from inside!
  ctx.save();
  try {
  ctx.beginPath();
  ctx.rect(x - 62, y - 92, 124, 96);
  ctx.clip();

  const risePx = critter === 'king_slime' ? 50 : 44;
  const baseY = y + 10 - pop * risePx;
  const wobbleX = isWhacked ? Math.sin(elapsed * 60) * 3 : hitFlash > 0 ? Math.sin(elapsed * 55) * 3 : 0;

  ctx.translate(Math.round(x + wobbleX), Math.round(baseY));
  ctx.scale(stretchX, squashY);

  const flashWhite = hitFlash > 0.04;

  if (critter === 'slime') {
    // 调皮草史莱姆
    const body = flashWhite ? '#ffffff' : '#22c55e';
    const hi = flashWhite ? '#ffffff' : '#86efac';
    const sh = flashWhite ? '#e2e8f0' : '#15803d';

    // Cute leaf sprout on top
    rect(ctx, -2, -16, 4, 8, '#15803d');
    rect(ctx, 2, -20, 8, 4, '#4ade80');
    rect(ctx, 4, -22, 6, 2, '#86efac');
    rect(ctx, -10, -18, 8, 4, '#22c55e');

    // Outline + rounded pixel blob
    rect(ctx, -24, -4, 48, 34, '#0f172a');
    rect(ctx, -20, -10, 40, 40, '#0f172a');
    rect(ctx, -14, -12, 28, 8, '#0f172a');

    rect(ctx, -22, -2, 44, 30, body);
    rect(ctx, -18, -8, 36, 36, body);
    rect(ctx, -12, -10, 24, 8, hi);
    rect(ctx, -22, 18, 44, 10, sh);
    // Gloss highlight
    rect(ctx, -14, -6, 8, 4, '#ffffff');
    rect(ctx, -16, -2, 4, 4, '#dcfce7');

    // Eyes & rosy cheeks
    if (isWhacked) {
      // Dizzy X_X eyes
      rect(ctx, -12, 2, 6, 2, '#0f172a');
      rect(ctx, -10, 0, 2, 6, '#0f172a');
      rect(ctx, 6, 2, 6, 2, '#0f172a');
      rect(ctx, 8, 0, 2, 6, '#0f172a');
      rect(ctx, -4, 10, 8, 4, '#0f172a');
    } else {
      rect(ctx, -12, 2, 4, 6, '#0f172a');
      rect(ctx, -12, 2, 2, 2, '#ffffff');
      rect(ctx, 8, 2, 4, 6, '#0f172a');
      rect(ctx, 8, 2, 2, 2, '#ffffff');
      rect(ctx, -16, 8, 4, 2, '#fda4af');
      rect(ctx, 12, 8, 4, 2, '#fda4af');
      // Playful smile
      rect(ctx, -4, 10, 8, 2, '#0f172a');
    }
  } else if (critter === 'golden_fox') {
    // 黄金宝藏狐 (fast golden furry fox!)
    const fur = flashWhite ? '#ffffff' : '#f59e0b';
    const furHi = flashWhite ? '#ffffff' : '#fde047';
    const furSh = flashWhite ? '#e2e8f0' : '#b45309';

    // Perky fox ears
    rect(ctx, -20, -22, 12, 16, '#0f172a');
    rect(ctx, -18, -20, 8, 12, fur);
    rect(ctx, -18, -20, 4, 4, '#23140e'); // dark fox ear tip
    rect(ctx, -14, -14, 4, 6, '#fef3c7');

    rect(ctx, 8, -22, 12, 16, '#0f172a');
    rect(ctx, 10, -20, 8, 12, fur);
    rect(ctx, 14, -20, 4, 4, '#23140e');
    rect(ctx, 10, -14, 4, 6, '#fef3c7');

    // Head + fluffy cheeks
    rect(ctx, -22, -8, 44, 38, '#0f172a');
    rect(ctx, -20, -6, 40, 34, fur);
    rect(ctx, -16, -6, 32, 8, furHi);
    rect(ctx, -20, 18, 40, 10, furSh);

    // Cream fox cheeks & muzzle
    rect(ctx, -20, 8, 14, 10, '#fffbeb');
    rect(ctx, 6, 8, 14, 10, '#fffbeb');
    rect(ctx, -8, 8, 16, 12, '#fef9c3');
    // Shiny nose
    rect(ctx, -2, 10, 4, 3, '#0f172a');

    // Mini gold coin gleam on forehead
    rect(ctx, -4, -4, 8, 6, '#fde047');
    rect(ctx, -2, -2, 4, 2, '#ffffff');

    // Eyes
    if (isWhacked) {
      rect(ctx, -12, 2, 6, 2, '#0f172a');
      rect(ctx, 6, 2, 6, 2, '#0f172a');
    } else {
      rect(ctx, -12, 2, 4, 5, '#0f172a');
      rect(ctx, -12, 2, 2, 2, '#ffffff');
      rect(ctx, 8, 2, 4, 5, '#0f172a');
      rect(ctx, 8, 2, 2, 2, '#ffffff');
    }

    // Orbiting golden glint pixels
    if (!isWhacked && Math.floor(elapsed * 12) % 2 === 0) {
      rect(ctx, -26, -10, 4, 4, '#fef08a');
      rect(ctx, 22, -4, 4, 4, '#fde047');
    }
  } else if (critter === 'clock_bunny') {
    // 发条时钟兔
    const fur = flashWhite ? '#ffffff' : '#e0f2fe';
    const furHi = '#ffffff';
    const furSh = '#7dd3fc';

    // Tall bunny ears
    rect(ctx, -16, -26, 10, 22, '#0f172a');
    rect(ctx, -14, -24, 6, 18, fur);
    rect(ctx, -12, -20, 2, 12, '#fda4af');

    rect(ctx, 6, -26, 10, 22, '#0f172a');
    rect(ctx, 8, -24, 6, 18, fur);
    rect(ctx, 10, -20, 2, 12, '#fda4af');

    // Golden wind-up clock key spinning between ears!
    const keyW = Math.floor(elapsed * 10) % 2 === 0 ? 12 : 6;
    rect(ctx, -2, -16, 4, 8, '#eab308');
    rect(ctx, -keyW / 2, -22, keyW, 6, '#facc15');
    rect(ctx, -keyW / 2 + 2, -20, Math.max(2, keyW - 4), 2, '#fef9c3');

    // Bunny round head & body
    rect(ctx, -20, -6, 40, 36, '#0f172a');
    rect(ctx, -18, -4, 36, 32, fur);
    rect(ctx, -14, -4, 28, 8, furHi);
    rect(ctx, -18, 18, 36, 10, furSh);

    // Eyes & pink nose
    if (isWhacked) {
      rect(ctx, -10, 2, 6, 2, '#0f172a');
      rect(ctx, 4, 2, 6, 2, '#0f172a');
    } else {
      rect(ctx, -10, 1, 4, 6, '#0284c7');
      rect(ctx, -10, 1, 2, 2, '#ffffff');
      rect(ctx, 6, 1, 4, 6, '#0284c7');
      rect(ctx, 6, 1, 2, 2, '#ffffff');
      rect(ctx, -2, 8, 4, 2, '#fb7185');
    }

    // Mini pocket watch held in front!
    rect(ctx, -10, 13, 20, 16, '#0f172a');
    rect(ctx, -8, 15, 16, 12, '#facc15');
    rect(ctx, -6, 17, 12, 8, '#ffffff');
    // Clock hands
    rect(ctx, -1, 18, 2, 4, '#0f172a');
    rect(ctx, 0, 20, 4, 2, '#ef4444');
  } else if (critter === 'bomb_goblin') {
    // 炸弹哥布林 (unmistakable red hazard!)
    const pulse = Math.floor(elapsed * 14) % 2 === 0;
    const shell = flashWhite ? '#ffffff' : '#1e293b';
    const rim = pulse ? '#ef4444' : '#991b1b';

    // Sizzling fuse + bright spark!
    rect(ctx, -2, -20, 4, 10, '#cbd5e1');
    rect(ctx, 2, -22, 4, 4, '#cbd5e1');
    // Spark burst
    rect(ctx, 4, -28, 8, 8, pulse ? '#fef08a' : '#f97316');
    rect(ctx, 6, -26, 4, 4, '#ffffff');
    if (pulse) {
      rect(ctx, 0, -26, 4, 2, '#ef4444');
      rect(ctx, 12, -24, 4, 2, '#ef4444');
    }

    // Spiky red hazard aura border
    rect(ctx, -24, -8, 48, 38, rim);
    rect(ctx, -22, -6, 44, 34, '#0f172a');
    rect(ctx, -20, -4, 40, 30, shell);
    // Metallic sheen
    rect(ctx, -16, -2, 8, 6, '#64748b');
    rect(ctx, -14, 0, 4, 2, '#e2e8f0');

    // Goblin pointed red ears sticking out
    rect(ctx, -28, 2, 8, 6, '#dc2626');
    rect(ctx, 20, 2, 8, 6, '#dc2626');

    // Angry glowing red eyes + jagged grin
    rect(ctx, -14, 4, 8, 4, '#ef4444');
    rect(ctx, -10, 6, 4, 2, '#fef08a');
    rect(ctx, 6, 4, 8, 4, '#ef4444');
    rect(ctx, 6, 6, 4, 2, '#fef08a');

    // Skull/danger stripe + jagged mouth
    rect(ctx, -10, 14, 20, 6, '#0f172a');
    rect(ctx, -8, 14, 4, 4, '#fca5a5');
    rect(ctx, -2, 14, 4, 4, '#fca5a5');
    rect(ctx, 4, 14, 4, 4, '#fca5a5');
  } else if (critter === 'king_slime') {
    // 彩虹史莱姆王 (3 HP rainbow royal slime!)
    const colorIdx = Math.floor(elapsed * 6) % RAINBOW_COLORS.length;
    const body = flashWhite ? '#ffffff' : RAINBOW_COLORS[colorIdx];
    const bodyNext = flashWhite ? '#ffffff' : RAINBOW_COLORS[(colorIdx + 2) % RAINBOW_COLORS.length];
    const bodySh = flashWhite ? '#e2e8f0' : shadeHex(body, -0.28);
    const bodyHi = flashWhite ? '#ffffff' : shadeHex(body, 0.34);

    // Majestic big slime body
    rect(ctx, -28, -6, 56, 38, '#0f172a');
    rect(ctx, -24, -12, 48, 44, '#0f172a');
    rect(ctx, -26, -4, 52, 34, body);
    rect(ctx, -22, -10, 44, 40, body);
    // Rainbow horizontal sheen band
    rect(ctx, -22, 6, 44, 10, bodyNext);
    rect(ctx, -26, 18, 52, 12, bodySh);
    rect(ctx, -18, -8, 36, 6, bodyHi);
    rect(ctx, -18, -6, 8, 4, '#ffffff');

    // Golden Royal Crown on top!
    rect(ctx, -16, -24, 32, 14, '#0f172a');
    rect(ctx, -14, -20, 28, 8, '#eab308');
    rect(ctx, -14, -24, 6, 6, '#fde047');
    rect(ctx, -3, -26, 6, 8, '#fde047');
    rect(ctx, 8, -24, 6, 6, '#fde047');
    // Crown jewels
    rect(ctx, -10, -18, 4, 4, '#f43f5e');
    rect(ctx, -2, -18, 4, 4, '#38bdf8');
    rect(ctx, 6, -18, 4, 4, '#4ade80');

    // Royal expressive eyes + mustache/smile
    if (isWhacked) {
      rect(ctx, -14, 2, 8, 2, '#0f172a');
      rect(ctx, 6, 2, 8, 2, '#0f172a');
    } else {
      rect(ctx, -14, 0, 5, 7, '#0f172a');
      rect(ctx, -14, 0, 2, 2, '#ffffff');
      rect(ctx, 9, 0, 5, 7, '#0f172a');
      rect(ctx, 9, 0, 2, 2, '#ffffff');
      rect(ctx, -18, 8, 4, 2, '#fda4af');
      rect(ctx, 14, 8, 4, 2, '#fda4af');
      rect(ctx, -6, 10, 12, 3, '#0f172a');
    }
  }

  } finally {
    ctx.restore();
  }

  // Overlays drawn UNCLIPPED above critter (Hazard badge for Bomb, Mini HP Bar for King Slime!)
  if (critter === 'bomb_goblin' && !isWhacked && pop > 0.35) {
    const pulse = Math.floor(elapsed * 12) % 2 === 0;
    const wy = y - 62 - (pulse ? 2 : 0);
    bevelRect(ctx, x - 24, wy, 48, 15, pulse ? '#dc2626' : '#991b1b', '#fef08a');
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('▲ 别敲!', x, wy + 11);
  } else if (critter === 'king_slime' && !isWhacked && pop > 0.25) {
    const barW = 46;
    const bx = x - barW / 2;
    const by = y - 76;
    bevelRect(ctx, bx - 2, by - 2, barW + 4, 12, '#0f172a', '#fde047');
    const segW = 12;
    for (let i = 0; i < maxHp; i++) {
      const filled = i < hp;
      rect(
        ctx,
        bx + 2 + i * (segW + 3),
        by + 1,
        segW,
        6,
        filled ? (hp === 1 ? '#f43f5e' : hp === 2 ? '#facc15' : '#e879f9') : '#1e293b'
      );
      if (filled) {
        rect(ctx, bx + 2 + i * (segW + 3), by + 1, segW, 2, '#ffffff');
      }
    }
  }
}

function drawBurrowFront(ctx: CanvasRenderingContext2D, b: BurrowSlot): void {
  const { x, y, keyLabel, digitLabel } = b;

  // Front dirt mound lip overlapping the bottom of the critter for true 3D burrow depth!
  rect(ctx, x - 44, y + 6, 88, 8, '#78350f');
  rect(ctx, x - 38, y + 12, 76, 6, '#5c3317');
  rect(ctx, x - 30, y + 16, 60, 4, '#3b2214');
  // Dirt highlight pebbles
  rect(ctx, x - 34, y + 8, 12, 2, '#b45309');
  rect(ctx, x + 16, y + 8, 16, 2, '#b45309');
  rect(ctx, x - 14, y + 12, 8, 2, '#92400e');
  rect(ctx, x + 6, y + 13, 6, 2, '#92400e');

  // Crisp pixel keycap hint badge on front rim (desktop fine-pointer only)
  const isMobileOrCoarse =
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches));
  if (!isMobileOrCoarse) {
    bevelRect(ctx, x - 20, y + 14, 40, 15, '#1e293b', '#0f172a');
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`${keyLabel}·${digitLabel}`, x, y + 25);
  }
}

function drawPixelEllipseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  thickness: number,
  color: string
): void {
  const scx = Math.round(cx);
  const scy = Math.round(cy);
  const rxi = Math.max(2, Math.round(rx));
  const ryi = Math.max(2, Math.round(ry));
  const irx = Math.max(0, rxi - thickness);
  const iry = Math.max(0, ryi - Math.max(2, Math.round(thickness * 0.65)));
  ctx.fillStyle = color;
  for (let dy = -ryi; dy <= ryi; dy += 2) {
    const ny = dy / ryi;
    const rem = 1 - ny * ny;
    if (rem < 0) continue;
    const outerSpan = Math.round(Math.sqrt(rem) * rxi);
    if (iry > 0 && Math.abs(dy) < iry) {
      const iny = dy / iry;
      const irem = 1 - iny * iny;
      const innerSpan = irem > 0 ? Math.round(Math.sqrt(irem) * irx) : 0;
      const seg = Math.max(2, outerSpan - innerSpan);
      ctx.fillRect(scx - outerSpan, scy + dy, seg, 2);
      ctx.fillRect(scx + innerSpan, scy + dy, seg, 2);
    } else {
      ctx.fillRect(scx - outerSpan, scy + dy, outerSpan * 2, 2);
    }
  }
}

function drawToyMallet(ctx: CanvasRenderingContext2D, swing: MalletSwing): void {
  const p = clamp(1 - swing.timer / swing.maxTimer, 0, 1);

  // Fast snap down (0..0.30), brief impact hold (0.30..0.55), springy lift (0.55..1.0)
  let angle: number;
  if (p < 0.30) {
    const t = p / 0.30;
    const ease = t * t;
    angle = -1.05 + ease * 1.32; // -60° -> +15° slam!
  } else if (p < 0.55) {
    const t = (p - 0.30) / 0.25;
    angle = 0.27 - Math.sin(t * Math.PI) * 0.08;
  } else {
    const t = (p - 0.55) / 0.45;
    angle = 0.27 - t * 0.95;
  }

  const alpha = p > 0.72 ? clamp(1 - (p - 0.72) / 0.28, 0, 1) : 1;

  // Crisp hollow impact shock ring right on burrow when slam lands
  if (p >= 0.22 && p <= 0.60) {
    const rt = (p - 0.22) / 0.38;
    const rx = 20 + rt * 32;
    const ry = 8 + rt * 10;
    const ringColor =
      swing.outcome === 'bomb'
        ? '#ef4444'
        : swing.outcome === 'king'
          ? '#f0abfc'
          : swing.outcome === 'miss'
            ? '#94a3b8'
            : '#fef08a';
    drawPixelEllipseRing(ctx, swing.x, swing.y - 4, rx, ry, 4, ringColor);
  }

  ctx.save();
  try {
    ctx.globalAlpha = alpha;
    // Pivot to the right-bottom of burrow so mallet swings naturally onto center
    ctx.translate(Math.round(swing.x + 34), Math.round(swing.y - 8));
    ctx.rotate(angle);

    // Wooden handle
    rect(ctx, -4, -36, 10, 44, '#0f172a');
    rect(ctx, -2, -34, 6, 40, '#b45309');
    rect(ctx, -2, -34, 2, 40, '#f59e0b');
    // Grip tape at bottom
    rect(ctx, -2, -4, 6, 10, '#7c2d12');

    // Chunky wooden pixel toy mallet head with festive red & gold caps!
    const headMain = swing.outcome === 'king' ? '#a855f7' : '#d97706';
    const headHi = swing.outcome === 'king' ? '#e879f9' : '#fbbf24';
    const capCol = swing.outcome === 'bomb' ? '#ef4444' : '#f43f5e';

    rect(ctx, -26, -54, 48, 24, '#0f172a');
    rect(ctx, -24, -52, 44, 20, headMain);
    rect(ctx, -24, -52, 44, 5, headHi);
    // Left & Right toy mallet bumper caps
    rect(ctx, -28, -50, 6, 16, '#0f172a');
    rect(ctx, -26, -48, 4, 12, capCol);
    rect(ctx, 18, -50, 6, 16, '#0f172a');
    rect(ctx, 18, -48, 4, 12, capCol);
    // Star emblem on mallet side
    rect(ctx, -6, -45, 8, 6, '#fef08a');
    rect(ctx, -4, -47, 4, 10, '#fef08a');
  } finally {
    ctx.restore();
  }
}

function drawFeverFrameAndBanner(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  isFever: boolean,
  feverBannerTimer: number
): void {
  if (isFever) {
    // Crisp stepped pixel rainbow/gold border (zero blur!)
    const tick = Math.floor(elapsed * 14);
    const seg = 20;
    for (let x = 0; x < CANVAS_W; x += seg) {
      const c1 = RAINBOW_COLORS[(Math.floor(x / seg) + tick) % RAINBOW_COLORS.length];
      const c2 = RAINBOW_COLORS[(Math.floor(x / seg) + tick + 3) % RAINBOW_COLORS.length];
      rect(ctx, x, 0, seg, 4, c1);
      rect(ctx, x, CANVAS_H - 4, seg, 4, c2);
    }
    for (let y = 0; y < CANVAS_H; y += seg) {
      const c1 = RAINBOW_COLORS[(Math.floor(y / seg) + tick + 1) % RAINBOW_COLORS.length];
      const c2 = RAINBOW_COLORS[(Math.floor(y / seg) + tick + 4) % RAINBOW_COLORS.length];
      rect(ctx, 0, y, 4, seg, c1);
      rect(ctx, CANVAS_W - 4, y, 4, seg, c2);
    }
  }

  if (feverBannerTimer > 0) {
    const bw = 224;
    const bx = (CANVAS_W - bw) / 2;
    const by = 44;
    bevelRect(ctx, bx, by, bw, 32, '#9a3412', '#fde047');
    rect(ctx, bx + 4, by + 4, bw - 8, 24, '#7c2d12');
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('★ FEVER ×2 狂热连击! ★', CANVAS_W / 2, by + 21);
  }
}

function drawTopCanvasHudStrip(ctx: CanvasRenderingContext2D, eng: EngineState): void {
  // Compact crisp pixel HUD badge on top-right of sky
  const isLow = eng.phase === 'playing' && eng.timeLeft <= 10;
  const timeStr = `${Math.ceil(eng.timeLeft).toString().padStart(2, '0')}s`;
  bevelRect(ctx, CANVAS_W - 156, 8, 146, 24, '#0f172a', isLow ? '#ef4444' : '#475569');
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = isLow ? '#fca5a5' : '#fde68a';
  ctx.fillText(`◆ ${timeStr}`, CANVAS_W - 148, 24);
  ctx.textAlign = 'right';
  ctx.fillStyle = eng.combo >= FEVER_THRESHOLD ? '#f0abfc' : '#4ade80';
  ctx.fillText(`SCORE ${eng.score}`, CANVAS_W - 18, 24);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function FurryWhackMoleModal({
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
  const engineRef = useRef<EngineState>(createInitialEngine('cozy'));
  const runInstantCoinsRef = useRef<number>(0);
  const sfxRef = useRef<boolean>(true);
  const pausedFrameDrawnRef = useRef<boolean>(false);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef<boolean>(false);
  const characterRef = useRef<CharacterConfig>(character);
  characterRef.current = character;

  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [best, setBest] = useState<WhackBestRecord>(() => loadBestRecord());
  const [walletCoins, setWalletCoins] = useState<number>(() => getTownHoneyCoins());
  const [hud, setHud] = useState<HudSnapshot>(() => makeHudSnapshot(engineRef.current));

  const playSfx = useCallback((fn: () => void) => {
    if (!sfxRef.current) return;
    fn();
  }, []);

  const spawnBurstParticles = useCallback(
    (x: number, y: number, colors: readonly string[], count: number, speed = 135) => {
      const eng = engineRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const spd = speed * (0.45 + Math.random() * 0.75);
        eng.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          size: Math.random() < 0.45 ? 6 : 4,
          color: colors[i % colors.length],
          life: 0.32 + Math.random() * 0.25,
          maxLife: 0.55,
          gravity: 340,
        });
      }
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
      scale = 1.1,
      maxLife = 0.34
    ) => {
      const eng = engineRef.current;
      eng.effects.push({
        kind,
        x,
        y,
        angle: (Math.random() - 0.5) * 0.6,
        colorOuter,
        colorCore,
        scale,
        life: maxLife,
        maxLife,
        seed: Math.random(),
      });
    },
    []
  );

  const pushPopup = useCallback(
    (x: number, y: number, text: string, color: string, subtext?: string, big = false) => {
      const eng = engineRef.current;
      eng.popups.push({
        x,
        y,
        vy: big ? -58 : -48,
        text,
        subtext,
        color,
        life: big ? 1.05 : 0.82,
        maxLife: big ? 1.05 : 0.82,
        big,
      });
    },
    []
  );

  const finalizeRound = useCallback(() => {
    const eng = engineRef.current;
    if (eng.phase === 'finished') return;
    eng.phase = 'finished';
    eng.phaseEnteredAt = performance.now();
    eng.timeLeft = 0;

    // Retract any remaining critters cleanly
    for (const b of eng.burrows) {
      if (b.state !== 'empty') {
        b.state = 'retreating';
      }
    }

    const completionCoins = computeCompletionCoins(eng.mode, eng.score, eng.hits);
    let grantedCompletionCoins = 0;
    let coinSaveFailed = false;
    if (completionCoins > 0) {
      const credit = tryAddTownHoneyCoins(completionCoins);
      setWalletCoins(credit.coins);
      if (credit.ok) {
        grantedCompletionCoins = credit.appliedDelta;
      } else {
        coinSaveFailed = true;
      }
    }
    eng.completionCoins = grantedCompletionCoins;

    const prevBest = loadBestRecord();
    const beatBestScore = eng.score > 0 && eng.score > eng.previousBest;
    const beatBestCombo = eng.maxCombo > 0 && eng.maxCombo > prevBest.bestCombo;
    let bestSaveFailed = false;
    eng.isNewBestScore = false;
    eng.isNewBestCombo = false;

    if (beatBestScore || beatBestCombo) {
      const updated: WhackBestRecord = {
        bestScore: Math.max(prevBest.bestScore, eng.score),
        bestCombo: Math.max(prevBest.bestCombo, eng.maxCombo),
      };
      if (saveBestRecord(updated)) {
        eng.isNewBestScore = beatBestScore;
        eng.isNewBestCombo = beatBestCombo;
        setBest(updated);
      } else {
        bestSaveFailed = true;
      }
    }
    eng.storageSaveFailed = coinSaveFailed || bestSaveFailed;

    eng.lastCallout =
      grantedCompletionCoins > 0 && !bestSaveFailed
        ? `时间到！本局得分 ${eng.score} · 结算奖励 +${grantedCompletionCoins} 蜜罐币！`
        : coinSaveFailed || bestSaveFailed
          ? `时间到！本局得分 ${eng.score} · 存储空间不足，${coinSaveFailed ? '蜜罐币或纪录未保存' : '最佳纪录未保存'}`
          : completionCoins > 0
            ? `时间到！本局得分 ${eng.score} · 蜜罐钱包已达上限`
            : `时间到！本局得分 ${eng.score} · 需命中且满 60 分才可获结算奖励`;
    if (eng.score > 0) {
      emitKoiVictoryShower(
        eng.koiParticles,
        CANVAS_W / 2,
        CANVAS_H * 0.44,
        eng.isNewBestScore ? 34 : 22
      );
    }
    playSfx(() => soundEngine.playDoorOpen());
    setHud(makeHudSnapshot(eng));
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
  }, [playSfx]);

  const startRound = useCallback(
    (targetMode?: WhackModeId) => {
      const chosenMode = targetMode ?? engineRef.current.mode;
      const fresh = createInitialEngine(chosenMode);
      fresh.previousBest = loadBestRecord().bestScore;
      fresh.phase = 'playing';
      fresh.spawnTimer = 0.25;
      fresh.lastCallout = `${MODE_CONFIGS[chosenMode].name}开敲！12连击开启 FEVER ×2！`;
      runInstantCoinsRef.current = 0;
      engineRef.current = fresh;
      setWalletCoins(getTownHoneyCoins());
      setHud(makeHudSnapshot(fresh));
      pausedFrameDrawnRef.current = false;
      wakeLoopRef.current?.();
      playSfx(() => soundEngine.playClick());
    },
    [playSfx]
  );

  const togglePause = useCallback(() => {
    const eng = engineRef.current;
    pausedFrameDrawnRef.current = false;
    if (eng.phase === 'playing') {
      eng.phase = 'paused';
      eng.hoverHole = -1;
      playSfx(() => soundEngine.playClick());
      setHud(makeHudSnapshot(eng));
      wakeLoopRef.current?.();
    } else if (eng.phase === 'paused') {
      eng.phase = 'playing';
      playSfx(() => soundEngine.playClick());
      setHud(makeHudSnapshot(eng));
      wakeLoopRef.current?.();
    }
  }, [playSfx]);

  const pauseIfPlaying = useCallback(() => {
    const eng = engineRef.current;
    if (eng.phase === 'playing') {
      pausedFrameDrawnRef.current = false;
      eng.phase = 'paused';
      eng.hoverHole = -1;
      setHud(makeHudSnapshot(eng));
      wakeLoopRef.current?.();
    }
  }, []);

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
        pausedFrameDrawnRef.current = false;
        wakeLoopRef.current?.();
      }
    };
    checkOcclusion();
    return subscribeVisibleDialogs(checkOcclusion);
  }, [open, pauseIfPlaying]);

  const selectMode = useCallback(
    (modeId: WhackModeId) => {
      const eng = engineRef.current;
      if (eng.phase === 'playing' || eng.phase === 'paused') {
        startRound(modeId);
      } else {
        const fresh = createInitialEngine(modeId);
        runInstantCoinsRef.current = 0;
        engineRef.current = fresh;
        setHud(makeHudSnapshot(fresh));
        pausedFrameDrawnRef.current = false;
        wakeLoopRef.current?.();
        playSfx(() => soundEngine.playClick());
      }
    },
    [playSfx, startRound]
  );

  const whackBurrow = useCallback(
    (holeIndex: number) => {
      const eng = engineRef.current;
      if (eng.phase !== 'playing') return;
      const b = eng.burrows[holeIndex];
      if (!b) return;

      // Overkill grace guard: rapid double-tap on an already-whacked critter never breaks combo / FEVER
      if (b.state === 'whacked' || (b.state === 'retreating' && b.wasWhacked && b.pop >= 0.2)) {
        eng.swings.push({
          id: eng.nextId++,
          holeIndex,
          x: b.x,
          y: b.y,
          timer: 0.2,
          maxTimer: 0.2,
          outcome: 'hit',
        });
        if (eng.swings.length > 4) {
          eng.swings.shift();
        }
        return;
      }

      const isActiveTarget =
        (b.state === 'rising' || b.state === 'up' || (b.state === 'retreating' && !b.wasWhacked)) &&
        b.critter !== null &&
        b.pop >= 0.2;

      let swingOutcome: MalletSwing['outcome'] = 'miss';

      if (!isActiveTarget) {
        // Whiffed empty burrow!
        eng.misses += 1;
        if (eng.combo > 0) {
          eng.combo = 0;
        }
        eng.lastCallout = `挥空啦！MISS · 连击重置`;
        spawnVfx('landSmoke', b.x, b.y + 4, '#94a3b8', '#e2e8f0', 0.85, 0.30);
        for (let d = 0; d < 4; d++) {
          const ang = -Math.PI * 0.2 - Math.random() * Math.PI * 0.6;
          spawnKoiParticle(eng.koiParticles, {
            kind: 'crystalShard',
            x: b.x + (Math.random() - 0.5) * 14,
            y: b.y + 2,
            vx: Math.cos(ang) * (40 + Math.random() * 55),
            vy: Math.sin(ang) * (40 + Math.random() * 55),
            color: '#a8a29e',
            coreColor: '#e7e5e4',
            size: 3 + Math.random() * 1.5,
            maxLife: 0.28 + Math.random() * 0.16,
            gravity: 240,
            drag: 0.94,
          });
        }
        pushPopup(b.x, b.y - 26, 'MISS', '#cbd5e1');
        playSfx(() => soundEngine.playSlash());
      } else if (b.critter === 'bomb_goblin') {
        // Hit Bomb Goblin hazard!
        swingOutcome = 'bomb';
        b.state = 'whacked';
        b.wasWhacked = true;
        b.whackTimer = 0.28;
        eng.bombsHit += 1;
        eng.score = Math.max(0, eng.score - CRITTER_SPECS.bomb_goblin.penaltyPoints);
        eng.combo = 0;
        eng.shakeTimer = 0.34;
        eng.shakeIntensity = 9;
        eng.flashTimer = 0.24;
        eng.flashColor = '#ef4444';
        eng.lastCallout = `敲中炸弹哥布林！-35分，连击中断！`;

        spawnVfx('weaponExplosion', b.x, b.y - 20, '#ef4444', '#fef08a', 1.45, 0.44);
        spawnBurstParticles(b.x, b.y - 20, ['#ef4444', '#f97316', '#fde047', '#1e293b'], 14, 170);
        emitKoiExplosion(eng.koiParticles, b.x, b.y - 20, '#f97316', 1.35);
        emitKoiBurst(eng.koiParticles, b.x, b.y - 20, '#ef4444', {
          count: 10,
          speed: 185,
          coreColor: '#fef08a',
          kind: 'crystalShard',
          gravity: 260,
          ringRadius: 30,
        });
        pushPopup(b.x, b.y - 40, 'BOOM -35!', '#fda4af', '连击中断', true);
        playSfx(() => soundEngine.playHurt());
      } else {
        // Successful hit on friendly/valuable critter!
        const spec = CRITTER_SPECS[b.critter!];
        const prevCombo = eng.combo;
        eng.combo += 1;
        eng.hits += 1;
        if (eng.combo > eng.maxCombo) {
          eng.maxCombo = eng.combo;
        }
        const nowFever = eng.combo >= FEVER_THRESHOLD;
        const mult = nowFever ? 2 : 1;

        // Celebrate entering Fever Mode at exact 12 combo!
        if (prevCombo < FEVER_THRESHOLD && nowFever) {
          eng.feverBannerTimer = 1.65;
          eng.flashTimer = 0.22;
          eng.flashColor = '#facc15';
          eng.shakeTimer = 0.20;
          eng.shakeIntensity = 5;
          spawnBurstParticles(CANVAS_W / 2, 72, RAINBOW_COLORS, 20, 190);
          emitKoiVictoryShower(eng.koiParticles, CANVAS_W / 2, 92, 32);
          pushPopup(CANVAS_W / 2, 118, '★ FEVER ×2!', '#fef08a', '12连击双倍得分', true);
          playSfx(() => soundEngine.playSecretUnlock());
        }

        if (b.critter === 'king_slime') {
          b.hp -= 1;
          b.hitFlash = 0.14;
          if (b.hp > 0) {
            // Non-lethal chip hit on King Slime
            swingOutcome = 'hit';
            if (b.state === 'retreating') {
              b.state = 'rising';
            }
            b.stayTimer = Math.min(b.maxStay, Math.max(0.58, b.stayTimer + 0.58));
            const chipPts = 15 * mult;
            eng.score += chipPts;
            eng.lastCallout = `敲击彩虹史莱姆王！剩余 ${b.hp}/${b.maxHp} HP (+${chipPts})`;
            spawnVfx('critImpact', b.x, b.y - 26, '#e879f9', '#fef08a', 1.15, 0.30);
            spawnBurstParticles(b.x, b.y - 26, RAINBOW_COLORS, 8, 120);
            emitKoiBurst(eng.koiParticles, b.x, b.y - 26, '#e879f9', {
              count: 10,
              speed: 145,
              coreColor: '#fef08a',
              kind: 'crystalShard',
              gravity: 220,
              ringRadius: 24,
              withPaw: eng.combo >= 3,
            });
            pushPopup(b.x, b.y - 46, `+${chipPts}`, '#f0abfc', `HP ${b.hp}/${b.maxHp}`);
            playSfx(() => soundEngine.playHit());
          } else {
            // Defeated 3-HP Rainbow King Slime!
            swingOutcome = 'king';
            b.state = 'whacked';
            b.wasWhacked = true;
            b.whackTimer = 0.34;
            eng.kingsDefeated += 1;
            const pts = spec.basePoints * mult;
            eng.score += pts;
            let grantedCoins = 0;
            const remainingInstantCap = Math.max(
              0,
              MAX_RUN_INSTANT_COINS - runInstantCoinsRef.current
            );
            const coinGrant = Math.min(spec.instantCoins, remainingInstantCap);
            if (coinGrant > 0) {
              const credit = tryAddTownHoneyCoins(coinGrant);
              grantedCoins = credit.ok ? Math.max(0, credit.appliedDelta) : 0;
              runInstantCoinsRef.current += grantedCoins;
              eng.instantCoins += grantedCoins;
              setWalletCoins(credit.coins);
            }

            eng.shakeTimer = 0.28;
            eng.shakeIntensity = 7;
            eng.flashTimer = 0.20;
            eng.flashColor = '#e879f9';
            eng.lastCallout =
              grantedCoins > 0
                ? `击破彩虹史莱姆王！+${pts}分 & 即得 +${grantedCoins} 蜜罐币！`
                : `击破彩虹史莱姆王！+${pts}分！`;

            spawnVfx('magicNova', b.x, b.y - 24, '#e879f9', '#fef08a', 1.55, 0.48);
            spawnVfx('weaponExplosion', b.x, b.y - 22, '#f43f5e', '#ffffff', 1.25, 0.38);
            spawnBurstParticles(b.x, b.y - 26, RAINBOW_COLORS, 18, 185);
            emitKoiBurst(eng.koiParticles, b.x, b.y - 24, '#e879f9', {
              count: 16,
              speed: 175,
              coreColor: '#fef08a',
              kind: 'crystalShard',
              gravity: 220,
              ringRadius: 34,
              withPaw: true,
            });
            emitKoiVictoryShower(eng.koiParticles, b.x, b.y - 26, 28);
            pushPopup(
              b.x,
              b.y - 48,
              `KING +${pts}!`,
              '#fde047',
              grantedCoins > 0
                ? `+${grantedCoins} 蜜罐币${nowFever ? ' · FEVER×2' : ''}`
                : nowFever
                  ? 'FEVER×2'
                  : undefined,
              true
            );
            playSfx(() => soundEngine.playSecretUnlock());
          }
        } else if (b.critter === 'golden_fox') {
          swingOutcome = 'hit';
          b.state = 'whacked';
          b.wasWhacked = true;
          b.whackTimer = 0.24;
          eng.foxesCaught += 1;
          const pts = spec.basePoints * mult;
          eng.score += pts;
          let grantedCoins = 0;
          const remainingInstantCap = Math.max(
            0,
            MAX_RUN_INSTANT_COINS - runInstantCoinsRef.current
          );
          const coinGrant = Math.min(spec.instantCoins, remainingInstantCap);
          if (coinGrant > 0) {
            const credit = tryAddTownHoneyCoins(coinGrant);
            grantedCoins = credit.ok ? Math.max(0, credit.appliedDelta) : 0;
            runInstantCoinsRef.current += grantedCoins;
            eng.instantCoins += grantedCoins;
            setWalletCoins(credit.coins);
          }

          eng.lastCallout =
            grantedCoins > 0
              ? `命中黄金宝藏狐！+${pts}分 & 即得 +${grantedCoins} 蜜罐币！`
              : `命中黄金宝藏狐！+${pts}分！`;
          spawnVfx('magicNova', b.x, b.y - 24, '#f59e0b', '#fef08a', 1.25, 0.38);
          spawnBurstParticles(b.x, b.y - 24, ['#fde047', '#f59e0b', '#ffffff'], 12, 155);
          // Golden Fox jackpot: shockRing + starGlint + spinning goldCoins + glowing pawPrint + confettiRibbon!
          emitKoiBurst(eng.koiParticles, b.x, b.y - 24, '#facc15', {
            count: 14,
            speed: 165,
            coreColor: '#ffffff',
            kind: 'starGlint',
            gravity: 190,
            ringRadius: 28,
            withPaw: true,
          });
          for (let g = 0; g < 6; g++) {
            const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
            const spd = 95 + Math.random() * 125;
            spawnKoiParticle(eng.koiParticles, {
              kind: 'goldCoin',
              x: b.x + (Math.random() - 0.5) * 14,
              y: b.y - 24,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color: '#facc15',
              coreColor: '#fef9c3',
              size: 5 + Math.random() * 2,
              maxLife: 0.7 + Math.random() * 0.38,
              gravity: 250,
              drag: 0.97,
            });
            spawnKoiParticle(eng.koiParticles, {
              kind: 'confettiRibbon',
              x: b.x + (Math.random() - 0.5) * 18,
              y: b.y - 26,
              vx: (Math.random() - 0.5) * 165,
              vy: -95 - Math.random() * 95,
              color: RAINBOW_COLORS[g % RAINBOW_COLORS.length],
              coreColor: '#ffffff',
              size: 4.5 + Math.random() * 2,
              maxLife: 0.72 + Math.random() * 0.42,
              gravity: 190,
              drag: 0.95,
            });
          }
          pushPopup(
            b.x,
            b.y - 42,
            `+${pts}${nowFever ? ' ×2' : ''}`,
            '#fde047',
            grantedCoins > 0 ? `+${grantedCoins} 蜜罐币` : undefined,
            true
          );
          playSfx(() => soundEngine.playCatMeow());
        } else if (b.critter === 'clock_bunny') {
          swingOutcome = 'hit';
          b.state = 'whacked';
          b.wasWhacked = true;
          b.whackTimer = 0.24;
          eng.bunniesCaught += 1;
          const pts = spec.basePoints * mult;
          eng.score += pts;
          eng.timeLeft = Math.min(MAX_TIME_CAP, eng.timeLeft + spec.bonusTime);
          eng.maxDuration = Math.max(eng.maxDuration, eng.timeLeft);

          eng.lastCallout = `命中发条时钟兔！+${pts}分 · 奖励时间 +${spec.bonusTime} 秒！`;
          spawnVfx('magicNova', b.x, b.y - 24, '#38bdf8', '#e0f2fe', 1.15, 0.36);
          spawnBurstParticles(b.x, b.y - 24, ['#38bdf8', '#7dd3fc', '#fde047'], 10, 140);
          emitKoiBurst(eng.koiParticles, b.x, b.y - 24, '#38bdf8', {
            count: 12,
            speed: 150,
            coreColor: '#e0f2fe',
            kind: 'crystalShard',
            gravity: 210,
            ringRadius: 26,
            withPaw: eng.combo >= 3,
          });
          pushPopup(
            b.x,
            b.y - 42,
            `+${pts}${nowFever ? ' ×2' : ''}`,
            '#7dd3fc',
            `▲ +${spec.bonusTime}秒`,
            true
          );
          playSfx(() => soundEngine.playHeal());
        } else {
          // Regular Grass Slime
          swingOutcome = 'hit';
          b.state = 'whacked';
          b.wasWhacked = true;
          b.whackTimer = 0.22;
          const pts = spec.basePoints * mult;
          eng.score += pts;

          eng.lastCallout = nowFever
            ? `FEVER ×2！连击 ${eng.combo} · +${pts}分！`
            : `命中调皮草史莱姆！+${pts}分（连击 ${eng.combo}）`;
          spawnVfx(
            'critImpact',
            b.x,
            b.y - 22,
            nowFever ? '#facc15' : '#22c55e',
            '#ffffff',
            nowFever ? 1.2 : 1.0,
            0.30
          );
          spawnBurstParticles(b.x, b.y - 22, ['#4ade80', '#86efac', '#fef08a'], 8, 125);
          emitKoiBurst(eng.koiParticles, b.x, b.y - 22, nowFever ? '#facc15' : '#4ade80', {
            count: 11,
            speed: 140,
            coreColor: '#ffffff',
            kind: 'crystalShard',
            gravity: 220,
            ringRadius: 23,
            withPaw: eng.combo >= 3,
          });
          pushPopup(
            b.x,
            b.y - 38,
            `+${pts}`,
            nowFever ? '#fde047' : '#86efac',
            nowFever ? 'FEVER ×2' : undefined
          );
          playSfx(() => soundEngine.playHit());
        }

        // Combo >= 3 bonus celebration: spinning goldCoin + fluttering confettiRibbon!
        if (eng.combo >= 3 && b.critter !== 'golden_fox') {
          const ribbonCount = eng.combo >= FEVER_THRESHOLD ? 6 : 4;
          for (let c = 0; c < ribbonCount; c++) {
            const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
            const spd = 85 + Math.random() * 115;
            spawnKoiParticle(eng.koiParticles, {
              kind: c < 2 ? 'goldCoin' : 'confettiRibbon',
              x: b.x + (Math.random() - 0.5) * 16,
              y: b.y - 26,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color: c < 2 ? '#facc15' : RAINBOW_COLORS[(eng.combo + c) % RAINBOW_COLORS.length],
              coreColor: '#fef9c3',
              size: c < 2 ? 4.8 : 4.5 + Math.random() * 1.8,
              maxLife: 0.62 + Math.random() * 0.36,
              gravity: c < 2 ? 240 : 185,
              drag: c < 2 ? 0.97 : 0.95,
            });
          }
        }
      }

      // Queue wooden toy mallet swing at target burrow (cap concurrent swings cleanly)
      eng.swings.push({
        id: eng.nextId++,
        holeIndex,
        x: b.x,
        y: b.y,
        timer: 0.24,
        maxTimer: 0.24,
        outcome: swingOutcome,
      });
      if (eng.swings.length > 4) {
        eng.swings.shift();
      }

      setHud(makeHudSnapshot(eng));
    },
    [playSfx, pushPopup, spawnBurstParticles, spawnVfx]
  );

  // Sync wallet & reset fresh ready state when modal opens or save slot changes
  useEffect(() => {
    if (!open) return;
    const resetFromSave = () => {
      setWalletCoins(getTownHoneyCoins());
      setBest(loadBestRecord());
      const fresh = createInitialEngine(engineRef.current.mode);
      runInstantCoinsRef.current = 0;
      engineRef.current = fresh;
      setHud(makeHudSnapshot(fresh));
      pausedFrameDrawnRef.current = false;
      wakeLoopRef.current?.();
    };
    resetFromSave();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (
        ev.key !== null &&
        ev.key !== BEST_STORAGE_KEY &&
        ev.key !== 'dongdong_lying_flat_v1'
      ) {
        return;
      }
      const freshBest = loadBestRecord();
      setBest(freshBest);
      setWalletCoins(getTownHoneyCoins());
      if (engineRef.current.phase === 'ready') {
        engineRef.current.previousBest = freshBest.bestScore;
      }
    };
    window.addEventListener('furrytown:save-slot-changed', resetFromSave);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', resetFromSave);
      window.removeEventListener('storage', handleStorage);
    };
  }, [open]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  // Keyboard controls: QWE/ASD/ZXC, 1-9, P pause, R restart, Space/Enter, Fullscreen-First ESC
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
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
          playSfx(() => soundEngine.playClick());
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (engineRef.current.phase === 'playing') {
          togglePause();
          return;
        }
        onCloseRef.current();
        return;
      }

      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) {
        return;
      }

      const eng = engineRef.current;

      if (e.code === 'KeyP' && !e.repeat) {
        if (eng.phase === 'playing' || eng.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (e.code === 'KeyR' && !e.repeat) {
        if (
          eng.phase === 'paused' ||
          (eng.phase === 'finished' && performance.now() - eng.phaseEnteredAt >= 550)
        ) {
          e.preventDefault();
          startRound();
        }
        return;
      }

      if (eng.phase === 'paused') return;

      if (eng.phase !== 'playing') {
        if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) {
          if (
            Boolean(
              (e.target as HTMLElement | null)?.closest(
                'button, a[href], summary, [role="button"], [role="tab"]'
              )
            )
          ) {
            return;
          }
          if (eng.phase === 'finished' && performance.now() - eng.phaseEnteredAt < 550) {
            e.preventDefault();
            return;
          }
          e.preventDefault();
          startRound();
        }
        return;
      }

      if (e.repeat) return;

      let holeIdx: number | undefined;
      const lower = e.key.toLowerCase();
      if (lower in KEY_TO_HOLE) {
        holeIdx = KEY_TO_HOLE[lower];
      } else if (e.code.startsWith('Numpad')) {
        const digit = e.code.slice(6);
        if (digit in KEY_TO_HOLE) {
          holeIdx = KEY_TO_HOLE[digit];
        }
      }

      if (holeIdx !== undefined) {
        e.preventDefault();
        whackBurrow(holeIdx);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, playSfx, startRound, togglePause, whackBurrow]);

  // Main requestAnimationFrame loop (simulation + crisp pixel render)
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let disposed = false;
    let inTick = false;
    let lastTs = performance.now();
    pausedFrameDrawnRef.current = false;

    const isOccluded = () => isElementOccludedByBlockingDialog(modalRef.current);

    const stopRaf = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const spawnOneCritter = (eng: EngineState, cfg: ModeConfig, progress01: number): boolean => {
      const available = eng.burrows.filter((b) => b.state === 'empty' && b.cooldown <= 0);
      if (available.length === 0) return false;
      const slot = available[Math.floor(Math.random() * available.length)];
      const kind = rollCritterKind(cfg, eng.burrows);
      const spec = CRITTER_SPECS[kind];

      // Progressive speedup as round progresses
      const speedScale = 1 - progress01 * (eng.mode === 'cozy' ? 0.16 : eng.mode === 'carnival' ? 0.30 : 0.34);
      const stay = Math.max(0.54, spec.baseStay * cfg.stayMult * speedScale);

      slot.critter = kind;
      slot.state = 'rising';
      slot.pop = 0;
      slot.stayTimer = stay;
      slot.maxStay = stay;
      slot.hp = spec.hp;
      slot.maxHp = spec.hp;
      slot.hitFlash = 0;
      slot.whackTimer = 0;
      slot.wasWhacked = false;
      slot.seed = Math.random();

      eng.effects.push({
        kind: 'jumpSmoke',
        x: slot.x,
        y: slot.y + 4,
        angle: 0,
        colorOuter: '#92400e',
        colorCore: '#d97706',
        scale: 0.72,
        life: 0.24,
        maxLife: 0.24,
        seed: slot.seed,
      });
      return true;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || (typeof document !== 'undefined' && document.hidden) || occludedRef.current) {
        return;
      }
      const eng = engineRef.current;
      const cfg = MODE_CONFIGS[eng.mode];

      if (eng.phase === 'paused' && pausedFrameDrawnRef.current) {
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      inTick = true;
      try {
      if (eng.phase !== 'paused') {
      eng.elapsed += dt;

      if (eng.shakeTimer > 0) {
        eng.shakeTimer = Math.max(0, eng.shakeTimer - dt);
      }
      if (eng.flashTimer > 0) {
        eng.flashTimer = Math.max(0, eng.flashTimer - dt);
      }
      if (eng.feverBannerTimer > 0) {
        eng.feverBannerTimer = Math.max(0, eng.feverBannerTimer - dt);
      }

      // Active gameplay update
      if (eng.phase === 'playing') {
        eng.timeLeft -= dt;
        if (eng.timeLeft <= 0) {
          finalizeRound();
        } else {
          const progress01 = clamp(1 - eng.timeLeft / cfg.duration, 0, 1);

          // Spawn cadence
          eng.spawnTimer -= dt;
          if (eng.spawnTimer <= 0) {
            const activeCount = eng.burrows.filter((b) => b.state !== 'empty').length;
            const maxConcurrent = Math.round(
              cfg.maxConcurrentStart + (cfg.maxConcurrentEnd - cfg.maxConcurrentStart) * progress01
            );

            if (activeCount < maxConcurrent) {
              const spawnedFirst = spawnOneCritter(eng, cfg, progress01);
              // Frenzy / Carnival double-hole pop-ups!
              if (
                spawnedFirst &&
                activeCount + 1 < maxConcurrent &&
                Math.random() < cfg.doubleSpawnChance + progress01 * 0.14
              ) {
                spawnOneCritter(eng, cfg, progress01);
              }
            }

            const baseInterval =
              cfg.spawnIntervalStart + (cfg.spawnIntervalEnd - cfg.spawnIntervalStart) * progress01;
            eng.spawnTimer = baseInterval * (0.82 + Math.random() * 0.36);
          }
        }
      }

      // Update burrows
      for (const b of eng.burrows) {
        if (b.cooldown > 0) {
          b.cooldown = Math.max(0, b.cooldown - dt);
        }
        if (b.hitFlash > 0) {
          b.hitFlash = Math.max(0, b.hitFlash - dt);
        }

        if (b.state === 'rising' && b.critter) {
          const spec = CRITTER_SPECS[b.critter];
          b.pop = Math.min(1, b.pop + spec.riseSpeed * dt);
          if (b.pop >= 1) {
            b.state = 'up';
          }
        } else if (b.state === 'up') {
          b.stayTimer -= dt;
          if (b.stayTimer <= 0) {
            b.state = 'retreating';
          }
        } else if (b.state === 'whacked') {
          b.whackTimer -= dt;
          if (b.whackTimer <= 0) {
            b.state = 'retreating';
          }
        } else if (b.state === 'retreating') {
          const speed = b.critter ? CRITTER_SPECS[b.critter].retreatSpeed : 6.0;
          b.pop = Math.max(0, b.pop - speed * dt);
          if (b.pop <= 0) {
            b.state = 'empty';
            b.critter = null;
            b.wasWhacked = false;
            b.cooldown = 0.22;
          }
        }
      }

      // Update mallet swings
      for (let i = eng.swings.length - 1; i >= 0; i--) {
        eng.swings[i].timer -= dt;
        if (eng.swings[i].timer <= 0) {
          eng.swings.splice(i, 1);
        }
      }

      // Update pixelfx kinetic effects
      for (let i = eng.effects.length - 1; i >= 0; i--) {
        eng.effects[i].life -= dt;
        if (eng.effects[i].life <= 0) {
          eng.effects.splice(i, 1);
        }
      }

      // Update particles & koi-density micro-pixel VFX
      for (let i = eng.particles.length - 1; i >= 0; i--) {
        const pt = eng.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          eng.particles.splice(i, 1);
          continue;
        }
        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
      updateKoiParticles(eng.koiParticles, dt);

      // Update popups
      const popDrag = Math.pow(0.94, dt * 60);
      for (let i = eng.popups.length - 1; i >= 0; i--) {
        const pop = eng.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          eng.popups.splice(i, 1);
          continue;
        }
        pop.y += pop.vy * dt;
        pop.vy *= popDrag;
      }

      // Sync HUD smoothly at ~12Hz during active play
      if (eng.phase === 'playing') {
        eng.hudSyncTimer += dt;
        if (eng.hudSyncTimer >= 0.08) {
          eng.hudSyncTimer = 0;
          setHud(makeHudSnapshot(eng));
        }
      }
      }

      // ---- Render crisp 580x390 pixel canvas ----
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          ctx.save();
          try {

          if (eng.shakeTimer > 0 && !isPixelcoreReducedMotion()) {
            const amp = eng.shakeIntensity * (eng.shakeTimer / 0.34);
            const sx = Math.round((Math.random() - 0.5) * 2 * amp);
            const sy = Math.round((Math.random() - 0.5) * 2 * amp);
            ctx.translate(sx, sy);
          }

          const isFever = eng.combo >= FEVER_THRESHOLD;
          drawBackdrop(ctx, cfg, eng.elapsed, isFever, characterRef.current, now, eng.combo);

          // Draw 3x3 burrows row-by-row for clean painter's depth order
          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
              const b = eng.burrows[row * 3 + col];
              drawBurrowBack(ctx, b, eng.phase === 'playing' && eng.hoverHole === b.index, eng.elapsed);
              drawCritterSprite(ctx, b, eng.elapsed);
              drawBurrowFront(ctx, b);
            }
          }

          // Draw pixelfx kinetic VFX
          for (const fx of eng.effects) {
            drawPixelfxEffect(ctx, fx, now);
          }

          // Draw wooden pixel toy mallet swings
          for (const swing of eng.swings) {
            drawToyMallet(ctx, swing);
          }

          // Draw crisp pixel particles & koi-density micro-pixel particle layer
          for (const pt of eng.particles) {
            const s = pt.size;
            rect(ctx, pt.x - 1, pt.y - 1, s + 2, s + 2, '#0f172a');
            rect(ctx, pt.x, pt.y, s, s, pt.color);
          }
          renderKoiParticles(ctx, eng.koiParticles, now);

          // Draw floating score / feedback popups (crisp dark pixel drop offset)
          ctx.textAlign = 'center';
          for (const pop of eng.popups) {
            const alpha = clamp(pop.life / (pop.maxLife * 0.35), 0, 1);
            ctx.save();
            try {
              ctx.globalAlpha = alpha;
              ctx.font = pop.big ? 'bold 15px monospace' : 'bold 12px monospace';
              const px0 = Math.round(pop.x);
              const py0 = Math.round(pop.y);
              ctx.fillStyle = '#0f172a';
              ctx.fillText(pop.text, px0 + 2, py0 + 2);
              ctx.fillText(pop.text, px0 - 1, py0 - 1);
              ctx.fillStyle = pop.color;
              ctx.fillText(pop.text, px0, py0);
              if (pop.subtext) {
                ctx.font = 'bold 10px monospace';
                ctx.fillStyle = '#0f172a';
                ctx.fillText(pop.subtext, px0 + 1, py0 + 14);
                ctx.fillStyle = '#fef9c3';
                ctx.fillText(pop.subtext, px0, py0 + 13);
              }
            } finally {
              ctx.restore();
            }
          }

          // Brief screen flash tint on bomb or Fever trigger
          if (eng.flashTimer > 0 && !isPixelcoreReducedMotion()) {
            ctx.save();
            try {
              ctx.globalAlpha = clamp((eng.flashTimer / 0.24) * 0.28, 0, 0.28);
              ctx.fillStyle = eng.flashColor;
              ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
            } finally {
              ctx.restore();
            }
          }

          drawFeverFrameAndBanner(ctx, eng.elapsed, isFever, eng.feverBannerTimer);
          drawTopCanvasHudStrip(ctx, eng);

          } finally {
            ctx.restore();
          }
        }
      }
      } finally {
        inTick = false;
      }

      if (eng.phase === 'paused') {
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
    };

    const startRaf = () => {
      if (disposed || inTick || rafId !== 0) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (occludedRef.current) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    wakeLoopRef.current = startRaf;
    stopLoopRef.current = stopRaf;

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        stopRaf();
      } else {
        pausedFrameDrawnRef.current = false;
        lastTs = performance.now();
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
  }, [finalizeRound, open]);

  // Pointer mapping helpers
  const findBurrowAtClientPoint = useCallback((clientX: number, clientY: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return -1;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return -1;
    const cx = ((clientX - bounds.left) / bounds.width) * CANVAS_W;
    const cy = ((clientY - bounds.top) / bounds.height) * CANVAS_H;

    let bestIdx = -1;
    let bestDistSq = Infinity;
    for (const b of engineRef.current.burrows) {
      // Generous hitbox covering burrow mouth and popped critter head
      const dx = (cx - b.x) / 58;
      const dy = (cy - (b.y - 16)) / 42;
      const dSq = dx * dx + dy * dy;
      if (dSq <= 1.0 && dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = b.index;
      }
    }
    return bestIdx;
  }, []);

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      engineRef.current.hoverHole = findBurrowAtClientPoint(e.clientX, e.clientY);
    },
    [findBurrowAtClientPoint]
  );

  const handleCanvasPointerLeave = useCallback(() => {
    engineRef.current.hoverHole = -1;
  }, []);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return;
      const holeIdx = findBurrowAtClientPoint(e.clientX, e.clientY);
      if (holeIdx >= 0) {
        whackBurrow(holeIdx);
      }
    },
    [findBurrowAtClientPoint, whackBurrow]
  );

  const toggleSfx = useCallback(() => {
    setSfxEnabled((prev) => {
      const next = !prev;
      sfxRef.current = next;
      if (next) soundEngine.playClick();
      return next;
    });
  }, []);

  if (!open) return null;

  const currentModeCfg = MODE_CONFIGS[hud.mode];
  const honorGrade = getWhackHonorGrade(hud.score, hud.mode);
  const timePct = clamp((hud.timeLeft / Math.max(1, hud.maxDuration)) * 100, 0, 100);
  const feverPct = clamp((hud.combo / FEVER_THRESHOLD) * 100, 0, 100);
  const totalSwings = hud.hits + hud.misses + hud.bombsHit;
  const accuracyPct = totalSwings > 0 ? Math.round((hud.hits / totalSwings) * 100) : 100;

  return (
    <div
      data-px-theme="arcade"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞像素疾风打地鼠"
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
        className="px-modal max-h-full w-full max-w-4xl text-slate-100 h-[min(94dvh,720px)] [@media(max-height:480px)]:h-full"
      >
        {/* Header Bar */}
        <div className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 [@media(max-height:480px)]:py-1 sm:gap-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="whack" size={24} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6" />
            <h2 className="truncate whitespace-nowrap text-sm font-black tracking-wide text-amber-200 sm:text-base">
              福瑞像素疾风打地鼠
            </h2>
            <span className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap text-[10px] text-emerald-200 sm:inline-flex">
              <PixelUiIcon name={currentModeCfg.icon} size={11} />
              <span>{currentModeCfg.name}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap py-1 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={14} />
              <span className="font-mono">{walletCoins}</span>
            </div>
            <button
              type="button"
              onClick={togglePause}
              disabled={hud.phase !== 'playing' && hud.phase !== 'paused'}
              className={`px-btn shrink-0 whitespace-nowrap px-2 py-1 text-[11px] max-sm:w-[32px] max-sm:px-0 disabled:opacity-40 ${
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
              data-bgm-mute-toggle="true"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                toggleSfx();
              }}
              className="px-btn px-btn-icon shrink-0"
              title={sfxEnabled ? '关闭音效' : '开启音效'}
              aria-label={sfxEnabled ? '关闭音效' : '开启音效'}
            >
              {sfxEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                startRound();
              }}
              className="px-btn px-btn-icon hidden shrink-0 sm:inline-flex"
              title="重新开始（暂停/结算时按 R）"
              aria-label="重新开始"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-close shrink-0"
              title="关闭 (ESC)"
              aria-label="关闭窗口"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 3 Progressive Modes Selector Bar */}
        <div className="grid shrink-0 grid-cols-3 gap-1 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-1 sm:gap-1.5 sm:px-2.5 sm:py-1.5 [@media(max-height:480px)]:py-1">
          {MODE_ORDER.map((modeId) => {
            const m = MODE_CONFIGS[modeId];
            const active = hud.mode === modeId;
            return (
              <button
                key={modeId}
                type="button"
                onClick={() => selectMode(modeId)}
                className={`flex items-center justify-between border-2 px-1.5 py-1 [@media(max-height:480px)]:py-0.5 text-left transition sm:px-2 ${
                  active
                    ? 'border-amber-400 bg-amber-950/75 text-white'
                    : 'border-[var(--px-ink)] bg-[var(--px-card-bg)] text-slate-300 hover:border-slate-400'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 truncate text-[11px] font-black sm:text-xs">
                    <PixelUiIcon name={m.icon} size={13} />
                    <span className="truncate">{m.name}</span>
                  </div>
                  <div className="truncate text-[10px] text-slate-300/90 sm:text-[10px] [@media(max-height:480px)]:hidden">
                    <span className="lg:hidden">{m.shortSubtitle}</span>
                    <span className="hidden lg:inline">{m.subtitle}</span>
                  </div>
                </div>
                {active && (
                  <span className="ml-1.5 hidden shrink-0 border border-[var(--px-ink)] bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 md:inline-block">
                    已选
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Main Content Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden sm:flex-row sm:overflow-hidden [[data-px-fullscreen=true]_&]:lg:gap-3 [[data-px-fullscreen=true]_&]:lg:p-3">
          {/* Left Canvas Stage */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-1.5">
            <div className="px-arcade-stage relative min-h-[240px] w-full sm:min-h-0 [@media(max-height:480px)]:min-h-0">
              <div
                className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#080d1a] shadow-[4px_4px_0_0_#070412]"
                style={{ '--px-aspect': String(CANVAS_W / CANVAS_H) } as CSSProperties}
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerLeave={handleCanvasPointerLeave}
                  onPointerDown={handleCanvasPointerDown}
                  onContextMenu={(e) => e.preventDefault()}
                  className="block h-full w-full cursor-pointer select-none touch-none"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              {/* Ready Overlay */}
              {hud.phase === 'ready' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2 text-center sm:p-4 [@media(max-height:480px)]:p-1.5">
                  <div className="my-auto mx-auto flex w-full max-w-md flex-col items-center">
                  <div className="flex items-center justify-center gap-1.5 sm:flex-col sm:gap-0 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:gap-1.5">
                    <PixelArcadeCartridgeIcon id="whack" size={32} className="!h-6 !w-6 sm:!h-8 sm:!w-8 sm:mb-1 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6 [@media(max-height:480px)]:mb-0" />
                    <h3 className="text-base font-black text-amber-200 sm:mt-1 sm:text-xl [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:text-sm">
                      福瑞像素疾风打地鼠
                    </h3>
                  </div>
                  <p className="mt-0.5 max-w-md text-pretty text-[11px] leading-snug text-slate-200 sm:mt-1 sm:text-xs sm:leading-relaxed [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-tight">
                    当前模式：
                    <strong className="text-amber-300">
                      <span className="sm:hidden">{currentModeCfg.name} · {currentModeCfg.shortSubtitle}</span>
                      <span className="hidden sm:inline">{currentModeCfg.fullLabel}</span>
                    </strong>{' '}
                    <br className="[@media(max-height:480px)]:hidden" />
                    直接<strong className="text-emerald-300">点击地洞</strong>
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      或敲击键盘{' '}
                      <strong className="text-sky-300">
                        Q/W/E · A/S/D · Z/X/C <span className="whitespace-nowrap">(或 1–9)</span>
                      </strong>{' '}
                    </span>
                    <span className="whitespace-nowrap">极速出锤！</span>
                  </p>
                  <div className="mt-1.5 grid w-full max-w-md grid-cols-1 gap-0.5 text-[10px] sm:mt-3 sm:gap-1 lg:grid-cols-3 lg:gap-2 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-3">
                    <div className="flex items-center justify-between gap-2 border-2 border-amber-400/60 bg-[var(--px-bg-2)] px-2 py-0.5 sm:py-1 lg:block lg:py-1.5 [@media(max-height:480px)_and_(min-width:640px)]:block [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-[2px]">
                      <div className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap font-black text-amber-200">
                        <PixelUiIcon name="paw" size={11} />
                        <span className="whitespace-nowrap">宝藏狐</span>
                        <span>/</span>
                        <PixelUiIcon name="crown" size={11} />
                        <span className="whitespace-nowrap">史莱姆王</span>
                      </div>
                      <div className="inline-flex shrink-0 items-center justify-center gap-0.5 whitespace-nowrap text-slate-300">
                        <span>直掉 +2 / +5</span>
                        <PixelUiIcon name="honey" size={11} />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-2 border-sky-400/60 bg-[var(--px-bg-2)] px-2 py-0.5 sm:py-1 lg:block lg:py-1.5 [@media(max-height:480px)_and_(min-width:640px)]:block [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-[2px]">
                      <div className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap font-black text-sky-200">
                        <PixelUiIcon name="clock" size={11} />
                        <span>发条时钟兔</span>
                      </div>
                      <div className="whitespace-nowrap text-slate-300">延长 +4 秒时间</div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-2 border-rose-400/60 bg-[var(--px-bg-2)] px-2 py-0.5 sm:py-1 lg:block lg:py-1.5 [@media(max-height:480px)_and_(min-width:640px)]:block [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-[2px]">
                      <div className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap font-black text-rose-200">
                        <PixelUiIcon name="warning" size={11} />
                        <span>避开炸弹哥布林</span>
                      </div>
                      <div className="whitespace-nowrap text-slate-300">12连击 FEVER ×2!</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => startRound()}
                    className="px-btn px-btn-accent mt-2 px-5 py-1.5 text-xs sm:mt-4 sm:px-6 sm:py-2 sm:text-sm [@media(max-height:480px)]:mt-1.5 [@media(max-height:480px)]:px-4 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      挥锤开战！
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                        （空格 / Enter）
                      </span>
                    </span>
                  </button>
                  </div>
                </div>
              )}

              {/* Paused Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#09061a]/90 p-2.5 text-center sm:p-4">
                  <div className="px-card m-auto w-full max-w-[310px] bg-[#0e0a24]/96 px-4 py-4 text-center sm:py-5">
                    <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#1a1342] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-amber-200" />
                    </div>
                    <h3 className="text-lg font-black tracking-wide text-white">游戏已暂停</h3>
                    <p className="mt-1 hidden font-mono text-[10px] font-bold text-slate-300 md:block [@media(pointer:coarse)]:hidden">
                      [P] 继续 · [R] 重开
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                      {currentModeCfg.name} · 得分 {hud.score.toLocaleString()} · 剩余 {hud.timeLeft.toFixed(1)}s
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
                        onClick={() => startRound()}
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
              )}

              {/* Finished Summary Overlay */}
              {hud.phase === 'finished' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#120d26]/94 p-2 text-center sm:p-4 [@media(max-height:480px)]:p-1.5">
                  <div className="my-auto mx-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-0.5 hidden h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#36200b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018] sm:mb-1 sm:flex [@media(max-height:480px)]:hidden">
                    <PixelUiIcon name={hud.rankIcon} size={26} />
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 sm:mt-1 [@media(max-height:480px)]:mt-0">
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
                  <div className="px-plate mt-1 hidden items-center gap-1.5 border-amber-400/70 px-2.5 py-0.5 text-[11px] text-amber-200 sm:inline-flex [@media(max-height:480px)]:hidden">
                    <Sparkles className="h-3 w-3" />
                    <span>{hud.rankTitle}</span>
                  </div>
                  <h3 className="mt-1 text-xl font-black text-white sm:text-2xl [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:text-base">
                    最终得分 {hud.score.toLocaleString()}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-200 sm:mt-1.5 sm:gap-3 sm:text-xs [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:text-[10.5px]">
                    <span className="inline-flex items-center gap-1">
                      <Flame className="h-3 w-3 text-orange-300" />
                      <span>最高连击</span>
                      <strong className="text-orange-300">{hud.maxCombo}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="star" size={12} />
                      <span>命中率</span>
                      <strong className="text-sky-300">{accuracyPct}%</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="crown" size={12} />
                      <span>史莱姆王</span>
                      <strong className="text-fuchsia-300">{hud.kingsDefeated}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="paw" size={12} />
                      <span>宝藏狐</span>
                      <strong className="text-amber-300">{hud.foxesCaught}</strong>
                    </span>
                  </div>
                  <div className="px-plate mt-1.5 inline-flex flex-wrap items-center justify-center gap-1 border-amber-400 px-2.5 py-0.5 text-[11px] text-amber-200 sm:mt-2 sm:px-3.5 sm:py-1 sm:text-xs [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10.5px]">
                    <PixelUiIcon name="honey" size={14} />
                    <span>
                      回合结算 +{hud.completionCoins} 蜜罐币
                      {hud.instantCoins > 0
                        ? `（含局内直掉 +${hud.instantCoins}，共 +${hud.completionCoins + hud.instantCoins} 蜜罐币）`
                        : ''}
                    </span>
                  </div>
                  {hud.storageSaveFailed && (
                    <div
                      role="alert"
                      className="mt-1.5 border border-rose-400/70 bg-rose-950/75 px-2.5 py-1 text-[11px] font-bold text-rose-200"
                    >
                      × 存储空间不足，本局蜜罐币或最高纪录未能保存，请释放空间后重试。
                    </div>
                  )}
                  <div className="mt-2 flex gap-2 sm:mt-3 sm:gap-2.5 [@media(max-height:480px)]:mt-1.5">
                    <button
                      type="button"
                      onClick={() => startRound()}
                      className="px-btn px-btn-accent px-4 py-1.5 text-xs sm:px-5 sm:py-2 [@media(max-height:480px)]:py-1"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        再来一局
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-btn px-3.5 py-1.5 text-xs sm:px-4 sm:py-2 [@media(max-height:480px)]:py-1"
                    >
                      <span>返回游艺厅</span>
                    </button>
                  </div>
                  </div>
                </div>
              )}
            </div>

            {/* Live Callout Bar directly under canvas */}
            <div className="flex w-full max-w-[580px] shrink-0 flex-col gap-0.5 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2.5 py-1 text-[11px] [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] sm:flex-row sm:items-center sm:justify-between [[data-px-fullscreen=true]_&]:max-w-[780px]">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-amber-200 sm:truncate">
                <PixelUiIcon name={currentModeCfg.icon} size={13} className="shrink-0" />
                <span className="sm:truncate">{hud.lastCallout}</span>
              </span>
              <span className="shrink-0 text-right font-mono text-[10px] text-[var(--px-muted)] sm:pl-2">
                命中 {hud.hits} · 挥空 {hud.misses} · 炸弹 {hud.bombsHit}
              </span>
            </div>
          </div>

          {/* Right Compact HUD Panel */}
          <div className="flex min-h-0 w-full shrink-0 flex-col gap-1.5 overflow-y-auto pr-0.5 max-sm:max-h-[34%] sm:w-[224px] md:w-[244px] [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:w-[196px] [@media(max-height:480px)_and_(min-width:520px)]:!max-h-none [[data-px-fullscreen=true]_&]:md:w-[268px]">
            {/* Score & Personal Best */}
            <div className="px-card p-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-[var(--px-muted)]">当前得分</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                  <Trophy className="h-3 w-3" />
                  最高 {best.bestScore}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between">
                <span className="font-mono text-xl font-black leading-tight tracking-tight text-white">
                  {hud.score.toLocaleString()}
                </span>
                {hud.isFever && (
                  <span className="inline-flex items-center gap-1 border border-fuchsia-400 bg-fuchsia-950 px-1.5 py-0.5 text-[10px] font-black text-fuchsia-200">
                    <Flame className="h-3 w-3 text-amber-300" />
                    <span>FEVER ×2</span>
                  </span>
                )}
              </div>
              <div className="mt-1 grid grid-cols-2 gap-1 border-t-2 border-[var(--px-ink)] pt-1 text-[10px]">
                <div className="flex items-center justify-between border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-0.5">
                  <span className="text-[var(--px-muted)]">连击</span>
                  <span className="inline-flex items-center gap-0.5 font-mono font-black text-orange-300">
                    <Flame className="h-3 w-3" />
                    {hud.combo}
                  </span>
                </div>
                <div className="flex items-center justify-between border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-0.5">
                  <span className="text-[var(--px-muted)]">最高</span>
                  <span className="inline-flex items-center gap-0.5 font-mono font-black text-amber-300">
                    <Zap className="h-3 w-3" />
                    {Math.max(best.bestCombo, hud.maxCombo)}
                  </span>
                </div>
              </div>
            </div>

            {/* Timer & Fever Gauge */}
            <div className="px-card p-2">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Timer className="h-3 w-3 text-sky-300" />
                  剩余时间
                </span>
                <span
                  className={`font-mono ${
                    hud.phase === 'playing' && hud.timeLeft <= 10 ? 'text-rose-400' : 'text-sky-200'
                  }`}
                >
                  {hud.timeLeft.toFixed(1)}s
                </span>
              </div>
              <div className="px-bar mt-0.5 h-2">
                <div
                  className="px-bar-fill transition-all duration-75"
                  style={{
                    width: `${timePct}%`,
                    backgroundColor:
                      hud.timeLeft <= 10 ? '#f43f5e' : hud.timeLeft <= 20 ? '#facc15' : '#38bdf8',
                  }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Zap className="h-3 w-3 text-fuchsia-300" />
                  FEVER 狂热槽
                </span>
                <span className="font-mono text-fuchsia-200">
                  {hud.isFever ? 'MAX ×2!' : `${hud.combo} / ${FEVER_THRESHOLD}`}
                </span>
              </div>
              <div className="px-bar mt-0.5 h-2">
                <div
                  className="px-bar-fill transition-all duration-75"
                  style={{
                    width: `${feverPct}%`,
                    backgroundColor: hud.isFever ? '#e879f9' : '#f59e0b',
                  }}
                />
              </div>
            </div>

            {/* 5 Critters Field Guide */}
            <div className="px-card p-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-amber-200">
                <span className="inline-flex items-center gap-1">
                  <Hammer className="h-3 w-3 text-amber-300" />
                  5 种像素萌物图鉴
                </span>
                <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300">
                  <span>直掉 +{hud.instantCoins}</span>
                  <PixelUiIcon name="honey" size={11} />
                </span>
              </div>
              <div className="space-y-0.5 text-[10px]">
                {(['slime', 'golden_fox', 'clock_bunny', 'bomb_goblin', 'king_slime'] as const).map(
                  (kind) => {
                    const spec = CRITTER_SPECS[kind];
                    return (
                      <div
                        key={kind}
                        className="flex items-center justify-between border border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-0.5 leading-tight"
                      >
                        <span className="inline-flex items-center gap-1 truncate font-bold text-slate-200">
                          <PixelUiIcon name={spec.icon} size={11} />
                          <span className="truncate">{spec.name}</span>
                        </span>
                        <span
                          className="shrink-0 pl-1 font-mono font-bold"
                          style={{ color: spec.badgeColor }}
                        >
                          {spec.badgeText}
                        </span>
                      </div>
                    );
                  }
                )}
              </div>
            </div>

            {/* Keyboard Quick Map */}
            <div className="px-card hidden p-2 text-[10px] text-slate-300 md:block [@media(pointer:coarse)]:hidden">
              <div className="inline-flex items-center gap-1 font-bold text-sky-200">
                <PixelUiIcon name="keyboard" size={12} />
                <span>键盘九宫格直敲</span>
              </div>
              <div className="mt-1 grid grid-cols-3 gap-0.5 text-center font-mono text-[10px] leading-tight">
                {BURROW_LAYOUT.map((b) => (
                  <span
                    key={b.keyLabel}
                    className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] py-0.5 text-amber-200"
                  >
                    {b.keyLabel} / {b.digitLabel}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Hint Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5 text-[11px] text-[var(--px-muted)] [@media(max-height:480px)]:hidden">
          <span>
            操作：
            <strong className="hidden text-slate-200 md:inline [@media(pointer:coarse)]:hidden">
              鼠标直击 3×3 地洞
            </strong>
            <strong className="text-slate-200 md:hidden [@media(pointer:coarse)]:inline">
              轻触 3×3 地洞极速出锤
            </strong>
            <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
              {' '}· <strong className="text-amber-300">Q/W/E · A/S/D · Z/X/C</strong> 或{' '}
              <strong className="text-amber-300">1–9</strong> 瞬敲 ·{' '}
              <strong className="text-slate-200">P</strong> 暂停 ·{' '}
              <strong className="text-slate-200">Esc</strong> 退出
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300/90">
            <span>结算蜜罐币：+15 ~ +95</span>
            <PixelUiIcon name="honey" size={12} />
            <span>（局内狐狸/史莱姆王直掉叠加）</span>
          </span>
        </div>
      </div>
    </div>
  );
}
