import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Flag,
  Gauge,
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
import type { CharacterConfig, CharacterSpecies } from '../lib/character';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { rect, shadeHex } from '../lib/pixelRenderer';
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

const CANVAS_W = 640;
const CANVAS_H = 420;

const ROAD_WIDTH = 1080;
const SEGMENT_LENGTH = 200; // 200 world units = 5 meters
const UNITS_PER_METER = 40;
const CAMERA_HEIGHT = 1000;
const CAMERA_DEPTH = 0.84;
const PLAYER_Z_OFFSET = 1080;
const DRAW_DISTANCE = 135;
const RUNWAY_SEGMENTS = 155;
const RUMBLE_LENGTH = 3;

const BEST_STORAGE_KEY = 'dongdong_racer_best_v1';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type TrackId = 'sunset' | 'sakura' | 'cyber';
type GamePhase = 'ready' | 'countdown' | 'playing' | 'paused' | 'finished';
type RaceRank = 'S' | 'A' | 'B' | 'C';

type SceneryKind =
  | 'palm'
  | 'beachSign'
  | 'beachUmbrella'
  | 'sakuraTree'
  | 'torii'
  | 'lantern'
  | 'cyberPylon'
  | 'cyberBillboard'
  | 'turnChevronLeft'
  | 'turnChevronRight';

interface SceneryProp {
  kind: SceneryKind;
  offset: number; // < -1.1 left of road, > 1.1 right of road, 0 = arch spanning road
  scale: number;
  variant: number;
}

interface RoadSegment {
  index: number;
  z1: number;
  z2: number;
  y1: number;
  y2: number;
  curve: number;
  isAlt: boolean;
  isFinish: boolean;
  isStart: boolean;
  isQuarterMark: boolean;
  props: SceneryProp[];
  // Transient per-frame projection cache
  sx1: number;
  sy1: number;
  sw1: number;
  scale1: number;
  sx2: number;
  sy2: number;
  sw2: number;
  scale2: number;
  clipY: number;
  visible: boolean;
}

interface CoinOrb {
  id: number;
  z: number;
  offset: number; // -0.72 .. 0.72
  collected: boolean;
  bobPhase: number;
}

interface RivalKart {
  id: number;
  z: number;
  offset: number; // -0.7 .. 0.7
  targetOffset: number;
  laneTimer: number;
  speed: number;
  species: CharacterSpecies;
  furColor: string;
  bodyColor: string;
  accentColor: string;
  overtaken: boolean;
}

interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
}

const MAX_RACER_FX = 24;
const MAX_RACER_POPUPS = 16;
const MAX_RACER_CONFETTI = 120;

interface ConfettiBit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
}

interface SakuraPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

interface TrackBestEntry {
  bestTimeSec: number;
  bestScore: number;
  bestRank: RaceRank;
}

type RacerBestRecords = Partial<Record<TrackId, TrackBestEntry>>;

interface TrackConfig {
  id: TrackId;
  icon: PixelUiIconName;
  name: string;
  difficultyLabel: string;
  distanceM: number;
  basePrize: number;
  subtitle: string;
  fullLabel: string;
  maxSpeed: number; // world units/sec (normal)
  nitroSpeed: number; // world units/sec (nitro)
  accel: number;
  centrifugal: number;
  rivalCount: number;
  rivalSpeedMin: number;
  rivalSpeedMax: number;
  rivalWeave: boolean;
  coinCount: number;
  sRankTime: number;
  aRankTime: number;
  bRankTime: number;
  // Visual palette
  skyTop: string;
  skyMid: string;
  skyLow: string;
  skyHorizon: string;
  grassLight: string;
  grassDark: string;
  rumbleLight: string;
  rumbleDark: string;
  roadLight: string;
  roadDark: string;
  laneColor: string;
  edgeGlowColor: string | null;
  accentColor: string;
}

interface HudSnapshot {
  trackId: TrackId;
  phase: GamePhase;
  countdownNum: number;
  speedKmh: number;
  distanceM: number;
  targetDistanceM: number;
  elapsedSec: number;
  nitro: number;
  nitroActive: boolean;
  score: number;
  overtakes: number;
  overtakeCombo: number;
  maxCombo: number;
  coinsCollected: number;
  lastCallout: string;
  // Finish summary
  finalRank: RaceRank;
  basePrizeAwarded: number;
  afkNoInputPenalty: boolean;
  rankCoinsBonus: number;
  totalCoinsEarned: number;
  creditFailed: boolean;
  recordSaveFailed: boolean;
  isNewBestTime: boolean;
}

interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  nitro: boolean;
}

interface EngineState {
  trackId: TrackId;
  phase: GamePhase;
  segments: RoadSegment[];
  finishZ: number;
  finishSegIdx: number;
  coins: CoinOrb[];
  rivals: RivalKart[];
  popups: FloatingPopup[];
  fx: PixelfxEffectEntity[];
  koiParticles: KoiParticle[];
  confetti: ConfettiBit[];
  petals: SakuraPetal[];
  exhaustAccum: number;
  finishFireworkAccum: number;
  nextId: number;
  // Player state
  playerZ: number;
  playerX: number; // -1.55 .. +1.55 (road is -1..1)
  speed: number;
  steerVisual: number; // -1 .. +1 smoothed lean
  nitro: number; // 0 .. 100
  nitroActive: boolean;
  nitroVisual: number; // 0 .. 1 smooth transition
  bumpCooldown: number;
  shakeTimer: number;
  shakeIntensity: number;
  skyOffset: number;
  hillPitchOffset: number;
  // Race metrics
  countdownTimer: number;
  countdownLastBeep: number;
  elapsedSec: number;
  visualTime: number;
  score: number;
  overtakes: number;
  overtakeCombo: number;
  maxCombo: number;
  coinsCollected: number;
  lastCallout: string;
  finalRank: RaceRank;
  basePrizeAwarded: number;
  afkNoInputPenalty: boolean;
  manualInputTicks: number;
  nitroUses: number;
  rankCoinsBonus: number;
  totalCoinsEarned: number;
  creditFailed: boolean;
  recordSaveFailed: boolean;
  isNewBestTime: boolean;
  nitroBurstTimer: number;
  finishCelebrationTimer: number;
  endedAtPerfMs: number;
}

// ---------------------------------------------------------------------------
// 3 Progressive Tracks (Easy -> Master)
// ---------------------------------------------------------------------------

const TRACK_ORDER: readonly TrackId[] = ['sunset', 'sakura', 'cyber'];

const TRACK_CONFIGS: Record<TrackId, TrackConfig> = {
  sunset: {
    id: 'sunset',
    icon: 'sunset',
    name: '日落海滨公路',
    difficultyLabel: '入门',
    distanceM: 1500,
    basePrize: 30,
    subtitle: '入门 · 1500m',
    fullLabel: '日落海滨公路 · 入门 · 1500m · +30 蜜罐币',
    maxSpeed: 1960, // 49 m/s (~220 km/h)
    nitroSpeed: 2740, // 68.5 m/s (~310 km/h)
    accel: 1250,
    centrifugal: 0.24,
    rivalCount: 15,
    rivalSpeedMin: 760,
    rivalSpeedMax: 1240,
    rivalWeave: false,
    coinCount: 24,
    sRankTime: 30.5,
    aRankTime: 36.0,
    bRankTime: 44.0,
    skyTop: '#191036',
    skyMid: '#582257',
    skyLow: '#c84b61',
    skyHorizon: '#f59e0b',
    grassLight: '#d99b43',
    grassDark: '#bf8030',
    rumbleLight: '#f8fafc',
    rumbleDark: '#ef4444',
    roadLight: '#3b3c4f',
    roadDark: '#333446',
    laneColor: '#fde68a',
    edgeGlowColor: null,
    accentColor: '#f59e0b',
  },
  sakura: {
    id: 'sakura',
    icon: 'spring',
    name: '樱花山谷盘山道',
    difficultyLabel: '进阶',
    distanceM: 2200,
    basePrize: 55,
    subtitle: '进阶 · 2200m',
    fullLabel: '樱花山谷盘山道 · 进阶 · 2200m · +55 蜜罐币',
    maxSpeed: 2140, // 53.5 m/s (~250 km/h)
    nitroSpeed: 2980, // 74.5 m/s (~348 km/h)
    accel: 1380,
    centrifugal: 0.30,
    rivalCount: 23,
    rivalSpeedMin: 880,
    rivalSpeedMax: 1460,
    rivalWeave: true,
    coinCount: 32,
    sRankTime: 41.0,
    aRankTime: 48.0,
    bRankTime: 56.0,
    skyTop: '#1b1642',
    skyMid: '#4c1d63',
    skyLow: '#b83276',
    skyHorizon: '#fbcfe8',
    grassLight: '#2d6a4f',
    grassDark: '#23553e',
    rumbleLight: '#fff1f2',
    rumbleDark: '#f472b6',
    roadLight: '#333a4f',
    roadDark: '#2b3144',
    laneColor: '#fbcfe8',
    edgeGlowColor: '#f9a8d4',
    accentColor: '#f472b6',
  },
  cyber: {
    id: 'cyber',
    icon: 'sparkle',
    name: '赛博霓虹高架桥',
    difficultyLabel: '大师',
    distanceM: 3000,
    basePrize: 95,
    subtitle: '大师 · 3000m',
    fullLabel: '赛博霓虹高架桥 · 大师 · 3000m · +95 蜜罐币',
    maxSpeed: 2380, // 59.5 m/s (~285 km/h)
    nitroSpeed: 3320, // 83 m/s (~398 km/h)
    accel: 1560,
    centrifugal: 0.34,
    rivalCount: 34,
    rivalSpeedMin: 1020,
    rivalSpeedMax: 1720,
    rivalWeave: true,
    coinCount: 42,
    sRankTime: 50.5,
    aRankTime: 58.5,
    bRankTime: 68.0,
    skyTop: '#040614',
    skyMid: '#0e1338',
    skyLow: '#2b1055',
    skyHorizon: '#701a75',
    grassLight: '#0c132d',
    grassDark: '#080d22',
    rumbleLight: '#22d3ee',
    rumbleDark: '#e879f9',
    roadLight: '#171d33',
    roadDark: '#12172a',
    laneColor: '#67e8f9',
    edgeGlowColor: '#e879f9',
    accentColor: '#22d3ee',
  },
};

const RIVAL_PALETTES: readonly {
  species: CharacterSpecies;
  furColor: string;
  bodyColor: string;
  accentColor: string;
}[] = [
  { species: 'fox', furColor: '#f97316', bodyColor: '#ef4444', accentColor: '#fef08a' },
  { species: 'cat', furColor: '#facc15', bodyColor: '#3b82f6', accentColor: '#bae6fd' },
  { species: 'bunny', furColor: '#f8fafc', bodyColor: '#ec4899', accentColor: '#fbcfe8' },
  { species: 'wolf', furColor: '#94a3b8', bodyColor: '#8b5cf6', accentColor: '#67e8f9' },
  { species: 'bear', furColor: '#b45309', bodyColor: '#10b981', accentColor: '#fde047' },
  { species: 'fox', furColor: '#e11d48', bodyColor: '#06b6d4', accentColor: '#ffffff' },
];

// ---------------------------------------------------------------------------
// Utility Helpers
// ---------------------------------------------------------------------------

const clamp = (v: number, min: number, max: number): number =>
  v < min ? min : v > max ? max : v;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const easeInOut = (a: number, b: number, pct: number): number =>
  a + (b - a) * (-Math.cos(pct * Math.PI) / 2 + 0.5);

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function formatRaceTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const secs = Math.floor(rem);
  const cs = Math.floor((rem - secs) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function loadRacerBest(): RacerBestRecords {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: RacerBestRecords = {};
    for (const id of TRACK_ORDER) {
      const entry = (parsed as Record<string, unknown>)[id];
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const t = typeof obj.bestTimeSec === 'number' && Number.isFinite(obj.bestTimeSec) && obj.bestTimeSec > 0 ? obj.bestTimeSec : 0;
      const s = typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore) ? Math.max(0, Math.floor(obj.bestScore)) : 0;
      const r: RaceRank =
        obj.bestRank === 'S' || obj.bestRank === 'A' || obj.bestRank === 'B' || obj.bestRank === 'C'
          ? obj.bestRank
          : 'C';
      if (t > 0) {
        out[id] = { bestTimeSec: t, bestScore: s, bestRank: r };
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveRacerBest(records: RacerBestRecords): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(records));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {
        // ignore dispatch errors
      }
    }
    return true;
  } catch {
    // ignore storage errors
    return false;
  }
}

function rankOrder(rank: RaceRank): number {
  if (rank === 'S') return 4;
  if (rank === 'A') return 3;
  if (rank === 'B') return 2;
  return 1;
}

const RACER_RANK_STYLES: Readonly<
  Record<RaceRank, { badgeClass: string; subtitle: string }>
> = {
  S: {
    badgeClass: 'from-amber-300 via-yellow-200 to-orange-400 text-slate-950 border-yellow-200',
    subtitle: '光速传奇',
  },
  A: {
    badgeClass: 'from-sky-300 via-cyan-200 to-blue-400 text-slate-950 border-sky-200',
    subtitle: '弯道王牌',
  },
  B: {
    badgeClass: 'from-emerald-300 via-teal-200 to-green-400 text-slate-950 border-emerald-200',
    subtitle: '稳健车手',
  },
  C: {
    badgeClass: 'from-rose-400 via-pink-300 to-rose-500 text-slate-950 border-rose-200',
    subtitle: '顺利完赛',
  },
};

// ---------------------------------------------------------------------------
// Track & Entity Builder
// ---------------------------------------------------------------------------

