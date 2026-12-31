import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Flashlight,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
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
import { PixelUiIcon } from './PixelUiIcons';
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

// ---------------------------------------------------------------------------
// Constants & Stage Definitions (5-Stage Progressive Difficulty Curve)
// ---------------------------------------------------------------------------

const CANVAS_W = 840;
const CANVAS_H = 560;
const COLS = 21;
const ROWS = 15;
const TILE = 36; // 21 * 36 = 756, 15 * 36 = 540 -> cleanly centered inside 840x560
const MAZE_W = COLS * TILE;
const MAZE_H = ROWS * TILE;
const OFFSET_X = Math.floor((CANVAS_W - MAZE_W) / 2); // 42
const OFFSET_Y = Math.floor((CANVAS_H - MAZE_H) / 2); // 10

const BEST_SCORE_KEY = 'dongdong_spooky_pacman_best_v1';

const PLAYER_BASE_SPEED = 2.48; // px per 60fps frame
const POWER_DURATION = 7.0; // seconds of golden radiance & frightened ghosts
const INVULN_DURATION = 2.2; // seconds after losing a life
const CONE_RAYS = 128; // real-time flashlight cone rays
const LANTERN_RAYS = 64; // real-time 360° personal lantern rays (total = 192 rays/frame!)

type Dir = 'up' | 'down' | 'left' | 'right';
type GamePhase = 'ready' | 'playing' | 'paused' | 'stageClear' | 'gameover';
type GhostPersonality = 'chaser' | 'ambusher' | 'patrol' | 'stalker';
type GhostState = 'house' | 'active' | 'frightened' | 'eaten';

interface StageConfig {
  stage: number;
  name: string;
  subtitle: string;
  beamDeg: number;
  beamRange: number;
  lanternRange: number;
  ghostCount: number;
  ghostSpeed: number;
  warpOpen: boolean;
  flickerEnabled: boolean;
  clearBonusCoins: number;
  wallTint: string;
  wallHighlight: string;
  floorTint: string;
  ambientDarkness: number;
}

function getStageConfig(stage: number): StageConfig {
  if (stage <= 1) {
    return {
      stage: 1,
      name: '微光走廊',
      subtitle: '宽阔手电 · 2 只慢速巡逻影鬼',
      beamDeg: 135,
      beamRange: 345,
      lanternRange: 122,
      ghostCount: 2,
      ghostSpeed: 1.55,
      warpOpen: false,
      flickerEnabled: false,
      clearBonusCoins: 25,
      wallTint: '#252946',
      wallHighlight: '#465082',
      floorTint: '#111424',
      ambientDarkness: 0.91,
    };
  }
  if (stage === 2) {
    return {
      stage: 2,
      name: '迷雾回廊',
      subtitle: '追猎 / 伏击 / 巡逻 · 三重幽影夹击',
      beamDeg: 118,
      beamRange: 318,
      lanternRange: 112,
      ghostCount: 3,
      ghostSpeed: 1.75,
      warpOpen: false,
      flickerEnabled: false,
      clearBonusCoins: 40,
      wallTint: '#233144',
      wallHighlight: '#3f5f82',
      floorTint: '#0e1623',
      ambientDarkness: 0.93,
    };
  }
  if (stage === 3) {
    return {
      stage: 3,
      name: '午夜迷宫',
      subtitle: '4 只影鬼出动 · 两侧时空隧道已开启',
      beamDeg: 104,
      beamRange: 296,
      lanternRange: 104,
      ghostCount: 4,
      ghostSpeed: 1.95,
      warpOpen: true,
      flickerEnabled: false,
      clearBonusCoins: 60,
      wallTint: '#2b2048',
      wallHighlight: '#594291',
      floorTint: '#120d22',
      ambientDarkness: 0.94,
    };
  }
  if (stage === 4) {
    return {
      stage: 4,
      name: '猩红地窖',
      subtitle: '手电偶发电压闪烁 · 高速追击警报',
      beamDeg: 92,
      beamRange: 278,
      lanternRange: 96,
      ghostCount: 4,
      ghostSpeed: 2.15,
      warpOpen: true,
      flickerEnabled: true,
      clearBonusCoins: 85,
      wallTint: '#3d1c2e',
      wallHighlight: '#7c3453',
      floorTint: '#170a12',
      ambientDarkness: 0.95,
    };
  }
  const extra = Math.min(stage - 5, 5);
  return {
    stage,
    name: stage === 5 ? '无尽暗影深渊' : `暗影深渊 · 第 ${stage} 层`,
    subtitle: '聚光灯恐怖挑战 · 无尽高分与丰厚蜜罐币',
    beamDeg: 84,
    beamRange: Math.max(248, 266 - extra * 3),
    lanternRange: 90,
    ghostCount: 4,
    ghostSpeed: Math.min(2.38, 2.24 + extra * 0.03),
    warpOpen: true,
    flickerEnabled: true,
    clearBonusCoins: 110,
    wallTint: '#2e1639',
    wallHighlight: '#6b2f87',
    floorTint: '#0d0716',
    ambientDarkness: 0.96,
  };
}

// Handcrafted 21x15 symmetric zero-dead-end mazes
// # = wall, . = pellet, o = power orb, G = ghost house, = = ghost gate, P = player spawn, T = warp tunnel
const MAZE_LAYOUT_A: readonly string[] = [
  '#####################',
  '#o...#.........#...o#',
  '#.##.#.#######.#.##.#',
  '#...................#',
  '#.##.#.#######.#.##.#',
  '#....#.........#....#',
  '#.####.###=###.####.#',
  'T......#GGGGG#......T',
  '#.####.#######.####.#',
  '#....#.........#....#',
  '#.##.###.###.###.##.#',
  '#.........P.........#',
  '#.##.#.#######.#.##.#',
  '#o...#.........#...o#',
  '#####################',
];

const MAZE_LAYOUT_B: readonly string[] = [
  '#####################',
  '#o........#........o#',
  '#.###.###.#.###.###.#',
  '#.....#.......#.....#',
  '#.#.#.#.#####.#.#.#.#',
  '#.#.#...........#.#.#',
  '#.#.##.###=###.##.#.#',
  'T......#GGGGG#......T',
  '#.####.#######.####.#',
  '#......#.....#......#',
  '#.####.#.###.#.####.#',
  '#.........P.........#',
  '#.##.###.###.###.##.#',
  '#o.................o#',
  '#####################',
];

const DIR_VEC: Record<Dir, { dx: number; dy: number; angle: number }> = {
  right: { dx: 1, dy: 0, angle: 0 },
  down: { dx: 0, dy: 1, angle: Math.PI / 2 },
  left: { dx: -1, dy: 0, angle: Math.PI },
  up: { dx: 0, dy: -1, angle: -Math.PI / 2 },
};

const OPPOSITE_DIR: Record<Dir, Dir> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const ALL_DIRS: readonly Dir[] = ['up', 'left', 'down', 'right'];

const GHOST_HOUSE_COL = 10;
const GHOST_HOUSE_ROW = 7;

// Precompute exact 21x15 BFS shortest-path distance grids to ghost house (10, 7) via gate (10, 6)
// for each maze layout (A/B) and warp state so eaten ghost eyes NEVER loop on MAZE_LAYOUT_B!
function buildBfsDistGridForLayout(layout: readonly string[], warpOpen: boolean): Int16Array {
  const dist = new Int16Array(COLS * ROWS);
  dist.fill(-1);

  const isPassable = (c: number, r: number): boolean => {
    const ch = layout[r]?.[c];
    if (!ch || ch === '#') return false;
    if (ch === 'T') return warpOpen;
    return true;
  };

  const houseIdx = GHOST_HOUSE_ROW * COLS + GHOST_HOUSE_COL;
  dist[houseIdx] = 0;

  const queue: number[] = [houseIdx];
  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const r = Math.floor(idx / COLS);
    const c = idx % COLS;
    const nextDist = dist[idx] + 1;

    for (const d of ALL_DIRS) {
      const dv = DIR_VEC[d];
      let nc = c + dv.dx;
      const nr = r + dv.dy;
      if (nr < 0 || nr >= ROWS) continue;
      if (nc < 0 || nc >= COLS) {
        if (warpOpen && nr === 7) {
          nc = nc < 0 ? COLS - 1 : 0;
        } else {
          continue;
        }
      }
      const nIdx = nr * COLS + nc;
      if (dist[nIdx] !== -1) continue;
      if (isPassable(nc, nr)) {
        dist[nIdx] = nextDist;
        queue.push(nIdx);
      }
    }
  }
  return dist;
}

const PRECOMPUTED_EATEN_BFS: Readonly<Record<string, Int16Array>> = {
  A_0: buildBfsDistGridForLayout(MAZE_LAYOUT_A, false),
  A_1: buildBfsDistGridForLayout(MAZE_LAYOUT_A, true),
  B_0: buildBfsDistGridForLayout(MAZE_LAYOUT_B, false),
  B_1: buildBfsDistGridForLayout(MAZE_LAYOUT_B, true),
};

// ---------------------------------------------------------------------------
// Procedural Spooky-Arcade Web Audio Synth
// ---------------------------------------------------------------------------

class SpookyAudioSynth {
  private static readonly MAX_VOICES = 14;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private chompToggle = false;
  private _muted = false;
  private activeVoices = 0;
  private readonly voiceTimers = new Set<number>();
  private lastSoundAt = new Map<string, number>();
  private sfxVolumeCleanup: (() => void) | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private suspendedByVisibility = false;

  private canPlaySound(key: string, cooldownMs = 30): boolean {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastSoundAt.get(key) ?? -Infinity;
    if (nowMs - prev < cooldownMs) return false;
    this.lastSoundAt.set(key, nowMs);
    return true;
  }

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

