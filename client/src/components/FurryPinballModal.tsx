import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { useVisibilityPause } from '../lib/useVisibilityPause';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  emitKoiBurst,
  emitKoiElectricHit,
  emitKoiTrail,
  emitKoiVictoryShower,
  renderKoiParticles,
  spawnKoiParticle,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';

// ---------------------------------------------------------------------------
// Props & Constants
// ---------------------------------------------------------------------------

interface FurryPinballModalProps {
  open: boolean;
  onClose: () => void;
}

type TableThemeId = 'cyber' | 'sakura' | 'cosmos';
type GamePhase = 'playing' | 'paused' | 'gameover';

const CANVAS_W = 460;
const CANVAS_H = 660;
const PLAY_LEFT = 18;
const CHUTE_DIVIDER_X = 406;
const PLAY_RIGHT = 442;
const PLAY_CENTER_X = (PLAY_LEFT + CHUTE_DIVIDER_X) / 2; // 212

const BALL_R = 9.5;
const GRAVITY = 720; // px/s^2
const MAX_BALL_SPEED = 1340;
const SUB_STEPS = 4;

const PLUNGER_BALL_X = (CHUTE_DIVIDER_X + PLAY_RIGHT) / 2; // 424
const PLUNGER_REST_Y = 598;
const PLUNGER_MAX_PULL = 34;

const LEFT_FLIPPER_PIVOT = { x: 126, y: 568 };
const RIGHT_FLIPPER_PIVOT = { x: 298, y: 568 };
const FLIPPER_LEN = 72;
const FLIPPER_BASE_R = 9.5;
const FLIPPER_TIP_R = 6.5;
const LEFT_REST_ANGLE = 0.46;
const LEFT_ACTIVE_ANGLE = -0.52;
const RIGHT_REST_ANGLE = Math.PI - 0.46;
const RIGHT_ACTIVE_ANGLE = Math.PI + 0.52;
const FLIPPER_UP_SPEED = 22.5;
const FLIPPER_DOWN_SPEED = 14.5;

const BALL_SAVE_DURATION = 8.0;
const NUDGE_COOLDOWN = 3.0;
const INITIAL_BALLS = 3;
const MULTIPLIER_STEPS = [1, 2, 3, 5] as const;

const BEST_STORAGE_KEY = 'dongdong_pinball_best';

const PINBALL_GRAD_CACHE_MAX = 128;
const pinballGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedPinballGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  create: () => CanvasGradient
): CanvasGradient {
  let map = pinballGradCache.get(ctx);
  if (!map) {
    map = new Map();
    pinballGradCache.set(ctx, map);
  }
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size >= PINBALL_GRAD_CACHE_MAX) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  const grad = create();
  map.set(key, grad);
  return grad;
}

const DASH_5_4 = [5, 4];
const DASH_3_3 = [3, 3];
const DASH_EMPTY: number[] = [];

// ---------------------------------------------------------------------------
// Theme Definitions
// ---------------------------------------------------------------------------

interface PinballTheme {
  readonly id: TableThemeId;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: PixelUiIconName;
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBot: string;
  readonly gridColor: string;
  readonly railOuter: string;
  readonly railCore: string;
  readonly accentPrimary: string;
  readonly accentSecondary: string;
  readonly accentGold: string;
  readonly slingshotColor: string;
  readonly flipperColor: string;
  readonly flipperCore: string;
  readonly ballCore: string;
  readonly ballEdge: string;
  readonly shieldColor: string;
  readonly modalBorder: string;
  readonly headerBg: string;
}

const PINBALL_THEMES: Readonly<Record<TableThemeId, PinballTheme>> = {
  cyber: {
    id: 'cyber',
    label: '赛博霓虹街机台',
    shortLabel: '赛博霓虹',
    icon: 'sparkle',
    bgTop: '#07061a',
    bgMid: '#100c2d',
    bgBot: '#09071d',
    gridColor: 'rgba(34, 211, 238, 0.08)',
    railOuter: '#22d3ee',
    railCore: '#e0f2fe',
    accentPrimary: '#f43f8e',
    accentSecondary: '#22d3ee',
    accentGold: '#facc15',
    slingshotColor: '#ec4899',
    flipperColor: '#38bdf8',
    flipperCore: '#e0f2fe',
    ballCore: '#ffffff',
    ballEdge: '#38bdf8',
    shieldColor: '#22d3ee',
    modalBorder: 'border-cyan-400/75',
    headerBg: 'from-[#16103a] via-[#1b1140] to-[#0f2342]',
  },
  sakura: {
    id: 'sakura',
    label: '樱花神社星月台',
    shortLabel: '樱花神社',
    icon: 'spring',
    bgTop: '#18091f',
    bgMid: '#2a1134',
    bgBot: '#15081d',
    gridColor: 'rgba(251, 113, 133, 0.09)',
    railOuter: '#fb7185',
    railCore: '#ffe4e6',
    accentPrimary: '#f472b6',
    accentSecondary: '#fb923c',
    accentGold: '#fde047',
    slingshotColor: '#fb7185',
    flipperColor: '#f472b6',
    flipperCore: '#fff1f2',
    ballCore: '#fff7ed',
    ballEdge: '#fb7185',
    shieldColor: '#fda4af',
    modalBorder: 'border-pink-400/75',
    headerBg: 'from-[#321036] via-[#2b1236] to-[#3a162d]',
  },
  cosmos: {
    id: 'cosmos',
    label: '星穹极光宇宙台',
    shortLabel: '星穹极光',
    icon: 'star',
    bgTop: '#04091b',
    bgMid: '#0b1838',
    bgBot: '#060c22',
    gridColor: 'rgba(45, 212, 191, 0.08)',
    railOuter: '#2dd4bf',
    railCore: '#ccfbf1',
    accentPrimary: '#c084fc',
    accentSecondary: '#2dd4bf',
    accentGold: '#fbbf24',
    slingshotColor: '#a855f7',
    flipperColor: '#2dd4bf',
    flipperCore: '#ecfeff',
    ballCore: '#ffffff',
    ballEdge: '#c084fc',
    shieldColor: '#2dd4bf',
    modalBorder: 'border-teal-400/75',
    headerBg: 'from-[#0b1736] via-[#1c1342] to-[#0b2a38]',
  },
};

const THEME_LIST: readonly PinballTheme[] = [
  PINBALL_THEMES.cyber,
  PINBALL_THEMES.sakura,
  PINBALL_THEMES.cosmos,
];

// ---------------------------------------------------------------------------
// Physics Geometry Definitions
// ---------------------------------------------------------------------------

interface Vec2 {
  x: number;
  y: number;
}

interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  restitution: number;
  kind: 'wall' | 'arch' | 'slingshot' | 'guide' | 'divider';
  slingIndex?: number;
}

interface BumperDef {
  id: 'fox' | 'cat' | 'corgi';
  label: string;
  x: number;
  y: number;
  r: number;
  ringColor: string;
  innerColor: string;
  points: number;
}

interface RolloverDef {
  id: number;
  letter: 'F' | 'U' | 'R';
  x: number;
  y: number;
  r: number;
}

interface DropTargetDef {
  id: number;
  side: 'left' | 'right';
  x: number;
  y1: number;
  y2: number;
  normalX: number;
}

interface BonusRingDef {
  id: number;
  x: number;
  y: number;
  r: number;
}

const BUMPERS: readonly BumperDef[] = [
  {
    id: 'fox',
    label: 'FOX',
    x: 144,
    y: 232,
    r: 27,
    ringColor: '#fb923c',
    innerColor: '#431407',
    points: 100,
  },
  {
    id: 'cat',
    label: 'CAT',
    x: 280,
    y: 232,
    r: 27,
    ringColor: '#f472b6',
    innerColor: '#4a044e',
    points: 100,
  },
  {
    id: 'corgi',
    label: 'CORGI',
    x: 212,
    y: 314,
    r: 29,
    ringColor: '#facc15',
    innerColor: '#422006',
    points: 150,
  },
];

const ROLLOVERS: readonly RolloverDef[] = [
  { id: 0, letter: 'F', x: 168, y: 126, r: 14 },
  { id: 1, letter: 'U', x: 212, y: 126, r: 14 },
  { id: 2, letter: 'R', x: 256, y: 126, r: 14 },
];

const LANE_DIVIDERS: readonly { x: number; y1: number; y2: number; r: number }[] = [
  { x: 146, y1: 104, y2: 148, r: 4.5 },
  { x: 190, y1: 104, y2: 148, r: 4.5 },
  { x: 234, y1: 104, y2: 148, r: 4.5 },
  { x: 278, y1: 104, y2: 148, r: 4.5 },
];

const DROP_TARGETS: readonly DropTargetDef[] = [
  { id: 0, side: 'left', x: 38, y1: 258, y2: 298, normalX: 1 },
  { id: 1, side: 'left', x: 38, y1: 312, y2: 352, normalX: 1 },
  { id: 2, side: 'right', x: 386, y1: 258, y2: 298, normalX: -1 },
  { id: 3, side: 'right', x: 386, y1: 312, y2: 352, normalX: -1 },
];

const BONUS_RINGS: readonly BonusRingDef[] = [
  { id: 0, x: 84, y: 184, r: 17 },
  { id: 1, x: 340, y: 184, r: 17 },
];

const SLINGSHOTS: readonly {
  readonly index: number;
  readonly verts: readonly [Vec2, Vec2, Vec2];
}[] = [
  {
    index: 0,
    verts: [
      { x: 66, y: 422 },
      { x: 66, y: 492 },
      { x: 114, y: 514 },
    ],
  },
  {
    index: 1,
    verts: [
      { x: 358, y: 422 },
      { x: 358, y: 492 },
      { x: 310, y: 514 },
    ],
  },
];

// Build static playfield segments + smooth upper arch polyline
const ARCH_CX = 230;
const ARCH_CY = 152;
const ARCH_RX = 212;
const ARCH_RY = 134;
const ARCH_SEGMENTS = 28;

function buildArchPoints(): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= ARCH_SEGMENTS; i++) {
    const theta = (i / ARCH_SEGMENTS) * Math.PI; // 0 (right) -> PI (left)
    pts.push({
      x: ARCH_CX + Math.cos(theta) * ARCH_RX,
      y: ARCH_CY - Math.sin(theta) * ARCH_RY,
    });
  }
  return pts;
}

const ARCH_POINTS: readonly Vec2[] = buildArchPoints();

function buildStaticWalls(): WallSegment[] {
  const walls: WallSegment[] = [];

  // Smooth upper arch (low bounce so launched balls glide smoothly around the curve)
  for (let i = 0; i < ARCH_POINTS.length - 1; i++) {
    const a = ARCH_POINTS[i];
    const b = ARCH_POINTS[i + 1];
    walls.push({
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      restitution: 0.28,
      kind: 'arch',
    });
  }

  // Left outer wall with smooth bevel bank behind left drop targets (zero trap zones)
  walls.push({ x1: PLAY_LEFT, y1: ARCH_CY, x2: PLAY_LEFT, y2: 234, restitution: 0.55, kind: 'wall' });
  walls.push({ x1: PLAY_LEFT, y1: 234, x2: 34, y2: 248, restitution: 0.58, kind: 'wall' });
  walls.push({ x1: 34, y1: 248, x2: 34, y2: 362, restitution: 0.58, kind: 'wall' });
  walls.push({ x1: 34, y1: 362, x2: PLAY_LEFT, y2: 382, restitution: 0.58, kind: 'wall' });
  walls.push({ x1: PLAY_LEFT, y1: 382, x2: PLAY_LEFT, y2: 506, restitution: 0.55, kind: 'wall' });

  // Left lower funnel guide to left flipper pivot
  walls.push({
    x1: PLAY_LEFT,
    y1: 506,
    x2: LEFT_FLIPPER_PIVOT.x - 4,
    y2: LEFT_FLIPPER_PIVOT.y - 2,
    restitution: 0.42,
    kind: 'guide',
  });

  // Right playfield divider wall (left side of plunger chute) with bevel bank behind right drop targets
  walls.push({
    x1: CHUTE_DIVIDER_X,
    y1: 152,
    x2: CHUTE_DIVIDER_X,
    y2: 234,
    restitution: 0.55,
    kind: 'divider',
  });
  walls.push({ x1: CHUTE_DIVIDER_X, y1: 234, x2: 390, y2: 248, restitution: 0.58, kind: 'wall' });
  walls.push({ x1: 390, y1: 248, x2: 390, y2: 362, restitution: 0.58, kind: 'wall' });
  walls.push({ x1: 390, y1: 362, x2: CHUTE_DIVIDER_X, y2: 382, restitution: 0.58, kind: 'wall' });
  walls.push({
    x1: CHUTE_DIVIDER_X,
    y1: 382,
    x2: CHUTE_DIVIDER_X,
    y2: 506,
    restitution: 0.55,
    kind: 'divider',
  });

  // Plunger chute inner vertical wall below funnel (keeps chute sealed)
  walls.push({
    x1: CHUTE_DIVIDER_X,
    y1: 506,
    x2: CHUTE_DIVIDER_X,
    y2: 642,
    restitution: 0.35,
    kind: 'divider',
  });

  // Right lower funnel guide to right flipper pivot
  walls.push({
    x1: CHUTE_DIVIDER_X,
    y1: 506,
    x2: RIGHT_FLIPPER_PIVOT.x + 4,
    y2: RIGHT_FLIPPER_PIVOT.y - 2,
    restitution: 0.42,
    kind: 'guide',
  });

  // Plunger chute outer right wall & bottom floor
  walls.push({ x1: PLAY_RIGHT, y1: ARCH_CY, x2: PLAY_RIGHT, y2: 642, restitution: 0.35, kind: 'wall' });
  walls.push({ x1: CHUTE_DIVIDER_X, y1: 642, x2: PLAY_RIGHT, y2: 642, restitution: 0.25, kind: 'wall' });

  // Lower decorative drain aprons (below flippers, directing drained ball smoothly down center)
  walls.push({ x1: PLAY_LEFT, y1: 506, x2: PLAY_LEFT, y2: 642, restitution: 0.4, kind: 'wall' });
  walls.push({ x1: PLAY_LEFT, y1: 616, x2: 146, y2: 656, restitution: 0.3, kind: 'guide' });
  walls.push({ x1: CHUTE_DIVIDER_X, y1: 616, x2: 278, y2: 656, restitution: 0.3, kind: 'guide' });

  // Slingshots
  for (const sling of SLINGSHOTS) {
    const [top, outerBot, innerBot] = sling.verts;
    // Active kicking face (top -> innerBot)
    walls.push({
      x1: top.x,
      y1: top.y,
      x2: innerBot.x,
      y2: innerBot.y,
      restitution: 1.05,
      kind: 'slingshot',
      slingIndex: sling.index,
    });
    // Back vertical face
    walls.push({
      x1: top.x,
      y1: top.y,
      x2: outerBot.x,
      y2: outerBot.y,
      restitution: 0.52,
      kind: 'guide',
    });
    // Bottom face
    walls.push({
      x1: outerBot.x,
      y1: outerBot.y,
      x2: innerBot.x,
      y2: innerBot.y,
      restitution: 0.52,
      kind: 'guide',
    });
  }

  return walls;
}

const STATIC_WALLS: readonly WallSegment[] = buildStaticWalls();

// ---------------------------------------------------------------------------
// Self-Contained Pinball Web Audio Synthesizer (Clean Cleanup on Unmount)
// ---------------------------------------------------------------------------