function buildTrackData(trackId: TrackId): {
  segments: RoadSegment[];
  finishSegIdx: number;
  finishZ: number;
  coins: CoinOrb[];
  rivals: RivalKart[];
  petals: SakuraPetal[];
} {
  const cfg = TRACK_CONFIGS[trackId];
  const finishSegIdx = Math.round((cfg.distanceM * UNITS_PER_METER) / SEGMENT_LENGTH);
  const totalSegments = finishSegIdx + RUNWAY_SEGMENTS;
  const finishZ = finishSegIdx * SEGMENT_LENGTH;

  // 1. Build segment geometry (curves + rolling hills)
  const curves = new Float32Array(totalSegments);
  const heights = new Float32Array(totalSegments + 1);

  const addCurveSection = (start: number, enter: number, hold: number, leave: number, curveVal: number) => {
    for (let i = 0; i < enter; i++) {
      const idx = start + i;
      if (idx < totalSegments) curves[idx] = easeInOut(0, curveVal, i / Math.max(1, enter));
    }
    for (let i = 0; i < hold; i++) {
      const idx = start + enter + i;
      if (idx < totalSegments) curves[idx] = curveVal;
    }
    for (let i = 0; i < leave; i++) {
      const idx = start + enter + hold + i;
      if (idx < totalSegments) curves[idx] = easeInOut(curveVal, 0, i / Math.max(1, leave));
    }
  };

  const addHillSection = (start: number, length: number, deltaY: number) => {
    const startY = heights[clamp(start, 0, totalSegments)];
    for (let i = 0; i <= length; i++) {
      const idx = start + i;
      if (idx <= totalSegments) {
        heights[idx] = easeInOut(startY, startY + deltaY, i / Math.max(1, length));
      }
    }
    const endY = startY + deltaY;
    for (let i = start + length + 1; i <= totalSegments; i++) {
      heights[i] = endY;
    }
  };

  if (trackId === 'sunset') {
    // Wide forgiving coastal sweepers & gentle ocean dunes
    addCurveSection(22, 12, 24, 14, 1.8);
    addCurveSection(82, 14, 26, 14, -2.1);
    addCurveSection(148, 12, 20, 12, 2.3);
    addCurveSection(205, 14, 26, 14, -1.9);
    addCurveSection(262, 10, 14, 10, 1.5);

    addHillSection(35, 36, 420);
    addHillSection(75, 40, -420);
    addHillSection(140, 38, 520);
    addHillSection(184, 42, -520);
    addHillSection(240, 32, 340);
    addHillSection(274, 26, -340);
  } else if (trackId === 'sakura') {
    // Sweeping mountain S-curves & scenic sakura valley crests
    addCurveSection(20, 12, 20, 12, 2.6);
    addCurveSection(66, 10, 22, 10, -3.1);
    addCurveSection(118, 12, 24, 12, 3.4);
    addCurveSection(170, 10, 18, 10, -2.8);
    addCurveSection(212, 10, 24, 12, -3.5);
    addCurveSection(268, 12, 28, 12, 3.6);
    addCurveSection(330, 10, 22, 10, -3.2);
    addCurveSection(382, 10, 22, 12, 2.7);

    addHillSection(26, 36, 660);
    addHillSection(68, 42, -500);
    addHillSection(122, 40, 740);
    addHillSection(170, 44, -840);
    addHillSection(236, 42, 720);
    addHillSection(286, 44, -680);
    addHillSection(352, 38, 580);
    addHillSection(394, 40, -680);
  } else {
    // Cyber neon high-speed technical overpass & double-apex chicanes
    addCurveSection(18, 10, 24, 10, -3.4);
    addCurveSection(66, 10, 22, 10, 4.1);
    addCurveSection(114, 10, 20, 10, -4.4);
    addCurveSection(162, 12, 28, 12, 4.6);
    addCurveSection(222, 10, 20, 10, -3.8);
    addCurveSection(270, 10, 26, 10, -4.7);
    addCurveSection(328, 10, 28, 10, 4.8);
    addCurveSection(388, 10, 22, 10, -4.2);
    addCurveSection(440, 10, 26, 10, 4.5);
    addCurveSection(498, 10, 24, 10, -4.0);
    addCurveSection(548, 10, 20, 10, 3.2);

    addHillSection(22, 34, 860);
    addHillSection(62, 38, -760);
    addHillSection(118, 40, 920);
    addHillSection(166, 44, -920);
    addHillSection(232, 38, 820);
    addHillSection(278, 42, -880);
    addHillSection(340, 44, 960);
    addHillSection(394, 46, -900);
    addHillSection(460, 40, 780);
    addHillSection(508, 42, -880);
  }

  // 2. Build segments & place roadside scenery props
  const segments: RoadSegment[] = [];
  const quarterStep = Math.floor(finishSegIdx / 4);

  for (let i = 0; i < totalSegments; i++) {
    const props: SceneryProp[] = [];
    const segCurve = curves[i];

    // Turn chevron warning signs on outer edge of sharper curves
    if (Math.abs(segCurve) >= 2.2 && i % 9 === 0 && i < finishSegIdx - 6) {
      if (segCurve > 0) {
        props.push({ kind: 'turnChevronRight', offset: -1.32, scale: 0.95, variant: 0 });
      } else {
        props.push({ kind: 'turnChevronLeft', offset: 1.32, scale: 0.95, variant: 0 });
      }
    }

    // Track-themed roadside scenery
    if (trackId === 'sunset') {
      if (i % 7 === 0) {
        props.push({ kind: 'palm', offset: -1.48 - deterministicRand(i * 3.1) * 0.6, scale: 0.95 + deterministicRand(i * 1.7) * 0.3, variant: i % 2 });
      }
      if (i % 7 === 3) {
        props.push({ kind: 'palm', offset: 1.48 + deterministicRand(i * 4.3) * 0.6, scale: 0.95 + deterministicRand(i * 2.1) * 0.3, variant: (i + 1) % 2 });
      }
      if (i % 26 === 10 && i > 12) {
        props.push({ kind: 'beachUmbrella', offset: i % 52 === 10 ? -2.05 : 2.05, scale: 0.9, variant: i % 3 });
      }
      if (i % 34 === 16 && i > 14 && i < finishSegIdx - 10) {
        props.push({ kind: 'beachSign', offset: i % 68 === 16 ? 1.55 : -1.55, scale: 0.95, variant: i % 3 });
      }
    } else if (trackId === 'sakura') {
      if (i % 6 === 0) {
        props.push({ kind: 'sakuraTree', offset: -1.52 - deterministicRand(i * 2.7) * 0.55, scale: 0.95 + deterministicRand(i * 1.3) * 0.35, variant: i % 3 });
      }
      if (i % 6 === 3) {
        props.push({ kind: 'sakuraTree', offset: 1.52 + deterministicRand(i * 5.1) * 0.55, scale: 0.95 + deterministicRand(i * 1.9) * 0.35, variant: (i + 1) % 3 });
      }
      if (i % 16 === 8) {
        props.push({ kind: 'lantern', offset: -1.32, scale: 0.85, variant: 0 });
        props.push({ kind: 'lantern', offset: 1.32, scale: 0.85, variant: 1 });
      }
      if (i > 30 && i < finishSegIdx - 30 && i % 95 === 0) {
        props.push({ kind: 'torii', offset: 0, scale: 1.0, variant: 0 });
      }
    } else {
      // Cyber highway pylons & holographic billboards
      if (i % 6 === 0) {
        props.push({ kind: 'cyberPylon', offset: -1.36, scale: 1.05, variant: i % 2 });
        props.push({ kind: 'cyberPylon', offset: 1.36, scale: 1.05, variant: (i + 1) % 2 });
      }
      if (i % 24 === 12 && i > 10 && i < finishSegIdx - 8) {
        props.push({
          kind: 'cyberBillboard',
          offset: i % 48 === 12 ? -1.9 : 1.9,
          scale: 1.05,
          variant: Math.floor(i / 24) % 3,
        });
      }
    }

    segments.push({
      index: i,
      z1: i * SEGMENT_LENGTH,
      z2: (i + 1) * SEGMENT_LENGTH,
      y1: heights[i],
      y2: heights[i + 1],
      curve: segCurve,
      isAlt: Math.floor(i / RUMBLE_LENGTH) % 2 === 1,
      isFinish: i === finishSegIdx,
      isStart: i === 6,
      isQuarterMark: i > 0 && i < finishSegIdx - 12 && quarterStep > 0 && i % quarterStep === 0,
      props,
      sx1: 0,
      sy1: 0,
      sw1: 0,
      scale1: 0,
      sx2: 0,
      sy2: 0,
      sw2: 0,
      scale2: 0,
      clipY: CANVAS_H,
      visible: false,
    });
  }

  // 3. Spawn golden Honey Coin orbs in inviting 3-orb lines along racing paths
  const coins: CoinOrb[] = [];
  let coinId = 1;
  const groupCount = Math.max(4, Math.floor(cfg.coinCount / 3));
  const usableStartSeg = 20;
  const usableEndSeg = finishSegIdx - 14;
  for (let g = 0; g < groupCount; g++) {
    const baseSeg = Math.floor(lerp(usableStartSeg, usableEndSeg, (g + 0.5) / groupCount));
    const curveHint = curves[clamp(baseSeg, 0, totalSegments - 1)];
    // Place coins nicely toward the inside/apex of curves or alternating lanes
    let laneOffset = 0;
    if (Math.abs(curveHint) > 1.5) {
      laneOffset = curveHint > 0 ? 0.45 : -0.45;
    } else {
      laneOffset = [-0.54, 0, 0.54][g % 3];
    }
    for (let k = 0; k < 3; k++) {
      const segIdx = baseSeg + k * 3;
      if (segIdx >= finishSegIdx - 4) continue;
      coins.push({
        id: coinId++,
        z: segIdx * SEGMENT_LENGTH + 100,
        offset: clamp(laneOffset + (k - 1) * (curveHint * 0.04), -0.68, 0.68),
        collected: false,
        bobPhase: (g * 1.1 + k * 0.7) % (Math.PI * 2),
      });
    }
  }

  // 4. Spawn rival furry karts spread fairly along the highway
  const rivals: RivalKart[] = [];
  const lanes = [-0.58, 0.0, 0.58];
  for (let r = 0; r < cfg.rivalCount; r++) {
    const t = (r + 0.4) / cfg.rivalCount;
    const z = Math.round(lerp(24 * SEGMENT_LENGTH, finishZ - 14 * SEGMENT_LENGTH, t));
    const laneIdx = Math.floor(deterministicRand(r * 13.7 + trackId.length * 7) * 3) % 3;
    const offset = lanes[laneIdx];
    const pal = RIVAL_PALETTES[r % RIVAL_PALETTES.length];
    const spd = lerp(cfg.rivalSpeedMin, cfg.rivalSpeedMax, deterministicRand(r * 19.3 + 5));
    rivals.push({
      id: r + 1,
      z,
      offset,
      targetOffset: offset,
      laneTimer: 1.8 + deterministicRand(r * 7.7) * 3.5,
      speed: spd,
      species: pal.species,
      furColor: pal.furColor,
      bodyColor: pal.bodyColor,
      accentColor: pal.accentColor,
      overtaken: false,
    });
  }

  // 5. Sakura drifting petals
  const petals: SakuraPetal[] = [];
  if (trackId === 'sakura') {
    for (let p = 0; p < 28; p++) {
      petals.push({
        x: deterministicRand(p * 11.3) * CANVAS_W,
        y: deterministicRand(p * 23.7) * CANVAS_H,
        vx: -28 - deterministicRand(p * 5.9) * 38,
        vy: 18 + deterministicRand(p * 9.1) * 28,
        size: p % 3 === 0 ? 4 : 3,
        phase: deterministicRand(p * 17.1) * Math.PI * 2,
      });
    }
  }

  return { segments, finishSegIdx, finishZ, coins, rivals, petals };
}

function createInitialEngine(trackId: TrackId): EngineState {
  const cfg = TRACK_CONFIGS[trackId];
  const built = buildTrackData(trackId);
  return {
    trackId,
    phase: 'ready',
    segments: built.segments,
    finishZ: built.finishZ,
    finishSegIdx: built.finishSegIdx,
    coins: built.coins,
    rivals: built.rivals,
    popups: [],
    fx: [],
    koiParticles: [],
    confetti: [],
    petals: built.petals,
    exhaustAccum: 0,
    finishFireworkAccum: 0,
    nextId: 1000,
    playerZ: PLAYER_Z_OFFSET + 200,
    playerX: 0,
    speed: 0,
    steerVisual: 0,
    nitro: 42,
    nitroActive: false,
    nitroVisual: 0,
    bumpCooldown: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    skyOffset: 0,
    hillPitchOffset: 0,
    countdownTimer: 0,
    countdownLastBeep: 4,
    elapsedSec: 0,
    visualTime: 0,
    score: 0,
    overtakes: 0,
    overtakeCombo: 0,
    maxCombo: 0,
    coinsCollected: 0,
    lastCallout: `准备出发！${cfg.name}（${cfg.distanceM}m）`,
    finalRank: 'B',
    basePrizeAwarded: 0,
    afkNoInputPenalty: false,
    manualInputTicks: 0,
    nitroUses: 0,
    rankCoinsBonus: 0,
    totalCoinsEarned: 0,
    creditFailed: false,
    recordSaveFailed: false,
    isNewBestTime: false,
    nitroBurstTimer: 0,
    finishCelebrationTimer: 0,
    endedAtPerfMs: 0,
  };
}

// ---------------------------------------------------------------------------
// Canvas Pixel-Art Drawing Primitives (ZERO blur shadows!)
// ---------------------------------------------------------------------------

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

const racerSkyGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedRacerSkyGrad(
  ctx: CanvasRenderingContext2D,
  cfg: TrackConfig
): CanvasGradient {
  let map = racerSkyGradCache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    racerSkyGradCache.set(ctx, map);
  }
  const key = `sky:${cfg.id}`;
  let grad = map.get(key);
  if (!grad) {
    grad = ctx.createLinearGradient(0, 0, 0, 1);
    grad.addColorStop(0, cfg.skyTop);
    grad.addColorStop(0.45, cfg.skyMid);
    grad.addColorStop(0.82, cfg.skyLow);
    grad.addColorStop(1, cfg.skyHorizon);
    map.set(key, grad);
  }
  return grad;
}

function drawSkyAndParallax(
  ctx: CanvasRenderingContext2D,
  cfg: TrackConfig,
  horizonY: number,
  skyOffset: number,
  nowSec: number
): void {
  const hy = Math.round(clamp(horizonY, 130, 240));

  // Stepped retro sky gradient (cached unit-height gradient scaled to hy + 16)
  ctx.save();
  try {
    ctx.scale(1, hy + 16);
    ctx.fillStyle = getCachedRacerSkyGrad(ctx, cfg);
    ctx.fillRect(0, 0, CANVAS_W, (hy + 20) / (hy + 16));
  } finally {
    ctx.restore();
  }

  // Subtle retro pixel dither bands in upper sky
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 14; y < hy - 20; y += 22) {
    ctx.fillRect(0, y, CANVAS_W, 2);
  }

  // Twinkling pixel stars for twilight/night tracks
  const starCount = cfg.id === 'cyber' ? 42 : cfg.id === 'sakura' ? 24 : 16;
  for (let i = 0; i < starCount; i++) {
    const sx = ((deterministicRand(i * 19.1) * CANVAS_W - skyOffset * 0.12) % CANVAS_W + CANVAS_W) % CANVAS_W;
    const sy = 10 + deterministicRand(i * 31.7) * (hy * 0.56);
    const twinkle = Math.sin(nowSec * (2.5 + (i % 4)) + i * 2.1);
    if (twinkle < -0.4) continue;
    const col = cfg.id === 'cyber' && i % 3 === 0 ? '#67e8f9' : cfg.id === 'sakura' && i % 3 === 0 ? '#fbcfe8' : '#fef9c3';
    rect(ctx, sx, sy, 2, 2, col);
    if (twinkle > 0.72 && i % 4 === 0) {
      rect(ctx, sx - 2, sy, 6, 2, '#ffffff');
      rect(ctx, sx, sy - 2, 2, 6, '#ffffff');
    }
  }

  if (cfg.id === 'sunset') {
    // Classic OutRun striped pixel sunset sun
    const sunX = Math.round(((CANVAS_W * 0.54 - skyOffset * 0.22) % (CANVAS_W + 220) + (CANVAS_W + 220)) % (CANVAS_W + 220) - 110);
    const sunY = hy - 26;
    const sunR = 46;
    for (let dy = -sunR; dy <= sunR; dy += 2) {
      const yPos = sunY + dy;
      if (yPos >= hy + 4) continue;
      // Retro horizontal scan-slice gaps near bottom of sun
      if (dy > 8 && Math.floor(dy / 4) % 2 === 1) continue;
      const span = Math.floor(Math.sqrt(Math.max(0, sunR * sunR - dy * dy)));
      const t = (dy + sunR) / (sunR * 2);
      const col = t < 0.35 ? '#fef08a' : t < 0.68 ? '#fbbf24' : '#f97316';
      ctx.fillStyle = col;
      ctx.fillRect(sunX - span, yPos, span * 2, 2);
    }

    // Distant twilight coastal mountain ridge (parallax layer 1)
    const wrapW = 640;
    const shift1 = ((skyOffset * 0.45) % wrapW + wrapW) % wrapW;
    ctx.fillStyle = '#3b1d52';
    for (let rep = -1; rep <= 1; rep++) {
      const ox = rep * wrapW - shift1;
      for (let x = 0; x < wrapW; x += 8) {
        const h =
          18 +
          Math.sin((x / wrapW) * Math.PI * 2 * 2) * 16 +
          Math.cos((x / wrapW) * Math.PI * 2 * 5 + 1.2) * 9;
        ctx.fillRect(Math.round(ox + x), Math.round(hy - h), 8, Math.round(h + 6));
      }
    }

    // Sparkling sunset ocean strip along horizon
    rect(ctx, 0, hy - 8, CANVAS_W, 12, '#1d4ed8');
    rect(ctx, 0, hy - 4, CANVAS_W, 8, '#0284c7');
    // Sun reflection glints on ocean
    for (let g = 0; g < 7; g++) {
      const rw = 54 - g * 6;
      const rx = sunX - rw / 2 + Math.sin(nowSec * 6 + g) * 4;
      rect(ctx, rx, hy - 6 + g * 2, rw, 2, g % 2 === 0 ? '#fde047' : '#fb923c');
    }
  } else if (cfg.id === 'sakura') {
    // Glowing full pastel moon
    const moonX = Math.round(((CANVAS_W * 0.68 - skyOffset * 0.18) % (CANVAS_W + 180) + (CANVAS_W + 180)) % (CANVAS_W + 180) - 90);
    const moonY = hy - 74;
    const moonR = 28;
    for (let dy = -moonR; dy <= moonR; dy += 2) {
      const span = Math.floor(Math.sqrt(Math.max(0, moonR * moonR - dy * dy)));
      ctx.fillStyle = '#fff1f2';
      ctx.fillRect(moonX - span, moonY + dy, span * 2, 2);
    }
    rect(ctx, moonX - 10, moonY - 8, 8, 6, '#fce7f3');
    rect(ctx, moonX + 6, moonY + 4, 10, 6, '#fbcfe8');

    // Iconic Mount Fuji / snow-capped silhouette (slow parallax)
    const fujiX = Math.round(((CANVAS_W * 0.36 - skyOffset * 0.32) % (CANVAS_W + 300) + (CANVAS_W + 300)) % (CANVAS_W + 300) - 150);
    for (let row = 0; row < 64; row += 2) {
      const halfW = 14 + row * 1.9;
      ctx.fillStyle = row < 18 ? '#f8fafc' : '#312e81';
      ctx.fillRect(Math.round(fujiX - halfW), Math.round(hy - 64 + row), Math.round(halfW * 2), 2);
    }

    // Rolling sakura valley hills (parallax layer 2)
    const wrapW = 640;
    const shift2 = ((skyOffset * 0.65) % wrapW + wrapW) % wrapW;
    for (let rep = -1; rep <= 1; rep++) {
      const ox = rep * wrapW - shift2;
      for (let x = 0; x < wrapW; x += 8) {
        const h =
          16 +
          Math.sin((x / wrapW) * Math.PI * 2 * 3 + 0.5) * 14 +
          Math.sin((x / wrapW) * Math.PI * 2 * 7) * 5;
        ctx.fillStyle = '#4c1d63';
        ctx.fillRect(Math.round(ox + x), Math.round(hy - h), 8, Math.round(h + 6));
        ctx.fillStyle = '#f472b6';
        ctx.fillRect(Math.round(ox + x), Math.round(hy - h), 8, 2);
      }
    }
  } else {
    // Cyber Neon Synthwave Metropolis Skyline
    const wrapW = 640;
    const shiftFar = ((skyOffset * 0.38) % wrapW + wrapW) % wrapW;
    const shiftNear = ((skyOffset * 0.72) % wrapW + wrapW) % wrapW;

    // Distant purple synthwave sun/ring
    const ringX = Math.round(((CANVAS_W * 0.5 - skyOffset * 0.16) % (CANVAS_W + 200) + (CANVAS_W + 200)) % (CANVAS_W + 200) - 100);
    const ringY = hy - 34;
    for (let dy = -38; dy <= 38; dy += 2) {
      if (ringY + dy > hy) continue;
      if (dy > 4 && Math.floor(dy / 4) % 2 === 0) continue;
      const span = Math.floor(Math.sqrt(Math.max(0, 38 * 38 - dy * dy)));
      ctx.fillStyle = dy < -10 ? '#e879f9' : dy < 12 ? '#a855f7' : '#22d3ee';
      ctx.fillRect(ringX - span, ringY + dy, span * 2, 2);
    }

    // Far cyber skyline silhouettes
    for (let rep = -1; rep <= 1; rep++) {
      const ox = rep * wrapW - shiftFar;
      for (let b = 0; b < 20; b++) {
        const bx = ox + b * 32;
        const bh = 24 + Math.floor(deterministicRand(b * 9.7) * 56);
        const bw = 24 + (b % 3) * 4;
        rect(ctx, bx, hy - bh, bw, bh + 6, '#13183d');
        rect(ctx, bx, hy - bh, bw, 2, b % 2 === 0 ? '#38bdf8' : '#e879f9');
      }
    }

    // Near neon skyscraper layer with pixel windows
    for (let rep = -1; rep <= 1; rep++) {
      const ox = rep * wrapW - shiftNear;
      for (let b = 0; b < 16; b++) {
        const bx = ox + b * 40 + 4;
        const bh = 18 + Math.floor(deterministicRand(b * 17.3 + 2) * 44);
        const bw = 28;
        rect(ctx, bx, hy - bh, bw, bh + 6, '#090d24');
        rect(ctx, bx, hy - bh, bw, 2, b % 2 === 0 ? '#22d3ee' : '#f472b6');
        // Lit pixel windows
        const winCol = b % 3 === 0 ? '#22d3ee' : b % 3 === 1 ? '#f472b6' : '#fde047';
        for (let wy = hy - bh + 6; wy < hy - 4; wy += 6) {
          for (let wx = bx + 4; wx < bx + bw - 6; wx += 6) {
            if (deterministicRand(wx * 0.31 + wy * 0.77) > 0.42) {
              rect(ctx, wx, wy, 3, 3, winCol);
            }
          }
        }
      }
    }

    // Neon horizon laser line
    rect(ctx, 0, hy - 2, CANVAS_W, 3, '#22d3ee');
  }
}