  private ensure(): AudioContext | null {
    if (this._muted || typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.suspendedByVisibility = false;
      this.activeVoices = 0;
    }
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      let ctx: AudioContext | null = null;
      try {
        ctx = new Ctx();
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

  private beep(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ) {
    if (this._muted) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const master = soundEngine.getEffectiveSfxVolume();
    if (master <= 0.001) return;
    if (this.activeVoices >= SpookyAudioSynth.MAX_VOICES) return;
    const ctx = this.ensure();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    if (!Number.isFinite(freqStart) || freqStart <= 0) return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    if (!Number.isFinite(volume) || volume <= 0) return;
    const safeFreqStart = Math.max(30, freqStart);
    const safeFreqEnd = Number.isFinite(freqEnd) ? Math.max(30, freqEnd) : safeFreqStart;
    const safeDuration = Math.max(0.01, duration);
    const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 0;
    try {
      const now = ctx.currentTime + safeDelay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(safeFreqStart, now);
      if (safeFreqEnd !== safeFreqStart) {
        osc.frequency.exponentialRampToValueAtTime(safeFreqEnd, now + safeDuration);
      }
      const scaledVol = Math.max(0.0002, Math.min(1, volume));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(scaledVol, now + Math.min(0.01, safeDuration * 0.5));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDuration);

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

  public playChomp() {
    if (!this.canPlaySound('chomp', 30)) return;
    this.chompToggle = !this.chompToggle;
    if (this.chompToggle) {
      this.beep(310, 490, 0.055, 'triangle', 0.045);
    } else {
      this.beep(420, 260, 0.055, 'triangle', 0.042);
    }
  }

  public playPowerOrb() {
    if (!this.canPlaySound('powerOrb', 30)) return;
    this.beep(330, 660, 0.14, 'triangle', 0.075, 0);
    this.beep(494, 988, 0.16, 'sine', 0.075, 0.07);
    this.beep(659, 1318, 0.24, 'triangle', 0.07, 0.15);
  }

  public playGhostEat(comboIndex: number) {
    if (!this.canPlaySound('ghostEat', 30)) return;
    const mult = 1 + Math.min(comboIndex, 4) * 0.22;
    this.beep(280 * mult, 860 * mult, 0.12, 'sawtooth', 0.06, 0);
    this.beep(520 * mult, 1180 * mult, 0.15, 'square', 0.045, 0.06);
  }

  public playHurt() {
    if (!this.canPlaySound('hurt', 30)) return;
    this.beep(320, 95, 0.22, 'sawtooth', 0.08, 0);
    this.beep(190, 65, 0.3, 'square', 0.065, 0.14);
  }

  public playFlicker() {
    if (!this.canPlaySound('flicker', 30)) return;
    this.beep(125, 80, 0.04, 'sawtooth', 0.025, 0);
    this.beep(160, 95, 0.035, 'square', 0.02, 0.06);
  }

  public playWarp() {
    if (!this.canPlaySound('warp', 30)) return;
    this.beep(260, 740, 0.12, 'sine', 0.05, 0);
    this.beep(740, 380, 0.1, 'triangle', 0.04, 0.08);
  }

  public playStageClear() {
    if (!this.canPlaySound('stageClear', 30)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.beep(n, n * 1.01, idx === notes.length - 1 ? 0.34 : 0.12, 'triangle', 0.065, idx * 0.09);
    });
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
    this.lastSoundAt.clear();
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
// Entity & Particle Types
// ---------------------------------------------------------------------------

interface PlayerEntity {
  x: number;
  y: number;
  dir: Dir;
  nextDir: Dir;
  facingAngle: number;
  aimAngle: number;
  moving: boolean;
  chompPhase: number;
  invulnTimer: number;
  trailTimer: number;
}

interface GhostEntity {
  id: number;
  name: string;
  personality: GhostPersonality;
  color: string;
  eyeGlow: string;
  x: number;
  y: number;
  dir: Dir;
  state: GhostState;
  releaseTimer: number;
  homeCol: number;
  homeRow: number;
  scatterCol: number;
  scatterRow: number;
  bobPhase: number;
  lastTurnCol: number;
  lastTurnRow: number;
  eatenPowerEpoch: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

interface RayPoint {
  x: number;
  y: number;
}

interface GameWorld {
  stage: number;
  config: StageConfig;
  phase: GamePhase;
  score: number;
  bestScore: number;
  previousBest: number;
  bestRecordPersisted: boolean;
  bestRecordSaveFailed: boolean;
  lives: number;
  pelletsLeft: number;
  totalPellets: number;
  ghostsEatenTotal: number;
  coinsEarnedRun: number;
  lastStageReward: number;
  lastStageRewardFailed: boolean;
  // Grid buffers (0=walkable, 1=wall, 2=gate, 3=ghostHouse)
  wallGrid: Uint8Array;
  // Precomputed 21x15 BFS distance grid to ghost house gate (10, 6) -> (10, 7)
  eatenBfsDist: Int16Array;
  // Items (0=none, 1=pellet, 2=powerOrb)
  itemGrid: Uint8Array;
  // Active uncollected Power Orb coordinates (avoids per-frame ROWS*COLS scan)
  powerOrbs: Array<{ col: number; row: number }>;
  endedAtPerfMs: number;
  player: PlayerEntity;
  ghosts: GhostEntity[];
  powerTimer: number;
  powerEpoch: number;
  powerShockwave: number; // 0..1 expanding ring animation
  ghostCombo: number;
  scatterCycleTimer: number;
  shakeTimer: number;
  shakeIntensity: number;
  hurtFlash: number;
  flickerCooldown: number;
  flickerTimer: number;
  flickerLevel: number;
  elapsed: number;
  particles: Particle[];
  koiParticles: KoiParticle[];
  bonusFruit: {
    active: boolean;
    spawned: boolean;
    x: number;
    y: number;
    timer: number;
  };
  popups: FloatingPopup[];
  dustMotes: DustMote[];
  // Pre-allocated ray polygon buffers to avoid GC churn at 60fps
  conePoly: RayPoint[];
  lanternPoly: RayPoint[];
}

interface HudSnapshot {
  phase: GamePhase;
  stage: number;
  stageName: string;
  stageSubtitle: string;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  bestRecordSaveFailed: boolean;
  lives: number;
  pelletsLeft: number;
  totalPellets: number;
  beamDeg: number;
  powerTimer: number;
  ghostsEatenTotal: number;
  coinsEarnedRun: number;
  lastStageReward: number;
  lastStageRewardFailed: boolean;
  warpOpen: boolean;
  flickerEnabled: boolean;
}

// ---------------------------------------------------------------------------
// 2D Ray-Casting Engine (Exact Grid DDA — Razor-Sharp Cast Shadows)
// ---------------------------------------------------------------------------

function castRayDDA(
  ox: number,
  oy: number,
  angle: number,
  maxDist: number,
  wallGrid: Uint8Array,
  out: RayPoint
): void {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);

  // Clamp origin strictly inside the maze grid so crossing the Stage 3+ warp
  // tunnel (where player x briefly exits [0, MAZE_W)) never collapses all 192 rays.
  const rayOx = Math.max(1, Math.min(MAZE_W - 1, ox));
  const rayOy = Math.max(1, Math.min(MAZE_H - 1, oy));

  let mapX = Math.floor(rayOx / TILE);
  let mapY = Math.floor(rayOy / TILE);

  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;

  const tDeltaX = absDx < 1e-7 ? 1e9 : TILE / absDx;
  const tDeltaY = absDy < 1e-7 ? 1e9 : TILE / absDy;

  let tMaxX =
    absDx < 1e-7
      ? 1e9
      : (dx >= 0 ? (mapX + 1) * TILE - rayOx : rayOx - mapX * TILE) / absDx;
  let tMaxY =
    absDy < 1e-7
      ? 1e9
      : (dy >= 0 ? (mapY + 1) * TILE - rayOy : rayOy - mapY * TILE) / absDy;

  let dist = 0;
  for (let i = 0; i < 44; i++) {
    if (tMaxX < tMaxY) {
      dist = tMaxX;
      tMaxX += tDeltaX;
      mapX += stepX;
    } else {
      dist = tMaxY;
      tMaxY += tDeltaY;
      mapY += stepY;
    }

    if (dist >= maxDist) {
      out.x = rayOx + dx * maxDist;
      out.y = rayOy + dy * maxDist;
      return;
    }

    if (mapX < 0 || mapX >= COLS || mapY < 0 || mapY >= ROWS) {
      out.x = rayOx + dx * dist;
      out.y = rayOy + dy * dist;
      return;
    }

    if (wallGrid[mapY * COLS + mapX] === 1) {
      // Reveal 7px of the struck brick face so illuminated stone walls pop while keeping cast shadows razor-sharp
      const reveal = Math.min(7, maxDist - dist);
      const finalDist = dist + reveal;
      out.x = rayOx + dx * finalDist;
      out.y = rayOy + dy * finalDist;
      return;
    }
  }

  out.x = rayOx + dx * maxDist;
  out.y = rayOy + dy * maxDist;
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// ---------------------------------------------------------------------------
// World Construction Helpers
// ---------------------------------------------------------------------------

interface ArcadeHonorGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  badgeClass: string;
  letterClass: string;
}

function getPacManHonorGrade(score: number): ArcadeHonorGrade {
  if (score >= 6000) {
    return {
      grade: 'S',
      title: '幽影猎手',
      badgeClass: 'border-amber-300 bg-[#3a2408] text-amber-200',
      letterClass: 'border-amber-200 bg-amber-400 text-[#1c1004]',
    };
  }
  if (score >= 3200) {
    return {
      grade: 'A',
      title: '星光斥候',
      badgeClass: 'border-cyan-300 bg-[#0b2638] text-cyan-200',
      letterClass: 'border-cyan-200 bg-cyan-400 text-[#051824]',
    };
  }
  if (score >= 1500) {
    return {
      grade: 'B',
      title: '夜行探险',
      badgeClass: 'border-emerald-400 bg-[#0a2b20] text-emerald-200',
      letterClass: 'border-emerald-200 bg-emerald-400 text-[#041a12]',
    };
  }
  return {
    grade: 'C',
    title: '微光见习',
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

function loadBestScore(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(BEST_SCORE_KEY);
    const num = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(score)));
    return true;
  } catch {
    // Ignore storage errors
    return false;
  }
}

function syncWorldBestScore(w: GameWorld): void {
  const storedBest = loadBestScore();
  const nextBest = Math.max(storedBest, w.score);
  if (w.score > storedBest) {
    if (saveBestScore(nextBest)) {
      w.bestScore = nextBest;
      w.bestRecordPersisted = true;
      w.bestRecordSaveFailed = false;
    } else {
      w.bestScore = storedBest;
      w.bestRecordPersisted = false;
      w.bestRecordSaveFailed = true;
    }
  } else {
    w.bestScore = nextBest;
  }
}

function createGhostsForStage(stage: number, config: StageConfig): GhostEntity[] {
  const presets: Array<{
    name: string;
    personality: GhostPersonality;
    color: string;
    eyeGlow: string;
    homeCol: number;
    scatterCol: number;
    scatterRow: number;
    releaseDelay: number;
  }> = [
    {
      name: '猩红追猎者',
      personality: 'chaser',
      color: '#ef4444',
      eyeGlow: '#ff4d6d',
      homeCol: 10,
      scatterCol: 19,
      scatterRow: 1,
      releaseDelay: 0.4,
    },
    {
      name: '幽蓝巡逻者',
      personality: 'patrol',
      color: '#06b6d4',
      eyeGlow: '#38bdf8',
      homeCol: 9,
      scatterCol: 1,
      scatterRow: 1,
      releaseDelay: stage === 1 ? 2.6 : 1.6,
    },
    {
      name: '绯粉伏击者',
      personality: 'ambusher',
      color: '#ec4899',
      eyeGlow: '#f472b6',
      homeCol: 11,
      scatterCol: 19,
      scatterRow: 13,
      releaseDelay: 3.1,
    },
    {
      name: '紫影潜行者',
      personality: 'stalker',
      color: '#a855f7',
      eyeGlow: '#c084fc',
      homeCol: 8,
      scatterCol: 1,
      scatterRow: 13,
      releaseDelay: 4.5,
    },
  ];

  // Stage 1: gentle chaser + patrol; Stage 2+: chaser, ambusher, patrol, stalker
  const ordered =
    config.ghostCount === 2
      ? [presets[0], presets[1]]
      : config.ghostCount === 3
        ? [presets[0], presets[2], presets[1]]
        : [presets[0], presets[2], presets[1], presets[3]];

  return ordered.map((p, idx) => ({
    id: idx,
    name: p.name,
    personality: p.personality,
    color: p.color,
    eyeGlow: p.eyeGlow,
    x: p.homeCol * TILE + TILE / 2,
    y: 7 * TILE + TILE / 2,
    dir: idx % 2 === 0 ? 'left' : 'right',
    state: 'house',
    releaseTimer: p.releaseDelay,
    homeCol: p.homeCol,
    homeRow: 7,
    scatterCol: p.scatterCol,
    scatterRow: p.scatterRow,
    bobPhase: idx * 1.4,
    lastTurnCol: -1,
    lastTurnRow: -1,
    eatenPowerEpoch: -1,
  }));
}

function buildStageWorld(
  stage: number,
  carry: {
    phase: GamePhase;
    score: number;
    bestScore: number;
    previousBest: number;
    bestRecordPersisted?: boolean;
    bestRecordSaveFailed?: boolean;
    lives: number;
    ghostsEatenTotal: number;
    coinsEarnedRun: number;
    lastStageReward: number;
    lastStageRewardFailed?: boolean;
  }
): GameWorld {
  const config = getStageConfig(stage);
  const layoutKey = stage % 2 === 1 ? 'A' : 'B';
  const layout = layoutKey === 'A' ? MAZE_LAYOUT_A : MAZE_LAYOUT_B;
  const eatenBfsDist = PRECOMPUTED_EATEN_BFS[`${layoutKey}_${config.warpOpen ? 1 : 0}`];
  const wallGrid = new Uint8Array(COLS * ROWS);
  const itemGrid = new Uint8Array(COLS * ROWS);
  const powerOrbs: Array<{ col: number; row: number }> = [];

  let playerStartCol = 10;
  let playerStartRow = 11;
  let totalPellets = 0;

  for (let r = 0; r < ROWS; r++) {
    const rowStr = layout[r];
    for (let c = 0; c < COLS; c++) {
      const ch = rowStr[c];
      const idx = r * COLS + c;
      if (ch === '#') {
        wallGrid[idx] = 1;
      } else if (ch === 'T') {
        wallGrid[idx] = config.warpOpen ? 0 : 1;
      } else if (ch === '=') {
        wallGrid[idx] = 2;
      } else if (ch === 'G') {
        wallGrid[idx] = 3;
      } else if (ch === 'P') {
        wallGrid[idx] = 0;
        playerStartCol = c;
        playerStartRow = r;
      } else if (ch === '.') {
        wallGrid[idx] = 0;
        itemGrid[idx] = 1;
        totalPellets++;
      } else if (ch === 'o') {
        wallGrid[idx] = 0;
        itemGrid[idx] = 2;
        powerOrbs.push({ col: c, row: r });
        totalPellets++;
      } else {
        wallGrid[idx] = 0;
      }
    }
  }

  const dustMotes: DustMote[] = [];
  for (let i = 0; i < 65; i++) {
    dustMotes.push({
      x: Math.random() * MAZE_W,
      y: Math.random() * MAZE_H,
      vx: (Math.random() - 0.5) * 9,
      vy: (Math.random() - 0.5) * 7 - 2,
      size: Math.random() < 0.35 ? 2.5 : 1.5,
      phase: Math.random() * Math.PI * 2,
    });
  }

  const conePoly: RayPoint[] = Array.from({ length: CONE_RAYS }, () => ({ x: 0, y: 0 }));
  const lanternPoly: RayPoint[] = Array.from({ length: LANTERN_RAYS }, () => ({ x: 0, y: 0 }));

  return {
    stage,
    config,
    phase: carry.phase,
    score: carry.score,
    bestScore: carry.bestScore,
    previousBest: carry.previousBest,
    bestRecordPersisted: Boolean(carry.bestRecordPersisted),
    bestRecordSaveFailed: Boolean(carry.bestRecordSaveFailed),
    lives: carry.lives,
    pelletsLeft: totalPellets,
    totalPellets,
    ghostsEatenTotal: carry.ghostsEatenTotal,
    coinsEarnedRun: carry.coinsEarnedRun,
    lastStageReward: carry.lastStageReward,
    lastStageRewardFailed: Boolean(carry.lastStageRewardFailed),
    wallGrid,
    eatenBfsDist,
    itemGrid,
    powerOrbs,
    endedAtPerfMs: 0,
    player: {
      x: playerStartCol * TILE + TILE / 2,
      y: playerStartRow * TILE + TILE / 2,
      dir: 'right',
      nextDir: 'right',
      facingAngle: 0,
      aimAngle: 0,
      moving: false,
      chompPhase: 0,
      invulnTimer: 0,
      trailTimer: 0,
    },
    ghosts: createGhostsForStage(stage, config),
    powerTimer: 0,
    powerEpoch: 0,
    powerShockwave: 0,
    ghostCombo: 0,
    scatterCycleTimer: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    hurtFlash: 0,
    flickerCooldown: 5.5 + Math.random() * 3.5,
    flickerTimer: 0,
    flickerLevel: 1,
    elapsed: 0,
    particles: [],
    koiParticles: [],
    bonusFruit: {
      active: false,
      spawned: false,
      x: 10 * TILE + TILE / 2,
      y: 9 * TILE + TILE / 2,
      timer: 0,
    },
    popups: [],
    dustMotes,
    conePoly,
    lanternPoly,
  };
}

function isTileWalkableForPlayer(world: GameWorld, col: number, row: number): boolean {
  if (row < 0 || row >= ROWS) return false;
  if (col < 0 || col >= COLS) {
    return world.config.warpOpen && row === 7;
  }
  return world.wallGrid[row * COLS + col] === 0;
}

function isTileWalkableForGhost(
  world: GameWorld,
  col: number,
  row: number,
  allowGate: boolean
): boolean {
  if (row < 0 || row >= ROWS) return false;
  if (col < 0 || col >= COLS) {
    return world.config.warpOpen && row === 7;
  }
  const cell = world.wallGrid[row * COLS + col];
  if (cell === 0) return true;
  if (allowGate && (cell === 2 || cell === 3)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Particle & Popup Spawners
// ---------------------------------------------------------------------------

const MAX_PACMAN_PARTICLES = 140;
const MAX_PACMAN_POPUPS = 20;

function pushPacmanParticle(particles: Particle[], particle: Particle): void {
  if (particles.length >= MAX_PACMAN_PARTICLES) {
    particles.splice(0, particles.length - MAX_PACMAN_PARTICLES + 1);
  }
  particles.push(particle);
}

function pushPacmanPopup(popups: FloatingPopup[], popup: FloatingPopup): void {
  if (popups.length >= MAX_PACMAN_POPUPS) {
    popups.splice(0, popups.length - MAX_PACMAN_POPUPS + 1);
  }
  popups.push(popup);
}

interface PacmanLightSprites {
  lantern: HTMLCanvasElement;
  orbCutout: HTMLCanvasElement;
  beamCutout: HTMLCanvasElement;
  volBeam: HTMLCanvasElement;
}

let cachedPacmanLightSprites: PacmanLightSprites | null = null;

function createUnitRadialSprite(
  size: number,
  innerRadius: number,
  stops: ReadonlyArray<readonly [number, string]>
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const sctx = off.getContext('2d');
  if (!sctx) {
    off.width = 0;
    off.height = 0;
    return null;
  }
  const half = size / 2;
  const grad = sctx.createRadialGradient(half, half, innerRadius, half, half, half);
  for (let i = 0; i < stops.length; i++) {
    grad.addColorStop(stops[i][0], stops[i][1]);
  }
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, size, size);
  return off;
}

function getPacmanLightSprites(): PacmanLightSprites | null {
  if (cachedPacmanLightSprites) return cachedPacmanLightSprites;
  const lantern = createUnitRadialSprite(64, 3, [
    [0, 'rgba(0,0,0,0.96)'],
    [0.55, 'rgba(0,0,0,0.68)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  const orbCutout = createUnitRadialSprite(64, 2, [
    [0, 'rgba(0,0,0,0.72)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  const beamCutout = createUnitRadialSprite(128, 4, [
    [0, 'rgba(0,0,0,1)'],
    [0.62, 'rgba(0,0,0,0.92)'],
    [0.88, 'rgba(0,0,0,0.42)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  const volBeam = createUnitRadialSprite(128, 3, [
    [0, 'rgba(255,244,196,1)'],
    [0.55, 'rgba(254,215,128,0.45)'],
    [1, 'rgba(254,215,128,0)'],
  ]);
  if (!lantern || !orbCutout || !beamCutout || !volBeam) {
    for (const sprite of [lantern, orbCutout, beamCutout, volBeam]) {
      if (sprite) {
        sprite.width = 0;
        sprite.height = 0;
      }
    }
    return null;
  }
  cachedPacmanLightSprites = { lantern, orbCutout, beamCutout, volBeam };
  return cachedPacmanLightSprites;
}

function disposePacmanLightSprites(): void {
  if (!cachedPacmanLightSprites) return;
  const { lantern, orbCutout, beamCutout, volBeam } = cachedPacmanLightSprites;
  for (const sprite of [lantern, orbCutout, beamCutout, volBeam]) {
    sprite.width = 0;
    sprite.height = 0;
  }
  cachedPacmanLightSprites = null;
}

function spawnBurst(
  world: GameWorld,
  x: number,
  y: number,
  colors: readonly string[],
  count: number,
  speedMin: number,
  speedMax: number,
  sizeMin = 2.5,
  sizeMax = 5.5
) {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife = 0.32 + Math.random() * 0.36;
    pushPacmanParticle(world.particles, {
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: sizeMin + Math.random() * (sizeMax - sizeMin),
      color: colors[i % colors.length],
      life: maxLife,
      maxLife,
    });
  }
}

function spawnPopup(
  world: GameWorld,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1
) {
  pushPacmanPopup(world.popups, {
    x,
    y,
    text,
    color,
    life: 1.05,
    maxLife: 1.05,
    scale,
  });
}

// ---------------------------------------------------------------------------
// Canvas Rendering Helpers (ZERO shadowBlur — Pure 60fps Crisp Pixel Art)
// ---------------------------------------------------------------------------

function drawFurryHero(
  ctx: CanvasRenderingContext2D,
  player: PlayerEntity,
  character: CharacterConfig,
  elapsed: number
) {
  // Invulnerability blink
  if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 14) % 2 === 0) {
    return;
  }

  const px = OFFSET_X + player.x;
  const py = OFFSET_Y + player.y;
  const fur = character.hairColor || '#f59e0b';
  const skin = character.skinColor || '#fed7aa';
  const outfit = character.outfitColor || '#3b82f6';
  const bounce = player.moving ? Math.sin(player.chompPhase * 2) * 1.4 : Math.sin(elapsed * 4) * 0.6;
  const faceLeft = player.dir === 'left';

  ctx.save();
  try {
    ctx.translate(Math.round(px), Math.round(py + bounce));

    // Soft grounded shadow ellipse under paws
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute outfit cloak / hoodie torso
    ctx.fillStyle = outfit;
    ctx.fillRect(-8, 2, 16, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-6, 3, 12, 2);

    // Tiny marching paws
    const pawStep = player.moving ? Math.sin(player.chompPhase * 2) * 2.5 : 0;
    ctx.fillStyle = fur;
    ctx.fillRect(-6, 10 + Math.round(pawStep), 4, 3);
    ctx.fillRect(2, 10 - Math.round(pawStep), 4, 3);

    // Cute furry species ears
    const species = character.species;
    if (species === 'bunny') {
      ctx.fillStyle = fur;
      ctx.fillRect(-7, -18, 4, 9);
      ctx.fillRect(3, -18, 4, 9);
      ctx.fillStyle = skin;
      ctx.fillRect(-6, -16, 2, 6);
      ctx.fillRect(4, -16, 2, 6);
    } else if (species === 'bear') {
      ctx.fillStyle = fur;
      ctx.fillRect(-9, -13, 5, 5);
      ctx.fillRect(4, -13, 5, 5);
      ctx.fillStyle = skin;
      ctx.fillRect(-8, -12, 3, 3);
      ctx.fillRect(5, -12, 3, 3);
    } else if (species === 'human') {
      // Stylized hair tuft
      ctx.fillStyle = fur;
      ctx.fillRect(-8, -13, 16, 5);
      ctx.fillRect(-3, -16, 6, 3);
    } else {
      // Fox / Cat / Wolf pointy ears
      ctx.fillStyle = fur;
      ctx.fillRect(-9, -15, 5, 6);
      ctx.fillRect(4, -15, 5, 6);
      ctx.fillRect(-8, -17, 3, 2);
      ctx.fillRect(5, -17, 3, 2);
      ctx.fillStyle = skin;
      ctx.fillRect(-8, -14, 3, 4);
      ctx.fillRect(5, -14, 3, 4);
    }

    // Head
    ctx.fillStyle = species === 'human' ? skin : fur;
    ctx.fillRect(-9, -10, 18, 13);
    ctx.fillRect(-10, -8, 20, 9);

    // Cheek fluff / muzzle for furry species
    if (species !== 'human') {
      ctx.fillStyle = skin;
      ctx.fillRect(-5, -3, 10, 6);
    }

    // Eyes + chomp expression
    const eyeShift = faceLeft ? -2 : player.dir === 'right' ? 2 : 0;
    const eyeY = player.dir === 'up' ? -7 : -5;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-5 + eyeShift, eyeY, 3, 3);
    ctx.fillRect(2 + eyeShift, eyeY, 3, 3);
    // Bright eye sparkles
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-5 + eyeShift, eyeY, 1, 1);
    ctx.fillRect(2 + eyeShift, eyeY, 1, 1);

    // Cute animated chomping mouth
    const chompOpen = player.moving && Math.sin(player.chompPhase * 2.4) > 0.15;
    if (chompOpen) {
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(-2 + eyeShift, -1, 4, 3);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-1 + eyeShift, -1, 2, 1);
    }

    // Held Flashlight pointing along aimAngle!
    ctx.save();
    try {
      ctx.rotate(player.aimAngle);
      // Torch body
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, -2.5, 9, 5);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(7, -1.5, 6, 2);
      // Brass bezel + glowing bulb tip
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(14, -3.5, 3, 7);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(16, -2.5, 2, 5);
    } finally {
      ctx.restore();
    }
  } finally {
    ctx.restore();
  }
}

