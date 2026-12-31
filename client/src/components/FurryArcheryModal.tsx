import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  X,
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
  emitKoiTrail,
  emitKoiVictoryShower,
  renderKoiParticles,
  spawnKoiParticle,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';
import {
  bevelRect,
  drawWorldCharacter,
  px,
  rect,
  shadeHex,
} from '../lib/pixelRenderer';
import { soundEngine } from '../lib/sound';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { useVisibilityPause } from '../lib/useVisibilityPause';

// ---------------------------------------------------------------------------
// Constants & Storage
// ---------------------------------------------------------------------------

const CANVAS_W = 680;
const CANVAS_H = 440;
const GROUND_Y = 382;
const PLATFORM_TOP_Y = 346;
const ARCHER_X = 74;
const ARCHER_FEET_Y = PLATFORM_TOP_Y;
const BOW_X = 92;
const BOW_Y = 316;

const TOTAL_ROUNDS = 5;
const ARROWS_PER_ROUND = 6;
const GRAVITY = 385;
const MIN_LAUNCH_SPEED = 270;
const MAX_LAUNCH_SPEED = 755;
const CHARGE_RATE = 1.08; // 0 -> 1 in ~0.92s
const MIN_AIM_ANGLE = -1.22; // ~ -70 deg (upward)
const MAX_AIM_ANGLE = 0.44; // ~ +25 deg (slightly downward)

const BEST_STORAGE_KEY = 'dongdong_archery_best_v1';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type GamePhase = 'ready' | 'playing' | 'paused' | 'roundClear' | 'finished';

interface ArcadeHonorGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  badgeClass: string;
  letterClass: string;
}

function getArcheryHonorGrade(score: number): ArcadeHonorGrade {
  if (score >= 2100) {
    return {
      grade: 'S',
      title: '神弓传奇',
      badgeClass: 'border-amber-300 bg-[#3a2408] text-amber-200',
      letterClass: 'border-amber-200 bg-amber-400 text-[#1c1004]',
    };
  }
  if (score >= 1400) {
    return {
      grade: 'A',
      title: '银羽神射',
      badgeClass: 'border-cyan-300 bg-[#0b2638] text-cyan-200',
      letterClass: 'border-cyan-200 bg-cyan-400 text-[#051824]',
    };
  }
  if (score >= 800) {
    return {
      grade: 'B',
      title: '林间猎手',
      badgeClass: 'border-emerald-400 bg-[#0a2b20] text-emerald-200',
      letterClass: 'border-emerald-200 bg-emerald-400 text-[#041a12]',
    };
  }
  return {
    grade: 'C',
    title: '初试拉弓',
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

interface ArcheryBestRecord {
  bestScore: number;
  bestBullseyes: number;
}

interface RoundConfig {
  index: number; // 0..4
  number: number; // 1..5
  icon: PixelUiIconName;
  name: string;
  subtitle: string;
  skyTheme: 'morning' | 'breeze' | 'carnival' | 'dusk' | 'starlit';
  windMin: number;
  windMax: number;
  gustAmp: number;
  gustFreq: number;
  accentHex: string;
}

interface StrawTarget {
  id: number;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  radius: number;
  motion: 'static' | 'bobY' | 'fastRail' | 'figure8';
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
  scoreMult: number;
  isRoyalGold: boolean;
  hitFlash: number;
  label?: string;
}

interface BonusProp {
  id: number;
  kind: 'apple' | 'balloon' | 'honeyJar' | 'crownRing';
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  radius: number;
  color: string;
  accent: string;
  bobAmpX: number;
  bobAmpY: number;
  bobSpeed: number;
  phase: number;
  points: number;
  instantCoins: number;
  coinAwarded?: boolean;
  alive: boolean;
  respawnTimer: number;
  hitCooldown: number;
}

const MAX_RUN_INSTANT_COINS = 10;

interface ArrowEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  state: 'flying' | 'stuckGround' | 'stuckTarget' | 'gone';
  targetId?: number;
  relX: number;
  relY: number;
  wobbleTimer: number;
  powerRatio: number;
  starlightBoost: boolean;
  pierceCount: number;
  hitPropIds: Set<number>;
  countedHit: boolean;
  scoredTarget: boolean;
  trail: Array<{ x: number; y: number }>;
  age: number;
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
}

interface AmbientMote {
  x: number;
  y: number;
  size: number;
  speedFactor: number;
  phase: number;
  color: string;
}

interface HudSnapshot {
  phase: GamePhase;
  roundIndex: number;
  arrowsLeft: number;
  score: number;
  roundScore: number;
  bullseyes: number;
  totalHits: number;
  totalShots: number;
  streak: number;
  bestStreak: number;
  windValue: number; // signed px/s^2
  drawPower: number; // 0..1
  isCharging: boolean;
  instantCoins: number;
  matchCoins: number;
  walletCoins: number;
  lastCallout: string;
  medalTitle: string;
  medalIcon: PixelUiIconName;
  medalColor: string;
  isNewBestScore: boolean;
  storageFailed: boolean;
}

interface EngineState {
  phase: GamePhase;
  phaseEnteredAt: number;
  roundIndex: number;
  arrowsLeft: number;
  score: number;
  roundScore: number;
  bullseyes: number;
  totalHits: number;
  totalShots: number;
  streak: number;
  bestStreak: number;
  instantCoins: number;
  matchCoins: number;
  previousBest: number;
  isNewBestScore: boolean;
  storageFailed: boolean;

  aimAngle: number;
  isCharging: boolean;
  drawPower: number;
  chargeDir: 1 | -1;
  shotCooldown: number;
  roundEndDelay: number;

  baseWind: number;
  currentWind: number;
  windPhase: number;
  elapsed: number;
  shakeTimer: number;
  shakeIntensity: number;

  nextId: number;
  targets: StrawTarget[];
  props: BonusProp[];
  arrows: ArrowEntity[];
  particles: PixelParticle[];
  koiParticles: KoiParticle[];
  trailTick: number;
  trailAccum: number;
  vfx: PixelfxEffectEntity[];
  popups: FloatingPopup[];
  motes: AmbientMote[];
  balloonWaveCleared: boolean;
  lastCallout: string;
}

// ---------------------------------------------------------------------------
// 5 Progressive Rounds Definition
// ---------------------------------------------------------------------------

const ROUNDS: readonly RoundConfig[] = [
  {
    index: 0,
    number: 1,
    icon: 'spring',
    name: '草地静止靶',
    subtitle: '微风拂面，宽大稻草标靶热身，轻松瞄准正中十环！',
    skyTheme: 'morning',
    windMin: 4,
    windMax: 16,
    gustAmp: 4,
    gustFreq: 0.7,
    accentHex: '#4ade80',
  },
  {
    index: 1,
    number: 2,
    icon: 'autumn',
    name: '轻风升降靶',
    subtitle: '轻风侧吹 + 上下浮靶，穿射漂浮苹果赢额外加分与蜜罐币！',
    skyTheme: 'breeze',
    windMin: 26,
    windMax: 46,
    gustAmp: 10,
    gustFreq: 1.0,
    accentHex: '#38bdf8',
  },
  {
    index: 2,
    number: 3,
    icon: 'firework',
    name: '嘉年华气球狂欢',
    subtitle: '一箭连穿彩色气球群！击破黄金蜜罐立得 +5 蜜罐币！',
    skyTheme: 'carnival',
    windMin: 16,
    windMax: 34,
    gustAmp: 8,
    gustFreq: 0.9,
    accentHex: '#fb923c',
  },
  {
    index: 3,
    number: 4,
    icon: 'rain',
    name: '强风双轨靶场',
    subtitle: '强风阵阵，近远双轨疾走标靶交错，远靶额外 +35% 得分！',
    skyTheme: 'dusk',
    windMin: 62,
    windMax: 98,
    gustAmp: 22,
    gustFreq: 1.45,
    accentHex: '#c084fc',
  },
  {
    index: 4,
    number: 5,
    icon: 'crown',
    name: '星穹黄金疾风王靶',
    subtitle: '8字高速黄金王靶(×1.5分) + 皇冠星环(穿环箭矢星光增幅)！',
    skyTheme: 'starlit',
    windMin: 56,
    windMax: 88,
    gustAmp: 18,
    gustFreq: 1.25,
    accentHex: '#fbbf24',
  },
] as const;

// ---------------------------------------------------------------------------
// Helpers & Persistence
// ---------------------------------------------------------------------------

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function loadBestRecord(): ArcheryBestRecord {
  try {
    const raw = localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestBullseyes: 0 };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { bestScore: 0, bestBullseyes: 0 };
    }
    const obj = parsed as Record<string, unknown>;
    const rawBestScore = Object.prototype.hasOwnProperty.call(obj, 'bestScore')
      ? obj.bestScore
      : undefined;
    const rawBestBullseyes = Object.prototype.hasOwnProperty.call(obj, 'bestBullseyes')
      ? obj.bestBullseyes
      : undefined;
    return {
      bestScore:
        typeof rawBestScore === 'number' && Number.isFinite(rawBestScore)
          ? Math.max(0, Math.floor(rawBestScore))
          : 0,
      bestBullseyes:
        typeof rawBestBullseyes === 'number' && Number.isFinite(rawBestBullseyes)
          ? Math.max(0, Math.floor(rawBestBullseyes))
          : 0,
    };
  } catch {
    return { bestScore: 0, bestBullseyes: 0 };
  }
}

function saveBestRecord(rec: ArcheryBestRecord): boolean {
  try {
    localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(rec));
    return true;
  } catch {
    // ignore storage quota errors
    return false;
  }
}

function getWindLabel(wind: number): { icon: PixelUiIconName; shortTag: string; text: string; strength: string; color: string } {
  const abs = Math.abs(wind);
  const dir = wind > 4 ? '顺风 →' : wind < -4 ? '← 逆风' : '静风';
  if (abs < 22) {
    return { icon: 'spring', shortTag: '微风', text: `微风 · ${dir}`, strength: (abs / 12).toFixed(1), color: '#86efac' };
  }
  if (abs < 58) {
    return { icon: 'autumn', shortTag: '侧风', text: `侧风 · ${dir}`, strength: (abs / 12).toFixed(1), color: '#7dd3fc' };
  }
  return { icon: 'rain', shortTag: '强风', text: `强风 · ${dir}`, strength: (abs / 12).toFixed(1), color: '#f9a8d4' };
}

function getStreakMultiplier(streak: number): number {
  if (streak >= 3) return 2.0;
  if (streak === 2) return 1.5;
  return 1.0;
}

function computeMedalAndCoins(score: number, bullseyes: number, totalHits = 1): {
  title: string;
  icon: PixelUiIconName;
  color: string;
  coins: number;
} {
  // Require at least one target hit and 100+ score to earn settlement coins (prevent 0-hit AFK farming)
  if (totalHits === 0 || score < 100) {
    return { title: '青铜新星', icon: 'bow', color: '#fb923c', coins: 0 };
  }

  // Base 20..95 honey coins based on total score + bullseye mastery
  const scoreCoins = Math.round(score / 42);
  const bullseyeBonus = bullseyes * 3;
  const coins = clamp(20 + scoreCoins + bullseyeBonus, 20, 95);

  if (score >= 2100 || (score >= 1700 && bullseyes >= 7)) {
    return { title: '黄金神射手', icon: 'trophy', color: '#fbbf24', coins: Math.max(68, coins) };
  }
  if (score >= 1200 || bullseyes >= 4) {
    return { title: '白银猎手', icon: 'star', color: '#e2e8f0', coins: Math.max(42, coins) };
  }
  return { title: '青铜新星', icon: 'bow', color: '#fb923c', coins };
}

function createAmbientMotes(theme: RoundConfig['skyTheme']): AmbientMote[] {
  const palette =
    theme === 'morning'
      ? ['#fef08a', '#bbf7d0', '#ffffff']
      : theme === 'breeze'
        ? ['#e0f2fe', '#bbf7d0', '#fef9c3']
        : theme === 'carnival'
          ? ['#fde68a', '#fda4af', '#fdba74']
          : theme === 'dusk'
            ? ['#e9d5ff', '#fde047', '#cbd5e1']
            : ['#fef08a', '#93c5fd', '#f5d0fe'];

  const list: AmbientMote[] = [];
  for (let i = 0; i < 18; i++) {
    list.push({
      x: (i * 43 + 17) % CANVAS_W,
      y: 44 + ((i * 59) % (GROUND_Y - 76)),
      size: i % 3 === 0 ? 4 : 2,
      speedFactor: 0.65 + (i % 5) * 0.18,
      phase: i * 1.13,
      color: palette[i % palette.length],
    });
  }
  return list;
}