function drawScenerySprite(
  ctx: CanvasRenderingContext2D,
  prop: SceneryProp,
  screenX: number,
  screenY: number,
  spriteScale: number,
  nowSec: number
): void {
  const s = spriteScale * prop.scale;
  if (s < 0.055) return;
  const cx = Math.round(screenX);
  const by = Math.round(screenY);

  if (prop.kind === 'palm') {
    const trunkH = Math.round(112 * s);
    const trunkW = Math.max(2, Math.round(10 * s));
    const lean = (prop.offset < 0 ? 1 : -1) * Math.round(18 * s);
    // Curved segmented trunk
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      const f = k / steps;
      const sx = cx + Math.round(lean * f * f);
      const sy = by - Math.round((k + 1) * (trunkH / steps));
      const sw = Math.max(2, Math.round(trunkW * (1 - f * 0.35)));
      const sh = Math.max(2, Math.ceil(trunkH / steps) + 1);
      rect(ctx, sx - sw / 2, sy, sw, sh, k % 2 === 0 ? '#78350f' : '#92400e');
    }
    // Palm canopy crown
    const topX = cx + lean;
    const topY = by - trunkH;
    const fw = Math.round(44 * s);
    const fh = Math.max(3, Math.round(11 * s));
    // Dark fronds + golden-green sunlit fronds
    rect(ctx, topX - fw, topY - fh * 0.4, fw * 2, fh, '#15803d');
    rect(ctx, topX - fw * 0.85, topY - fh * 1.1, fw * 1.7, fh, '#22c55e');
    rect(ctx, topX - fw * 0.45, topY - fh * 1.6, fw * 0.9, fh * 0.8, '#84cc16');
    // Drooping tips
    rect(ctx, topX - fw * 1.05, topY + fh * 0.3, Math.max(3, Math.round(14 * s)), fh, '#166534');
    rect(ctx, topX + fw * 0.72, topY + fh * 0.3, Math.max(3, Math.round(14 * s)), fh, '#166534');
    // Coconuts
    if (s > 0.18) {
      const cr = Math.max(2, Math.round(5 * s));
      rect(ctx, topX - cr, topY + 1, cr, cr, '#451a03');
      rect(ctx, topX + 2, topY + 2, cr, cr, '#451a03');
    }
    return;
  }

  if (prop.kind === 'beachUmbrella') {
    const h = Math.round(52 * s);
    const w = Math.round(48 * s);
    const poleW = Math.max(2, Math.round(4 * s));
    rect(ctx, cx - poleW / 2, by - h, poleW, h, '#e2e8f0');
    const colA = prop.variant === 0 ? '#f43f5e' : prop.variant === 1 ? '#38bdf8' : '#f59e0b';
    rect(ctx, cx - w / 2, by - h - Math.round(10 * s), w, Math.max(4, Math.round(14 * s)), colA);
    rect(ctx, cx - w * 0.25, by - h - Math.round(12 * s), w * 0.5, Math.max(3, Math.round(14 * s)), '#ffffff');
    return;
  }

  if (prop.kind === 'beachSign') {
    const postH = Math.round(48 * s);
    const boardW = Math.round(52 * s);
    const boardH = Math.round(26 * s);
    const postW = Math.max(2, Math.round(5 * s));
    rect(ctx, cx - postW / 2, by - postH, postW, postH, '#78350f');
    rect(ctx, cx - boardW / 2 - 2, by - postH - boardH - 2, boardW + 4, boardH + 4, '#0f172a');
    rect(ctx, cx - boardW / 2, by - postH - boardH, boardW, boardH, '#fef3c7');
    rect(ctx, cx - boardW / 2 + 2, by - postH - boardH + 2, boardW - 4, Math.max(2, Math.round(6 * s)), '#f59e0b');
    rect(ctx, cx - boardW * 0.3, by - postH - boardH * 0.4, boardW * 0.6, Math.max(2, Math.round(4 * s)), '#0284c7');
    return;
  }

  if (prop.kind === 'sakuraTree') {
    const trunkH = Math.round(92 * s);
    const trunkW = Math.max(3, Math.round(14 * s));
    rect(ctx, cx - trunkW / 2, by - trunkH * 0.65, trunkW, trunkH * 0.65, '#4a2511');
    rect(ctx, cx - trunkW * 0.25, by - trunkH * 0.65, Math.max(2, trunkW * 0.35), trunkH * 0.65, '#6b3a1e');
    // Layered 3-tone sakura blossom canopy
    const cw = Math.round(74 * s);
    const ch = Math.round(44 * s);
    const topY = by - trunkH;
    rect(ctx, cx - cw * 0.52, topY + ch * 0.15, cw * 1.04, ch * 0.65, '#db2777');
    rect(ctx, cx - cw * 0.46, topY, cw * 0.92, ch * 0.72, '#f472b6');
    rect(ctx, cx - cw * 0.34, topY - ch * 0.22, cw * 0.68, ch * 0.52, '#fbcfe8');
    rect(ctx, cx - cw * 0.18, topY - ch * 0.28, cw * 0.36, ch * 0.22, '#fff1f2');
    return;
  }

  if (prop.kind === 'lantern') {
    const h = Math.round(42 * s);
    const w = Math.max(4, Math.round(14 * s));
    rect(ctx, cx - w * 0.6, by - Math.max(3, Math.round(8 * s)), w * 1.2, Math.max(3, Math.round(8 * s)), '#64748b');
    rect(ctx, cx - w * 0.3, by - h * 0.7, w * 0.6, h * 0.6, '#94a3b8');
    rect(ctx, cx - w * 0.55, by - h * 0.92, w * 1.1, Math.max(4, Math.round(12 * s)), '#fef08a');
    rect(ctx, cx - w * 0.85, by - h, w * 1.7, Math.max(3, Math.round(6 * s)), '#475569');
    return;
  }

  if (prop.kind === 'cyberPylon') {
    const h = Math.round(122 * s);
    const w = Math.max(3, Math.round(12 * s));
    const neonCol = prop.variant === 0 ? '#22d3ee' : '#e879f9';
    const pulse = Math.floor(nowSec * 8 + prop.variant) % 2 === 0;
    rect(ctx, cx - w * 0.7, by - h, w * 1.4, h, '#0f172a');
    rect(ctx, cx - w * 0.45, by - h + 2, w * 0.9, h - 2, '#1e293b');
    // Vertical neon strip
    rect(ctx, cx - Math.max(1, Math.round(w * 0.22)), by - h + 4, Math.max(2, Math.round(w * 0.44)), h - 8, neonCol);
    // Glowing top beacon
    const capW = Math.round(24 * s);
    const capH = Math.max(3, Math.round(8 * s));
    rect(ctx, cx - capW / 2, by - h - capH * 0.4, capW, capH, pulse ? '#ffffff' : neonCol);
    return;
  }

  if (prop.kind === 'cyberBillboard') {
    const postH = Math.round(54 * s);
    const bw = Math.round(84 * s);
    const bh = Math.round(42 * s);
    const borderCol = prop.variant === 0 ? '#22d3ee' : prop.variant === 1 ? '#e879f9' : '#facc15';
    const postW = Math.max(2, Math.round(6 * s));
    rect(ctx, cx - bw * 0.3, by - postH, postW, postH, '#334155');
    rect(ctx, cx + bw * 0.3 - postW, by - postH, postW, postH, '#334155');
    rect(ctx, cx - bw / 2 - 2, by - postH - bh - 2, bw + 4, bh + 4, borderCol);
    rect(ctx, cx - bw / 2, by - postH - bh, bw, bh, '#090d24');
    // Abstract neon pixel bars inside billboard
    rect(ctx, cx - bw * 0.38, by - postH - bh * 0.72, bw * 0.76, Math.max(2, Math.round(6 * s)), borderCol);
    rect(ctx, cx - bw * 0.28, by - postH - bh * 0.42, bw * 0.56, Math.max(2, Math.round(5 * s)), '#ffffff');
    return;
  }

  if (prop.kind === 'turnChevronLeft' || prop.kind === 'turnChevronRight') {
    const postH = Math.round(32 * s);
    const bw = Math.round(34 * s);
    const bh = Math.round(28 * s);
    const blink = Math.floor(nowSec * 10) % 2 === 0;
    rect(ctx, cx - Math.max(2, Math.round(3 * s)), by - postH, Math.max(2, Math.round(6 * s)), postH, '#64748b');
    rect(ctx, cx - bw / 2 - 2, by - postH - bh - 2, bw + 4, bh + 4, '#0f172a');
    rect(ctx, cx - bw / 2, by - postH - bh, bw, bh, blink ? '#facc15' : '#f59e0b');
    // Crisp arrow chevrons
    const dir = prop.kind === 'turnChevronRight' ? 1 : -1;
    const ay = by - postH - bh * 0.5;
    const barH = Math.max(2, Math.round(4 * s));
    const aw = Math.max(3, Math.round(10 * s));
    rect(ctx, cx - aw * 0.4, ay - barH * 1.4, aw, barH, '#0f172a');
    rect(ctx, cx - aw * 0.4 + dir * Math.round(4 * s), ay - barH * 0.4, aw, barH, '#0f172a');
    rect(ctx, cx - aw * 0.4, ay + barH * 0.6, aw, barH, '#0f172a');
  }
}

function drawToriiArch(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  groundY: number,
  roadHalfW: number,
  spriteScale: number
): void {
  if (spriteScale < 0.05) return;
  const pillarSpan = roadHalfW * 1.24;
  const pillarW = Math.max(3, Math.round(18 * spriteScale));
  const archH = Math.round(158 * spriteScale);
  const topY = groundY - archH;

  // Vermilion pillars
  rect(ctx, centerX - pillarSpan - pillarW / 2, topY, pillarW, archH, '#dc2626');
  rect(ctx, centerX + pillarSpan - pillarW / 2, topY, pillarW, archH, '#dc2626');
  // Black stone bases
  const baseH = Math.max(3, Math.round(16 * spriteScale));
  rect(ctx, centerX - pillarSpan - pillarW * 0.7, groundY - baseH, pillarW * 1.4, baseH, '#1e293b');
  rect(ctx, centerX + pillarSpan - pillarW * 0.7, groundY - baseH, pillarW * 1.4, baseH, '#1e293b');

  // Lower crossbeam (nuki)
  const beamH = Math.max(3, Math.round(14 * spriteScale));
  rect(ctx, centerX - pillarSpan * 1.12, topY + Math.round(24 * spriteScale), pillarSpan * 2.24, beamH, '#ef4444');
  // Upper lintel (kasagi) with dark roof cap
  const topBeamW = pillarSpan * 2.48;
  const topBeamH = Math.max(4, Math.round(18 * spriteScale));
  rect(ctx, centerX - topBeamW / 2, topY - topBeamH * 0.3, topBeamW, topBeamH, '#dc2626');
  rect(ctx, centerX - topBeamW * 0.52, topY - topBeamH * 0.6, topBeamW * 1.04, Math.max(3, Math.round(8 * spriteScale)), '#0f172a');
  // Center golden tablet
  const tabW = Math.max(4, Math.round(20 * spriteScale));
  const tabH = Math.max(4, Math.round(24 * spriteScale));
  rect(ctx, centerX - tabW / 2, topY + Math.round(6 * spriteScale), tabW, tabH, '#0f172a');
  rect(ctx, centerX - tabW * 0.32, topY + Math.round(10 * spriteScale), tabW * 0.64, tabH * 0.65, '#facc15');
}