function drawGhostBody(
  ctx: CanvasRenderingContext2D,
  ghost: GhostEntity,
  powerTimer: number,
  elapsed: number
) {
  if (ghost.state === 'eaten') return; // Eaten ghost eyes drawn on top layer

  const gx = Math.round(OFFSET_X + ghost.x);
  const gy = Math.round(OFFSET_Y + ghost.y + Math.sin(elapsed * 6 + ghost.bobPhase) * 1.8);

  const isFright = ghost.state === 'frightened';
  const blinkWhite = isFright && powerTimer < 2.1 && Math.floor(powerTimer * 8) % 2 === 0;
  const bodyColor = isFright ? (blinkWhite ? '#e0f2fe' : '#2563eb') : ghost.color;
  const trimColor = isFright ? (blinkWhite ? '#93c5fd' : '#60a5fa') : 'rgba(255,255,255,0.28)';

  ctx.save();
  try {
    ctx.translate(gx, gy);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 13, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Spooky pixel dome body
    ctx.fillStyle = bodyColor;
    ctx.fillRect(-8, -11, 16, 3);
    ctx.fillRect(-10, -8, 20, 16);
    ctx.fillRect(-11, -5, 22, 12);

    // Animated wavy ghost hem
    const wave = Math.floor(elapsed * 9 + ghost.bobPhase) % 2;
    ctx.fillRect(-10, 8, 5, wave === 0 ? 4 : 2);
    ctx.fillRect(-3, 8, 6, wave === 0 ? 2 : 4);
    ctx.fillRect(5, 8, 5, wave === 0 ? 4 : 2);

    // Top highlight pixel gleam
    ctx.fillStyle = trimColor;
    ctx.fillRect(-6, -9, 5, 2);
    ctx.fillRect(-8, -7, 2, 3);

    // Face
    if (isFright) {
      ctx.fillStyle = blinkWhite ? '#1e3a8a' : '#fef08a';
      ctx.fillRect(-5, -3, 3, 3);
      ctx.fillRect(2, -3, 3, 3);
      // Wiggly frightened mouth
      ctx.fillRect(-6, 3, 2, 2);
      ctx.fillRect(-3, 2, 2, 2);
      ctx.fillRect(0, 3, 2, 2);
      ctx.fillRect(3, 2, 2, 2);
    } else {
      const v = DIR_VEC[ghost.dir];
      const lx = Math.round(v.dx * 2);
      const ly = Math.round(v.dy * 1.5);
      // Sclera
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-7, -5, 5, 6);
      ctx.fillRect(2, -5, 5, 6);
      // Pupils tracking movement direction
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5 + lx, -3 + ly, 3, 3);
      ctx.fillRect(4 + lx, -3 + ly, 3, 3);
    }
  } finally {
    ctx.restore();
  }
}