function distPointToSegmentSq(
  px0: number,
  py0: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { distSq: number; hitX: number; hitY: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) {
    const dx = px0 - ax;
    const dy = py0 - ay;
    return { distSq: dx * dx + dy * dy, hitX: ax, hitY: ay };
  }
  const t = clamp(((px0 - ax) * abx + (py0 - ay) * aby) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px0 - cx;
  const dy = py0 - cy;
  return { distSq: dx * dx + dy * dy, hitX: cx, hitY: cy };
}

function spawnRoundEntities(state: EngineState, roundIndex: number): void {
  const cfg = ROUNDS[clamp(roundIndex, 0, ROUNDS.length - 1)];
  const sign = Math.random() < 0.5 ? -1 : 1;
  const mag = cfg.windMin + Math.random() * (cfg.windMax - cfg.windMin);
  state.baseWind = roundIndex === 0 ? sign * mag * 0.7 : sign * mag;
  state.currentWind = state.baseWind;
  state.windPhase = Math.random() * Math.PI * 2;

  state.targets = [];
  state.props = [];
  state.arrows = [];
  state.particles = [];
  state.koiParticles = [];
  state.trailTick = 0;
  state.trailAccum = 0;
  state.vfx = [];
  state.popups = [];
  state.motes = createAmbientMotes(cfg.skyTheme);
  state.arrowsLeft = ARROWS_PER_ROUND;
  state.roundScore = 0;
  state.roundEndDelay = 0;
  state.balloonWaveCleared = false;
  state.lastCallout = `第 ${cfg.number} 轮 · ${cfg.name}`;

  const nextId = () => ++state.nextId;

  if (roundIndex === 0) {
    // Round 1: Cozy large static straw target
    state.targets.push({
      id: nextId(),
      baseX: 500,
      baseY: 274,
      x: 500,
      y: 274,
      radius: 44,
      motion: 'static',
      ampX: 0,
      ampY: 0,
      speed: 0,
      phase: 0,
      scoreMult: 1,
      isRoyalGold: false,
      hitFlash: 0,
      label: '稻草标靶',
    });
  } else if (roundIndex === 1) {
    // Round 2: Gently bobbing target + floating bonus apple
    state.targets.push({
      id: nextId(),
      baseX: 534,
      baseY: 242,
      x: 534,
      y: 242,
      radius: 38,
      motion: 'bobY',
      ampX: 0,
      ampY: 74,
      speed: 1.55,
      phase: 0.4,
      scoreMult: 1.1,
      isRoyalGold: false,
      hitFlash: 0,
      label: '升降标靶',
    });
    state.props.push({
      id: nextId(),
      kind: 'apple',
      baseX: 392,
      baseY: 205,
      x: 392,
      y: 205,
      radius: 17,
      color: '#ef4444',
      accent: '#fca5a5',
      bobAmpX: 12,
      bobAmpY: 36,
      bobSpeed: 1.9,
      phase: 1.1,
      points: 85,
      instantCoins: 2,
      alive: true,
      respawnTimer: 0,
      hitCooldown: 0,
    });
  } else if (roundIndex === 2) {
    // Round 3: Carnival balloon clusters + Golden Honey Jar (+5 coins!)
    const balloonColors: ReadonlyArray<[string, string]> = [
      ['#f43f5e', '#fda4af'],
      ['#38bdf8', '#bae6fd'],
      ['#a855f7', '#e9d5ff'],
      ['#22c55e', '#bbf7d0'],
      ['#f97316', '#fed7aa'],
    ];
    const positions: ReadonlyArray<[number, number, number]> = [
      [348, 224, 18],
      [396, 152, 17],
      [414, 268, 19],
      [464, 192, 18],
      [496, 128, 16],
      [524, 286, 19],
      [564, 174, 17],
      [598, 242, 18],
      [618, 138, 16],
    ];
    positions.forEach(([bx, by, br], idx) => {
      const [col, acc] = balloonColors[idx % balloonColors.length];
      state.props.push({
        id: nextId(),
        kind: 'balloon',
        baseX: bx,
        baseY: by,
        x: bx,
        y: by,
        radius: br,
        color: col,
        accent: acc,
        bobAmpX: 10 + (idx % 3) * 6,
        bobAmpY: 22 + (idx % 4) * 7,
        bobSpeed: 1.3 + (idx % 4) * 0.35,
        phase: idx * 0.9,
        points: 65,
        instantCoins: 0,
        alive: true,
        respawnTimer: 0,
        hitCooldown: 0,
      });
    });

    // Golden Honey Jar suspended in the carnival sky (+5 coins instant!)
    state.props.push({
      id: nextId(),
      kind: 'honeyJar',
      baseX: 492,
      baseY: 214,
      x: 492,
      y: 214,
      radius: 20,
      color: '#f59e0b',
      accent: '#fef08a',
      bobAmpX: 52,
      bobAmpY: 36,
      bobSpeed: 1.65,
      phase: 0.3,
      points: 130,
      instantCoins: 5,
      alive: true,
      respawnTimer: 0,
      hitCooldown: 0,
    });
  } else if (roundIndex === 3) {
    // Round 4: Strong wind + 2 fast moving targets at staggered depths
    state.targets.push({
      id: nextId(),
      baseX: 432,
      baseY: 242,
      x: 432,
      y: 242,
      radius: 32,
      motion: 'fastRail',
      ampX: 0,
      ampY: 82,
      speed: 2.35,
      phase: 0,
      scoreMult: 1.15,
      isRoyalGold: false,
      hitFlash: 0,
      label: '近轨快靶',
    });
    state.targets.push({
      id: nextId(),
      baseX: 586,
      baseY: 226,
      x: 586,
      y: 226,
      radius: 34,
      motion: 'fastRail',
      ampX: 0,
      ampY: 94,
      speed: 2.05,
      phase: Math.PI,
      scoreMult: 1.35,
      isRoyalGold: false,
      hitFlash: 0,
      label: '远轨高分靶 ×1.35',
    });
  } else {
    // Round 5: Starlit Figure-8 Royal Gold Target + Bonus Crown Ring
    state.targets.push({
      id: nextId(),
      baseX: 526,
      baseY: 232,
      x: 526,
      y: 232,
      radius: 34,
      motion: 'figure8',
      ampX: 74,
      ampY: 74,
      speed: 1.85,
      phase: 0,
      scoreMult: 1.5,
      isRoyalGold: true,
      hitFlash: 0,
      label: '星穹王靶 ×1.5',
    });
    state.props.push({
      id: nextId(),
      kind: 'crownRing',
      baseX: 368,
      baseY: 212,
      x: 368,
      y: 212,
      radius: 23,
      color: '#fbbf24',
      accent: '#fef9c3',
      bobAmpX: 20,
      bobAmpY: 56,
      bobSpeed: 1.75,
      phase: 1.2,
      points: 140,
      instantCoins: 3,
      alive: true,
      respawnTimer: 0,
      hitCooldown: 0,
    });
  }
}

function createInitialEngine(): EngineState {
  const st: EngineState = {
    phase: 'ready',
    phaseEnteredAt: 0,
    roundIndex: 0,
    arrowsLeft: ARROWS_PER_ROUND,
    score: 0,
    roundScore: 0,
    bullseyes: 0,
    totalHits: 0,
    totalShots: 0,
    streak: 0,
    bestStreak: 0,
    instantCoins: 0,
    matchCoins: 0,
    previousBest: 0,
    isNewBestScore: false,
    storageFailed: false,

    aimAngle: -0.36,
    isCharging: false,
    drawPower: 0,
    chargeDir: 1,
    shotCooldown: 0,
    roundEndDelay: 0,

    baseWind: 8,
    currentWind: 8,
    windPhase: 0,
    elapsed: 0,
    shakeTimer: 0,
    shakeIntensity: 0,

    nextId: 1,
    targets: [],
    props: [],
    arrows: [],
    particles: [],
    koiParticles: [],
    trailTick: 0,
    trailAccum: 0,
    vfx: [],
    popups: [],
    motes: createAmbientMotes('morning'),
    balloonWaveCleared: false,
    lastCallout:
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches))
        ? '按住画面拖动瞄准蓄力，松手即射！'
        : '长按左键或空格蓄力拉弓，松开即射！',
  };
  spawnRoundEntities(st, 0);
  return st;
}

// ---------------------------------------------------------------------------
// Pixel Canvas Rendering Helpers (Pure crisp pixel blocks)
// ---------------------------------------------------------------------------

function drawPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  step = 2
): void {
  const scx = Math.round(cx / step) * step;
  const scy = Math.round(cy / step) * step;
  const rc = Math.max(0, Math.round(r / step));
  ctx.fillStyle = color;
  if (rc === 0) {
    ctx.fillRect(scx, scy, step, step);
    return;
  }
  const rSq = (rc + 0.3) * (rc + 0.3);
  for (let ry = -rc; ry <= rc; ry++) {
    const rem = rSq - ry * ry;
    if (rem < 0) continue;
    const span = Math.floor(Math.sqrt(rem));
    ctx.fillRect(scx - span * step, scy + ry * step, (span * 2 + 1) * step, step);
  }
}

function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string,
  step = 2
): void {
  const scx = Math.round(cx / step) * step;
  const scy = Math.round(cy / step) * step;
  const oc = Math.max(1, Math.round(outerR / step));
  const ic = Math.max(0, Math.round(innerR / step));
  const oSq = (oc + 0.3) * (oc + 0.3);
  const iSq = (ic + 0.3) * (ic + 0.3);
  ctx.fillStyle = color;
  for (let ry = -oc; ry <= oc; ry++) {
    const oRem = oSq - ry * ry;
    if (oRem < 0) continue;
    const oSpan = Math.floor(Math.sqrt(oRem));
    const iRem = iSq - ry * ry;
    if (iRem < 0) {
      ctx.fillRect(scx - oSpan * step, scy + ry * step, (oSpan * 2 + 1) * step, step);
    } else {
      const iSpan = Math.floor(Math.sqrt(iRem));
      const seg = oSpan - iSpan;
      if (seg > 0) {
        ctx.fillRect(scx - oSpan * step, scy + ry * step, seg * step, step);
        ctx.fillRect(scx + (iSpan + 1) * step, scy + ry * step, seg * step, step);
      }
    }
  }
}

function drawSteppedLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2));
  ctx.fillStyle = color;
  const half = Math.floor(thickness / 2);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round((x0 + (dx * i) / steps) / 2) * 2;
    const y = Math.round((y0 + (dy * i) / steps) / 2) * 2;
    ctx.fillRect(x - half, y - half, thickness, thickness);
  }
}

function drawSkyAndScenery(
  ctx: CanvasRenderingContext2D,
  theme: RoundConfig['skyTheme'],
  wind: number,
  elapsed: number
): void {
  // 1. Stepped pixel sky bands (no blur, ultra crisp Stardew look)
  const skyBands: Record<RoundConfig['skyTheme'], readonly string[]> = {
    morning: ['#38bdf8', '#60a5fa', '#7dd3fc', '#bae6fd', '#e0f2fe', '#fef3c7'],
    breeze: ['#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc', '#bae6fd', '#ecfeff'],
    carnival: ['#4c1d95', '#7e22ce', '#db2777', '#f97316', '#fb923c', '#fde68a'],
    dusk: ['#1e1b4b', '#312e81', '#4c1d95', '#7c3aed', '#c084fc', '#fb923c'],
    starlit: ['#070b1e', '#0f172a', '#1e1b4b', '#312e81', '#1e293b', '#172554'],
  };
  const bands = skyBands[theme];
  const bandH = Math.ceil((GROUND_Y - 30) / bands.length);
  for (let i = 0; i < bands.length; i++) {
    rect(ctx, 0, i * bandH, CANVAS_W, bandH + 2, bands[i]);
  }

  // 2. Celestial bodies & atmospheric details
  if (theme === 'morning' || theme === 'breeze') {
    // Sun with crisp pixel rays
    drawPixelCircle(ctx, 594, 68, 22, 'rgba(254, 240, 138, 0.25)', 4);
    drawPixelCircle(ctx, 594, 68, 14, '#fde047', 2);
    drawPixelCircle(ctx, 590, 64, 6, '#fef9c3', 2);
  } else if (theme === 'carnival') {
    // Low setting golden sun
    drawPixelCircle(ctx, 340, 220, 44, 'rgba(253, 224, 71, 0.22)', 4);
    drawPixelCircle(ctx, 340, 220, 26, '#fde047', 2);
  } else if (theme === 'starlit' || theme === 'dusk') {
    // Twinkling pixel stars
    const starCount = theme === 'starlit' ? 46 : 22;
    for (let i = 0; i < starCount; i++) {
      const sx = ((i * 97 + 31) % (CANVAS_W - 20)) + 10;
      const sy = ((i * 53 + 19) % 210) + 12;
      const twinkle = Math.sin(elapsed * 3.1 + i * 1.7) > 0.25;
      const col = i % 5 === 0 ? '#fde047' : i % 3 === 0 ? '#bae6fd' : '#ffffff';
      rect(ctx, sx, sy, 2, 2, col);
      if (twinkle && i % 4 === 0) {
        rect(ctx, sx - 2, sy, 6, 2, 'rgba(255,255,255,0.45)');
        rect(ctx, sx, sy - 2, 2, 6, 'rgba(255,255,255,0.45)');
      }
    }
    if (theme === 'starlit') {
      // Subtle pixel aurora ribbons
      for (let x = 0; x < CANVAS_W; x += 12) {
        const wave = Math.sin(elapsed * 0.9 + x * 0.018) * 14;
        rect(ctx, x, 64 + wave, 10, 12, 'rgba(56, 189, 248, 0.12)');
        rect(ctx, x, 74 + wave, 10, 10, 'rgba(192, 132, 252, 0.12)');
      }
      // Crescent moon
      drawPixelCircle(ctx, 598, 66, 16, '#fef08a', 2);
      drawPixelCircle(ctx, 606, 60, 13, '#0f172a', 2);
    }
  }

  // 3. Drifting pixel clouds (day / breeze / carnival)
  if (theme !== 'starlit') {
    const cloudDrift = ((elapsed * (10 + wind * 0.22)) % (CANVAS_W + 140) + (CANVAS_W + 140)) % (CANVAS_W + 140);
    const cloudCol =
      theme === 'carnival'
        ? '#fed7aa'
        : theme === 'dusk'
          ? '#a78bfa'
          : '#ffffff';
    const cloudShade =
      theme === 'carnival'
        ? '#fb923c'
        : theme === 'dusk'
          ? '#6d28d9'
          : '#dbeafe';

    const clouds = [
      { ox: 40, y: 58, w: 68 },
      { ox: 260, y: 84, w: 56 },
      { ox: 490, y: 50, w: 76 },
    ];
    for (const cl of clouds) {
      const cx = ((cl.ox + cloudDrift) % (CANVAS_W + 140)) - 70;
      rect(ctx, cx, cl.y + 8, cl.w, 12, cloudShade);
      rect(ctx, cx + 4, cl.y + 2, cl.w - 8, 12, cloudCol);
      rect(ctx, cx + 14, cl.y - 6, cl.w - 28, 10, cloudCol);
    }
  }

  // 4. Distant pine mountains
  const mountainFar =
    theme === 'starlit'
      ? '#1e1b4b'
      : theme === 'dusk'
        ? '#3b0764'
        : theme === 'carnival'
          ? '#7c2d12'
          : '#3b82f6';
  const mountainNear =
    theme === 'starlit'
      ? '#14532d'
      : theme === 'dusk'
        ? '#1e3a5f'
        : theme === 'carnival'
          ? '#4d7c0f'
          : '#16a34a';

  for (let x = 0; x < CANVAS_W; x += 8) {
    const hFar = 58 + Math.round(Math.sin(x * 0.011 + 1.2) * 26 + Math.cos(x * 0.023) * 14);
    rect(ctx, x, GROUND_Y - hFar - 32, 8, hFar + 34, mountainFar);
  }
  for (let x = 0; x < CANVAS_W; x += 8) {
    const hNear = 36 + Math.round(Math.sin(x * 0.014 + 3.1) * 18 + Math.cos(x * 0.03) * 8);
    rect(ctx, x, GROUND_Y - hNear, 8, hNear + 4, mountainNear);
  }

  // 5. Pixel pine silhouettes along the mid hill
  const pineCol = theme === 'starlit' ? '#052e16' : theme === 'dusk' ? '#0f172a' : '#15803d';
  const pineHi = theme === 'starlit' ? '#166534' : theme === 'dusk' ? '#1e293b' : '#22c55e';
  const pineXs = [148, 224, 308, 412, 548, 636];
  for (let i = 0; i < pineXs.length; i++) {
    const px0 = pineXs[i];
    const py0 = GROUND_Y - 14 - (i % 2) * 6;
    rect(ctx, px0 + 4, py0, 4, 14, '#5c3317');
    rect(ctx, px0 - 6, py0 - 8, 24, 10, pineCol);
    rect(ctx, px0 - 4, py0 - 16, 20, 10, pineCol);
    rect(ctx, px0, py0 - 24, 12, 10, pineHi);
    rect(ctx, px0 + 4, py0 - 28, 4, 6, pineHi);
  }

  // 6. Round 3 Carnival Bunting Pennants OR Round 5 Starlit Lanterns
  if (theme === 'carnival') {
    const flagColors = ['#f43f5e', '#facc15', '#38bdf8', '#4ade80', '#c084fc'];
    const pLeft = 186;
    const pRight = 650;
    rect(ctx, pLeft - 2, 108, 6, GROUND_Y - 108, '#78350f');
    rect(ctx, pRight - 2, 108, 6, GROUND_Y - 108, '#78350f');
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const fx = pLeft + (pRight - pLeft) * t;
      const sag = Math.sin(t * Math.PI) * 28;
      const fy = 114 + sag;
      rect(ctx, fx, fy, 12, 2, '#fef08a');
      if (i < 18) {
        const sway = Math.sin(elapsed * 4 + i + wind * 0.02) * 2;
        const fc = flagColors[i % flagColors.length];
        rect(ctx, fx + 2 + sway, fy + 2, 12, 6, fc);
        rect(ctx, fx + 4 + sway, fy + 8, 8, 4, fc);
        rect(ctx, fx + 6 + sway, fy + 12, 4, 4, fc);
      }
    }
  } else if (theme === 'starlit') {
    const lanternXs = [210, 356, 510, 646];
    for (const lx of lanternXs) {
      rect(ctx, lx, GROUND_Y - 58, 4, 58, '#451a03');
      rect(ctx, lx - 4, GROUND_Y - 60, 12, 4, '#78350f');
      // Crisp stepped lantern glow halo (pure pixel alpha rects)
      rect(ctx, lx - 14, GROUND_Y - 72, 32, 26, 'rgba(253, 224, 71, 0.14)');
      rect(ctx, lx - 8, GROUND_Y - 66, 20, 16, 'rgba(253, 224, 71, 0.28)');
      bevelRect(ctx, lx - 4, GROUND_Y - 64, 12, 12, '#facc15', '#451a03');
      rect(ctx, lx, GROUND_Y - 60, 4, 4, '#ffffff');
    }
  }

  // 7. Wooden range picket fence across the meadow
  const fenceBase = theme === 'starlit' ? '#57361e' : '#92400e';
  const fenceHi = theme === 'starlit' ? '#784a2a' : '#b45309';
  rect(ctx, 134, GROUND_Y - 18, CANVAS_W - 140, 4, fenceBase);
  rect(ctx, 134, GROUND_Y - 10, CANVAS_W - 140, 4, fenceBase);
  for (let x = 148; x < CANVAS_W; x += 36) {
    rect(ctx, x, GROUND_Y - 26, 6, 28, fenceBase);
    rect(ctx, x + 1, GROUND_Y - 25, 2, 24, fenceHi);
  }

  // 8. Lush Stardew Meadow Ground & Earth Layers
  const grassTop =
    theme === 'starlit'
      ? '#166534'
      : theme === 'dusk'
        ? '#15803d'
        : '#4ade80';
  const grassMid =
    theme === 'starlit'
      ? '#14532d'
      : theme === 'dusk'
        ? '#166534'
        : '#22c55e';
  const dirtCol = theme === 'starlit' ? '#3b2214' : '#78350f';
  const dirtDeep = theme === 'starlit' ? '#23140e' : '#451a03';

  rect(ctx, 0, GROUND_Y, CANVAS_W, 10, grassTop);
  rect(ctx, 0, GROUND_Y + 10, CANVAS_W, 10, grassMid);
  rect(ctx, 0, GROUND_Y + 20, CANVAS_W, 16, dirtCol);
  rect(ctx, 0, GROUND_Y + 36, CANVAS_W, CANVAS_H - GROUND_Y - 36, dirtDeep);

  // Wind-swaying pixel grass tufts + wildflowers
  const swayDir = clamp(wind / 55, -1.6, 1.6);
  const flowerCols = ['#f43f5e', '#facc15', '#f8fafc', '#c084fc'];
  for (let x = 140; x < CANVAS_W - 10; x += 18) {
    const lean = Math.round(Math.sin(elapsed * 4.5 + x * 0.13) * 2 + swayDir * 3);
    rect(ctx, x, GROUND_Y - 4, 2, 4, grassTop);
    rect(ctx, x + lean, GROUND_Y - 8, 2, 4, grassTop);
    if (x % 54 === 32) {
      rect(ctx, x + 6, GROUND_Y - 6, 4, 4, flowerCols[(x / 18) % flowerCols.length | 0]);
      rect(ctx, x + 7, GROUND_Y - 5, 2, 2, '#fef08a');
    }
  }

  // 9. Range distance markers (25m / 50m / 75m)
  const markers: ReadonlyArray<[number, string]> = [
    [290, '25m'],
    [440, '50m'],
    [590, '75m'],
  ];
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  for (const [mx, label] of markers) {
    rect(ctx, mx - 1, GROUND_Y + 2, 2, 12, '#fef3c7');
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText(label, mx, GROUND_Y + 28);
  }
}