class PinballSynth {
  private static readonly MAX_VOICES = 16;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private _muted = false;
  private activeVoices = 0;
  private readonly voiceTimers = new Set<number>();
  private lastBumperAt = -Infinity;
  private lastFlipperAt = -Infinity;
  private lastSlingshotAt = -Infinity;
  private lastRolloverAt = -Infinity;
  private lastDropTargetAt = -Infinity;
  private lastMultiballAt = -Infinity;
  private sfxVolumeCleanup: (() => void) | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private suspendedByVisibility = false;

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    this.syncMasterGain();
  }

  private getTargetMasterGain(): number {
    if (this._muted) return 0.0001;
    const effective = soundEngine.getEffectiveSfxVolume();
    return effective <= 0.001 ? 0.0001 : Math.min(1, effective);
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    try {
      this.masterGain.gain.setTargetAtTime(
        this.getTargetMasterGain(),
        this.ctx.currentTime,
        0.012
      );
    } catch {
      // Ignore AudioParam races during teardown
    }
  }

  private bindListeners(): void {
    if (typeof window !== 'undefined' && !this.sfxVolumeCleanup) {
      const onSfxVolumeChanged = () => {
        this.syncMasterGain();
      };
      window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      this.sfxVolumeCleanup = () => {
        window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      };
    }
    if (typeof document !== 'undefined' && !this.visibilityCleanup) {
      const onVisibilityChange = () => {
        if (document.hidden) {
          const ctx = this.ctx;
          if (ctx && ctx.state === 'running') {
            this.suspendedByVisibility = true;
            ctx
              .suspend()
              .then(() => {
                if (
                  !document.hidden &&
                  this.ctx === ctx &&
                  (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
                ) {
                  this.suspendedByVisibility = false;
                  if (!this._muted && soundEngine.getEffectiveSfxVolume() > 0.001) {
                    ctx.resume().catch(() => {});
                  }
                }
              })
              .catch(() => {});
          }
          return;
        }
        if (this.suspendedByVisibility) {
          this.suspendedByVisibility = false;
          if (
            this.ctx &&
            (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') &&
            !this._muted &&
            soundEngine.getEffectiveSfxVolume() > 0.001
          ) {
            this.ctx.resume().catch(() => {});
          }
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      this.visibilityCleanup = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }
  }

  private ensureCtx(): AudioContext | null {
    if (this._muted || typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.suspendedByVisibility = false;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.setValueAtTime(this.getTargetMasterGain(), ctx.currentTime);
        let comp: DynamicsCompressorNode | null = null;
        if (typeof ctx.createDynamicsCompressor === 'function') {
          comp = ctx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-16, ctx.currentTime);
          comp.knee.setValueAtTime(18, ctx.currentTime);
          comp.ratio.setValueAtTime(6, ctx.currentTime);
          comp.attack.setValueAtTime(0.004, ctx.currentTime);
          comp.release.setValueAtTime(0.14, ctx.currentTime);
          master.connect(comp);
          comp.connect(ctx.destination);
        } else {
          master.connect(ctx.destination);
        }
        this.ctx = ctx;
        this.masterGain = master;
        this.compressor = comp;
        this.bindListeners();
      } catch {
        if (ctx && ctx.state !== 'closed') {
          ctx.close().catch(() => {});
        }
        this.ctx = null;
        this.masterGain = null;
        this.compressor = null;
        return null;
      }
    }
    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
    ) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ) {
    if (this._muted) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const master = soundEngine.getEffectiveSfxVolume();
    if (master <= 0.001) return;
    if (this.activeVoices >= PinballSynth.MAX_VOICES) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    if (!Number.isFinite(freq) || freq <= 0) return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    if (!Number.isFinite(volume) || volume <= 0) return;
    const safeFreq = Math.max(40, freq);
    const safeEndFreq = Number.isFinite(endFreq) ? Math.max(40, endFreq) : safeFreq;
    const safeDuration = Math.max(0.01, duration);
    const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 0;

    try {
      const now = ctx.currentTime + safeDelay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(safeFreq, now);
      if (safeEndFreq !== safeFreq) {
        osc.frequency.exponentialRampToValueAtTime(safeEndFreq, now + safeDuration);
      }

      const v = Math.max(0.001, Math.min(1, volume));
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(v, now + Math.min(0.008, safeDuration * 0.5));
      gain.gain.exponentialRampToValueAtTime(0.0003, now + safeDuration);

      this.activeVoices += 1;
      let released = false;
      let fallbackTimer: number | null = null;
      const releaseVoice = () => {
        if (released) return;
        released = true;
        if (fallbackTimer !== null && typeof window !== 'undefined') {
          window.clearTimeout(fallbackTimer);
          this.voiceTimers.delete(fallbackTimer);
          fallbackTimer = null;
        }
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          osc.disconnect();
        } catch {
          // ignore
        }
        try {
          gain.disconnect();
        } catch {
          // ignore
        }
      };

      try {
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.onended = releaseVoice;
        if (typeof window !== 'undefined') {
          fallbackTimer = window.setTimeout(
            releaseVoice,
            Math.max(150, Math.ceil((safeDelay + safeDuration + 0.08) * 1000))
          );
          this.voiceTimers.add(fallbackTimer);
        }
        osc.start(now);
        osc.stop(now + safeDuration + 0.02);
      } catch {
        releaseVoice();
      }
    } catch {
      // Ignore AudioContext scheduling errors during state transitions
    }
  }

  public playFlipper(up: boolean) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastFlipperAt < 30) return;
    this.lastFlipperAt = nowMs;
    if (up) {
      this.tone(240, 120, 0.045, 'triangle', 0.09);
      this.tone(520, 260, 0.03, 'square', 0.03);
    } else {
      this.tone(150, 90, 0.03, 'triangle', 0.04);
    }
  }

  public playBumper(comboStep: number) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastBumperAt < 35) return;
    this.lastBumperAt = nowMs;
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
    const base = pentatonic[comboStep % pentatonic.length];
    this.tone(base, base * 1.18, 0.11, 'triangle', 0.11);
    this.tone(base * 0.5, base * 0.35, 0.08, 'sine', 0.09);
    this.tone(base * 2, base * 1.5, 0.07, 'square', 0.03, 0.015);
  }

  public playSlingshot() {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastSlingshotAt < 35) return;
    this.lastSlingshotAt = nowMs;
    this.tone(360, 620, 0.07, 'sawtooth', 0.065);
    this.tone(210, 130, 0.06, 'triangle', 0.07);
  }

  public playRollover(litCount: number) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastRolloverAt < 35) return;
    this.lastRolloverAt = nowMs;
    const notes = [659.25, 783.99, 1046.5];
    const f = notes[Math.min(2, Math.max(0, litCount - 1))];
    this.tone(f, f * 1.05, 0.12, 'sine', 0.09);
    this.tone(f * 1.5, f * 1.5, 0.09, 'triangle', 0.05, 0.02);
  }

  public playMultiplierUp() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((f, idx) => {
      this.tone(f, f, 0.16, 'triangle', 0.08, idx * 0.055);
    });
  }

  public playDropTarget(downCount: number) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastDropTargetAt < 35) return;
    this.lastDropTargetAt = nowMs;
    const f = 440 + downCount * 110;
    this.tone(f, f * 1.35, 0.1, 'square', 0.055);
    this.tone(f * 1.5, f * 1.5, 0.12, 'triangle', 0.07, 0.02);
  }

  public playMultiball() {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastMultiballAt < 40) return;
    this.lastMultiballAt = nowMs;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1174.66, 1567.98];
    fanfare.forEach((f, i) => {
      this.tone(f, f * 1.02, 0.2, 'triangle', 0.09, i * 0.065);
      this.tone(f * 0.5, f * 0.5, 0.18, 'square', 0.03, i * 0.065);
    });
  }

  public playBonusRing() {
    this.tone(880, 1320, 0.12, 'sine', 0.085);
    this.tone(1320, 1760, 0.14, 'triangle', 0.06, 0.05);
  }

  public playLaunch(charge: number) {
    const peak = 320 + charge * 460;
    this.tone(160, peak, 0.16, 'sawtooth', 0.075);
    this.tone(240, peak * 1.2, 0.13, 'triangle', 0.06, 0.02);
  }

  public playShieldSave() {
    this.tone(330, 660, 0.14, 'sine', 0.1);
    this.tone(495, 990, 0.14, 'triangle', 0.07, 0.04);
  }

  public playNudge() {
    this.tone(135, 62, 0.1, 'triangle', 0.12);
  }

  public playDrain() {
    this.tone(320, 180, 0.16, 'sawtooth', 0.06, 0);
    this.tone(220, 110, 0.24, 'triangle', 0.07, 0.12);
  }

  public dispose() {
    if (this.sfxVolumeCleanup) {
      this.sfxVolumeCleanup();
      this.sfxVolumeCleanup = null;
    }
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }
    this.suspendedByVisibility = false;
    this.activeVoices = 0;
    if (typeof window !== 'undefined') {
      for (const id of this.voiceTimers) {
        window.clearTimeout(id);
      }
    }
    this.voiceTimers.clear();
    this.lastBumperAt = -Infinity;
    this.lastFlipperAt = -Infinity;
    this.lastSlingshotAt = -Infinity;
    this.lastRolloverAt = -Infinity;
    this.lastDropTargetAt = -Infinity;
    this.lastMultiballAt = -Infinity;
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // ignore
      }
      this.masterGain = null;
    }
    if (this.compressor) {
      try {
        this.compressor.disconnect();
      } catch {
        // ignore
      }
      this.compressor = null;
    }
    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      if (toClose.state !== 'closed') {
        toClose.close().catch(() => {});
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Runtime Simulation State Types
// ---------------------------------------------------------------------------

interface PinballBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  inPlayfield: boolean;
  isExtra: boolean;
  stuckTimer: number;
  trail: Array<{ x: number; y: number }>;
  ringCooldowns: [number, number];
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
  kind: 'pixel' | 'star';
}

interface ShockwaveRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingScoreText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface AmbientSpec {
  x: number;
  y: number;
  phase: number;
  speed: number;
  size: number;
}

interface PinballGameState {
  phase: GamePhase;
  score: number;
  bestScore: number;
  previousBest: number;
  ballsLeft: number;
  multIndex: number; // index into MULTIPLIER_STEPS
  maxMultiplier: number;
  difficultyTier: number; // 1..5
  multiballCount: number;
  bumperHits: number;
  bumperCombo: number;
  bumperComboTimer: number;

  balls: PinballBall[];
  nextBallId: number;

  leftFlipperPressed: boolean;
  rightFlipperPressed: boolean;
  leftFlipperAngle: number;
  rightFlipperAngle: number;

  plungerHolding: boolean;
  plungerCharge: number; // 0..1
  plungerRecoil: number; // visual recoil animation

  ballSaveTimer: number;
  ballSaveArmed: boolean; // starts counting once ball exits chute
  shieldFlash: number;

  nudgeCooldown: number;
  shakeTimer: number;
  shakeMag: number;

  rolloversLit: [boolean, boolean, boolean];
  rolloverFlash: [number, number, number];
  dropTargetsDown: [boolean, boolean, boolean, boolean];
  dropTargetResetTimer: number;
  dropTargetFlash: [number, number, number, number];
  bumperAnims: [number, number, number];
  slingAnims: [number, number];
  bonusRingAnims: [number, number];
  gateSwing: number;

  bannerText: string;
  bannerColor: string;
  bannerTimer: number;

  particles: SparkParticle[];
  koiParticles: KoiParticle[];
  trailTick: number;
  trailAccum: number;
  rings: ShockwaveRing[];
  popups: FloatingScoreText[];
  ambient: AmbientSpec[];
  time: number;
  endedAtPerfMs: number;

  sessionCoinsAwarded: number;
  lastRewardedScore: boolean;
  recordPersisted: boolean;
  creditFailed: boolean;
  storageWarning: boolean;
}

interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  ballsLeft: number;
  multiplier: number;
  maxMultiplier: number;
  difficultyTier: number;
  activeBalls: number;
  isMultiball: boolean;
  multiballCount: number;
  bumperHits: number;
  rolloversLit: [boolean, boolean, boolean];
  dropTargetsDown: [boolean, boolean, boolean, boolean];
  ballSaveTimer: number;
  ballSaveArmed: boolean;
  nudgeCooldown: number;
  plungerCharge: number;
  waitingLaunch: boolean;
  leftPressed: boolean;
  rightPressed: boolean;
  sessionCoinsAwarded: number;
  creditFailed: boolean;
  storageWarning: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface ArcadeHonorGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  badgeClass: string;
  letterClass: string;
}

function getPinballHonorGrade(score: number): ArcadeHonorGrade {
  if (score >= 15000) {
    return {
      grade: 'S',
      title: '星穹弹王',
      badgeClass: 'border-amber-300 bg-[#3a2408] text-amber-200',
      letterClass: 'border-amber-200 bg-amber-400 text-[#1c1004]',
    };
  }
  if (score >= 8000) {
    return {
      grade: 'A',
      title: '霓虹高手',
      badgeClass: 'border-cyan-300 bg-[#0b2638] text-cyan-200',
      letterClass: 'border-cyan-200 bg-cyan-400 text-[#051824]',
    };
  }
  if (score >= 3500) {
    return {
      grade: 'B',
      title: '街机新锐',
      badgeClass: 'border-emerald-400 bg-[#0a2b20] text-emerald-200',
      letterClass: 'border-emerald-200 bg-emerald-400 text-[#041a12]',
    };
  }
  return {
    grade: 'C',
    title: '初试锋芒',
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

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function loadBestScore(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.setItem(BEST_STORAGE_KEY, String(Math.floor(score)));
    try {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } catch {
      // ignore dispatch errors
    }
    return true;
  } catch {
    // ignore storage errors
    return false;
  }
}

function createAmbientSpecs(): AmbientSpec[] {
  const list: AmbientSpec[] = [];
  for (let i = 0; i < 36; i++) {
    list.push({
      x: PLAY_LEFT + 12 + ((i * 97) % (CHUTE_DIVIDER_X - PLAY_LEFT - 24)),
      y: 36 + ((i * 131) % (CANVAS_H - 90)),
      phase: (i * 0.73) % (Math.PI * 2),
      speed: 0.8 + (i % 5) * 0.35,
      size: i % 3 === 0 ? 3 : 2,
    });
  }
  return list;
}

function createPlungerBall(id: number): PinballBall {
  return {
    id,
    x: PLUNGER_BALL_X,
    y: PLUNGER_REST_Y,
    vx: 0,
    vy: 0,
    inPlayfield: false,
    isExtra: false,
    stuckTimer: 0,
    trail: [],
    ringCooldowns: [0, 0],
  };
}

function createInitialState(bestScore: number): PinballGameState {
  return {
    phase: 'playing',
    score: 0,
    bestScore,
    previousBest: bestScore,
    ballsLeft: INITIAL_BALLS,
    multIndex: 0,
    maxMultiplier: 1,
    difficultyTier: 1,
    multiballCount: 0,
    bumperHits: 0,
    bumperCombo: 0,
    bumperComboTimer: 0,

    balls: [createPlungerBall(1)],
    nextBallId: 2,

    leftFlipperPressed: false,
    rightFlipperPressed: false,
    leftFlipperAngle: LEFT_REST_ANGLE,
    rightFlipperAngle: RIGHT_REST_ANGLE,

    plungerHolding: false,
    plungerCharge: 0,
    plungerRecoil: 0,

    ballSaveTimer: BALL_SAVE_DURATION,
    ballSaveArmed: false,
    shieldFlash: 0,

    nudgeCooldown: 0,
    shakeTimer: 0,
    shakeMag: 0,

    rolloversLit: [false, false, false],
    rolloverFlash: [0, 0, 0],
    dropTargetsDown: [false, false, false, false],
    dropTargetResetTimer: 0,
    dropTargetFlash: [0, 0, 0, 0],
    bumperAnims: [0, 0, 0],
    slingAnims: [0, 0],
    bonusRingAnims: [0, 0],
    gateSwing: 0,

    bannerText:
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches))
        ? '按住蓄力发射钮，松开发射弹珠!'
        : '按住 SPACE / 蓄力钮发射弹珠!',
    bannerColor: '#22d3ee',
    bannerTimer: 3.4,

    particles: [],
    koiParticles: [],
    trailTick: 0,
    trailAccum: 0,
    rings: [],
    popups: [],
    ambient: createAmbientSpecs(),
    time: 0,
    endedAtPerfMs: 0,

    sessionCoinsAwarded: 0,
    lastRewardedScore: false,
    recordPersisted: false,
    creditFailed: false,
    storageWarning: false,
  };
}

function closestPointOnSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { x: number; y: number; t: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return { x: x1, y: y1, t: 0 };
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return { x: x1 + dx * t, y: y1 + dy * t, t };
}

// ---------------------------------------------------------------------------
// Crisp Pixel Art Drawers (Pure layered radial gradients & pixel highlights)
// ---------------------------------------------------------------------------

function drawRadialHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  innerR: number,
  outerR: number,
  rgbaInner: string,
  rgbaOuter: string,
  alpha = 1
) {
  if (outerR <= 0 || alpha <= 0) return;
  const ratio = Math.round(clamp(innerR / outerR, 0, 0.99) * 100) / 100;
  const key = `halo:${ratio.toFixed(2)}|${rgbaInner}|${rgbaOuter}`;
  const grad = getCachedPinballGrad(ctx, key, () => {
    const g = ctx.createRadialGradient(0, 0, ratio, 0, 0, 1);
    g.addColorStop(0, rgbaInner);
    g.addColorStop(1, rgbaOuter);
    return g;
  });
  ctx.save();
  try {
    if (alpha < 1) {
      ctx.globalAlpha *= alpha;
    }
    ctx.translate(x, y);
    ctx.scale(outerR, outerR);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

function drawNeonPolyline(
  ctx: CanvasRenderingContext2D,
  points: readonly Vec2[],
  outerColor: string,
  coreColor: string,
  width = 3
) {
  if (points.length < 2) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft outer glow pass
  ctx.save();
  try {
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = outerColor;
    ctx.lineWidth = width + 7;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();

    // Mid vibrant neon pass
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = width + 2;
    ctx.stroke();

    // Crisp bright core pass
    ctx.globalAlpha = 1;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = Math.max(1.5, width - 1);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
}

function drawPixelFurryFace(
  ctx: CanvasRenderingContext2D,
  kind: 'fox' | 'cat' | 'corgi',
  cx: number,
  cy: number,
  excited: boolean
) {
  const px = 2; // 2x2 pixel unit for crisp 12x12 pixel art inside bumper
  const ox = Math.round(cx - 6 * px);
  const oy = Math.round(cy - 6 * px);

  const p = (gx: number, gy: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + gx * px, oy + gy * px, w * px, h * px);
  };

  if (kind === 'fox') {
    // Pointed Fox Ears
    p(1, 0, 2, 3, '#f97316');
    p(9, 0, 2, 3, '#f97316');
    p(1, 0, 1, 1, '#431407');
    p(10, 0, 1, 1, '#431407');
    p(2, 1, 1, 2, '#fed7aa');
    p(9, 1, 1, 2, '#fed7aa');
    // Head base
    p(1, 3, 10, 6, '#fb923c');
    p(2, 2, 8, 1, '#fb923c');
    p(3, 9, 6, 2, '#fff7ed');
    // White fluffy cheeks
    p(1, 6, 3, 3, '#fff7ed');
    p(8, 6, 3, 3, '#fff7ed');
    p(4, 7, 4, 3, '#fff7ed');
    // Eyes
    if (excited) {
      p(3, 5, 2, 1, '#1e1b4b');
      p(7, 5, 2, 1, '#1e1b4b');
      p(3, 4, 1, 1, '#facc15');
      p(8, 4, 1, 1, '#facc15');
    } else {
      p(3, 5, 1, 2, '#1e1b4b');
      p(8, 5, 1, 2, '#1e1b4b');
      p(3, 5, 1, 1, '#ffffff');
      p(8, 5, 1, 1, '#ffffff');
    }
    // Blush + Nose
    p(2, 7, 1, 1, '#fb7185');
    p(9, 7, 1, 1, '#fb7185');
    p(5, 8, 2, 1, '#1e1b4b');
  } else if (kind === 'cat') {
    // Cat Ears
    p(1, 1, 3, 2, '#f9a8d4');
    p(8, 1, 3, 2, '#f9a8d4');
    p(2, 1, 1, 1, '#fdf2f8');
    p(9, 1, 1, 1, '#fdf2f8');
    // Round Kitty Head
    p(1, 3, 10, 7, '#fbcfe8');
    p(2, 2, 8, 1, '#fbcfe8');
    p(2, 10, 8, 1, '#fbcfe8');
    // Forehead stripes
    p(5, 2, 2, 2, '#ec4899');
    // Eyes
    if (excited) {
      p(3, 5, 2, 1, '#3b0764');
      p(7, 5, 2, 1, '#3b0764');
      p(4, 4, 1, 1, '#fde047');
      p(7, 4, 1, 1, '#fde047');
    } else {
      p(3, 5, 1, 2, '#3b0764');
      p(8, 5, 1, 2, '#3b0764');
      p(3, 5, 1, 1, '#ffffff');
      p(8, 5, 1, 1, '#ffffff');
    }
    // Whiskers & blush
    p(0, 6, 1, 1, '#f472b6');
    p(0, 8, 1, 1, '#f472b6');
    p(11, 6, 1, 1, '#f472b6');
    p(11, 8, 1, 1, '#f472b6');
    p(2, 7, 1, 1, '#fb7185');
    p(9, 7, 1, 1, '#fb7185');
    // Cute nose & :3 mouth
    p(5, 7, 2, 1, '#ec4899');
    p(4, 8, 1, 1, '#831843');
    p(7, 8, 1, 1, '#831843');
  } else {
    // Corgi tall ears
    p(1, 0, 3, 3, '#f59e0b');
    p(8, 0, 3, 3, '#f59e0b');
    p(2, 1, 1, 2, '#fef3c7');
    p(9, 1, 1, 2, '#fef3c7');
    // Head golden sides + cream blaze
    p(1, 3, 10, 7, '#fbbf24');
    p(2, 2, 8, 1, '#fbbf24');
    p(5, 2, 2, 5, '#fffbeb');
    p(2, 7, 8, 4, '#fffbeb');
    // Eyes
    if (excited) {
      p(3, 5, 2, 1, '#451a03');
      p(7, 5, 2, 1, '#451a03');
    } else {
      p(3, 5, 1, 2, '#451a03');
      p(8, 5, 1, 2, '#451a03');
      p(3, 5, 1, 1, '#ffffff');
      p(8, 5, 1, 1, '#ffffff');
    }
    // Blush + Nose + Happy Tongue
    p(2, 7, 1, 1, '#fb7185');
    p(9, 7, 1, 1, '#fb7185');
    p(5, 7, 2, 1, '#451a03');
    p(5, 9, 2, 2, '#fb7185');
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function FurryPinballModal({ open, onClose }: FurryPinballModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<PinballGameState>(createInitialState(loadBestScore()));
  const synthRef = useRef<PinballSynth | null>(null);
  const rafRef = useRef<number | null>(null);
  const pausedFrameDrawnRef = useRef<boolean>(false);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef<boolean>(false);
  const themeRef = useRef<TableThemeId>('cyber');
  const mutedRef = useRef<boolean>(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const gameOverOverlayRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropDownRef = useRef<boolean>(false);
  const kbLeftFlipperRef = useRef<Set<string>>(new Set());
  const ptrLeftFlipperRef = useRef<Set<number>>(new Set());
  const kbRightFlipperRef = useRef<Set<string>>(new Set());
  const ptrRightFlipperRef = useRef<Set<number>>(new Set());
  const kbPlungerRef = useRef<Set<string>>(new Set());
  const ptrPlungerRef = useRef<Set<number>>(new Set());

  const [themeId, setThemeId] = useState<TableThemeId>('cyber');
  const [muted, setMuted] = useState(false);
  const [walletCoins, setWalletCoins] = useState(() => getTownHoneyCoins());
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const s = stateRef.current;
    return {
      phase: s.phase,
      score: s.score,
      bestScore: s.bestScore,
      isNewRecord: false,
      ballsLeft: s.ballsLeft,
      multiplier: MULTIPLIER_STEPS[s.multIndex],
      maxMultiplier: s.maxMultiplier,
      difficultyTier: s.difficultyTier,
      activeBalls: s.balls.length,
      isMultiball: false,
      multiballCount: 0,
      bumperHits: 0,
      rolloversLit: [...s.rolloversLit] as [boolean, boolean, boolean],
      dropTargetsDown: [...s.dropTargetsDown] as [boolean, boolean, boolean, boolean],
      ballSaveTimer: s.ballSaveTimer,
      ballSaveArmed: s.ballSaveArmed,
      nudgeCooldown: s.nudgeCooldown,
      plungerCharge: 0,
      waitingLaunch: true,
      leftPressed: false,
      rightPressed: false,
      sessionCoinsAwarded: 0,
      creditFailed: false,
      storageWarning: false,
    };
  });

  // Keep themeRef synced & repaint paused frame on theme change
  useEffect(() => {
    themeRef.current = themeId;
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
  }, [themeId]);

  // Keep synth & ref muted synced
  useEffect(() => {
    mutedRef.current = muted;
    if (synthRef.current) {
      synthRef.current.muted = muted;
    }
  }, [muted]);

  // Helper: sync React HUD snapshot from mutable ref
  const syncHud = useCallback(() => {
    const s = stateRef.current;
    const waitingLaunch = s.balls.some((b) => !b.inPlayfield);
    const isNewRecord = s.recordPersisted && s.score > 0 && s.score > s.previousBest;
    const multiplier = MULTIPLIER_STEPS[s.multIndex];
    const activeBalls = s.balls.length;
    const isMultiball = s.balls.filter((b) => b.inPlayfield).length >= 2;
    const r0 = s.rolloversLit[0];
    const r1 = s.rolloversLit[1];
    const r2 = s.rolloversLit[2];
    const d0 = s.dropTargetsDown[0];
    const d1 = s.dropTargetsDown[1];
    const d2 = s.dropTargetsDown[2];
    const d3 = s.dropTargetsDown[3];
    setHud((prev) => {
      if (
        prev.phase === s.phase &&
        prev.score === s.score &&
        prev.bestScore === s.bestScore &&
        prev.isNewRecord === isNewRecord &&
        prev.ballsLeft === s.ballsLeft &&
        prev.multiplier === multiplier &&
        prev.maxMultiplier === s.maxMultiplier &&
        prev.difficultyTier === s.difficultyTier &&
        prev.activeBalls === activeBalls &&
        prev.isMultiball === isMultiball &&
        prev.multiballCount === s.multiballCount &&
        prev.bumperHits === s.bumperHits &&
        prev.rolloversLit[0] === r0 &&
        prev.rolloversLit[1] === r1 &&
        prev.rolloversLit[2] === r2 &&
        prev.dropTargetsDown[0] === d0 &&
        prev.dropTargetsDown[1] === d1 &&
        prev.dropTargetsDown[2] === d2 &&
        prev.dropTargetsDown[3] === d3 &&
        prev.ballSaveTimer === s.ballSaveTimer &&
        prev.ballSaveArmed === s.ballSaveArmed &&
        prev.nudgeCooldown === s.nudgeCooldown &&
        prev.plungerCharge === s.plungerCharge &&
        prev.waitingLaunch === waitingLaunch &&
        prev.leftPressed === s.leftFlipperPressed &&
        prev.rightPressed === s.rightFlipperPressed &&
        prev.sessionCoinsAwarded === s.sessionCoinsAwarded &&
        prev.creditFailed === s.creditFailed &&
        prev.storageWarning === s.storageWarning
      ) {
        return prev;
      }
      return {
        phase: s.phase,
        score: s.score,
        bestScore: s.bestScore,
        isNewRecord,
        ballsLeft: s.ballsLeft,
        multiplier,
        maxMultiplier: s.maxMultiplier,
        difficultyTier: s.difficultyTier,
        activeBalls,
        isMultiball,
        multiballCount: s.multiballCount,
        bumperHits: s.bumperHits,
        rolloversLit: [r0, r1, r2],
        dropTargetsDown: [d0, d1, d2, d3],
        ballSaveTimer: s.ballSaveTimer,
        ballSaveArmed: s.ballSaveArmed,
        nudgeCooldown: s.nudgeCooldown,
        plungerCharge: s.plungerCharge,
        waitingLaunch,
        leftPressed: s.leftFlipperPressed,
        rightPressed: s.rightFlipperPressed,
        sessionCoinsAwarded: s.sessionCoinsAwarded,
        creditFailed: s.creditFailed,
        storageWarning: s.storageWarning,
      };
    });
  }, []);

  // Helper: spawn visual bursts & score popups
  const spawnBurst = useCallback(
    (
      s: PinballGameState,
      x: number,
      y: number,
      color: string,
      count = 12,
      speed = 180,
      starChance = 0.4
    ) => {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const spd = speed * (0.45 + Math.random() * 0.75);
        s.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: Math.random() < 0.45 ? 4 : 3,
          color,
          life: 0.38 + Math.random() * 0.25,
          maxLife: 0.63,
          kind: Math.random() < starChance ? 'star' : 'pixel',
        });
      }
      if (s.particles.length > 140) {
        s.particles.splice(0, s.particles.length - 140);
      }
    },
    []
  );

  const spawnRing = useCallback(
    (s: PinballGameState, x: number, y: number, startR: number, maxR: number, color: string) => {
      s.rings.push({
        x,
        y,
        r: startR,
        maxR,
        color,
        life: 0.36,
        maxLife: 0.36,
      });
      if (s.rings.length > 24) {
        s.rings.shift();
      }
    },
    []
  );

  const spawnPopup = useCallback(
    (s: PinballGameState, x: number, y: number, text: string, color: string, scale = 1) => {
      s.popups.push({
        x: clamp(x, 54, CHUTE_DIVIDER_X - 54),
        y: clamp(y, 44, CANVAS_H - 44),
        text,
        color,
        life: 0.85,
        maxLife: 0.85,
        scale,
      });
      if (s.popups.length > 20) {
        s.popups.shift();
      }
    },
    []
  );

  const addScore = useCallback(
    (s: PinballGameState, basePoints: number, x: number, y: number, color: string, label?: string) => {
      const mult = MULTIPLIER_STEPS[s.multIndex];
      const gained = basePoints * mult;
      s.score += gained;
      const storedBest = loadBestScore();
      if (s.score > storedBest) {
        if (saveBestScore(s.score)) {
          s.bestScore = s.score;
          s.recordPersisted = true;
        } else {
          s.bestScore = storedBest;
          s.recordPersisted = false;
          s.storageWarning = true;
        }
      } else if (storedBest !== s.bestScore) {
        s.bestScore = storedBest;
      }

      // Progressive difficulty tier every 3,000 pts (up to Tier 5)
      const scoreTier = Math.min(5, 1 + Math.floor(s.score / 3000) + s.multiballCount);
      if (scoreTier > s.difficultyTier) {
        s.difficultyTier = scoreTier;
        s.bannerText =
          scoreTier === 2
            ? '✦ TIER 2 · 黄金星环已解锁!'
            : `★ TIER ${scoreTier} · 弹射能量升级!`;
        s.bannerColor = '#facc15';
        s.bannerTimer = 2.8;
      }

      spawnPopup(
        s,
        x,
        y,
        label ? `${label} +${gained}` : `+${gained}`,
        color,
        gained >= 500 ? 1.2 : 1
      );
    },
    [spawnPopup]
  );

  // Release spring plunger -> launch waiting ball in chute
  const releasePlunger = useCallback(() => {
    const s = stateRef.current;
    if (!s.plungerHolding) return;
    s.plungerHolding = false;
    if (s.phase !== 'playing') {
      s.plungerCharge = 0;
      return;
    }

    const chuteBall = s.balls.find((b) => !b.inPlayfield && b.y > 460 && b.vy >= -20);
    if (chuteBall) {
      // Ensure even a crisp tap launches cleanly out of the chute (0.42 min), while holding scales up to 1.0
      const effectiveCharge = Math.max(0.42, s.plungerCharge);
      const launchSpeed = 890 + effectiveCharge * 410; // 1062..1300 px/s
      chuteBall.vy = -launchSpeed;
      chuteBall.vx = (Math.random() - 0.5) * 16;
      s.plungerRecoil = 1.0;
      synthRef.current?.playLaunch(effectiveCharge);
      spawnBurst(s, PLUNGER_BALL_X, chuteBall.y + 8, '#facc15', 10, 150, 0.5);
      // Upward launch slashSpark + ember burst!
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 0.7;
        const spd = 140 + Math.random() * 210 * effectiveCharge;
        spawnKoiParticle(s.koiParticles, {
          kind: i % 2 === 0 ? 'slashSpark' : 'ember',
          x: PLUNGER_BALL_X + (Math.random() - 0.5) * 10,
          y: chuteBall.y + 8,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          color: i % 2 === 0 ? '#facc15' : '#f97316',
          coreColor: '#ffffff',
          size: 4 + Math.random() * 2,
          maxLife: 0.34 + Math.random() * 0.22,
          gravity: i % 2 === 0 ? 90 : -30,
          drag: 0.93,
        });
      }
      spawnKoiParticle(s.koiParticles, {
        kind: 'shockRing',
        x: PLUNGER_BALL_X,
        y: chuteBall.y + 6,
        color: '#facc15',
        coreColor: '#ffffff',
        size: 18 + effectiveCharge * 10,
        maxLife: 0.28,
      });
    }
    s.plungerCharge = 0;
    syncHud();
  }, [spawnBurst, syncHud]);

  const startPlungerHold = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'playing') return;
    const hasChuteBall = s.balls.some((b) => !b.inPlayfield && b.y > 460 && b.vy >= -20);
    if (!hasChuteBall) return;
    s.plungerHolding = true;
    syncHud();
  }, [syncHud]);

  const setLeftFlipper = useCallback(
    (pressed: boolean) => {
      const s = stateRef.current;
      if (s.phase !== 'playing') return;
      if (pressed && !s.leftFlipperPressed) {
        synthRef.current?.playFlipper(true);
        // Classic pinball lane-change: shift lit F·U·R rollovers left!
        const [f, u, r] = s.rolloversLit;
        if (f || u || r) {
          s.rolloversLit = [u, r, f];
        }
      } else if (!pressed && s.leftFlipperPressed) {
        synthRef.current?.playFlipper(false);
      }
      s.leftFlipperPressed = pressed;
    },
    []
  );

  const setRightFlipper = useCallback(
    (pressed: boolean) => {
      const s = stateRef.current;
      if (s.phase !== 'playing') return;
      if (pressed && !s.rightFlipperPressed) {
        synthRef.current?.playFlipper(true);
        // Classic pinball lane-change: shift lit F·U·R rollovers right!
        const [f, u, r] = s.rolloversLit;
        if (f || u || r) {
          s.rolloversLit = [r, f, u];
        }
      } else if (!pressed && s.rightFlipperPressed) {
        synthRef.current?.playFlipper(false);
      }
      s.rightFlipperPressed = pressed;
    },
    []
  );

  const triggerNudge = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'playing' || s.nudgeCooldown > 0) return;
    const playfieldBalls = s.balls.filter((b) => b.inPlayfield);
    if (playfieldBalls.length === 0) return;

    s.nudgeCooldown = NUDGE_COOLDOWN;
    s.shakeTimer = 0.2;
    s.shakeMag = 5.5;
    synthRef.current?.playNudge();

    for (const b of playfieldBalls) {
      b.vy -= 145;
      b.vx += (Math.random() - 0.5) * 190;
    }
    spawnPopup(s, PLAY_CENTER_X, 468, '» NUDGE!', '#38bdf8', 1.1);
    syncHud();
  }, [spawnPopup, syncHud]);

  const clearAllInputSets = useCallback(() => {
    kbLeftFlipperRef.current.clear();
    ptrLeftFlipperRef.current.clear();
    kbRightFlipperRef.current.clear();
    ptrRightFlipperRef.current.clear();
    kbPlungerRef.current.clear();
    ptrPlungerRef.current.clear();
    const s = stateRef.current;
    s.leftFlipperPressed = false;
    s.rightFlipperPressed = false;
    if (s.plungerHolding) {
      s.plungerHolding = false;
      s.plungerCharge = 0;
    }
  }, []);

  const syncLeftFlipper = useCallback(() => {
    setLeftFlipper(kbLeftFlipperRef.current.size > 0 || ptrLeftFlipperRef.current.size > 0);
  }, [setLeftFlipper]);

  const syncRightFlipper = useCallback(() => {
    setRightFlipper(kbRightFlipperRef.current.size > 0 || ptrRightFlipperRef.current.size > 0);
  }, [setRightFlipper]);

  const pressPlungerSource = useCallback(
    (source: { kind: 'kb'; code: string } | { kind: 'ptr'; pointerId: number }) => {
      const s = stateRef.current;
      if (s.phase !== 'playing') return;
      const hasChuteBall = s.balls.some((b) => !b.inPlayfield && b.y > 460 && b.vy >= -20);
      if (!hasChuteBall) return;
      if (source.kind === 'kb') {
        kbPlungerRef.current.add(source.code);
      } else {
        ptrPlungerRef.current.add(source.pointerId);
      }
      startPlungerHold();
    },
    [startPlungerHold]
  );

  const releasePlungerSource = useCallback(
    (source: { kind: 'kb'; code: string } | { kind: 'ptr'; pointerId: number }) => {
      if (source.kind === 'kb') {
        kbPlungerRef.current.delete(source.code);
      } else {
        ptrPlungerRef.current.delete(source.pointerId);
      }
      if (kbPlungerRef.current.size === 0 && ptrPlungerRef.current.size === 0) {
        releasePlunger();
      }
    },
    [releasePlunger]
  );

  const restartGame = useCallback(() => {
    clearAllInputSets();
    stateRef.current = createInitialState(loadBestScore());
    setWalletCoins(getTownHoneyCoins());
    if (!mutedRef.current) soundEngine.playClick();
    syncHud();
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
  }, [clearAllInputSets, syncHud]);

  const pauseIfPlaying = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'playing') return;
    pausedFrameDrawnRef.current = false;
    s.phase = 'paused';
    clearAllInputSets();
    syncHud();
    wakeLoopRef.current?.();
  }, [clearAllInputSets, syncHud]);

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    pausedFrameDrawnRef.current = false;
    if (s.phase === 'playing') {
      pauseIfPlaying();
      if (!mutedRef.current) soundEngine.playClick();
    } else if (s.phase === 'paused') {
      s.phase = 'playing';
      if (!mutedRef.current) soundEngine.playClick();
      syncHud();
      wakeLoopRef.current?.();
    }
  }, [pauseIfPlaying, syncHud]);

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

  // Reset on open & dispose audio cleanly on close/unmount
  useEffect(() => {
    if (!open) {
      clearAllInputSets();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      synthRef.current?.dispose();
      synthRef.current = null;
      return;
    }

    const synth = new PinballSynth();
    synth.muted = muted;
    synthRef.current = synth;

    const resetForActiveSlot = () => {
      clearAllInputSets();
      stateRef.current = createInitialState(loadBestScore());
      setWalletCoins(getTownHoneyCoins());
      syncHud();
      pausedFrameDrawnRef.current = false;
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
      setWalletCoins(getTownHoneyCoins());
      const storedBest = loadBestScore();
      const s = stateRef.current;
      s.bestScore = s.recordPersisted ? Math.max(s.score, storedBest) : storedBest;
      if (s.score === 0) {
        s.previousBest = storedBest;
      }
      syncHud();
    };
    window.addEventListener('furrytown:save-slot-changed', resetForActiveSlot);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('furrytown:save-slot-changed', resetForActiveSlot);
      window.removeEventListener('storage', handleStorage);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      synth.dispose();
      if (synthRef.current === synth) {
        synthRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  // Keyboard controls (A/Z/ArrowLeft, D///ArrowRight, Space, W/ArrowUp, P Pause, R Restart, Esc Fullscreen-First)
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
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
          if (!mutedRef.current) soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (stateRef.current.phase === 'playing') {
          togglePause();
          return;
        }
        onCloseRef.current();
        return;
      }

      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) {
        return;
      }

      const key = e.key;
      const lower = key.toLowerCase();
      const keyToken = e.code || lower;

      if (lower === 'a' || lower === 'z' || key === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyZ' || e.code === 'ArrowLeft') {
        e.preventDefault();
        if (stateRef.current.phase === 'playing') {
          kbLeftFlipperRef.current.add(keyToken);
          syncLeftFlipper();
        }
      } else if (lower === 'd' || key === '/' || key === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Slash' || e.code === 'ArrowRight') {
        e.preventDefault();
        if (stateRef.current.phase === 'playing') {
          kbRightFlipperRef.current.add(keyToken);
          syncRightFlipper();
        }
      } else if (e.code === 'Space' || key === ' ') {
        const s = stateRef.current;
        if (s.phase === 'playing') {
          e.preventDefault();
          if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
            document.activeElement.blur();
          }
          if (!e.repeat) {
            pressPlungerSource({ kind: 'kb', code: keyToken });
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
        if (!e.repeat) {
          if (s.phase === 'paused') {
            togglePause();
          } else if (s.phase === 'gameover') {
            if (performance.now() - s.endedAtPerfMs >= 550) {
              restartGame();
            }
          }
        }
      } else if ((e.code === 'Enter' || key === 'Enter') && stateRef.current.phase === 'playing') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        return;
      } else if (lower === 'w' || key === 'ArrowUp') {
        e.preventDefault();
        if (!e.repeat) {
          triggerNudge();
        }
      } else if (lower === 'p' && !e.repeat) {
        e.preventDefault();
        togglePause();
      } else if (lower === 'r' && !e.repeat && (stateRef.current.phase === 'paused' || stateRef.current.phase === 'gameover')) {
        e.preventDefault();
        if (
          stateRef.current.phase !== 'gameover' ||
          performance.now() - stateRef.current.endedAtPerfMs >= 550
        ) {
          restartGame();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const canPreventDefault = isElementTopmostDialog(modalRef.current) && !isTypingTarget(e.target);
      const key = e.key;
      const lower = key.toLowerCase();
      const keyToken = e.code || lower;

      if (lower === 'a' || lower === 'z' || key === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyZ' || e.code === 'ArrowLeft') {
        if (canPreventDefault) e.preventDefault();
        kbLeftFlipperRef.current.delete(keyToken);
        syncLeftFlipper();
      } else if (lower === 'd' || key === '/' || key === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Slash' || e.code === 'ArrowRight') {
        if (canPreventDefault) e.preventDefault();
        kbRightFlipperRef.current.delete(keyToken);
        syncRightFlipper();
      } else if (e.code === 'Space' || key === ' ') {
        if (stateRef.current.plungerHolding || kbPlungerRef.current.has(keyToken)) {
          if (canPreventDefault) e.preventDefault();
          releasePlungerSource({ kind: 'kb', code: keyToken });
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
        if (canPreventDefault) e.preventDefault();
        releasePlungerSource({ kind: 'kb', code: keyToken });
      }
    };

    const handleBlur = () => {
      clearAllInputSets();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      clearAllInputSets();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [clearAllInputSets, open, pressPlungerSource, releasePlungerSource, restartGame, syncLeftFlipper, syncRightFlipper, togglePause, triggerNudge]);

  // Hand off focus to the game-over overlay if mobile flipper/plunger buttons unmount while focused
  useEffect(() => {
    if (!open || hud.phase !== 'gameover') return;
    const rafId = window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
      if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement;
      const dropped =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected ||
        (active instanceof HTMLButtonElement && active.disabled);
      if (!dropped) return;
      const target =
        gameOverOverlayRef.current && gameOverOverlayRef.current.isConnected
          ? gameOverOverlayRef.current
          : modalEl;
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, hud.phase]);

  // Main Physics + Rendering Animation Loop
  useEffect(() => {
    if (!open) return;

    let lastTime = performance.now();
    let hudAccumulator = 0;

    const triggerMultiball = (s: PinballGameState) => {
      const currentPlayfieldCount = s.balls.filter((b) => b.inPlayfield).length;
      const alreadyInMultiball = currentPlayfieldCount > 1;
      s.multiballCount += 1;
      s.dropTargetResetTimer = 2.6;
      s.shakeTimer = 0.34;
      s.shakeMag = 6.5;

      addScore(s, 1000, PLAY_CENTER_X, 275, '#facc15', '★ MULTIBALL!');
      s.bannerText = '★ STARLIGHT MULTIBALL · 三球狂潮!';
      s.bannerColor = '#facc15';
      s.bannerTimer = 3.5;

      synthRef.current?.playMultiball();
      spawnBurst(s, PLAY_CENTER_X, 260, '#facc15', 28, 280, 0.7);
      spawnBurst(s, PLAY_CENTER_X, 260, '#38bdf8', 18, 220, 0.6);
      spawnRing(s, PLAY_CENTER_X, 260, 14, 150, '#facc15');
      emitKoiVictoryShower(s.koiParticles, PLAY_CENTER_X, 260, 32);
      emitKoiBurst(s.koiParticles, PLAY_CENTER_X, 260, '#facc15', {
        kind: 'goldCoin',
        coreColor: '#ffffff',
        count: 14,
        speed: 200,
        ringRadius: 42,
        withPaw: true,
      });

      // Spawn 2 extra glowing balls (up to 3 active balls total in playfield)
      const toSpawn = Math.max(0, Math.min(2, 3 - currentPlayfieldCount));
      for (let i = 0; i < toSpawn; i++) {
        const angle = i === 0 ? -Math.PI * 0.68 : -Math.PI * 0.32;
        const spd = 460 + Math.random() * 120;
        const spawnX = i === 0 ? 156 : 268;
        const spawnY = 178;
        s.balls.push({
          id: s.nextBallId++,
          x: spawnX,
          y: spawnY,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          inPlayfield: true,
          isExtra: true,
          stuckTimer: 0,
          trail: [],
          ringCooldowns: [0, 0],
        });
        spawnRing(s, spawnX, spawnY, 6, 46, '#c084fc');
        emitKoiElectricHit(s.koiParticles, spawnX, spawnY, '#c084fc', 8);
      }

      // Grant brief 4.5s ball-save grace on Multiball start only when transitioning from single-ball play
      if (!alreadyInMultiball) {
        s.ballSaveTimer = Math.max(s.ballSaveTimer, 4.5);
        s.ballSaveArmed = true;
      }
    };

    const collideBallWithSegment = (
      ball: PinballBall,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      radiusPad: number,
      restitution: number
    ): { hit: boolean; nx: number; ny: number; cx: number; cy: number } => {
      const cp = closestPointOnSegment(ball.x, ball.y, x1, y1, x2, y2);
      const dx = ball.x - cp.x;
      const dy = ball.y - cp.y;
      const distSq = dx * dx + dy * dy;
      const minDist = BALL_R + radiusPad;
      if (distSq >= minDist * minDist) {
        return { hit: false, nx: 0, ny: 0, cx: cp.x, cy: cp.y };
      }

      const dist = Math.sqrt(distSq);
      let nx: number;
      let ny: number;
      if (dist > 1e-4) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        // Fallback perpendicular
        const sx = x2 - x1;
        const sy = y2 - y1;
        const sl = Math.hypot(sx, sy) || 1;
        nx = -sy / sl;
        ny = sx / sl;
      }

      // Separate overlap
      const overlap = minDist - dist;
      ball.x += nx * overlap;
      ball.y += ny * overlap;

      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        const j = -(1 + restitution) * vn;
        ball.vx += nx * j;
        ball.vy += ny * j;
        return { hit: true, nx, ny, cx: cp.x, cy: cp.y };
      }
      return { hit: false, nx, ny, cx: cp.x, cy: cp.y };
    };

    const collideBallWithFlipper = (
      ball: PinballBall,
      pivot: Vec2,
      angle: number,
      omega: number,
      isSwingingUp: boolean
    ) => {
      const tipX = pivot.x + Math.cos(angle) * FLIPPER_LEN;
      const tipY = pivot.y + Math.sin(angle) * FLIPPER_LEN;
      const cp = closestPointOnSegment(ball.x, ball.y, pivot.x, pivot.y, tipX, tipY);
      const rFlip = FLIPPER_BASE_R + (FLIPPER_TIP_R - FLIPPER_BASE_R) * cp.t;

      const dx = ball.x - cp.x;
      const dy = ball.y - cp.y;
      const distSq = dx * dx + dy * dy;
      const minDist = BALL_R + rFlip;
      if (distSq >= minDist * minDist) return;

      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;

      // Push ball completely clear of flipper surface
      ball.x += nx * (minDist - dist + 0.35);
      ball.y += ny * (minDist - dist + 0.35);

      // Rotational surface velocity at contact point: v_surf = omega × r
      const rx = cp.x - pivot.x;
      const ry = cp.y - pivot.y;
      const surfVx = -omega * ry;
      const surfVy = omega * rx;

      const relVx = ball.vx - surfVx;
      const relVy = ball.vy - surfVy;
      const vn = relVx * nx + relVy * ny;

      if (vn < 0) {
        const swingingUp = isSwingingUp;
        const restitution = swingingUp ? 0.62 : 0.44;
        const impulse = -(1 + restitution) * vn;
        ball.vx += nx * impulse;
        ball.vy += ny * impulse;

        // Extra crisp transfer from active flipper flick proportional to lever arm
        if (swingingUp) {
          const leverBoost = 0.28 + cp.t * 0.42;
          ball.vx += surfVx * leverBoost * 0.34;
          ball.vy += surfVy * leverBoost * 0.34;
          // Ensure strong upward shot when hitting top face of rising flipper
          if (ny < -0.25 && ball.vy > -640) {
            ball.vy = Math.min(ball.vy, -580 - cp.t * 280);
          }
          // Flipper launch velocity slashSpark + ember burst!
          const s = stateRef.current;
          const baseAng = Math.atan2(ball.vy, ball.vx);
          for (let k = 0; k < 7; k++) {
            const ang = baseAng + (Math.random() - 0.5) * 0.85;
            const spd = 120 + Math.random() * 170;
            spawnKoiParticle(s.koiParticles, {
              kind: k % 2 === 0 ? 'slashSpark' : 'ember',
              x: cp.x,
              y: cp.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color: k % 2 === 0 ? '#facc15' : '#38bdf8',
              coreColor: '#ffffff',
              size: 3.8 + Math.random() * 2,
              maxLife: 0.26 + Math.random() * 0.16,
              gravity: k % 2 === 0 ? 70 : -25,
              drag: 0.92,
            });
          }
        }
      }
    };

    const stepSimulation = (dt: number) => {
      const s = stateRef.current;
      if (s.phase === 'paused' || dt <= 0) return;
      s.time += dt;

      // Visual timers always tick
      if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dt);
      if (s.bannerTimer > 0) s.bannerTimer = Math.max(0, s.bannerTimer - dt);
      if (s.gateSwing > 0) s.gateSwing = Math.max(0, s.gateSwing - dt * 3.8);
      if (s.plungerRecoil > 0) s.plungerRecoil = Math.max(0, s.plungerRecoil - dt * 6.0);
      if (s.shieldFlash > 0) s.shieldFlash = Math.max(0, s.shieldFlash - dt * 3.2);
      if (s.nudgeCooldown > 0) s.nudgeCooldown = Math.max(0, s.nudgeCooldown - dt);
      if (s.bumperComboTimer > 0) {
        s.bumperComboTimer = Math.max(0, s.bumperComboTimer - dt);
        if (s.bumperComboTimer === 0) s.bumperCombo = 0;
      }

      for (let i = 0; i < 3; i++) {
        if (s.bumperAnims[i] > 0) s.bumperAnims[i] = Math.max(0, s.bumperAnims[i] - dt * 4.2);
        if (s.rolloverFlash[i] > 0) s.rolloverFlash[i] = Math.max(0, s.rolloverFlash[i] - dt * 2.5);
      }
      for (let i = 0; i < 4; i++) {
        if (s.dropTargetFlash[i] > 0) {
          s.dropTargetFlash[i] = Math.max(0, s.dropTargetFlash[i] - dt * 3.2);
        }
      }
      for (let i = 0; i < 2; i++) {
        if (s.slingAnims[i] > 0) s.slingAnims[i] = Math.max(0, s.slingAnims[i] - dt * 5.2);
        if (s.bonusRingAnims[i] > 0) {
          s.bonusRingAnims[i] = Math.max(0, s.bonusRingAnims[i] - dt * 2.4);
        }
      }

      // Drop target reset timer after multiball trigger (only advance/re-raise once back to single-ball play)
      if (s.dropTargetResetTimer > 0 && s.balls.filter((b) => b.inPlayfield).length <= 1) {
        s.dropTargetResetTimer = Math.max(0, s.dropTargetResetTimer - dt);
        if (s.dropTargetResetTimer === 0) {
          s.dropTargetsDown = [false, false, false, false];
        }
      }

      // Update particles & koi micro-pixel VFX
      const ptDrag = Math.pow(0.97, dt * 60);
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 240 * dt;
        pt.vx *= ptDrag;
      }

      updateKoiParticles(s.koiParticles, dt);

      // Update expanding shockwave rings
      for (let i = s.rings.length - 1; i >= 0; i--) {
        const r = s.rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          s.rings.splice(i, 1);
          continue;
        }
        const progress = 1 - r.life / r.maxLife;
        r.r += (r.maxR - r.r) * (1 - Math.exp(-(11 + progress * 4.8) * dt));
      }

      // Update floating popups
      for (let i = s.popups.length - 1; i >= 0; i--) {
        const pop = s.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          s.popups.splice(i, 1);
          continue;
        }
        pop.y -= 36 * dt;
      }

      if (s.phase !== 'playing') return;

      // Charge spring plunger while held
      if (s.plungerHolding) {
        s.plungerCharge = Math.min(1, s.plungerCharge + dt * 1.15);
      }

      // Ball-save countdown once ball has entered main playfield
      if (s.ballSaveArmed && s.ballSaveTimer > 0) {
        s.ballSaveTimer = Math.max(0, s.ballSaveTimer - dt);
      }

      const maxSubStepDist = BALL_R * 0.4;
      const subSteps = Math.max(SUB_STEPS, Math.ceil((MAX_BALL_SPEED * dt) / maxSubStepDist));
      const subDt = dt / subSteps;
      const tierEnergyBoost = 1 + (s.difficultyTier - 1) * 0.065;

      for (let step = 0; step < subSteps; step++) {
        // 1. Advance Flipper Angles & compute angular velocities
        const prevLeft = s.leftFlipperAngle;
        const leftTarget = s.leftFlipperPressed ? LEFT_ACTIVE_ANGLE : LEFT_REST_ANGLE;
        const leftSpeed = s.leftFlipperPressed ? FLIPPER_UP_SPEED : FLIPPER_DOWN_SPEED;
        if (s.leftFlipperAngle < leftTarget) {
          s.leftFlipperAngle = Math.min(leftTarget, s.leftFlipperAngle + leftSpeed * subDt);
        } else if (s.leftFlipperAngle > leftTarget) {
          s.leftFlipperAngle = Math.max(leftTarget, s.leftFlipperAngle - leftSpeed * subDt);
        }
        const leftOmega = (s.leftFlipperAngle - prevLeft) / subDt;

        const prevRight = s.rightFlipperAngle;
        const rightTarget = s.rightFlipperPressed ? RIGHT_ACTIVE_ANGLE : RIGHT_REST_ANGLE;
        const rightSpeed = s.rightFlipperPressed ? FLIPPER_UP_SPEED : FLIPPER_DOWN_SPEED;
        if (s.rightFlipperAngle < rightTarget) {
          s.rightFlipperAngle = Math.min(rightTarget, s.rightFlipperAngle + rightSpeed * subDt);
        } else if (s.rightFlipperAngle > rightTarget) {
          s.rightFlipperAngle = Math.max(rightTarget, s.rightFlipperAngle - rightSpeed * subDt);
        }
        const rightOmega = (s.rightFlipperAngle - prevRight) / subDt;

        // 2. Integrate Balls & Resolve Collisions
        for (const ball of s.balls) {
          ball.ringCooldowns[0] = Math.max(0, ball.ringCooldowns[0] - subDt);
          ball.ringCooldowns[1] = Math.max(0, ball.ringCooldowns[1] - subDt);

          // If resting on plunger in chute
          const plungerSurfaceY =
            PLUNGER_REST_Y + s.plungerCharge * PLUNGER_MAX_PULL;

          if (!ball.inPlayfield && ball.x > CHUTE_DIVIDER_X && ball.y >= plungerSurfaceY - 2 && ball.vy >= -5) {
            ball.y = plungerSurfaceY;
            ball.x = PLUNGER_BALL_X;
            ball.vx = 0;
            ball.vy = 0;
            continue;
          }

          // Gravity + subtle air drag (refresh-rate invariant at 60/144/240Hz)
          ball.vy += GRAVITY * subDt;
          const airDrag = Math.pow(0.9994, subDt * 240);
          ball.vx *= airDrag;
          ball.vy *= airDrag;

          // Speed clamp
          const spd = Math.hypot(ball.vx, ball.vy);
          if (spd > MAX_BALL_SPEED) {
            const scale = MAX_BALL_SPEED / spd;
            ball.vx *= scale;
            ball.vy *= scale;
          }

          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;

          // Chute plunger floor collision when falling back down chute
          if (!ball.inPlayfield && ball.x > CHUTE_DIVIDER_X && ball.y > plungerSurfaceY) {
            ball.y = plungerSurfaceY;
            if (ball.vy > 0) ball.vy = -ball.vy * 0.2;
          }

          // One-way chute exit gate check
          if (!ball.inPlayfield) {
            if (ball.x < CHUTE_DIVIDER_X - BALL_R - 1) {
              ball.inPlayfield = true;
              s.gateSwing = 1.0;
              if (!s.ballSaveArmed) {
                s.ballSaveArmed = true;
                s.ballSaveTimer = BALL_SAVE_DURATION;
              }
            }
          } else {
            // Once in playfield, one-way gate blocks re-entry into plunger chute (x = 406, y in [66, 154])
            if (ball.y > 64 && ball.y < 156 && ball.x + BALL_R > CHUTE_DIVIDER_X) {
              ball.x = CHUTE_DIVIDER_X - BALL_R;
              if (ball.vx > 0) {
                ball.vx = -ball.vx * 0.55;
              }
            }
          }

          // Static walls & slingshots
          for (const w of STATIC_WALLS) {
            const res = collideBallWithSegment(ball, w.x1, w.y1, w.x2, w.y2, 0, w.restitution);
            if (res.hit && w.kind === 'slingshot' && w.slingIndex !== undefined) {
              // Ensure energetic diagonal kick across lower playfield
              const kickSpeed = 520 * tierEnergyBoost;
              const curNormalSpeed = ball.vx * res.nx + ball.vy * res.ny;
              if (curNormalSpeed < kickSpeed) {
                const add = kickSpeed - curNormalSpeed;
                ball.vx += res.nx * add;
                ball.vy += res.ny * add - 70;
              }
              s.slingAnims[w.slingIndex] = 1.0;
              synthRef.current?.playSlingshot();
              addScore(s, 75, res.cx, res.cy - 10, '#f472b6');
              spawnBurst(s, res.cx, res.cy, '#f472b6', 10, 190, 0.35);
              // Slingshot directional slashSpark + ember kick burst
              const kickAng = Math.atan2(res.ny, res.nx);
              spawnKoiParticle(s.koiParticles, {
                kind: 'shockRing',
                x: res.cx,
                y: res.cy,
                color: '#f472b6',
                coreColor: '#ffffff',
                size: 20,
                maxLife: 0.26,
              });
              for (let k = 0; k < 9; k++) {
                const ang = kickAng + (Math.random() - 0.5) * 1.1;
                const spd = 125 + Math.random() * 165;
                spawnKoiParticle(s.koiParticles, {
                  kind: k % 2 === 0 ? 'slashSpark' : 'ember',
                  x: res.cx,
                  y: res.cy,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  color: k % 2 === 0 ? '#f472b6' : '#fb923c',
                  coreColor: '#fef08a',
                  size: 4 + Math.random() * 2,
                  maxLife: 0.3 + Math.random() * 0.18,
                  gravity: k % 2 === 0 ? 85 : -30,
                  drag: 0.92,
                });
              }
            }
          }

          // Upper F·U·R Lane Dividers (rounded capsules)
          for (const div of LANE_DIVIDERS) {
            collideBallWithSegment(ball, div.x, div.y1, div.x, div.y2, div.r, 0.52);
          }

          // 3 Furry Star Bumpers (Fox, Cat, Corgi)
          for (let bi = 0; bi < BUMPERS.length; bi++) {
            const bmp = BUMPERS[bi];
            const dx = ball.x - bmp.x;
            const dy = ball.y - bmp.y;
            const distSq = dx * dx + dy * dy;
            const minDist = BALL_R + bmp.r;
            if (distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq) || 0.001;
              const nx = dx / dist;
              const ny = dy / dist;
              ball.x = bmp.x + nx * (minDist + 0.5);
              ball.y = bmp.y + ny * (minDist + 0.5);

              const bounceSpeed = Math.max(
                540 * tierEnergyBoost,
                Math.hypot(ball.vx, ball.vy) * 1.12
              );
              ball.vx = nx * Math.min(bounceSpeed, 860);
              ball.vy = ny * Math.min(bounceSpeed, 860);

              s.bumperAnims[bi] = 1.0;
              s.bumperHits += 1;
              s.bumperCombo += 1;
              s.bumperComboTimer = 1.8;
              s.shakeTimer = Math.max(s.shakeTimer, 0.08);
              s.shakeMag = Math.max(s.shakeMag, 2.5);

              synthRef.current?.playBumper(s.bumperCombo - 1);
              addScore(s, bmp.points, bmp.x, bmp.y - bmp.r - 6, bmp.ringColor);
              spawnBurst(s, bmp.x + nx * bmp.r, bmp.y + ny * bmp.r, bmp.ringColor, 14, 230, 0.55);
              spawnRing(s, bmp.x, bmp.y, bmp.r, bmp.r + 36, bmp.ringColor);
              // Bumper electric bounce: crackling micro-lightning arcs + dual shockRing + starGlint!
              emitKoiElectricHit(
                s.koiParticles,
                bmp.x + nx * bmp.r,
                bmp.y + ny * bmp.r,
                bmp.ringColor,
                10
              );
              spawnKoiParticle(s.koiParticles, {
                kind: 'shockRing',
                x: bmp.x,
                y: bmp.y,
                color: bmp.ringColor,
                coreColor: '#ffffff',
                size: bmp.r + 22,
                maxLife: 0.32,
              });
              if (s.bumperCombo >= 4) {
                spawnKoiParticle(s.koiParticles, {
                  kind: 'pawPrint',
                  x: bmp.x,
                  y: bmp.y - bmp.r * 0.6,
                  vx: (Math.random() - 0.5) * 35,
                  vy: -65,
                  color: bmp.ringColor,
                  coreColor: '#fef9c3',
                  size: 8.5,
                  maxLife: 0.68,
                  gravity: 35,
                  drag: 0.96,
                });
              }
            }
          }

          // 4 Neon Star Drop Targets
          for (let ti = 0; ti < DROP_TARGETS.length; ti++) {
            if (s.dropTargetsDown[ti]) continue;
            const dtg = DROP_TARGETS[ti];
            const res = collideBallWithSegment(ball, dtg.x, dtg.y1, dtg.x, dtg.y2, 4, 0.85);
            if (res.hit) {
              s.dropTargetsDown[ti] = true;
              s.dropTargetFlash[ti] = 1.0;
              // Crisp kickback off drop target
              ball.vx += dtg.normalX * 160;
              const downCount = s.dropTargetsDown.filter(Boolean).length;
              synthRef.current?.playDropTarget(downCount);
              addScore(s, 250, dtg.x + dtg.normalX * 20, (dtg.y1 + dtg.y2) / 2, '#facc15', '★ TARGET');
              spawnBurst(s, dtg.x, (dtg.y1 + dtg.y2) / 2, '#facc15', 14, 210, 0.7);
              spawnRing(s, dtg.x, (dtg.y1 + dtg.y2) / 2, 6, 36, '#facc15');
              emitKoiBurst(s.koiParticles, dtg.x, (dtg.y1 + dtg.y2) / 2, '#facc15', {
                kind: 'goldCoin',
                coreColor: '#fef08a',
                count: 10,
                speed: 155,
                ringRadius: 24,
                withPaw: true,
              });
              emitKoiVictoryShower(s.koiParticles, dtg.x + dtg.normalX * 6, (dtg.y1 + dtg.y2) / 2, 10);

              if (downCount === 4) {
                triggerMultiball(s);
              }
            }
          }

          // Upper F·U·R Rollover Sensors (non-blocking triggers)
          for (let ri = 0; ri < ROLLOVERS.length; ri++) {
            const ro = ROLLOVERS[ri];
            const distSq = (ball.x - ro.x) ** 2 + (ball.y - ro.y) ** 2;
            if (distSq < (ro.r + BALL_R * 0.5) ** 2 && s.rolloverFlash[ri] <= 0.05) {
              s.rolloverFlash[ri] = 1.0;
              if (!s.rolloversLit[ri]) {
                s.rolloversLit[ri] = true;
                const litCount = s.rolloversLit.filter(Boolean).length;
                addScore(s, 120, ro.x, ro.y - 16, '#22d3ee', ro.letter);
                spawnBurst(s, ro.x, ro.y, '#22d3ee', 10, 140, 0.5);
                emitKoiBurst(s.koiParticles, ro.x, ro.y, '#22d3ee', {
                  kind: 'starGlint',
                  coreColor: '#ffffff',
                  count: 8,
                  speed: 120,
                  gravity: 40,
                  ringRadius: 18,
                });

                if (litCount === 3) {
                  // Advance Multiplier: ×1 -> ×2 -> ×3 -> ×5 + 500 bonus!
                  if (s.multIndex < MULTIPLIER_STEPS.length - 1) {
                    s.multIndex += 1;
                  }
                  const newMult = MULTIPLIER_STEPS[s.multIndex];
                  s.maxMultiplier = Math.max(s.maxMultiplier, newMult);
                  s.rolloversLit = [false, false, false];
                  s.rolloverFlash = [1, 1, 1];
                  synthRef.current?.playMultiplierUp();
                  addScore(s, 500, PLAY_CENTER_X, 118, '#facc15', `F·U·R ×${newMult}!`);
                  s.bannerText = `✦ F·U·R 全亮 · 分数倍率升级至 ×${newMult}!`;
                  s.bannerColor = '#22d3ee';
                  s.bannerTimer = 2.8;
                  spawnRing(s, PLAY_CENTER_X, 126, 16, 95, '#22d3ee');
                  emitKoiVictoryShower(s.koiParticles, PLAY_CENTER_X, 126, 22);
                } else {
                  synthRef.current?.playRollover(litCount);
                }
              } else {
                addScore(s, 40, ro.x, ro.y - 14, '#7dd3fc');
                synthRef.current?.playRollover(1);
              }
            }
          }

          // Golden Bonus Rings (unlocked at Tier 2+)
          if (s.difficultyTier >= 2) {
            for (let gi = 0; gi < BONUS_RINGS.length; gi++) {
              const ring = BONUS_RINGS[gi];
              if (ball.ringCooldowns[gi] <= 0) {
                const dSq = (ball.x - ring.x) ** 2 + (ball.y - ring.y) ** 2;
                if (dSq < (ring.r + BALL_R * 0.4) ** 2) {
                  ball.ringCooldowns[gi] = 1.4;
                  s.bonusRingAnims[gi] = 1.0;
                  synthRef.current?.playBonusRing();
                  addScore(s, 300, ring.x, ring.y - 16, '#fde047', '✦ GOLD RING');
                  spawnBurst(s, ring.x, ring.y, '#fde047', 14, 190, 0.8);
                  spawnRing(s, ring.x, ring.y, ring.r, ring.r + 32, '#fde047');
                  emitKoiBurst(s.koiParticles, ring.x, ring.y, '#facc15', {
                    kind: 'goldCoin',
                    coreColor: '#ffffff',
                    count: 10,
                    speed: 155,
                    ringRadius: 26,
                    withPaw: true,
                  });
                  emitKoiVictoryShower(s.koiParticles, ring.x, ring.y, 16);
                }
              }
            }
          }

          // Dual Articulated Flippers
          collideBallWithFlipper(ball, LEFT_FLIPPER_PIVOT, s.leftFlipperAngle, leftOmega, leftOmega < -1.5);
          collideBallWithFlipper(ball, RIGHT_FLIPPER_PIVOT, s.rightFlipperAngle, rightOmega, rightOmega > 1.5);

          // Ball-Save Shield (wide drain mouth protection for 8s after launch!)
          if (
            ball.inPlayfield &&
            s.ballSaveTimer > 0 &&
            ball.x > 130 &&
            ball.x < 294 &&
            ball.y + BALL_R >= 614 &&
            ball.vy > 0
          ) {
            ball.y = 614 - BALL_R;
            ball.vy = -660;
            ball.vx = (PLAY_CENTER_X - ball.x) * 2.4 + (Math.random() - 0.5) * 140;
            s.shieldFlash = 1.0;
            synthRef.current?.playShieldSave();
            spawnBurst(s, ball.x, 616, '#22d3ee', 16, 210, 0.6);
            spawnRing(s, ball.x, 616, 8, 48, '#22d3ee');
            emitKoiElectricHit(s.koiParticles, ball.x, 616, '#22d3ee', 10);
            spawnPopup(s, ball.x, 594, '◆ BALL SAVED!', '#22d3ee', 1.15);
          }

          // Anti-stuck safety watchdog in playfield
          if (ball.inPlayfield) {
            if (Math.hypot(ball.vx, ball.vy) < 16) {
              ball.stuckTimer += subDt;
              if (ball.stuckTimer > 0.65) {
                ball.vx += (ball.x < PLAY_CENTER_X ? 1 : -1) * 90;
                ball.vy -= 110;
                ball.stuckTimer = 0;
              }
            } else {
              ball.stuckTimer = 0;
            }
          }
        }

        // 3. Ball-to-Ball Collisions (Multiball!)
        for (let i = 0; i < s.balls.length; i++) {
          for (let j = i + 1; j < s.balls.length; j++) {
            const a = s.balls[i];
            const b = s.balls[j];
            if (!a.inPlayfield || !b.inPlayfield) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy;
            const minDist = BALL_R * 2;
            if (distSq < minDist * minDist && distSq > 1e-4) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const vn = rvx * nx + rvy * ny;
              if (vn < 0) {
                const jImp = -0.92 * vn;
                a.vx -= nx * jImp;
                a.vy -= ny * jImp;
                b.vx += nx * jImp;
                b.vy += ny * jImp;
              }
            }
          }
        }

        // 4. Hard Post-Collision Containment Guard (anti-tunneling fortress)
        const archInnerRx = ARCH_RX - BALL_R;
        const archInnerRy = ARCH_RY - BALL_R;
        for (const ball of s.balls) {
          if (ball.y < ARCH_CY) {
            const ex = (ball.x - ARCH_CX) / archInnerRx;
            const ey = (ARCH_CY - ball.y) / archInnerRy;
            const eSq = ex * ex + ey * ey;
            if (eSq > 1) {
              const eLen = Math.sqrt(eSq);
              const px = ex / eLen;
              const py = ey / eLen;
              ball.x = ARCH_CX + px * archInnerRx;
              ball.y = ARCH_CY - py * archInnerRy;
              // Unit outward normal of inner ellipse in canvas coordinates (+y down)
              const onx = px / archInnerRx;
              const ony = -py / archInnerRy;
              const onLen = Math.hypot(onx, ony);
              if (onLen > 1e-6) {
                const nx = onx / onLen;
                const ny = ony / onLen;
                const vn = ball.vx * nx + ball.vy * ny;
                if (vn > 0) {
                  ball.vx -= 1.28 * vn * nx;
                  ball.vy -= 1.28 * vn * ny;
                }
              }
            }
            if (ball.inPlayfield && ball.x > CHUTE_DIVIDER_X - BALL_R) {
              ball.x = CHUTE_DIVIDER_X - BALL_R;
              if (ball.vx > 0) ball.vx = -ball.vx * 0.55;
            }
          } else if (ball.inPlayfield) {
            if (ball.x < PLAY_LEFT + BALL_R) {
              ball.x = PLAY_LEFT + BALL_R;
              if (ball.vx < 0) ball.vx = -ball.vx * 0.55;
            } else if (ball.x > CHUTE_DIVIDER_X - BALL_R) {
              ball.x = CHUTE_DIVIDER_X - BALL_R;
              if (ball.vx > 0) ball.vx = -ball.vx * 0.55;
            }
          } else {
            if (ball.x < CHUTE_DIVIDER_X + BALL_R) {
              ball.x = CHUTE_DIVIDER_X + BALL_R;
              if (ball.vx < 0) ball.vx = -ball.vx * 0.45;
            } else if (ball.x > PLAY_RIGHT - BALL_R) {
              ball.x = PLAY_RIGHT - BALL_R;
              if (ball.vx > 0) ball.vx = -ball.vx * 0.45;
            }
          }

          // Slingshot hollow-interior ejection guard
          for (const sling of SLINGSHOTS) {
            const [top, outerBot, innerBot] = sling.verts;
            const d1 =
              (ball.x - outerBot.x) * (top.y - outerBot.y) -
              (top.x - outerBot.x) * (ball.y - outerBot.y);
            const d2 =
              (ball.x - innerBot.x) * (outerBot.y - innerBot.y) -
              (outerBot.x - innerBot.x) * (ball.y - innerBot.y);
            const d3 =
              (ball.x - top.x) * (innerBot.y - top.y) -
              (innerBot.x - top.x) * (ball.y - top.y);
            const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
            const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
            if (!(hasNeg && hasPos)) {
              const hx = innerBot.x - top.x;
              const hy = innerBot.y - top.y;
              const hLen = Math.hypot(hx, hy) || 1;
              let nx = hy / hLen;
              let ny = -hx / hLen;
              if ((outerBot.x - top.x) * nx + (outerBot.y - top.y) * ny > 0) {
                nx = -nx;
                ny = -ny;
              }
              const projT = Math.max(
                0,
                Math.min(1, ((ball.x - top.x) * hx + (ball.y - top.y) * hy) / (hLen * hLen))
              );
              ball.x = top.x + hx * projT + nx * (BALL_R + 1.5);
              ball.y = top.y + hy * projT + ny * (BALL_R + 1.5);
              const ejectSpd = Math.max(380, Math.hypot(ball.vx, ball.vy));
              ball.vx = nx * ejectSpd;
              ball.vy = ny * ejectSpd;
            }
          }
        }
      }

      // Record motion trails at fixed 60Hz cadence & handle drained balls
      s.trailAccum += dt;
      let emitTrailStep = false;
      if (s.trailAccum >= 1 / 60) {
        s.trailAccum %= 1 / 60;
        s.trailTick += 1;
        emitTrailStep = true;
      }
      const activeTheme = PINBALL_THEMES[themeRef.current];
      for (let i = s.balls.length - 1; i >= 0; i--) {
        const ball = s.balls[i];
        if (emitTrailStep) {
          ball.trail.push({ x: ball.x, y: ball.y });
          if (ball.trail.length > 10) ball.trail.shift();

          // Continuous fast pinball velocity trail (slashSpark + high-speed starGlint)
          const spd = Math.hypot(ball.vx, ball.vy);
          if (spd > 150 && s.trailTick % 2 === 0) {
            const trailCol = ball.isExtra ? '#facc15' : activeTheme.ballEdge;
            emitKoiTrail(s.koiParticles, ball.x, ball.y, trailCol, 'slashSpark', spd > 650 ? 4.0 : 3.2);
            if (spd > 680 && s.trailTick % 4 === 0) {
              emitKoiTrail(s.koiParticles, ball.x, ball.y, '#fef08a', 'starGlint', 3.4);
            }
          }
        }

        if (ball.y > CANVAS_H + 22) {
          // Failsafe rescue whenever Ball-Save Shield is active so edge-grazing balls never drain!
          if (s.ballSaveTimer > 0 && ball.inPlayfield) {
            ball.x = PLAY_CENTER_X + (Math.random() - 0.5) * 36;
            ball.y = 604;
            ball.vy = -680;
            ball.vx = (PLAY_CENTER_X - ball.x) * 2.2 + (Math.random() - 0.5) * 140;
            ball.trail = [];
            s.shieldFlash = 1.0;
            synthRef.current?.playShieldSave();
            spawnBurst(s, ball.x, 616, '#22d3ee', 16, 210, 0.6);
            spawnRing(s, ball.x, 616, 8, 48, '#22d3ee');
            emitKoiElectricHit(s.koiParticles, ball.x, 616, '#22d3ee', 10);
            spawnPopup(s, ball.x, 594, '◆ BALL SAVED!', '#22d3ee', 1.15);
            continue;
          }
          s.balls.splice(i, 1);
          if (s.balls.length === 0) {
            // Last active ball drained
            synthRef.current?.playDrain();
            s.ballsLeft -= 1;
            s.plungerHolding = false;
            s.plungerCharge = 0;

            if (s.ballsLeft > 0) {
              // Prepare next ball in chute
              s.multIndex = 0;
              s.rolloversLit = [false, false, false];
              s.ballSaveTimer = BALL_SAVE_DURATION;
              s.ballSaveArmed = false;
              s.balls.push(createPlungerBall(s.nextBallId++));
              const isTouchOrNarrow =
                typeof window !== 'undefined' &&
                (window.innerWidth < 768 ||
                  Boolean(window.matchMedia?.('(pointer: coarse)').matches));
              s.bannerText = `球 #${INITIAL_BALLS - s.ballsLeft + 1} 已就位 · ${
                isTouchOrNarrow ? '按住蓄力钮发射!' : '按住 SPACE 发射!'
              }`;
              s.bannerColor = '#38bdf8';
              s.bannerTimer = 3.0;
            } else {
              // Game Over -> award Honey Coins once
              s.phase = 'gameover';
              s.endedAtPerfMs = performance.now();
              s.leftFlipperPressed = false;
              s.rightFlipperPressed = false;
              if (!s.lastRewardedScore) {
                const earned =
                  s.score < 200 ? 0 : Math.min(60, Math.max(3, Math.floor(s.score / 400)));
                s.lastRewardedScore = true;
                if (earned > 0) {
                  const credit = tryAddTownHoneyCoins(earned);
                  setWalletCoins(credit.coins);
                  if (!credit.ok) {
                    s.lastRewardedScore = false;
                    s.sessionCoinsAwarded = 0;
                    s.creditFailed = true;
                    s.storageWarning = true;
                  } else {
                    s.creditFailed = false;
                    s.sessionCoinsAwarded = credit.appliedDelta;
                    if (credit.appliedDelta > 0 && !mutedRef.current) {
                      soundEngine.playSecretUnlock();
                    }
                  }
                } else {
                  s.sessionCoinsAwarded = 0;
                  s.creditFailed = false;
                  setWalletCoins(getTownHoneyCoins());
                }
              }
            }
            syncHud();
          }
        }
      }
    };

    const drawTable = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      const s = stateRef.current;
      const theme = PINBALL_THEMES[themeRef.current];

      ctx.save();
      try {

      // Micro screen shake
      if (s.shakeTimer > 0 && !isPixelcoreReducedMotion()) {
        const intensity = s.shakeMag * (s.shakeTimer / 0.25);
        const sx = (Math.random() - 0.5) * 2 * intensity;
        const sy = (Math.random() - 0.5) * 2 * intensity;
        ctx.translate(sx, sy);
      }

      // 1. Background gradient
      const bgGrad = getCachedPinballGrad(
        ctx,
        `bg:${theme.bgTop}|${theme.bgMid}|${theme.bgBot}`,
        () => {
          const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
          g.addColorStop(0, theme.bgTop);
          g.addColorStop(0.52, theme.bgMid);
          g.addColorStop(1, theme.bgBot);
          return g;
        }
      );
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // 2. Theme Floor Atmosphere (Grid / Petals / Stars — crisp layered neon)
      ctx.strokeStyle = theme.gridColor;
      ctx.lineWidth = 1;
      for (let gx = PLAY_LEFT; gx <= CHUTE_DIVIDER_X; gx += 26) {
        ctx.beginPath();
        ctx.moveTo(gx, 24);
        ctx.lineTo(gx, CANVAS_H - 16);
        ctx.stroke();
      }
      for (let gy = 40; gy <= CANVAS_H - 20; gy += 26) {
        ctx.beginPath();
        ctx.moveTo(PLAY_LEFT, gy);
        ctx.lineTo(CHUTE_DIVIDER_X, gy);
        ctx.stroke();
      }

      // Center playfield emblem glow
      drawRadialHalo(
        ctx,
        PLAY_CENTER_X,
        280,
        16,
        155,
        theme.id === 'sakura'
          ? 'rgba(244, 114, 182, 0.14)'
          : theme.id === 'cosmos'
          ? 'rgba(45, 212, 191, 0.13)'
          : 'rgba(34, 211, 238, 0.13)',
        'rgba(0, 0, 0, 0)'
      );

      // Theme ambient pixel particles
      for (const amb of s.ambient) {
        const pulse = 0.35 + 0.55 * Math.sin(s.time * amb.speed + amb.phase);
        if (theme.id === 'sakura') {
          const px = amb.x + Math.sin(s.time * 0.9 + amb.phase) * 10;
          const py = ((amb.y + s.time * 16 * amb.speed) % (CANVAS_H - 90)) + 36;
          ctx.fillStyle = `rgba(253, 164, 175, ${pulse * 0.45})`;
          ctx.fillRect(Math.round(px), Math.round(py), amb.size + 1, amb.size);
        } else if (theme.id === 'cosmos') {
          ctx.fillStyle = `rgba(192, 132, 252, ${pulse * 0.55})`;
          ctx.fillRect(amb.x, amb.y, amb.size, amb.size);
          if (amb.size === 3) {
            ctx.fillStyle = `rgba(255, 255, 255, ${pulse * 0.65})`;
            ctx.fillRect(amb.x + 1, amb.y - 2, 1, 7);
            ctx.fillRect(amb.x - 2, amb.y + 1, 7, 1);
          }
        } else {
          ctx.fillStyle = `rgba(56, 189, 248, ${pulse * 0.35})`;
          ctx.fillRect(amb.x, amb.y, amb.size, amb.size);
        }
      }

      // Playfield center retro chevron & Multiplier Badge on table floor
      const mult = MULTIPLIER_STEPS[s.multIndex];
      ctx.save();
      try {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle =
          mult >= 5
            ? 'rgba(250, 204, 21, 0.55)'
            : mult >= 2
            ? 'rgba(34, 211, 238, 0.42)'
            : 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(PLAY_CENTER_X, 434, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(PLAY_CENTER_X, 434, 27, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = mult >= 5 ? '#facc15' : mult >= 2 ? '#67e8f9' : 'rgba(148, 163, 184, 0.55)';
        ctx.font = '900 20px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`×${mult}`, PLAY_CENTER_X, 431);
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
        ctx.fillText('MULTIPLIER', PLAY_CENTER_X, 449);
      } finally {
        ctx.restore();
      }

      // 3. Plunger Chute Background Track & Spring Plunger
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.fillRect(CHUTE_DIVIDER_X + 2, 152, PLAY_RIGHT - CHUTE_DIVIDER_X - 4, 488);

      // Plunger charge gauge ticks along chute
      for (let i = 0; i < 8; i++) {
        const ty = 626 - i * 16;
        const lit = s.plungerCharge > i / 8;
        ctx.fillStyle = lit
          ? i >= 6
            ? '#f43f5e'
            : i >= 3
            ? '#facc15'
            : '#22d3ee'
          : 'rgba(148, 163, 184, 0.18)';
        ctx.fillRect(CHUTE_DIVIDER_X + 5, ty, 4, 8);
        ctx.fillRect(PLAY_RIGHT - 9, ty, 4, 8);
      }

      // Draw animated coil spring & plunger plunger head
      const recoilOffset = Math.sin(s.plungerRecoil * Math.PI * 3) * s.plungerRecoil * 10;
      const headY = PLUNGER_REST_Y + BALL_R + 1 + s.plungerCharge * PLUNGER_MAX_PULL - recoilOffset;
      const baseY = 640;
      const coils = 7;
      ctx.strokeStyle = s.plungerCharge > 0.65 ? '#facc15' : '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= coils; i++) {
        const cy = headY + 6 + ((baseY - (headY + 6)) * i) / coils;
        const cx = PLUNGER_BALL_X + (i % 2 === 0 ? -9 : 9);
        if (i === 0) ctx.moveTo(PLUNGER_BALL_X, headY + 6);
        else ctx.lineTo(cx, cy);
      }
      ctx.stroke();

      // Plunger head cap
      ctx.fillStyle = s.plungerHolding ? theme.accentGold : theme.accentSecondary;
      ctx.fillRect(PLUNGER_BALL_X - 13, headY, 26, 7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(PLUNGER_BALL_X - 10, headY + 1, 20, 2);

      // 4. Outer Neon Arch & Walls
      drawNeonPolyline(ctx, ARCH_POINTS, theme.railOuter, theme.railCore, 3.5);

      // Left wall contour
      drawNeonPolyline(
        ctx,
        [
          { x: PLAY_LEFT, y: ARCH_CY },
          { x: PLAY_LEFT, y: 234 },
          { x: 34, y: 248 },
          { x: 34, y: 362 },
          { x: PLAY_LEFT, y: 382 },
          { x: PLAY_LEFT, y: 506 },
          { x: LEFT_FLIPPER_PIVOT.x - 4, y: LEFT_FLIPPER_PIVOT.y - 2 },
        ],
        theme.railOuter,
        theme.railCore,
        3.2
      );

      // Right playfield divider contour + funnel
      drawNeonPolyline(
        ctx,
        [
          { x: CHUTE_DIVIDER_X, y: 152 },
          { x: CHUTE_DIVIDER_X, y: 234 },
          { x: 390, y: 248 },
          { x: 390, y: 362 },
          { x: CHUTE_DIVIDER_X, y: 382 },
          { x: CHUTE_DIVIDER_X, y: 506 },
          { x: RIGHT_FLIPPER_PIVOT.x + 4, y: RIGHT_FLIPPER_PIVOT.y - 2 },
        ],
        theme.railOuter,
        theme.railCore,
        3.2
      );

      // Plunger chute outer & divider rails
      drawNeonPolyline(
        ctx,
        [
          { x: CHUTE_DIVIDER_X, y: 506 },
          { x: CHUTE_DIVIDER_X, y: 642 },
          { x: PLAY_RIGHT, y: 642 },
          { x: PLAY_RIGHT, y: ARCH_CY },
        ],
        theme.accentPrimary,
        '#fdf2f8',
        2.6
      );

      // Decorative lower drain aprons
      drawNeonPolyline(
        ctx,
        [
          { x: PLAY_LEFT, y: 506 },
          { x: PLAY_LEFT, y: 616 },
          { x: 146, y: 656 },
        ],
        theme.accentSecondary,
        theme.railCore,
        2.2
      );
      drawNeonPolyline(
        ctx,
        [
          { x: CHUTE_DIVIDER_X, y: 616 },
          { x: 278, y: 656 },
        ],
        theme.accentSecondary,
        theme.railCore,
        2.2
      );

      // One-Way Chute Gate (hinged neon wire at top of chute divider)
      const gateAngle = -s.gateSwing * 0.95;
      const gx2 = CHUTE_DIVIDER_X + Math.sin(gateAngle) * 56;
      const gy2 = 152 - Math.cos(gateAngle) * 70;
      ctx.save();
      try {
        ctx.strokeStyle = s.gateSwing > 0.1 ? '#facc15' : '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.setLineDash(DASH_5_4);
        ctx.beginPath();
        ctx.moveTo(CHUTE_DIVIDER_X, 150);
        ctx.lineTo(gx2, gy2);
        ctx.stroke();
        ctx.setLineDash(DASH_EMPTY);
        // Hinge dot
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(CHUTE_DIVIDER_X, 152, 4, 0, Math.PI * 2);
        ctx.fill();
      } finally {
        ctx.restore();
      }

      // 5. Upper 3-Lane Rollovers (F · U · R) & Dividers
      for (const div of LANE_DIVIDERS) {
        drawNeonPolyline(
          ctx,
          [
            { x: div.x, y: div.y1 },
            { x: div.x, y: div.y2 },
          ],
          theme.accentSecondary,
          '#ffffff',
          5
        );
      }

      for (let i = 0; i < ROLLOVERS.length; i++) {
        const ro = ROLLOVERS[i];
        const lit = s.rolloversLit[i];
        const flash = s.rolloverFlash[i];
        const color = lit || flash > 0.2 ? theme.accentGold : theme.accentSecondary;

        if (lit || flash > 0.1) {
          drawRadialHalo(
            ctx,
            ro.x,
            ro.y,
            4,
            24,
            lit ? 'rgba(250, 204, 21, 0.42)' : 'rgba(34, 211, 238, 0.35)',
            'rgba(0, 0, 0, 0)'
          );
        }

        ctx.fillStyle = lit ? 'rgba(250, 204, 21, 0.25)' : 'rgba(15, 23, 42, 0.72)';
        ctx.strokeStyle = color;
        ctx.lineWidth = lit ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(ro.x, ro.y, ro.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = lit ? '#fef08a' : '#cbd5e1';
        ctx.font = '900 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ro.letter, ro.x, ro.y + 1);
      }

      // 6. Golden Bonus Rings (Tier 2+ active, Tier 1 subtle dormant preview)
      for (let gi = 0; gi < BONUS_RINGS.length; gi++) {
        const ring = BONUS_RINGS[gi];
        const unlocked = s.difficultyTier >= 2;
        const anim = s.bonusRingAnims[gi];
        const pulse = 0.65 + 0.35 * Math.sin(s.time * 4 + gi * Math.PI);

        if (unlocked) {
          drawRadialHalo(
            ctx,
            ring.x,
            ring.y,
            2,
            ring.r + 16 + anim * 10,
            'rgba(250, 204, 21, 1)',
            'rgba(0, 0, 0, 0)',
            0.28 + anim * 0.35
          );
          ctx.strokeStyle = `rgba(253, 224, 71, ${0.55 + pulse * 0.45})`;
          ctx.lineWidth = 2.5 + anim * 2;
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, ring.r + anim * 3, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#fef08a';
          ctx.font = '900 11px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✦', ring.x, ring.y + 0.5);
        } else {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash(DASH_3_3);
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash(DASH_EMPTY);
        }
      }

      // 7. 4 Neon Star Drop Targets
      for (let ti = 0; ti < DROP_TARGETS.length; ti++) {
        const dtg = DROP_TARGETS[ti];
        const down = s.dropTargetsDown[ti];
        const flash = s.dropTargetFlash[ti];
        const midY = (dtg.y1 + dtg.y2) / 2;

        if (!down) {
          drawRadialHalo(
            ctx,
            dtg.x,
            midY,
            3,
            22,
            'rgba(250, 204, 21, 0.34)',
            'rgba(0, 0, 0, 0)'
          );
          drawNeonPolyline(
            ctx,
            [
              { x: dtg.x, y: dtg.y1 },
              { x: dtg.x, y: dtg.y2 },
            ],
            theme.accentGold,
            '#ffffff',
            5.5
          );
          // Crisp star pips next to target
          ctx.fillStyle = '#fef08a';
          ctx.font = '900 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', dtg.x + dtg.normalX * 12, midY);
        } else {
          // Recessed lit slot when knocked down
          ctx.strokeStyle = flash > 0.1 ? '#ffffff' : 'rgba(250, 204, 21, 0.32)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(dtg.x - dtg.normalX * 3, dtg.y1 + 2);
          ctx.lineTo(dtg.x - dtg.normalX * 3, dtg.y2 - 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
          ctx.font = '900 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✓', dtg.x + dtg.normalX * 12, midY);
        }
      }

      // 8. 3 Glowing Furry Star Bumpers (Fox, Cat, Corgi)
      for (let bi = 0; bi < BUMPERS.length; bi++) {
        const bmp = BUMPERS[bi];
        const anim = s.bumperAnims[bi];
        const scaleR = bmp.r + anim * 5.5;
        const pulse = 0.5 + 0.5 * Math.sin(s.time * 3.5 + bi * 2.1);

        // Layered neon halo (crisp radial gradient glow)
        drawRadialHalo(
          ctx,
          bmp.x,
          bmp.y,
          scaleR * 0.5,
          scaleR + 18 + anim * 10,
          anim > 0.1
            ? 'rgba(255, 255, 255, 0.42)'
            : bmp.id === 'fox'
            ? 'rgba(251, 146, 60, 0.34)'
            : bmp.id === 'cat'
            ? 'rgba(244, 114, 182, 0.34)'
            : 'rgba(250, 204, 21, 0.36)',
          'rgba(0, 0, 0, 0)'
        );

        // Outer neon bumper ring
        ctx.fillStyle = bmp.innerColor;
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, scaleR, 0, Math.PI * 2);
        ctx.fill();

        // Translucent thick neon stroke + crisp core ring
        ctx.strokeStyle = bmp.ringColor;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, scaleR - 1.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = anim > 0.15 ? '#ffffff' : 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, scaleR - 4.5, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating pixel star dots around bumper rim
        const dotCount = 6;
        for (let d = 0; d < dotCount; d++) {
          const ang = s.time * (bi === 2 ? -1.2 : 1.2) + (d * Math.PI * 2) / dotCount;
          const dx = bmp.x + Math.cos(ang) * (scaleR - 1.5);
          const dy = bmp.y + Math.sin(ang) * (scaleR - 1.5);
          ctx.fillStyle = d % 2 === 0 ? '#ffffff' : theme.accentGold;
          ctx.fillRect(Math.round(dx - 1.5), Math.round(dy - 1.5), 3, 3);
        }

        // Crisp Pixel Furry Face inside bumper!
        drawPixelFurryFace(ctx, bmp.id, bmp.x, bmp.y, anim > 0.08 || pulse > 0.96);
      }

      // 9. 2 Triangular Slingshots
      for (const sling of SLINGSHOTS) {
        const [top, outerBot, innerBot] = sling.verts;
        const anim = s.slingAnims[sling.index];

        // Fill body
        ctx.fillStyle =
          anim > 0.1 ? 'rgba(244, 114, 182, 0.42)' : 'rgba(30, 27, 75, 0.78)';
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(outerBot.x, outerBot.y);
        ctx.lineTo(innerBot.x, innerBot.y);
        ctx.closePath();
        ctx.fill();

        // Outer static edges
        drawNeonPolyline(
          ctx,
          [top, outerBot, innerBot],
          theme.accentSecondary,
          theme.railCore,
          2.2
        );

        // Active glowing rubber kicking face
        drawNeonPolyline(
          ctx,
          [top, innerBot],
          anim > 0.1 ? '#facc15' : theme.slingshotColor,
          '#ffffff',
          anim > 0.1 ? 5.5 : 3.6
        );
      }

      // 10. Ball-Save Shield Energy Gate
      if (s.ballSaveTimer > 0) {
        const warningBlink =
          s.ballSaveTimer > 2.0 || Math.floor(s.time * 10) % 2 === 0;
        if (warningBlink) {
          const ratio = clamp(s.ballSaveTimer / BALL_SAVE_DURATION, 0, 1);
          const shieldLeft = 146;
          const shieldRight = 278;
          const shieldY = 616;

          drawRadialHalo(
            ctx,
            PLAY_CENTER_X,
            shieldY,
            4,
            40,
            s.shieldFlash > 0.1
              ? 'rgba(255, 255, 255, 0.55)'
              : 'rgba(34, 211, 238, 0.32)',
            'rgba(0, 0, 0, 0)'
          );

          drawNeonPolyline(
            ctx,
            [
              { x: shieldLeft, y: shieldY },
              { x: shieldRight, y: shieldY },
            ],
            s.shieldFlash > 0.1 ? '#facc15' : theme.shieldColor,
            '#ffffff',
            3.5
          );

          // Countdown bar beneath shield
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(shieldLeft + 6, shieldY + 8, (shieldRight - shieldLeft - 12), 4);
          ctx.fillStyle = s.ballSaveTimer <= 2.2 ? '#fb7185' : theme.shieldColor;
          ctx.fillRect(
            shieldLeft + 6,
            shieldY + 8,
            (shieldRight - shieldLeft - 12) * ratio,
            4
          );

          ctx.fillStyle = '#e0f2fe';
          ctx.font = '800 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            s.ballSaveArmed ? `SAVE ${s.ballSaveTimer.toFixed(1)}s` : 'BALL SAVE ON',
            PLAY_CENTER_X,
            shieldY + 20
          );
        }
      }

      // 11. Dual Articulated Flippers (tapered neon capsules)
      const drawFlipper = (pivot: Vec2, angle: number, active: boolean) => {
        const tipX = pivot.x + Math.cos(angle) * FLIPPER_LEN;
        const tipY = pivot.y + Math.sin(angle) * FLIPPER_LEN;

        // Soft glow at pivot & tip
        drawRadialHalo(
          ctx,
          (pivot.x + tipX) * 0.5,
          (pivot.y + tipY) * 0.5,
          6,
          44,
          active ? 'rgba(250, 204, 21, 0.30)' : 'rgba(56, 189, 248, 0.22)',
          'rgba(0, 0, 0, 0)'
        );

        const perpX = -Math.sin(angle);
        const perpY = Math.cos(angle);

        // Tapered capsule silhouette
        ctx.fillStyle = active ? theme.accentGold : theme.flipperColor;
        ctx.beginPath();
        ctx.arc(pivot.x, pivot.y, FLIPPER_BASE_R, angle + Math.PI * 0.5, angle + Math.PI * 1.5);
        ctx.arc(tipX, tipY, FLIPPER_TIP_R, angle - Math.PI * 0.5, angle + Math.PI * 0.5);
        ctx.closePath();
        ctx.fill();

        // Crisp white inner spine
        ctx.strokeStyle = theme.flipperCore;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pivot.x + Math.cos(angle) * 6, pivot.y + Math.sin(angle) * 6);
        ctx.lineTo(tipX - Math.cos(angle) * 4, tipY - Math.sin(angle) * 4);
        ctx.stroke();

        // Subtle pixel highlight edge
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pivot.x + perpX * (FLIPPER_BASE_R - 1.5), pivot.y + perpY * (FLIPPER_BASE_R - 1.5));
        ctx.lineTo(tipX + perpX * (FLIPPER_TIP_R - 1.5), tipY + perpY * (FLIPPER_TIP_R - 1.5));
        ctx.stroke();

        // Pivot hub rivet
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(pivot.x, pivot.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(pivot.x - 1.5), Math.round(pivot.y - 1.5), 3, 3);
      };

      drawFlipper(LEFT_FLIPPER_PIVOT, s.leftFlipperAngle, s.leftFlipperPressed);
      drawFlipper(RIGHT_FLIPPER_PIVOT, s.rightFlipperAngle, s.rightFlipperPressed);

      // 12. Shockwave Rings
      for (const r of s.rings) {
        const alpha = clamp(r.life / r.maxLife, 0, 1);
        ctx.save();
        try {
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = 2.5 * alpha + 1;
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }

      // 13. Balls & Luminous Trails
      for (const ball of s.balls) {
        const edgeCol = ball.isExtra ? '#facc15' : theme.ballEdge;
        // Motion trail afterimages
        for (let t = 0; t < ball.trail.length; t++) {
          const pt = ball.trail[t];
          const frac = (t + 1) / ball.trail.length;
          ctx.save();
          try {
            ctx.globalAlpha = frac * 0.34;
            ctx.fillStyle = edgeCol;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, BALL_R * (0.35 + frac * 0.55), 0, Math.PI * 2);
            ctx.fill();
          } finally {
            ctx.restore();
          }
        }

        // Outer halo
        drawRadialHalo(
          ctx,
          ball.x,
          ball.y,
          2,
          BALL_R + 10,
          ball.isExtra ? 'rgba(250, 204, 21, 0.45)' : 'rgba(56, 189, 248, 0.38)',
          'rgba(0, 0, 0, 0)'
        );

        // Metallic neon sphere gradient (cached origin-centered)
        const coreCol = ball.isExtra ? '#fef08a' : theme.ballCore;
        const bGrad = getCachedPinballGrad(ctx, `ball:${coreCol}|${edgeCol}`, () => {
          const g = ctx.createRadialGradient(-3, -3, 1.2, 0, 0, BALL_R);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.55, coreCol);
          g.addColorStop(1, edgeCol);
          return g;
        });
        ctx.save();
        try {
          ctx.translate(ball.x, ball.y);
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
          ctx.fill();
        } finally {
          ctx.restore();
        }

        // Crisp specular pixel glint
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(ball.x - 4), Math.round(ball.y - 4), 3, 3);
      }

      // 14. Spark, Pixel Star & Koi-Density Micro-Pixel Particles
      for (const pt of s.particles) {
        const alpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = pt.color;
          const rx = Math.round(pt.x);
          const ry = Math.round(pt.y);
          if (pt.kind === 'star') {
            ctx.fillRect(rx - 1, ry - pt.size, 2, pt.size * 2);
            ctx.fillRect(rx - pt.size, ry - 1, pt.size * 2, 2);
          } else {
            ctx.fillRect(rx - pt.size / 2, ry - pt.size / 2, pt.size, pt.size);
          }
        } finally {
          ctx.restore();
        }
      }
      renderKoiParticles(ctx, s.koiParticles, nowMs);

      // 15. Floating Score Popups
      for (const pop of s.popups) {
        const alpha = clamp(pop.life / pop.maxLife, 0, 1);
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          ctx.font = `900 ${Math.max(10, Math.round(12 * pop.scale))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          // Crisp pixel outline
          ctx.fillStyle = '#020617';
          ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
          ctx.fillText(pop.text, pop.x - 1, pop.y - 1);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
        } finally {
          ctx.restore();
        }
      }

      // 16. Top-center Event Banner (non-blocking, nudged clear of upper lane arch)
      if (s.bannerTimer > 0 && s.phase === 'playing') {
        const alpha = Math.min(1, s.bannerTimer * 1.4);
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          const bw = 272;
          const bh = 24;
          const bx = Math.round(PLAY_CENTER_X - bw / 2);
          const by = 72;
          ctx.fillStyle = 'rgba(9, 10, 28, 0.86)';
          ctx.fillRect(bx, by, bw, bh);
          const ox = bx - 1;
          const oy = by - 1;
          const ow = bw + 2;
          const oh = bh + 2;
          const bt = 2;
          ctx.fillStyle = s.bannerColor;
          ctx.fillRect(ox, oy, ow, bt);
          ctx.fillRect(ox, oy + oh - bt, ow, bt);
          ctx.fillRect(ox, oy + bt, bt, oh - bt * 2);
          ctx.fillRect(ox + ow - bt, oy + bt, bt, oh - bt * 2);

          ctx.fillStyle = s.bannerColor;
          ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(s.bannerText, PLAY_CENTER_X, by + bh / 2 + 0.5);
        } finally {
          ctx.restore();
        }
      }

      } finally {
        ctx.restore();
      }
    };

    pausedFrameDrawnRef.current = false;

    let disposed = false;
    let inTick = false;

    const isOccluded = () => isElementOccludedByBlockingDialog(modalRef.current);

    const stopRaf = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const renderNow = (nowMs: number): boolean => {
      const canvas = canvasRef.current;
      if (!canvas) return false;
      if (canvas.width <= 0 || canvas.height <= 0) return false;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      try {
        drawTable(ctx, nowMs);
        return true;
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('[FurryPinballModal] drawTable error:', err);
        }
        return false;
      }
    };

    const loop = (now: number) => {
      rafRef.current = null;
      if (disposed || (typeof document !== 'undefined' && document.hidden) || occludedRef.current) {
        return;
      }
      const s = stateRef.current;
      if (s.phase === 'paused') {
        lastTime = now;
        if (pausedFrameDrawnRef.current) {
          rafRef.current = null;
          return;
        }
        if (renderNow(now)) {
          pausedFrameDrawnRef.current = true;
          rafRef.current = null;
          return;
        }
        if (
          !disposed &&
          !(typeof document !== 'undefined' && document.hidden) &&
          !occludedRef.current &&
          rafRef.current === null
        ) {
          rafRef.current = requestAnimationFrame(loop);
        }
        return;
      }
      pausedFrameDrawnRef.current = false;

      inTick = true;
      try {
        const rawDt = (now - lastTime) / 1000;
        lastTime = now;
        const dt = Math.min(0.05, Math.max(0, rawDt));

        try {
          stepSimulation(dt);
        } catch (err) {
          if (import.meta.env.DEV) {
            console.error('[FurryPinballModal] stepSimulation error:', err);
          }
        }

        renderNow(now);

        if (s.phase === 'playing') {
          hudAccumulator += dt;
          if (hudAccumulator >= 0.08) {
            hudAccumulator = 0;
            syncHud();
          }
        } else {
          hudAccumulator = 0;
        }
      } finally {
        inTick = false;
      }

      if (
        !disposed &&
        !(typeof document !== 'undefined' && document.hidden) &&
        !occludedRef.current &&
        rafRef.current === null
      ) {
        rafRef.current = requestAnimationFrame(loop);
      }
    };

    const startLoop = () => {
      if (disposed || inTick || rafRef.current !== null) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (occludedRef.current) return;
      lastTime = performance.now();
      rafRef.current = requestAnimationFrame(loop);
    };

    wakeLoopRef.current = startLoop;
    stopLoopRef.current = stopRaf;

    const handleResize = () => {
      pausedFrameDrawnRef.current = false;
      renderNow(performance.now());
      startLoop();
    };
    window.addEventListener('resize', handleResize);

    let canvasResizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && canvasRef.current) {
      canvasResizeObserver = new ResizeObserver(() => {
        pausedFrameDrawnRef.current = false;
        renderNow(performance.now());
        startLoop();
      });
      canvasResizeObserver.observe(canvasRef.current);
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopRaf();
        return;
      }
      occludedRef.current = isOccluded();
      if (occludedRef.current) return;
      pausedFrameDrawnRef.current = false;
      lastTime = performance.now();
      renderNow(lastTime);
      startLoop();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Draw initial frame synchronously so the canvas is never blank on mount or while paused
    renderNow(performance.now());
    if (!document.hidden) {
      startLoop();
    }
    return () => {
      disposed = true;
      wakeLoopRef.current = null;
      stopLoopRef.current = null;
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvasResizeObserver?.disconnect();
      stopRaf();
    };
  }, [addScore, open, spawnBurst, spawnPopup, spawnRing, syncHud]);

  if (!open) return null;

  const activeTheme = PINBALL_THEMES[themeId];
  const targetsHitCount = hud.dropTargetsDown.filter(Boolean).length;
  const honorGrade = getPinballHonorGrade(hud.score);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="霓虹弹珠台"
      data-px-theme="arcade"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#0b0a16]/88 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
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
        tabIndex={-1}
        className="px-modal relative h-[min(94dvh,740px)] max-h-[96dvh] w-full max-w-[820px] bg-[#080718] text-slate-100 outline-none [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Top Bar: Title, 3 Theme Switchers, Coins & Actions */}
        <div
          className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-3 [@media(max-height:480px)]:py-1"
        >
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="pinball" size={22} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8" />
            <h2 className="truncate whitespace-nowrap text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              霓虹弹珠台
            </h2>
            <span className="px-badge hidden shrink-0 whitespace-nowrap !px-1.5 text-[10px] sm:inline-flex">
              TIER {hud.difficultyTier}
            </span>
          </div>

          {/* 3 Table Theme Selector Pills */}
          <div className="hidden shrink-0 items-center gap-0.5 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] p-0.5 sm:flex">
            {THEME_LIST.map((t) => {
              const selected = t.id === themeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setThemeId(t.id);
                    if (!muted) soundEngine.playClick();
                  }}
                  className={`inline-flex shrink-0 items-center whitespace-nowrap px-1.5 py-0.5 text-[11px] font-bold border transition cursor-pointer ${
                    selected
                      ? 'border-cyan-300 bg-[#2a1554] text-white'
                      : 'border-transparent text-slate-400 hover:bg-[var(--px-badge-bg)] hover:text-slate-200'
                  }`}
                  title={t.label}
                >
                  <PixelUiIcon name={t.icon} size={13} />
                  <span className="ml-1 hidden md:inline">{t.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Wallet + Controls */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="px-plate hidden shrink-0 whitespace-nowrap py-0.5 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={13} />
              <span>{walletCoins}</span>
            </div>
            <button
              type="button"
              onClick={togglePause}
              disabled={hud.phase === 'gameover'}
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
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                restartGame();
              }}
              className="px-btn px-btn-icon hidden shrink-0 sm:inline-flex"
              title="重开一局 (暂停/结算时 R 重开)"
              aria-label="重开一局"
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

        {/* Main Content: Side-by-Side Table Canvas + Compact Arcade Control Deck */}
        <div className="flex min-h-0 flex-1 flex-col items-stretch gap-2 overflow-y-auto p-2 sm:flex-row sm:items-stretch sm:justify-center sm:gap-2.5 sm:overflow-hidden [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)]:gap-1.5">
          {/* Left: 460×660 Neon Pinball Canvas Cabinet (Zero-Scroll Fit in Windowed & Fullscreen!) */}
          <div className="order-first flex min-h-0 flex-1 flex-col gap-1.5 max-sm:flex-none sm:order-none">
            {/* Compact Mobile 1-Line Live Telemetry Strip */}
            <div className="flex shrink-0 items-center justify-between gap-1.5 border-2 border-[var(--px-ink)] bg-[#100b26] px-2 py-1 text-[11px] font-bold sm:hidden">
              <span className="inline-flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-[10px] text-slate-400">得分</span>
                <span className="font-black text-white">{hud.score.toLocaleString()}</span>
              </span>
              <span className="px-badge !px-1.5 !py-0 font-mono text-[10px] text-cyan-200">
                ×{hud.multiplier}
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-cyan-200">
                <span className="text-[10px] text-slate-400">弹珠</span>
                <span className="font-black">
                  {hud.ballsLeft}/{INITIAL_BALLS}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-0.5 font-mono tabular-nums text-[10px] font-black ${
                  hud.ballSaveTimer > 0
                    ? hud.ballSaveTimer <= 2.2
                      ? 'text-rose-300'
                      : 'text-emerald-300'
                    : 'text-slate-500'
                }`}
              >
                <Shield className="h-3 w-3 shrink-0" />
                <span>
                  {hud.ballSaveTimer > 0
                    ? hud.ballSaveArmed
                      ? `${hud.ballSaveTimer.toFixed(1)}s`
                      : '待命'
                    : '关'}
                </span>
              </span>
            </div>

            <div className="px-arcade-stage w-full min-h-[240px] max-sm:!flex-none max-sm:h-[min(56dvh,455px)] sm:min-h-0 [@media(max-height:480px)_and_(max-width:639px)]:!h-[144px] [@media(max-height:480px)_and_(max-width:639px)]:min-h-[136px] [@media(max-height:480px)_and_(min-width:640px)]:min-h-[168px]">
            <div
              className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#050512] shadow-[inset_0_0_0_2px_var(--px-frame)]"
              style={{ '--px-aspect': String(CANVAS_W / CANVAS_H) } as React.CSSProperties}
            >
              <canvas
                ref={canvasRef}
                data-webgl2-ignore="true"
                width={CANVAS_W}
                height={CANVAS_H}
                style={{ imageRendering: 'pixelated' }}
                className="block h-full w-full select-none bg-[#050512]"
              />

              {/* Multiball Live Badge */}
              {hud.isMultiball && hud.phase === 'playing' && (
                <div className="pointer-events-none absolute left-2.5 top-2 flex items-center gap-1 border-2 border-amber-300 bg-[#2b1708] px-2.5 py-0.5 text-[10px] font-black text-amber-200">
                  <Sparkles className="h-3 w-3" />
                  <span>MULTIBALL ×{hud.activeBalls}</span>
                </div>
              )}

              {/* Paused Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 flex flex-col items-center overflow-y-auto bg-[#09061a]/90 px-4 py-3 text-center">
                  <div className="px-card my-auto w-full max-w-[300px] bg-[#0e0a24]/96 px-4 py-5 text-center">
                    <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#1a1342] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-cyan-200" />
                    </div>
                    <h3 className="text-lg font-black tracking-wide text-white">
                      游戏已暂停
                    </h3>
                    <p className="mt-1 hidden font-mono text-[10px] font-bold text-slate-300 md:block [@media(pointer:coarse)]:hidden">
                      [P / Space] 继续 · [R] 重开
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      得分 {hud.score.toLocaleString()} · 倍率 ×{hud.multiplier}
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
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P / Space]</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={restartGame}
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

              {/* Game Over Summary Overlay */}
              {hud.phase === 'gameover' && (
                <div
                  ref={gameOverOverlayRef}
                  tabIndex={-1}
                  className="absolute inset-0 flex flex-col items-center overflow-y-auto bg-[#09061a]/94 px-3.5 py-3 text-center outline-none"
                >
                  <div className="my-auto flex w-full flex-col items-center">
                  <div className="flex items-center justify-center gap-2">
                    {hud.isNewRecord ? (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#1c1018] bg-[#36200b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                        <PixelUiIcon name="trophy" size={24} />
                      </div>
                    ) : (
                      <PixelArcadeCartridgeIcon id="pinball" size={26} className="!h-10 !w-10 shrink-0" />
                    )}
                    <div className="text-left">
                      <h3 className="text-lg font-black leading-tight tracking-wide text-white">
                        弹珠台结算
                      </h3>
                      <p className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                        <PixelUiIcon name={activeTheme.icon} size={12} />
                        <span>{activeTheme.label}</span>
                      </p>
                    </div>
                  </div>

                  {/* Honor Grade Medal + New Record Badge */}
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                    <div
                      className={`inline-flex items-center gap-1.5 border-2 px-2 py-0.5 shadow-[inset_1px_1px_0_rgba(255,255,255,0.22),2px_2px_0_#070412] ${honorGrade.badgeClass}`}
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center border-2 font-mono text-xs font-black leading-none ${honorGrade.letterClass}`}
                      >
                        {honorGrade.grade}
                      </span>
                      <span className="text-[11px] font-black tracking-wide">
                        评级 {honorGrade.grade} · {honorGrade.title}
                      </span>
                    </div>
                    {hud.isNewRecord && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-2 py-0.5 text-[11px] font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>

                  <div className="px-card mt-2.5 w-full max-w-[270px] p-2.5">
                    <div className="text-[10px] font-bold text-slate-400">最终得分</div>
                    <div className="font-mono text-2xl font-black text-cyan-200">
                      {hud.score.toLocaleString()}
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5 border-t border-slate-800 pt-1.5 text-[10px]">
                      <div>
                        <div className="text-slate-400">最高倍率</div>
                        <div className="font-mono text-xs font-black text-amber-300">
                          ×{hud.maxMultiplier}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">多球狂潮</div>
                        <div className="font-mono text-xs font-black text-fuchsia-300">
                          {hud.multiballCount} 次
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">撞击弹菇</div>
                        <div className="font-mono text-xs font-black text-emerald-300">
                          {hud.bumperHits} 次
                        </div>
                      </div>
                    </div>
                  </div>

                  {hud.sessionCoinsAwarded > 0 && (
                    <div className="mt-2.5 inline-flex items-center gap-1.5 border-2 border-amber-400 bg-[#2b1908] px-3 py-1 text-xs font-black text-amber-200">
                      <PixelUiIcon name="honey" size={14} />
                      <span>获得 +{hud.sessionCoinsAwarded} 蜜罐币！</span>
                    </div>
                  )}
                  {(hud.creditFailed || hud.storageWarning) && (
                    <div
                      role="alert"
                      className="mt-2 border border-rose-400/70 bg-rose-950/75 px-3 py-1.5 text-[11px] font-bold text-rose-200"
                    >
                      × 存储空间不足，{hud.creditFailed ? '本局蜜罐币或最高纪录未能保存' : '本局最高纪录未能保存'}，请释放空间后重试。
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={restartGame}
                      className="px-btn px-btn-accent px-4 py-1.5 text-xs"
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
                      className="px-btn px-3.5 py-1.5 text-xs"
                    >
                      <span>返回游艺厅</span>
                    </button>
                  </div>
                  </div>
                </div>
              )}
            </div>
          </div>

            {/* Ergonomic Mobile Touch Flipper + Plunger/Nudge Bar directly below canvas */}
            {hud.phase !== 'gameover' && (
            <div className="flex shrink-0 flex-col gap-1 sm:hidden">
              {hud.waitingLaunch && hud.phase === 'playing' && (
                <div className="flex items-center gap-1.5 px-0.5">
                  <div className="px-bar h-1.5 flex-1">
                    <div
                      className="px-bar-fill bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-500 transition-[width] duration-75"
                      style={{ width: `${Math.round(hud.plungerCharge * 100)}%` }}
                    />
                  </div>
                  <span className="shrink-0 font-mono text-[10px] font-black tabular-nums text-amber-300">
                    {Math.round(hud.plungerCharge * 100)}%
                  </span>
                </div>
              )}
              <div className="grid grid-cols-[1fr_84px_1fr] gap-1.5">
                <button
                  type="button"
                  disabled={hud.phase !== 'playing'}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore capture failures on unsupported/synthetic pointers
                    }
                    ptrLeftFlipperRef.current.add(e.pointerId);
                    syncLeftFlipper();
                  }}
                  onPointerUp={(e) => {
                    ptrLeftFlipperRef.current.delete(e.pointerId);
                    syncLeftFlipper();
                  }}
                  onPointerCancel={(e) => {
                    ptrLeftFlipperRef.current.delete(e.pointerId);
                    syncLeftFlipper();
                  }}
                  onLostPointerCapture={(e) => {
                    ptrLeftFlipperRef.current.delete(e.pointerId);
                    syncLeftFlipper();
                  }}
                  className={`min-h-[48px] [@media(max-height:480px)]:min-h-[38px] touch-none select-none border-2 px-1 py-1.5 text-xs font-black transition cursor-pointer ${
                    hud.leftPressed
                      ? 'border-amber-300 bg-[#472d08] text-amber-100'
                      : 'border-cyan-400/75 bg-[#0e2a3a] text-cyan-100 active:brightness-115'
                  }`}
                >
                  ◄ 左挡板
                </button>

                {hud.waitingLaunch ? (
                  <button
                    type="button"
                    disabled={hud.phase !== 'playing'}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore capture failures on unsupported/synthetic pointers
                      }
                      pressPlungerSource({ kind: 'ptr', pointerId: e.pointerId });
                    }}
                    onPointerUp={(e) => releasePlungerSource({ kind: 'ptr', pointerId: e.pointerId })}
                    onPointerCancel={(e) => releasePlungerSource({ kind: 'ptr', pointerId: e.pointerId })}
                    onLostPointerCapture={(e) => releasePlungerSource({ kind: 'ptr', pointerId: e.pointerId })}
                    className="min-h-[48px] [@media(max-height:480px)]:min-h-[38px] touch-none select-none border-2 border-amber-300 bg-gradient-to-b from-amber-500 to-rose-500 px-1 py-1.5 text-[11px] font-black leading-tight text-white transition active:scale-[0.98] disabled:opacity-45"
                  >
                    蓄力发射
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={hud.phase !== 'playing' || hud.nudgeCooldown > 0}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={triggerNudge}
                    className={`flex min-h-[48px] [@media(max-height:480px)]:min-h-[38px] touch-none select-none flex-col items-center justify-center border-2 px-1 py-1 text-[11px] font-black leading-tight transition ${
                      hud.nudgeCooldown <= 0 && hud.phase === 'playing'
                        ? 'border-sky-400/75 bg-[#0e263b] text-sky-200 active:brightness-115'
                        : 'cursor-not-allowed border-[var(--px-ink)] bg-[#110c24] text-slate-500'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span className="mt-0.5 tabular-nums">
                      {hud.nudgeCooldown > 0 ? `${hud.nudgeCooldown.toFixed(1)}s` : '轻推救球'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={hud.phase !== 'playing'}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore capture failures on unsupported/synthetic pointers
                    }
                    ptrRightFlipperRef.current.add(e.pointerId);
                    syncRightFlipper();
                  }}
                  onPointerUp={(e) => {
                    ptrRightFlipperRef.current.delete(e.pointerId);
                    syncRightFlipper();
                  }}
                  onPointerCancel={(e) => {
                    ptrRightFlipperRef.current.delete(e.pointerId);
                    syncRightFlipper();
                  }}
                  onLostPointerCapture={(e) => {
                    ptrRightFlipperRef.current.delete(e.pointerId);
                    syncRightFlipper();
                  }}
                  className={`min-h-[48px] [@media(max-height:480px)]:min-h-[38px] touch-none select-none border-2 px-1 py-1.5 text-xs font-black transition cursor-pointer ${
                    hud.rightPressed
                      ? 'border-amber-300 bg-[#472d08] text-amber-100'
                      : 'border-fuchsia-400/75 bg-[#2d123d] text-fuchsia-100 active:brightness-115'
                  }`}
                >
                  右挡板 ►
                </button>
              </div>
            </div>
            )}
          </div>

          {/* Right: Compact Telemetry HUD & Interactive Tactile Controls (Zero-Scroll at 1280×610) */}
          <div className="flex w-full shrink-0 flex-col justify-between gap-1.5 max-sm:max-h-none max-sm:overflow-visible sm:w-[290px] sm:min-h-0 sm:overflow-y-auto">
            {/* Scoreboard Card */}
            <div className="px-card p-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-slate-400">实时得分</span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Trophy className="h-3 w-3" />
                  最高 {hud.bestScore.toLocaleString()}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between">
                <span className="font-mono text-lg font-black leading-tight tracking-tight text-white">
                  {hud.score.toLocaleString()}
                </span>
                <span className="px-badge font-mono text-xs text-cyan-200">
                  ×{hud.multiplier}
                </span>
              </div>

              <div className="mt-1 grid grid-cols-2 gap-1 border-t border-slate-800 pt-1">
                <div className="border-2 border-[var(--px-ink)] bg-[#0f0b24] px-1.5 py-0.5">
                  <div className="text-[10px] leading-tight text-slate-400">剩余弹珠</div>
                  <div className="mt-0.5 flex items-center gap-1">
                    {Array.from({ length: INITIAL_BALLS }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 w-2.5 rounded-full px-keep-circle border ${
                          idx < hud.ballsLeft
                            ? 'border-cyan-200 bg-cyan-400'
                            : 'border-[var(--px-card-border)] bg-[var(--px-badge-bg)]'
                        }`}
                      />
                    ))}
                    <span className="ml-auto font-mono tabular-nums text-xs font-black text-slate-200">
                      {hud.ballsLeft}/{INITIAL_BALLS}
                    </span>
                  </div>
                </div>
                <div className="border-2 border-[var(--px-ink)] bg-[#0f0b24] px-1.5 py-0.5">
                  <div className="text-[10px] leading-tight text-slate-400">球台状态</div>
                  <div className="mt-0.5 truncate text-[11px] font-black text-amber-300">
                    {hud.isMultiball ? (
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="star" size={11} />
                        <span>{hud.activeBalls}球狂潮!</span>
                      </span>
                    ) : (
                      `TIER ${hud.difficultyTier} · ${hud.difficultyTier >= 2 ? '金环开' : '热身'}`
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Missions Card: F·U·R Rollovers + 4 Star Targets + Shield + Folded Bumper Legend */}
            <div className="px-card p-1.5">
              {/* F·U·R Rollover Row */}
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <PixelUiIcon name="sparkle" size={11} />
                  <span>顶道 F·U·R 倍率</span>
                </span>
                <span className="text-[10px] text-cyan-300">全亮 +500 · 升倍率</span>
              </div>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {(['F', 'U', 'R'] as const).map((letter, idx) => {
                  const lit = hud.rolloversLit[idx];
                  return (
                    <div
                      key={letter}
                      className={`border-2 py-0.5 text-center font-mono text-xs font-black leading-none transition ${
                        lit
                          ? 'border-amber-300 bg-[#3a2609] text-amber-200'
                          : 'border-[var(--px-ink)] bg-[#0e0a20] text-slate-500'
                      }`}
                    >
                      {letter}
                    </div>
                  );
                })}
              </div>

              {/* 4 Neon Star Drop Targets */}
              <div className="mt-1 flex items-center justify-between text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <PixelUiIcon name="star" size={11} />
                  <span>星光坠靶 ({targetsHitCount}/4)</span>
                </span>
                <span className="text-[10px] text-amber-300">全破开启3球多球!</span>
              </div>
              <div className="mt-1 grid grid-cols-4 gap-1">
                {hud.dropTargetsDown.map((down, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-center border-2 py-0.5 text-center text-xs font-black transition ${
                      down
                        ? 'border-amber-300 bg-[#3a2609] text-amber-200'
                        : 'border-[var(--px-ink)] bg-[#0e0a20] text-slate-500'
                    }`}
                  >
                    <PixelUiIcon
                      name="star"
                      size={11}
                      className={down ? '' : 'opacity-25 grayscale'}
                    />
                  </div>
                ))}
              </div>

              {/* Ball-Save Shield Status */}
              <div className="mt-1 flex items-center justify-between border-2 border-[var(--px-ink)] bg-[#0e0a20] px-2 py-0.5 text-[11px]">
                <span className="inline-flex items-center gap-1 font-bold text-cyan-200">
                  <Shield className="h-3 w-3" />
                  落洞保护盾
                </span>
                <span
                  className={`font-mono tabular-nums font-black ${
                    hud.ballSaveTimer > 0
                      ? hud.ballSaveTimer <= 2.2
                        ? 'text-rose-300'
                        : 'text-emerald-300'
                      : 'text-slate-500'
                  }`}
                >
                  {hud.ballSaveTimer > 0
                    ? hud.ballSaveArmed
                      ? `${hud.ballSaveTimer.toFixed(1)}s`
                      : '8.0s 待命'
                    : '已关闭'}
                </span>
              </div>

              {/* Folded Bumper Legend Footer */}
              <div className="mt-1 flex items-center justify-between border-t border-slate-800/90 pt-1 text-[10px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-2 border border-[#1a0f08] bg-orange-400" />
                  <span>狐狸 +100</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-2 border border-[#1a0f08] bg-pink-400" />
                  <span>猫咪 +100</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-2 border border-[#1a0f08] bg-amber-300" />
                  <span>柯基 +150</span>
                </span>
              </div>
            </div>

            {/* Interactive Controls Deck (Mouse / Touch + Live Keyboard Mirror) */}
            <div className="px-card hidden p-1.5 sm:block [@media(max-height:500px)]:order-first [@media(max-height:500px)]:p-1">
              {/* Spring Plunger Launch Control + Tension Bar */}
              <div className="mb-1 [@media(max-height:500px)]:mb-0.5">
                <div className="mb-0.5 flex items-center justify-between text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <PixelUiIcon name="firework" size={11} />
                    <span>弹簧蓄力发射器</span>
                  </span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {Math.round(hud.plungerCharge * 100)}%
                  </span>
                </div>
                <div className="px-bar mb-1 h-1.5">
                  <div
                    className="px-bar-fill bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-500 transition-[width] duration-75"
                    style={{ width: `${Math.round(hud.plungerCharge * 100)}%` }}
                  />
                </div>
                <button
                  type="button"
                  disabled={hud.phase !== 'playing' || !hud.waitingLaunch}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore capture failures on unsupported/synthetic pointers
                    }
                    pressPlungerSource({ kind: 'ptr', pointerId: e.pointerId });
                  }}
                  onPointerUp={(e) => releasePlungerSource({ kind: 'ptr', pointerId: e.pointerId })}
                  onPointerCancel={(e) => releasePlungerSource({ kind: 'ptr', pointerId: e.pointerId })}
                  onLostPointerCapture={(e) => releasePlungerSource({ kind: 'ptr', pointerId: e.pointerId })}
                  className={`min-h-[40px] [@media(max-height:500px)]:min-h-[34px] [@media(max-height:500px)]:py-1 w-full touch-none select-none border-2 px-2.5 py-1.5 text-xs font-black transition active:scale-[0.98] ${
                    hud.waitingLaunch && hud.phase === 'playing'
                      ? 'border-amber-300 bg-gradient-to-r from-amber-500 to-rose-500 text-white hover:brightness-110 cursor-pointer'
                      : 'cursor-not-allowed border-[var(--px-card-border)] bg-[var(--px-badge-bg)] text-slate-500'
                  }`}
                >
                  {hud.waitingLaunch ? (
                    <>
                      按住蓄力 · 松开发射
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (Space)</span>
                    </>
                  ) : (
                    '弹珠运行中 · 准备接球!'
                  )}
                </button>
              </div>

              {/* Dual Flipper Buttons */}
              <div className="grid grid-cols-2 gap-1.5 [@media(max-height:500px)]:gap-1">
                <button
                  type="button"
                  disabled={hud.phase !== 'playing'}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore capture failures on unsupported/synthetic pointers
                    }
                    ptrLeftFlipperRef.current.add(e.pointerId);
                    syncLeftFlipper();
                  }}
                  onPointerUp={(e) => {
                    ptrLeftFlipperRef.current.delete(e.pointerId);
                    syncLeftFlipper();
                  }}
                  onPointerCancel={(e) => {
                    ptrLeftFlipperRef.current.delete(e.pointerId);
                    syncLeftFlipper();
                  }}
                  onLostPointerCapture={(e) => {
                    ptrLeftFlipperRef.current.delete(e.pointerId);
                    syncLeftFlipper();
                  }}
                  className={`min-h-[40px] [@media(max-height:500px)]:min-h-[36px] [@media(max-height:500px)]:py-1 touch-none select-none border-2 py-1.5 text-xs font-black transition cursor-pointer ${
                    hud.leftPressed
                      ? 'border-amber-300 bg-[#472d08] text-amber-100'
                      : 'border-cyan-400/75 bg-[#0e2a3a] text-cyan-100 hover:brightness-115'
                  }`}
                >
                  ◄ 左挡板
                  <div className="hidden font-mono text-[10px] font-bold opacity-75 md:block [@media(pointer:coarse)]:hidden">
                    A · Z · ←
                  </div>
                </button>

                <button
                  type="button"
                  disabled={hud.phase !== 'playing'}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore capture failures on unsupported/synthetic pointers
                    }
                    ptrRightFlipperRef.current.add(e.pointerId);
                    syncRightFlipper();
                  }}
                  onPointerUp={(e) => {
                    ptrRightFlipperRef.current.delete(e.pointerId);
                    syncRightFlipper();
                  }}
                  onPointerCancel={(e) => {
                    ptrRightFlipperRef.current.delete(e.pointerId);
                    syncRightFlipper();
                  }}
                  onLostPointerCapture={(e) => {
                    ptrRightFlipperRef.current.delete(e.pointerId);
                    syncRightFlipper();
                  }}
                  className={`min-h-[40px] [@media(max-height:500px)]:min-h-[36px] [@media(max-height:500px)]:py-1 touch-none select-none border-2 py-1.5 text-xs font-black transition cursor-pointer ${
                    hud.rightPressed
                      ? 'border-amber-300 bg-[#472d08] text-amber-100'
                      : 'border-fuchsia-400/75 bg-[#2d123d] text-fuchsia-100 hover:brightness-115'
                  }`}
                >
                  右挡板 ►
                  <div className="hidden font-mono text-[10px] font-bold opacity-75 md:block [@media(pointer:coarse)]:hidden">
                    D · / · →
                  </div>
                </button>
              </div>

              {/* Table Nudge Button */}
              <button
                type="button"
                disabled={hud.phase !== 'playing' || hud.nudgeCooldown > 0 || hud.waitingLaunch}
                onContextMenu={(e) => e.preventDefault()}
                onClick={triggerNudge}
                className={`mt-1 flex min-h-[40px] [@media(max-height:500px)]:min-h-[32px] [@media(max-height:500px)]:py-0.5 w-full touch-none select-none items-center justify-center gap-1.5 border-2 px-2.5 py-1 text-[11px] font-bold transition ${
                  hud.nudgeCooldown <= 0 && !hud.waitingLaunch && hud.phase === 'playing'
                    ? 'border-sky-400/75 bg-[#0e263b] text-sky-200 hover:brightness-115 cursor-pointer'
                    : 'cursor-not-allowed border-[var(--px-ink)] bg-[#110c24] text-slate-500'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span className={hud.nudgeCooldown > 0 ? 'font-mono tabular-nums' : 'tabular-nums'}>
                  {hud.nudgeCooldown > 0 ? (
                    `轻推冷却中 (${hud.nudgeCooldown.toFixed(1)}s)`
                  ) : (
                    <>
                      轻推台面救球
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (W / ↑)</span>
                    </>
                  )}
                </span>
              </button>

              {/* Accurate Shortcut Footer Hint */}
              <div className="mt-1 hidden text-center font-mono text-[10px] text-slate-400 md:block [@media(pointer:coarse)]:hidden">
                P 暂停 · 暂停/结算时 R 重开
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