function drawGhostEyesInShadow(
  ctx: CanvasRenderingContext2D,
  ghost: GhostEntity,
  player: PlayerEntity,
  powerTimer: number,
  elapsed: number
) {
  const dx = ghost.x - player.x;
  const dy = ghost.y - player.y;
  const dist = Math.hypot(dx, dy);

  // Eaten ghosts always show bright returning eyes above shadows
  if (ghost.state === 'eaten') {
    const gx = Math.round(OFFSET_X + ghost.x);
    const gy = Math.round(OFFSET_Y + ghost.y);
    const v = DIR_VEC[ghost.dir];
    ctx.save();
    try {
      ctx.translate(gx, gy);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
      ctx.beginPath();
      ctx.arc(0, -1, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-6, -4, 5, 6);
      ctx.fillRect(1, -4, 5, 6);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-4 + Math.round(v.dx * 1.5), -2 + Math.round(v.dy * 1.5), 3, 3);
      ctx.fillRect(3 + Math.round(v.dx * 1.5), -2 + Math.round(v.dy * 1.5), 3, 3);
    } finally {
      ctx.restore();
    }
    return;
  }

  // Only glint in the shadows when moderately close (adds thrilling horror proximity cue!)
  if (dist > 340) return;

  const proximityAlpha = Math.max(0.18, Math.min(0.95, 1 - dist / 360));
  const pulse = 0.78 + Math.sin(elapsed * 5.2 + ghost.bobPhase) * 0.22;
  const alpha = proximityAlpha * pulse;

  const gx = Math.round(OFFSET_X + ghost.x);
  const gy = Math.round(OFFSET_Y + ghost.y + Math.sin(elapsed * 6 + ghost.bobPhase) * 1.8);
  const v = DIR_VEC[ghost.dir];
  const lx = Math.round(v.dx * 1.5);
  const ly = Math.round(v.dy * 1);

  const isFright = ghost.state === 'frightened';
  const glowColor = isFright
    ? powerTimer < 2.1 && Math.floor(powerTimer * 8) % 2 === 0
      ? '#ffffff'
      : '#38bdf8'
    : ghost.eyeGlow;

  ctx.save();
  try {
    ctx.translate(gx, gy);

    // Soft concentric halo circles (NO shadowBlur!)
    ctx.globalAlpha = alpha * 0.22;
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(-4 + lx, -3 + ly, 7.5, 0, Math.PI * 2);
    ctx.arc(4 + lx, -3 + ly, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha * 0.45;
    ctx.beginPath();
    ctx.arc(-4 + lx, -3 + ly, 4.2, 0, Math.PI * 2);
    ctx.arc(4 + lx, -3 + ly, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Sharp glowing pixel eyes
    ctx.globalAlpha = Math.min(1, alpha * 1.15);
    ctx.fillStyle = glowColor;
    ctx.fillRect(-6 + lx, -5 + ly, 4, 3);
    ctx.fillRect(2 + lx, -5 + ly, 4, 3);

    // Hot white iris pinpoint
    ctx.fillStyle = '#fff7ed';
    ctx.fillRect(-5 + lx, -4 + ly, 2, 1.5);
    ctx.fillRect(3 + lx, -4 + ly, 2, 1.5);
  } finally {
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function SpookyPacManModal({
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedFrameDrawnRef = useRef(false);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef<boolean>(false);
  const audioRef = useRef<SpookyAudioSynth | null>(null);
  const worldRef = useRef<GameWorld | null>(null);

  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const [showTouchPad, setShowTouchPad] = useState(false);
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const cfg = getStageConfig(1);
    return {
      phase: 'ready',
      stage: 1,
      stageName: cfg.name,
      stageSubtitle: cfg.subtitle,
      score: 0,
      bestScore: loadBestScore(),
      isNewRecord: false,
      bestRecordSaveFailed: false,
      lives: 3,
      pelletsLeft: 0,
      totalPellets: 0,
      beamDeg: cfg.beamDeg,
      powerTimer: 0,
      ghostsEatenTotal: 0,
      coinsEarnedRun: 0,
      lastStageReward: 0,
      lastStageRewardFailed: false,
      warpOpen: cfg.warpOpen,
      flickerEnabled: cfg.flickerEnabled,
    };
  });

  if (!audioRef.current) {
    audioRef.current = new SpookyAudioSynth();
  }

  const syncHudFromWorld = useCallback((w: GameWorld) => {
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
    setHud({
      phase: w.phase,
      stage: w.stage,
      stageName: w.config.name,
      stageSubtitle: w.config.subtitle,
      score: w.score,
      bestScore: w.bestScore,
      isNewRecord: w.bestRecordPersisted && w.score > 0 && w.score > w.previousBest,
      bestRecordSaveFailed: w.bestRecordSaveFailed,
      lives: w.lives,
      pelletsLeft: w.pelletsLeft,
      totalPellets: w.totalPellets,
      beamDeg: w.config.beamDeg,
      powerTimer: w.powerTimer,
      ghostsEatenTotal: w.ghostsEatenTotal,
      coinsEarnedRun: w.coinsEarnedRun,
      lastStageReward: w.lastStageReward,
      lastStageRewardFailed: w.lastStageRewardFailed,
      warpOpen: w.config.warpOpen,
      flickerEnabled: w.config.flickerEnabled,
    });
  }, []);

  const initFreshGame = useCallback(
    (startImmediately: boolean) => {
      const best = loadBestScore();
      const fresh = buildStageWorld(1, {
        phase: startImmediately ? 'playing' : 'ready',
        score: 0,
        bestScore: best,
        previousBest: best,
        lives: 3,
        ghostsEatenTotal: 0,
        coinsEarnedRun: 0,
        lastStageReward: 0,
        lastStageRewardFailed: false,
      });
      worldRef.current = fresh;
      setHoneyCoins(getTownHoneyCoins());
      syncHudFromWorld(fresh);
    },
    [syncHudFromWorld]
  );

  const advanceToNextStage = useCallback(() => {
    const w = worldRef.current;
    if (!w || w.phase !== 'stageClear') return;
    if (!mutedRef.current) soundEngine.playClick();
    const next = buildStageWorld(w.stage + 1, {
      phase: 'playing',
      score: w.score,
      bestScore: w.bestScore,
      previousBest: w.previousBest,
      bestRecordPersisted: w.bestRecordPersisted,
      bestRecordSaveFailed: w.bestRecordSaveFailed,
      lives: Math.min(3, w.lives),
      ghostsEatenTotal: w.ghostsEatenTotal,
      coinsEarnedRun: w.coinsEarnedRun,
      lastStageReward: 0,
      lastStageRewardFailed: false,
    });
    worldRef.current = next;
    syncHudFromWorld(next);
  }, [syncHudFromWorld]);

  const queueDirection = useCallback(
    (dir: Dir) => {
      const w = worldRef.current;
      if (!w) return;
      if (w.phase === 'ready') {
        w.phase = 'playing';
        w.player.nextDir = dir;
        const pCol = Math.max(0, Math.min(COLS - 1, Math.floor(w.player.x / TILE)));
        const pRow = Math.max(0, Math.min(ROWS - 1, Math.floor(w.player.y / TILE)));
        const dv = DIR_VEC[dir];
        if (isTileWalkableForPlayer(w, pCol + dv.dx, pRow + dv.dy)) {
          w.player.dir = dir;
          w.player.facingAngle = dv.angle;
          w.player.aimAngle = dv.angle;
        }
        syncHudFromWorld(w);
        return;
      }
      if (w.phase !== 'playing') return;
      w.player.nextDir = dir;
    },
    [syncHudFromWorld]
  );

  const togglePause = useCallback(() => {
    const w = worldRef.current;
    if (!w) return;
    if (w.phase === 'playing') {
      w.phase = 'paused';
      if (!mutedRef.current) soundEngine.playClick();
      syncHudFromWorld(w);
    } else if (w.phase === 'paused') {
      w.phase = 'playing';
      if (!mutedRef.current) soundEngine.playClick();
      syncHudFromWorld(w);
    }
  }, [syncHudFromWorld]);

  const pauseIfPlaying = useCallback(() => {
    const w = worldRef.current;
    if (!w || w.phase !== 'playing') return;
    w.phase = 'paused';
    syncHudFromWorld(w);
  }, [syncHudFromWorld]);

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

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (audioRef.current) audioRef.current.muted = next;
      return next;
    });
  }, []);

  // Initialize fresh world when modal opens; dispose AudioContext on close/unmount; sync across tabs
  useEffect(() => {
    if (!open) {
      audioRef.current?.dispose();
      return;
    }
    initFreshGame(false);
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (
        ev.key !== null &&
        ev.key !== BEST_SCORE_KEY &&
        ev.key !== 'dongdong_lying_flat_v1'
      ) {
        return;
      }
      setHoneyCoins(getTownHoneyCoins());
      const w = worldRef.current;
      if (w) {
        const storedBest = loadBestScore();
        w.bestScore = w.bestRecordPersisted ? Math.max(w.score, storedBest) : storedBest;
        if (w.score === 0) {
          w.previousBest = storedBest;
        }
        syncHudFromWorld(w);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      audioRef.current?.dispose();
    };
  }, [open, initFreshGame, syncHudFromWorld]);

  // Reload cleanly on save slot switch unconditionally (even when closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      initFreshGame(false);
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [initFreshGame]);

  // Keyboard bindings (WASD, Arrow Keys, P/Space Pause, R Restart, M Mute, Esc Fullscreen-First Close)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const fsModal = modalRef.current?.matches('.px-modal[data-px-fullscreen="true"]')
          ? modalRef.current
          : modalRef.current?.querySelector<HTMLElement>('.px-modal[data-px-fullscreen="true"]') ?? null;
        if (fsModal) {
          e.preventDefault();
          e.stopPropagation();
          fsModal.removeAttribute('data-px-fullscreen');
          const fsBtn = fsModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          if (!mutedRef.current) soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (worldRef.current?.phase === 'playing') {
          togglePause();
          return;
        }
        onCloseRef.current();
        return;
      }

      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) {
        return;
      }

      const targetEl = e.target as HTMLElement | null;
      const isInteractiveTarget = Boolean(targetEl?.closest?.('button, a, [role="button"]'));

      if (
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright' ||
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd' ||
        (key === ' ' && !isInteractiveTarget)
      ) {
        e.preventDefault();
      }

      if (key === 'm' && !e.repeat) {
        toggleMute();
        return;
      }
      const endPhaseGraceReady = (w: GameWorld | null) =>
        !w ||
        (w.phase !== 'gameover' && w.phase !== 'stageClear') ||
        performance.now() - w.endedAtPerfMs >= 650;

      if (key === 'r' && !e.repeat) {
        const w = worldRef.current;
        if (w?.phase === 'paused' || (w?.phase === 'gameover' && endPhaseGraceReady(w))) {
          e.preventDefault();
          if (!mutedRef.current) soundEngine.playClick();
          initFreshGame(true);
        } else if (w?.phase === 'gameover') {
          e.preventDefault();
        }
        return;
      }
      if (key === 'p' && !e.repeat) {
        const w = worldRef.current;
        if (w?.phase === 'playing' || w?.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }
      if (key === ' ' && !e.repeat) {
        if (isInteractiveTarget) return;
        const w = worldRef.current;
        if (w?.phase === 'ready') {
          e.preventDefault();
          w.phase = 'playing';
          syncHudFromWorld(w);
        } else if (w?.phase === 'stageClear') {
          e.preventDefault();
          if (endPhaseGraceReady(w)) advanceToNextStage();
        } else if (w?.phase === 'gameover') {
          e.preventDefault();
          if (endPhaseGraceReady(w)) initFreshGame(true);
        } else if (w?.phase === 'playing' || w?.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }
      if (key === 'enter' && !e.repeat) {
        if (isInteractiveTarget) return;
        const w = worldRef.current;
        if (w?.phase === 'ready') {
          e.preventDefault();
          w.phase = 'playing';
          syncHudFromWorld(w);
        } else if (w?.phase === 'stageClear') {
          e.preventDefault();
          if (endPhaseGraceReady(w)) advanceToNextStage();
        } else if (w?.phase === 'gameover') {
          e.preventDefault();
          if (endPhaseGraceReady(w)) initFreshGame(true);
        }
        return;
      }

      if (key === 'arrowup' || key === 'w') queueDirection('up');
      else if (key === 'arrowdown' || key === 's') queueDirection('down');
      else if (key === 'arrowleft' || key === 'a') queueDirection('left');
      else if (key === 'arrowright' || key === 'd') queueDirection('right');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, queueDirection, togglePause, toggleMute, advanceToNextStage, initFreshGame, syncHudFromWorld]);

  // Main 60 FPS Simulation + Real-Time 2D Ray-Tracing Render Loop
  useEffect(() => {
    if (!open) return;

    if (!lightCanvasRef.current && typeof document !== 'undefined') {
      const off = document.createElement('canvas');
      off.width = CANVAS_W;
      off.height = CANVAS_H;
      lightCanvasRef.current = off;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const updatePlayer = (w: GameWorld, stepScale: number, dt: number) => {
      const p = w.player;
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

      const speed = PLAYER_BASE_SPEED * stepScale;

      // Instant 180-degree reversal
      if (p.nextDir === OPPOSITE_DIR[p.dir]) {
        p.dir = p.nextDir;
        p.facingAngle = DIR_VEC[p.dir].angle;
      }

      const rawCol = Math.floor(p.x / TILE);
      const inWarpOverhang = rawCol < 0 || rawCol >= COLS;
      const curCol = Math.max(0, Math.min(COLS - 1, rawCol));
      const curRow = Math.max(0, Math.min(ROWS - 1, Math.floor(p.y / TILE)));
      const centerX = curCol * TILE + TILE / 2;
      const centerY = curRow * TILE + TILE / 2;

      // Inside the warp tunnel overhang, disallow perpendicular turns and keep horizontal movement
      if (inWarpOverhang && DIR_VEC[p.dir].dx === 0) {
        p.dir = rawCol < 0 ? 'right' : 'left';
        p.facingAngle = DIR_VEC[p.dir].angle;
      }

      // Generous classic Pac-Man corner-buffering (snaps smoothly into perpendicular turn!)
      if (!inWarpOverhang && p.nextDir !== p.dir) {
        const nv = DIR_VEC[p.nextDir];
        const targetCol = curCol + nv.dx;
        const targetRow = curRow + nv.dy;
        if (isTileWalkableForPlayer(w, targetCol, targetRow)) {
          const distToCenter = Math.hypot(p.x - centerX, p.y - centerY);
          if (distToCenter <= 10.5) {
            p.x = centerX;
            p.y = centerY;
            p.dir = p.nextDir;
            p.facingAngle = nv.angle;
          }
        }
      }

      const v = DIR_VEC[p.dir];
      const nextCol = curCol + v.dx;
      const nextRow = curRow + v.dy;
      const canAdvance = isTileWalkableForPlayer(w, nextCol, nextRow);

      let moved = false;
      if (v.dx !== 0) {
        // Gently align Y to corridor center (high-refresh invariant)
        p.y += (centerY - p.y) * (1 - Math.pow(0.65, stepScale));
        const proposedX = p.x + v.dx * speed;
        if (!canAdvance) {
          if ((v.dx > 0 && proposedX >= centerX) || (v.dx < 0 && proposedX <= centerX)) {
            p.x = centerX;
          } else {
            p.x = proposedX;
            moved = true;
          }
        } else {
          // Check if crossing center while holding a valid buffered turn
          const crossedCenter =
            (v.dx > 0 && p.x < centerX && proposedX >= centerX) ||
            (v.dx < 0 && p.x > centerX && proposedX <= centerX);
          if (!inWarpOverhang && crossedCenter && p.nextDir !== p.dir) {
            const nv = DIR_VEC[p.nextDir];
            if (isTileWalkableForPlayer(w, curCol + nv.dx, curRow + nv.dy)) {
              const leftover = Math.abs(proposedX - centerX);
              p.x = centerX;
              p.y = centerY + nv.dy * leftover;
              p.dir = p.nextDir;
              p.facingAngle = nv.angle;
              moved = true;
            } else {
              p.x = proposedX;
              moved = true;
            }
          } else {
            p.x = proposedX;
            moved = true;
          }
        }
      } else {
        // Vertical movement — gently align X to corridor center (high-refresh invariant)
        p.x += (centerX - p.x) * (1 - Math.pow(0.65, stepScale));
        const proposedY = p.y + v.dy * speed;
        if (!canAdvance) {
          if ((v.dy > 0 && proposedY >= centerY) || (v.dy < 0 && proposedY <= centerY)) {
            p.y = centerY;
          } else {
            p.y = proposedY;
            moved = true;
          }
        } else {
          const crossedCenter =
            (v.dy > 0 && p.y < centerY && proposedY >= centerY) ||
            (v.dy < 0 && p.y > centerY && proposedY <= centerY);
          if (!inWarpOverhang && crossedCenter && p.nextDir !== p.dir) {
            const nv = DIR_VEC[p.nextDir];
            if (isTileWalkableForPlayer(w, curCol + nv.dx, curRow + nv.dy)) {
              const leftover = Math.abs(proposedY - centerY);
              p.y = centerY;
              p.x = centerX + nv.dx * leftover;
              p.dir = p.nextDir;
              p.facingAngle = nv.angle;
              moved = true;
            } else {
              p.y = proposedY;
              moved = true;
            }
          } else {
            p.y = proposedY;
            moved = true;
          }
        }
      }

      // Side warp tunnels (Stage 3+)
      if (w.config.warpOpen && Math.floor(p.y / TILE) === 7) {
        if (p.x < -8) {
          p.x = MAZE_W + 6;
          audioRef.current?.playWarp();
          spawnBurst(w, MAZE_W - 8, p.y, ['#a855f7', '#e9d5ff', '#38bdf8'], 10, 40, 110);
          emitKoiElectricHit(w.koiParticles, MAZE_W - 10, p.y, '#a855f7', 8);
        } else if (p.x > MAZE_W + 8) {
          p.x = -6;
          audioRef.current?.playWarp();
          spawnBurst(w, 8, p.y, ['#a855f7', '#e9d5ff', '#38bdf8'], 10, 40, 110);
          emitKoiElectricHit(w.koiParticles, 10, p.y, '#a855f7', 8);
        }
      } else {
        p.x = Math.max(TILE * 0.5, Math.min(MAZE_W - TILE * 0.5, p.x));
      }
      p.y = Math.max(TILE * 0.5, Math.min(MAZE_H - TILE * 0.5, p.y));

      p.moving = moved;
      if (moved) {
        p.chompPhase += dt * 7.5;
        p.trailTimer -= dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = 0.085;
          if (w.powerTimer > 0) {
            emitKoiTrail(
              w.koiParticles,
              p.x - DIR_VEC[p.dir].dx * 8,
              p.y - DIR_VEC[p.dir].dy * 8 + 4,
              '#fde047',
              'starGlint',
              3.8
            );
            if (Math.random() < 0.45) {
              emitKoiTrail(
                w.koiParticles,
                p.x - DIR_VEC[p.dir].dx * 6,
                p.y - DIR_VEC[p.dir].dy * 6 + 4,
                '#38bdf8',
                'crystalShard',
                3.0
              );
            }
          } else {
            pushPacmanParticle(w.particles, {
              x: p.x - DIR_VEC[p.dir].dx * 8 + (Math.random() - 0.5) * 4,
              y: p.y - DIR_VEC[p.dir].dy * 8 + 8,
              vx: -DIR_VEC[p.dir].dx * 14 + (Math.random() - 0.5) * 10,
              vy: -DIR_VEC[p.dir].dy * 14 - 4,
              size: 2.2,
              color: '#94a3b8',
              life: 0.28,
              maxLife: 0.28,
            });
          }
        }
      }

      // Smooth angular sweep of the flashlight beam toward facing direction
      const angleDelta = normalizeAngleDiff(p.facingAngle, p.aimAngle);
      p.aimAngle += angleDelta * (1 - Math.exp(-16 * dt));

      // Eat pellets & Starlight Power Orbs
      const eatCol = Math.max(0, Math.min(COLS - 1, Math.floor(p.x / TILE)));
      const eatRow = Math.max(0, Math.min(ROWS - 1, Math.floor(p.y / TILE)));
      const itemIdx = eatRow * COLS + eatCol;
      const item = w.itemGrid[itemIdx];
      if (item === 1 || item === 2) {
        const cx = eatCol * TILE + TILE / 2;
        const cy = eatRow * TILE + TILE / 2;
        if (Math.hypot(p.x - cx, p.y - cy) < 15) {
          w.itemGrid[itemIdx] = 0;
          w.pelletsLeft = Math.max(0, w.pelletsLeft - 1);

          if (item === 1) {
            w.score += 10;
            audioRef.current?.playChomp();
            spawnBurst(w, cx, cy, ['#fde68a', '#fbbf24', '#ffffff'], 4, 25, 70, 1.8, 2.8);
            emitKoiTrail(w.koiParticles, cx, cy, '#fde68a', 'starGlint', 3.2);
          } else {
            // Prune collected orb from cached powerOrbs list
            for (let oi = w.powerOrbs.length - 1; oi >= 0; oi--) {
              if (w.powerOrbs[oi].col === eatCol && w.powerOrbs[oi].row === eatRow) {
                w.powerOrbs.splice(oi, 1);
                break;
              }
            }
            // Power Orb! Flood the maze with golden radiance for 7 seconds!
            w.score += 50;
            w.powerTimer = POWER_DURATION;
            w.powerEpoch += 1;
            w.powerShockwave = 0.01;
            w.ghostCombo = 0;
            w.shakeTimer = 0.22;
            w.shakeIntensity = 5;
            audioRef.current?.playPowerOrb();
            emitKoiElectricHit(w.koiParticles, cx, cy, '#38bdf8', 12);
            spawnKoiParticle(w.koiParticles, {
              kind: 'shockRing',
              x: cx,
              y: cy,
              color: '#22d3ee',
              coreColor: '#e0f2fe',
              size: 38,
              maxLife: 0.44,
              drag: 1,
            });
            emitKoiBurst(w.koiParticles, cx, cy, '#facc15', {
              count: 14,
              speed: 155,
              kind: 'starGlint',
              gravity: 40,
            });
            spawnPopup(w, cx, cy - 10, '★ 星光充能!', '#fef08a', 1.15);

            for (const g of w.ghosts) {
              if (g.state === 'active') {
                g.state = 'frightened';
                g.dir = OPPOSITE_DIR[g.dir];
                g.lastTurnCol = -1;
                g.lastTurnRow = -1;
              }
            }
          }

          syncWorldBestScore(w);

          // Spawn bonus cherry pickup mid-stage
          if (!w.bonusFruit.spawned && w.pelletsLeft > 0 && w.pelletsLeft <= Math.floor(w.totalPellets * 0.65)) {
            w.bonusFruit.spawned = true;
            w.bonusFruit.active = true;
            w.bonusFruit.timer = 14;
            emitKoiBurst(w.koiParticles, w.bonusFruit.x, w.bonusFruit.y, '#fda4af', {
              count: 10,
              speed: 85,
              kind: 'starGlint',
              gravity: 20,
            });
          }

          // Check Stage Clear!
          if (w.pelletsLeft === 0) {
            const reward = w.config.clearBonusCoins;
            const credit = tryAddTownHoneyCoins(reward);
            const awardedCoins = credit.ok ? credit.appliedDelta : 0;
            setHoneyCoins(credit.coins);
            w.coinsEarnedRun += awardedCoins;
            w.lastStageReward = awardedCoins;
            w.lastStageRewardFailed = !credit.ok;
            w.score += 250 * w.stage;
            syncWorldBestScore(w);
            w.phase = 'stageClear';
            w.endedAtPerfMs = performance.now();
            audioRef.current?.playStageClear();
            emitKoiVictoryShower(w.koiParticles, p.x, p.y, 34);
            emitKoiVictoryShower(w.koiParticles, MAZE_W * 0.28, MAZE_H * 0.72, 22);
            emitKoiVictoryShower(w.koiParticles, MAZE_W * 0.72, MAZE_H * 0.72, 22);
            if (awardedCoins > 0) {
              spawnPopup(w, p.x, p.y - 16, `通关 +${awardedCoins} 蜜罐币`, '#fde047', 1.35);
            }
            syncHudFromWorld(w);
          }
        }
      }

      // Bonus cherry / fruit pickup timer & collision
      if (w.bonusFruit.active) {
        w.bonusFruit.timer -= dt;
        if (w.bonusFruit.timer <= 0) {
          w.bonusFruit.active = false;
        } else if (Math.hypot(p.x - w.bonusFruit.x, p.y - w.bonusFruit.y) < 18) {
          w.bonusFruit.active = false;
          const bonusPts = 150 + w.stage * 50;
          w.score += bonusPts;
          syncWorldBestScore(w);
          if (!mutedRef.current) soundEngine.playHeal();
          emitKoiBurst(w.koiParticles, w.bonusFruit.x, w.bonusFruit.y, '#fb7185', {
            count: 16,
            speed: 145,
            kind: 'petal',
            withPaw: true,
            gravity: 120,
          });
          emitKoiBurst(w.koiParticles, w.bonusFruit.x, w.bonusFruit.y, '#fde047', {
            count: 10,
            speed: 120,
            kind: 'starGlint',
            gravity: 60,
          });
          spawnPopup(w, w.bonusFruit.x, w.bonusFruit.y - 12, `✦ +${bonusPts}`, '#fda4af', 1.25);
          syncHudFromWorld(w);
        }
      }
    };

    const pickGhostTarget = (
      w: GameWorld,
      ghost: GhostEntity,
      isScatter: boolean
    ): { col: number; row: number } => {
      if (ghost.state === 'eaten') {
        return { col: 10, row: 7 };
      }
      if (isScatter) {
        return { col: ghost.scatterCol, row: ghost.scatterRow };
      }

      const pCol = Math.floor(w.player.x / TILE);
      const pRow = Math.floor(w.player.y / TILE);
      const pv = DIR_VEC[w.player.dir];

      if (ghost.personality === 'chaser') {
        return { col: pCol, row: pRow };
      }
      if (ghost.personality === 'ambusher') {
        return {
          col: Math.max(1, Math.min(COLS - 2, pCol + pv.dx * 4)),
          row: Math.max(1, Math.min(ROWS - 2, pRow + pv.dy * 4)),
        };
      }
      if (ghost.personality === 'patrol') {
        // Flanker targeting mirror relative to chaser
        const lead = w.ghosts[0];
        const leadCol = Math.floor(lead.x / TILE);
        const leadRow = Math.floor(lead.y / TILE);
        const aheadCol = pCol + pv.dx * 2;
        const aheadRow = pRow + pv.dy * 2;
        return {
          col: Math.max(1, Math.min(COLS - 2, aheadCol * 2 - leadCol)),
          row: Math.max(1, Math.min(ROWS - 2, aheadRow * 2 - leadRow)),
        };
      }
      // Stalker: chases until close, then peels toward scatter corner
      const distTiles = Math.hypot(ghost.x / TILE - pCol, ghost.y / TILE - pRow);
      if (distTiles > 5.5) {
        return { col: pCol, row: pRow };
      }
      return { col: ghost.scatterCol, row: ghost.scatterRow };
    };

    const updateGhosts = (w: GameWorld, stepScale: number, dt: number) => {
      // Scatter / Chase wave cycle (shorter scatter on higher stages)
      w.scatterCycleTimer += dt;
      const scatterLen = Math.max(2.2, 5.2 - w.stage * 0.65);
      const cycleLen = scatterLen + 14.5;
      const isScatter = (w.scatterCycleTimer % cycleLen) < scatterLen;

      const gateX = 10 * TILE + TILE / 2;
      const exitY = 5 * TILE + TILE / 2;
      const houseY = 7 * TILE + TILE / 2;

      for (const g of w.ghosts) {
        if (g.state === 'house') {
          g.releaseTimer -= dt;
          if (g.releaseTimer > 0) {
            // Gentle bob inside ghost lair
            g.y = houseY + Math.sin(w.elapsed * 4.5 + g.bobPhase) * 4;
            continue;
          }
          // Glide to center column 10 then exit upward through gate
          const exitSpd = 1.85 * stepScale;
          if (Math.abs(g.x - gateX) > exitSpd) {
            g.x += Math.sign(gateX - g.x) * exitSpd;
            g.dir = gateX > g.x ? 'right' : 'left';
          } else {
            g.x = gateX;
            g.y -= exitSpd;
            g.dir = 'up';
            if (g.y <= exitY) {
              g.y = exitY;
              g.state =
                w.powerTimer > 0.6 && g.eatenPowerEpoch !== w.powerEpoch
                  ? 'frightened'
                  : 'active';
              g.dir = Math.random() < 0.5 ? 'left' : 'right';
              g.lastTurnCol = -1;
              g.lastTurnRow = -1;
            }
          }
          continue;
        }

        // Eaten eyes reaching gate -> re-enter house and reform
        if (g.state === 'eaten') {
          const distHouse = Math.hypot(g.x - gateX, g.y - houseY);
          if (distHouse < 14) {
            g.x = gateX;
            g.y = houseY;
            g.state = 'house';
            g.releaseTimer = 1.4;
            g.lastTurnCol = -1;
            g.lastTurnRow = -1;
            continue;
          }
        }

        let spd = w.config.ghostSpeed * stepScale;
        if (g.state === 'frightened') spd *= 0.58;
        else if (g.state === 'eaten') spd *= 2.15;

        const curCol = Math.max(0, Math.min(COLS - 1, Math.floor(g.x / TILE)));
        const curRow = Math.max(0, Math.min(ROWS - 1, Math.floor(g.y / TILE)));
        const centerX = curCol * TILE + TILE / 2;
        const centerY = curRow * TILE + TILE / 2;

        const v = DIR_VEC[g.dir];
        const prevDist = Math.hypot(g.x - centerX, g.y - centerY);
        const nextX = g.x + v.dx * spd;
        const nextY = g.y + v.dy * spd;

        const crossedCenter =
          (v.dx > 0 && g.x < centerX && nextX >= centerX) ||
          (v.dx < 0 && g.x > centerX && nextX <= centerX) ||
          (v.dy > 0 && g.y < centerY && nextY >= centerY) ||
          (v.dy < 0 && g.y > centerY && nextY <= centerY) ||
          (prevDist < 0.5 && (curCol !== g.lastTurnCol || curRow !== g.lastTurnRow));

        const allowGate = g.state === 'eaten';

        if (crossedCenter) {
          g.x = centerX;
          g.y = centerY;
          g.lastTurnCol = curCol;
          g.lastTurnRow = curRow;

          const validDirs: Dir[] = [];
          const reverse = OPPOSITE_DIR[g.dir];
          for (const d of ALL_DIRS) {
            if (d === reverse) continue;
            const dv = DIR_VEC[d];
            if (isTileWalkableForGhost(w, curCol + dv.dx, curRow + dv.dy, allowGate)) {
              validDirs.push(d);
            }
          }

          let chosen: Dir = g.dir;
          if (g.state === 'eaten') {
            // Exact BFS shortest-path descent toward ghost house gate (10, 6) -> (10, 7):
            // strictly decreases distance on every tile, eliminating loops on MAZE_LAYOUT_B!
            let bestBfs = Number.POSITIVE_INFINITY;
            let bestIsReverse = true;
            for (const d of ALL_DIRS) {
              const dv = DIR_VEC[d];
              const tc = curCol + dv.dx;
              const tr = curRow + dv.dy;
              if (!isTileWalkableForGhost(w, tc, tr, true)) continue;
              const lookupCol = tc < 0 ? COLS - 1 : tc >= COLS ? 0 : tc;
              const bfsDist = w.eatenBfsDist[tr * COLS + lookupCol];
              if (bfsDist < 0) continue;
              const isRev = d === reverse;
              if (bfsDist < bestBfs || (bfsDist === bestBfs && bestIsReverse && !isRev)) {
                bestBfs = bfsDist;
                bestIsReverse = isRev;
                chosen = d;
              }
            }
          } else if (validDirs.length === 0) {
            if (isTileWalkableForGhost(w, curCol + DIR_VEC[reverse].dx, curRow + DIR_VEC[reverse].dy, allowGate)) {
              chosen = reverse;
            }
          } else if (validDirs.length === 1) {
            chosen = validDirs[0];
          } else if (g.state === 'frightened') {
            chosen = validDirs[Math.floor(Math.random() * validDirs.length)];
          } else if (w.stage === 1 && Math.random() < 0.24) {
            // Stage 1 gentle patrol spice
            chosen = validDirs[Math.floor(Math.random() * validDirs.length)];
          } else {
            const target = pickGhostTarget(w, g, isScatter);
            let bestDist = Infinity;
            for (const d of validDirs) {
              const dv = DIR_VEC[d];
              const tc = curCol + dv.dx;
              const tr = curRow + dv.dy;
              const distSq = (tc - target.col) ** 2 + (tr - target.row) ** 2;
              if (distSq < bestDist) {
                bestDist = distSq;
                chosen = d;
              }
            }
          }

          g.dir = chosen;
          const cv = DIR_VEC[g.dir];
          const leftover = Math.max(0, spd - prevDist);
          if (isTileWalkableForGhost(w, curCol + cv.dx, curRow + cv.dy, allowGate)) {
            g.x += cv.dx * leftover;
            g.y += cv.dy * leftover;
          }
        } else {
          // Keep ghost centered on lane axis
          if (v.dx !== 0) g.y = centerY;
          else g.x = centerX;
          const aheadCol = curCol + v.dx;
          const aheadRow = curRow + v.dy;
          if (isTileWalkableForGhost(w, aheadCol, aheadRow, allowGate)) {
            g.x = nextX;
            g.y = nextY;
          } else {
            g.x = centerX;
            g.y = centerY;
            g.lastTurnCol = -1;
            g.lastTurnRow = -1;
          }
        }

        // Side warp tunnels for ghosts on Stage 3+
        if (w.config.warpOpen && curRow === 7) {
          if (g.x < -8) g.x = MAZE_W + 6;
          else if (g.x > MAZE_W + 8) g.x = -6;
        }

        // Player <-> Ghost collision check
        const hitDist = Math.hypot(g.x - w.player.x, g.y - w.player.y);
        if (hitDist < 22) {
          if (g.state === 'frightened') {
            // CHOMP GHOST! Escalating combo: +200 -> +400 -> +800 -> +1600!
            const comboPoints = 200 * Math.pow(2, Math.min(w.ghostCombo, 3));
            w.ghostCombo++;
            w.ghostsEatenTotal++;
            w.score += comboPoints;
            syncWorldBestScore(w);
            g.state = 'eaten';
            g.eatenPowerEpoch = w.powerEpoch;
            g.lastTurnCol = -1;
            g.lastTurnRow = -1;
            w.shakeTimer = 0.26;
            w.shakeIntensity = 7;
            audioRef.current?.playGhostEat(w.ghostCombo);
            emitKoiBurst(w.koiParticles, g.x, g.y, '#38bdf8', {
              count: 16,
              speed: 175,
              kind: 'crystalShard',
              withPaw: true,
              gravity: 135,
            });
            emitKoiBurst(w.koiParticles, g.x, g.y, '#facc15', {
              count: 10,
              speed: 150,
              kind: 'goldCoin',
              gravity: 210,
            });
            spawnPopup(w, g.x, g.y - 12, `+${comboPoints}`, '#38bdf8', 1.3);
            syncHudFromWorld(w);
          } else if (g.state === 'active' && w.player.invulnTimer <= 0) {
            // Player caught by shadow ghost!
            w.lives = Math.max(0, w.lives - 1);
            w.shakeTimer = 0.38;
            w.shakeIntensity = 9;
            w.hurtFlash = 0.65;
            audioRef.current?.playHurt();
            emitKoiExplosion(w.koiParticles, w.player.x, w.player.y, '#ef4444', 1.25);
            spawnPopup(w, w.player.x, w.player.y - 14, '受到惊吓! -1 HP', '#fca5a5', 1.15);

            if (w.lives <= 0) {
              w.phase = 'gameover';
              w.endedAtPerfMs = performance.now();
              syncHudFromWorld(w);
              return;
            } else {
              // Respawn player & stagger ghosts back into house for fair recovery
              w.powerTimer = 0;
              w.powerShockwave = 0;
              w.ghostCombo = 0;
              w.player.x = 10 * TILE + TILE / 2;
              w.player.y = 11 * TILE + TILE / 2;
              w.player.dir = 'right';
              w.player.nextDir = 'right';
              w.player.facingAngle = 0;
              w.player.invulnTimer = INVULN_DURATION;
              w.ghosts.forEach((gg, idx) => {
                gg.x = gg.homeCol * TILE + TILE / 2;
                gg.y = 7 * TILE + TILE / 2;
                gg.state = 'house';
                gg.eatenPowerEpoch = -1;
                gg.releaseTimer = 0.7 + idx * 1.15;
                gg.lastTurnCol = -1;
                gg.lastTurnRow = -1;
              });
              syncHudFromWorld(w);
              return;
            }
          }
        }
      }
    };

    const stepSimulation = (w: GameWorld, dt: number) => {
      if (w.phase === 'paused') return;
      w.elapsed += dt;

      // Drift ambient dust motes even while ready/paused
      for (const m of w.dustMotes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < 0) m.x += MAZE_W;
        if (m.x > MAZE_W) m.x -= MAZE_W;
        if (m.y < 0) m.y += MAZE_H;
        if (m.y > MAZE_H) m.y -= MAZE_H;
      }

      // Decay particles & floating popups
      const ptDrag = Math.pow(0.94, dt * 60);
      for (let i = w.particles.length - 1; i >= 0; i--) {
        const pt = w.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          w.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= ptDrag;
        pt.vy *= ptDrag;
      }

      updateKoiParticles(w.koiParticles, dt);

      for (let i = w.popups.length - 1; i >= 0; i--) {
        const pop = w.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          w.popups.splice(i, 1);
          continue;
        }
        pop.y -= 28 * dt;
      }

      if (w.shakeTimer > 0) w.shakeTimer = Math.max(0, w.shakeTimer - dt);
      if (w.hurtFlash > 0) w.hurtFlash = Math.max(0, w.hurtFlash - dt * 1.8);
      if (w.powerShockwave > 0) {
        w.powerShockwave += dt * 1.65;
        if (w.powerShockwave >= 1) w.powerShockwave = 0;
      }

      if (w.phase !== 'playing') return;

      // Power Orb countdown
      if (w.powerTimer > 0) {
        w.powerTimer = Math.max(0, w.powerTimer - dt);
        if (w.powerTimer === 0) {
          w.ghostCombo = 0;
          for (const g of w.ghosts) {
            if (g.state === 'frightened') g.state = 'active';
          }
        }
      }

      // Stage 4+ tense horror flashlight flicker (disabled under reduced motion)
      if (w.config.flickerEnabled && w.powerTimer <= 0 && !isPixelcoreReducedMotion()) {
        if (w.flickerTimer > 0) {
          w.flickerTimer -= dt;
          const wave = Math.sin(w.elapsed * 58);
          w.flickerLevel = wave > 0.2 ? 0.95 : wave > -0.35 ? 0.36 : 0.14;
          if (w.flickerTimer <= 0) {
            w.flickerLevel = 1;
            w.flickerCooldown = 5.5 + Math.random() * 4.5;
          }
        } else {
          w.flickerLevel = 1;
          w.flickerCooldown -= dt;
          if (w.flickerCooldown <= 0) {
            w.flickerTimer = 0.55 + Math.random() * 0.45;
            audioRef.current?.playFlicker();
          }
        }
      } else {
        w.flickerLevel = 1;
        w.flickerTimer = 0;
      }

      const stepScale = dt * 60;
      updatePlayer(w, stepScale, dt);
      if (w.phase === 'playing') {
        updateGhosts(w, stepScale, dt);
      }
    };

    const renderFrame = (ctx: CanvasRenderingContext2D, w: GameWorld) => {
      if (ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;
      const lightCanvas = lightCanvasRef.current;
      const lightCtx = lightCanvas?.getContext('2d') ?? null;

      ctx.save();
      try {

      // Screen shake offset on chomp / hit
      if (w.shakeTimer > 0 && !isPixelcoreReducedMotion()) {
        const mag = w.shakeIntensity * (w.shakeTimer / 0.35);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // 1. Deep gothic canvas backdrop
      ctx.fillStyle = '#05060f';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle gothic side border masonry pillars
      ctx.fillStyle = '#0d1021';
      ctx.fillRect(0, 0, OFFSET_X - 2, CANVAS_H);
      ctx.fillRect(OFFSET_X + MAZE_W + 2, 0, CANVAS_W - (OFFSET_X + MAZE_W + 2), CANVAS_H);
      ctx.fillStyle = '#1d223f';
      ctx.fillRect(OFFSET_X - 3, OFFSET_Y, 3, MAZE_H);
      ctx.fillRect(OFFSET_X + MAZE_W, OFFSET_Y, 3, MAZE_H);

      // Side warp portal visual chevrons on Stage 3+
      if (w.config.warpOpen) {
        const portalY = OFFSET_Y + 7 * TILE;
        const pulse = 0.55 + Math.sin(w.elapsed * 5) * 0.35;
        ctx.fillStyle = `rgba(168, 85, 247, ${0.28 * pulse})`;
        ctx.fillRect(6, portalY + 2, OFFSET_X - 6, TILE - 4);
        ctx.fillRect(OFFSET_X + MAZE_W, portalY + 2, CANVAS_W - (OFFSET_X + MAZE_W) - 6, TILE - 4);
        ctx.fillStyle = `rgba(216, 180, 254, ${0.85 * pulse})`;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('«»', OFFSET_X / 2, portalY + TILE / 2);
        ctx.fillText('«»', OFFSET_X + MAZE_W + OFFSET_X / 2, portalY + TILE / 2);
      }

      // 2. Render Maze Floor & Crisp 3D-Beveled Stone Walls
      ctx.fillStyle = w.config.floorTint;
      ctx.fillRect(OFFSET_X, OFFSET_Y, MAZE_W, MAZE_H);

      // Subtle checkerboard stone tiles + grout
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const x = OFFSET_X + c * TILE;
          const y = OFFSET_Y + r * TILE;
          const cell = w.wallGrid[r * COLS + c];

          if (cell === 1) {
            // Dungeon brick wall block
            ctx.fillStyle = w.config.wallTint;
            ctx.fillRect(x, y, TILE, TILE);

            // Top & left crisp stone highlight edges (only where adjacent to non-wall for clean depth)
            const topOpen = r > 0 && w.wallGrid[(r - 1) * COLS + c] !== 1;
            const bottomOpen = r < ROWS - 1 && w.wallGrid[(r + 1) * COLS + c] !== 1;
            const leftOpen = c > 0 && w.wallGrid[r * COLS + (c - 1)] !== 1;
            const rightOpen = c < COLS - 1 && w.wallGrid[r * COLS + (c + 1)] !== 1;

            ctx.fillStyle = w.config.wallHighlight;
            if (topOpen) ctx.fillRect(x, y, TILE, 4);
            if (leftOpen) ctx.fillRect(x, y, 3, TILE);

            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            if (bottomOpen) ctx.fillRect(x, y + TILE - 4, TILE, 4);
            if (rightOpen) ctx.fillRect(x + TILE - 3, y, 3, TILE);

            // Inner pixel mortar details
            ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
            ctx.fillRect(x + 5, y + 6, 11, 2);
            ctx.fillRect(x + 20, y + 18, 10, 2);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
            ctx.fillRect(x + 4, y + 17, TILE - 8, 2);
            ctx.fillRect(x + 17, y + 4, 2, 13);
            ctx.fillRect(x + 10, y + 19, 2, 12);
          } else if (cell === 2) {
            // Ghost lair glowing energy barrier gate
            ctx.fillStyle = '#151226';
            ctx.fillRect(x, y, TILE, TILE);
            const gateGlow = 0.65 + Math.sin(w.elapsed * 6) * 0.25;
            ctx.fillStyle = `rgba(244, 114, 182, ${gateGlow})`;
            ctx.fillRect(x, y + TILE / 2 - 3, TILE, 6);
            ctx.fillStyle = '#fdf2f8';
            ctx.fillRect(x + 3, y + TILE / 2 - 1, TILE - 6, 2);
          } else if (cell === 3) {
            // Ghost lair interior rune floor
            ctx.fillStyle = '#17112b';
            ctx.fillRect(x, y, TILE, TILE);
            ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
            ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
          } else {
            // Walkable corridor floor stone pattern
            if ((r + c) % 2 === 0) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
              ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
            }
            ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
            ctx.fillRect(x, y, TILE, 1);
            ctx.fillRect(x, y, 1, TILE);
          }
        }
      }

      // 3. Render Starlight Dots (Pellets) & Power Orbs
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const item = w.itemGrid[r * COLS + c];
          if (item === 0) continue;
          const cx = OFFSET_X + c * TILE + TILE / 2;
          const cy = OFFSET_Y + r * TILE + TILE / 2;

          if (item === 1) {
            // Crisp warm starlight pellet
            ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
            ctx.beginPath();
            ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fde68a';
            ctx.fillRect(cx - 2.5, cy - 2.5, 5, 5);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cx - 1, cy - 1, 2, 2);
          } else {
            // Pulsing Starlight Power Orb
            const pulse = 1 + Math.sin(w.elapsed * 6.5 + c + r) * 0.2;
            ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
            ctx.beginPath();
            ctx.arc(cx, cy, 13 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(254, 240, 138, 0.52)';
            ctx.beginPath();
            ctx.arc(cx, cy, 8.5 * pulse, 0, Math.PI * 2);
            ctx.fill();
            // 4-point pixel star core
            ctx.fillStyle = '#fffbeb';
            ctx.fillRect(cx - 2, cy - 6, 4, 12);
            ctx.fillRect(cx - 6, cy - 2, 12, 4);
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
          }
        }
      }

      // 3b. Render Bonus Cherry Pickup (crisp micro-pixel art, zero shadowBlur)
      if (w.bonusFruit.active) {
        const fx = Math.round(OFFSET_X + w.bonusFruit.x);
        const fy = Math.round(OFFSET_Y + w.bonusFruit.y + Math.sin(w.elapsed * 6) * 2);
        const pulse = 0.85 + 0.15 * Math.sin(w.elapsed * 7);
        ctx.fillStyle = `rgba(251, 113, 133, ${(0.24 * pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 13, 0, Math.PI * 2);
        ctx.fill();
        // Curved stems + leaf
        ctx.strokeStyle = '#65a30d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fx - 4, fy + 1);
        ctx.quadraticCurveTo(fx - 1, fy - 7, fx + 2, fy - 9);
        ctx.moveTo(fx + 4, fy + 2);
        ctx.quadraticCurveTo(fx + 3, fy - 5, fx + 2, fy - 9);
        ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(fx + 2, fy - 10, 5, 3);
        // Twin ruby pixel cherries + specular dot
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(fx - 4, fy + 3, 4.5, 0, Math.PI * 2);
        ctx.arc(fx + 4, fy + 4, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fda4af';
        ctx.fillRect(fx - 6, fy + 1, 2, 2);
        ctx.fillRect(fx + 2, fy + 2, 2, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(fx - 6, fy + 1, 1, 1);
        ctx.fillRect(fx + 2, fy + 2, 1, 1);
      }

      // 4. Draw Ghosts (full lit bodies) & Furry Hero
      for (const g of w.ghosts) {
        drawGhostBody(ctx, g, w.powerTimer, w.elapsed);
      }
      drawFurryHero(ctx, w.player, character, w.elapsed);

      // 5. REAL-TIME 2D RAY-CASTING VISIBILITY POLYGONS (192 RAYS / FRAME!)
      const px = w.player.x;
      const py = w.player.y;
      const halfConeRad = ((w.config.beamDeg * Math.PI) / 180) * 0.5;
      const effectiveBeamRange = w.config.beamRange * (0.45 + 0.55 * w.flickerLevel);
      const effectiveLanternRange = w.config.lanternRange * (0.72 + 0.28 * w.flickerLevel);

      // Cast 128 directional flashlight cone rays
      for (let i = 0; i < CONE_RAYS; i++) {
        const t = i / (CONE_RAYS - 1);
        const angle = w.player.aimAngle - halfConeRad + t * halfConeRad * 2;
        castRayDDA(px, py, angle, effectiveBeamRange, w.wallGrid, w.conePoly[i]);
      }

      // Cast 64 full 360° personal lantern rays
      for (let i = 0; i < LANTERN_RAYS; i++) {
        const angle = (Math.PI * 2 * i) / LANTERN_RAYS;
        castRayDDA(px, py, angle, effectiveLanternRange, w.wallGrid, w.lanternPoly[i]);
      }

      const lightSprites = getPacmanLightSprites();

      // 6. Compose Offscreen Dynamic Shadow Mask
      if (lightCtx && lightCanvas && lightCanvas.width > 0 && lightCanvas.height > 0) {
        lightCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);

        // During Power Orb golden radiance, lift the darkness smoothly across the whole maze!
        let darkness = w.config.ambientDarkness;
        if (w.powerTimer > 0) {
          const fadeOut = w.powerTimer < 1.5 ? 1 - w.powerTimer / 1.5 : 0;
          darkness = 0.14 + fadeOut * (w.config.ambientDarkness - 0.14);
        }

        lightCtx.globalCompositeOperation = 'source-over';
        lightCtx.fillStyle = `rgba(4, 5, 16, ${darkness.toFixed(3)})`;
        lightCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Cut out exact ray-traced light polygons so corridor walls cast razor-sharp shadows
        lightCtx.globalCompositeOperation = 'destination-out';

        const screenPx = OFFSET_X + px;
        const screenPy = OFFSET_Y + py;

        // 6a. Personal 360° Lantern Polygon (pre-baked unit radial sprite)
        lightCtx.save();
        try {
          lightCtx.beginPath();
          for (let i = 0; i < LANTERN_RAYS; i++) {
            const rx = OFFSET_X + w.lanternPoly[i].x;
            const ry = OFFSET_Y + w.lanternPoly[i].y;
            if (i === 0) lightCtx.moveTo(rx, ry);
            else lightCtx.lineTo(rx, ry);
          }
          lightCtx.closePath();
          if (lightSprites && lightSprites.lantern.width > 0 && lightSprites.lantern.height > 0) {
            lightCtx.clip();
            lightCtx.drawImage(
              lightSprites.lantern,
              screenPx - effectiveLanternRange,
              screenPy - effectiveLanternRange,
              effectiveLanternRange * 2,
              effectiveLanternRange * 2
            );
          } else {
            lightCtx.fillStyle = 'rgba(0,0,0,0.85)';
            lightCtx.fill();
          }
        } finally {
          lightCtx.restore();
        }

        // 6b. Directional Flashlight Cone Polygon (pre-baked unit radial sprite)
        lightCtx.save();
        try {
          lightCtx.beginPath();
          lightCtx.moveTo(screenPx, screenPy);
          for (let i = 0; i < CONE_RAYS; i++) {
            lightCtx.lineTo(OFFSET_X + w.conePoly[i].x, OFFSET_Y + w.conePoly[i].y);
          }
          lightCtx.closePath();
          if (lightSprites && lightSprites.beamCutout.width > 0 && lightSprites.beamCutout.height > 0) {
            lightCtx.clip();
            lightCtx.globalAlpha = Math.min(1, Math.max(0.12, w.flickerLevel));
            lightCtx.drawImage(
              lightSprites.beamCutout,
              screenPx - effectiveBeamRange,
              screenPy - effectiveBeamRange,
              effectiveBeamRange * 2,
              effectiveBeamRange * 2
            );
          } else {
            lightCtx.fillStyle = `rgba(0,0,0,${Math.min(1, 0.92 * w.flickerLevel).toFixed(2)})`;
            lightCtx.fill();
          }
        } finally {
          lightCtx.restore();
        }

        // 6c. Subtle distant glimmer cutouts for remaining Power Orbs (cached list + pre-baked sprite)
        for (let i = 0; i < w.powerOrbs.length; i++) {
          const orb = w.powerOrbs[i];
          const ox = OFFSET_X + orb.col * TILE + TILE / 2;
          const oy = OFFSET_Y + orb.row * TILE + TILE / 2;
          if (lightSprites && lightSprites.orbCutout.width > 0 && lightSprites.orbCutout.height > 0) {
            lightCtx.drawImage(lightSprites.orbCutout, ox - 30, oy - 30, 60, 60);
          } else {
            lightCtx.fillStyle = 'rgba(0,0,0,0.5)';
            lightCtx.beginPath();
            lightCtx.arc(ox, oy, 24, 0, Math.PI * 2);
            lightCtx.fill();
          }
        }

        lightCtx.globalCompositeOperation = 'source-over';
        if (lightCanvas.width > 0 && lightCanvas.height > 0) {
          ctx.drawImage(lightCanvas, 0, 0);
        }
      }

      // 7. Volumetric Warm Flashlight Beam Tint + Floating Shimmering Dust Motes (Clipped to Ray Polygon!)
      if (w.flickerLevel > 0.25) {
        const screenPx = OFFSET_X + px;
        const screenPy = OFFSET_Y + py;

        ctx.save();
        try {
          ctx.beginPath();
          ctx.moveTo(screenPx, screenPy);
          for (let i = 0; i < CONE_RAYS; i++) {
            ctx.lineTo(OFFSET_X + w.conePoly[i].x, OFFSET_Y + w.conePoly[i].y);
          }
          ctx.closePath();
          ctx.clip();

          // Subtle volumetric warm beam cone glow (pre-baked unit radial sprite)
          const beamTintAlpha = (w.powerTimer > 0 ? 0.18 : 0.14) * w.flickerLevel;
          if (lightSprites && lightSprites.volBeam.width > 0 && lightSprites.volBeam.height > 0) {
            const prevAlpha = ctx.globalAlpha;
            ctx.globalAlpha = beamTintAlpha;
            ctx.drawImage(
              lightSprites.volBeam,
              screenPx - effectiveBeamRange,
              screenPy - effectiveBeamRange,
              effectiveBeamRange * 2,
              effectiveBeamRange * 2
            );
            ctx.globalAlpha = prevAlpha;
          } else {
            ctx.fillStyle = `rgba(255, 244, 196, ${(beamTintAlpha * 0.65).toFixed(3)})`;
            ctx.fillRect(OFFSET_X, OFFSET_Y, MAZE_W, MAZE_H);
          }

          // Floating dust motes illuminated inside the flashlight beam!
          for (const m of w.dustMotes) {
            const shimmer = 0.35 + Math.sin(w.elapsed * 3.8 + m.phase) * 0.35;
            ctx.fillStyle = `rgba(254, 243, 199, ${(shimmer * w.flickerLevel).toFixed(3)})`;
            ctx.fillRect(OFFSET_X + m.x, OFFSET_Y + m.y, m.size, m.size);
          }
        } finally {
          ctx.restore();
        }
      }

      // 8. Golden Power Orb Radiance Wash & Expanding Shockwave Ring
      if (w.powerTimer > 0) {
        const glowPulse = 0.09 + Math.sin(w.elapsed * 7) * 0.035;
        ctx.fillStyle = `rgba(251, 191, 36, ${glowPulse.toFixed(3)})`;
        ctx.fillRect(OFFSET_X, OFFSET_Y, MAZE_W, MAZE_H);
      }
      if (w.powerShockwave > 0) {
        const radius = w.powerShockwave * 440;
        ctx.strokeStyle = `rgba(254, 240, 138, ${((1 - w.powerShockwave) * 0.85).toFixed(3)})`;
        ctx.lineWidth = 4 * (1 - w.powerShockwave) + 1;
        ctx.beginPath();
        ctx.arc(OFFSET_X + px, OFFSET_Y + py, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 9. Eerie Glowing Ghost Eyes Glinting in the Dark Shadows!
      for (const g of w.ghosts) {
        drawGhostEyesInShadow(ctx, g, w.player, w.powerTimer, w.elapsed);
      }

      // 10. Crisp Pixel Particles + Koi-Fish-Density Micro-Pixel VFX (above darkness!)
      for (const pt of w.particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.fillRect(
          Math.round(OFFSET_X + pt.x - pt.size / 2),
          Math.round(OFFSET_Y + pt.y - pt.size / 2),
          Math.ceil(pt.size),
          Math.ceil(pt.size)
        );
      }
      ctx.globalAlpha = 1;
      if (w.koiParticles.length > 0) {
        ctx.save();
        try {
          ctx.translate(OFFSET_X, OFFSET_Y);
          renderKoiParticles(ctx, w.koiParticles, performance.now());
        } finally {
          ctx.restore();
        }
      }

      // 11. Floating Combo & Reward Popups (+200 -> +400 -> +800 -> +1600)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const pop of w.popups) {
        const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
        const fontSize = Math.max(10, Math.round(15 * pop.scale));
        ctx.font = `900 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#09090b';
        ctx.fillText(pop.text, OFFSET_X + pop.x + 2, OFFSET_Y + pop.y + 2);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, OFFSET_X + pop.x, OFFSET_Y + pop.y);
      }
      ctx.globalAlpha = 1;

      // 12. Red damage vignette flash (calm subtle tint under reduced motion)
      if (w.hurtFlash > 0) {
        const hurtAlpha = isPixelcoreReducedMotion() ? 0.12 : w.hurtFlash * 0.35;
        ctx.fillStyle = `rgba(220, 38, 38, ${hurtAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      } finally {
        ctx.restore();
      }
    };

    let disposed = false;
    let inTick = false;

    const isOccluded = () =>
      isElementOccludedByBlockingDialog(modalRef.current);

    const stopRaf = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      inTick = true;
      try {
        rafId = 0;
        if (disposed || (typeof document !== 'undefined' && document.hidden) || occludedRef.current) {
          return;
        }
        const w = worldRef.current;
        if (w && w.phase === 'paused' && pausedFrameDrawnRef.current) {
          return;
        }
        const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
        lastTime = now;

        const canvas = canvasRef.current;
        if (w && canvas) {
          stepSimulation(w, dt);
          if (canvas.width > 0 && canvas.height > 0) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
              renderFrame(ctx, w);
            }
          }

          if (w.phase === 'paused') {
            pausedFrameDrawnRef.current = true;
            return;
          }
          pausedFrameDrawnRef.current = false;

          if (w.phase === 'playing') {
            hudSyncAccum += dt;
            if (hudSyncAccum >= 0.12) {
              hudSyncAccum = 0;
              syncHudFromWorld(w);
            }
          }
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
      if (typeof document !== 'undefined' && document.hidden) return;
      if (occludedRef.current) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    pausedFrameDrawnRef.current = false;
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
      if (lightCanvasRef.current) {
        lightCanvasRef.current.width = 0;
        lightCanvasRef.current.height = 0;
        lightCanvasRef.current = null;
      }
      disposePacmanLightSprites();
    };
  }, [open, character, syncHudFromWorld]);

  if (!open) return null;

  const pelletsCollected = Math.max(0, hud.totalPellets - hud.pelletsLeft);
  const progressPct =
    hud.totalPellets > 0 ? Math.round((pelletsCollected / hud.totalPellets) * 100) : 0;
  const honorGrade = getPacManHonorGrade(hud.score);

  return (
    <div
      data-px-theme="arcade"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#090814]/88 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label="实时 2D 光追手电筒 · 恐怖吃豆人"
    >
      <div
        ref={modalRef}
        className="px-modal h-[min(100%,740px)] max-h-full w-full max-w-[920px] text-slate-100"
      >
        {/* Top Arcade Header Bar */}
        <div className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-3.5 [@media(max-height:480px)]:py-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="pacman" size={22} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8" />
            <h2 className="truncate whitespace-nowrap text-sm font-extrabold tracking-wide text-amber-200 sm:text-base">
              光追吃豆人
            </h2>
            <span className="px-plate hidden shrink-0 whitespace-nowrap !py-0.5 text-xs text-violet-200 sm:inline-flex">
              S{hud.stage} · {hud.stageName}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="px-plate hidden shrink-0 whitespace-nowrap py-0.5 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={13} />
              <span className="tabular-nums">{honeyCoins}</span>
            </div>

            <button
              type="button"
              data-bgm-mute-toggle="true"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                toggleMute();
              }}
              title={muted ? '开启音效 (M)' : '静音 (M)'}
              aria-label={muted ? '开启音效 (M)' : '静音 (M)'}
              className="px-btn px-btn-icon shrink-0"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
            </button>

            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                togglePause();
              }}
              disabled={hud.phase !== 'playing' && hud.phase !== 'paused'}
              title="暂停 / 继续 (P)"
              aria-label={hud.phase === 'paused' ? '继续游戏 (P)' : '暂停游戏 (P)'}
              className={`px-btn shrink-0 whitespace-nowrap px-2 py-1 text-[11px] max-sm:w-[28px] max-sm:px-0 disabled:opacity-40 ${
                hud.phase === 'paused' ? 'px-btn-accent' : ''
              }`}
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
              onClick={() => {
                if (!mutedRef.current) soundEngine.playClick();
                onClose();
              }}
              title="关闭 (Esc)"
              aria-label="关闭窗口"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Compact Single-Row Live Telemetry Strip */}
        <div className="grid shrink-0 grid-cols-5 gap-1 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-1.5 text-[10px] tabular-nums sm:gap-1.5 sm:px-3 sm:text-xs [@media(max-height:480px)]:py-0.5">
          <div className="flex min-w-0 items-center justify-center border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-0.5 py-0.5 sm:justify-between sm:px-2">
            <span className="hidden text-[var(--px-muted)] sm:inline">得分</span>
            <span className="min-w-0 truncate font-mono font-extrabold text-amber-300">{hud.score}</span>
          </div>
          <div className="flex min-w-0 items-center justify-between border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-0.5 py-0.5 sm:px-2">
            <span className="flex shrink-0 items-center gap-1 text-[var(--px-muted)]">
              <Trophy className="h-3 w-3 shrink-0 text-yellow-400" />
              <span className="hidden sm:inline">最高</span>
            </span>
            <span className="min-w-0 truncate font-mono font-bold text-yellow-200">{hud.bestScore}</span>
          </div>
          <div className="flex min-w-0 items-center justify-center border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-0.5 py-0.5 sm:justify-between sm:px-2">
            <span className="hidden text-[var(--px-muted)] sm:inline">生命</span>
            <span className="flex items-center gap-0.5">
              {[0, 1, 2].map((idx) => (
                <Heart
                  key={idx}
                  className={`h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5 ${
                    idx < hud.lives ? 'fill-rose-500 text-rose-400' : 'text-slate-700'
                  }`}
                />
              ))}
            </span>
          </div>
          <div className="flex min-w-0 items-center justify-between border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-0.5 py-0.5 sm:px-2">
            <span className="flex shrink-0 items-center gap-1 text-[var(--px-muted)]">
              <Flashlight className="h-3 w-3 shrink-0 text-amber-300" />
              <span className="hidden sm:inline">光锥</span>
            </span>
            <span className="min-w-0 truncate font-mono font-bold text-sky-300">
              {hud.beamDeg}°
            </span>
          </div>
          <div className="flex min-w-0 items-center justify-center border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-0.5 py-0.5 sm:justify-between sm:px-2">
            <span className="hidden text-[var(--px-muted)] sm:inline">星豆</span>
            <span className="min-w-0 truncate font-mono font-bold text-emerald-300">
              {pelletsCollected}/{hud.totalPellets}
            </span>
          </div>
        </div>

        {/* Main 840x560 Ray-Traced Canvas Viewport (Zero-Scroll Proportional Fit in Windowed & Fullscreen!) */}
        <div className="px-arcade-stage relative bg-[#04050d] p-1.5 sm:p-2">
          <div
            className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#05060f] shadow-[4px_4px_0_0_#070412]"
            style={{ '--px-aspect': String(CANVAS_W / CANVAS_H) } as React.CSSProperties}
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="block h-full w-full"
              style={{ imageRendering: 'pixelated' }}
            />

            {/* Active Power Orb Golden Radiance Bar */}
            {hud.powerTimer > 0 && hud.phase === 'playing' && (
              <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 flex items-center gap-2 border-2 border-amber-400 bg-[#1a1106]/94 px-3 py-1 shadow-[3px_3px_0_0_#070412]">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span className="text-[11px] font-extrabold text-amber-200">
                  星光充能 · 追咬影鬼！
                </span>
                <div className="px-bar h-2.5 w-24">
                  <div
                    className="px-bar-fill bg-gradient-to-r from-amber-400 to-yellow-200 transition-all duration-100"
                    style={{ width: `${Math.min(100, (hud.powerTimer / POWER_DURATION) * 100)}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-bold text-amber-100">
                  {hud.powerTimer.toFixed(1)}s
                </span>
              </div>
            )}
          </div>

          {/* Ready / Start Overlay */}
          {hud.phase === 'ready' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#090814]/88 p-3 text-center [@media(max-height:480px)]:p-1.5">
                <div className="px-card my-auto w-full max-w-lg bg-[#0e0c1d]/95 p-4 [@media(max-height:480px)]:max-w-2xl [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-2">
                  <div className="mb-2 flex justify-center [@media(max-height:480px)]:hidden">
                    <PixelArcadeCartridgeIcon id="pacman" size={32} />
                  </div>
                  <div className="flex flex-col items-center [@media(max-height:480px)]:flex-row-reverse [@media(max-height:480px)]:flex-wrap [@media(max-height:480px)]:justify-center [@media(max-height:480px)]:gap-2">
                    <div className="px-plate mb-2 inline-flex items-center gap-1.5 px-3 py-1 text-xs text-amber-200 [@media(max-height:480px)]:mb-0 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px]">
                      <Flashlight className="h-3.5 w-3.5 [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                      192 束实时 2D 光追射线 · 真实墙体动态投影
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-white [@media(max-height:480px)]:text-base">
                      手电筒恐怖吃豆人
                    </h3>
                  </div>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:text-[11px] [@media(max-height:480px)]:leading-snug">
                    带着你的专属像素手电筒潜入幽暗迷宫！墙壁会投下锐利实时阴影，
                    暗影中闪烁的<span className="text-rose-400 font-bold">红/紫鬼眼</span>正在悄悄靠近……
                    吃掉 <span className="text-amber-300 font-bold">★ 星光能量球</span> 点亮全图，反杀影鬼赢取连击高分与丰厚蜜罐币！
                  </p>

                  {/* 5-Stage Reward Curve Preview */}
                  <div className="mt-3.5 flex flex-wrap justify-center gap-1.5 text-[10px] sm:grid sm:grid-cols-5 sm:text-[11px] [@media(max-height:480px)]:mt-1.5 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:text-[10px]">
                    {[
                      { s: 'S1', name: '微光走廊', cone: '135°', coin: '+25 币' },
                      { s: 'S2', name: '迷雾回廊', cone: '118°', coin: '+40 币' },
                      { s: 'S3', name: '午夜迷宫', cone: '104°', coin: '+60 币' },
                      { s: 'S4', name: '猩红地窖', cone: '92° 极速', coin: '+85 币' },
                      { s: 'S5+', name: '暗影深渊', cone: '84° 极速', coin: '+110 币' },
                    ].map((item) => (
                      <div
                        key={item.s}
                        className="min-w-[84px] flex-1 basis-[calc(33.33%-6px)] border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-1.5 sm:min-w-0 sm:basis-auto [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:py-0.5"
                      >
                        <div className="[@media(max-height:480px)]:flex [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-center [@media(max-height:480px)]:gap-1">
                          <div className="shrink-0 font-black text-indigo-200">{item.s}</div>
                          <div className="truncate text-slate-300">{item.name}</div>
                        </div>
                        <div className="[@media(max-height:480px)]:flex [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-center [@media(max-height:480px)]:gap-1">
                          <div className="whitespace-nowrap font-mono text-sky-300">{item.cone}</div>
                          <div className="whitespace-nowrap font-bold text-amber-300">{item.coin}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!mutedRef.current) soundEngine.playClick();
                      const w = worldRef.current;
                      if (w) {
                        w.phase = 'playing';
                        syncHudFromWorld(w);
                      }
                    }}
                    className="px-btn px-btn-accent mt-4 px-6 py-2.5 text-sm [@media(max-height:480px)]:mt-2 [@media(max-height:480px)]:py-1.5 [@media(max-height:480px)]:text-xs"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      开启光追探险
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                        {' '}(WASD / 方向键)
                      </span>
                    </span>
                  </button>
                </div>
              </div>
            )}

          {/* Paused Overlay */}
          {hud.phase === 'paused' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#090814]/88 p-3">
                <div className="px-card my-auto w-full max-w-md bg-[#0e0c1d]/96 px-6 py-4 text-center">
                  <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center border-2 border-[#1c1018] bg-[#1b1130] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <Pause className="h-6 w-6 text-amber-200" />
                  </div>
                  <h3 className="text-lg font-black tracking-wide text-amber-200">游戏已暂停</h3>
                  <p className="mt-1 hidden font-mono text-[11px] font-bold text-slate-300 md:block [@media(pointer:coarse)]:hidden">
                    [P / Space] 继续 · [R] 重开
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Stage {hud.stage} · {hud.stageName} · 得分 {hud.score.toLocaleString()}
                  </p>
                  <div className="mt-4 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={togglePause}
                      className="px-btn px-btn-accent px-4 py-2 text-xs"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>
                        继续游戏
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          {' '}[P / Space]
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!mutedRef.current) soundEngine.playClick();
                        initFreshGame(true);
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
            <div className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#090814]/88 p-3">
                <div className="px-card my-auto w-full max-w-md bg-[#0e0c1d]/95 px-6 py-4 text-center">
                  <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center border-2 border-[#1c1018] bg-[#1b1130] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <PixelUiIcon name="sparkle" size={28} />
                  </div>
                  <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
                    Stage {hud.stage} Cleared!
                  </div>
                  <h3 className="mt-1 text-2xl font-black text-white">
                    {hud.stageName} 通关！
                  </h3>
                  {hud.lastStageRewardFailed ? (
                    <div className="px-plate mt-3 inline-flex items-center gap-2 border-rose-400/80 bg-rose-950/70 px-4 py-2 text-xs font-bold text-rose-200">
                      <PixelUiIcon name="warning" size={14} />
                      <span>通关奖励入账失败（本地存储受限，请稍后重试）</span>
                    </div>
                  ) : (
                    <div className="px-plate mt-3 inline-flex items-center gap-2 px-4 py-2 text-base text-amber-200">
                      <span>通关奖励已入账</span>
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <span>+{hud.lastStageReward}</span>
                        <PixelUiIcon name="honey" size={14} />
                      </span>
                    </div>
                  )}
                  <p className="mt-2.5 text-xs text-slate-300">
                    下一关：<span className="font-bold text-violet-300">{getStageConfig(hud.stage + 1).name}</span> —{' '}
                    {getStageConfig(hud.stage + 1).subtitle}
                  </p>
                  <button
                    type="button"
                    onClick={advanceToNextStage}
                    className="px-btn px-btn-accent mt-4 px-6 py-2.5 text-sm"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      进入 Stage {hud.stage + 1}
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (Space)</span>
                    </span>
                  </button>
                </div>
              </div>
            )}

          {/* Game Over Overlay */}
          {hud.phase === 'gameover' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#090814]/90 p-3">
                <div className="px-card my-auto w-full max-w-md bg-[#120b1d]/96 px-5 py-4 text-center">
                  <div className="flex items-center justify-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#1c1018] bg-[#3a1220] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <PixelUiIcon name="skull" size={24} />
                    </div>
                    <div className="text-left">
                      <h3 className="text-xl font-black leading-tight text-rose-300">手电筒熄灭了…</h3>
                      <p className="text-[11px] text-slate-400">
                        止步于 Stage {hud.stage} · {hud.stageName}
                      </p>
                    </div>
                  </div>

                  {/* Honor Grade Medal + New Record Badge */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                    <div
                      className={`inline-flex items-center gap-1.5 border-2 px-2.5 py-1 shadow-[inset_1px_1px_0_rgba(255,255,255,0.22),2px_2px_0_#070412] ${honorGrade.badgeClass}`}
                    >
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center border-2 font-mono text-sm font-black leading-none ${honorGrade.letterClass}`}
                      >
                        {honorGrade.grade}
                      </span>
                      <span className="text-xs font-black tracking-wide">
                        评级 {honorGrade.grade} · {honorGrade.title}
                      </span>
                    </div>
                    {hud.isNewRecord && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-2.5 py-1 text-xs font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] p-2">
                      <div className="text-slate-400">本局得分</div>
                      <div className="mt-0.5 font-mono text-lg font-black text-amber-300">
                        {hud.score}
                      </div>
                    </div>
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] p-2">
                      <div className="text-slate-400">历史最高</div>
                      <div className="mt-0.5 font-mono text-lg font-black text-yellow-200">
                        {hud.bestScore}
                      </div>
                    </div>
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] p-2">
                      <div className="text-slate-400">吞噬影鬼</div>
                      <div className="mt-0.5 font-mono text-base font-black text-sky-300">
                        {hud.ghostsEatenTotal} 只
                      </div>
                    </div>
                    <div className="border-2 border-amber-500/70 bg-amber-950/60 p-2">
                      <div className="text-amber-200/80">本局蜜罐币</div>
                      <div className="mt-0.5 inline-flex items-center justify-center gap-1 font-mono text-base font-black text-amber-300">
                        <span>+{hud.coinsEarnedRun}</span>
                        <PixelUiIcon name="honey" size={14} />
                      </div>
                    </div>
                  </div>

                  {(hud.bestRecordSaveFailed || hud.lastStageRewardFailed) && (
                    <div
                      role="alert"
                      className="mt-2.5 border border-rose-400/70 bg-rose-950/75 px-3 py-1.5 text-[11px] font-bold text-rose-200"
                    >
                      × 浏览器存储空间不足，本局最高纪录或部分蜜罐币未能保存，请释放空间后重试。
                    </div>
                  )}

                  <div className="mt-3.5 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!mutedRef.current) soundEngine.playClick();
                        initFreshGame(true);
                      }}
                      className="px-btn px-btn-accent px-5 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        再来一局
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          {' '}[Space / R]
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!mutedRef.current) soundEngine.playClick();
                        onClose();
                      }}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      返回小镇
                    </button>
                  </div>
                </div>
              </div>
            )}
        </div>

        {/* Slim Bottom Controls Bar (D-Pad shown only on touch/small screens so desktop gets full maze!) */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5 [@media(max-height:480px)]:py-0.5 ${
            hud.phase !== 'playing' ? '[@media(max-height:480px)]:hidden' : ''
          }`}
        >
          <div className="hidden flex-wrap items-center gap-2 text-xs text-[var(--px-muted)] md:flex [@media(pointer:coarse)]:hidden">
            <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-slate-200">
              WASD / ↑↓←→
            </span>
            <span>移动</span>
            <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-slate-200">
              P / Space
            </span>
            <span>暂停</span>
            <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-slate-200">
              R
            </span>
            <span>暂停/结算重开</span>
            <span className="hidden text-amber-300/90 sm:inline">· 吃星光球 7 秒内反杀影鬼</span>
            {hud.warpOpen && (
              <span className="font-bold text-violet-300">· 左右隧道已通</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--px-muted)] md:hidden [@media(pointer:coarse)]:flex">
            <span className="[@media(max-height:480px)]:hidden">使用右侧方向键移动 · 吃星光球反杀影鬼</span>
            {hud.warpOpen && (
              <span className="font-bold text-violet-300">· 左右隧道已通</span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              setShowTouchPad((prev) => !prev);
            }}
            className="px-btn hidden shrink-0 px-2 py-0.5 text-[10px] [@media(pointer:fine)]:inline-flex"
            title="显示或隐藏屏幕方向键"
          >
            {showTouchPad ? '隐藏方向键' : '触控方向键'}
          </button>

          {/* Clickable / Touch On-Screen D-Pad (Hidden by default on desktop pointer:fine; auto on touch) */}
          <div
            className={
              showTouchPad
                ? 'flex items-center gap-1 select-none'
                : 'hidden items-center gap-1 select-none [@media(pointer:coarse)]:flex'
            }
          >
            <div className="grid grid-cols-3 gap-1">
              <div />
              <button
                type="button"
                aria-label="向上移动"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  queueDirection('up');
                }}
                className="px-btn h-10 w-10 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7 touch-none select-none p-0"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <div />
              <button
                type="button"
                aria-label="向左移动"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  queueDirection('left');
                }}
                className="px-btn h-10 w-10 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7 touch-none select-none p-0"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="向下移动"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  queueDirection('down');
                }}
                className="px-btn h-10 w-10 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7 touch-none select-none p-0"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="向右移动"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  queueDirection('right');
                }}
                className="px-btn h-10 w-10 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7 touch-none select-none p-0"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