function drawWindSock(
  ctx: CanvasRenderingContext2D,
  wind: number,
  elapsed: number
): void {
  const poleX = 166;
  const poleTopY = 76;
  const poleBaseY = GROUND_Y;

  // Wooden pole with golden finial
  rect(ctx, poleX - 2, poleTopY, 5, poleBaseY - poleTopY, '#5c3317');
  rect(ctx, poleX - 1, poleTopY, 2, poleBaseY - poleTopY, '#92400e');
  bevelRect(ctx, poleX - 4, poleTopY - 6, 9, 7, '#facc15', '#451a03');

  // Windsock direction & lift based on wind magnitude
  const absWind = Math.abs(wind);
  const dir = wind >= 0 ? 1 : -1;
  const strength01 = clamp(absWind / 95, 0.08, 1);
  const segCount = 5;
  const segLen = 8;

  // Pole ring bracket
  rect(ctx, poleX + (dir > 0 ? 3 : -6), poleTopY + 5, 4, 2, '#cbd5e1');

  let sx = poleX + dir * 6;
  let sy = poleTopY + 6;
  for (let i = 0; i < segCount; i++) {
    const flutter =
      Math.sin(elapsed * (6 + strength01 * 12) - i * 0.9) * (1.2 + strength01 * 3.2);
    const droop = (1 - strength01) * 6.5;
    const nx = sx + dir * segLen * (0.45 + strength01 * 0.55);
    const ny = sy + droop + flutter;
    const h = Math.max(4, 12 - i * 1.6);
    const isRed = i % 2 === 0;
    const minX = Math.min(sx, nx);
    const w = Math.max(5, Math.abs(nx - sx) + 2);
    // Crisp dark outline + striped cloth
    rect(ctx, minX - 1, Math.min(sy, ny) - 1, w + 2, h + 2, '#23140e');
    rect(ctx, minX, Math.min(sy, ny), w, h, isRed ? '#ef4444' : '#f8fafc');
    rect(ctx, minX, Math.min(sy, ny), w, 2, isRed ? '#fca5a5' : '#ffffff');
    sx = nx;
    sy = ny;
  }

  // Crisp wind readout pill right above pole
  const info = getWindLabel(wind);
  const pillW = 88;
  const pillX = poleX - pillW / 2 + 12;
  const pillY = poleTopY - 28;
  bevelRect(ctx, pillX, pillY, pillW, 18, '#0f172a', '#475569');
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = info.color;
  ctx.fillText(`${info.shortTag} ${info.strength} ${wind > 4 ? '→' : wind < -4 ? '←' : '·'}`, pillX + pillW / 2, pillY + 12);
}

function drawArcherPlatformAndBow(
  ctx: CanvasRenderingContext2D,
  character: CharacterConfig,
  aimAngle: number,
  drawPower: number,
  isCharging: boolean,
  arrowsLeft: number,
  nowMs: number
): void {
  // 1. Sturdy wooden archery deck platform on the left
  bevelRect(ctx, 18, PLATFORM_TOP_Y, 114, 12, '#b45309', '#23140e');
  rect(ctx, 20, PLATFORM_TOP_Y + 3, 110, 2, '#f59e0b');
  // Support stilts
  bevelRect(ctx, 28, PLATFORM_TOP_Y + 12, 12, GROUND_Y - PLATFORM_TOP_Y - 8, '#78350f', '#23140e');
  bevelRect(ctx, 108, PLATFORM_TOP_Y + 12, 12, GROUND_Y - PLATFORM_TOP_Y - 8, '#78350f', '#23140e');
  // Cross brace
  drawSteppedLine(ctx, 38, PLATFORM_TOP_Y + 18, 110, GROUND_Y - 4, 4, '#5c3317');

  // 2. Pixel Quiver with remaining feathered arrows!
  const qx = 34;
  const qy = PLATFORM_TOP_Y - 22;
  bevelRect(ctx, qx, qy, 16, 22, '#92400e', '#23140e');
  rect(ctx, qx + 2, qy + 2, 12, 4, '#f59e0b');
  for (let i = 0; i < arrowsLeft; i++) {
    const ax = qx + 2 + i * 2;
    rect(ctx, ax, qy - 10, 2, 11, '#fde68a');
    rect(ctx, ax - 1, qy - 12, 4, 3, i % 2 === 0 ? '#f43f5e' : '#38bdf8');
  }

  // 3. Player's Customized Pixel Furry Archer!
  drawWorldCharacter(ctx, ARCHER_X, ARCHER_FEET_Y, character, 'right', false, nowMs);

  // 4. Animated Drawn Pixel Recurve Bow
  const cos = Math.cos(aimAngle);
  const sin = Math.sin(aimAngle);
  const perpX = -sin;
  const perpY = cos;

  const pullBack = isCharging ? 4 + drawPower * 14 : 3;
  const flexBack = isCharging ? drawPower * 5 : 0;

  const gripX = BOW_X + cos * 6;
  const gripY = BOW_Y + sin * 6;
  const limbSpan = 19;
  const tipBack = 6 + flexBack;

  const topTipX = gripX - cos * tipBack + perpX * limbSpan;
  const topTipY = gripY - sin * tipBack + perpY * limbSpan;
  const botTipX = gripX - cos * tipBack - perpX * limbSpan;
  const botTipY = gripY - sin * tipBack - perpY * limbSpan;

  const midTopX = gripX - cos * (tipBack * 0.25) + perpX * (limbSpan * 0.62);
  const midTopY = gripY - sin * (tipBack * 0.25) + perpY * (limbSpan * 0.62);
  const midBotX = gripX - cos * (tipBack * 0.25) - perpX * (limbSpan * 0.62);
  const midBotY = gripY - sin * (tipBack * 0.25) - perpY * (limbSpan * 0.62);

  const nockX = gripX - cos * (4 + pullBack);
  const nockY = gripY - sin * (4 + pullBack);

  // Bowstring
  drawSteppedLine(ctx, topTipX, topTipY, nockX, nockY, 2, '#f8fafc');
  drawSteppedLine(ctx, botTipX, botTipY, nockX, nockY, 2, '#f8fafc');

  // Bow limbs (dark outline + golden wood + bright highlight)
  drawSteppedLine(ctx, gripX, gripY, midTopX, midTopY, 5, '#23140e');
  drawSteppedLine(ctx, midTopX, midTopY, topTipX, topTipY, 5, '#23140e');
  drawSteppedLine(ctx, gripX, gripY, midBotX, midBotY, 5, '#23140e');
  drawSteppedLine(ctx, midBotX, midBotY, botTipX, botTipY, 5, '#23140e');

  drawSteppedLine(ctx, gripX, gripY, midTopX, midTopY, 3, '#d97706');
  drawSteppedLine(ctx, midTopX, midTopY, topTipX, topTipY, 3, '#f59e0b');
  drawSteppedLine(ctx, gripX, gripY, midBotX, midBotY, 3, '#d97706');
  drawSteppedLine(ctx, midBotX, midBotY, botTipX, botTipY, 3, '#f59e0b');

  // Golden bow tip caps
  rect(ctx, topTipX - 2, topTipY - 2, 4, 4, '#fef08a');
  rect(ctx, botTipX - 2, botTipY - 2, 4, 4, '#fef08a');

  // Nocked feathered arrow (visible whenever player has arrows left)
  if (arrowsLeft > 0) {
    const arrowLen = 28;
    const tipX = nockX + cos * arrowLen;
    const tipY = nockY + sin * arrowLen;
    drawSteppedLine(ctx, nockX, nockY, tipX, tipY, 4, '#23140e');
    drawSteppedLine(ctx, nockX, nockY, tipX, tipY, 2, '#fde68a');
    // Feathers
    rect(ctx, nockX - 2 + perpX * 3, nockY - 2 + perpY * 3, 4, 4, '#f43f5e');
    rect(ctx, nockX - 2 - perpX * 3, nockY - 2 - perpY * 3, 4, 4, '#fb7185');
    // Arrowhead (glints golden at >= 80% full draw!)
    const headCol = drawPower >= 0.8 ? '#fde047' : '#e2e8f0';
    rect(ctx, tipX - 3, tipY - 3, 6, 6, '#0f172a');
    rect(ctx, tipX - 2, tipY - 2, 4, 4, headCol);
  }

  // 5. Power Charge Arc Gauge around bow when charging
  if (isCharging) {
    const gaugeR = 36;
    const startA = -Math.PI * 0.55;
    const sweep = Math.PI * 0.9;
    const totalDots = 14;
    const litDots = Math.round(drawPower * totalDots);
    for (let i = 0; i <= totalDots; i++) {
      const u = i / totalDots;
      const a = startA + sweep * u;
      const gx = BOW_X - 6 + Math.cos(a) * gaugeR;
      const gy = BOW_Y + Math.sin(a) * gaugeR;
      const lit = i <= litDots;
      const col = !lit
        ? 'rgba(15, 23, 42, 0.55)'
        : u < 0.45
          ? '#4ade80'
          : u < 0.8
            ? '#facc15'
            : '#f97316';
      rect(ctx, gx - 2, gy - 2, 5, 5, '#0f172a');
      rect(ctx, gx - 1, gy - 1, 3, 3, col);
    }

    // Compact numeric power percentage
    const pct = Math.round(drawPower * 100);
    bevelRect(ctx, BOW_X - 28, BOW_Y - 52, 46, 16, '#0f172a', '#f59e0b');
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = pct >= 80 ? '#fde047' : '#ffffff';
    ctx.fillText(`${pct}%`, BOW_X - 5, BOW_Y - 41);
  }
}