function drawCheckeredArch(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  groundY: number,
  roadHalfW: number,
  spriteScale: number,
  label: string,
  accentColor: string
): void {
  if (spriteScale < 0.045) return;
  const span = roadHalfW * 1.18;
  const pillarW = Math.max(3, Math.round(18 * spriteScale));
  const archH = Math.round(154 * spriteScale);
  const topY = groundY - archH;
  const bannerH = Math.max(8, Math.round(34 * spriteScale));

  // Left & right steel truss pillars
  rect(ctx, centerX - span - pillarW / 2, topY, pillarW, archH, '#1e293b');
  rect(ctx, centerX + span - pillarW / 2, topY, pillarW, archH, '#1e293b');
  rect(ctx, centerX - span - pillarW * 0.25, topY + 2, Math.max(2, pillarW * 0.5), archH - 4, accentColor);
  rect(ctx, centerX + span - pillarW * 0.25, topY + 2, Math.max(2, pillarW * 0.5), archH - 4, accentColor);

  // Banner frame
  const bw = span * 2 + pillarW;
  const bx = centerX - bw / 2;
  rect(ctx, bx - 2, topY - 2, bw + 4, bannerH + 4, '#0f172a');

  // Checkered rows top & bottom of banner
  const cols = 16;
  const cw = bw / cols;
  const stripeH = Math.max(2, Math.round(bannerH * 0.26));
  for (let c = 0; c < cols; c++) {
    ctx.fillStyle = c % 2 === 0 ? '#ffffff' : '#0f172a';
    ctx.fillRect(Math.round(bx + c * cw), Math.round(topY), Math.ceil(cw), stripeH);
    ctx.fillStyle = c % 2 === 1 ? '#ffffff' : '#0f172a';
    ctx.fillRect(Math.round(bx + c * cw), Math.round(topY + bannerH - stripeH), Math.ceil(cw), stripeH);
  }

  // Center banner title ribbon
  rect(ctx, bx, topY + stripeH, bw, Math.max(4, bannerH - stripeH * 2), accentColor);
  if (spriteScale > 0.22) {
    ctx.save();
    try {
      ctx.font = `900 ${Math.max(10, Math.round(14 * spriteScale))}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(label, centerX, topY + bannerH * 0.52);
    } finally {
      ctx.restore();
    }
  }
}

function drawHoneyCoinOrb(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  groundY: number,
  spriteScale: number,
  bobPhase: number,
  nowSec: number
): void {
  if (spriteScale < 0.06) return;
  const bob = Math.sin(nowSec * 6.5 + bobPhase) * 6 * spriteScale;
  const r = Math.max(3, Math.round(16 * spriteScale));
  const cx = Math.round(screenX);
  const cy = Math.round(groundY - r - 10 * spriteScale + bob);

  // Ground shadow oval
  const shW = Math.max(4, Math.round(r * 1.4));
  const shH = Math.max(2, Math.round(r * 0.35));
  rect(ctx, cx - shW / 2, groundY - shH / 2, shW, shH, 'rgba(15, 23, 42, 0.45)');

  // Spinning coin width squeeze
  const spin = Math.abs(Math.cos(nowSec * 5.2 + bobPhase));
  const coinW = Math.max(Math.round(r * 0.65), Math.round(r * 2 * (0.45 + 0.55 * spin)));
  const coinH = r * 2;

  // Pixel octagonal honey coin orb
  rect(ctx, cx - coinW / 2 - 2, cy - coinH / 2, coinW + 4, coinH, '#0f172a');
  rect(ctx, cx - coinW / 2, cy - coinH / 2 - 2, coinW, coinH + 4, '#0f172a');
  rect(ctx, cx - coinW / 2, cy - coinH / 2, coinW, coinH, '#f59e0b');
  rect(ctx, cx - coinW * 0.36, cy - coinH * 0.38, Math.max(2, coinW * 0.72), Math.max(2, coinH * 0.76), '#fde047');
  // Bright white honey specular shine
  rect(ctx, cx - coinW * 0.22, cy - coinH * 0.28, Math.max(2, coinW * 0.32), Math.max(2, coinH * 0.26), '#ffffff');
}

function drawDriverEars(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headTopY: number,
  species: CharacterSpecies,
  furColor: string,
  innerColor: string,
  s: number
): void {
  const furLight = shadeHex(furColor, 0.24);
  if (species === 'bunny') {
    for (const side of [-1, 1]) {
      const ex = cx + Math.round(side * 8 * s);
      const ew = Math.max(3, Math.round(7 * s));
      const eh = Math.max(6, Math.round(18 * s));
      rect(ctx, ex - ew / 2 - 1, headTopY - eh - 1, ew + 2, eh + 2, '#0f172a');
      rect(ctx, ex - ew / 2, headTopY - eh, ew, eh, furColor);
      rect(ctx, ex - ew * 0.25, headTopY - eh + Math.round(3 * s), Math.max(2, ew * 0.5), Math.max(3, eh - Math.round(6 * s)), innerColor);
    }
  } else if (species === 'bear' || species === 'panda') {
    const earCol = species === 'panda' ? '#1e293b' : furColor;
    const earInner = species === 'panda' ? '#334155' : innerColor;
    for (const side of [-1, 1]) {
      const ex = cx + Math.round(side * 10 * s);
      const er = Math.max(3, Math.round(8 * s));
      rect(ctx, ex - er / 2 - 1, headTopY - er * 0.75 - 1, er + 2, er + 2, '#0f172a');
      rect(ctx, ex - er / 2, headTopY - er * 0.75, er, er, earCol);
      rect(ctx, ex - er * 0.25, headTopY - er * 0.5, Math.max(2, er * 0.5), Math.max(2, er * 0.5), earInner);
    }
  } else if (species === 'dragon') {
    for (const side of [-1, 1]) {
      const ex = cx + Math.round(side * 9 * s);
      const hw = Math.max(3, Math.round(6 * s));
      const hh = Math.max(5, Math.round(13 * s));
      rect(ctx, ex - hw / 2 - 1, headTopY - hh + 1, hw + 2, hh + 2, '#0f172a');
      rect(ctx, ex - hw / 2, headTopY - hh + 2, hw, hh, '#f59e0b');
      rect(ctx, ex - hw / 2 + side * Math.round(2 * s), headTopY - hh - Math.round(2 * s), Math.max(2, hw * 0.7), Math.max(3, Math.round(5 * s)), '#fde047');
    }
  } else if (species === 'deer') {
    for (const side of [-1, 1]) {
      const ex = cx + Math.round(side * 9 * s);
      const aw = Math.max(2, Math.round(4 * s));
      const ah = Math.max(6, Math.round(15 * s));
      rect(ctx, ex - aw / 2 - 1, headTopY - ah, aw + 2, ah + 2, '#0f172a');
      rect(ctx, ex - aw / 2, headTopY - ah + 1, aw, ah, '#b45309');
      rect(ctx, ex + side * Math.round(3 * s) - aw / 2, headTopY - Math.round(ah * 0.7), aw, Math.max(3, Math.round(6 * s)), '#d97706');
    }
  } else if (species === 'human') {
    // Stylish spiky pixel hair tuft peeking out
    const hw = Math.round(22 * s);
    const hh = Math.max(3, Math.round(7 * s));
    rect(ctx, cx - hw / 2, headTopY - hh * 0.4, hw, hh, furColor);
    rect(ctx, cx - Math.round(4 * s), headTopY - hh * 1.1, Math.round(8 * s), hh, furLight);
  } else {
    // Pointed fox / cat / wolf ears
    for (const side of [-1, 1]) {
      const ex = cx + Math.round(side * 10 * s);
      const ew = Math.max(4, Math.round(9 * s));
      const eh = Math.max(5, Math.round(12 * s));
      rect(ctx, ex - ew / 2 - 1, headTopY - eh + 1, ew + 2, eh + 2, '#0f172a');
      rect(ctx, ex - ew / 2, headTopY - eh + 2, ew, eh, furColor);
      rect(ctx, ex - ew * 0.3 + side * Math.round(1 * s), headTopY - eh - Math.round(2 * s), Math.max(3, ew * 0.6), Math.max(3, Math.round(5 * s)), furLight);
      rect(ctx, ex - ew * 0.2, headTopY - eh * 0.55, Math.max(2, ew * 0.4), Math.max(2, eh * 0.45), innerColor);
    }
  }
}

function drawRivalKart(
  ctx: CanvasRenderingContext2D,
  rival: RivalKart,
  screenX: number,
  groundY: number,
  spriteScale: number,
  nowSec: number
): void {
  if (spriteScale < 0.065) return;
  const s = spriteScale * 0.96;
  const cx = Math.round(screenX);
  const by = Math.round(groundY);
  const body = rival.bodyColor;
  const bodyLight = shadeHex(body, 0.26);
  const bodyDark = shadeHex(body, -0.32);
  const wheelBounce = Math.floor(nowSec * 18 + rival.id) % 2 === 0 ? 0 : Math.round(1.5 * s);

  const w = Math.round(68 * s);
  const h = Math.round(34 * s);

  // Ground shadow
  rect(ctx, cx - w * 0.56, by - Math.max(2, Math.round(5 * s)), w * 1.12, Math.max(3, Math.round(8 * s)), 'rgba(15, 23, 42, 0.48)');

  // Rear chunky pixel tires
  const tireW = Math.max(3, Math.round(13 * s));
  const tireH = Math.max(4, Math.round(16 * s));
  rect(ctx, cx - w * 0.54, by - tireH + wheelBounce, tireW, tireH, '#0f172a');
  rect(ctx, cx + w * 0.54 - tireW, by - tireH + wheelBounce, tireW, tireH, '#0f172a');
  rect(ctx, cx - w * 0.54 + 2, by - tireH + 2 + wheelBounce, Math.max(2, tireW - 4), Math.max(2, Math.round(4 * s)), '#475569');
  rect(ctx, cx + w * 0.54 - tireW + 2, by - tireH + 2 + wheelBounce, Math.max(2, tireW - 4), Math.max(2, Math.round(4 * s)), '#475569');

  // Kart lower chassis & rear bumper
  rect(ctx, cx - w * 0.46 - 2, by - h * 0.72 - 2, w * 0.92 + 4, h * 0.56 + 4, '#0f172a');
  rect(ctx, cx - w * 0.46, by - h * 0.72, w * 0.92, h * 0.56, bodyDark);
  rect(ctx, cx - w * 0.42, by - h * 0.85, w * 0.84, h * 0.46, body);
  rect(ctx, cx - w * 0.34, by - h * 0.92, w * 0.68, Math.max(2, Math.round(5 * s)), bodyLight);

  // Tail lights & center exhaust
  const tlW = Math.max(2, Math.round(9 * s));
  const tlH = Math.max(2, Math.round(5 * s));
  rect(ctx, cx - w * 0.38, by - h * 0.56, tlW, tlH, '#fb7185');
  rect(ctx, cx + w * 0.38 - tlW, by - h * 0.56, tlW, tlH, '#fb7185');
  rect(ctx, cx - Math.round(5 * s), by - h * 0.36, Math.round(10 * s), Math.max(2, Math.round(5 * s)), '#334155');

  // Rear spoiler wing
  rect(ctx, cx - w * 0.48, by - h * 1.1, w * 0.96, Math.max(3, Math.round(6 * s)), '#0f172a');
  rect(ctx, cx - w * 0.44, by - h * 1.07, w * 0.88, Math.max(2, Math.round(4 * s)), rival.accentColor);

  // Cute rival furry head & ears peeking out above cockpit
  const headW = Math.round(24 * s);
  const headH = Math.round(16 * s);
  const headTopY = by - h * 1.08 - headH;
  rect(ctx, cx - headW / 2 - 1, headTopY - 1, headW + 2, headH + 2, '#0f172a');
  rect(ctx, cx - headW / 2, headTopY, headW, headH, rival.furColor);
  drawDriverEars(ctx, cx, headTopY, rival.species, rival.furColor, '#fff7ed', s * 0.85);
}

function drawPlayerFurryKart(
  ctx: CanvasRenderingContext2D,
  character: CharacterConfig,
  steerVisual: number,
  braking: boolean,
  nitroActive: boolean,
  speedRatio: number,
  bumpCooldown: number,
  nowSec: number
): void {
  // Brief blink feedback on bump invulnerability
  ctx.save();
  try {
    if (bumpCooldown > 0 && Math.floor(nowSec * 22) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

  const cx = CANVAS_W / 2 + Math.round(steerVisual * 14);
  const rumbleBounce = speedRatio > 0.08 ? Math.round(Math.sin(nowSec * (26 + speedRatio * 22)) * (nitroActive ? 2.2 : 1.3)) : 0;
  const by = CANVAS_H - 28 + rumbleBounce;
  const leanX = Math.round(steerVisual * 7);

  const hull = character.outfitColor || '#3b82f6';
  const hullLight = shadeHex(hull, 0.28);
  const hullDark = shadeHex(hull, -0.34);
  const fur = character.hairColor || '#f97316';
  const innerEar = character.skinColor || '#fed7aa';

  // Ground contact shadow
  rect(ctx, cx - 54, by - 6, 108, 12, 'rgba(9, 13, 28, 0.55)');

  // Blazing twin Nitro exhaust flames (or gentle orange speed embers)
  if (nitroActive) {
    const flick = Math.floor(nowSec * 36) % 3;
    const len = 24 + flick * 7;
    for (const side of [-1, 1]) {
      const fx = cx + side * 14 - Math.round(leanX * 0.4);
      rect(ctx, fx - 7, by - 12, 14, len, '#0284c7');
      rect(ctx, fx - 5, by - 12, 10, len - 5, '#38bdf8');
      rect(ctx, fx - 3, by - 12, 6, len - 10, '#fde047');
      rect(ctx, fx - 2, by - 12, 4, Math.max(5, len - 15), '#ffffff');
    }
  } else if (speedRatio > 0.35) {
    const flick = Math.floor(nowSec * 24) % 2;
    for (const side of [-1, 1]) {
      const fx = cx + side * 14;
      rect(ctx, fx - 4, by - 10, 8, 6 + flick * 4, '#f97316');
      rect(ctx, fx - 2, by - 10, 4, 3 + flick * 3, '#fde047');
    }
  }

  // Wide rear pixel racing tires (shift slightly with steering lean)
  const treadTick = Math.floor(nowSec * (14 + speedRatio * 24)) % 2;
  for (const side of [-1, 1]) {
    const tx = cx + (side < 0 ? -48 : 30) + Math.round(steerVisual * 3);
    const ty = by - 26 + (side * steerVisual > 0.25 ? 2 : 0);
    rect(ctx, tx - 2, ty - 2, 22, 26, '#0f172a');
    rect(ctx, tx, ty, 18, 22, '#1e293b');
    // Tire tread animation
    rect(ctx, tx + 2, ty + (treadTick ? 3 : 8), 14, 4, '#475569');
    rect(ctx, tx + 2, ty + (treadTick ? 13 : 16), 14, 3, '#334155');
  }

  // Lower diffuser & twin exhaust pipes
  rect(ctx, cx - 34, by - 22, 68, 18, '#0f172a');
  rect(ctx, cx - 30, by - 18, 60, 12, '#334155');
  // Twin exhaust nozzles
  rect(ctx, cx - 19, by - 16, 10, 8, '#0f172a');
  rect(ctx, cx + 9, by - 16, 10, 8, '#0f172a');
  rect(ctx, cx - 17, by - 14, 6, 4, nitroActive ? '#67e8f9' : '#94a3b8');
  rect(ctx, cx + 11, by - 14, 6, 4, nitroActive ? '#67e8f9' : '#94a3b8');

  // Sculpted sports kart rear body (character.outfitColor)
  rect(ctx, cx - 42 + Math.round(leanX * 0.4), by - 38, 84, 22, '#0f172a');
  rect(ctx, cx - 38 + Math.round(leanX * 0.4), by - 36, 76, 18, hullDark);
  rect(ctx, cx - 34 + Math.round(leanX * 0.5), by - 42, 68, 16, hull);
  rect(ctx, cx - 26 + Math.round(leanX * 0.6), by - 44, 52, 6, hullLight);

  // Center white racing stripe
  rect(ctx, cx - 5 + Math.round(leanX * 0.5), by - 44, 10, 22, '#f8fafc');
  rect(ctx, cx - 2 + Math.round(leanX * 0.5), by - 44, 4, 22, nitroActive ? '#38bdf8' : '#fde047');

  // Glowing brake / tail lights
  const tailCol = braking ? '#ff2a55' : nitroActive ? '#38bdf8' : '#ef4444';
  const tailCore = braking ? '#ffffff' : nitroActive ? '#e0f2fe' : '#fda4af';
  rect(ctx, cx - 36 + Math.round(leanX * 0.4), by - 32, 14, 7, tailCol);
  rect(ctx, cx + 22 + Math.round(leanX * 0.4), by - 32, 14, 7, tailCol);
  rect(ctx, cx - 34 + Math.round(leanX * 0.4), by - 30, 8, 3, tailCore);
  rect(ctx, cx + 26 + Math.round(leanX * 0.4), by - 30, 8, 3, tailCore);

  // Driver cockpit headrest & furry driver leaning into turns!
  const driverX = cx + leanX;
  const driverTopY = by - 66;

  // Racing seat backrest
  rect(ctx, driverX - 18, by - 54, 36, 14, '#0f172a');
  rect(ctx, driverX - 14, by - 52, 28, 10, '#1e293b');

  // Driver shoulders in outfit color
  rect(ctx, driverX - 15, by - 56, 30, 12, '#0f172a');
  rect(ctx, driverX - 13, by - 54, 26, 9, hull);

  // Furry driver head (rear-view)
  rect(ctx, driverX - 14, driverTopY - 2, 28, 22, '#0f172a');
  rect(ctx, driverX - 12, driverTopY, 24, 18, fur);
  rect(ctx, driverX - 10, driverTopY, 20, 6, shadeHex(fur, 0.24));

  // Species-specific furry ears peeking out of the cockpit!
  drawDriverEars(ctx, driverX, driverTopY, character.species, fur, innerEar, 1.12);

  // Cute scarf flapping in the wind behind driver!
  const scarfWave = Math.round(Math.sin(nowSec * (14 + speedRatio * 14)) * 3);
  const scarfDir = steerVisual >= 0 ? -1 : 1;
  rect(ctx, driverX - 10, driverTopY + 14, 20, 4, '#f43f5e');
  rect(ctx, driverX + scarfDir * 10, driverTopY + 15 + scarfWave, 10, 4, '#fb7185');
  rect(ctx, driverX + scarfDir * 18, driverTopY + 17 - scarfWave, 6, 3, '#fda4af');

  // Optional character accessory on head crest
  if (character.accessory === 'crown') {
    rect(ctx, driverX - 7, driverTopY - 6, 14, 5, '#eab308');
    rect(ctx, driverX - 7, driverTopY - 9, 3, 4, '#fef08a');
    rect(ctx, driverX - 1, driverTopY - 10, 3, 5, '#fef08a');
    rect(ctx, driverX + 4, driverTopY - 9, 3, 4, '#fef08a');
  } else if (character.accessory === 'headphones') {
    rect(ctx, driverX - 16, driverTopY + 2, 4, 10, '#38bdf8');
    rect(ctx, driverX + 12, driverTopY + 2, 4, 10, '#38bdf8');
    rect(ctx, driverX - 12, driverTopY - 3, 24, 3, '#0284c7');
  } else if (character.accessory === 'bow' || character.accessory === 'flower') {
    rect(ctx, driverX - 6, driverTopY - 4, 12, 4, '#f472b6');
    rect(ctx, driverX - 2, driverTopY - 5, 4, 6, '#fde047');
  }

  // Elevated rear aero spoiler wing across kart back
  const wingX = cx + Math.round(leanX * 0.7);
  rect(ctx, wingX - 38, by - 49, 6, 11, '#0f172a');
  rect(ctx, wingX + 32, by - 49, 6, 11, '#0f172a');
  rect(ctx, wingX - 44, by - 53, 88, 9, '#0f172a');
  rect(ctx, wingX - 42, by - 51, 84, 5, nitroActive ? '#38bdf8' : hullLight);
  rect(ctx, wingX - 40, by - 51, 80, 2, nitroActive ? '#ffffff' : '#f8fafc');

  } finally {
    ctx.restore();
  }
}

function drawNitroSpeedLines(ctx: CanvasRenderingContext2D, intensity: number, nowSec: number): void {
  if (intensity <= 0.05) return;
  const cx = CANVAS_W / 2;
  const cy = CANVAS_H * 0.44;
  const count = 18;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.sin(nowSec * 3 + i) * 0.04;
    const phase = (nowSec * 9.5 + i * 0.37) % 1;
    const r0 = 155 + phase * 110;
    const r1 = r0 + 55 + intensity * 65;
    const x0 = Math.round(cx + Math.cos(a) * r0);
    const y0 = Math.round(cy + Math.sin(a) * r0 * 0.72);
    const x1 = Math.round(cx + Math.cos(a) * r1);
    const y1 = Math.round(cy + Math.sin(a) * r1 * 0.72);
    ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#38bdf8' : '#fde047';
    ctx.lineWidth = i % 3 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
}

function drawCanvasOverlayHud(
  ctx: CanvasRenderingContext2D,
  eng: EngineState,
  cfg: TrackConfig
): void {
  // Top translucent pixel strip: progress bar + speed + nitro
  rect(ctx, 10, 8, CANVAS_W - 20, 30, 'rgba(9, 13, 28, 0.78)');
  rect(ctx, 10, 8, CANVAS_W - 20, 2, cfg.accentColor);
  rect(ctx, 10, 36, CANVAS_W - 20, 2, '#1e293b');

  // Speedometer (left)
  const kmh = Math.round((eng.speed / cfg.maxSpeed) * (cfg.id === 'cyber' ? 285 : cfg.id === 'sakura' ? 250 : 220));
  ctx.font = '900 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = eng.nitroActive ? '#67e8f9' : '#fef08a';
  ctx.fillText(`${String(kmh).padStart(3, '0')} KM/H`, 18, 28);

  // Course progress bar (center) — sized with clean margin before right N2O label
  const prog = clamp((eng.playerZ - PLAYER_Z_OFFSET) / Math.max(1, eng.finishZ - PLAYER_Z_OFFSET), 0, 1);
  const barX = 112;
  const barW = 216;
  rect(ctx, barX, 17, barW, 10, '#1e293b');
  rect(ctx, barX + 1, 18, Math.round((barW - 2) * prog), 8, eng.nitroActive ? '#38bdf8' : cfg.accentColor);
  // Mini kart dot on progress bar
  const dotX = barX + Math.round((barW - 6) * prog);
  rect(ctx, dotX, 14, 6, 16, '#ffffff');
  // Checkered goal flag pip at right end
  rect(ctx, barX + barW - 4, 14, 4, 16, '#facc15');

  const distM = Math.min(cfg.distanceM, Math.max(0, Math.round((eng.playerZ - PLAYER_Z_OFFSET) / UNITS_PER_METER)));
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`${distM}/${cfg.distanceM}m`, barX + barW + 8, 27);

  // Nitro gauge (right)
  const nitroX = CANVAS_W - 142;
  const nitroW = 122;
  rect(ctx, nitroX, 17, nitroW, 10, '#1e293b');
  const nitroFill = Math.round(((nitroW - 2) * clamp(eng.nitro, 0, 100)) / 100);
  rect(
    ctx,
    nitroX + 1,
    18,
    nitroFill,
    8,
    eng.nitroActive ? '#38bdf8' : eng.nitro >= 15 ? '#f59e0b' : '#64748b'
  );
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = eng.nitroActive ? '#67e8f9' : '#fde68a';
  ctx.fillText(eng.nitroActive ? '✦ NITRO!' : `N2O ${Math.round(eng.nitro)}%`, nitroX - 6, 26);

  // Countdown giant pixel traffic light banner
  if (eng.phase === 'countdown') {
    const num = Math.max(1, Math.ceil(eng.countdownTimer));
    const col = num === 3 ? '#f43f5e' : num === 2 ? '#facc15' : '#4ade80';
    rect(ctx, CANVAS_W / 2 - 58, CANVAS_H * 0.34 - 38, 116, 76, 'rgba(9, 13, 28, 0.88)');
    rect(ctx, CANVAS_W / 2 - 58, CANVAS_H * 0.34 - 38, 116, 4, col);
    rect(ctx, CANVAS_W / 2 - 58, CANVAS_H * 0.34 + 34, 116, 4, col);
    ctx.font = '900 44px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(String(num), CANVAS_W / 2 + 2, CANVAS_H * 0.34 + 4);
    ctx.fillStyle = col;
    ctx.fillText(String(num), CANVAS_W / 2, CANVAS_H * 0.34 + 2);
    ctx.textBaseline = 'alphabetic';
  }
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function FurryPixelRacerModal({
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
  const backdropDownRef = useRef<boolean>(false);
  const pausedFrameDrawnRef = useRef(false);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef<boolean>(false);
  const engineRef = useRef<EngineState>(createInitialEngine('sunset'));
  const inputRef = useRef<InputState>({ left: false, right: false, up: false, down: false, nitro: false });
  const kbInputSetsRef = useRef<Record<keyof InputState, Set<string>>>({
    left: new Set(),
    right: new Set(),
    up: new Set(),
    down: new Set(),
    nitro: new Set(),
  });
  const touchInputSetsRef = useRef<Record<keyof InputState, Set<number>>>({
    left: new Set(),
    right: new Set(),
    up: new Set(),
    down: new Set(),
    nitro: new Set(),
  });
  const characterRef = useRef<CharacterConfig>(character);
  const autoCruiseRef = useRef<boolean>(true);
  const sfxRef = useRef<boolean>(true);

  const [autoCruise, setAutoCruise] = useState(true);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [showTouchPedals, setShowTouchPedals] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 640 || Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  });
  const [walletCoins, setWalletCoins] = useState(() => getTownHoneyCoins());
  const [bestRecords, setBestRecords] = useState<RacerBestRecords>(() => loadRacerBest());
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    trackId: 'sunset',
    phase: 'ready',
    countdownNum: 3,
    speedKmh: 0,
    distanceM: 0,
    targetDistanceM: TRACK_CONFIGS.sunset.distanceM,
    elapsedSec: 0,
    nitro: 42,
    nitroActive: false,
    score: 0,
    overtakes: 0,
    overtakeCombo: 0,
    maxCombo: 0,
    coinsCollected: 0,
    lastCallout: `准备出发！${TRACK_CONFIGS.sunset.name}`,
    finalRank: 'B',
    basePrizeAwarded: 0,
    afkNoInputPenalty: false,
    rankCoinsBonus: 0,
    totalCoinsEarned: 0,
    creditFailed: false,
    recordSaveFailed: false,
    isNewBestTime: false,
  }));

  useEffect(() => {
    characterRef.current = character;
  }, [character]);

  const syncHudFromEngine = useCallback(() => {
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
    const eng = engineRef.current;
    const cfg = TRACK_CONFIGS[eng.trackId];
    const maxDisplayKmh = cfg.id === 'cyber' ? 285 : cfg.id === 'sakura' ? 250 : 220;
    const speedKmh = Math.round((eng.speed / cfg.maxSpeed) * maxDisplayKmh);
    const distM = Math.min(cfg.distanceM, Math.max(0, Math.round((eng.playerZ - PLAYER_Z_OFFSET) / UNITS_PER_METER)));

    setHud({
      trackId: eng.trackId,
      phase: eng.phase,
      countdownNum: Math.max(1, Math.ceil(eng.countdownTimer)),
      speedKmh,
      distanceM: distM,
      targetDistanceM: cfg.distanceM,
      elapsedSec: eng.elapsedSec,
      nitro: Math.round(eng.nitro),
      nitroActive: eng.nitroActive,
      score: Math.floor(eng.score),
      overtakes: eng.overtakes,
      overtakeCombo: eng.overtakeCombo,
      maxCombo: eng.maxCombo,
      coinsCollected: eng.coinsCollected,
      lastCallout: eng.lastCallout,
      finalRank: eng.finalRank,
      basePrizeAwarded: eng.basePrizeAwarded,
      afkNoInputPenalty: eng.afkNoInputPenalty,
      rankCoinsBonus: eng.rankCoinsBonus,
      totalCoinsEarned: eng.totalCoinsEarned,
      creditFailed: eng.creditFailed,
      recordSaveFailed: eng.recordSaveFailed,
      isNewBestTime: eng.isNewBestTime,
    });
  }, []);

  const spawnVfx = useCallback(
    (kind: PixelfxKind, x: number, y: number, colorOuter: string, colorCore: string, scale = 1.0, angle = 0) => {
      const eng = engineRef.current;
      if (eng.fx.length >= MAX_RACER_FX) {
        eng.fx.splice(0, eng.fx.length - MAX_RACER_FX + 1);
      }
      eng.fx.push({
        kind,
        x,
        y,
        angle,
        colorOuter,
        colorCore,
        scale,
        life: kind === 'critImpact' ? 0.34 : 0.42,
        maxLife: kind === 'critImpact' ? 0.34 : 0.42,
        seed: (eng.nextId++ * 0.371) % 1,
      });
    },
    []
  );

  const spawnPopup = useCallback((x: number, y: number, text: string, color: string, subtext?: string) => {
    const eng = engineRef.current;
    if (eng.popups.length >= MAX_RACER_POPUPS) {
      eng.popups.splice(0, eng.popups.length - MAX_RACER_POPUPS + 1);
    }
    eng.popups.push({
      id: eng.nextId++,
      x,
      y,
      vy: -42,
      text,
      subtext,
      color,
      life: 1.05,
      maxLife: 1.05,
    });
  }, []);

  const syncInputAction = useCallback((action: keyof InputState) => {
    inputRef.current[action] =
      kbInputSetsRef.current[action].size > 0 || touchInputSetsRef.current[action].size > 0;
  }, []);

  const clearAllInputs = useCallback(() => {
    const actions: Array<keyof InputState> = ['left', 'right', 'up', 'down', 'nitro'];
    for (const action of actions) {
      kbInputSetsRef.current[action].clear();
      touchInputSetsRef.current[action].clear();
      inputRef.current[action] = false;
    }
  }, []);

  const startRace = useCallback(
    (trackOverride?: TrackId) => {
      const targetTrack = trackOverride ?? engineRef.current.trackId;
      const fresh = createInitialEngine(targetTrack);
      fresh.phase = 'countdown';
      fresh.countdownTimer = 1.85;
      fresh.countdownLastBeep = 4;
      fresh.lastCallout = `${TRACK_CONFIGS[targetTrack].name} 发车倒计时！`;
      engineRef.current = fresh;
      clearAllInputs();
      if (sfxRef.current) soundEngine.playClick();
      syncHudFromEngine();
    },
    [clearAllInputs, syncHudFromEngine]
  );

  const selectTrack = useCallback(
    (trackId: TrackId) => {
      const fresh = createInitialEngine(trackId);
      engineRef.current = fresh;
      clearAllInputs();
      if (sfxRef.current) soundEngine.playClick();
      syncHudFromEngine();
    },
    [clearAllInputs, syncHudFromEngine]
  );

  const togglePause = useCallback(() => {
    const eng = engineRef.current;
    if (eng.phase === 'playing' || eng.phase === 'countdown') {
      eng.phase = 'paused';
      clearAllInputs();
      const isTouchOrNarrow =
        typeof window !== 'undefined' &&
        (window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches));
      eng.lastCallout = isTouchOrNarrow
        ? '游戏已暂停 · 点击按钮继续或重新发车'
        : '游戏已暂停 · [P] 继续 · [R] 重开';
      if (sfxRef.current) soundEngine.playClick();
      syncHudFromEngine();
    } else if (eng.phase === 'paused') {
      const resumePhase = eng.countdownTimer > 0 ? 'countdown' : 'playing';
      eng.phase = resumePhase;
      eng.lastCallout =
        resumePhase === 'countdown'
          ? '继续发车倒计时！准备全速出发！'
          : '回到赛道，全速冲刺！';
      if (sfxRef.current) soundEngine.playClick();
      syncHudFromEngine();
    }
  }, [clearAllInputs, syncHudFromEngine]);

  const pauseIfPlaying = useCallback(() => {
    clearAllInputs();
    const eng = engineRef.current;
    if (eng.phase !== 'playing' && eng.phase !== 'countdown') return;
    eng.phase = 'paused';
    const isTouchOrNarrow =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches));
    eng.lastCallout = isTouchOrNarrow ? '已暂停比赛，点击按钮继续' : '已暂停比赛，按 P 或点击继续';
    syncHudFromEngine();
  }, [clearAllInputs, syncHudFromEngine]);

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

  const toggleAutoCruise = useCallback(() => {
    setAutoCruise((prev) => {
      const next = !prev;
      autoCruiseRef.current = next;
      if (engineRef.current.phase === 'playing') {
        engineRef.current.manualInputTicks += 1;
      }
      if (sfxRef.current) soundEngine.playClick();
      return next;
    });
  }, []);

  const toggleSfx = useCallback(() => {
    setSfxEnabled((prev) => {
      const next = !prev;
      sfxRef.current = next;
      if (next) soundEngine.playClick();
      return next;
    });
  }, []);

  const finalizeRace = useCallback(() => {
    const eng = engineRef.current;
    const cfg = TRACK_CONFIGS[eng.trackId];
    eng.phase = 'finished';
    eng.endedAtPerfMs = performance.now();
    eng.nitroActive = false;
    eng.finishCelebrationTimer = 3.0;
    clearAllInputs();

    // Determine rank S / A / B / C
    let rank: RaceRank = 'C';
    let rankBonus = 0;
    if (eng.elapsedSec <= cfg.sRankTime) {
      rank = 'S';
      rankBonus = 20;
    } else if (eng.elapsedSec <= cfg.aRankTime) {
      rank = 'A';
      rankBonus = 10;
    } else if (eng.elapsedSec <= cfg.bRankTime) {
      rank = 'B';
      rankBonus = 0;
    }

    // Finish score bonus
    const timeBonus = Math.max(0, Math.round((cfg.aRankTime + 15 - eng.elapsedSec) * 40));
    eng.score =
      Math.floor(eng.score) +
      timeBonus +
      (rank === 'S' ? 1200 : rank === 'A' ? 600 : rank === 'B' ? 250 : 120);

    // Honey Coin reward (track base prize + rank bonus + collected road honey orbs)
    // Zero all payouts and skip record saving if player stayed AFK on auto-cruise with zero manual input
    const isAfkZeroInput = eng.manualInputTicks < 12 && eng.nitroUses === 0;
    const basePrizeAwarded = isAfkZeroInput ? 0 : cfg.basePrize;
    if (isAfkZeroInput) {
      rankBonus = 0;
    }
    const plannedEarned = isAfkZeroInput ? 0 : basePrizeAwarded + rankBonus + eng.coinsCollected;
    let totalEarned = 0;
    let creditFailed = false;
    if (plannedEarned > 0) {
      const credit = tryAddTownHoneyCoins(plannedEarned);
      if (credit.ok) {
        totalEarned = credit.appliedDelta;
        setWalletCoins(credit.coins);
      } else {
        creditFailed = true;
        totalEarned = 0;
        setWalletCoins(credit.coins);
      }
    } else {
      setWalletCoins(getTownHoneyCoins());
    }

    // Persist best time & rank under 'dongdong_racer_best_v1' (skip on AFK zero-input runs)
    let isNewBestTime = false;
    let recordSaveFailed = false;
    if (!isAfkZeroInput) {
      const currentRecords = loadRacerBest();
      const prev = currentRecords[eng.trackId];
      const finalScore = Math.floor(eng.score);
      const beatBest = !prev || eng.elapsedSec < prev.bestTimeSec || finalScore > prev.bestScore;
      const nextEntry: TrackBestEntry = {
        bestTimeSec: prev ? Math.min(prev.bestTimeSec, eng.elapsedSec) : eng.elapsedSec,
        bestScore: prev ? Math.max(prev.bestScore, finalScore) : finalScore,
        bestRank: prev && rankOrder(prev.bestRank) > rankOrder(rank) ? prev.bestRank : rank,
      };
      const nextRecords: RacerBestRecords = { ...currentRecords, [eng.trackId]: nextEntry };
      if (saveRacerBest(nextRecords)) {
        isNewBestTime = beatBest;
        setBestRecords(nextRecords);
      } else {
        recordSaveFailed = true;
      }
    }

    eng.finalRank = rank;
    eng.basePrizeAwarded = creditFailed ? 0 : basePrizeAwarded;
    eng.afkNoInputPenalty = isAfkZeroInput;
    eng.rankCoinsBonus = creditFailed ? 0 : rankBonus;
    eng.totalCoinsEarned = totalEarned;
    eng.creditFailed = creditFailed;
    eng.recordSaveFailed = recordSaveFailed;
    eng.isNewBestTime = isNewBestTime;
    eng.lastCallout = isAfkZeroInput
      ? `自动巡航全程未操作，本局不发放蜜罐币且不计入纪录 · 用时 ${formatRaceTime(eng.elapsedSec)}`
      : creditFailed
      ? `冲线完赛！评级 ${rank} · 用时 ${formatRaceTime(eng.elapsedSec)} · 账本写入失败，蜜罐币暂未入账`
      : recordSaveFailed
      ? `冲线完赛！评级 ${rank} · 用时 ${formatRaceTime(eng.elapsedSec)} · 存储空间不足，赛道纪录未保存`
      : `冲线完赛！评级 ${rank} · 用时 ${formatRaceTime(eng.elapsedSec)} · +${totalEarned} 蜜罐币`;

    // Celebration confetti & starburst VFX!
    const confettiColors = ['#fde047', '#38bdf8', '#f472b6', '#4ade80', '#f97316', '#ffffff'];
    for (let i = 0; i < 64; i++) {
      if (eng.confetti.length >= MAX_RACER_CONFETTI) {
        eng.confetti.splice(0, eng.confetti.length - MAX_RACER_CONFETTI + 1);
      }
      eng.confetti.push({
        x: CANVAS_W * (0.15 + Math.random() * 0.7),
        y: 60 + Math.random() * 80,
        vx: (Math.random() - 0.5) * 260,
        vy: -80 - Math.random() * 190,
        size: i % 3 === 0 ? 6 : 4,
        color: confettiColors[i % confettiColors.length],
        life: 1.8 + Math.random() * 1.4,
      });
    }
    spawnVfx('magicNova', CANVAS_W / 2, CANVAS_H * 0.45, cfg.accentColor, '#fde047', 1.45, 0);
    // Koi-density victory shower: spinning gold coins, fluttering ribbons, petals & glowing paw prints!
    emitKoiVictoryShower(eng.koiParticles, CANVAS_W * 0.32, CANVAS_H * 0.46, rank === 'S' || isNewBestTime ? 34 : 24);
    emitKoiVictoryShower(eng.koiParticles, CANVAS_W * 0.68, CANVAS_H * 0.46, rank === 'S' || isNewBestTime ? 34 : 24);
    emitKoiBurst(eng.koiParticles, CANVAS_W / 2, CANVAS_H * 0.42, cfg.accentColor, {
      count: 16,
      speed: 185,
      coreColor: '#fef9c3',
      kind: 'starGlint',
      gravity: 120,
      ringRadius: 34,
      withPaw: true,
    });
    eng.finishFireworkAccum = 0.65;
    if (sfxRef.current) soundEngine.playSecretUnlock();
    syncHudFromEngine();
  }, [clearAllInputs, spawnVfx, syncHudFromEngine]);

  // Reset wallet & engine cleanly when modal opens and sync across browser tabs
  useEffect(() => {
    if (!open) return;
    setWalletCoins(getTownHoneyCoins());
    setBestRecords(loadRacerBest());
    const fresh = createInitialEngine(engineRef.current.trackId);
    engineRef.current = fresh;
    clearAllInputs();
    syncHudFromEngine();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (
        ev.key !== null &&
        ev.key !== BEST_STORAGE_KEY &&
        ev.key !== 'dongdong_lying_flat_v1'
      ) {
        return;
      }
      setBestRecords(loadRacerBest());
      setWalletCoins(getTownHoneyCoins());
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [clearAllInputs, open, syncHudFromEngine]);

  // Reload wallet & best records and reset trackId/race unconditionally on save-slot switch (even when closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      setWalletCoins(getTownHoneyCoins());
      setBestRecords(loadRacerBest());
      const fresh = createInitialEngine('sunset');
      fresh.lastCallout = '已切换存档槽位，赛道纪录与账本已刷新！';
      engineRef.current = fresh;
      clearAllInputs();
      syncHudFromEngine();
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [clearAllInputs, syncHudFromEngine]);

  // Keyboard Listeners (A/D, Arrows, W/S, Space/Shift Nitro, P pause, Esc close)
  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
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

      const eng = engineRef.current;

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
          if (sfxRef.current) soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (eng.phase === 'playing' || eng.phase === 'countdown') {
          togglePause();
          return;
        }
        onCloseRef.current();
        return;
      }

      if ((e.code === 'KeyP' || e.key === 'p' || e.key === 'P') && !e.repeat) {
        if (eng.phase === 'playing' || eng.phase === 'countdown' || eng.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      const finishGraceReady =
        eng.phase !== 'finished' || performance.now() - eng.endedAtPerfMs >= 650;

      if ((e.code === 'KeyR' || e.key === 'r' || e.key === 'R') && !e.repeat) {
        if (eng.phase === 'paused' || (eng.phase === 'finished' && finishGraceReady)) {
          e.preventDefault();
          startRace();
        } else if (eng.phase === 'finished') {
          e.preventDefault();
        }
        return;
      }

      if ((e.key === 'Enter' || e.key === ' ') && (eng.phase === 'ready' || eng.phase === 'finished')) {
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
        if (!e.repeat && finishGraceReady) {
          startRace();
        }
        return;
      }

      const k = e.key;
      const keyToken = e.code || k.toLowerCase();
      if ((k === ' ' || k === 'Enter') && (eng.phase === 'playing' || eng.phase === 'countdown')) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        if (k === ' ') {
          kbInputSetsRef.current.nitro.add(keyToken);
          syncInputAction('nitro');
        }
        return;
      }

      if (k === 'ArrowLeft' || k === 'a' || k === 'A' || e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        kbInputSetsRef.current.left.add(keyToken);
        syncInputAction('left');
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D' || e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        kbInputSetsRef.current.right.add(keyToken);
        syncInputAction('right');
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        kbInputSetsRef.current.up.add(keyToken);
        syncInputAction('up');
      } else if (k === 'ArrowDown' || k === 's' || k === 'S' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        kbInputSetsRef.current.down.add(keyToken);
        syncInputAction('down');
      } else if (k === ' ' || k === 'Shift' || e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (
          k === ' ' &&
          Boolean(
            (e.target as HTMLElement | null)?.closest(
              'button, a[href], summary, [role="button"], [role="tab"]'
            )
          )
        ) {
          return;
        }
        e.preventDefault();
        kbInputSetsRef.current.nitro.add(keyToken);
        syncInputAction('nitro');
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key;
      const keyToken = e.code || k.toLowerCase();
      if (k === 'ArrowLeft' || k === 'a' || k === 'A' || e.code === 'ArrowLeft' || e.code === 'KeyA') {
        kbInputSetsRef.current.left.delete(keyToken);
        syncInputAction('left');
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D' || e.code === 'ArrowRight' || e.code === 'KeyD') {
        kbInputSetsRef.current.right.delete(keyToken);
        syncInputAction('right');
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        kbInputSetsRef.current.up.delete(keyToken);
        syncInputAction('up');
      } else if (k === 'ArrowDown' || k === 's' || k === 'S' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        kbInputSetsRef.current.down.delete(keyToken);
        syncInputAction('down');
      } else if (k === ' ' || k === 'Shift' || e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        kbInputSetsRef.current.nitro.delete(keyToken);
        syncInputAction('nitro');
      }
    };

    const handleBlur = () => {
      clearAllInputs();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      clearAllInputs();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [clearAllInputs, open, startRace, syncInputAction, togglePause]);

  // Main 60fps OutRun Pseudo-3D Loop
  useEffect(() => {
    if (!open) return;

    let disposed = false;
    let inTick = false;
    let rafId = 0;
    let lastTs = performance.now();
    let hudAccum = 0;
    pausedFrameDrawnRef.current = false;

    const isOccluded = () => isElementOccludedByBlockingDialog(modalRef.current);

    const stopRaf = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || (typeof document !== 'undefined' && document.hidden) || occludedRef.current) {
        return;
      }
      const eng = engineRef.current;
      if (eng.phase === 'paused' && pausedFrameDrawnRef.current) {
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      inTick = true;
      try {
      const cfg = TRACK_CONFIGS[eng.trackId];
      const inp = inputRef.current;

      if (eng.phase !== 'paused') {
        eng.visualTime += dt;
      }

      // ---------------- UPDATE ----------------
      if (eng.phase === 'countdown') {
        eng.countdownTimer -= dt;
        const nextBeep = Math.ceil(eng.countdownTimer);
        if (nextBeep < eng.countdownLastBeep && nextBeep >= 1) {
          eng.countdownLastBeep = nextBeep;
          if (sfxRef.current) soundEngine.playClick();
          syncHudFromEngine();
        }
        if (eng.countdownTimer <= 0) {
          eng.phase = 'playing';
          eng.speed = cfg.maxSpeed * 0.25;
          const isTouchOrNarrow =
            typeof window !== 'undefined' &&
            (window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches));
          eng.lastCallout = isTouchOrNarrow
            ? 'GO!! 冲刺出发！按住氮气踏板加速！'
            : 'GO!! 冲刺出发！按 Space/Shift 氮气加速！';
          spawnPopup(CANVAS_W / 2, CANVAS_H * 0.42, 'GO!!', '#4ade80', '全速冲刺！');
          if (sfxRef.current) soundEngine.playDash();
          syncHudFromEngine();
        }
      } else if (eng.phase === 'playing') {
        eng.elapsedSec += dt;
        if (eng.bumpCooldown > 0) eng.bumpCooldown = Math.max(0, eng.bumpCooldown - dt);
        if (eng.shakeTimer > 0) eng.shakeTimer = Math.max(0, eng.shakeTimer - dt);

        // Track meaningful manual player input (steering, braking, or manual throttle)
        if (inp.left || inp.right || inp.down || (!autoCruiseRef.current && inp.up)) {
          eng.manualInputTicks += 1;
        }

        // Nitro Boost Activation / Drain
        const wantsNitro = inp.nitro && !inp.down;
        if (wantsNitro && (eng.nitroActive ? eng.nitro > 0.5 : eng.nitro >= 12)) {
          if (!eng.nitroActive) {
            eng.nitroActive = true;
            eng.nitroUses += 1;
            eng.lastCallout = '氮气冲刺启动！超音速突破！';
            spawnVfx('dashCone', CANVAS_W / 2, CANVAS_H - 48, '#38bdf8', '#fde047', 1.25, -Math.PI / 2);
            const kartCx = CANVAS_W / 2 + Math.round(eng.steerVisual * 14);
            emitKoiBurst(eng.koiParticles, kartCx, CANVAS_H - 32, '#22d3ee', {
              count: 14,
              speed: 170,
              coreColor: '#fef08a',
              kind: 'slashSpark',
              gravity: 40,
              ringRadius: 28,
            });
            if (sfxRef.current) soundEngine.playDash();
          }
          eng.nitro = Math.max(0, eng.nitro - 31 * dt);
          eng.nitroBurstTimer -= dt;
          if (eng.nitroBurstTimer <= 0) {
            eng.nitroBurstTimer = 0.32;
            spawnVfx('dashCone', CANVAS_W / 2, CANVAS_H - 36, '#22d3ee', '#fef08a', 0.9, -Math.PI / 2);
          }
        } else {
          eng.nitroActive = false;
          // Gentle passive recharge while cruising fast
          if (eng.speed > cfg.maxSpeed * 0.55) {
            eng.nitro = Math.min(100, eng.nitro + 3.6 * dt);
          }
        }

        eng.nitroVisual = lerp(eng.nitroVisual, eng.nitroActive ? 1 : 0, 1 - Math.exp(-8 * dt));

        // Acceleration / Braking / Off-road friction
        const onGrass = Math.abs(eng.playerX) > 1.04;
        const targetTop = eng.nitroActive
          ? cfg.nitroSpeed * (onGrass ? 0.85 : 1)
          : cfg.maxSpeed * (onGrass ? 0.66 : 1);

        const accelerating = inp.up || autoCruiseRef.current || eng.nitroActive;
        if (inp.down) {
          eng.speed = Math.max(0, eng.speed - cfg.accel * 2.1 * dt);
        } else if (accelerating) {
          const boostAccel = eng.nitroActive ? cfg.accel * 2.4 : cfg.accel;
          if (eng.speed < targetTop) {
            eng.speed = Math.min(targetTop, eng.speed + boostAccel * dt);
          } else {
            eng.speed = Math.max(targetTop, eng.speed - cfg.accel * 1.15 * dt);
          }
        } else {
          eng.speed = Math.max(0, eng.speed - cfg.accel * 0.65 * dt);
        }

        // Advance along Z
        eng.playerZ += eng.speed * dt;

        // Current road segment under player
        const playerSegIdx = clamp(Math.floor(eng.playerZ / SEGMENT_LENGTH), 0, eng.segments.length - 1);
        const playerSeg = eng.segments[playerSegIdx];
        const speedRatio = clamp(eng.speed / cfg.maxSpeed, 0, 1.45);

        // Steering + OutRun centrifugal curve drift
        const steerDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
        const steerRate = 1.92 * (0.45 + 0.55 * clamp(speedRatio, 0, 1));
        eng.playerX += steerDir * steerRate * dt;
        // Road curvature gently pulls player outward on sharp corners
        eng.playerX -= playerSeg.curve * cfg.centrifugal * speedRatio * speedRatio * dt;
        eng.playerX = clamp(eng.playerX, -1.52, 1.52);

        eng.steerVisual = lerp(eng.steerVisual, steerDir, 1 - Math.exp(-12 * dt));

        // Parallax horizon shift from road curve & speed
        eng.skyOffset += playerSeg.curve * speedRatio * 56 * dt + steerDir * 14 * speedRatio * dt;
        const slope = (playerSeg.y2 - playerSeg.y1) / SEGMENT_LENGTH;
        eng.hillPitchOffset = lerp(eng.hillPitchOffset, clamp(slope * 42, -26, 26), 1 - Math.exp(-6 * dt));

        // Score trickle from high-speed driving (float accumulation so 144Hz/240Hz never truncates to 0)
        eng.score += speedRatio * (eng.nitroActive ? 95 : 42) * dt;

        // Koi-density rear-wheel exhaust ribbons & drift sparks!
        eng.exhaustAccum += dt;
        const kartCx = CANVAS_W / 2 + Math.round(eng.steerVisual * 14);
        const wheelY = CANVAS_H - 28;
        if (eng.nitroActive && eng.exhaustAccum >= 0.022) {
          eng.exhaustAccum = 0;
          for (const side of [-1, 1]) {
            const wx = kartCx + side * 38 + Math.round(eng.steerVisual * 3);
            const pipeX = kartCx + side * 14 - Math.round(eng.steerVisual * 2.5);
            // Fiery ember ribbon behind rear wheels
            spawnKoiParticle(eng.koiParticles, {
              kind: 'ember',
              x: wx + (Math.random() - 0.5) * 6,
              y: wheelY - 4,
              vx: side * (26 + Math.random() * 44) - eng.steerVisual * 65,
              vy: 145 + Math.random() * 95,
              color: Math.random() < 0.5 ? '#f97316' : '#facc15',
              coreColor: '#ffffff',
              size: 3.8 + Math.random() * 2.4,
              maxLife: 0.24 + Math.random() * 0.14,
              gravity: -15,
              drag: 0.94,
            });
            // Velocity-aligned cyan slashSpark streaks behind rear wheels & twin exhausts
            spawnKoiParticle(eng.koiParticles, {
              kind: 'slashSpark',
              x: pipeX + (Math.random() - 0.5) * 8,
              y: wheelY - 8,
              vx: side * (18 + Math.random() * 52) - eng.steerVisual * 55,
              vy: 185 + Math.random() * 115,
              color: Math.random() < 0.7 ? '#22d3ee' : '#38bdf8',
              coreColor: '#ffffff',
              size: 4 + Math.random() * 2.5,
              maxLife: 0.2 + Math.random() * 0.12,
              gravity: 0,
              drag: 0.92,
            });
          }
        } else if (
          !eng.nitroActive &&
          speedRatio > 0.62 &&
          eng.exhaustAccum >= (Math.abs(eng.steerVisual) > 0.45 ? 0.036 : 0.065)
        ) {
          eng.exhaustAccum = 0;
          const drifting = Math.abs(eng.steerVisual) > 0.45;
          for (const side of [-1, 1]) {
            const wx = kartCx + side * 38 + Math.round(eng.steerVisual * 3);
            spawnKoiParticle(eng.koiParticles, {
              kind: drifting && Math.random() < 0.55 ? 'slashSpark' : 'ember',
              x: wx + (Math.random() - 0.5) * 5,
              y: wheelY - 3,
              vx: side * (22 + Math.random() * 34) - eng.steerVisual * 70,
              vy: 115 + Math.random() * 70,
              color: drifting ? '#fde047' : '#fb923c',
              coreColor: '#ffffff',
              size: drifting ? 3.5 + Math.random() * 2 : 2.8 + Math.random() * 1.6,
              maxLife: 0.2 + Math.random() * 0.12,
              gravity: 20,
              drag: 0.93,
            });
          }
        }

        // Update Rival Karts & Check Collisions / Overtakes
        for (const rival of eng.rivals) {
          rival.z += rival.speed * dt;
          if (rival.z > eng.finishZ + 40 * SEGMENT_LENGTH) {
            rival.z = eng.finishZ + 40 * SEGMENT_LENGTH;
          }

          if (cfg.rivalWeave && !rival.overtaken && rival.z > eng.playerZ + 400 && rival.z < eng.playerZ + 12000) {
            rival.laneTimer -= dt;
            if (rival.laneTimer <= 0) {
              rival.laneTimer = 2.4 + (rival.id % 3) * 0.9;
              const lanes = [-0.58, 0, 0.58];
              rival.targetOffset = lanes[(rival.id + Math.floor(eng.elapsedSec)) % 3];
            }
            rival.offset = lerp(rival.offset, rival.targetOffset, 1 - Math.exp(-1.4 * dt));
          }

          // Overtake check
          if (!rival.overtaken && rival.z < eng.playerZ - 140 && rival.z > eng.playerZ - 1400) {
            rival.overtaken = true;
            eng.overtakes += 1;
            eng.overtakeCombo += 1;
            if (eng.overtakeCombo > eng.maxCombo) eng.maxCombo = eng.overtakeCombo;
            const pts = 100 * Math.min(5, eng.overtakeCombo);
            eng.score += pts;
            eng.nitro = Math.min(100, eng.nitro + 9);
            const label = eng.overtakeCombo >= 2 ? `超车连击 ×${eng.overtakeCombo} +${pts}!` : `漂亮超车 +${pts}!`;
            eng.lastCallout = label;
            const passX = CANVAS_W / 2 + (rival.offset < eng.playerX ? -70 : 70);
            spawnPopup(passX, CANVAS_H - 110, label, '#67e8f9', 'N2O +9%');
            emitKoiBurst(eng.koiParticles, passX, CANVAS_H - 96, '#38bdf8', {
              count: 8,
              speed: 120,
              coreColor: '#fef9c3',
              kind: 'starGlint',
              gravity: 40,
              ringRadius: 18,
              withPaw: eng.overtakeCombo >= 3,
            });
            if (sfxRef.current) soundEngine.playJump();
          }

          // Fair & bouncy rival collision check
          if (Math.abs(rival.z - eng.playerZ) < 155 && Math.abs(rival.offset - eng.playerX) < 0.34) {
            if (eng.bumpCooldown <= 0) {
              eng.bumpCooldown = 0.78;
              eng.overtakeCombo = 0;
              const pushSign = eng.playerX >= rival.offset ? 1 : -1;
              eng.playerX = clamp(eng.playerX + pushSign * 0.28, -1.35, 1.35);
              rival.z += 120;
              eng.speed = Math.max(cfg.maxSpeed * 0.28, eng.speed * 0.48);
              eng.shakeTimer = 0.24;
              eng.shakeIntensity = 7;
              eng.lastCallout = '擦碰减速！重整节奏加速超车！';
              const bumpX = CANVAS_W / 2 - pushSign * 26;
              spawnVfx('critImpact', bumpX, CANVAS_H - 64, '#f43f5e', '#fde047', 1.25, 0.3);
              emitKoiExplosion(eng.koiParticles, bumpX, CANVAS_H - 64, '#f97316', 1.15);
              emitKoiBurst(eng.koiParticles, bumpX, CANVAS_H - 64, '#fb7185', {
                count: 10,
                speed: 175,
                coreColor: '#fef08a',
                kind: 'crystalShard',
                gravity: 240,
                ringRadius: 26,
              });
              spawnPopup(CANVAS_W / 2, CANVAS_H - 118, '◆ 擦碰减速!', '#fb7185');
              if (sfxRef.current) soundEngine.playHit();
            }
          }
        }

        // Check Honey Coin Orb pickups
        for (const coin of eng.coins) {
          if (coin.collected) continue;
          if (Math.abs(coin.z - eng.playerZ) < 150 && Math.abs(coin.offset - eng.playerX) < 0.33) {
            coin.collected = true;
            eng.coinsCollected += 1;
            eng.score += 150;
            eng.nitro = Math.min(100, eng.nitro + 18);
            eng.lastCallout = `拾取蜜罐币！+150分 · N2O +18% · +1 币`;
            const pickupX = CANVAS_W / 2 + Math.round(eng.steerVisual * 14);
            spawnVfx('magicNova', pickupX, CANVAS_H - 72, '#f59e0b', '#fef08a', 0.95, 0);
            // Spinning goldCoin + starGlint + shockRing burst on coin/turbo pickup!
            emitKoiBurst(eng.koiParticles, pickupX, CANVAS_H - 74, '#facc15', {
              count: 10,
              speed: 145,
              coreColor: '#ffffff',
              kind: 'starGlint',
              gravity: 90,
              ringRadius: 26,
            });
            for (let c = 0; c < 5; c++) {
              const ang = -Math.PI * 0.2 - Math.random() * Math.PI * 0.6;
              const spd = 95 + Math.random() * 110;
              spawnKoiParticle(eng.koiParticles, {
                kind: 'goldCoin',
                x: pickupX + (Math.random() - 0.5) * 16,
                y: CANVAS_H - 76,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                color: '#facc15',
                coreColor: '#fef9c3',
                size: 5 + Math.random() * 2,
                maxLife: 0.65 + Math.random() * 0.35,
                gravity: 260,
                drag: 0.97,
              });
            }
            spawnPopup(CANVAS_W / 2, CANVAS_H - 122, '★ +150', '#fde047', 'N2O +18% · +1币');
            if (sfxRef.current) soundEngine.playClick();
          }
        }

        // Check Finish Line Crossing!
        if (eng.playerZ >= eng.finishZ) {
          finalizeRace();
        }
      } else if (eng.phase === 'finished') {
        // Gentle celebratory coast past the checkered arch
        eng.speed = Math.max(0, eng.speed - cfg.accel * 0.7 * dt);
        eng.playerZ = Math.min(eng.finishZ + (RUNWAY_SEGMENTS - 40) * SEGMENT_LENGTH, eng.playerZ + eng.speed * dt);
        const coastLerp = 1 - Math.exp(-6 * dt);
        eng.steerVisual = lerp(eng.steerVisual, 0, coastLerp);
        eng.nitroVisual = lerp(eng.nitroVisual, 0, coastLerp);
        eng.finishCelebrationTimer = Math.max(0, eng.finishCelebrationTimer - dt);
        if ((eng.isNewBestTime || eng.finalRank === 'S') && eng.finishCelebrationTimer > 0.4) {
          eng.finishFireworkAccum -= dt;
          if (eng.finishFireworkAccum <= 0) {
            eng.finishFireworkAccum = 0.72;
            const fxX = CANVAS_W * (0.22 + Math.random() * 0.56);
            const fxY = CANVAS_H * (0.28 + Math.random() * 0.24);
            emitKoiVictoryShower(eng.koiParticles, fxX, fxY, 22);
          }
        }
      }

      // Update drifting sakura petals
      if (eng.phase !== 'paused' && eng.petals.length > 0) {
        const windBoost = 1 + (eng.speed / cfg.maxSpeed) * 1.4;
        for (const p of eng.petals) {
          p.x += (p.vx * windBoost + Math.sin(eng.visualTime * 2.5 + p.phase) * 18) * dt;
          p.y += p.vy * dt;
          if (p.x < -10) p.x = CANVAS_W + 8;
          if (p.y > CANVAS_H + 10) {
            p.y = -8;
            p.x = Math.random() * CANVAS_W;
          }
        }
      }

      // Update VFX, popups, confetti
      if (eng.phase !== 'paused') {
        for (let i = eng.fx.length - 1; i >= 0; i--) {
          eng.fx[i].life -= dt;
          if (eng.fx[i].life <= 0) eng.fx.splice(i, 1);
        }
        for (let i = eng.popups.length - 1; i >= 0; i--) {
          const p = eng.popups[i];
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) eng.popups.splice(i, 1);
        }
        for (let i = eng.confetti.length - 1; i >= 0; i--) {
          const c = eng.confetti[i];
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.vy += 320 * dt;
          c.life -= dt;
          if (c.life <= 0) eng.confetti.splice(i, 1);
        }
        updateKoiParticles(eng.koiParticles, dt);
      }

      // ---------------- RENDER PSEUDO-3D HIGHWAY ----------------
      const renderHighway = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        if (canvas.width <= 0 || canvas.height <= 0) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.save();
        try {

          // Screen shake on bump or heavy nitro roar
          if (eng.shakeTimer > 0 && !isPixelcoreReducedMotion()) {
            const mag = eng.shakeIntensity * (eng.shakeTimer / 0.24);
            ctx.translate(
              Math.round((Math.random() - 0.5) * mag * 2),
              Math.round((Math.random() - 0.5) * mag * 2)
            );
          }

          const horizonBaseY = 186 + eng.hillPitchOffset;
          const roadSpanY = CANVAS_H - horizonBaseY;
          const effectiveDepth = CAMERA_DEPTH * (1 - eng.nitroVisual * 0.08);

          // 1. Sky + Parallax Skyline
          drawSkyAndParallax(ctx, cfg, horizonBaseY, eng.skyOffset, eng.visualTime);

          // Ground backdrop below horizon (in case hills dip)
          ctx.fillStyle = cfg.grassDark;
          ctx.fillRect(0, Math.round(horizonBaseY), CANVAS_W, CANVAS_H - Math.round(horizonBaseY) + 12);

          // 2. Camera coordinates
          const cameraZ = eng.playerZ - PLAYER_Z_OFFSET;
          const baseIdx = clamp(Math.floor(cameraZ / SEGMENT_LENGTH), 0, eng.segments.length - 1);
          const baseSeg = eng.segments[baseIdx];
          const basePct = clamp((cameraZ - baseSeg.z1) / SEGMENT_LENGTH, 0, 1);

          const playerSegIdx = clamp(Math.floor(eng.playerZ / SEGMENT_LENGTH), 0, eng.segments.length - 1);
          const playerSeg = eng.segments[playerSegIdx];
          const playerPct = clamp((eng.playerZ - playerSeg.z1) / SEGMENT_LENGTH, 0, 1);
          const playerY = lerp(playerSeg.y1, playerSeg.y2, playerPct);

          const cameraX = eng.playerX * ROAD_WIDTH;
          const cameraY = playerY + CAMERA_HEIGHT;

          // Project & draw road segments FRONT-TO-BACK with hill horizon occlusion
          let curveX = 0;
          let curveDx = -(baseSeg.curve * basePct);
          let maxY = CANVAS_H;

          const startSeg = Math.max(0, baseIdx);
          const endSeg = Math.min(eng.segments.length - 1, baseIdx + DRAW_DISTANCE);

          for (let i = startSeg; i <= endSeg; i++) {
            const seg = eng.segments[i];
            seg.visible = false;
            seg.clipY = maxY;

            const dz1 = seg.z1 - cameraZ;
            const dz2 = seg.z2 - cameraZ;

            const x1World = curveX - cameraX;
            const x2World = curveX + curveDx - cameraX;
            curveX += curveDx;
            curveDx += seg.curve;

            if (dz2 <= 60) continue;
            const safeDz1 = Math.max(60, dz1);

            const scale1 = effectiveDepth / safeDz1;
            const scale2 = effectiveDepth / dz2;

            const sx1 = CANVAS_W / 2 + scale1 * x1World * (CANVAS_W / 2);
            const sy1 = horizonBaseY - scale1 * (seg.y1 - cameraY) * roadSpanY;
            const sw1 = scale1 * ROAD_WIDTH * (CANVAS_W / 2);

            const sx2 = CANVAS_W / 2 + scale2 * x2World * (CANVAS_W / 2);
            const sy2 = horizonBaseY - scale2 * (seg.y2 - cameraY) * roadSpanY;
            const sw2 = scale2 * ROAD_WIDTH * (CANVAS_W / 2);

            seg.sx1 = sx1;
            seg.sy1 = sy1;
            seg.sw1 = sw1;
            seg.scale1 = scale1;
            seg.sx2 = sx2;
            seg.sy2 = sy2;
            seg.sw2 = sw2;
            seg.scale2 = scale2;

            if (sy2 >= maxY || sy1 <= sy2) continue;
            seg.visible = true;

            const drawY1 = Math.min(sy1, maxY);
            const drawY2 = sy2;

            // Grass / Terrain scanline band
            ctx.fillStyle = seg.isAlt ? cfg.grassDark : cfg.grassLight;
            ctx.fillRect(0, Math.floor(drawY2), CANVAS_W, Math.ceil(drawY1 - drawY2) + 1);

            // Cyber neon deck grid lines on terrain
            if (cfg.id === 'cyber' && i % 2 === 0) {
              ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
              ctx.fillRect(0, Math.floor(drawY2), CANVAS_W, 1);
            }

            // Rumble strip curbs
            const r1 = sw1 * 1.15;
            const r2 = sw2 * 1.15;
            drawPolygon(
              ctx,
              sx1 - r1,
              drawY1,
              sx1 + r1,
              drawY1,
              sx2 + r2,
              drawY2,
              sx2 - r2,
              drawY2,
              seg.isAlt ? cfg.rumbleDark : cfg.rumbleLight
            );

            // Main asphalt highway trapezoid
            drawPolygon(
              ctx,
              sx1 - sw1,
              drawY1,
              sx1 + sw1,
              drawY1,
              sx2 + sw2,
              drawY2,
              sx2 - sw2,
              drawY2,
              seg.isAlt ? cfg.roadDark : cfg.roadLight
            );

            // Optional luminous road shoulder trim lines (Sakura / Cyber)
            if (cfg.edgeGlowColor) {
              const e1 = Math.max(1.2, sw1 * 0.03);
              const e2 = Math.max(0.8, sw2 * 0.03);
              drawPolygon(
                ctx,
                sx1 - sw1,
                drawY1,
                sx1 - sw1 + e1,
                drawY1,
                sx2 - sw2 + e2,
                drawY2,
                sx2 - sw2,
                drawY2,
                cfg.edgeGlowColor
              );
              drawPolygon(
                ctx,
                sx1 + sw1 - e1,
                drawY1,
                sx1 + sw1,
                drawY1,
                sx2 + sw2,
                drawY2,
                sx2 + sw2 - e2,
                drawY2,
                cfg.edgeGlowColor
              );
            }

            // 3-Lane dashed markings
            if (!seg.isAlt) {
              const lw1 = Math.max(1.2, sw1 * 0.026);
              const lw2 = Math.max(0.8, sw2 * 0.026);
              for (const laneFrac of [-0.333, 0.333]) {
                const lx1 = sx1 + sw1 * laneFrac;
                const lx2 = sx2 + sw2 * laneFrac;
                drawPolygon(
                  ctx,
                  lx1 - lw1,
                  drawY1,
                  lx1 + lw1,
                  drawY1,
                  lx2 + lw2,
                  drawY2,
                  lx2 - lw2,
                  drawY2,
                  cfg.laneColor
                );
              }
            }

            // Checkered Start / Finish paint strip on asphalt
            if (seg.isFinish || seg.isStart) {
              const squares = 10;
              for (let sq = 0; sq < squares; sq++) {
                const f0 = -1 + (sq / squares) * 2;
                const f1 = -1 + ((sq + 1) / squares) * 2;
                const isWhite = (sq + (seg.isFinish ? 0 : 1)) % 2 === 0;
                drawPolygon(
                  ctx,
                  sx1 + sw1 * f0,
                  drawY1,
                  sx1 + sw1 * f1,
                  drawY1,
                  sx2 + sw2 * f1,
                  drawY2,
                  sx2 + sw2 * f0,
                  drawY2,
                  isWhite ? '#ffffff' : '#0f172a'
                );
              }
            }

            maxY = drawY2;
          }

          // 3. Bucket coins & rival karts into their current visible segments
          const coinBuckets = new Map<number, CoinOrb[]>();
          for (const coin of eng.coins) {
            if (coin.collected) continue;
            const sIdx = Math.floor(coin.z / SEGMENT_LENGTH);
            if (sIdx < startSeg || sIdx > endSeg) continue;
            const arr = coinBuckets.get(sIdx);
            if (arr) arr.push(coin);
            else coinBuckets.set(sIdx, [coin]);
          }

          const rivalBuckets = new Map<number, RivalKart[]>();
          for (const rival of eng.rivals) {
            const sIdx = Math.floor(rival.z / SEGMENT_LENGTH);
            if (sIdx < startSeg || sIdx > endSeg) continue;
            const arr = rivalBuckets.get(sIdx);
            if (arr) arr.push(rival);
            else rivalBuckets.set(sIdx, [rival]);
          }

          // 4. Draw roadside props, arches, coins, and rival karts BACK-TO-FRONT with hill clipping!
          for (let i = endSeg; i >= startSeg; i--) {
            const seg = eng.segments[i];
            if (seg.scale1 <= 0 || seg.clipY <= 0) continue;

            const spriteScale = seg.scale1 * 1290;
            if (spriteScale < 0.045 || spriteScale > 4.2) continue;

            const hasProps = seg.props.length > 0;
            const segCoins = coinBuckets.get(i);
            const segRivals = rivalBuckets.get(i);
            const hasArch = seg.isFinish || seg.isStart;

            if (!hasProps && !segCoins && !segRivals && !hasArch) continue;

            ctx.save();
            try {
              ctx.beginPath();
              ctx.rect(0, 0, CANVAS_W, seg.clipY);
              ctx.clip();

              // Roadside scenery & Torii arches
              for (const prop of seg.props) {
                if (prop.kind === 'torii') {
                  drawToriiArch(ctx, seg.sx1, seg.sy1, seg.sw1, spriteScale);
                } else {
                  const px = seg.sx1 + seg.sw1 * prop.offset;
                  drawScenerySprite(ctx, prop, px, seg.sy1, spriteScale, eng.visualTime);
                }
              }

              // Start / Finish Checkered Arches
              if (seg.isStart) {
                drawCheckeredArch(ctx, seg.sx1, seg.sy1, seg.sw1, spriteScale, 'START', cfg.accentColor);
              } else if (seg.isFinish) {
                drawCheckeredArch(ctx, seg.sx1, seg.sy1, seg.sw1, spriteScale, 'FINISH', '#facc15');
              }

              // Golden Honey Coin orbs
              if (segCoins) {
                for (const coin of segCoins) {
                  const pct = clamp((coin.z - seg.z1) / SEGMENT_LENGTH, 0, 1);
                  const cx = lerp(seg.sx1, seg.sx2, pct) + lerp(seg.sw1, seg.sw2, pct) * coin.offset;
                  const cy = lerp(seg.sy1, seg.sy2, pct);
                  const cs = lerp(seg.scale1, seg.scale2, pct) * 1290;
                  drawHoneyCoinOrb(ctx, cx, cy, cs, coin.bobPhase, eng.visualTime);
                }
              }

              // Rival Furry Karts
              if (segRivals) {
                for (const rival of segRivals) {
                  const pct = clamp((rival.z - seg.z1) / SEGMENT_LENGTH, 0, 1);
                  const rx = lerp(seg.sx1, seg.sx2, pct) + lerp(seg.sw1, seg.sw2, pct) * rival.offset;
                  const ry = lerp(seg.sy1, seg.sy2, pct);
                  const rs = lerp(seg.scale1, seg.scale2, pct) * 1290;
                  drawRivalKart(ctx, rival, rx, ry, rs, eng.visualTime);
                }
              }
            } finally {
              ctx.restore();
            }
          }

          // 5. Drifting Sakura Petals overlay
          if (eng.petals.length > 0) {
            for (const p of eng.petals) {
              rect(ctx, p.x, p.y, p.size, p.size, '#fbcfe8');
              rect(ctx, p.x + 1, p.y + 1, Math.max(1, p.size - 2), Math.max(1, p.size - 2), '#fff1f2');
            }
          }

          // 6. Player Rear-View Furry Sports Kart
          drawPlayerFurryKart(
            ctx,
            characterRef.current,
            eng.steerVisual,
            inp.down && eng.phase === 'playing',
            eng.nitroActive,
            clamp(eng.speed / cfg.maxSpeed, 0, 1.4),
            eng.bumpCooldown,
            eng.visualTime
          );

          // 7. Blazing Nitro Speed Lines
          drawNitroSpeedLines(ctx, eng.nitroVisual, eng.visualTime);

          // 8. Pixelfx Kinetic VFX (critImpact, dashCone, magicNova) & Koi-Density Micro-Pixel Particles
          for (const fxItem of eng.fx) {
            drawPixelfxEffect(ctx, fxItem, now);
          }
          renderKoiParticles(ctx, eng.koiParticles, now);

          // 9. Finish Confetti Burst
          for (const c of eng.confetti) {
            rect(ctx, c.x, c.y, c.size, c.size, c.color);
          }

          // 10. Floating Score / Overtake / Pickup Popups
          for (const pop of eng.popups) {
            const alpha = clamp(pop.life / 0.35, 0, 1);
            ctx.save();
            try {
              ctx.globalAlpha = alpha;
              ctx.textAlign = 'center';
              ctx.font = '900 13px monospace';
              ctx.fillStyle = '#0f172a';
              ctx.fillText(pop.text, Math.round(pop.x) + 2, Math.round(pop.y) + 2);
              ctx.fillStyle = pop.color;
              ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
              if (pop.subtext) {
                ctx.font = 'bold 10px monospace';
                ctx.fillStyle = '#0f172a';
                ctx.fillText(pop.subtext, Math.round(pop.x) + 1, Math.round(pop.y) + 14);
                ctx.fillStyle = '#fef9c3';
                ctx.fillText(pop.subtext, Math.round(pop.x), Math.round(pop.y) + 13);
              }
            } finally {
              ctx.restore();
            }
          }

          // 11. In-Canvas Top HUD Bar & Countdown Traffic Light
          drawCanvasOverlayHud(ctx, eng, cfg);

        } finally {
          ctx.restore();
        }
      };
      renderHighway();

      if (eng.phase === 'paused') {
        pausedFrameDrawnRef.current = true;
        return;
      }
      pausedFrameDrawnRef.current = false;

      // Throttled React HUD sync (~15Hz) only during active simulation phases
      if (eng.phase === 'playing' || eng.phase === 'countdown') {
        hudAccum += dt;
        if (hudAccum >= 0.065) {
          hudAccum = 0;
          syncHudFromEngine();
        }
      }
      } finally {
        inTick = false;
      }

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
  }, [finalizeRace, open, spawnPopup, spawnVfx, syncHudFromEngine]);

  if (!open) return null;

  const cfg = TRACK_CONFIGS[hud.trackId];
  const trackBest = bestRecords[hud.trackId];
  const progressPct = clamp((hud.distanceM / Math.max(1, hud.targetDistanceM)) * 100, 0, 100);
  const finishRankStyle = RACER_RANK_STYLES[hud.finalRank];

  const bindHoldInput = (key: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore pointer capture errors on synthetic/unsupported pointers
      }
      touchInputSetsRef.current[key].add(e.pointerId);
      syncInputAction(key);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      touchInputSetsRef.current[key].delete(e.pointerId);
      syncInputAction(key);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      touchInputSetsRef.current[key].delete(e.pointerId);
      syncInputAction(key);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      touchInputSetsRef.current[key].delete(e.pointerId);
      syncInputAction(key);
    },
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="福瑞像素赛车"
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
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="px-modal max-h-[96dvh] w-full max-w-4xl text-slate-100 h-[min(94dvh,720px)] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Header Bar */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-1.5 px-2.5 py-1.5 [@media(max-height:480px)]:py-0.5 sm:gap-2 sm:px-3">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="racer" size={24} className="!h-7 !w-7 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6 shrink-0" />
            <h2 className="truncate text-sm font-black tracking-wide text-cyan-200 sm:text-base">
              霓虹星穹像素赛车
            </h2>
            <span className="px-plate hidden shrink-0 items-center gap-1 text-[10px] text-amber-200 sm:inline-flex">
              <PixelUiIcon name={cfg.icon} size={12} />
              <span>
                {cfg.name} · {cfg.difficultyLabel}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="px-plate hidden py-1 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={14} />
              <span className="font-mono">{walletCoins}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                toggleAutoCruise();
              }}
              data-active={autoCruise ? 'true' : undefined}
              className={`px-btn hidden shrink-0 px-2 py-1 text-[11px] sm:inline-flex ${autoCruise ? 'px-btn-accent' : ''}`}
              title="切换自动油门辅助（开启后自动加速，也可随时用 W/↑ 或 S/↓ 控制）"
            >
              巡航:{autoCruise ? '开' : '关'}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                togglePause();
              }}
              disabled={hud.phase !== 'playing' && hud.phase !== 'countdown' && hud.phase !== 'paused'}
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
              data-bgm-mute-toggle="true"
              onClick={(e) => {
                e.currentTarget.blur();
                toggleSfx();
              }}
              className="px-btn px-btn-icon"
              title={sfxEnabled ? '关闭音效' : '开启音效'}
              aria-label={sfxEnabled ? '关闭音效' : '开启音效'}
            >
              {sfxEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                startRace();
              }}
              className="px-btn px-btn-icon hidden sm:inline-flex"
              title="重新发车"
              aria-label="重新发车"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-close"
              title="关闭 (ESC)"
              aria-label="关闭窗口"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 3 Progressive Tracks Selector Strip */}
        <div className="grid shrink-0 grid-cols-3 gap-1 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-1 [@media(max-height:480px)]:py-0.5 sm:gap-1.5 sm:px-3">
          {TRACK_ORDER.map((tid) => {
            const t = TRACK_CONFIGS[tid];
            const active = hud.trackId === tid;
            const rec = bestRecords[tid];
            const compactName =
              tid === 'sunset' ? '日落海滨' : tid === 'sakura' ? '樱花山谷' : '赛博高架';
            return (
              <button
                key={tid}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  selectTrack(tid);
                }}
                className={`flex min-w-0 items-center justify-between border-2 px-1.5 py-1 text-left transition sm:px-2.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 ${
                  active
                    ? 'border-cyan-400 bg-cyan-950/75 text-white'
                    : 'border-[var(--px-ink)] bg-[var(--px-card-bg)] text-slate-300 hover:border-slate-400'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 truncate text-[11px] font-black sm:text-xs">
                    <PixelUiIcon name={t.icon} size={13} className="shrink-0" />
                    <span className="truncate sm:hidden">{compactName}</span>
                    <span className="hidden truncate sm:inline">{t.name}</span>
                  </div>
                  <div className="flex items-center gap-0.5 truncate text-[10px] text-slate-300/90 [@media(max-height:480px)]:hidden">
                    <span className="hidden truncate sm:inline">{t.subtitle} · </span>
                    <span className="shrink-0">+{t.basePrize}</span>
                    <PixelUiIcon name="honey" size={10} className="shrink-0" />
                  </div>
                </div>
                <div className="ml-1.5 hidden shrink-0 flex-col items-end sm:flex">
                  {active && (
                    <span className="border border-[var(--px-ink)] bg-cyan-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 [@media(max-height:480px)]:hidden">
                      已选
                    </span>
                  )}
                  {rec && (
                    <span className="mt-0.5 font-mono text-[10px] font-bold text-amber-300">
                      {rec.bestRank} · {formatRaceTime(rec.bestTimeSec)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Content Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto p-2 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:grid [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:grid-cols-[minmax(0,1fr)_184px] [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:grid-rows-[minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:items-stretch [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:overflow-hidden sm:grid sm:grid-cols-[minmax(0,1fr)_220px] sm:grid-rows-[minmax(0,1fr)] sm:items-stretch sm:overflow-hidden">
          {/* Left Canvas Stage + Compact On-Screen Controls */}
          <div className="flex min-w-0 shrink-0 flex-col items-stretch gap-1.5 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)_and_(min-width:520px)]:h-full [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:shrink [@media(max-height:480px)_and_(min-width:520px)]:justify-center sm:h-full sm:min-h-0 sm:flex-1 sm:shrink sm:justify-center">
            <div
              className={`relative flex w-full flex-1 items-center justify-center overflow-hidden sm:min-h-0 ${
                hud.phase !== 'playing' ? 'min-h-[260px]' : 'min-h-[200px]'
              } [@media(max-height:480px)_and_(max-width:519px)]:min-h-[175px] [@media(max-height:480px)_and_(min-width:520px)]:min-h-0`}
              style={{ containerType: 'size', flex: '1 1 0px' }}
            >
              <div
                className="relative aspect-[640/420] max-h-full max-w-full overflow-hidden border-2 border-[var(--px-ink)] bg-[#080d1a] shadow-[4px_4px_0_0_#070412]"
                style={{
                  width: 'min(100cqw, calc(100cqh * 640 / 420))',
                  height: 'min(100cqh, calc(100cqw * 420 / 640))',
                }}
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  className="block h-full w-full select-none touch-none"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              {/* Ready Overlay */}
              {hud.phase === 'ready' && (
                <div className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#0e0c1d]/92 px-3 py-2 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 text-center">
                  <div className="my-auto flex w-full max-w-md flex-col items-center">
                  <PixelArcadeCartridgeIcon id="racer" size={26} className="mb-0.5 [@media(max-height:480px)]:hidden" />
                  <h3 className="text-base font-black text-cyan-200 sm:text-lg [@media(max-height:480px)]:text-sm [@media(max-height:480px)]:leading-tight">
                    霓虹星穹像素赛车
                  </h3>
                  <p className="mt-0.5 max-w-md text-[11px] leading-snug text-slate-200 [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-tight">
                    当前赛道：
                    <strong className="inline-flex items-center gap-1 align-bottom text-amber-300">
                      <PixelUiIcon name={cfg.icon} size={12} />
                      <span>{cfg.fullLabel}</span>
                    </strong>
                    <br />
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      使用 <strong className="text-sky-300">A/D 或 ←/→</strong> 过弯漂移，
                      <strong className="text-orange-300">Space / Shift</strong> 启动氮气冲刺！
                    </span>
                    <span className="md:hidden [@media(pointer:coarse)]:inline">
                      使用下方 <strong className="text-sky-300">左 / 右踏板</strong> 过弯漂移，
                      <strong className="text-orange-300">长按氮气</strong> 启动冲刺！
                    </span>
                  </p>
                  <div className="mt-1.5 hidden w-full max-w-md grid-cols-3 gap-1.5 text-[10px] sm:grid [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:gap-1">
                    <div className="border-2 border-amber-400/60 bg-[var(--px-bg-2)] px-1.5 py-1 [@media(max-height:480px)]:py-0.5">
                      <div className="flex items-center justify-center gap-1 font-black text-amber-200">
                        <PixelUiIcon name="honey" size={11} />
                        <span>蜜罐币</span>
                      </div>
                      <div className="inline-flex items-center justify-center gap-0.5 text-slate-300">
                        <span>得分 + 充能 +1</span>
                        <PixelUiIcon name="honey" size={10} />
                      </div>
                    </div>
                    <div className="border-2 border-cyan-400/60 bg-[var(--px-bg-2)] px-1.5 py-1 [@media(max-height:480px)]:py-0.5">
                      <div className="flex items-center justify-center gap-1 font-black text-cyan-200">
                        <PixelUiIcon name="firework" size={11} />
                        <span>极速超车</span>
                      </div>
                      <div className="text-slate-300">连击 +100~500 分</div>
                    </div>
                    <div className="border-2 border-fuchsia-400/60 bg-[var(--px-bg-2)] px-1.5 py-1 [@media(max-height:480px)]:py-0.5">
                      <div className="flex items-center justify-center gap-1 font-black text-fuchsia-200">
                        <PixelUiIcon name="trophy" size={11} />
                        <span>冲线评级</span>
                      </div>
                      <div className="text-slate-300">S/A/B/C 丰厚蜜罐奖</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => startRace()}
                    className="px-btn px-btn-accent mt-2 px-5 py-1.5 text-xs sm:text-sm [@media(max-height:480px)]:mt-1.5 [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      引擎点火出发！
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden">（空格 / Enter）</span>
                    </span>
                  </button>
                  </div>
                </div>
              )}

              {/* Paused Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#0e0c1d]/92 px-4 py-3 text-center">
                  <div className="px-card my-auto flex w-full max-w-sm flex-col items-center bg-[#120d26]/95 px-6 py-4 shadow-[4px_4px_0_0_#070412]">
                    <div className="mb-1.5 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#331126] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-cyan-200" />
                    </div>
                    <h3 className="mt-0.5 text-base font-black tracking-wide text-cyan-200 sm:text-lg">
                      游戏已暂停
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> · [P] 继续 · [R] 重开</span>
                    </h3>
                    <p className="mt-1 inline-flex items-center justify-center gap-1 text-xs text-slate-300">
                      <PixelUiIcon name={cfg.icon} size={13} />
                      <span className="tabular-nums">
                        {cfg.name} · {hud.distanceM}/{hud.targetDistanceM}m · {formatRaceTime(hud.elapsedSec)}
                      </span>
                    </p>
                    <div className="mt-3.5 flex gap-2.5">
                      <button
                        type="button"
                        onClick={togglePause}
                        className="px-btn px-btn-accent px-5 py-1.5 text-xs"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>
                          继续冲刺
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startRace()}
                        className="px-btn px-4 py-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>
                          重新发车
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Finished Checkered Celebration Overlay */}
              {hud.phase === 'finished' && (
                <div className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#0e0b24]/94 px-4 py-3 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1.5 text-center">
                  <div className="my-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-1.5 [@media(max-height:480px)]:mb-1 flex items-center justify-center gap-3 [@media(max-height:480px)]:gap-2">
                    <div
                      className={`flex h-16 w-16 [@media(max-height:480px)]:h-11 [@media(max-height:480px)]:w-11 shrink-0 flex-col items-center justify-center border-2 bg-gradient-to-br shadow-[3px_3px_0_0_#070412] ${finishRankStyle.badgeClass}`}
                    >
                      <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">
                        RANK
                      </span>
                      <span className="font-mono text-3xl [@media(max-height:480px)]:text-xl font-black leading-none">
                        {hud.finalRank}
                      </span>
                    </div>
                    <div className="text-left">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-plate inline-flex items-center gap-1 border-amber-400 px-2.5 py-0.5 text-[11px] text-amber-200">
                          <Sparkles className="h-3 w-3" />
                          <span>冲线完赛 · {finishRankStyle.subtitle}</span>
                        </span>
                        {hud.isNewBestTime && (
                          <span className="inline-flex items-center gap-1 border-2 border-yellow-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-[2px_2px_0_0_#070412]">
                            ★ 刷新最高纪录!
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 font-mono text-2xl [@media(max-height:480px)]:text-xl font-black leading-none text-white">
                        {formatRaceTime(hud.elapsedSec)}
                      </h3>
                    </div>
                  </div>
                  <div className="mt-2 [@media(max-height:480px)]:mt-1 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-200">
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="star" size={12} />
                      <span>得分</span>
                      <strong className="text-cyan-300">{hud.score.toLocaleString()}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="firework" size={12} />
                      <span>超车</span>
                      <strong className="text-emerald-300">{hud.overtakes}</strong>
                      <span>（最高连击 {hud.maxCombo}）</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="honey" size={12} />
                      <span>拾取</span>
                      <strong className="text-amber-300">{hud.coinsCollected}</strong>
                    </span>
                  </div>
                  {hud.creditFailed ? (
                    <div
                      role="alert"
                      className="px-plate mt-2 [@media(max-height:480px)]:mt-1 inline-flex flex-wrap items-center justify-center gap-1 border-rose-400 px-3.5 py-1.5 [@media(max-height:480px)]:py-0.5 text-xs text-rose-200"
                    >
                      <span>× 账本存储写入失败，本局蜜罐币暂未入账，请释放存储空间后重试</span>
                    </div>
                  ) : (
                    <div className="px-plate mt-2 [@media(max-height:480px)]:mt-1 inline-flex flex-wrap items-center justify-center gap-1 border-amber-400 px-3.5 py-1.5 [@media(max-height:480px)]:py-0.5 text-xs text-amber-200">
                      <PixelUiIcon name="honey" size={14} />
                      <span>完赛奖励 +{hud.totalCoinsEarned} 蜜罐币</span>
                      {!hud.afkNoInputPenalty && (
                        <span className="ml-1 text-[11px] text-amber-300/90">
                          (赛道 +{hud.basePrizeAwarded}
                          {hud.rankCoinsBonus > 0 ? ` · ${hud.finalRank}级 +${hud.rankCoinsBonus}` : ''}
                          {hud.coinsCollected > 0 ? ` · 拾取 +${hud.coinsCollected}` : ''})
                        </span>
                      )}
                    </div>
                  )}
                  {hud.recordSaveFailed && !hud.creditFailed && (
                    <p role="alert" className="mt-1 text-[11px] font-bold text-rose-200">
                      × 本地存储空间不足，本局赛道纪录未能保存，请释放空间后重试。
                    </p>
                  )}
                  {hud.afkNoInputPenalty && (
                    <p className="mt-1 text-[11px] font-bold text-amber-300/90">
                      自动巡航全程未操作，本局不发放蜜罐币且不计入赛道纪录
                    </p>
                  )}
                  <div className="mt-3 [@media(max-height:480px)]:mt-1.5 flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => startRace()}
                      className="px-btn px-btn-accent px-5 py-2 [@media(max-height:480px)]:!min-h-[30px] [@media(max-height:480px)]:py-1 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        再飙一局
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [Space / R]</span>
                      </span>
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

            {/* Compact On-Screen Touch/Click Controls + Callout Strip */}
            <div className="mx-auto flex w-full max-w-[640px] shrink-0 flex-col gap-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-2.5 sm:py-1 [@media(max-height:480px)]:py-0.5 [[data-px-fullscreen=true]_&]:max-w-none">
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate text-xs font-bold text-cyan-200">
                  {hud.lastCallout}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowTouchPedals((prev) => !prev);
                  }}
                  className="px-btn inline-flex shrink-0 px-2 py-0.5 text-[10px]"
                  title="显示或隐藏屏幕触控踏板"
                >
                  {showTouchPedals ? '隐藏踏板' : '触控踏板'}
                </button>
              </div>
              {showTouchPedals &&
                (hud.phase === 'playing' || hud.phase === 'countdown' || hud.phase === 'paused') && (
                <div className="grid w-full grid-cols-4 gap-1 sm:flex sm:w-auto sm:shrink-0 sm:items-center">
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    {...bindHoldInput('left')}
                    className="px-btn min-w-0 min-h-[42px] sm:min-h-[40px] [@media(max-height:480px)]:!min-h-[34px] touch-none select-none !px-1 sm:!px-2.5 py-1 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                    <span>左</span>
                  </button>
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    {...bindHoldInput('right')}
                    className="px-btn min-w-0 min-h-[42px] sm:min-h-[40px] [@media(max-height:480px)]:!min-h-[34px] touch-none select-none !px-1 sm:!px-2.5 py-1 text-xs"
                  >
                    <span>右</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    {...bindHoldInput('down')}
                    className="px-btn min-w-0 min-h-[42px] sm:min-h-[40px] [@media(max-height:480px)]:!min-h-[34px] touch-none select-none !px-1 sm:!px-2.5 py-1 text-xs text-rose-200"
                  >
                    刹车
                  </button>
                  <button
                    type="button"
                    onContextMenu={(e) => e.preventDefault()}
                    {...bindHoldInput('nitro')}
                    className={`px-btn min-w-0 min-h-[42px] sm:min-h-[40px] [@media(max-height:480px)]:!min-h-[34px] touch-none select-none !px-1 sm:!px-2.5 py-1 text-xs ${
                      hud.nitroActive ? 'px-btn-accent' : ''
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5 shrink-0 text-orange-300" />
                    <span>氮气</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Compact Telemetry & Track Info Panel */}
          <div className="grid w-full shrink-0 grid-cols-2 gap-1 [@media(max-height:480px)_and_(min-width:520px)]:flex [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-col [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:pr-0.5 sm:flex sm:min-h-0 sm:flex-col sm:gap-1.5 sm:overflow-y-auto sm:pr-0.5">
            {/* Speed & Time Telemetry */}
            <div className="px-card min-w-0 p-1.5 sm:p-2">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-bold text-[var(--px-muted)]">
                  <Gauge className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                  <span className="truncate">实时时速</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold text-amber-300">
                  <Timer className="h-3 w-3" />
                  {formatRaceTime(hud.elapsedSec)}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-1">
                <span
                  className={`font-mono text-lg font-black tracking-tight sm:text-xl ${
                    hud.nitroActive ? 'text-cyan-300' : 'text-white'
                  }`}
                >
                  {hud.speedKmh}
                  <span className="ml-1 text-xs font-bold text-slate-400">km/h</span>
                </span>
                {hud.nitroActive && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 border border-cyan-400 bg-cyan-500/30 px-1 py-0.5 text-[10px] font-black text-cyan-200 sm:gap-1 sm:px-1.5">
                    <Flame className="h-3 w-3 text-orange-300" />
                    <span>TURBO</span>
                  </span>
                )}
              </div>

              {/* Nitro Bar */}
              <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold">
                <span className="inline-flex min-w-0 items-center gap-1 truncate text-slate-300">
                  <Zap className="h-3 w-3 shrink-0 text-amber-300" />
                  <span className="truncate">氮气槽 (N2O)</span>
                </span>
                <span className="shrink-0 font-mono text-cyan-200">{hud.nitro}%</span>
              </div>
              <div className="px-bar mt-0.5 h-2">
                <div
                  className="px-bar-fill transition-all duration-75"
                  style={{
                    width: `${clamp(hud.nitro, 0, 100)}%`,
                    backgroundColor: hud.nitroActive ? '#22d3ee' : hud.nitro >= 15 ? '#f59e0b' : '#64748b',
                  }}
                />
              </div>

              {/* Distance Bar */}
              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] font-bold sm:gap-2">
                <span className="inline-flex min-w-0 items-center gap-1 truncate text-slate-300">
                  <Flag className="h-3 w-3 shrink-0 text-emerald-300" />
                  <span className="truncate">赛道里程</span>
                </span>
                <span className="shrink-0 font-mono text-emerald-200">
                  {hud.distanceM}/{hud.targetDistanceM}m
                </span>
              </div>
              <div className="px-bar mt-0.5 h-2">
                <div
                  className="px-bar-fill transition-all duration-75"
                  style={{ width: `${progressPct}%`, backgroundColor: cfg.accentColor }}
                />
              </div>
            </div>

            {/* Score, Overtake Combo & Coins */}
            <div className="px-card flex min-w-0 flex-col justify-between p-1.5 sm:p-2">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-bold text-[var(--px-muted)]">赛道得分</span>
                <span className="shrink-0 font-mono text-sm font-black text-white">
                  {hud.score.toLocaleString()}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-1 border-t-2 border-[var(--px-ink)] pt-1 text-[11px] sm:gap-1.5">
                <div className="min-w-0 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1 py-0.5 sm:px-1.5">
                  <div className="truncate text-[10px] text-[var(--px-muted)]">超车 / 连击</div>
                  <div className="truncate font-mono font-black text-cyan-300">
                    <Flame className="mr-0.5 inline h-3 w-3 text-orange-400" />
                    {hud.overtakes}·×{hud.overtakeCombo}
                  </div>
                </div>
                <div className="min-w-0 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1 py-0.5 sm:px-1.5">
                  <div className="truncate text-[10px] text-[var(--px-muted)]">拾取蜜罐币</div>
                  <div className="flex items-center gap-0.5 truncate font-mono font-black text-amber-300 sm:gap-1">
                    <PixelUiIcon name="honey" size={12} className="shrink-0" />
                    <span className="truncate">+{hud.coinsCollected}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Track Rank Targets & Best Record */}
            <div
              className={`px-card col-span-2 min-w-0 p-1.5 sm:p-2 ${
                hud.phase === 'playing' || hud.phase === 'countdown'
                  ? '[@media(max-height:480px)_and_(max-width:519px)]:hidden'
                  : ''
              }`}
            >
              {/* Compact 1-row inline summary on short narrow viewports (e.g. 375x460 ready) */}
              <div className="hidden items-center justify-between gap-2 text-[10px] [@media(max-height:480px)_and_(max-width:519px)]:flex">
                <span className="inline-flex min-w-0 items-center gap-1 truncate font-bold text-amber-200">
                  <Trophy className="h-3 w-3 shrink-0 text-amber-300" />
                  <span className="truncate">
                    最快 {trackBest ? `${trackBest.bestRank}·${formatRaceTime(trackBest.bestTimeSec)}` : '暂无'}
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-slate-200">
                  <span className="text-yellow-200">S≤{formatRaceTime(cfg.sRankTime)}</span>
                  <span className="text-sky-200">A≤{formatRaceTime(cfg.aRankTime)}</span>
                  <span className="inline-flex items-center gap-0.5 text-cyan-300">
                    +{cfg.basePrize}
                    <PixelUiIcon name="honey" size={10} />
                  </span>
                </span>
              </div>

              <div className="[@media(max-height:480px)_and_(max-width:519px)]:hidden">
                <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-amber-200">
                  <span className="inline-flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5 text-amber-300" />
                    本赛道纪录 & 评级
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-cyan-300">
                    <span>+{cfg.basePrize}</span>
                    <PixelUiIcon name="honey" size={11} />
                  </span>
                </div>
                <div className="space-y-1 text-[10px]">
                  <div className="flex items-center justify-between border border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-0.5">
                    <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                      <PixelUiIcon name="trophy" size={11} />
                      <span>个人最快</span>
                    </span>
                    <span className="font-mono font-bold text-white">
                      {trackBest ? `${trackBest.bestRank} · ${formatRaceTime(trackBest.bestTimeSec)}` : '暂无纪录'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-0.5">
                    <span className="inline-flex items-center gap-0.5 font-bold text-yellow-200">
                      <span>S 级目标 (+20</span>
                      <PixelUiIcon name="honey" size={10} />
                      <span>)</span>
                    </span>
                    <span className="font-mono text-yellow-200">≤ {formatRaceTime(cfg.sRankTime)}</span>
                  </div>
                  <div className="flex items-center justify-between border border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-0.5">
                    <span className="inline-flex items-center gap-0.5 font-bold text-sky-200">
                      <span>A 级目标 (+10</span>
                      <PixelUiIcon name="honey" size={10} />
                      <span>)</span>
                    </span>
                    <span className="font-mono text-sky-200">≤ {formatRaceTime(cfg.aRankTime)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Key Hints */}
            <div className="px-card hidden px-2 py-1.5 text-[10px] leading-snug text-slate-300 md:block [@media(pointer:coarse)]:hidden">
              <div className="flex items-center gap-1 font-bold text-cyan-200">
                <PixelUiIcon name="gamepad" size={11} />
                <span>赛车操控指南</span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5">
                <div>
                  <strong className="text-white">A/D · ←/→</strong> 转向
                </div>
                <div>
                  <strong className="text-white">W/S · ↑/↓</strong> 速度
                </div>
                <div className="flex items-center gap-0.5">
                  <strong className="text-amber-300">Space/Shift</strong>
                  <span>氮气</span>
                </div>
                <div>
                  <strong className="text-slate-200">P</strong> 暂停 · <strong className="text-slate-200">Esc</strong> 退出
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Strip */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-0.5 text-[10px] text-[var(--px-muted)] [@media(max-height:480px)]:hidden">
          <span className="min-w-0 truncate">
            <span className="md:hidden [@media(pointer:coarse)]:inline">触控左/右过弯 · 刹车控速 · 长按氮气冲刺</span>
            <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
              操作：<strong className="text-slate-200">A/D · ←/→</strong> 过弯 ·{' '}
              <strong className="text-slate-200">W/S · ↑/↓</strong> 速度 ·{' '}
              <strong className="text-amber-300">Space/Shift</strong> 氮气 ·{' '}
              <strong className="text-slate-200">P</strong> 暂停 ·{' '}
              <strong className="text-slate-200">Esc</strong> 退出
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-amber-300/90">
            <span>完赛奖 +30/+55/+95</span>
            <PixelUiIcon name="honey" size={11} />
            <span className="hidden sm:inline">（含评级与拾取）</span>
          </span>
        </div>
      </div>
    </div>
  );
}