function drawTrajectoryPreview(
  ctx: CanvasRenderingContext2D,
  aimAngle: number,
  drawPower: number,
  isCharging: boolean,
  wind: number,
  arrowsLeft: number
): void {
  if (arrowsLeft <= 0) return;

  const previewPower = isCharging ? Math.max(0.14, drawPower) : 0.48;
  const speed = MIN_LAUNCH_SPEED + (MAX_LAUNCH_SPEED - MIN_LAUNCH_SPEED) * previewPower;
  let x = BOW_X + Math.cos(aimAngle) * 20;
  let y = BOW_Y + Math.sin(aimAngle) * 20;
  let vx = Math.cos(aimAngle) * speed;
  let vy = Math.sin(aimAngle) * speed;

  // Show only the first ~35% of the arc (14 dots while charging, 7 faint aim dots while idle)
  const dotCount = isCharging ? 15 : 7;
  const dt = 0.026;
  for (let i = 1; i <= dotCount; i++) {
    // Wind partially previewed (subtle hint, player reads full wind from windsock!)
    vx += wind * 0.45 * dt;
    vy += GRAVITY * dt;
    x += vx * dt;
    y += vy * dt;
    if (x > CANVAS_W - 10 || y > GROUND_Y) break;

    const fade = 1 - i / (dotCount + 2);
    const alpha = isCharging ? 0.25 + fade * 0.65 : 0.14 + fade * 0.28;
    const size = isCharging && i <= 5 ? 4 : 3;
    ctx.fillStyle = `rgba(15, 23, 42, ${alpha * 0.7})`;
    ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, size + 2, size + 2);
    ctx.fillStyle = isCharging
      ? drawPower >= 0.8
        ? `rgba(253, 224, 71, ${alpha})`
        : `rgba(255, 255, 255, ${alpha})`
      : `rgba(226, 232, 240, ${alpha})`;
    ctx.fillRect(Math.round(x), Math.round(y), size, size);
  }
}

function drawStrawTarget(
  ctx: CanvasRenderingContext2D,
  t: StrawTarget,
  elapsed: number
): void {
  const cx = Math.round(t.x);
  const cy = Math.round(t.y);
  const r = t.radius;

  // Support stand / sliding rail behind target
  if (t.motion === 'static') {
    // Cozy wooden easel legs planted on ground
    drawSteppedLine(ctx, cx - 10, cy + r - 4, cx - 22, GROUND_Y + 4, 6, '#5c3317');
    drawSteppedLine(ctx, cx + 10, cy + r - 4, cx + 22, GROUND_Y + 4, 6, '#5c3317');
    drawSteppedLine(ctx, cx, cy + r - 2, cx, GROUND_Y + 4, 6, '#78350f');
  } else if (t.motion === 'bobY' || t.motion === 'fastRail') {
    // Vertical timber track rail
    const topY = Math.max(72, Math.round(t.baseY - t.ampY - 12));
    const botY = GROUND_Y + 2;
    rect(ctx, cx - 4, topY, 8, botY - topY, '#3b2214');
    rect(ctx, cx - 2, topY + 2, 4, botY - topY - 4, '#78350f');
    bevelRect(ctx, cx - 8, topY - 4, 16, 8, '#f59e0b', '#23140e');
  } else if (t.motion === 'figure8') {
    // Faint starlit figure-8 orbit guide dots
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const gx = t.baseX + Math.sin(a) * t.ampX;
      const gy = t.baseY + Math.sin(a * 2) * (t.ampY * 0.55);
      rect(ctx, gx - 1, gy - 1, 2, 2, 'rgba(253, 224, 71, 0.25)');
    }
  }

  // Straw target 3D wooden rim depth on right side
  drawPixelCircle(ctx, cx + 5, cy + 2, r + 2, '#23140e', 2);
  drawPixelCircle(ctx, cx + 4, cy + 1, r, t.isRoyalGold ? '#b45309' : '#92400e', 2);

  // Main face dark pixel outline
  drawPixelCircle(ctx, cx, cy, r + 2, '#23140e', 2);

  if (t.hitFlash > 0) {
    drawPixelCircle(ctx, cx, cy, r, '#ffffff', 2);
  } else if (t.isRoyalGold) {
    // Royal Starlight Gold Target (Round 5)
    drawPixelCircle(ctx, cx, cy, r, '#eab308', 2);
    drawPixelCircle(ctx, cx, cy, r * 0.84, '#312e81', 2);
    drawPixelCircle(ctx, cx, cy, r * 0.62, '#c084fc', 2);
    drawPixelCircle(ctx, cx, cy, r * 0.42, '#f59e0b', 2);
    drawPixelCircle(ctx, cx, cy, r * 0.28, '#fef08a', 2);
    rect(ctx, cx - 2, cy - 2, 4, 4, '#ffffff');

    // Tiny pixel crown mounted on top of Royal Target!
    const crY = cy - r - 11;
    rect(ctx, cx - 12, crY + 4, 24, 7, '#23140e');
    rect(ctx, cx - 10, crY + 5, 20, 5, '#eab308');
    rect(ctx, cx - 10, crY + 1, 4, 5, '#fde047');
    rect(ctx, cx - 2, crY - 2, 4, 8, '#fde047');
    rect(ctx, cx + 6, crY + 1, 4, 5, '#fde047');
    rect(ctx, cx - 2, crY + 6, 4, 3, '#f43f5e');
  } else {
    // Classic Stardew Straw Bullseye Target (5-ring / 8-ring / 10-ring)
    drawPixelCircle(ctx, cx, cy, r, '#fef3c7', 2); // Outer straw-cream (5环)
    drawPixelCircle(ctx, cx, cy, r * 0.82, '#38bdf8', 2); // Sky ring
    drawPixelCircle(ctx, cx, cy, r * 0.62, '#ef4444', 2); // Inner red (8环)
    drawPixelCircle(ctx, cx, cy, r * 0.28, '#facc15', 2); // Golden bullseye (10环!)
    rect(ctx, cx - 2, cy - 2, 4, 4, '#ffffff');
  }

  // Subtle glint on royal gold target
  if (t.isRoyalGold) {
    const shimmer = Math.sin(elapsed * 6) > 0.3;
    if (shimmer) {
      rect(ctx, cx - r * 0.5, cy - r * 0.5, 4, 4, '#ffffff');
    }
  }
}

function drawBonusProp(
  ctx: CanvasRenderingContext2D,
  p: BonusProp,
  elapsed: number
): void {
  if (!p.alive) return;
  const cx = Math.round(p.x);
  const cy = Math.round(p.y);

  if (p.kind === 'apple') {
    // Floating red pixel apple tied to a tiny leaf-parachute ribbon
    drawSteppedLine(ctx, cx, cy - 12, cx, cy - 26, 2, '#fef08a');
    rect(ctx, cx - 8, cy - 28, 16, 4, '#4ade80');
    drawPixelCircle(ctx, cx, cy, 13, '#23140e', 2);
    drawPixelCircle(ctx, cx, cy, 11, '#ef4444', 2);
    drawPixelCircle(ctx, cx - 3, cy - 3, 4, '#fca5a5', 2);
    rect(ctx, cx - 1, cy - 13, 3, 5, '#78350f');
    rect(ctx, cx + 2, cy - 13, 6, 3, '#22c55e');
    // Mini tag
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('+85', cx, cy + 23);
  } else if (p.kind === 'balloon') {
    // Swaying string
    const sway = Math.sin(elapsed * 5 + p.phase) * 4;
    drawSteppedLine(ctx, cx, cy + p.radius + 2, cx + sway, cy + p.radius + 22, 2, '#e2e8f0');
    // Balloon body
    drawPixelCircle(ctx, cx, cy, p.radius + 2, '#23140e', 2);
    drawPixelCircle(ctx, cx, cy, p.radius, p.color, 2);
    drawPixelCircle(ctx, cx - p.radius * 0.32, cy - p.radius * 0.32, Math.max(3, p.radius * 0.28), p.accent, 2);
    px(ctx, cx - p.radius * 0.35, cy - p.radius * 0.35, '#ffffff');
    // Knot
    rect(ctx, cx - 3, cy + p.radius, 6, 4, shadeHex(p.color, -0.25));
  } else if (p.kind === 'honeyJar') {
    // Festive golden balloon lifting a plump pixel Honey Jar (+5 coins)
    drawSteppedLine(ctx, cx, cy - 12, cx, cy - 26, 2, '#fef08a');
    drawPixelCircle(ctx, cx, cy - 34, 10, '#23140e', 2);
    drawPixelCircle(ctx, cx, cy - 34, 8, '#facc15', 2);
    rect(ctx, cx - 4, cy - 38, 3, 3, '#ffffff');

    // Plump amber honey jar
    drawPixelCircle(ctx, cx, cy + 2, 15, '#23140e', 2);
    drawPixelCircle(ctx, cx, cy + 2, 13, '#f59e0b', 2);
    // Golden lid & dripping honey
    bevelRect(ctx, cx - 10, cy - 14, 20, 6, '#b45309', '#23140e');
    rect(ctx, cx - 9, cy - 8, 18, 4, '#fde047');
    rect(ctx, cx - 6, cy - 4, 4, 5, '#fde047');
    rect(ctx, cx + 3, cy - 4, 4, 7, '#fde047');
    rect(ctx, cx - 5, cy + 2, 4, 4, '#fef9c3');

    // Sparkling +5 coin badge
    const pulse = Math.sin(elapsed * 7) > 0;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = pulse ? '#ffffff' : '#fde047';
    ctx.fillText('★+5币', cx, cy + 27);
  } else if (p.kind === 'crownRing') {
    // Golden starlight bonus hoop with pixel crown on top!
    const pulse = Math.sin(elapsed * 6) * 2;
    drawPixelRing(ctx, cx, cy, p.radius + 2, p.radius - 5, '#23140e', 2);
    drawPixelRing(ctx, cx, cy, p.radius, p.radius - 4, '#f59e0b', 2);
    drawPixelRing(ctx, cx, cy, p.radius - 1, p.radius - 3, '#fef08a', 2);
    // Inner glowing star sparkle
    rect(ctx, cx - 4, cy - 1, 8, 2, 'rgba(254, 240, 138, 0.75)');
    rect(ctx, cx - 1, cy - 4, 2, 8, 'rgba(254, 240, 138, 0.75)');
    // Crown atop ring
    const ky = cy - p.radius - 10 + pulse * 0.4;
    rect(ctx, cx - 8, ky + 3, 16, 6, '#23140e');
    rect(ctx, cx - 7, ky + 4, 14, 4, '#facc15');
    rect(ctx, cx - 7, ky + 1, 3, 4, '#fef08a');
    rect(ctx, cx - 1, ky - 1, 3, 6, '#fef08a');
    rect(ctx, cx + 4, ky + 1, 3, 4, '#fef08a');
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.fillText('星光×1.5', cx, cy + p.radius + 13);
  }
}

function drawArrow(ctx: CanvasRenderingContext2D, arrow: ArrowEntity): void {
  if (arrow.state === 'gone') return;

  // Crisp pixel flight trail
  if (arrow.state === 'flying' && arrow.trail.length > 1) {
    for (let i = 0; i < arrow.trail.length; i++) {
      const pt = arrow.trail[i];
      const u = i / arrow.trail.length;
      const sz = arrow.starlightBoost ? 4 : 2;
      ctx.fillStyle = arrow.starlightBoost
        ? `rgba(253, 224, 71, ${u * 0.75})`
        : arrow.powerRatio >= 0.8
          ? `rgba(251, 191, 36, ${u * 0.55})`
          : `rgba(255, 255, 255, ${u * 0.45})`;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), sz, sz);
    }
  }

  const wobble =
    arrow.wobbleTimer > 0
      ? Math.sin(arrow.wobbleTimer * 48) * arrow.wobbleTimer * 0.22
      : 0;
  const ang = arrow.angle + wobble;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const perpX = -sin;
  const perpY = cos;

  const shaftLen = arrow.state === 'flying' ? 28 : 22;
  const tipX = arrow.x;
  const tipY = arrow.y;
  const tailX = tipX - cos * shaftLen;
  const tailY = tipY - sin * shaftLen;

  // Shaft with crisp dark outline
  drawSteppedLine(ctx, tailX, tailY, tipX, tipY, 4, '#23140e');
  drawSteppedLine(
    ctx,
    tailX,
    tailY,
    tipX,
    tipY,
    2,
    arrow.starlightBoost ? '#fef08a' : '#fde68a'
  );

  // Fletching feathers at tail
  const f1X = tailX + cos * 3;
  const f1Y = tailY + sin * 3;
  const featherCol = arrow.starlightBoost ? '#38bdf8' : '#f43f5e';
  const featherHi = arrow.starlightBoost ? '#e0f2fe' : '#fda4af';
  rect(ctx, f1X + perpX * 3 - 2, f1Y + perpY * 3 - 2, 4, 4, featherCol);
  rect(ctx, f1X - perpX * 3 - 2, f1Y - perpY * 3 - 2, 4, 4, featherHi);

  // Sharp pixel arrowhead (only visible when flying or sticking lightly)
  if (arrow.state === 'flying') {
    rect(ctx, tipX - 3, tipY - 3, 6, 6, '#0f172a');
    rect(
      ctx,
      tipX - 2,
      tipY - 2,
      4,
      4,
      arrow.starlightBoost ? '#fde047' : '#f8fafc'
    );
  }
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function FurryArcheryModal({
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
  const engineRef = useRef<EngineState>(createInitialEngine());
  const keysRef = useRef<{ up: Set<string>; down: Set<string>; space: boolean }>({
    up: new Set(),
    down: new Set(),
    space: false,
  });
  const sfxEnabledRef = useRef(true);

  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [best, setBest] = useState<ArcheryBestRecord>(() => loadBestRecord());
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    phase: 'ready',
    roundIndex: 0,
    arrowsLeft: ARROWS_PER_ROUND,
    score: 0,
    roundScore: 0,
    bullseyes: 0,
    totalHits: 0,
    totalShots: 0,
    streak: 0,
    bestStreak: 0,
    windValue: 8,
    drawPower: 0,
    isCharging: false,
    instantCoins: 0,
    matchCoins: 0,
    walletCoins: getTownHoneyCoins(),
    lastCallout:
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches))
        ? '按住画面拖动瞄准蓄力，松手即射！'
        : '长按左键或空格蓄力拉弓，松开即射！',
    medalTitle: '青铜新星',
    medalIcon: 'bow',
    medalColor: '#fb923c',
    isNewBestScore: false,
    storageFailed: false,
  }));

  const syncHudFromEngine = useCallback((st: EngineState) => {
    const medal = computeMedalAndCoins(st.score, st.bullseyes, st.totalHits);
    setHud({
      phase: st.phase,
      roundIndex: st.roundIndex,
      arrowsLeft: st.arrowsLeft,
      score: st.score,
      roundScore: st.roundScore,
      bullseyes: st.bullseyes,
      totalHits: st.totalHits,
      totalShots: st.totalShots,
      streak: st.streak,
      bestStreak: st.bestStreak,
      windValue: st.currentWind,
      drawPower: st.drawPower,
      isCharging: st.isCharging,
      instantCoins: st.instantCoins,
      matchCoins: st.matchCoins,
      walletCoins: getTownHoneyCoins(),
      lastCallout: st.lastCallout,
      medalTitle: medal.title,
      medalIcon: medal.icon,
      medalColor: medal.color,
      isNewBestScore: st.isNewBestScore,
      storageFailed: st.storageFailed,
    });
  }, []);

  const playSfx = useCallback((fn: () => void) => {
    if (sfxEnabledRef.current) fn();
  }, []);

  const pushVfx = useCallback(
    (
      st: EngineState,
      kind: PixelfxKind,
      x: number,
      y: number,
      colorOuter: string,
      colorCore: string,
      scale = 1.1,
      maxLife = 0.42,
      angle = 0
    ) => {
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
        seed: Math.random() * 1000,
      });
    },
    []
  );

  const pushParticles = useCallback(
    (
      st: EngineState,
      x: number,
      y: number,
      colors: readonly string[],
      count: number,
      speed = 120
    ) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.35 + Math.random() * 0.85);
        st.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          size: i % 3 === 0 ? 4 : 2,
          color: colors[i % colors.length],
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          gravity: 260,
        });
      }
    },
    []
  );

  const pushPopup = useCallback(
    (
      st: EngineState,
      x: number,
      y: number,
      text: string,
      color: string,
      subtext?: string
    ) => {
      st.popups.push({
        x: clamp(x, 60, CANVAS_W - 60),
        y: clamp(y, 44, GROUND_Y - 24),
        vy: -36,
        text,
        subtext,
        color,
        life: 1.25,
        maxLife: 1.25,
      });
    },
    []
  );

  const fireArrow = useCallback(() => {
    const st = engineRef.current;
    if (st.phase !== 'playing') return;
    if (!st.isCharging) return;

    const power = clamp(st.drawPower, 0.14, 1);
    st.isCharging = false;
    st.drawPower = 0;
    st.chargeDir = 1;

    if (st.arrowsLeft <= 0) return;

    const speed = MIN_LAUNCH_SPEED + (MAX_LAUNCH_SPEED - MIN_LAUNCH_SPEED) * power;
    const startX = BOW_X + Math.cos(st.aimAngle) * 20;
    const startY = BOW_Y + Math.sin(st.aimAngle) * 20;

    st.arrows.push({
      id: ++st.nextId,
      x: startX,
      y: startY,
      vx: Math.cos(st.aimAngle) * speed,
      vy: Math.sin(st.aimAngle) * speed,
      angle: st.aimAngle,
      state: 'flying',
      relX: 0,
      relY: 0,
      wobbleTimer: 0,
      powerRatio: power,
      starlightBoost: false,
      pierceCount: 0,
      hitPropIds: new Set<number>(),
      countedHit: false,
      scoredTarget: false,
      trail: [{ x: startX, y: startY }],
      age: 0,
    });

    st.arrowsLeft -= 1;
    st.totalShots += 1;
    st.shotCooldown = 0.2;

    playSfx(() => {
      if (power >= 0.8) {
        soundEngine.playDash();
      } else {
        soundEngine.playSlash();
      }
    });

    // Crisp release puff at bow + koi wind-petal / glint release sparks
    pushParticles(
      st,
      startX,
      startY,
      power >= 0.8 ? ['#fde047', '#ffffff', '#fb923c'] : ['#e2e8f0', '#fef08a'],
      5,
      65
    );
    const cosA = Math.cos(st.aimAngle);
    const sinA = Math.sin(st.aimAngle);
    for (let i = 0; i < (power >= 0.8 ? 5 : 3); i++) {
      const spread = (Math.random() - 0.5) * 0.7;
      const spd = 70 + Math.random() * 90;
      spawnKoiParticle(st.koiParticles, {
        kind: i % 2 === 0 ? 'petal' : power >= 0.8 ? 'starGlint' : 'slashSpark',
        x: startX,
        y: startY,
        vx: Math.cos(st.aimAngle + spread) * spd,
        vy: Math.sin(st.aimAngle + spread) * spd,
        color: power >= 0.8 ? '#fde047' : '#f9a8d4',
        coreColor: '#ffffff',
        size: power >= 0.8 ? 4.2 : 3.5,
        maxLife: 0.35 + Math.random() * 0.25,
        gravity: 45,
        drag: 0.94,
      });
    }
    if (power >= 0.8) {
      spawnKoiParticle(st.koiParticles, {
        kind: 'shockRing',
        x: startX + cosA * 4,
        y: startY + sinA * 4,
        color: '#fbbf24',
        coreColor: '#ffffff',
        size: 16,
        maxLife: 0.26,
      });
    }
    syncHudFromEngine(st);
  }, [playSfx, pushParticles, syncHudFromEngine]);

  const pausedFrameDrawnRef = useRef<boolean>(false);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef<boolean>(false);

  const startFreshMatch = useCallback(() => {
    const fresh = createInitialEngine();
    fresh.previousBest = loadBestRecord().bestScore;
    fresh.phase = 'playing';
    keysRef.current.up.clear();
    keysRef.current.down.clear();
    keysRef.current.space = false;
    engineRef.current = fresh;
    pausedFrameDrawnRef.current = false;
    playSfx(() => soundEngine.playDoorOpen());
    syncHudFromEngine(fresh);
    wakeLoopRef.current?.();
  }, [playSfx, syncHudFromEngine]);

  const togglePause = useCallback(() => {
    const st = engineRef.current;
    pausedFrameDrawnRef.current = false;
    if (st.phase === 'playing') {
      st.phase = 'paused';
      st.isCharging = false;
      st.drawPower = 0;
      st.chargeDir = 1;
      keysRef.current.up.clear();
      keysRef.current.down.clear();
      keysRef.current.space = false;
      playSfx(() => soundEngine.playClick());
      syncHudFromEngine(st);
    } else if (st.phase === 'paused') {
      st.phase = 'playing';
      playSfx(() => soundEngine.playClick());
      syncHudFromEngine(st);
      wakeLoopRef.current?.();
    }
  }, [playSfx, syncHudFromEngine]);

  const pauseOnVisibilityHide = useCallback(() => {
    keysRef.current.up.clear();
    keysRef.current.down.clear();
    keysRef.current.space = false;
    const st = engineRef.current;
    st.isCharging = false;
    st.drawPower = 0;
    st.chargeDir = 1;
    if (st.phase !== 'playing') return;
    pausedFrameDrawnRef.current = false;
    st.phase = 'paused';
    syncHudFromEngine(st);
  }, [syncHudFromEngine]);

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

  const advanceToNextRound = useCallback(() => {
    const st = engineRef.current;
    if (st.phase !== 'roundClear') return;
    const nextIdx = st.roundIndex + 1;
    if (nextIdx >= TOTAL_ROUNDS) {
      return;
    }
    st.roundIndex = nextIdx;
    spawnRoundEntities(st, nextIdx);
    st.phase = 'playing';
    pausedFrameDrawnRef.current = false;
    playSfx(() => soundEngine.playDoorOpen());
    syncHudFromEngine(st);
    wakeLoopRef.current?.();
  }, [playSfx, syncHudFromEngine]);

  // Reset cleanly whenever modal opens or save slot changes
  useEffect(() => {
    if (!open) {
      keysRef.current.up.clear();
      keysRef.current.down.clear();
      keysRef.current.space = false;
      return;
    }
    const resetForActiveSlot = () => {
      keysRef.current.up.clear();
      keysRef.current.down.clear();
      keysRef.current.space = false;
      activePointerIdRef.current = null;
      const fresh = createInitialEngine();
      engineRef.current = fresh;
      pausedFrameDrawnRef.current = false;
      setBest(loadBestRecord());
      syncHudFromEngine(fresh);
      wakeLoopRef.current?.();
    };
    resetForActiveSlot();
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
      if (engineRef.current.phase === 'ready') {
        engineRef.current.previousBest = freshBest.bestScore;
      }
      syncHudFromEngine(engineRef.current);
    };
    window.addEventListener('furrytown:save-slot-changed', resetForActiveSlot);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', resetForActiveSlot);
      window.removeEventListener('storage', handleStorage);
    };
  }, [open, syncHudFromEngine]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  // Keyboard controls (Fullscreen-First ESC, P pause, R restart, Space hold-to-charge, Up/Down fine-aim, Enter next round)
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

      const st = engineRef.current;

      if (e.code === 'KeyP' && !e.repeat) {
        if (st.phase === 'playing' || st.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (e.code === 'KeyR' && !e.repeat) {
        if (
          st.phase === 'paused' ||
          (st.phase === 'finished' && performance.now() - st.phaseEnteredAt >= 550)
        ) {
          e.preventDefault();
          startFreshMatch();
        }
        return;
      }

      if (st.phase === 'paused') return;

      const keyToken = e.code || e.key.toLowerCase();
      if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        keysRef.current.up.add(keyToken);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        keysRef.current.down.add(keyToken);
      } else if (e.code === 'Space') {
        if (st.phase === 'playing') {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          if (!keysRef.current.space && !st.isCharging && st.arrowsLeft > 0 && st.shotCooldown <= 0) {
            keysRef.current.space = true;
            st.isCharging = true;
            st.drawPower = 0.08;
            st.chargeDir = 1;
            playSfx(() => soundEngine.playClick());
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
        if (st.phase === 'ready') {
          if (!e.repeat) startFreshMatch();
          return;
        }
        if (st.phase === 'roundClear') {
          if (!e.repeat && performance.now() - st.phaseEnteredAt >= 550) {
            advanceToNextRound();
          }
          return;
        }
      } else if (e.key === 'Enter') {
        if (st.phase === 'playing') {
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
        if (st.phase === 'ready') {
          e.preventDefault();
          startFreshMatch();
        } else if (st.phase === 'roundClear') {
          e.preventDefault();
          if (performance.now() - st.phaseEnteredAt >= 550) {
            advanceToNextRound();
          }
        } else if (st.phase === 'finished') {
          e.preventDefault();
          if (performance.now() - st.phaseEnteredAt >= 550) {
            startFreshMatch();
          }
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const keyToken = e.code || e.key.toLowerCase();
      if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        keysRef.current.up.delete(keyToken);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        keysRef.current.down.delete(keyToken);
      } else if (e.code === 'Space') {
        if (keysRef.current.space) {
          keysRef.current.space = false;
          fireArrow();
        }
      }
    };

    const handleWindowPointerUp = (e: PointerEvent) => {
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
        return;
      }
      activePointerIdRef.current = null;
      const st = engineRef.current;
      if (st.phase === 'playing' && st.isCharging && !keysRef.current.space) {
        fireArrow();
      }
    };

    const handleBlur = () => {
      keysRef.current.up.clear();
      keysRef.current.down.clear();
      keysRef.current.space = false;
      activePointerIdRef.current = null;
      const st = engineRef.current;
      if (st.isCharging) {
        st.isCharging = false;
        st.drawPower = 0;
        st.chargeDir = 1;
      }
    };

    const handleWindowPointerCancel = (e: PointerEvent) => {
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
        return;
      }
      activePointerIdRef.current = null;
      const st = engineRef.current;
      if (st.isCharging) {
        st.isCharging = false;
        st.drawPower = 0;
        st.chargeDir = 1;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerCancel);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      keysRef.current.up.clear();
      keysRef.current.down.clear();
      keysRef.current.space = false;
      activePointerIdRef.current = null;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerCancel);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open, startFreshMatch, advanceToNextRound, fireArrow, playSfx, togglePause]);

  // Main requestAnimationFrame loop (physics + 60fps pixel rendering)
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTs = performance.now();
    let hudAccum = 0;
    let disposed = false;
    let inTick = false;
    pausedFrameDrawnRef.current = false;

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const finishMatch = (st: EngineState) => {
      if (st.phase === 'finished') return;
      st.phase = 'finished';
      st.phaseEnteredAt = performance.now();

      const prevBest = loadBestRecord();
      const nextBest: ArcheryBestRecord = {
        bestScore: Math.max(prevBest.bestScore, st.score),
        bestBullseyes: Math.max(prevBest.bestBullseyes, st.bullseyes),
      };
      st.isNewBestScore = false;
      const bestSaved = saveBestRecord(nextBest);
      if (bestSaved) {
        setBest(nextBest);
      }

      const medal = computeMedalAndCoins(st.score, st.bullseyes, st.totalHits);
      const settlementCoins = st.totalHits === 0 || st.score < 100 ? 0 : medal.coins;
      let grantedSettlementCoins = 0;
      let storageFailed = !bestSaved;
      if (settlementCoins > 0) {
        if (!bestSaved) {
          storageFailed = true;
        } else {
          const credit = tryAddTownHoneyCoins(settlementCoins);
          if (!credit.ok) {
            storageFailed = true;
            saveBestRecord(prevBest);
            setBest(prevBest);
          } else {
            grantedSettlementCoins = credit.appliedDelta;
          }
        }
      }
      st.storageFailed = storageFailed;
      if (bestSaved && !storageFailed) {
        st.isNewBestScore = st.score > 0 && st.score > st.previousBest;
        if (typeof window !== 'undefined') {
          try {
            window.dispatchEvent(new Event('dongdong:achievement-check'));
          } catch {
            // ignore dispatch errors
          }
        }
      }
      st.matchCoins = grantedSettlementCoins;

      st.lastCallout =
        grantedSettlementCoins > 0
          ? `${medal.title} · 奖励 +${grantedSettlementCoins} 蜜罐币`
          : storageFailed
            ? `${medal.title} · 本地存档写入失败，奖励暂未入账`
            : settlementCoins > 0
              ? `${medal.title} · 蜜罐钱包已达上限`
              : `${medal.title} · 命中不足，未获结算奖励`;
      emitKoiVictoryShower(st.koiParticles, CANVAS_W * 0.3, CANVAS_H * 0.45, 24);
      emitKoiVictoryShower(st.koiParticles, CANVAS_W * 0.7, CANVAS_H * 0.45, 24);
      playSfx(() => soundEngine.playSecretUnlock());
      syncHudFromEngine(st);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || occludedRef.current) return;
      inTick = true;
      try {
      const st = engineRef.current;
      const roundCfg = ROUNDS[clamp(st.roundIndex, 0, ROUNDS.length - 1)];

      if (st.phase === 'paused') {
        lastTs = now;
        if (pausedFrameDrawnRef.current) {
          return;
        }
        pausedFrameDrawnRef.current = true;
      } else {
        pausedFrameDrawnRef.current = false;
      }

      const dt = Math.min(0.035, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (st.phase !== 'paused') {
      st.elapsed += dt;
      if (st.shotCooldown > 0) st.shotCooldown = Math.max(0, st.shotCooldown - dt);
      if (st.shakeTimer > 0) st.shakeTimer = Math.max(0, st.shakeTimer - dt);

      // Dynamic wind gusts
      st.windPhase += dt * roundCfg.gustFreq;
      st.currentWind = st.baseWind + Math.sin(st.windPhase) * roundCfg.gustAmp;

      // Keyboard fine-aim adjustment
      if (st.phase === 'playing') {
        if (keysRef.current.up.size > 0) {
          st.aimAngle = clamp(st.aimAngle - 1.05 * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
        }
        if (keysRef.current.down.size > 0) {
          st.aimAngle = clamp(st.aimAngle + 1.05 * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
        }
        if (st.isCharging) {
          st.drawPower += st.chargeDir * CHARGE_RATE * dt;
          if (st.drawPower >= 1) {
            st.drawPower = 1;
            st.chargeDir = -1;
          } else if (st.drawPower <= 0.16) {
            st.drawPower = 0.16;
            st.chargeDir = 1;
          }
        }
      }

      // Move targets smoothly
      for (const t of st.targets) {
        if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
        if (t.motion === 'bobY' || t.motion === 'fastRail') {
          t.x = t.baseX;
          t.y = t.baseY + Math.sin(st.elapsed * t.speed + t.phase) * t.ampY;
        } else if (t.motion === 'figure8') {
          const u = st.elapsed * t.speed + t.phase;
          t.x = t.baseX + Math.sin(u) * t.ampX;
          t.y = t.baseY + Math.sin(u * 2) * (t.ampY * 0.55);
        }
      }

      // Move bonus props (apples, balloons, honey jar, crown ring)
      for (const p of st.props) {
        if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);
        if (!p.alive && p.respawnTimer > 0) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            p.alive = true;
          }
        }
        if (p.alive) {
          p.x = p.baseX + Math.sin(st.elapsed * p.bobSpeed * 0.8 + p.phase) * p.bobAmpX;
          p.y = p.baseY + Math.cos(st.elapsed * p.bobSpeed + p.phase) * p.bobAmpY;
        }
      }

      // Move ambient wind motes
      for (const m of st.motes) {
        m.x += (st.currentWind * 0.72 + (st.currentWind >= 0 ? 12 : -12)) * m.speedFactor * dt;
        m.y += Math.sin(st.elapsed * 2.4 + m.phase) * 14 * dt;
        if (m.x > CANVAS_W + 8) m.x = -6;
        if (m.x < -8) m.x = CANVAS_W + 6;
        if (m.y < 30) m.y = GROUND_Y - 30;
        if (m.y > GROUND_Y - 12) m.y = 40;
      }

      // Update arrows & collisions
      st.trailAccum += dt;
      let emitTrailStep = false;
      if (st.trailAccum >= 1 / 60) {
        st.trailAccum %= 1 / 60;
        st.trailTick += 1;
        emitTrailStep = true;
      }
      let hudDirty = false;
      for (const arrow of st.arrows) {
        if (arrow.state === 'gone') continue;
        arrow.age += dt;
        if (arrow.wobbleTimer > 0) arrow.wobbleTimer = Math.max(0, arrow.wobbleTimer - dt);

        if (arrow.state === 'stuckTarget' && arrow.targetId !== undefined) {
          const host = st.targets.find((t) => t.id === arrow.targetId);
          if (host) {
            arrow.x = host.x + arrow.relX;
            arrow.y = host.y + arrow.relY;
          }
          continue;
        }

        if (arrow.state !== 'flying') continue;

        const prevX = arrow.x;
        const prevY = arrow.y;
        arrow.vx += st.currentWind * dt;
        arrow.vy += GRAVITY * dt;
        arrow.x += arrow.vx * dt;
        arrow.y += arrow.vy * dt;
        arrow.angle = Math.atan2(arrow.vy, arrow.vx);

        if (emitTrailStep) {
          arrow.trail.push({ x: arrow.x, y: arrow.y });
          if (arrow.trail.length > 14) arrow.trail.shift();

          // Crisp wind / petal / starGlint ribbon trail behind flying arrow (~30Hz)
          if (st.trailTick % 2 === 0) {
            const tailX = arrow.x - Math.cos(arrow.angle) * 20;
            const tailY = arrow.y - Math.sin(arrow.angle) * 20;
            if (arrow.starlightBoost) {
              emitKoiTrail(
                st.koiParticles,
                tailX,
                tailY,
                st.trailTick % 4 === 0 ? '#fde047' : '#38bdf8',
                st.trailTick % 4 === 0 ? 'starGlint' : 'petal',
                4.2
              );
            } else if (arrow.powerRatio >= 0.8) {
              emitKoiTrail(
                st.koiParticles,
                tailX,
                tailY,
                st.trailTick % 4 === 0 ? '#fbbf24' : '#f9a8d4',
                st.trailTick % 4 === 0 ? 'starGlint' : 'petal',
                3.6
              );
            } else {
              const themeCol =
                roundCfg.skyTheme === 'starlit'
                  ? '#bae6fd'
                  : roundCfg.skyTheme === 'dusk'
                    ? '#e9d5ff'
                    : '#f9a8d4';
              emitKoiTrail(
                st.koiParticles,
                tailX,
                tailY,
                themeCol,
                st.trailTick % 6 === 0 ? 'starGlint' : 'petal',
                3.2
              );
            }
          }
        }

        // 1. Check piercing bonus props (apple, balloons, honeyJar, crownRing)
        for (const p of st.props) {
          if (!p.alive || arrow.hitPropIds.has(p.id)) continue;
          const hitR = p.radius + 5;
          const check = distPointToSegmentSq(p.x, p.y, prevX, prevY, arrow.x, arrow.y);
          if (check.distSq <= hitR * hitR) {
            arrow.hitPropIds.add(p.id);
            arrow.pierceCount += 1;
            if (!arrow.countedHit) {
              arrow.countedHit = true;
              st.totalHits += 1;
            }
            hudDirty = true;

            const remainingCoinCap = Math.max(0, MAX_RUN_INSTANT_COINS - st.instantCoins);
            const coinGrant =
              !p.coinAwarded && p.instantCoins > 0
                ? Math.min(p.instantCoins, remainingCoinCap)
                : 0;

            if (p.kind === 'crownRing') {
              // Arrow passes through Crown Ring -> Starlight Enchantment!
              p.hitCooldown = 0.6;
              p.alive = false;
              p.respawnTimer = 2.6;
              arrow.starlightBoost = true;
              const pts = p.points;
              st.score += pts;
              st.roundScore += pts;
              let grantedInstant = 0;
              if (coinGrant > 0) {
                const credit = tryAddTownHoneyCoins(coinGrant);
                if (credit.ok) {
                  p.coinAwarded = true;
                  grantedInstant = credit.appliedDelta;
                  st.instantCoins += grantedInstant;
                }
              }
              st.lastCallout =
                grantedInstant > 0
                  ? `穿透星穹皇冠环！+${pts} 分 · +${grantedInstant} 蜜罐币 · 箭矢星光增幅×1.5`
                  : `穿透星穹皇冠环！+${pts} 分 · 箭矢星光增幅×1.5`;
              pushPopup(
                st,
                p.x,
                p.y - 12,
                `★ 星环增幅 +${pts}`,
                '#fde047',
                grantedInstant > 0 ? `+${grantedInstant} 蜜罐币` : '星光增幅×1.5'
              );
              pushVfx(st, 'magicNova', p.x, p.y, '#f59e0b', '#fef08a', 1.35, 0.52);
              pushParticles(st, p.x, p.y, ['#fde047', '#ffffff', '#38bdf8'], 14, 150);
              emitKoiBurst(st.koiParticles, p.x, p.y, '#fbbf24', {
                kind: 'starGlint',
                coreColor: '#ffffff',
                count: 14,
                speed: 155,
                ringRadius: 26,
                withPaw: true,
              });
              emitKoiVictoryShower(st.koiParticles, p.x, p.y, 12);
              playSfx(() => soundEngine.playSecretUnlock());
            } else if (p.kind === 'honeyJar') {
              p.alive = false;
              const pts = p.points;
              st.score += pts;
              st.roundScore += pts;
              let grantedInstant = 0;
              if (coinGrant > 0) {
                const credit = tryAddTownHoneyCoins(coinGrant);
                if (credit.ok) {
                  p.coinAwarded = true;
                  grantedInstant = credit.appliedDelta;
                  st.instantCoins += grantedInstant;
                }
              }
              st.shakeTimer = 0.22;
              st.shakeIntensity = 4;
              st.lastCallout =
                grantedInstant > 0
                  ? `击中黄金蜜罐！立得 +${grantedInstant} 蜜罐币 (+${pts} 分)`
                  : `击中黄金蜜罐！+${pts} 分`;
              pushPopup(
                st,
                p.x,
                p.y - 12,
                grantedInstant > 0 ? `★ +${grantedInstant} 蜜罐币!` : `★ 黄金蜜罐 +${pts}`,
                '#fde047',
                grantedInstant > 0 ? `+${pts} 分` : undefined
              );
              pushVfx(st, 'magicNova', p.x, p.y, '#f59e0b', '#fef08a', 1.45, 0.55);
              pushVfx(st, 'critImpact', p.x, p.y, '#fbbf24', '#ffffff', 1.15, 0.36, arrow.angle);
              pushParticles(st, p.x, p.y, ['#f59e0b', '#fde047', '#ffffff'], 18, 170);
              emitKoiBurst(st.koiParticles, p.x, p.y, '#f59e0b', {
                kind: 'goldCoin',
                coreColor: '#fef08a',
                count: 10,
                speed: 165,
                ringRadius: 28,
                withPaw: true,
              });
              emitKoiVictoryShower(st.koiParticles, p.x, p.y, 18);
              playSfx(() => soundEngine.playSecretUnlock());
            } else if (p.kind === 'apple') {
              p.alive = false;
              p.respawnTimer = 3.2;
              const pts = p.points;
              st.score += pts;
              st.roundScore += pts;
              let grantedInstant = 0;
              if (coinGrant > 0) {
                const credit = tryAddTownHoneyCoins(coinGrant);
                if (credit.ok) {
                  p.coinAwarded = true;
                  grantedInstant = credit.appliedDelta;
                  st.instantCoins += grantedInstant;
                }
              }
              st.lastCallout =
                grantedInstant > 0
                  ? `穿射红苹果！+${pts} 分 · +${grantedInstant} 蜜罐币`
                  : `穿射红苹果！+${pts} 分`;
              pushPopup(
                st,
                p.x,
                p.y - 10,
                `◆ 穿果 +${pts}`,
                '#fca5a5',
                grantedInstant > 0 ? `+${grantedInstant} 蜜罐币` : undefined
              );
              pushVfx(st, 'critImpact', p.x, p.y, '#ef4444', '#fef08a', 1.0, 0.34, arrow.angle);
              pushParticles(st, p.x, p.y, ['#ef4444', '#fef2f2', '#4ade80'], 12, 130);
              emitKoiBurst(st.koiParticles, p.x, p.y, '#ef4444', {
                kind: 'petal',
                coreColor: '#fef08a',
                count: 11,
                speed: 135,
                ringRadius: 20,
              });
              playSfx(() => soundEngine.playHeal());
            } else if (p.kind === 'balloon') {
              p.alive = false;
              const pierceBonus = arrow.pierceCount > 1 ? (arrow.pierceCount - 1) * 30 : 0;
              const pts = p.points + pierceBonus;
              st.score += pts;
              st.roundScore += pts;
              st.lastCallout =
                arrow.pierceCount > 1
                  ? `${arrow.pierceCount}连穿刺气球！+${pts} 分`
                  : `戳破嘉年华气球 +${pts} 分`;
              pushPopup(
                st,
                p.x,
                p.y - 8,
                arrow.pierceCount > 1 ? `✦ ${arrow.pierceCount}连穿 +${pts}` : `✦ +${pts}`,
                p.accent
              );
              pushVfx(st, 'critImpact', p.x, p.y, p.color, '#ffffff', 0.9, 0.3, arrow.angle);
              pushParticles(st, p.x, p.y, [p.color, p.accent, '#ffffff'], 10, 125);
              emitKoiBurst(st.koiParticles, p.x, p.y, p.color, {
                kind: 'confettiRibbon',
                coreColor: '#ffffff',
                count: 10,
                speed: 135,
                gravity: 110,
                ringRadius: 20,
                withPaw: arrow.pierceCount >= 2,
              });
              playSfx(() => soundEngine.playJump());
            }
          }
        }

        // Check if Round 3 balloon wave is completely cleared while arrows remain
        if (st.roundIndex === 2 && !st.balloonWaveCleared) {
          const anyBalloonAlive = st.props.some((p) => p.kind === 'balloon' && p.alive);
          if (!anyBalloonAlive) {
            st.balloonWaveCleared = true;
            st.score += 150;
            st.roundScore += 150;
            st.lastCallout = '气球狂欢清场大满贯！+150 分 · 追加黄金奖励气球！';
            pushPopup(st, 480, 170, '★ 清场大满贯 +150!', '#fde047');
            pushVfx(st, 'magicNova', 480, 180, '#f97316', '#fde047', 1.4, 0.55);
            emitKoiVictoryShower(st.koiParticles, 480, 190, 22);
            playSfx(() => soundEngine.playSecretUnlock());
            // Spawn 4 bonus golden balloons if arrows remain
            if (st.arrowsLeft > 0) {
              const extras: ReadonlyArray<[number, number]> = [
                [380, 180],
                [455, 235],
                [525, 165],
                [590, 220],
              ];
              extras.forEach(([bx, by], idx) => {
                st.props.push({
                  id: ++st.nextId,
                  kind: 'balloon',
                  baseX: bx,
                  baseY: by,
                  x: bx,
                  y: by,
                  radius: 17,
                  color: '#facc15',
                  accent: '#fef9c3',
                  bobAmpX: 16,
                  bobAmpY: 26,
                  bobSpeed: 1.8,
                  phase: idx * 1.4,
                  points: 90,
                  instantCoins: 0,
                  alive: true,
                  respawnTimer: 0,
                  hitCooldown: 0,
                });
              });
            }
            hudDirty = true;
          }
        }

        // 2. Check Straw Targets (precision ring scoring!)
        let hitTarget: StrawTarget | null = null;
        let hitDist = 0;
        let hitX = arrow.x;
        let hitY = arrow.y;
        for (const t of st.targets) {
          const check = distPointToSegmentSq(t.x, t.y, prevX, prevY, arrow.x, arrow.y);
          const dist = Math.sqrt(check.distSq);
          if (dist <= t.radius + 2) {
            hitTarget = t;
            hitDist = dist;
            hitX = check.hitX;
            hitY = check.hitY;
            break;
          }
        }

        if (hitTarget) {
          arrow.state = 'stuckTarget';
          arrow.targetId = hitTarget.id;
          arrow.relX = hitX - hitTarget.x;
          arrow.relY = hitY - hitTarget.y;
          arrow.x = hitX;
          arrow.y = hitY;
          arrow.wobbleTimer = 0.42;
          arrow.scoredTarget = true;
          hitTarget.hitFlash = 0.09;
          if (!arrow.countedHit) {
            arrow.countedHit = true;
            st.totalHits += 1;
          }
          hudDirty = true;

          const norm = hitDist / hitTarget.radius;
          const starMult = arrow.starlightBoost ? 1.5 : 1.0;

          if (norm <= 0.3) {
            // BULLSEYE 10-RING!
            st.bullseyes += 1;
            st.streak += 1;
            if (st.streak > st.bestStreak) st.bestStreak = st.streak;
            const streakMult = getStreakMultiplier(st.streak);
            const pts = Math.round(100 * hitTarget.scoreMult * streakMult * starMult);
            st.score += pts;
            st.roundScore += pts;
            st.shakeTimer = 0.24;
            st.shakeIntensity = st.streak >= 2 ? 5 : 3.5;

            const streakTag =
              st.streak >= 2 ? `连中十环 ×${streakMult.toFixed(1)}` : undefined;
            st.lastCallout = `正中十环 BULLSEYE +${pts}${streakTag ? ` (${streakTag})` : ''}`;
            pushPopup(st, hitX, hitY - 14, `★ 十环 +${pts}`, '#fde047', streakTag);
            pushVfx(st, 'magicNova', hitX, hitY, '#f59e0b', '#fef08a', 1.35, 0.52, arrow.angle);
            pushVfx(st, 'critImpact', hitX, hitY, '#f43f5e', '#ffffff', 1.25, 0.38, arrow.angle);
            pushParticles(st, hitX, hitY, ['#fde047', '#f97316', '#ffffff', '#38bdf8'], 18, 175);
            emitKoiBurst(st.koiParticles, hitX, hitY, '#facc15', {
              kind: 'starGlint',
              coreColor: '#ffffff',
              count: 16,
              speed: 165,
              ringRadius: 28,
              withPaw: true,
            });
            emitKoiVictoryShower(st.koiParticles, hitX, hitY, st.streak >= 2 ? 22 : 14);
            playSfx(() => soundEngine.playSecretUnlock());
          } else if (norm <= 0.65) {
            // 8-RING
            st.streak = 0;
            const pts = Math.round(60 * hitTarget.scoreMult * starMult);
            st.score += pts;
            st.roundScore += pts;
            st.lastCallout = `命中 8 环 +${pts} 分`;
            pushPopup(st, hitX, hitY - 12, `8环 +${pts}`, '#7dd3fc');
            pushVfx(st, 'critImpact', hitX, hitY, '#38bdf8', '#e0f2fe', 0.95, 0.32, arrow.angle);
            pushParticles(st, hitX, hitY, ['#38bdf8', '#fef08a', '#ffffff'], 10, 120);
            emitKoiBurst(st.koiParticles, hitX, hitY, '#38bdf8', {
              kind: 'crystalShard',
              coreColor: '#e0f2fe',
              count: 10,
              speed: 130,
              ringRadius: 20,
            });
            playSfx(() => soundEngine.playClick());
          } else {
            // 5-RING
            st.streak = 0;
            const pts = Math.round(30 * hitTarget.scoreMult * starMult);
            st.score += pts;
            st.roundScore += pts;
            st.lastCallout = `命中 5 环 +${pts} 分`;
            pushPopup(st, hitX, hitY - 10, `5环 +${pts}`, '#fef3c7');
            pushVfx(st, 'jumpSmoke', hitX, hitY, '#d97706', '#fef3c7', 0.85, 0.34);
            pushParticles(st, hitX, hitY, ['#fde68a', '#d97706'], 7, 90);
            emitKoiBurst(st.koiParticles, hitX, hitY, '#d97706', {
              kind: 'crystalShard',
              coreColor: '#fef3c7',
              count: 8,
              speed: 105,
              ringRadius: 16,
            });
            playSfx(() => soundEngine.playHit());
          }
          continue;
        }

        // 3. Check ground / out-of-bounds
        if (arrow.y >= GROUND_Y + 4) {
          arrow.y = GROUND_Y + 4;
          arrow.state = 'stuckGround';
          arrow.wobbleTimer = 0.28;
          if (!arrow.scoredTarget && arrow.pierceCount === 0) {
            st.streak = 0;
            pushPopup(st, arrow.x, GROUND_Y - 12, '草地', '#94a3b8');
          }
          pushVfx(st, 'jumpSmoke', arrow.x, GROUND_Y + 2, '#22c55e', '#bbf7d0', 0.72, 0.28);
          playSfx(() => soundEngine.playHit());
          hudDirty = true;
        } else if (arrow.x > CANVAS_W + 40 || arrow.x < -40 || arrow.y < -600 || arrow.age > 5) {
          arrow.state = 'gone';
          if (!arrow.scoredTarget && arrow.pierceCount === 0) {
            st.streak = 0;
          }
          hudDirty = true;
        }
      }

      // Update particles, koi particles, pixelfx VFX, popups
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const pt = st.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          st.particles.splice(i, 1);
          continue;
        }
        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }

      updateKoiParticles(st.koiParticles, dt);

      for (let i = st.vfx.length - 1; i >= 0; i--) {
        st.vfx[i].life -= dt;
        if (st.vfx[i].life <= 0) st.vfx.splice(i, 1);
      }

      const popDrag = Math.pow(0.96, dt * 60);
      for (let i = st.popups.length - 1; i >= 0; i--) {
        const pop = st.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          st.popups.splice(i, 1);
          continue;
        }
        pop.y += pop.vy * dt;
        pop.vy *= popDrag;
      }

      // Check round completion once all 6 arrows are fired & none are flying
      if (st.phase === 'playing' && st.arrowsLeft === 0) {
        const anyFlying = st.arrows.some((a) => a.state === 'flying');
        if (!anyFlying) {
          st.roundEndDelay += dt;
          if (st.roundEndDelay >= 0.92) {
            if (st.roundIndex + 1 >= TOTAL_ROUNDS) {
              finishMatch(st);
            } else {
              st.phase = 'roundClear';
              st.phaseEnteredAt = performance.now();
              st.lastCallout = `第 ${roundCfg.number} 轮完成！本轮得分 +${st.roundScore}`;
              emitKoiVictoryShower(st.koiParticles, CANVAS_W / 2, CANVAS_H * 0.44, 18);
              playSfx(() => soundEngine.playHeal());
              syncHudFromEngine(st);
            }
          }
        }
      }

      // Throttled HUD sync for smooth power/wind readouts
      hudAccum += dt;
      if (hudDirty || hudAccum >= 0.08) {
        hudAccum = 0;
        syncHudFromEngine(st);
      }
      }

      // ---------------- RENDER CANVAS ----------------
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          ctx.save();
          try {
          if (st.shakeTimer > 0 && !isPixelcoreReducedMotion()) {
            const mag = st.shakeIntensity * (st.shakeTimer / 0.24);
            ctx.translate(
              Math.round((Math.random() - 0.5) * mag * 2),
              Math.round((Math.random() - 0.5) * mag * 2)
            );
          }

          drawSkyAndScenery(ctx, roundCfg.skyTheme, st.currentWind, st.elapsed);

          // Wind motes / leaves / starlight particles
          for (const m of st.motes) {
            rect(ctx, m.x, m.y, m.size, m.size, m.color);
          }

          // Subtle horizontal wind gust streaks in Round 4 & 5
          if (Math.abs(st.currentWind) > 45) {
            const dir = st.currentWind >= 0 ? 1 : -1;
            for (let i = 0; i < 6; i++) {
              const span = CANVAS_W + 120;
              const rawX = (st.elapsed * st.currentWind * 2.8 + i * 135) % span;
              const sx = ((rawX % span) + span) % span - 60;
              const sy = 76 + i * 48;
              rect(ctx, sx, sy, 26 + (i % 3) * 12, 2, 'rgba(255, 255, 255, 0.22)');
              rect(ctx, sx + dir * 10, sy + 2, 14, 2, 'rgba(186, 230, 253, 0.16)');
            }
          }

          drawWindSock(ctx, st.currentWind, st.elapsed);

          // Targets
          for (const t of st.targets) {
            drawStrawTarget(ctx, t, st.elapsed);
          }

          // Bonus props
          for (const p of st.props) {
            drawBonusProp(ctx, p, st.elapsed);
          }

          // Trajectory preview (only when playing)
          if (st.phase === 'playing') {
            drawTrajectoryPreview(
              ctx,
              st.aimAngle,
              st.drawPower,
              st.isCharging,
              st.currentWind,
              st.arrowsLeft
            );
          }

          // Archer platform, customized character, quiver & animated bow
          drawArcherPlatformAndBow(
            ctx,
            character,
            st.aimAngle,
            st.drawPower,
            st.isCharging,
            st.arrowsLeft,
            now
          );

          // Arrows (stuck + flying)
          for (const arrow of st.arrows) {
            drawArrow(ctx, arrow);
          }

          // Pixel debris particles
          for (const pt of st.particles) {
            rect(ctx, pt.x, pt.y, pt.size, pt.size, pt.color);
          }

          // Pixelfx kinetic VFX bursts + Koi-Density Micro-Pixel Particles
          for (const fx of st.vfx) {
            drawPixelfxEffect(ctx, fx, now);
          }
          renderKoiParticles(ctx, st.koiParticles, now);

          // Crisp floating score popups
          for (const pop of st.popups) {
            const alpha = clamp(pop.life / 0.4, 0, 1);
            ctx.save();
            try {
              ctx.globalAlpha = alpha;
              ctx.textAlign = 'center';
              ctx.font = 'bold 13px monospace';
              ctx.fillStyle = '#0f172a';
              ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
              ctx.fillText(pop.text, Math.round(pop.x) - 1, Math.round(pop.y) + 1);
              ctx.fillStyle = pop.color;
              ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
              if (pop.subtext) {
                ctx.font = 'bold 10px monospace';
                ctx.fillStyle = '#0f172a';
                ctx.fillText(pop.subtext, Math.round(pop.x) + 1, Math.round(pop.y) + 14);
                ctx.fillStyle = '#fef08a';
                ctx.fillText(pop.subtext, Math.round(pop.x), Math.round(pop.y) + 13);
              }
            } finally {
              ctx.restore();
            }
          }

          // Top-left compact on-canvas round & streak banner
          bevelRect(ctx, 10, 10, 198, 24, 'rgba(15, 23, 42, 0.82)', '#475569');
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'left';
          ctx.fillStyle = roundCfg.accentHex;
          ctx.fillText(
            `R${roundCfg.number}/${TOTAL_ROUNDS} ${roundCfg.name}`,
            18,
            26
          );

          if (st.streak >= 2) {
            const mult = getStreakMultiplier(st.streak);
            bevelRect(ctx, 216, 10, 128, 24, '#7c2d12', '#f59e0b');
            ctx.font = 'bold 11px monospace';
            ctx.fillStyle = '#fde047';
            ctx.fillText(`★ 连中十环 ×${mult.toFixed(1)}`, 224, 26);
          }

          // Top-right remaining arrows icons
          bevelRect(ctx, CANVAS_W - 142, 10, 132, 24, 'rgba(15, 23, 42, 0.82)', '#475569');
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#cbd5e1';
          ctx.fillText('箭袋', CANVAS_W - 134, 25);
          for (let i = 0; i < ARROWS_PER_ROUND; i++) {
            const filled = i < st.arrowsLeft;
            const ax = CANVAS_W - 100 + i * 14;
            rect(ctx, ax, 17, 10, 3, filled ? '#fde047' : '#334155');
            rect(ctx, ax + 8, 16, 3, 5, filled ? '#f97316' : '#334155');
            rect(ctx, ax - 1, 16, 3, 5, filled ? '#f43f5e' : '#1e293b');
          }

          } finally {
            ctx.restore();
          }
        }
      }

      if (
        !disposed &&
        !document.hidden &&
        !occludedRef.current &&
        engineRef.current.phase !== 'paused' &&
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
      if (engineRef.current.phase === 'paused') {
        pausedFrameDrawnRef.current = false;
      }
      if (rafId !== 0) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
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
      pausedFrameDrawnRef.current = false;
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
  }, [open, character, playSfx, pushParticles, pushPopup, pushVfx, syncHudFromEngine]);

  if (!open) return null;

  const updateAimFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rectBounds = canvas.getBoundingClientRect();
    if (rectBounds.width <= 0 || rectBounds.height <= 0) return;
    const lx = ((clientX - rectBounds.left) / rectBounds.width) * CANVAS_W;
    const ly = ((clientY - rectBounds.top) / rectBounds.height) * CANVAS_H;
    const dx = Math.max(18, lx - BOW_X);
    const dy = ly - BOW_Y;
    const angle = clamp(Math.atan2(dy, dx), MIN_AIM_ANGLE, MAX_AIM_ANGLE);
    if (Number.isFinite(angle)) {
      engineRef.current.aimAngle = angle;
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (engineRef.current.phase !== 'playing') return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    updateAimFromPointer(e.clientX, e.clientY);
  };

  const cancelPointerCharge = (pointerId: number) => {
    if (activePointerIdRef.current !== pointerId) return;
    activePointerIdRef.current = null;
    const st = engineRef.current;
    if (st.isCharging) {
      st.isCharging = false;
      st.drawPower = 0;
      st.chargeDir = 1;
      syncHudFromEngine(st);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = engineRef.current;
    if (e.button === 2) {
      // Right-click cancels draw cleanly
      activePointerIdRef.current = null;
      if (st.isCharging) {
        st.isCharging = false;
        st.drawPower = 0;
        syncHudFromEngine(st);
      }
      return;
    }
    if (e.button !== 0) return;

    if (st.phase === 'ready') {
      startFreshMatch();
      return;
    }
    if (st.phase === 'playing' && !st.isCharging && st.arrowsLeft > 0 && st.shotCooldown <= 0) {
      if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
        return;
      }
      activePointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on unsupported/synthetic pointers
      }
      updateAimFromPointer(e.clientX, e.clientY);
      st.isCharging = true;
      st.drawPower = 0.08;
      st.chargeDir = 1;
      playSfx(() => soundEngine.playClick());
      syncHudFromEngine(st);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release errors
    }
    const st = engineRef.current;
    if (st.phase === 'playing' && st.isCharging && !keysRef.current.space) {
      fireArrow();
    }
  };

  const currentRound = ROUNDS[clamp(hud.roundIndex, 0, ROUNDS.length - 1)];
  const windInfo = getWindLabel(hud.windValue);
  const honorGrade = getArcheryHonorGrade(hud.score);
  const accuracyPct =
    hud.totalShots > 0 ? Math.min(100, Math.round((hud.totalHits / hud.totalShots) * 100)) : 0;

  return (
    <div
      data-px-theme="arcade"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞像素箭术标靶大赛"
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
        {/* Top Header */}
        <div className="px-modal-head flex-nowrap gap-1 px-2 py-1.5 sm:gap-2 sm:px-3.5 sm:py-2 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <PixelArcadeCartridgeIcon id="archery" size={24} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8" />
            <h2 className="truncate whitespace-nowrap text-[12.5px] font-black max-sm:!tracking-normal text-amber-200 sm:text-base sm:tracking-wide">
              福瑞像素箭术标靶大赛
            </h2>
            <span className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap text-[10px] text-emerald-200 sm:inline-flex">
              <PixelUiIcon name="paw" size={11} />
              <span>{character.nickname}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap py-1 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={14} />
              <span>{hud.walletCoins}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                togglePause();
              }}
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
                e.currentTarget.blur();
                const next = !sfxEnabled;
                sfxEnabledRef.current = next;
                setSfxEnabled(next);
              }}
              className="px-btn px-btn-icon shrink-0"
              title={sfxEnabled ? '静音音效' : '开启音效'}
              aria-label={sfxEnabled ? '静音音效' : '开启音效'}
            >
              {sfxEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                startFreshMatch();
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

        {/* Main Content Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2 sm:flex-row [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:p-1.5">
          {/* Left Canvas Stage */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-1.5">
            <div className="px-arcade-stage relative min-h-0 w-full">
              <div
                className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#080d1a] shadow-[4px_4px_0_0_#070412]"
                style={{ '--px-aspect': String(CANVAS_W / CANVAS_H) } as CSSProperties}
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={(e) => cancelPointerCharge(e.pointerId)}
                  onLostPointerCapture={(e) => cancelPointerCharge(e.pointerId)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="block h-full w-full cursor-crosshair touch-none select-none"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              {/* Ready Overlay */}
              {hud.phase === 'ready' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2.5 text-center sm:p-4 [@media(max-height:480px)]:!p-2">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <PixelArcadeCartridgeIcon id="archery" size={32} className="mb-0.5 sm:mb-1 [@media(max-height:480px)]:!hidden" />
                  <h3 className="mt-0.5 text-lg font-black text-amber-200 sm:mt-1.5 sm:text-xl [@media(max-height:480px)]:!mt-0 [@media(max-height:480px)]:!text-base [@media(max-height:480px)]:!leading-tight">
                    福瑞星穹箭术标靶大赛
                  </h3>
                  <p className="mt-1 max-w-md text-[11px] leading-snug text-slate-200 sm:text-xs sm:leading-relaxed [@media(max-height:480px)]:!mt-0.5 [@media(max-height:480px)]:!text-[11px] [@media(max-height:480px)]:!leading-snug">
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      移动鼠标瞄准方向，<strong className="text-amber-300">长按左键或空格</strong>蓄力拉弓、松开射出！
                    </span>
                    <span className="md:hidden [@media(pointer:coarse)]:inline">
                      <strong className="text-amber-300">按住画面拖动瞄准并蓄力</strong>，松手射出！
                    </span>
                    留意风向标与抛物线预览，挑战 5 轮风力靶场与十环连击！
                  </p>
                  <div className="mt-2 grid w-full max-w-md grid-cols-3 gap-1 text-[10px] sm:mt-3 sm:gap-2 sm:text-[11px] [@media(max-height:480px)]:!mt-1.5 [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!text-[10px]">
                    <div className="border-2 border-amber-400/60 bg-[var(--px-bg-2)] px-1.5 py-1 sm:px-2.5 sm:py-1.5 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5">
                      <div className="inline-flex items-center justify-center gap-1 font-black text-amber-200">
                        <PixelUiIcon name="bow" size={12} />
                        <span>正中十环</span>
                      </div>
                      <div className="text-slate-300 [@media(max-height:480px)]:!leading-tight">+100 · 连中×2.0</div>
                    </div>
                    <div className="border-2 border-sky-400/60 bg-[var(--px-bg-2)] px-1.5 py-1 sm:px-2.5 sm:py-1.5 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5">
                      <div className="inline-flex items-center justify-center gap-1 font-black text-sky-200">
                        <PixelUiIcon name="firework" size={12} />
                        <span>穿刺彩蛋</span>
                      </div>
                      <div className="inline-flex items-center justify-center gap-0.5 text-slate-300 [@media(max-height:480px)]:!leading-tight">
                        <span>苹果 / 蜜罐 +5</span>
                        <PixelUiIcon name="honey" size={11} />
                      </div>
                    </div>
                    <div className="border-2 border-purple-400/60 bg-[var(--px-bg-2)] px-1.5 py-1 sm:px-2.5 sm:py-1.5 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5">
                      <div className="inline-flex items-center justify-center gap-1 font-black text-purple-200">
                        <PixelUiIcon name="crown" size={12} />
                        <span>星穹王靶</span>
                      </div>
                      <div className="text-slate-300 [@media(max-height:480px)]:!leading-tight">8字轨 ×1.5 分</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={startFreshMatch}
                    className="px-btn px-btn-accent mt-2.5 px-5 py-2 text-xs sm:mt-4 sm:px-6 sm:py-2.5 sm:text-sm [@media(max-height:480px)]:!mt-2 [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:!px-4 [@media(max-height:480px)]:!py-1 [@media(max-height:480px)]:!text-xs"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>拉弓开赛！（5轮 × 6箭）</span>
                  </button>
                  </div>
                </div>
              )}

              {/* Round Clear Overlay */}
              {hud.phase === 'roundClear' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-1 flex h-12 w-12 items-center justify-center border-2 border-[#1c1018] bg-[#16301a] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <PixelUiIcon
                      name={currentRound.number >= TOTAL_ROUNDS ? 'crown' : 'sparkle'}
                      size={28}
                    />
                  </div>
                  <h3 className="mt-1 text-xl font-black text-emerald-300">
                    第 {currentRound.number} 轮完成 · {currentRound.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-200">
                    本轮得分 <strong className="text-amber-300">+{hud.roundScore}</strong> · 累计总分{' '}
                    <strong className="text-white">{hud.score}</strong> · 十环数{' '}
                    <strong className="text-amber-300">{hud.bullseyes}</strong>
                  </p>
                  {hud.roundIndex + 1 < TOTAL_ROUNDS && (
                    <div className="px-card mt-2.5 max-w-sm px-3 py-2 text-[11px] text-slate-300">
                      下一轮：
                      <strong className="inline-flex items-center gap-1 text-amber-200">
                        <PixelUiIcon name={ROUNDS[hud.roundIndex + 1].icon} size={12} />
                        <span>
                          第 {hud.roundIndex + 2} 轮 · {ROUNDS[hud.roundIndex + 1].name}
                        </span>
                      </strong>
                      <div className="mt-0.5 text-[10px] text-[var(--px-muted)]">
                        {ROUNDS[hud.roundIndex + 1].subtitle}
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={advanceToNextRound}
                    className="px-btn px-btn-accent mt-4 px-5 py-2 text-xs"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      进入第 {hud.roundIndex + 2} 轮
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (空格 / Enter)</span>
                    </span>
                  </button>
                  </div>
                </div>
              )}

              {/* Paused Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#09061a]/90 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full flex-col items-center">
                  <div className="px-card w-full max-w-[320px] bg-[#0e0a24]/96 px-4 py-5 text-center">
                    <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#1a1342] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-amber-200" />
                    </div>
                    <h3 className="text-lg font-black tracking-wide text-white">游戏已暂停</h3>
                    <p className="mt-1 hidden font-mono text-[10px] font-bold text-slate-300 md:block [@media(pointer:coarse)]:hidden">
                      [P] 继续 · [R] 重开
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      第 {currentRound.number}/{TOTAL_ROUNDS} 轮 · 总分 {hud.score.toLocaleString()} · 剩余 {hud.arrowsLeft} 箭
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
                        onClick={startFreshMatch}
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

              {/* Finished Match Medal Overlay */}
              {hud.phase === 'finished' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#120d26]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-1 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#36200b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <PixelUiIcon name={hud.medalIcon} size={26} />
                  </div>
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
                    {hud.isNewBestScore && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-2 py-0.5 text-[11px] font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>
                  <div className="px-plate mt-1 inline-flex items-center gap-1.5 border-amber-400/70 px-2.5 py-0.5 text-[11px] text-amber-200">
                    <Award className="h-3 w-3" />
                    <span>{hud.medalTitle}</span>
                  </div>
                  <h3 className="mt-1 text-2xl font-black text-white">
                    最终总分 {hud.score.toLocaleString()}
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-200">
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="bow" size={12} />
                      <span>十环</span>
                      <strong className="text-amber-300">{hud.bullseyes}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="firework" size={12} />
                      <span>最高连中</span>
                      <strong className="text-orange-300">{hud.bestStreak}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="star" size={12} />
                      <span>命中率</span>
                      <strong className="text-sky-300">{accuracyPct}%</strong>
                    </span>
                  </div>
                  <div className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-amber-400 px-3.5 py-1 text-xs text-amber-200">
                    <PixelUiIcon name="honey" size={14} />
                    <span>
                      赛事结算奖励 +{hud.matchCoins} 蜜罐币
                      {hud.instantCoins > 0
                        ? `（含赛中彩蛋 +${hud.instantCoins}，共 +${hud.matchCoins + hud.instantCoins} 蜜罐币）`
                        : ''}
                    </span>
                  </div>
                  {hud.storageFailed && (
                    <div
                      role="alert"
                      className="mt-2 border border-rose-400/70 bg-rose-950/75 px-3 py-1.5 text-[11px] font-bold text-rose-200"
                    >
                      × 本地存储空间不足，本局最高纪录或结算蜜罐币未能保存，请释放空间后重试。
                    </div>
                  )}
                  <div className="mt-3 flex gap-2.5">
                    <button
                      type="button"
                      onClick={startFreshMatch}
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
                      onClick={onClose}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      <span>返回游艺厅</span>
                    </button>
                  </div>
                  </div>
                </div>
              )}
            </div>

            {/* Live Callout Bar directly under canvas */}
            <div
              role="status"
              aria-live="polite"
              className="px-fs-expand flex w-full max-w-[680px] shrink-0 items-center justify-between border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2.5 py-1 text-[11px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px]"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-bold text-amber-200">
                <PixelUiIcon name="bow" size={12} className="shrink-0" />
                <span className="truncate">{hud.lastCallout}</span>
              </span>
              <span className="hidden shrink-0 pl-2 text-[10px] text-[var(--px-muted)] md:inline [@media(pointer:coarse)]:hidden">
                右键取消蓄力 · ↑↓ 微调角度
              </span>
              <span className="shrink-0 pl-2 text-[10px] text-[var(--px-muted)] md:hidden [@media(pointer:coarse)]:inline">
                拖动调角 · 松手放箭
              </span>
            </div>
          </div>

          {/* Right Compact HUD Panel */}
          <div className="flex min-h-0 w-full shrink-0 flex-col gap-1.5 overflow-y-auto pr-0.5 max-sm:max-h-[34%] sm:w-[228px] [@media(max-height:480px)_and_(min-width:520px)]:!max-h-none [@media(max-height:480px)_and_(min-width:520px)]:w-[176px] [@media(max-height:480px)_and_(min-width:520px)]:gap-1">
            {/* Score & Best Record */}
            <div className="px-card p-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--px-muted)]">当前总分</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                  <Trophy className="h-3 w-3" />
                  最高 {best.bestScore}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-xl font-black leading-tight tracking-tight text-white">
                {hud.score.toLocaleString()}
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1 border-t-2 border-[var(--px-ink)] pt-1.5 text-[10px]">
                <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-0.5">
                  <div className="text-[10px] text-[var(--px-muted)]">十环 Bullseye</div>
                  <div className="inline-flex items-center gap-0.5 font-mono font-black text-amber-300">
                    <PixelUiIcon name="bow" size={11} />
                    <span>{hud.bullseyes}</span>
                    <span className="text-[10px] font-normal text-slate-400">
                      (最高 {best.bestBullseyes})
                    </span>
                  </div>
                </div>
                <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-0.5">
                  <div className="text-[10px] text-[var(--px-muted)]">十环连击</div>
                  <div className="inline-flex items-center gap-0.5 font-mono font-black text-orange-300">
                    <PixelUiIcon name="firework" size={11} />
                    <span>
                      {hud.streak} (×{getStreakMultiplier(hud.streak).toFixed(1)})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Wind & Draw Power Meter */}
            <div className="px-card p-2">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Wind className="h-3 w-3 text-sky-300" />
                  实时风力
                </span>
                <span className="inline-flex items-center gap-1" style={{ color: windInfo.color }}>
                  <PixelUiIcon name={windInfo.icon} size={11} />
                  <span>{windInfo.text}</span>
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Crosshair className="h-3 w-3 text-amber-300" />
                  拉弓蓄力
                </span>
                <span className="font-mono text-amber-200">
                  {hud.isCharging ? `${Math.round(hud.drawPower * 100)}%` : '待命'}
                </span>
              </div>
              <div className="px-bar mt-0.5 h-2">
                <div
                  className="px-bar-fill transition-all duration-75"
                  style={{
                    width: `${Math.round(hud.drawPower * 100)}%`,
                    backgroundColor:
                      hud.drawPower >= 0.8
                        ? '#f97316'
                        : hud.drawPower >= 0.45
                          ? '#facc15'
                          : '#4ade80',
                  }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--px-muted)]">
                <span>剩余箭矢</span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-200">
                  <PixelUiIcon name="bow" size={11} />
                  <span>{hud.arrowsLeft} / {ARROWS_PER_ROUND}</span>
                </span>
              </div>
            </div>

            {/* 5-Round Roadmap */}
            <div className="px-card p-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Target className="h-3 w-3 text-emerald-300" />
                  5 轮赛程进度
                </span>
                <span className="text-[10px] text-amber-300">共 30 箭</span>
              </div>
              <div className="space-y-0.5">
                {ROUNDS.map((r) => {
                  const isCurrent = r.index === hud.roundIndex && hud.phase !== 'finished';
                  const isDone = r.index < hud.roundIndex || hud.phase === 'finished';
                  return (
                    <div
                      key={r.index}
                      className={`flex items-center justify-between border px-1.5 py-0.5 text-[10px] font-bold ${
                        isCurrent
                          ? 'border-amber-400 bg-amber-950/60 text-white'
                          : isDone
                            ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                            : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <PixelUiIcon name={r.icon} size={11} />
                        <span className="truncate">{r.number}. {r.name}</span>
                      </span>
                      <span className="shrink-0 text-[10px]">
                        {isDone ? <PixelUiIcon name="check" size={11} /> : isCurrent ? '进行中' : '待解锁'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Scoring Legend */}
            <div className="px-card p-2 text-[10px] leading-snug text-slate-300">
              <div className="inline-flex items-center gap-1 font-bold text-amber-200">
                <PixelUiIcon name="bow" size={11} />
                <span>环数计分规则</span>
              </div>
              <div className="mt-0.5 flex items-center justify-between">
                <span>10环十环</span>
                <span className="font-mono font-bold text-amber-300">+100 (连中×2.0)</span>
              </div>
              <div className="flex items-center justify-between">
                <span>8环 / 5环</span>
                <span className="font-mono text-sky-300">+60 / +30</span>
              </div>
              <div className="flex items-center justify-between">
                <span>赛中彩蛋已获</span>
                <span className="inline-flex items-center gap-0.5 font-mono font-bold text-amber-300">
                  <span>+{hud.instantCoins}</span>
                  <PixelUiIcon name="honey" size={11} />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Hint Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5 text-[11px] text-[var(--px-muted)] [@media(max-height:480px)]:!hidden">
          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
            操作：<strong className="text-slate-200">鼠标瞄准</strong> ·{' '}
            <strong className="text-amber-300">按住左键 / Space</strong> 蓄力拉弓松手即射 ·{' '}
            <strong className="text-slate-200">↑↓ / W·S</strong> 细调仰角 ·{' '}
            <strong className="text-slate-200">P</strong> 暂停 ·{' '}
            <strong className="text-slate-200">Esc</strong> 退出
          </span>
          <span className="md:hidden [@media(pointer:coarse)]:inline">
            操作：按住画面拖动瞄准蓄力 · 松手射出 · 留意风向标
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300/90">
            <span>结算奖牌奖励：+20 ~ +95</span>
            <PixelUiIcon name="honey" size={12} />
            <span>（统一蜜罐币）</span>
          </span>
        </div>
      </div>
    </div>
  );
}
