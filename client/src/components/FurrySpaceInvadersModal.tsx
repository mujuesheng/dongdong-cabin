import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Heart,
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
import type { CharacterConfig } from '../lib/character';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { StorySpeakerPortrait, resolvePlayerPortraitSpeakerId } from './PixelPortrait';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { shadeHex } from '../lib/pixelRenderer';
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

const CANVAS_W = 560;
const CANVAS_H = 520;

const PLAYER_MIN_X = 24;
const PLAYER_MAX_X = CANVAS_W - 24;
const PLAYER_MIN_Y = 96;
const PLAYER_MAX_Y = CANVAS_H - 28;
const PLAYER_START_X = CANVAS_W / 2;
const PLAYER_START_Y = CANVAS_H - 64;
const PLAYER_KEY_SPEED = 320;
const PLAYER_HITBOX_R = 4.5;

const STARTING_LIVES = 3;
const MAX_LIVES = 5;
const STARTING_BOMBS = 2;
const MAX_BOMBS = 5;
const LASER_DURATION_SEC = 9;

const BEST_STORAGE_KEY = 'dongdong_galaga_best_v1';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type GamePhase = 'ready' | 'playing' | 'paused' | 'victory' | 'gameover';
type PowerUpKind = 'spread' | 'laser' | 'shield' | 'wingman';
type EnemyKind = 'slime' | 'bee' | 'cruiser' | 'prismDrone' | 'phantom' | 'boss';

interface GalagaBestRecord {
  bestScore: number;
  maxWave: number;
}

interface WaveMeta {
  index: number; // 0..4
  number: number; // 1..5
  icon: PixelUiIconName;
  name: string;
  subtitle: string;
  clearCoins: number;
  accent: string;
  nebulaA: string;
  nebulaB: string;
}

interface StarParticle {
  x: number;
  y: number;
  speed: number;
  size: number;
  color: string;
  layer: 0 | 1 | 2;
  twinklePhase: number;
}

interface PlayerBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  piercing: boolean;
  isWingman: boolean;
  w: number;
  h: number;
  color: string;
  core: string;
  hitIds?: Set<number>;
}

interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  ringColor: string;
  coreColor: string;
  age: number;
}

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  points: number;
  homeX: number;
  homeY: number;
  enterProgress: number;
  spawnX: number;
  spawnY: number;
  phaseOffset: number;
  fireTimer: number;
  hitFlash: number;
  // Bee dive behavior
  state: 'entering' | 'formation' | 'telegraph' | 'diving' | 'returning' | 'teleporting';
  stateTimer: number;
  diveStartX: number;
  diveStartY: number;
  diveTargetX: number;
  // Phantom teleport destination
  teleX: number;
  teleY: number;
  // Boss state
  bossPhase: 1 | 2;
  bossPatternIdx: number;
  bossBurstCount: number;
  bossSpiralAngle: number;
  bossEscortTimer: number;
  bossSupplyTimer: number;
  bossDir: number;
}

interface PowerUpDrop {
  id: number;
  kind: PowerUpKind;
  x: number;
  y: number;
  vy: number;
  age: number;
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
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  core: string;
  life: number;
  maxLife: number;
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

interface HudSnapshot {
  phase: GamePhase;
  waveNumber: number;
  score: number;
  isNewRecord: boolean;
  lives: number;
  bombs: number;
  combo: number;
  maxCombo: number;
  shotLevel: number;
  laserTimer: number;
  hasShield: boolean;
  wingmen: number;
  enemiesRemaining: number;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2;
  sessionCoins: number;
  lastRewardCoins: number;
  victoryClearedWave: number;
  creditFailed: boolean;
  storageWarning: boolean;
}

// ---------------------------------------------------------------------------
// Static Metadata
// ---------------------------------------------------------------------------

const WAVES: readonly WaveMeta[] = [
  {
    index: 0,
    number: 1,
    icon: 'firework',
    name: '史莱姆星舰先锋',
    subtitle: '轻松热身 · 缓速单发红环弹',
    clearCoins: 15,
    accent: '#34d399',
    nebulaA: 'rgba(16, 185, 129, 0.08)',
    nebulaB: 'rgba(56, 189, 248, 0.07)',
  },
  {
    index: 1,
    number: 2,
    icon: 'honey',
    name: '机械蜂群编队',
    subtitle: '俯冲突袭 · 三向扇形散弹',
    clearCoins: 25,
    accent: '#fbbf24',
    nebulaA: 'rgba(245, 158, 11, 0.09)',
    nebulaB: 'rgba(244, 63, 94, 0.06)',
  },
  {
    index: 2,
    number: 3,
    icon: 'fortune',
    name: '晶辉棱镜巡洋舰',
    subtitle: '重甲巡洋 · 放射星芒弹环',
    clearCoins: 35,
    accent: '#c084fc',
    nebulaA: 'rgba(168, 85, 247, 0.10)',
    nebulaB: 'rgba(56, 189, 248, 0.07)',
  },
  {
    index: 3,
    number: 4,
    icon: 'sparkle',
    name: '赛博幽灵舰队',
    subtitle: '闪现侧翼 · 锁定双发脉冲',
    clearCoins: 50,
    accent: '#38bdf8',
    nebulaA: 'rgba(14, 165, 233, 0.10)',
    nebulaB: 'rgba(236, 72, 153, 0.07)',
  },
  {
    index: 4,
    number: 5,
    icon: 'crown',
    name: '暗影巨舰母体 Boss',
    subtitle: '多炮塔无畏母舰 · 双阶段弹幕',
    clearCoins: 100,
    accent: '#f43f5e',
    nebulaA: 'rgba(225, 29, 72, 0.11)',
    nebulaB: 'rgba(124, 58, 237, 0.10)',
  },
] as const;

const POWERUP_META: Readonly<
  Record<
    PowerUpKind,
    { icon: PixelUiIconName; label: string; short: string; color: string; light: string; desc: string }
  >
> = {
  spread: {
    icon: 'bow',
    label: '三向散射',
    short: '散射升级',
    color: '#f59e0b',
    light: '#fde68a',
    desc: '主炮火力 Lv.1→3',
  },
  laser: {
    icon: 'sparkle',
    label: '贯通脉冲',
    short: '脉冲激光',
    color: '#06b6d4',
    light: '#a5f3fc',
    desc: '9秒高速贯通炮',
  },
  shield: {
    icon: 'shield',
    label: '星光护盾',
    short: '星光护盾',
    color: '#10b981',
    light: '#a7f3d0',
    desc: '无伤抵挡1次命中',
  },
  wingman: {
    icon: 'paw',
    label: '福瑞僚机',
    short: '福瑞僚机',
    color: '#ec4899',
    light: '#fbcfe8',
    desc: '召唤环绕双弹僚机',
  },
};

const POWERUP_LIST: readonly PowerUpKind[] = ['spread', 'laser', 'shield', 'wingman'];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface ArcadeHonorGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  badgeClass: string;
  letterClass: string;
}

function getInvadersHonorGrade(score: number): ArcadeHonorGrade {
  if (score >= 18000) {
    return {
      grade: 'S',
      title: '星穹王牌',
      badgeClass: 'border-amber-300 bg-[#3a2408] text-amber-200',
      letterClass: 'border-amber-200 bg-amber-400 text-[#1c1004]',
    };
  }
  if (score >= 10000) {
    return {
      grade: 'A',
      title: '精英机师',
      badgeClass: 'border-cyan-300 bg-[#0b2638] text-cyan-200',
      letterClass: 'border-cyan-200 bg-cyan-400 text-[#051824]',
    };
  }
  if (score >= 4500) {
    return {
      grade: 'B',
      title: '巡航卫士',
      badgeClass: 'border-emerald-400 bg-[#0a2b20] text-emerald-200',
      letterClass: 'border-emerald-200 bg-emerald-400 text-[#041a12]',
    };
  }
  return {
    grade: 'C',
    title: '新兵出击',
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
  return v < min ? min : v > max ? max : v;
}

function snap2(v: number): number {
  return Math.round(v / 2) * 2;
}

function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function getWaveMeta(waveNumber: number): WaveMeta {
  const idx = (Math.max(1, waveNumber) - 1) % WAVES.length;
  return WAVES[idx];
}

function getWaveLoop(waveNumber: number): number {
  return Math.floor((Math.max(1, waveNumber) - 1) / WAVES.length);
}

function getWaveClearCoins(waveNumber: number): number {
  const meta = getWaveMeta(waveNumber);
  const loop = getWaveLoop(waveNumber);
  return Math.min(100, meta.clearCoins + loop * 10);
}

function loadBestRecord(): GalagaBestRecord {
  try {
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { bestScore: 0, maxWave: 1 };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { bestScore: 0, maxWave: 1 };
    }
    const rec = parsed as Record<string, unknown>;
    const bestScoreVal = Object.prototype.hasOwnProperty.call(rec, 'bestScore') ? rec.bestScore : undefined;
    const maxWaveVal = Object.prototype.hasOwnProperty.call(rec, 'maxWave') ? rec.maxWave : undefined;
    return {
      bestScore:
        typeof bestScoreVal === 'number' && Number.isFinite(bestScoreVal)
          ? Math.max(0, Math.floor(bestScoreVal))
          : 0,
      maxWave:
        typeof maxWaveVal === 'number' && Number.isFinite(maxWaveVal)
          ? Math.max(1, Math.floor(maxWaveVal))
          : 1,
    };
  } catch {
    return { bestScore: 0, maxWave: 1 };
  }
}

function saveBestRecord(rec: GalagaBestRecord): boolean {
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
    // ignore storage errors
    return false;
  }
}

function createParallaxStars(): StarParticle[] {
  const stars: StarParticle[] = [];
  const layerConfigs: ReadonlyArray<{
    layer: 0 | 1 | 2;
    count: number;
    speedMin: number;
    speedMax: number;
    size: number;
    palette: readonly string[];
  }> = [
    { layer: 0, count: 44, speedMin: 18, speedMax: 34, size: 2, palette: ['#334155', '#475569', '#64748b'] },
    { layer: 1, count: 28, speedMin: 48, speedMax: 78, size: 2, palette: ['#94a3b8', '#bae6fd', '#ddd6fe'] },
    { layer: 2, count: 14, speedMin: 105, speedMax: 155, size: 3, palette: ['#f8fafc', '#fef08a', '#67e8f9', '#f9a8d4'] },
  ];

  for (const cfg of layerConfigs) {
    for (let i = 0; i < cfg.count; i++) {
      stars.push({
        x: Math.random() * CANVAS_W,
        y: Math.random() * CANVAS_H,
        speed: cfg.speedMin + Math.random() * (cfg.speedMax - cfg.speedMin),
        size: cfg.size,
        color: cfg.palette[i % cfg.palette.length],
        layer: cfg.layer,
        twinklePhase: Math.random() * Math.PI * 2,
      });
    }
  }
  return stars;
}

function rollPowerUpKind(shotLevel: number, hasShield: boolean, wingmen: number): PowerUpKind {
  const weights: Array<{ kind: PowerUpKind; w: number }> = [
    { kind: 'spread', w: shotLevel < 3 ? 34 : 14 },
    { kind: 'laser', w: 28 },
    { kind: 'shield', w: hasShield ? 12 : 28 },
    { kind: 'wingman', w: wingmen < 2 ? 28 : 12 },
  ];
  const total = weights.reduce((acc, item) => acc + item.w, 0);
  let r = Math.random() * total;
  for (const item of weights) {
    r -= item.w;
    if (r <= 0) return item.kind;
  }
  return 'laser';
}

function buildWaveEnemies(waveNumber: number, allocId: () => number): Enemy[] {
  const archetype = (Math.max(1, waveNumber) - 1) % 5;
  const loop = getWaveLoop(waveNumber);
  const hpScale = 1 + loop * 0.45;
  const enemies: Enemy[] = [];

  const makeEnemy = (
    kind: EnemyKind,
    homeX: number,
    homeY: number,
    w: number,
    h: number,
    baseHp: number,
    points: number,
    spawnX: number,
    spawnY: number,
    fireDelay: number
  ): Enemy => {
    const hp = Math.max(1, Math.round(baseHp * hpScale));
    return {
      id: allocId(),
      kind,
      x: spawnX,
      y: spawnY,
      w,
      h,
      hp,
      maxHp: hp,
      points,
      homeX,
      homeY,
      enterProgress: 0,
      spawnX,
      spawnY,
      phaseOffset: Math.random() * Math.PI * 2,
      fireTimer: fireDelay,
      hitFlash: 0,
      state: 'entering',
      stateTimer: 1.5 + Math.random() * 2.5,
      diveStartX: homeX,
      diveStartY: homeY,
      diveTargetX: CANVAS_W / 2,
      teleX: homeX,
      teleY: homeY,
      bossPhase: 1,
      bossPatternIdx: 0,
      bossBurstCount: 0,
      bossSpiralAngle: 0,
      bossEscortTimer: 7.5,
      bossSupplyTimer: 11,
      bossDir: 1,
    };
  };

  if (archetype === 0) {
    // Wave 1: 史莱姆星舰先锋 (3 rows x 6 cols, friendly warm-up)
    const cols = 6;
    const rows = 3;
    const spacingX = 64;
    const spacingY = 44;
    const startX = (CANVAS_W - (cols - 1) * spacingX) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hx = startX + c * spacingX;
        const hy = 72 + r * spacingY;
        const sx = hx + (c < cols / 2 ? -90 : 90);
        const sy = -40 - r * 36 - Math.abs(c - 2.5) * 14;
        enemies.push(
          makeEnemy('slime', hx, hy, 28, 22, r === 0 ? 3 : 2, 120, sx, sy, 1.4 + Math.random() * 2.4)
        );
      }
    }
  } else if (archetype === 1) {
    // Wave 2: 机械蜂群编队 (V-wing diving scouts + slime escorts)
    const beePositions: Array<[number, number]> = [
      [110, 74], [190, 62], [280, 56], [370, 62], [450, 74],
      [150, 112], [235, 102], [325, 102], [410, 112],
      [195, 148], [280, 142], [365, 148],
    ];
    beePositions.forEach(([hx, hy], idx) => {
      const fromLeft = idx % 2 === 0;
      enemies.push(
        makeEnemy(
          'bee',
          hx,
          hy,
          28,
          24,
          idx < 5 ? 4 : 3,
          180,
          fromLeft ? -30 - idx * 14 : CANVAS_W + 30 + idx * 14,
          hy - 50,
          1.4 + Math.random() * 2.1
        )
      );
    });
    // Bottom wing guard slimes
    for (let i = 0; i < 4; i++) {
      const hx = 115 + i * 110;
      const hy = 186;
      enemies.push(makeEnemy('slime', hx, hy, 28, 22, 3, 130, hx, -50 - i * 18, 1.8 + Math.random() * 1.8));
    }
  } else if (archetype === 2) {
    // Wave 3: 晶辉棱镜巡洋舰 (3 Armored Prism Cruisers + 8 Crystal Drones)
    const cruiserX = [130, 280, 430];
    cruiserX.forEach((hx, i) => {
      enemies.push(
        makeEnemy('cruiser', hx, 86 + (i === 1 ? -14 : 8), 44, 30, 12, 420, hx, -60 - i * 24, 1.7 + i * 0.55)
      );
    });
    const droneCoords: Array<[number, number]> = [
      [84, 138], [176, 138], [234, 130], [326, 130], [384, 138], [476, 138],
      [205, 174], [355, 174],
    ];
    droneCoords.forEach(([hx, hy], idx) => {
      enemies.push(
        makeEnemy(
          'prismDrone',
          hx,
          hy,
          24,
          24,
          4,
          200,
          hx + (idx % 2 === 0 ? -70 : 70),
          -40 - idx * 14,
          1.5 + Math.random() * 2.2
        )
      );
    });
  } else if (archetype === 3) {
    // Wave 4: 赛博幽灵舰队 (8 Teleporting Phantoms + 2 Flanking Prism Cruisers)
    enemies.push(makeEnemy('cruiser', 180, 74, 44, 30, 14, 460, 180, -64, 1.6));
    enemies.push(makeEnemy('cruiser', 380, 74, 44, 30, 14, 460, 380, -64, 2.2));
    const phantomCoords: Array<[number, number]> = [
      [88, 118], [164, 128], [242, 116], [318, 116], [396, 128], [472, 118],
      [196, 166], [364, 166],
    ];
    phantomCoords.forEach(([hx, hy], idx) => {
      enemies.push(
        makeEnemy(
          'phantom',
          hx,
          hy,
          30,
          24,
          5,
          260,
          hx,
          -44 - idx * 18,
          1.4 + Math.random() * 1.9
        )
      );
    });
  } else {
    // Wave 5 (and 10, 15...): 暗影巨舰母体 Boss
    const bossHp = Math.round((135 + loop * 65));
    const boss = makeEnemy(
      'boss',
      CANVAS_W / 2,
      104,
      208,
      74,
      bossHp,
      3000 + loop * 1200,
      CANVAS_W / 2,
      -96,
      1.6
    );
    boss.hp = bossHp;
    boss.maxHp = bossHp;
    enemies.push(boss);
  }

  return enemies;
}

// ---------------------------------------------------------------------------
// Pixel Art Canvas Renderers (ZERO blur shadows!)
// ---------------------------------------------------------------------------

const spaceInvadersBgGradCache = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();

function getCachedSpaceInvadersBgGrad(ctx: CanvasRenderingContext2D): CanvasGradient {
  let grad = spaceInvadersBgGradCache.get(ctx);
  if (!grad) {
    grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, '#050816');
    grad.addColorStop(0.52, '#0a0f29');
    grad.addColorStop(1, '#120b28');
    spaceInvadersBgGradCache.set(ctx, grad);
  }
  return grad;
}

function drawNebulaAndStars(
  ctx: CanvasRenderingContext2D,
  stars: StarParticle[],
  waveMeta: WaveMeta,
  nowSec: number
): void {
  // Deep starlight space background gradient
  ctx.fillStyle = getCachedSpaceInvadersBgGrad(ctx);
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Stepped pixel nebula bands (slowly scrolling vertically)
  const driftA = (nowSec * 14) % (CANVAS_H + 180);
  const driftB = (nowSec * 22 + 240) % (CANVAS_H + 180);
  for (let i = 0; i < 6; i++) {
    const bandY = Math.round(((driftA + i * 28) % (CANVAS_H + 160)) - 90);
    const bandX = Math.round(40 + Math.sin(i * 1.1 + nowSec * 0.25) * 44);
    ctx.fillStyle = waveMeta.nebulaA;
    ctx.fillRect(bandX, bandY, 260 + (i % 3) * 48, 16);
  }
  for (let i = 0; i < 5; i++) {
    const bandY = Math.round(((driftB + i * 32) % (CANVAS_H + 160)) - 90);
    const bandX = Math.round(210 + Math.cos(i * 0.9 + nowSec * 0.2) * 52);
    ctx.fillStyle = waveMeta.nebulaB;
    ctx.fillRect(bandX, bandY, 240 + (i % 2) * 60, 14);
  }

  // Subtle retro pixel scan grid at bottom horizon
  ctx.fillStyle = 'rgba(56, 189, 248, 0.045)';
  for (let y = 0; y < CANVAS_H; y += 32) {
    ctx.fillRect(0, y, CANVAS_W, 1);
  }

  // 3-layer parallax pixel starfield
  for (const st of stars) {
    const sx = snap2(st.x);
    const sy = snap2(st.y);
    const twinkle = Math.sin(nowSec * (2.6 + st.layer * 1.4) + st.twinklePhase);
    if (st.layer === 0 && twinkle < -0.55) continue;
    ctx.fillStyle = st.color;
    if (st.layer === 2) {
      // Fast foreground star streak
      ctx.fillRect(sx, sy, 2, 6);
      if (twinkle > 0.35) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 2, sy + 2, 6, 2);
      }
    } else if (st.layer === 1 && twinkle > 0.6) {
      ctx.fillRect(sx - 1, sy, 4, 2);
      ctx.fillRect(sx, sy - 1, 2, 4);
    } else {
      ctx.fillRect(sx, sy, st.size, st.size);
    }
  }
}

function drawFurryFighter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  character: CharacterConfig,
  hasShield: boolean,
  laserActive: boolean,
  invulnTimer: number,
  nowSec: number
): void {
  if (invulnTimer > 0 && Math.floor(nowSec * 20) % 2 === 0) {
    return;
  }

  const cx = snap2(x);
  const cy = snap2(y);
  const fur = character.hairColor || '#f97316';
  const furLight = shadeHex(fur, 0.26);
  const furDark = shadeHex(fur, -0.3);
  const innerEar = character.skinColor || '#fed7aa';
  const hull = character.outfitColor || '#38bdf8';
  const hullLight = shadeHex(hull, 0.28);
  const hullDark = shadeHex(hull, -0.32);
  const outline = '#0f172a';
  const flameTick = Math.floor(nowSec * 24) % 3;

  // Starlight Shield aura ring (layered pixel steps)
  if (hasShield) {
    const pulse = Math.sin(nowSec * 7) > 0 ? 1 : 0;
    const r = 24 + pulse * 2;
    const pts = 20;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2 + nowSec * 1.6;
      const sx = snap2(cx + Math.cos(a) * r);
      const sy = snap2(cy + Math.sin(a) * r);
      pxRect(ctx, sx - 2, sy - 2, 4, 4, i % 2 === 0 ? '#34d399' : '#67e8f9');
      if (i % 4 === 0) {
        pxRect(ctx, sx, sy, 2, 2, '#ffffff');
      }
    }
  }

  // Twin glowing pixel thruster flames
  const flameLen = 10 + flameTick * 4;
  for (const side of [-1, 1]) {
    const tx = cx + side * 6;
    pxRect(ctx, tx - 3, cy + 12, 6, flameLen, '#f97316');
    pxRect(ctx, tx - 2, cy + 12, 4, flameLen - 3, laserActive ? '#38bdf8' : '#fde047');
    pxRect(ctx, tx - 1, cy + 12, 2, Math.max(4, flameLen - 6), '#ffffff');
  }

  // Swept wing dark outline
  pxRect(ctx, cx - 20, cy + 2, 40, 10, outline);
  pxRect(ctx, cx - 14, cy - 4, 28, 16, outline);
  pxRect(ctx, cx - 8, cy - 14, 16, 28, outline);
  pxRect(ctx, cx - 4, cy - 20, 8, 8, outline);

  // Cute Furry Ear-Wings (species tuned: bunny long ears, bear round ears, fox/cat/wolf pointed ear-wings!)
  const isBunny = character.species === 'bunny';
  const isBear = character.species === 'bear';

  for (const side of [-1, 1]) {
    const ex = cx + side * 12;
    if (isBunny) {
      // Tall swept bunny ear-wings
      pxRect(ctx, ex - 4, cy - 16, 8, 18, outline);
      pxRect(ctx, ex - 2, cy - 14, 4, 14, fur);
      pxRect(ctx, ex - 1, cy - 10, 2, 8, innerEar);
    } else if (isBear) {
      // Rounded bear ear-pods on wings
      pxRect(ctx, ex - 5, cy - 8, 10, 10, outline);
      pxRect(ctx, ex - 3, cy - 6, 6, 6, fur);
      pxRect(ctx, ex - 1, cy - 4, 2, 2, innerEar);
    } else {
      // Classic fox / cat / wolf pointed ear-wings!
      pxRect(ctx, ex - 5, cy - 10, 10, 12, outline);
      pxRect(ctx, ex - 3 + (side > 0 ? 1 : -1), cy - 14, 6, 6, outline);
      pxRect(ctx, ex - 3, cy - 8, 6, 10, fur);
      pxRect(ctx, ex - 2 + (side > 0 ? 1 : -1), cy - 12, 4, 6, furLight);
      pxRect(ctx, ex - 1, cy - 6, 2, 5, innerEar);
    }
  }

  // Main swept hull wings (character.outfitColor)
  pxRect(ctx, cx - 18, cy + 4, 36, 6, hullDark);
  pxRect(ctx, cx - 16, cy + 2, 32, 6, hull);
  pxRect(ctx, cx - 12, cy - 2, 24, 10, hull);
  pxRect(ctx, cx - 6, cy - 12, 12, 22, hullLight);
  pxRect(ctx, cx - 2, cy - 18, 4, 8, laserActive ? '#a5f3fc' : '#f8fafc');

  // Wingtip cannon pods
  pxRect(ctx, cx - 18, cy - 2, 4, 8, furDark);
  pxRect(ctx, cx + 14, cy - 2, 4, 8, furDark);
  pxRect(ctx, cx - 18, cy - 4, 4, 3, laserActive ? '#67e8f9' : '#fde047');
  pxRect(ctx, cx + 14, cy - 4, 4, 3, laserActive ? '#67e8f9' : '#fde047');

  // Center fuselage stripe & glowing cockpit canopy
  pxRect(ctx, cx - 4, cy - 8, 8, 10, '#0284c7');
  pxRect(ctx, cx - 2, cy - 6, 4, 6, '#7dd3fc');
  pxRect(ctx, cx - 2, cy - 6, 2, 2, '#ffffff');

  // Cute tiny accessory accent on canopy crest
  if (character.accessory === 'crown') {
    pxRect(ctx, cx - 4, cy - 12, 8, 3, '#facc15');
    pxRect(ctx, cx - 4, cy - 14, 2, 2, '#fef08a');
    pxRect(ctx, cx - 1, cy - 14, 2, 2, '#fef08a');
    pxRect(ctx, cx + 2, cy - 14, 2, 2, '#fef08a');
  } else if (character.accessory === 'bow' || character.accessory === 'flower') {
    pxRect(ctx, cx - 3, cy - 11, 6, 2, '#f472b6');
    pxRect(ctx, cx - 1, cy - 12, 2, 4, '#fde047');
  }

  // Precision shmup hitbox core dot (bright white-cyan pixel diamond)
  pxRect(ctx, cx - 2, cy + 1, 4, 4, '#0f172a');
  pxRect(ctx, cx - 1, cy + 2, 2, 2, '#ffffff');
}

function drawWingmanDrone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  character: CharacterConfig,
  nowSec: number
): void {
  const cx = snap2(x);
  const cy = snap2(y);
  const fur = character.hairColor || '#f97316';
  const accent = character.outfitColor || '#ec4899';
  const flicker = Math.floor(nowSec * 18) % 2;

  // Mini thruster
  pxRect(ctx, cx - 1, cy + 6, 2, 4 + flicker * 2, '#67e8f9');
  // Dark outline
  pxRect(ctx, cx - 6, cy - 5, 12, 11, '#0f172a');
  // Tiny cute ears
  pxRect(ctx, cx - 6, cy - 8, 4, 4, '#0f172a');
  pxRect(ctx, cx + 2, cy - 8, 4, 4, '#0f172a');
  pxRect(ctx, cx - 5, cy - 7, 2, 3, fur);
  pxRect(ctx, cx + 3, cy - 7, 2, 3, fur);
  // Drone body
  pxRect(ctx, cx - 4, cy - 3, 8, 7, accent);
  pxRect(ctx, cx - 2, cy - 2, 4, 3, '#f8fafc');
  // Nose emitter
  pxRect(ctx, cx - 1, cy - 6, 2, 3, '#fde047');
}

function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  nowSec: number
): void {
  const cx = snap2(enemy.x);
  const cy = snap2(enemy.y);
  const flash = enemy.hitFlash > 0;
  const bob = Math.floor(Math.sin(nowSec * 6 + enemy.phaseOffset) * 2);

  // Phantom teleport telegraph reticle
  if (enemy.kind === 'phantom' && enemy.state === 'teleporting') {
    const tx = snap2(enemy.teleX);
    const ty = snap2(enemy.teleY);
    const blink = Math.floor(nowSec * 16) % 2 === 0;
    if (blink) {
      pxRect(ctx, tx - 14, ty - 10, 28, 2, '#38bdf8');
      pxRect(ctx, tx - 14, ty + 8, 28, 2, '#38bdf8');
      pxRect(ctx, tx - 14, ty - 10, 2, 20, '#38bdf8');
      pxRect(ctx, tx + 12, ty - 10, 2, 20, '#38bdf8');
      pxRect(ctx, tx - 2, ty - 2, 4, 4, '#f472b6');
    }
  }

  if (enemy.kind === 'slime') {
    // Cute Pixel Slime Saucer
    const body = flash ? '#ffffff' : '#10b981';
    const hi = flash ? '#ffffff' : '#6ee7b7';
    const saucer = flash ? '#e2e8f0' : '#475569';
    pxRect(ctx, cx - 14, cy - 2 + bob, 28, 10, '#0f172a');
    pxRect(ctx, cx - 10, cy - 10 + bob, 20, 12, '#0f172a');
    // Dome & slime blob
    pxRect(ctx, cx - 8, cy - 8 + bob, 16, 10, body);
    pxRect(ctx, cx - 6, cy - 6 + bob, 6, 4, hi);
    // Cute eyes
    pxRect(ctx, cx - 4, cy - 4 + bob, 2, 3, '#0f172a');
    pxRect(ctx, cx + 2, cy - 4 + bob, 2, 3, '#0f172a');
    // Metallic rim + warning lights
    pxRect(ctx, cx - 12, cy + bob, 24, 6, saucer);
    const lightOn = Math.floor(nowSec * 6 + enemy.id) % 3;
    pxRect(ctx, cx - 8, cy + 2 + bob, 3, 2, lightOn === 0 ? '#facc15' : '#38bdf8');
    pxRect(ctx, cx - 1, cy + 2 + bob, 3, 2, lightOn === 1 ? '#facc15' : '#f43f5e');
    pxRect(ctx, cx + 6, cy + 2 + bob, 3, 2, lightOn === 2 ? '#facc15' : '#38bdf8');
    return;
  }

  if (enemy.kind === 'bee') {
    // Mechanical Diving Wasp Fighter
    const flap = Math.floor(nowSec * 22 + enemy.id) % 2 === 0;
    const isTelegraph = enemy.state === 'telegraph';
    const gold = flash ? '#ffffff' : isTelegraph ? '#fb7185' : '#facc15';
    const stripe = flash ? '#e2e8f0' : '#1e293b';
    // Translucent-look cyan pixel wings
    const wingY = cy - (flap ? 6 : 2);
    pxRect(ctx, cx - 16, wingY, 10, 6, '#38bdf8');
    pxRect(ctx, cx + 6, wingY, 10, 6, '#38bdf8');
    pxRect(ctx, cx - 14, wingY + 1, 6, 2, '#e0f2fe');
    pxRect(ctx, cx + 8, wingY + 1, 6, 2, '#e0f2fe');
    // Body outline + stripes
    pxRect(ctx, cx - 8, cy - 10, 16, 22, '#0f172a');
    pxRect(ctx, cx - 6, cy - 8, 12, 16, gold);
    pxRect(ctx, cx - 6, cy - 3, 12, 3, stripe);
    pxRect(ctx, cx - 6, cy + 3, 12, 3, stripe);
    // Glowing red eyes & stinger
    pxRect(ctx, cx - 4, cy - 6, 2, 2, '#ef4444');
    pxRect(ctx, cx + 2, cy - 6, 2, 2, '#ef4444');
    pxRect(ctx, cx - 2, cy + 10, 4, 4, '#f43f5e');
    return;
  }

  if (enemy.kind === 'prismDrone') {
    // Small crystal escort diamond
    const outer = flash ? '#ffffff' : '#a855f7';
    const inner = flash ? '#ffffff' : '#e9d5ff';
    pxRect(ctx, cx - 10, cy - 6 + bob, 20, 12, '#0f172a');
    pxRect(ctx, cx - 6, cy - 10 + bob, 12, 20, '#0f172a');
    pxRect(ctx, cx - 8, cy - 4 + bob, 16, 8, outer);
    pxRect(ctx, cx - 4, cy - 8 + bob, 8, 16, outer);
    pxRect(ctx, cx - 4, cy - 4 + bob, 8, 8, inner);
    pxRect(ctx, cx - 2, cy - 2 + bob, 4, 4, '#38bdf8');
    return;
  }

  if (enemy.kind === 'cruiser') {
    // Armored Prism Mini-Cruiser
    const hull = flash ? '#ffffff' : '#7c3aed';
    const trim = flash ? '#ffffff' : '#c084fc';
    const core = flash ? '#ffffff' : '#38bdf8';
    pxRect(ctx, cx - 22, cy - 12, 44, 24, '#0f172a');
    pxRect(ctx, cx - 14, cy - 16, 28, 32, '#0f172a');
    // Armored flanks
    pxRect(ctx, cx - 20, cy - 10, 40, 20, hull);
    pxRect(ctx, cx - 16, cy - 8, 32, 4, trim);
    pxRect(ctx, cx - 12, cy - 14, 24, 28, hull);
    // Faceted crystal core
    pxRect(ctx, cx - 6, cy - 6, 12, 12, '#1e1b4b');
    pxRect(ctx, cx - 4, cy - 4, 8, 8, core);
    pxRect(ctx, cx - 2, cy - 2, 4, 4, '#ffffff');
    // Side emitters
    pxRect(ctx, cx - 20, cy + 6, 6, 6, '#f43f5e');
    pxRect(ctx, cx + 14, cy + 6, 6, 6, '#f43f5e');
    // Mini HP bar above armored cruiser
    const ratio = clamp(enemy.hp / enemy.maxHp, 0, 1);
    pxRect(ctx, cx - 18, cy - 21, 36, 4, '#0f172a');
    pxRect(ctx, cx - 17, cy - 20, Math.round(34 * ratio), 2, '#c084fc');
    return;
  }

  if (enemy.kind === 'phantom') {
    // Teleporting Cyber-Phantom Flanker
    const glitchShift = enemy.state === 'teleporting' ? (Math.floor(nowSec * 30) % 2 === 0 ? -3 : 3) : 0;
    const gx = cx + glitchShift;
    const body = flash ? '#ffffff' : '#0284c7';
    const neon = flash ? '#ffffff' : '#38bdf8';
    pxRect(ctx, gx - 14, cy - 10, 28, 18, '#0f172a');
    pxRect(ctx, gx - 12, cy - 8, 24, 14, body);
    pxRect(ctx, gx - 14, cy + 2, 6, 8, neon);
    pxRect(ctx, gx + 8, cy + 2, 6, 8, neon);
    pxRect(ctx, gx - 8, cy - 6, 16, 4, neon);
    // Magenta cyber visor
    pxRect(ctx, gx - 6, cy - 2, 12, 4, '#f43f5e');
    pxRect(ctx, gx - 4, cy - 1, 8, 2, '#fda4af');
    return;
  }

  // Wave 5 Mothership Dreadnought Boss
  const p2 = enemy.bossPhase === 2;
  const hullDark = flash ? '#f8fafc' : p2 ? '#3b0764' : '#1e1b4b';
  const hullMid = flash ? '#ffffff' : p2 ? '#6b21a8' : '#312e81';
  const trim = flash ? '#ffffff' : p2 ? '#f43f5e' : '#818cf8';
  const coreOuter = p2 ? '#ef4444' : '#a855f7';
  const coreInner = p2 ? '#fef08a' : '#67e8f9';
  const pulse = Math.floor(nowSec * (p2 ? 14 : 7)) % 2 === 0;

  // Massive dreadnought silhouette outline
  pxRect(ctx, cx - 104, cy - 24, 208, 44, '#090d1e');
  pxRect(ctx, cx - 72, cy - 36, 144, 68, '#090d1e');
  pxRect(ctx, cx - 34, cy - 40, 68, 78, '#090d1e');

  // Armored wing decks
  pxRect(ctx, cx - 100, cy - 20, 200, 36, hullDark);
  pxRect(ctx, cx - 94, cy - 16, 188, 26, hullMid);
  pxRect(ctx, cx - 68, cy - 32, 136, 60, hullMid);

  // Trim energy conduits
  pxRect(ctx, cx - 92, cy - 16, 184, 4, trim);
  pxRect(ctx, cx - 64, cy - 30, 128, 4, trim);
  pxRect(ctx, cx - 86, cy + 8, 52, 4, trim);
  pxRect(ctx, cx + 34, cy + 8, 52, 4, trim);

  // Dreadnought crown spikes on top
  for (let i = -2; i <= 2; i++) {
    pxRect(ctx, cx + i * 16 - 3, cy - 42, 6, 8, p2 ? '#facc15' : '#c084fc');
  }

  // Left & Right Wing Multi-Turrets
  for (const side of [-1, 1]) {
    const tx = cx + side * 72;
    pxRect(ctx, tx - 14, cy + 4, 28, 22, '#0f172a');
    pxRect(ctx, tx - 12, cy + 6, 24, 16, '#334155');
    pxRect(ctx, tx - 8, cy + 8, 16, 10, trim);
    // Twin cannon barrels
    pxRect(ctx, tx - 8, cy + 20, 4, 10, '#94a3b8');
    pxRect(ctx, tx + 4, cy + 20, 4, 10, '#94a3b8');
    pxRect(ctx, tx - 8, cy + 28, 4, 3, pulse ? '#fef08a' : '#f43f5e');
    pxRect(ctx, tx + 4, cy + 28, 4, 3, pulse ? '#fef08a' : '#f43f5e');
  }

  // Central Dreadnought Core Eye
  pxRect(ctx, cx - 22, cy - 16, 44, 40, '#0f172a');
  pxRect(ctx, cx - 18, cy - 12, 36, 32, coreOuter);
  pxRect(ctx, cx - 12, cy - 6, 24, 20, pulse ? '#ffffff' : coreInner);
  pxRect(ctx, cx - 6, cy - 2, 12, 12, p2 ? '#dc2626' : '#0284c7');
  pxRect(ctx, cx - 2, cy + 2, 4, 4, '#ffffff');

  // Lower prow fangs
  pxRect(ctx, cx - 28, cy + 24, 10, 14, trim);
  pxRect(ctx, cx + 18, cy + 24, 10, 14, trim);
}

function drawEnemyBullet(ctx: CanvasRenderingContext2D, b: EnemyBullet, nowSec: number): void {
  const bx = snap2(b.x);
  const by = snap2(b.y);
  const r = Math.max(4, Math.round(b.r));
  const pulse = Math.floor(nowSec * 14 + b.age * 10) % 2 === 0;

  // High-contrast dark rim + bright red alert warning halo + white hot core (ZERO blur shadows!)
  pxRect(ctx, bx - r - 2, by - r, (r + 2) * 2, r * 2, '#1f0710');
  pxRect(ctx, bx - r, by - r - 2, r * 2, (r + 2) * 2, '#1f0710');

  // Red alert halo ring
  pxRect(ctx, bx - r, by - r, r * 2, r * 2, pulse ? '#ef4444' : b.ringColor);
  pxRect(ctx, bx - r + 1, by - r - 1, (r - 1) * 2, (r + 1) * 2, pulse ? '#f43f5e' : b.ringColor);

  // Inner bright warning core
  const inner = Math.max(2, r - 2);
  pxRect(ctx, bx - inner, by - inner, inner * 2, inner * 2, b.coreColor);
  pxRect(ctx, bx - 1, by - 1, 2, 2, '#ffffff');
}

function drawPowerUpCapsule(ctx: CanvasRenderingContext2D, drop: PowerUpDrop, nowSec: number): void {
  const meta = POWERUP_META[drop.kind];
  const dx = snap2(drop.x);
  const dy = snap2(drop.y);
  const pulse = Math.sin(nowSec * 8 + drop.age * 4) > 0;

  // Crisp pixel octagonal badge with pulsing border
  pxRect(ctx, dx - 12, dy - 10, 24, 20, '#0f172a');
  pxRect(ctx, dx - 10, dy - 12, 20, 24, '#0f172a');
  pxRect(ctx, dx - 10, dy - 8, 20, 16, pulse ? meta.light : meta.color);
  pxRect(ctx, dx - 8, dy - 10, 16, 20, meta.color);
  pxRect(ctx, dx - 6, dy - 6, 12, 12, '#0f172a');

  // Icon glyph
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const sym =
    drop.kind === 'spread'
      ? 'W'
      : drop.kind === 'laser'
        ? 'L'
        : drop.kind === 'shield'
          ? 'S'
          : 'P';
  ctx.fillText(sym, dx, dy + 1);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function FurrySpaceInvadersModal({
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
  const activePointerIdRef = useRef<number | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [autoFire, setAutoFire] = useState(true);
  const autoFireRef = useRef(true);
  const [best, setBest] = useState<GalagaBestRecord>(() => loadBestRecord());
  const bestRef = useRef<GalagaBestRecord>(best);
  const [walletCoins, setWalletCoins] = useState<number>(() => getTownHoneyCoins());

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'ready',
    waveNumber: 1,
    score: 0,
    isNewRecord: false,
    lives: STARTING_LIVES,
    bombs: STARTING_BOMBS,
    combo: 0,
    maxCombo: 0,
    shotLevel: 1,
    laserTimer: 0,
    hasShield: false,
    wingmen: 0,
    enemiesRemaining: 0,
    bossHp: 0,
    bossMaxHp: 0,
    bossPhase: 1,
    sessionCoins: 0,
    lastRewardCoins: 0,
    victoryClearedWave: 5,
    creditFailed: false,
    storageWarning: false,
  });

  const stateRef = useRef({
    phase: 'ready' as GamePhase,
    phaseEnteredAt: 0,
    waveNumber: 1,
    score: 0,
    previousBest: best.bestScore,
    recordPersisted: false,
    creditFailed: false,
    storageWarning: false,
    lives: STARTING_LIVES,
    bombs: STARTING_BOMBS,
    combo: 0,
    maxCombo: 0,
    comboDecayTimer: 0,
    shotLevel: 1,
    laserTimer: 0,
    hasShield: false,
    wingmen: 0,
    sessionCoins: 0,
    lastRewardCoins: 0,
    victoryClearedWave: 5,

    playerX: PLAYER_START_X,
    playerY: PLAYER_START_Y,
    invulnTimer: 0,
    fireCooldown: 0,
    wingmanCooldown: 0,

    mouseActive: false,
    mouseDown: false,
    mouseTargetX: PLAYER_START_X,
    mouseTargetY: PLAYER_START_Y,
    keys: {
      up: false,
      down: false,
      left: false,
      right: false,
      fire: false,
    },

    waveBannerTimer: 0,
    waveBannerTitle: '',
    waveBannerSub: '',
    waveClearDelay: 0,
    waveClearPending: false,
    formationClock: 0,
    beeDiveCooldown: 2.2,

    shakeTime: 0,
    shakeMag: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',
    lastSfxAt: 0,

    nextId: 1,
    stars: createParallaxStars(),
    enemies: [] as Enemy[],
    playerBullets: [] as PlayerBullet[],
    enemyBullets: [] as EnemyBullet[],
    drops: [] as PowerUpDrop[],
    particles: [] as SparkParticle[],
    koiParticles: [] as KoiParticle[],
    trailTick: 0,
    trailAccum: 0,
    fxList: [] as PixelfxEffectEntity[],
    shockwaves: [] as ShockwaveRing[],
    floaters: [] as FloatingLabel[],
    lastHudSyncAt: 0,
  });

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    autoFireRef.current = autoFire;
  }, [autoFire]);

  const allocId = useCallback(() => {
    const s = stateRef.current;
    s.nextId += 1;
    return s.nextId;
  }, []);

  const playSfx = useCallback(
    (kind: 'click' | 'slash' | 'hit' | 'dash' | 'heal' | 'hurt' | 'unlock' | 'door' | 'jump') => {
      if (mutedRef.current) return;
      const now = performance.now();
      const s = stateRef.current;
      if ((kind === 'slash' || kind === 'hit' || kind === 'click') && now - s.lastSfxAt < 38) {
        return;
      }
      s.lastSfxAt = now;
      switch (kind) {
        case 'click':
          soundEngine.playClick();
          break;
        case 'slash':
          soundEngine.playSlash();
          break;
        case 'hit':
          soundEngine.playHit();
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
        case 'jump':
          soundEngine.playJump();
          break;
      }
    },
    []
  );

  const pausedFrameDrawnRef = useRef<boolean>(false);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef<boolean>(false);
  const heldKeysRef = useRef({
    left: new Set<string>(),
    right: new Set<string>(),
    up: new Set<string>(),
    down: new Set<string>(),
    fire: new Set<string>(),
  });

  const clearHeldKeys = useCallback(() => {
    const held = heldKeysRef.current;
    held.left.clear();
    held.right.clear();
    held.up.clear();
    held.down.clear();
    held.fire.clear();
    const s = stateRef.current;
    s.keys.up = false;
    s.keys.down = false;
    s.keys.left = false;
    s.keys.right = false;
    s.keys.fire = false;
  }, []);

  const syncHudNow = useCallback(() => {
    const s = stateRef.current;
    const boss = s.enemies.find((e) => e.kind === 'boss');
    const isNewRecord = s.recordPersisted && s.score > 0 && s.score > s.previousBest;
    const laserTimer = Math.max(0, s.laserTimer);
    const enemiesRemaining = s.enemies.length;
    const bossHp = boss ? boss.hp : 0;
    const bossMaxHp = boss ? boss.maxHp : 0;
    const bossPhase = boss ? boss.bossPhase : 1;
    setHud((prev) => {
      if (
        prev.phase === s.phase &&
        prev.waveNumber === s.waveNumber &&
        prev.score === s.score &&
        prev.isNewRecord === isNewRecord &&
        prev.lives === s.lives &&
        prev.bombs === s.bombs &&
        prev.combo === s.combo &&
        prev.maxCombo === s.maxCombo &&
        prev.shotLevel === s.shotLevel &&
        prev.laserTimer === laserTimer &&
        prev.hasShield === s.hasShield &&
        prev.wingmen === s.wingmen &&
        prev.enemiesRemaining === enemiesRemaining &&
        prev.bossHp === bossHp &&
        prev.bossMaxHp === bossMaxHp &&
        prev.bossPhase === bossPhase &&
        prev.sessionCoins === s.sessionCoins &&
        prev.lastRewardCoins === s.lastRewardCoins &&
        prev.victoryClearedWave === s.victoryClearedWave &&
        prev.creditFailed === s.creditFailed &&
        prev.storageWarning === s.storageWarning
      ) {
        return prev;
      }
      return {
        phase: s.phase,
        waveNumber: s.waveNumber,
        score: s.score,
        isNewRecord,
        lives: s.lives,
        bombs: s.bombs,
        combo: s.combo,
        maxCombo: s.maxCombo,
        shotLevel: s.shotLevel,
        laserTimer,
        hasShield: s.hasShield,
        wingmen: s.wingmen,
        enemiesRemaining,
        bossHp,
        bossMaxHp,
        bossPhase,
        sessionCoins: s.sessionCoins,
        lastRewardCoins: s.lastRewardCoins,
        victoryClearedWave: s.victoryClearedWave,
        creditFailed: s.creditFailed,
        storageWarning: s.storageWarning,
      };
    });
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
  }, []);

  const updateBestIfNeeded = useCallback((score: number, waveNumber: number) => {
    const fresh = loadBestRecord();
    if (score > fresh.bestScore || waveNumber > fresh.maxWave) {
      const next: GalagaBestRecord = {
        bestScore: Math.max(fresh.bestScore, score),
        maxWave: Math.max(fresh.maxWave, waveNumber),
      };
      if (saveBestRecord(next)) {
        bestRef.current = next;
        setBest(next);
        if (score > stateRef.current.previousBest) {
          stateRef.current.recordPersisted = true;
        }
      } else {
        stateRef.current.recordPersisted = false;
        stateRef.current.storageWarning = true;
      }
    } else if (
      fresh.bestScore !== bestRef.current.bestScore ||
      fresh.maxWave !== bestRef.current.maxWave
    ) {
      bestRef.current = fresh;
      setBest(fresh);
    }
  }, []);

  const spawnPixelfx = useCallback(
    (
      kind: PixelfxKind,
      x: number,
      y: number,
      colorOuter: string,
      colorCore: string,
      scale = 1,
      maxLife = 0.34,
      angle = 0
    ) => {
      const s = stateRef.current;
      if (s.fxList.length >= 28) s.fxList.shift();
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

  const spawnSparks = useCallback(
    (x: number, y: number, colors: readonly string[], count: number, speedMult = 1) => {
      const s = stateRef.current;
      for (let i = 0; i < count; i++) {
        if (s.particles.length >= 160) s.particles.shift();
        const ang = Math.random() * Math.PI * 2;
        const spd = (45 + Math.random() * 165) * speedMult;
        const maxLife = 0.28 + Math.random() * 0.34;
        s.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: i % 3 === 0 ? 4 : 2,
          color: colors[i % colors.length],
          life: maxLife,
          maxLife,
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
        x: clamp(x, 66, CANVAS_W - 66),
        y: clamp(y, 44, CANVAS_H - 36),
        vy: -36,
        text,
        color,
        life: 1.05,
        maxLife: 1.05,
        scale,
      });
    },
    []
  );

  const triggerShake = useCallback((mag: number, duration: number) => {
    const s = stateRef.current;
    s.shakeMag = Math.max(s.shakeMag, mag);
    s.shakeTime = Math.max(s.shakeTime, duration);
  }, []);

  const loadWave = useCallback(
    (waveNum: number, nextPhase: GamePhase) => {
      const s = stateRef.current;
      const meta = getWaveMeta(waveNum);
      s.waveNumber = waveNum;
      s.phase = nextPhase;
      s.waveClearPending = false;
      s.waveClearDelay = 0;
      s.formationClock = 0;
      s.beeDiveCooldown = 2.0;
      s.enemyBullets = [];
      s.enemies = buildWaveEnemies(waveNum, allocId);
      s.waveBannerTimer = 2.1;
      s.waveBannerTitle = `WAVE ${waveNum} · ${meta.name}`;
      s.waveBannerSub = meta.subtitle;
      updateBestIfNeeded(s.score, waveNum);
      syncHudNow();
    },
    [allocId, syncHudNow, updateBestIfNeeded]
  );

  const startFreshRun = useCallback(
    (startWave = 1) => {
      const s = stateRef.current;
      s.previousBest = bestRef.current.bestScore;
      s.recordPersisted = false;
      s.creditFailed = false;
      s.storageWarning = false;
      s.score = 0;
      s.lives = STARTING_LIVES;
      s.bombs = STARTING_BOMBS;
      s.combo = 0;
      s.maxCombo = 0;
      s.comboDecayTimer = 0;
      s.shotLevel = 1;
      s.laserTimer = 0;
      s.hasShield = false;
      s.wingmen = 0;
      s.sessionCoins = 0;
      s.lastRewardCoins = 0;
      s.victoryClearedWave = 0;
      s.playerX = PLAYER_START_X;
      s.playerY = PLAYER_START_Y;
      s.invulnTimer = 1.2;
      s.fireCooldown = 0;
      s.wingmanCooldown = 0;
      clearHeldKeys();
      s.mouseDown = false;
      activePointerIdRef.current = null;
      s.shakeTime = 0;
      s.shakeMag = 0;
      s.flashAlpha = 0;
      s.playerBullets = [];
      s.enemyBullets = [];
      s.drops = [];
      s.particles = [];
      s.koiParticles = [];
      s.trailTick = 0;
      s.trailAccum = 0;
      s.fxList = [];
      s.shockwaves = [];
      s.floaters = [];
      loadWave(startWave, 'playing');
      pausedFrameDrawnRef.current = false;
      wakeLoopRef.current?.();
      playSfx('door');
    },
    [clearHeldKeys, loadWave, playSfx]
  );

  const continueEndless = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'victory') return;
    s.lives = Math.min(MAX_LIVES, s.lives + 1);
    s.bombs = Math.min(MAX_BOMBS, s.bombs + 1);
    s.invulnTimer = 1.4;
    loadWave(s.victoryClearedWave + 1, 'playing');
    pausedFrameDrawnRef.current = false;
    wakeLoopRef.current?.();
    spawnFloater(PLAYER_START_X, PLAYER_START_Y - 30, '✦ 无尽模式开启! +1命 +1星爆', '#fde047', 1.15);
    playSfx('unlock');
  }, [loadWave, playSfx, spawnFloater]);

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    pausedFrameDrawnRef.current = false;
    if (s.phase === 'playing') {
      s.phase = 'paused';
      clearHeldKeys();
      activePointerIdRef.current = null;
      s.mouseDown = false;
      playSfx('click');
      syncHudNow();
      wakeLoopRef.current?.();
    } else if (s.phase === 'paused') {
      clearHeldKeys();
      activePointerIdRef.current = null;
      s.mouseDown = false;
      s.phase = 'playing';
      playSfx('click');
      syncHudNow();
      wakeLoopRef.current?.();
    }
  }, [clearHeldKeys, playSfx, syncHudNow]);

  const pauseIfPlaying = useCallback(() => {
    const s = stateRef.current;
    clearHeldKeys();
    activePointerIdRef.current = null;
    s.mouseDown = false;
    if (s.phase !== 'playing') return;
    pausedFrameDrawnRef.current = false;
    s.phase = 'paused';
    syncHudNow();
    wakeLoopRef.current?.();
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
        pausedFrameDrawnRef.current = false;
        wakeLoopRef.current?.();
      }
    };
    checkOcclusion();
    return subscribeVisibleDialogs(checkOcclusion);
  }, [open, pauseIfPlaying]);

  const maybeDropPowerUp = useCallback(
    (enemy: Enemy, guaranteed = false) => {
      const s = stateRef.current;
      if (s.drops.length >= 4) return;
      const baseChance =
        enemy.kind === 'cruiser'
          ? 0.45
          : enemy.kind === 'phantom'
            ? 0.24
            : enemy.kind === 'bee'
              ? 0.16
              : 0.14;
      if (!guaranteed && Math.random() > baseChance) return;
      const kind = rollPowerUpKind(s.shotLevel, s.hasShield, s.wingmen);
      s.drops.push({
        id: allocId(),
        kind,
        x: clamp(enemy.x, 36, CANVAS_W - 36),
        y: clamp(enemy.y, 36, CANVAS_H - 120),
        vy: 94,
        age: 0,
      });
    },
    [allocId]
  );

  const handleEnemyDefeated = useCallback(
    (enemy: Enemy) => {
      const s = stateRef.current;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      s.comboDecayTimer = 3.2;
      const mult = s.combo >= 14 ? 3 : s.combo >= 6 ? 2 : 1;
      const gained = enemy.points * mult;
      s.score += gained;

      if (enemy.kind === 'boss') {
        playSfx('unlock');
        triggerShake(11, 0.48);
        s.flashAlpha = 0.55;
        s.flashColor = '#fde047';
        spawnPixelfx('weaponExplosion', enemy.x, enemy.y, '#ef4444', '#fde047', 1.8, 0.55);
        spawnPixelfx('magicNova', enemy.x - 56, enemy.y + 8, '#a855f7', '#f8fafc', 1.4, 0.48);
        spawnPixelfx('weaponExplosion', enemy.x + 56, enemy.y + 8, '#f97316', '#fef08a', 1.4, 0.48);
        spawnSparks(enemy.x, enemy.y, ['#ef4444', '#facc15', '#c084fc', '#38bdf8', '#ffffff'], 34, 1.5);
        emitKoiExplosion(s.koiParticles, enemy.x, enemy.y, '#ef4444', 1.85);
        emitKoiExplosion(s.koiParticles, enemy.x - 56, enemy.y + 8, '#a855f7', 1.25);
        emitKoiExplosion(s.koiParticles, enemy.x + 56, enemy.y + 8, '#f97316', 1.25);
        emitKoiVictoryShower(s.koiParticles, enemy.x, enemy.y, 34);
        spawnFloater(enemy.x, enemy.y, `★ BOSS击破 +${gained}`, '#fef08a', 1.3);
        // Clear all boss bullets on defeat!
        for (const b of s.enemyBullets) {
          spawnSparks(b.x, b.y, ['#fde047', '#ffffff'], 2, 0.55);
        }
        s.enemyBullets = [];
      } else {
        playSfx('hit');
        const outer =
          enemy.kind === 'cruiser'
            ? '#a855f7'
            : enemy.kind === 'phantom'
              ? '#38bdf8'
              : enemy.kind === 'bee'
                ? '#f59e0b'
                : '#10b981';
        spawnPixelfx(
          'weaponExplosion',
          enemy.x,
          enemy.y,
          outer,
          '#fef08a',
          enemy.kind === 'cruiser' ? 1.25 : 0.9,
          0.32
        );
        spawnSparks(enemy.x, enemy.y, [outer, '#fde047', '#ffffff'], enemy.kind === 'cruiser' ? 14 : 8, 1.0);
        emitKoiExplosion(
          s.koiParticles,
          enemy.x,
          enemy.y,
          outer,
          enemy.kind === 'cruiser' ? 1.3 : 0.9
        );
        emitKoiBurst(s.koiParticles, enemy.x, enemy.y, outer, {
          kind: 'crystalShard',
          coreColor: '#fef08a',
          count: enemy.kind === 'cruiser' ? 12 : 7,
          speed: 145,
          gravity: 40,
          ringRadius: enemy.kind === 'cruiser' ? 28 : 18,
          withPaw: s.combo >= 8 && s.combo % 4 === 0,
        });
        if (enemy.kind === 'cruiser') {
          triggerShake(4, 0.16);
          spawnFloater(enemy.x, enemy.y - 8, `+${gained}`, '#e9d5ff', 1.05);
        }
        maybeDropPowerUp(enemy, false);
      }
      updateBestIfNeeded(s.score, s.waveNumber);
    },
    [maybeDropPowerUp, playSfx, spawnFloater, spawnPixelfx, spawnSparks, triggerShake, updateBestIfNeeded]
  );

  const triggerSmartBomb = useCallback(() => {
    const s = stateRef.current;
    if (
      s.phase !== 'playing' ||
      s.waveClearPending ||
      s.bombs <= 0 ||
      (s.enemies.length === 0 && s.enemyBullets.length === 0)
    ) {
      return;
    }

    s.bombs -= 1;
    s.invulnTimer = Math.max(s.invulnTimer, 1.35);
    s.flashAlpha = 0.52;
    s.flashColor = '#38bdf8';
    triggerShake(9, 0.34);
    playSfx('unlock');

    // Expanding pixel shockwave ring
    s.shockwaves.push({
      x: s.playerX,
      y: s.playerY,
      radius: 14,
      maxRadius: 620,
      color: '#38bdf8',
      core: '#fef08a',
      life: 0.48,
      maxLife: 0.48,
    });

    spawnPixelfx('magicNova', s.playerX, s.playerY, '#38bdf8', '#fde047', 1.8, 0.46);
    emitKoiElectricHit(s.koiParticles, s.playerX, s.playerY, '#38bdf8', 12);
    spawnFloater(s.playerX, s.playerY - 26, '★ 星穹清屏星爆弹!', '#fef08a', 1.25);

    // Clear all enemy bullets -> convert to score sparks!
    const clearedBullets = s.enemyBullets.length;
    for (const b of s.enemyBullets) {
      spawnSparks(b.x, b.y, ['#fef08a', '#67e8f9', '#ffffff'], 2, 0.65);
    }
    s.enemyBullets = [];
    if (clearedBullets > 0) {
      s.score += clearedBullets * 15;
    }

    // Heavy damage to all active enemies on screen
    const survivors: Enemy[] = [];
    for (const enemy of s.enemies) {
      const dmg = enemy.kind === 'boss' ? Math.max(18, Math.round(enemy.maxHp * 0.16)) : 18;
      enemy.hp -= dmg;
      enemy.hitFlash = 0.22;
      spawnPixelfx(
        enemy.kind === 'boss' ? 'magicNova' : 'weaponExplosion',
        enemy.x,
        enemy.y,
        '#38bdf8',
        '#fde047',
        enemy.kind === 'boss' ? 1.5 : 1.0,
        0.34
      );
      if (enemy.hp <= 0) {
        handleEnemyDefeated(enemy);
      } else {
        if (enemy.kind === 'boss') {
          emitKoiElectricHit(s.koiParticles, enemy.x, enemy.y, '#38bdf8', 8);
        }
        survivors.push(enemy);
      }
    }
    s.enemies = survivors;
    updateBestIfNeeded(s.score, s.waveNumber);
    syncHudNow();
  }, [handleEnemyDefeated, playSfx, spawnFloater, spawnPixelfx, spawnSparks, syncHudNow, triggerShake, updateBestIfNeeded]);

  // Reset modal preview whenever opened or save slot changes
  useEffect(() => {
    if (!open) return;

    const resetToReadyPreview = () => {
      setWalletCoins(getTownHoneyCoins());
      const fresh = loadBestRecord();
      bestRef.current = fresh;
      setBest(fresh);

      const s = stateRef.current;
      s.previousBest = fresh.bestScore;
      s.recordPersisted = false;
      s.creditFailed = false;
      s.storageWarning = false;
      s.score = 0;
      s.lives = STARTING_LIVES;
      s.bombs = STARTING_BOMBS;
      s.combo = 0;
      s.maxCombo = 0;
      s.comboDecayTimer = 0;
      s.shotLevel = 1;
      s.laserTimer = 0;
      s.hasShield = false;
      s.wingmen = 0;
      s.sessionCoins = 0;
      s.lastRewardCoins = 0;
      s.playerX = PLAYER_START_X;
      s.playerY = PLAYER_START_Y;
      s.invulnTimer = 0;
      s.fireCooldown = 0;
      s.wingmanCooldown = 0;
      activePointerIdRef.current = null;
      s.mouseDown = false;
      clearHeldKeys();
      s.playerBullets = [];
      s.enemyBullets = [];
      s.drops = [];
      s.particles = [];
      s.koiParticles = [];
      s.trailTick = 0;
      s.trailAccum = 0;
      s.fxList = [];
      s.shockwaves = [];
      s.floaters = [];
      loadWave(1, 'ready');
    };

    resetToReadyPreview();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (
        ev.key !== null &&
        ev.key !== BEST_STORAGE_KEY &&
        ev.key !== 'dongdong_lying_flat_v1'
      ) {
        return;
      }
      const fresh = loadBestRecord();
      bestRef.current = fresh;
      setBest(fresh);
      setWalletCoins(getTownHoneyCoins());
      if (stateRef.current.score === 0) {
        stateRef.current.previousBest = fresh.bestScore;
      }
    };
    window.addEventListener('furrytown:save-slot-changed', resetToReadyPreview);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', resetToReadyPreview);
      window.removeEventListener('storage', handleStorage);
    };
  }, [open, clearHeldKeys, loadWave]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  // Keyboard Listeners (WASD / Arrows / Space Smart Bomb / P Pause / R Restart / Esc Fullscreen-First)
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const s = stateRef.current;
      if (e.code === 'Escape' || e.key === 'Escape') {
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

      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;

      if (e.code === 'KeyP') {
        if (s.phase === 'playing' || s.phase === 'paused') {
          e.preventDefault();
          if (!e.repeat) {
            togglePause();
          }
        }
        return;
      }
      if (e.code === 'KeyR') {
        if (
          !e.repeat &&
          (s.phase === 'paused' ||
            ((s.phase === 'gameover' || s.phase === 'victory') &&
              performance.now() - s.phaseEnteredAt >= 550))
        ) {
          e.preventDefault();
          startFreshRun(1);
        }
        return;
      }
      if (e.code === 'Space') {
        if (s.phase === 'playing') {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          if (!e.repeat) {
            triggerSmartBomb();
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
        if (s.phase === 'paused') {
          togglePause();
        } else if (s.phase === 'ready') {
          startFreshRun(1);
        } else if (s.phase === 'gameover') {
          if (performance.now() - s.phaseEnteredAt >= 550) {
            startFreshRun(1);
          }
        } else if (s.phase === 'victory') {
          if (performance.now() - s.phaseEnteredAt >= 550) {
            continueEndless();
          }
        }
        return;
      }

      if ((e.code === 'Enter' || e.key === 'Enter') && s.phase === 'playing') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        return;
      }

      if (s.phase === 'paused') return;

      const held = heldKeysRef.current;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        held.left.add(e.code);
        s.keys.left = true;
        s.mouseActive = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        held.right.add(e.code);
        s.keys.right = true;
        s.mouseActive = false;
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        held.up.add(e.code);
        s.keys.up = true;
        s.mouseActive = false;
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        held.down.add(e.code);
        s.keys.down = true;
        s.mouseActive = false;
      } else if (e.code === 'KeyZ' || e.code === 'KeyJ') {
        held.fire.add(e.code);
        s.keys.fire = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const s = stateRef.current;
      const held = heldKeysRef.current;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        held.left.delete(e.code);
        s.keys.left = held.left.size > 0;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        held.right.delete(e.code);
        s.keys.right = held.right.size > 0;
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        held.up.delete(e.code);
        s.keys.up = held.up.size > 0;
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        held.down.delete(e.code);
        s.keys.down = held.down.size > 0;
      } else if (e.code === 'KeyZ' || e.code === 'KeyJ') {
        held.fire.delete(e.code);
        s.keys.fire = held.fire.size > 0;
      }
    };

    const onBlur = () => {
      const s = stateRef.current;
      clearHeldKeys();
      activePointerIdRef.current = null;
      s.mouseDown = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      onBlur();
    };
  }, [open, clearHeldKeys, playSfx, togglePause, startFreshRun, continueEndless, triggerSmartBomb]);

  // Main 60fps Arcade Loop
  useEffect(() => {
    if (!open) return;

    let rafId = 0;
    let disposed = false;
    let inTick = false;
    let lastTime = performance.now();

    const stopRaf = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const spawnEnemyBullet = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      r = 4.5,
      ringColor = '#f43f5e',
      coreColor = '#fef08a'
    ) => {
      const s = stateRef.current;
      if (s.enemyBullets.length >= 110) return;
      s.enemyBullets.push({ x, y, vx, vy, r, ringColor, coreColor, age: 0 });
    };

    const applyPowerUp = (drop: PowerUpDrop) => {
      const s = stateRef.current;
      const meta = POWERUP_META[drop.kind];
      spawnPixelfx('magicNova', s.playerX, s.playerY, meta.color, meta.light, 1.0, 0.34);
      spawnSparks(s.playerX, s.playerY, [meta.color, meta.light, '#ffffff'], 10, 0.9);
      emitKoiBurst(s.koiParticles, s.playerX, s.playerY, meta.color, {
        kind: 'starGlint',
        coreColor: meta.light,
        count: 12,
        speed: 135,
        gravity: 20,
        ringRadius: 24,
        withPaw: drop.kind === 'wingman',
      });

      switch (drop.kind) {
        case 'spread': {
          playSfx('unlock');
          if (s.shotLevel < 3) {
            s.shotLevel += 1;
            spawnFloater(s.playerX, s.playerY - 24, `▲ 散射升级 Lv.${s.shotLevel}!`, meta.light, 1.15);
          } else {
            s.score += 300;
            spawnFloater(s.playerX, s.playerY - 24, '▲ 满级散射 +300', meta.light, 1.1);
          }
          break;
        }
        case 'laser': {
          playSfx('dash');
          s.laserTimer = LASER_DURATION_SEC;
          spawnFloater(s.playerX, s.playerY - 24, '✦ 贯通脉冲 9s!', meta.light, 1.15);
          break;
        }
        case 'shield': {
          playSfx('heal');
          if (!s.hasShield) {
            s.hasShield = true;
            spawnFloater(s.playerX, s.playerY - 24, '◆ 星光护盾就绪!', meta.light, 1.12);
          } else {
            s.score += 250;
            spawnFloater(s.playerX, s.playerY - 24, '◆ 护盾充能 +250', meta.light, 1.05);
          }
          break;
        }
        case 'wingman': {
          playSfx('unlock');
          if (s.wingmen < 2) {
            s.wingmen += 1;
            spawnFloater(s.playerX, s.playerY - 24, `★ 福瑞僚机 x${s.wingmen}!`, meta.light, 1.15);
          } else {
            s.score += 300;
            spawnFloater(s.playerX, s.playerY - 24, '★ 满编僚机 +300', meta.light, 1.05);
          }
          break;
        }
      }
      syncHudNow();
    };

    const damagePlayer = (): number => {
      const s = stateRef.current;
      if (s.invulnTimer > 0) return 0;

      if (s.hasShield) {
        s.hasShield = false;
        s.invulnTimer = 1.4;
        s.flashAlpha = 0.28;
        s.flashColor = '#34d399';
        triggerShake(5, 0.22);
        playSfx('dash');
        spawnPixelfx('magicNova', s.playerX, s.playerY, '#10b981', '#a7f3d0', 1.2, 0.36);
        emitKoiElectricHit(s.koiParticles, s.playerX, s.playerY, '#34d399', 10);
        emitKoiBurst(s.koiParticles, s.playerX, s.playerY, '#10b981', {
          kind: 'crystalShard',
          coreColor: '#a7f3d0',
          count: 8,
          speed: 130,
          gravity: 0,
          ringRadius: 26,
        });
        spawnFloater(s.playerX, s.playerY - 24, '◆ 护盾抵挡!', '#a7f3d0', 1.15);
        // Clear bullets right around player for fairness
        s.enemyBullets = s.enemyBullets.filter(
          (b) => Math.hypot(b.x - s.playerX, b.y - s.playerY) > 78
        );
        syncHudNow();
        return 78;
      }

      s.lives -= 1;
      s.combo = 0;
      s.shotLevel = Math.max(1, s.shotLevel - 1);
      s.invulnTimer = 2.0;
      s.flashAlpha = 0.42;
      s.flashColor = '#ef4444';
      triggerShake(8, 0.32);
      playSfx('hurt');
      spawnPixelfx('weaponExplosion', s.playerX, s.playerY, '#ef4444', '#fde047', 1.25, 0.38);
      spawnSparks(s.playerX, s.playerY, ['#ef4444', '#f97316', '#fde047', '#ffffff'], 16, 1.15);
      emitKoiElectricHit(s.koiParticles, s.playerX, s.playerY, '#ef4444', 10);
      emitKoiElectricHit(s.koiParticles, s.playerX, s.playerY, '#f59e0b', 6);

      // Clear bullets within rescue radius so player never gets double-hit
      s.enemyBullets = s.enemyBullets.filter(
        (b) => Math.hypot(b.x - s.playerX, b.y - s.playerY) > 120
      );

      if (s.lives <= 0) {
        s.phase = 'gameover';
        s.phaseEnteredAt = performance.now();
        s.waveClearPending = false;
        // Consolation honey coins if player scored well on Wave 1 before clearing
        if (s.sessionCoins === 0 && s.score >= 400) {
          const bonus = Math.min(15, Math.max(5, Math.floor(s.score / 250)));
          const credit = tryAddTownHoneyCoins(bonus);
          setWalletCoins(credit.coins);
          if (credit.ok && credit.appliedDelta > 0) {
            s.sessionCoins += credit.appliedDelta;
            s.lastRewardCoins = credit.appliedDelta;
          } else {
            s.lastRewardCoins = 0;
            if (!credit.ok) {
              s.creditFailed = true;
              s.storageWarning = true;
            }
          }
        }
        updateBestIfNeeded(s.score, s.waveNumber);
      }
      syncHudNow();
      return 120;
    };

    const firePlayerWeapons = (nowSec: number) => {
      const s = stateRef.current;
      const isLaser = s.laserTimer > 0;
      const fireInterval = isLaser ? 0.115 : s.shotLevel === 3 ? 0.14 : 0.165;

      if (s.fireCooldown <= 0) {
        s.fireCooldown = fireInterval;
        const px = s.playerX;
        const py = s.playerY - 18;

        if (isLaser) {
          // Rapid piercing cyan railgun beam!
          s.playerBullets.push({
            x: px,
            y: py - 8,
            vx: 0,
            vy: -760,
            damage: 2.2,
            piercing: true,
            isWingman: false,
            w: 6,
            h: 28,
            color: '#06b6d4',
            core: '#e0f2fe',
            hitIds: new Set<number>(),
          });
          if (s.shotLevel >= 2) {
            s.playerBullets.push(
              {
                x: px - 14,
                y: py + 2,
                vx: -48,
                vy: -680,
                damage: 1.2,
                piercing: true,
                isWingman: false,
                w: 4,
                h: 20,
                color: '#38bdf8',
                core: '#ffffff',
                hitIds: new Set<number>(),
              },
              {
                x: px + 14,
                y: py + 2,
                vx: 48,
                vy: -680,
                damage: 1.2,
                piercing: true,
                isWingman: false,
                w: 4,
                h: 20,
                color: '#38bdf8',
                core: '#ffffff',
                hitIds: new Set<number>(),
              }
            );
          }
          playSfx('slash');
        } else if (s.shotLevel === 1) {
          // Twin starlight bolts
          s.playerBullets.push(
            { x: px - 6, y: py, vx: 0, vy: -580, damage: 1, piercing: false, isWingman: false, w: 4, h: 12, color: '#38bdf8', core: '#ffffff' },
            { x: px + 6, y: py, vx: 0, vy: -580, damage: 1, piercing: false, isWingman: false, w: 4, h: 12, color: '#38bdf8', core: '#ffffff' }
          );
          playSfx('slash');
        } else if (s.shotLevel === 2) {
          // 3-way starlight spread
          s.playerBullets.push(
            { x: px, y: py - 2, vx: 0, vy: -600, damage: 1.25, piercing: false, isWingman: false, w: 5, h: 14, color: '#f59e0b', core: '#fef08a' },
            { x: px - 10, y: py + 2, vx: -95, vy: -570, damage: 1, piercing: false, isWingman: false, w: 4, h: 12, color: '#38bdf8', core: '#ffffff' },
            { x: px + 10, y: py + 2, vx: 95, vy: -570, damage: 1, piercing: false, isWingman: false, w: 4, h: 12, color: '#38bdf8', core: '#ffffff' }
          );
          playSfx('slash');
        } else {
          // Lv.3 5-way Ace Spread!
          const angles = [-0.28, -0.13, 0, 0.13, 0.28];
          for (const ang of angles) {
            const spd = 610;
            const isCenter = ang === 0;
            s.playerBullets.push({
              x: px + Math.sin(ang) * 20,
              y: py + Math.abs(ang) * 14,
              vx: Math.sin(ang) * spd,
              vy: -Math.cos(ang) * spd,
              damage: isCenter ? 1.35 : 1.0,
              piercing: false,
              isWingman: false,
              w: isCenter ? 5 : 4,
              h: isCenter ? 15 : 12,
              color: isCenter ? '#f59e0b' : '#ec4899',
              core: '#fef08a',
            });
          }
          playSfx('slash');
        }
        // Crisp muzzle flash micro-sparks on every shot volley
        const muzzleCol = isLaser ? '#06b6d4' : s.shotLevel >= 2 ? '#fde047' : '#38bdf8';
        emitKoiTrail(s.koiParticles, px, py - 2, muzzleCol, 'slashSpark', isLaser ? 4.2 : 3.2);
        spawnKoiParticle(s.koiParticles, {
          kind: 'starGlint',
          x: px,
          y: py - 4,
          vx: (Math.random() - 0.5) * 44,
          vy: -110 - Math.random() * 60,
          color: muzzleCol,
          coreColor: '#ffffff',
          size: isLaser ? 4.4 : 3.2,
          maxLife: 0.16,
          drag: 0.88,
        });
      }

      // Wingman drones fire synced mini-bolts!
      if (s.wingmen > 0 && s.wingmanCooldown <= 0) {
        s.wingmanCooldown = 0.26;
        for (let i = 0; i < s.wingmen; i++) {
          const side = i === 0 ? -1 : 1;
          const wx = s.playerX + side * (32 + Math.sin(nowSec * 3.4 + i) * 4);
          const wy = s.playerY + 6 + Math.cos(nowSec * 4.2 + i) * 4;
          s.playerBullets.push(
            { x: wx - 3, y: wy - 8, vx: 0, vy: -560, damage: 0.75, piercing: false, isWingman: true, w: 3, h: 9, color: '#f472b6', core: '#ffffff' },
            { x: wx + 3, y: wy - 8, vx: 0, vy: -560, damage: 0.75, piercing: false, isWingman: true, w: 3, h: 9, color: '#f472b6', core: '#ffffff' }
          );
        }
      }
    };

    const updateSimulation = (dt: number, nowSec: number) => {
      const s = stateRef.current;
      if (s.phase === 'paused') return;

      // Always scroll parallax starfield even on ready/victory/gameover
      const starMult = s.phase === 'playing' ? 1 : 0.35;
      for (const st of s.stars) {
        st.y += st.speed * dt * starMult;
        if (st.y > CANVAS_H + 8) {
          st.y = -8;
          st.x = Math.random() * CANVAS_W;
        }
      }

      // Keep koi victory/explosion particles cascading smoothly (paused already returned above)
      updateKoiParticles(s.koiParticles, dt);

      if (s.phase !== 'playing') return;

      s.formationClock += dt;
      if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
      if (s.fireCooldown > 0) s.fireCooldown = Math.max(0, s.fireCooldown - dt);
      if (s.wingmanCooldown > 0) s.wingmanCooldown = Math.max(0, s.wingmanCooldown - dt);
      if (s.laserTimer > 0) s.laserTimer = Math.max(0, s.laserTimer - dt);
      if (s.waveBannerTimer > 0) s.waveBannerTimer = Math.max(0, s.waveBannerTimer - dt);
      if (s.shakeTime > 0) {
        s.shakeTime = Math.max(0, s.shakeTime - dt);
        if (s.shakeTime === 0) s.shakeMag = 0;
      }
      if (s.flashAlpha > 0) s.flashAlpha = Math.max(0, s.flashAlpha - dt * 1.45);
      if (s.combo > 0) {
        s.comboDecayTimer -= dt;
        if (s.comboDecayTimer <= 0) s.combo = 0;
      }

      // 1. Player Movement (Smooth mouse follow OR WASD / Arrows)
      if (s.mouseActive) {
        const dx = s.mouseTargetX - s.playerX;
        const dy = s.mouseTargetY - s.playerY;
        const followRate = 1 - Math.exp(-18 * dt);
        s.playerX = clamp(s.playerX + dx * followRate, PLAYER_MIN_X, PLAYER_MAX_X);
        s.playerY = clamp(s.playerY + dy * followRate, PLAYER_MIN_Y, PLAYER_MAX_Y);
      } else {
        let mx = 0;
        let my = 0;
        if (s.keys.left) mx -= 1;
        if (s.keys.right) mx += 1;
        if (s.keys.up) my -= 1;
        if (s.keys.down) my += 1;
        if (mx !== 0 && my !== 0) {
          mx *= 0.7071;
          my *= 0.7071;
        }
        s.playerX = clamp(s.playerX + mx * PLAYER_KEY_SPEED * dt, PLAYER_MIN_X, PLAYER_MAX_X);
        s.playerY = clamp(s.playerY + my * PLAYER_KEY_SPEED * dt, PLAYER_MIN_Y, PLAYER_MAX_Y);
      }

      // 2. Player Firing
      if (autoFireRef.current || s.keys.fire || s.mouseDown) {
        firePlayerWeapons(nowSec);
      }

      // 3. Update Enemies & Patterns
      const loop = getWaveLoop(s.waveNumber);
      const speedBoost = 1 + Math.min(0.45, loop * 0.12);
      const swayX = Math.sin(s.formationClock * 1.25) * 28;
      const swayY = Math.sin(s.formationClock * 2.1) * 5;

      // Trigger occasional bee swoops
      s.beeDiveCooldown -= dt;
      if (s.beeDiveCooldown <= 0) {
        const readyBees = s.enemies.filter((e) => e.kind === 'bee' && e.state === 'formation');
        if (readyBees.length > 0) {
          const diver = readyBees[Math.floor(Math.random() * readyBees.length)];
          diver.state = 'telegraph';
          diver.stateTimer = 0.55;
          diver.diveStartX = diver.x;
          diver.diveStartY = diver.y;
          diver.diveTargetX = clamp(s.playerX + (Math.random() - 0.5) * 70, 54, CANVAS_W - 54);
          s.beeDiveCooldown = Math.max(1.3, 2.5 - loop * 0.25);
        } else {
          s.beeDiveCooldown = 1.6;
        }
      }

      for (const e of s.enemies) {
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

        if (e.state === 'entering') {
          e.enterProgress = Math.min(1, e.enterProgress + dt * (e.kind === 'boss' ? 0.75 : 1.45));
          const ease = 1 - Math.pow(1 - e.enterProgress, 3);
          e.x = e.spawnX + (e.homeX + (e.kind === 'boss' ? 0 : swayX) - e.spawnX) * ease;
          e.y = e.spawnY + (e.homeY - e.spawnY) * ease;
          if (e.enterProgress >= 1) {
            e.state = 'formation';
          }
          continue;
        }

        if (e.kind === 'boss') {
          // Check Phase 2 transition at 50% HP
          if (e.bossPhase === 1 && e.hp <= e.maxHp * 0.5) {
            e.bossPhase = 2;
            e.bossPatternIdx = 0;
            e.bossBurstCount = 0;
            e.fireTimer = 0.95;
            s.flashAlpha = 0.38;
            s.flashColor = '#f43f5e';
            triggerShake(8, 0.35);
            playSfx('unlock');
            spawnPixelfx('magicNova', e.x, e.y, '#ef4444', '#fef08a', 1.8, 0.5);
            emitKoiExplosion(s.koiParticles, e.x, e.y, '#f43f5e', 1.45);
            emitKoiElectricHit(s.koiParticles, e.x, e.y, '#fde047', 12);
            spawnFloater(e.x, e.y + 44, '! 母体核心过载 · PHASE 2!', '#fda4af', 1.25);
            // Brief fair clear of stray bullets on phase shift
            s.enemyBullets = [];
            // Drop a helpful power-up on phase transition!
            maybeDropPowerUp(e, true);
          }

          const p2 = e.bossPhase === 2;
          const moveSpd = (p2 ? 96 : 66) * speedBoost;
          e.x += e.bossDir * moveSpd * dt;
          if (e.x < 126) {
            e.x = 126;
            e.bossDir = 1;
          } else if (e.x > CANVAS_W - 126) {
            e.x = CANVAS_W - 126;
            e.bossDir = -1;
          }
          e.y = 104 + Math.sin(s.formationClock * (p2 ? 2.4 : 1.5)) * 10;

          // Periodic supply drop during boss battle so player can recover/upgrade
          e.bossSupplyTimer -= dt;
          if (e.bossSupplyTimer <= 0) {
            e.bossSupplyTimer = 12.5;
            maybeDropPowerUp(e, true);
          }

          // Periodic escort drone summon in Phase 1
          e.bossEscortTimer -= dt;
          if (e.bossEscortTimer <= 0 && s.enemies.length < 4) {
            e.bossEscortTimer = p2 ? 10 : 8.5;
            for (const side of [-1, 1]) {
              const ex = clamp(e.x + side * 124, 52, CANVAS_W - 52);
              s.enemies.push({
                id: allocId(),
                kind: 'prismDrone',
                x: ex,
                y: -26,
                w: 24,
                h: 24,
                hp: 3 + loop,
                maxHp: 3 + loop,
                points: 180,
                homeX: ex,
                homeY: 184,
                enterProgress: 0,
                spawnX: ex,
                spawnY: -26,
                phaseOffset: Math.random() * 6,
                fireTimer: 1.6,
                hitFlash: 0,
                state: 'entering',
                stateTimer: 2,
                diveStartX: ex,
                diveStartY: 184,
                diveTargetX: ex,
                teleX: ex,
                teleY: 184,
                bossPhase: 1,
                bossPatternIdx: 0,
                bossBurstCount: 0,
                bossSpiralAngle: 0,
                bossEscortTimer: 99,
                bossSupplyTimer: 99,
                bossDir: 1,
              });
            }
          }

          // Boss 2-Phase Bullet-Hell Firing Patterns (fair & readable red-ringed bullets!)
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            const leftTurretX = e.x - 72;
            const rightTurretX = e.x + 72;
            const turretY = e.y + 30;
            const coreY = e.y + 24;

            if (!p2) {
              // Phase 1: Alternates aimed turret salvos & crescent 7-bullet fan waves
              if (e.bossPatternIdx % 2 === 0) {
                for (const tx of [leftTurretX, rightTurretX]) {
                  const ang = Math.atan2(s.playerY - turretY, s.playerX - tx);
                  const spd = 175 * speedBoost;
                  spawnEnemyBullet(tx, turretY, Math.cos(ang) * spd, Math.sin(ang) * spd, 4.5, '#ef4444', '#fef08a');
                }
                e.bossBurstCount += 1;
                if (e.bossBurstCount >= 3) {
                  e.bossBurstCount = 0;
                  e.bossPatternIdx += 1;
                  e.fireTimer = 1.05;
                } else {
                  e.fireTimer = 0.42;
                }
              } else {
                const count = 7;
                const spread = 1.15;
                for (let i = 0; i < count; i++) {
                  const a = Math.PI / 2 - spread / 2 + (spread * i) / (count - 1);
                  const spd = 150 * speedBoost;
                  spawnEnemyBullet(e.x, coreY, Math.cos(a) * spd, Math.sin(a) * spd, 5, '#f43f5e', '#fecdd3');
                }
                e.bossPatternIdx += 1;
                e.fireTimer = 1.1;
              }
            } else {
              // Phase 2: Rotating 8-way star-ring spiral + twin curtain aimed burst
              if (e.bossPatternIdx % 3 !== 2) {
                const arms = 8;
                const spd = 152 * speedBoost;
                for (let i = 0; i < arms; i++) {
                  const a = e.bossSpiralAngle + (i / arms) * Math.PI * 2;
                  // Fire mostly downward & outward arc so player always has clean lanes
                  if (Math.sin(a) > -0.25) {
                    spawnEnemyBullet(e.x, coreY, Math.cos(a) * spd, Math.sin(a) * spd, 4.5, '#f43f5e', '#fef08a');
                  }
                }
                e.bossSpiralAngle += 0.28;
                e.bossBurstCount += 1;
                if (e.bossBurstCount >= 4) {
                  e.bossBurstCount = 0;
                  e.bossPatternIdx += 1;
                  e.fireTimer = 0.85;
                } else {
                  e.fireTimer = 0.36;
                }
              } else {
                // Twin turrets aimed 3-way fan
                for (const tx of [leftTurretX, rightTurretX]) {
                  const baseAng = Math.atan2(s.playerY - turretY, s.playerX - tx);
                  for (const off of [-0.22, 0, 0.22]) {
                    const spd = 182 * speedBoost;
                    spawnEnemyBullet(
                      tx,
                      turretY,
                      Math.cos(baseAng + off) * spd,
                      Math.sin(baseAng + off) * spd,
                      4.5,
                      '#ef4444',
                      '#fda4af'
                    );
                  }
                }
                e.bossPatternIdx += 1;
                e.fireTimer = 0.95;
              }
            }
          }
          continue;
        }

        // Standard enemy movement & special behaviors
        if (e.kind === 'bee') {
          if (e.state === 'telegraph') {
            e.x = e.diveStartX + Math.sin(nowSec * 48) * 3;
            e.stateTimer -= dt;
            if (e.stateTimer <= 0) {
              e.state = 'diving';
              e.stateTimer = 0;
            }
          } else if (e.state === 'diving') {
            e.stateTimer += dt * 0.72 * speedBoost;
            const t = e.stateTimer;
            // Sweeping Galaga swoop curve down toward player lane then looping back
            e.x =
              e.diveStartX +
              (e.diveTargetX - e.diveStartX) * Math.sin(Math.min(1, t) * Math.PI * 0.5) +
              Math.sin(t * Math.PI * 2) * 44;
            e.y = e.diveStartY + t * 340;

            e.fireTimer -= dt;
            if (e.fireTimer <= 0 && e.y < CANVAS_H - 130) {
              e.fireTimer = 0.9;
              const base = Math.atan2(s.playerY - e.y, s.playerX - e.x);
              for (const off of [-0.26, 0, 0.26]) {
                spawnEnemyBullet(
                  e.x,
                  e.y + 12,
                  Math.cos(base + off) * 165 * speedBoost,
                  Math.sin(base + off) * 165 * speedBoost,
                  4.5,
                  '#ef4444',
                  '#fde047'
                );
              }
            }
            if (e.y > CANVAS_H + 28) {
              e.y = -24;
              e.x = e.homeX + swayX;
              e.state = 'returning';
            }
          } else if (e.state === 'returning') {
            const targetX = e.homeX + swayX;
            const targetY = e.homeY + swayY;
            const returnLerp = 1 - Math.exp(-4.5 * dt);
            e.x += (targetX - e.x) * returnLerp;
            e.y += (targetY - e.y) * returnLerp;
            if (Math.hypot(targetX - e.x, targetY - e.y) < 8) {
              e.state = 'formation';
            }
          } else {
            e.x = e.homeX + swayX;
            e.y = e.homeY + swayY;
            e.fireTimer -= dt;
            if (e.fireTimer <= 0) {
              e.fireTimer = 2.6 + Math.random() * 2.0;
              spawnEnemyBullet(e.x, e.y + 12, 0, 155 * speedBoost, 4.5, '#ef4444', '#fde047');
            }
          }
          continue;
        }

        if (e.kind === 'phantom') {
          if (e.state === 'teleporting') {
            e.stateTimer -= dt;
            if (e.stateTimer <= 0) {
              spawnSparks(e.x, e.y, ['#38bdf8', '#f472b6'], 6, 0.8);
              e.x = e.teleX;
              e.y = e.teleY;
              e.homeX = e.teleX;
              e.homeY = e.teleY;
              e.state = 'formation';
              e.stateTimer = 2.4 + Math.random() * 2.2;
              spawnPixelfx('critImpact', e.x, e.y, '#38bdf8', '#f472b6', 0.75, 0.24);
              // Fire aimed twin plasma bolts right after blink!
              const ang = Math.atan2(s.playerY - e.y, s.playerX - e.x);
              const pxOff = -Math.sin(ang) * 7;
              const pyOff = Math.cos(ang) * 7;
              const spd = 195 * speedBoost;
              spawnEnemyBullet(e.x + pxOff, e.y + pyOff, Math.cos(ang) * spd, Math.sin(ang) * spd, 4.5, '#ef4444', '#a5f3fc');
              spawnEnemyBullet(e.x - pxOff, e.y - pyOff, Math.cos(ang) * spd, Math.sin(ang) * spd, 4.5, '#ef4444', '#a5f3fc');
            }
          } else {
            e.x = e.homeX + Math.sin(s.formationClock * 2.2 + e.phaseOffset) * 14;
            e.y = e.homeY + Math.cos(s.formationClock * 1.8 + e.phaseOffset) * 6;
            e.stateTimer -= dt;
            if (e.stateTimer <= 0) {
              e.state = 'teleporting';
              e.stateTimer = 0.65;
              e.teleX = clamp(58 + Math.random() * (CANVAS_W - 116), 58, CANVAS_W - 58);
              e.teleY = clamp(76 + Math.random() * 140, 72, 224);
            }
          }
          continue;
        }

        // Slime, Prism Cruiser, Prism Drone formation behavior
        e.x = e.homeX + swayX;
        e.y = e.homeY + swayY;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          if (e.kind === 'slime') {
            e.fireTimer = 2.8 + Math.random() * 2.6;
            // Slow welcoming single red-ringed bullet
            spawnEnemyBullet(e.x, e.y + 11, (Math.random() - 0.5) * 18, 128 * speedBoost, 4.5, '#ef4444', '#fef08a');
          } else if (e.kind === 'cruiser') {
            e.fireTimer = Math.max(1.8, 2.7 - loop * 0.2) + Math.random() * 0.7;
            // Radial 6-way (or 8-way on higher loops) crystal star burst
            const rays = loop > 0 ? 8 : 6;
            const rot = nowSec * 0.7 + e.id;
            const spd = 135 * speedBoost;
            for (let i = 0; i < rays; i++) {
              const a = rot + (i / rays) * Math.PI * 2;
              spawnEnemyBullet(e.x, e.y + 6, Math.cos(a) * spd, Math.sin(a) * spd, 4.5, '#f43f5e', '#e9d5ff');
            }
          } else if (e.kind === 'prismDrone') {
            e.fireTimer = 2.4 + Math.random() * 1.9;
            const ang = Math.atan2(s.playerY - e.y, s.playerX - e.x);
            spawnEnemyBullet(e.x, e.y + 10, Math.cos(ang) * 155 * speedBoost, Math.sin(ang) * 155 * speedBoost, 4.5, '#f43f5e', '#fde047');
          }
        }
      }

      // 4. Update Player Bullets & Collisions with Enemies (fixed 60Hz trail cadence)
      s.trailAccum += dt;
      let emitTrailStep = false;
      if (s.trailAccum >= 1 / 60) {
        s.trailAccum %= 1 / 60;
        s.trailTick += 1;
        emitTrailStep = true;
      }
      const nextPlayerBullets: PlayerBullet[] = [];
      for (let bIdx = 0; bIdx < s.playerBullets.length; bIdx++) {
        const b = s.playerBullets[bIdx];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y < -34 || b.x < -20 || b.x > CANVAS_W + 20) continue;

        // Crisp velocity-aligned bullet trails (fixed 60Hz cadence, invariant on 144Hz/240Hz)
        if (
          emitTrailStep &&
          ((b.piercing && s.trailTick % 2 === 0) ||
            (!b.piercing && !b.isWingman && (s.trailTick + bIdx) % 4 === 0))
        ) {
          emitKoiTrail(
            s.koiParticles,
            b.x,
            b.y + b.h * 0.4,
            b.color,
            'slashSpark',
            b.piercing ? 3.8 : 2.6
          );
        }

        let consumed = false;
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i];
          if (e.y + e.h * 0.5 < 0) continue;
          if (b.piercing && b.hitIds?.has(e.id)) continue;

          if (
            Math.abs(b.x - e.x) < (e.w + b.w) * 0.5 &&
            Math.abs(b.y - e.y) < (e.h + b.h) * 0.5
          ) {
            e.hp -= b.damage;
            e.hitFlash = 0.1;

            if (b.piercing) {
              b.hitIds?.add(e.id);
              spawnPixelfx('critImpact', b.x, b.y, '#06b6d4', '#e0f2fe', 0.75, 0.2);
            } else {
              consumed = true;
              spawnSparks(b.x, b.y, [b.color, '#ffffff'], 3, 0.7);
            }

            if (e.hp <= 0) {
              s.enemies.splice(i, 1);
              handleEnemyDefeated(e);
            } else if (e.kind === 'boss') {
              emitKoiElectricHit(
                s.koiParticles,
                b.x,
                b.y,
                b.piercing ? '#06b6d4' : '#f43f5e',
                b.piercing ? 7 : 5
              );
              if (!b.piercing && Math.random() < 0.25) {
                spawnPixelfx('critImpact', b.x, b.y, '#f43f5e', '#fde047', 0.7, 0.18);
              }
            } else if (b.piercing || e.kind === 'cruiser') {
              emitKoiTrail(s.koiParticles, b.x, b.y, b.color, 'slashSpark', 3.4);
            }

            if (consumed) break;
          }
        }

        if (!consumed) {
          nextPlayerBullets.push(b);
        }
      }
      s.playerBullets = nextPlayerBullets;

      // 5. Enemy-Player direct collision check
      if (s.invulnTimer <= 0) {
        for (const e of s.enemies) {
          if (
            Math.abs(s.playerX - e.x) < e.w * 0.42 + PLAYER_HITBOX_R &&
            Math.abs(s.playerY - e.y) < e.h * 0.42 + PLAYER_HITBOX_R
          ) {
            damagePlayer();
            break;
          }
        }
      }

      // 6. Update Enemy Bullets & Hitbox Check
      const nextEnemyBullets: EnemyBullet[] = [];
      let maxClearRadius = 0;
      for (const b of s.enemyBullets) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.age += dt;
        if (b.x < -16 || b.x > CANVAS_W + 16 || b.y < -16 || b.y > CANVAS_H + 16) continue;

        if (
          s.phase === 'playing' &&
          s.invulnTimer <= 0 &&
          Math.hypot(b.x - s.playerX, b.y - s.playerY) < b.r + PLAYER_HITBOX_R
        ) {
          maxClearRadius = Math.max(maxClearRadius, damagePlayer());
          continue;
        }
        nextEnemyBullets.push(b);
      }
      s.enemyBullets =
        maxClearRadius > 0
          ? nextEnemyBullets.filter(
              (b) => Math.hypot(b.x - s.playerX, b.y - s.playerY) > maxClearRadius
            )
          : nextEnemyBullets;

      // 7. Update Power-Up Drops
      const nextDrops: PowerUpDrop[] = [];
      for (const drop of s.drops) {
        drop.y += drop.vy * dt;
        drop.age += dt;
        // Gentle magnetic pull when close to player
        const dist = Math.hypot(s.playerX - drop.x, s.playerY - drop.y);
        if (s.phase === 'playing' && dist < 76 && dist > 1) {
          drop.x += ((s.playerX - drop.x) / dist) * 160 * dt;
          drop.y += ((s.playerY - drop.y) / dist) * 160 * dt;
        }
        if (s.phase === 'playing' && dist < 26) {
          applyPowerUp(drop);
          continue;
        }
        if (drop.y < CANVAS_H + 24) {
          nextDrops.push(drop);
        }
      }
      s.drops = nextDrops;

      // 8. Check Wave Clear / Victory Progression
      if (s.enemies.length === 0 && !s.waveClearPending && s.phase === 'playing') {
        s.waveClearPending = true;
        s.waveClearDelay = 1.9;
        for (const b of s.enemyBullets) {
          spawnSparks(b.x, b.y, ['#fde047', '#ffffff'], 2, 0.55);
        }
        s.enemyBullets = [];
        const clearedWave = s.waveNumber;
        const reward = getWaveClearCoins(clearedWave);
        const credit = tryAddTownHoneyCoins(reward);
        setWalletCoins(credit.coins);
        const awardedCoins = credit.ok ? credit.appliedDelta : 0;
        if (!credit.ok) {
          s.creditFailed = true;
          s.storageWarning = true;
        }
        if (awardedCoins > 0) {
          s.sessionCoins += awardedCoins;
        }
        s.lastRewardCoins = awardedCoins;
        s.score += clearedWave * 250;

        // Gain +1 Smart Bomb every 2 waves!
        let bombMsg = '';
        if (clearedWave % 2 === 0 && s.bombs < MAX_BOMBS) {
          s.bombs += 1;
          bombMsg = ' · +1 星爆弹';
        }

        updateBestIfNeeded(s.score, clearedWave + 1);

        if (clearedWave === 5) {
          // Full 5-Wave Victory celebration!
          s.victoryClearedWave = 5;
          s.phase = 'victory';
          s.phaseEnteredAt = performance.now();
          s.waveClearPending = false;
          emitKoiVictoryShower(s.koiParticles, CANVAS_W * 0.28, CANVAS_H * 0.44, 24);
          emitKoiVictoryShower(s.koiParticles, CANVAS_W * 0.72, CANVAS_H * 0.44, 24);
          playSfx('unlock');
          syncHudNow();
          return;
        } else {
          playSfx('heal');
          s.waveBannerTimer = 1.9;
          s.waveBannerTitle = `★ WAVE ${clearedWave} CLEAR!`;
          s.waveBannerSub =
            awardedCoins > 0
              ? `获得 +${awardedCoins} 蜜罐币${bombMsg}`
              : !credit.ok
                ? `存档写入失败，蜜罐币未入账${bombMsg}`
                : bombMsg
                  ? bombMsg.replace(/^ · /, '')
                  : '整备进入下一波！';
          emitKoiVictoryShower(s.koiParticles, CANVAS_W / 2, CANVAS_H * 0.44, 26);
          if (awardedCoins > 0) {
            spawnFloater(
              CANVAS_W / 2,
              CANVAS_H * 0.44,
              `+${awardedCoins} 蜜罐币${bombMsg}`,
              '#fde047',
              1.2
            );
          } else if (bombMsg) {
            spawnFloater(
              CANVAS_W / 2,
              CANVAS_H * 0.44,
              bombMsg.replace(/^ · /, ''),
              '#fde047',
              1.2
            );
          }
          syncHudNow();
        }
      }

      if (s.phase === 'playing' && s.waveClearPending) {
        s.waveClearDelay -= dt;
        if (s.waveClearDelay <= 0) {
          loadWave(s.waveNumber + 1, 'playing');
        }
      }

      // 9. Update VFX Entities (in-place compaction + refresh-rate invariant damping)
      const ptDrag = Math.pow(0.96, dt * 60);
      let pWrite = 0;
      for (let i = 0; i < s.particles.length; i++) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= ptDrag;
        p.vy *= ptDrag;
        p.life -= dt;
        if (p.life > 0) {
          s.particles[pWrite++] = p;
        }
      }
      s.particles.length = pWrite;

      let fxWrite = 0;
      for (let i = 0; i < s.fxList.length; i++) {
        const fx = s.fxList[i];
        fx.life -= dt;
        if (fx.life > 0) {
          s.fxList[fxWrite++] = fx;
        }
      }
      s.fxList.length = fxWrite;

      let swWrite = 0;
      for (let i = 0; i < s.shockwaves.length; i++) {
        const sw = s.shockwaves[i];
        sw.life -= dt;
        const t = 1 - Math.max(0, sw.life / sw.maxLife);
        sw.radius = 14 + (sw.maxRadius - 14) * (1 - Math.pow(1 - t, 2.2));
        if (sw.life > 0) {
          s.shockwaves[swWrite++] = sw;
        }
      }
      s.shockwaves.length = swWrite;

      let flWrite = 0;
      for (let i = 0; i < s.floaters.length; i++) {
        const fl = s.floaters[i];
        fl.y += fl.vy * dt;
        fl.life -= dt;
        if (fl.life > 0) {
          s.floaters[flWrite++] = fl;
        }
      }
      s.floaters.length = flWrite;
    };

    const renderScene = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (canvas.width <= 0 || canvas.height <= 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = stateRef.current;
      const nowSec = nowMs / 1000;
      const waveMeta = getWaveMeta(s.waveNumber);

      ctx.imageSmoothingEnabled = false;
      ctx.save();
      try {

      // Light arcade screen shake
      if (s.shakeTime > 0 && s.shakeMag > 0 && !isPixelcoreReducedMotion()) {
        const ox = Math.round((Math.random() - 0.5) * 2 * s.shakeMag);
        const oy = Math.round((Math.random() - 0.5) * 2 * s.shakeMag);
        ctx.translate(ox, oy);
      }

      // 1. Deep 3-layer parallax starfield + nebula bands
      drawNebulaAndStars(ctx, s.stars, waveMeta, nowSec);

      // 2. Smart Bomb expanding pixel shockwave rings
      for (const sw of s.shockwaves) {
        const segs = 36;
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const rx = snap2(sw.x + Math.cos(a) * sw.radius);
          const ry = snap2(sw.y + Math.sin(a) * sw.radius);
          pxRect(ctx, rx - 3, ry - 3, 6, 6, sw.color);
          pxRect(ctx, rx - 1, ry - 1, 2, 2, sw.core);
        }
      }

      // 3. Falling Power-Up Capsules
      for (const drop of s.drops) {
        drawPowerUpCapsule(ctx, drop, nowSec);
      }

      // 4. Player Bullets & Piercing Railgun Beams
      for (const b of s.playerBullets) {
        const bx = snap2(b.x - b.w / 2);
        const by = snap2(b.y - b.h / 2);
        pxRect(ctx, bx - 1, by - 1, b.w + 2, b.h + 2, '#0f172a');
        pxRect(ctx, bx, by, b.w, b.h, b.color);
        pxRect(ctx, bx + 1, by + 1, Math.max(2, b.w - 2), Math.max(4, b.h - 2), b.core);
      }

      // 5. Enemies & Mothership Boss
      for (const e of s.enemies) {
        drawEnemySprite(ctx, e, nowSec);
      }

      // 6. Wingman Drones
      for (let i = 0; i < s.wingmen; i++) {
        const side = i === 0 ? -1 : 1;
        const wx = s.playerX + side * (32 + Math.sin(nowSec * 3.4 + i) * 4);
        const wy = s.playerY + 6 + Math.cos(nowSec * 4.2 + i) * 4;
        drawWingmanDrone(ctx, wx, wy, character, nowSec);
      }

      // 7. Customized Furry Ace Fighter Ship
      drawFurryFighter(
        ctx,
        s.playerX,
        s.playerY,
        character,
        s.hasShield,
        s.laserTimer > 0,
        s.invulnTimer,
        nowSec
      );

      // 8. Enemy Bullets (Rendered on top of ships so dodging is ALWAYS crisp!)
      for (const b of s.enemyBullets) {
        drawEnemyBullet(ctx, b, nowSec);
      }

      // 9. Pixel Sparks, Kinetic Pixelfx Explosions & Koi-Density Micro-Pixel Particles
      for (const p of s.particles) {
        pxRect(ctx, snap2(p.x), snap2(p.y), p.size, p.size, p.color);
      }
      for (const fx of s.fxList) {
        drawPixelfxEffect(ctx, fx, nowMs);
      }
      renderKoiParticles(ctx, s.koiParticles, nowMs);

      // 10. Floating Score / Power-Up Labels
      for (const fl of s.floaters) {
        ctx.save();
        try {
          ctx.globalAlpha = clamp(fl.life / fl.maxLife, 0, 1);
          ctx.font = `bold ${Math.max(10, Math.round(12 * fl.scale))}px monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#090d1e';
          ctx.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
          ctx.fillStyle = fl.color;
          ctx.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
        } finally {
          ctx.restore();
        }
      }

      // 11. Top Boss HP Bar (Wave 5 & Endless Boss Waves)
      const boss = s.enemies.find((e) => e.kind === 'boss');
      if (boss) {
        const barW = 360;
        const barX = Math.floor((CANVAS_W - barW) / 2);
        const barY = 12;
        const pct = clamp(boss.hp / boss.maxHp, 0, 1);
        pxRect(ctx, barX - 4, barY - 4, barW + 8, 22, '#090d1e');
        pxRect(ctx, barX - 2, barY - 2, barW + 4, 18, boss.bossPhase === 2 ? '#f43f5e' : '#818cf8');
        pxRect(ctx, barX, barY, barW, 14, '#1e1b4b');
        pxRect(
          ctx,
          barX,
          barY,
          Math.round(barW * pct),
          14,
          boss.bossPhase === 2 ? '#ef4444' : '#a855f7'
        );
        pxRect(
          ctx,
          barX,
          barY,
          Math.round(barW * pct),
          4,
          boss.bossPhase === 2 ? '#fca5a5' : '#e9d5ff'
        );
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(
          `★ 暗影巨舰母体 · PHASE ${boss.bossPhase} (${Math.ceil(pct * 100)}%)`,
          CANVAS_W / 2,
          barY + 7
        );
      }

      // 12. In-Canvas Wave Announcement Banner
      if (s.phase === 'playing' && s.waveBannerTimer > 0) {
        const alpha = clamp(s.waveBannerTimer * 1.4, 0, 1);
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          pxRect(ctx, 74, CANVAS_H * 0.41, CANVAS_W - 148, 56, 'rgba(9, 13, 30, 0.88)');
          pxRect(ctx, 74, CANVAS_H * 0.41, CANVAS_W - 148, 2, waveMeta.accent);
          pxRect(ctx, 74, CANVAS_H * 0.41 + 54, CANVAS_W - 148, 2, waveMeta.accent);
          ctx.font = 'bold 16px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(s.waveBannerTitle, CANVAS_W / 2, CANVAS_H * 0.41 + 21);
          ctx.font = 'bold 11px monospace';
          ctx.fillStyle = '#fde68a';
          ctx.fillText(s.waveBannerSub, CANVAS_W / 2, CANVAS_H * 0.41 + 41);
        } finally {
          ctx.restore();
        }
      }

      // 13. Brief Impact / Smart Bomb Screen Flash
      if (s.flashAlpha > 0.01 && !isPixelcoreReducedMotion()) {
        ctx.save();
        try {
          ctx.globalAlpha = s.flashAlpha;
          ctx.fillStyle = s.flashColor;
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        } finally {
          ctx.restore();
        }
      }

      } finally {
        ctx.restore();
      }
    };

    pausedFrameDrawnRef.current = false;

    const isOccluded = () => isElementOccludedByBlockingDialog(modalRef.current);

    const tick = (nowMs: number) => {
      rafId = 0;
      if (disposed || (typeof document !== 'undefined' && document.hidden) || occludedRef.current) {
        return;
      }
      const s = stateRef.current;
      if (s.phase === 'paused' && pausedFrameDrawnRef.current) {
        return;
      }
      if (s.phase === 'paused') {
        lastTime = nowMs;
        renderScene(nowMs);
        pausedFrameDrawnRef.current = true;
        return;
      }
      pausedFrameDrawnRef.current = false;

      inTick = true;
      try {
        const dt = Math.min(0.05, Math.max(0, (nowMs - lastTime) / 1000));
        lastTime = nowMs;

        if (dt > 0) {
          updateSimulation(dt, nowMs / 1000);
        }
        renderScene(nowMs);

        if (s.phase === 'playing' && nowMs - s.lastHudSyncAt > 110) {
          s.lastHudSyncAt = nowMs;
          syncHudNow();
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
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    wakeLoopRef.current = startRaf;
    stopLoopRef.current = stopRaf;

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        stopRaf();
      } else {
        pausedFrameDrawnRef.current = false;
        lastTime = performance.now();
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
  }, [
    open,
    character,
    allocId,
    handleEnemyDefeated,
    loadWave,
    maybeDropPowerUp,
    playSfx,
    spawnFloater,
    spawnPixelfx,
    spawnSparks,
    syncHudNow,
    triggerShake,
    updateBestIfNeeded,
  ]);

  const handleCanvasPointerMove = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const sx = ((clientX - rect.left) / rect.width) * CANVAS_W;
    const sy = ((clientY - rect.top) / rect.height) * CANVAS_H;
    const s = stateRef.current;
    s.mouseTargetX = clamp(sx, PLAYER_MIN_X, PLAYER_MAX_X);
    s.mouseTargetY = clamp(sy, PLAYER_MIN_Y, PLAYER_MAX_Y);
    s.mouseActive = true;
  };

  if (!open) return null;

  const currentWaveMeta = getWaveMeta(hud.waveNumber);
  const maxUnlockedWave = Math.min(5, Math.max(1, best.maxWave));
  const honorGrade = getInvadersHonorGrade(hud.score);

  return (
    <div
      data-px-theme="arcade"
      role="dialog"
      aria-modal="true"
      aria-label="星穹像素弹幕防御战"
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
        <div className="px-modal-head flex-nowrap gap-1.5 px-2 py-2 sm:gap-2 sm:px-3.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <PixelArcadeCartridgeIcon id="galaga" size={24} className="!h-5 !w-5 shrink-0 sm:!h-8 sm:!w-8 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6" />
            <h2 className="truncate whitespace-nowrap text-[13px] font-black tracking-normal text-[var(--px-head-fg)] sm:text-base sm:tracking-wide">
              星穹像素弹幕防御战
            </h2>
            <span className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap text-[10px] sm:inline-flex">
              <PixelUiIcon name={currentWaveMeta.icon} size={11} />
              <span>
                {hud.waveNumber > 5 ? `无尽 Wave ${hud.waveNumber}` : `Wave ${hud.waveNumber}/5`}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
            <div className="px-plate hidden shrink-0 whitespace-nowrap py-0.5 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={13} />
              <span>{walletCoins}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setAutoFire((v) => !v);
                playSfx('click');
              }}
              data-active={autoFire ? 'true' : undefined}
              aria-pressed={autoFire}
              aria-label="自动连发"
              className={`px-btn shrink-0 whitespace-nowrap text-[11px] max-sm:!h-[32px] max-sm:!w-[32px] max-sm:!min-h-0 max-sm:!min-w-0 max-sm:!p-0 ${autoFire ? 'px-btn-accent' : ''}`}
              title="切换自动开火"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span className="hidden md:inline">自动火:{autoFire ? '开' : '关'}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                togglePause();
              }}
              disabled={hud.phase !== 'playing' && hud.phase !== 'paused'}
              className={`px-btn shrink-0 whitespace-nowrap px-2 py-1 text-[11px] max-sm:!h-[32px] max-sm:!w-[32px] max-sm:!min-h-0 max-sm:!min-w-0 max-sm:!p-0 disabled:opacity-40 ${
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
                startFreshRun(1);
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
              className="px-btn px-btn-icon shrink-0 max-sm:!h-[32px] max-sm:!w-[32px] max-sm:!min-h-0 max-sm:!min-w-0 max-sm:!p-0"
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

        {/* Main Body: Vertical Arcade Canvas + Right HUD */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden sm:flex-row sm:overflow-hidden">
          {/* Playfield Canvas */}
          <div className="flex min-h-[240px] min-w-0 flex-1 flex-col items-center justify-center gap-1.5 sm:min-h-0 [@media(max-height:480px)]:min-h-0">
            <div className="px-arcade-stage relative min-h-[220px] w-full sm:min-h-0 [@media(max-height:480px)_and_(max-width:519px)]:min-h-[176px] [@media(max-height:480px)_and_(min-width:520px)]:min-h-0">
              <div
                className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#050816] shadow-[4px_4px_0_0_#070412]"
                style={{ '--px-aspect': String(CANVAS_W / CANVAS_H) } as CSSProperties}
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    handleCanvasPointerMove(e.clientX, e.clientY);
                    if (stateRef.current.phase !== 'playing') return;
                    activePointerIdRef.current = e.pointerId;
                    stateRef.current.mouseDown = true;
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // Ignore pointer capture errors on synthetic/unsupported pointers
                    }
                  }}
                  onPointerMove={(e) => {
                    if (
                      activePointerIdRef.current !== null &&
                      e.pointerId !== activePointerIdRef.current
                    ) {
                      return;
                    }
                    handleCanvasPointerMove(e.clientX, e.clientY);
                  }}
                  onPointerUp={(e) => {
                    if (activePointerIdRef.current === e.pointerId) {
                      activePointerIdRef.current = null;
                      stateRef.current.mouseDown = false;
                    }
                  }}
                  onPointerCancel={(e) => {
                    if (activePointerIdRef.current === e.pointerId) {
                      activePointerIdRef.current = null;
                      stateRef.current.mouseDown = false;
                    }
                  }}
                  onLostPointerCapture={(e) => {
                    if (activePointerIdRef.current === e.pointerId) {
                      activePointerIdRef.current = null;
                      stateRef.current.mouseDown = false;
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    triggerSmartBomb();
                  }}
                  className="block h-full w-full cursor-crosshair select-none touch-none"
                />
              </div>

              {/* Ready / Title Overlay */}
              {hud.phase === 'ready' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2.5 text-center sm:p-4 [@media(max-height:480px)]:p-2">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <PixelArcadeCartridgeIcon id="galaga" size={32} className="mb-1 sm:mb-1.5 [@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6 [@media(max-height:480px)]:mb-0.5" />
                  <div className="px-plate mb-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] text-cyan-200 sm:px-3 sm:text-[11px] [@media(max-height:480px)]:mb-0.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <StorySpeakerPortrait
                      speakerId={resolvePlayerPortraitSpeakerId(character.species)}
                      speakerName={character.nickname}
                      size="xs"
                      className="!h-5 !w-5"
                    />
                    <span>{character.nickname} · 王牌福瑞战机已就绪</span>
                  </div>
                  <h3 className="text-lg font-black tracking-wide text-white sm:text-3xl [@media(max-height:480px)]:text-base [@media(max-height:480px)]:leading-tight">
                    星穹像素弹幕防御战
                  </h3>
                  <p className="mt-1 max-w-sm text-[11px] text-slate-300 sm:mt-1.5 sm:text-xs [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-snug">
                    5大波次渐进弹幕战 · 暗影巨舰母体 Boss · 4种强力星穹掉落道具与清屏星爆弹！
                  </p>

                  {/* Quick Wave Selector */}
                  <div className="mt-2 flex flex-wrap justify-center gap-1 sm:mt-3.5 sm:gap-1.5 [@media(max-height:480px)]:mt-1.5 [@media(max-height:480px)]:gap-1">
                    {WAVES.map((w) => {
                      const unlocked = w.number <= maxUnlockedWave;
                      return (
                        <button
                          key={w.number}
                          type="button"
                          disabled={!unlocked}
                          onClick={(e) => {
                            e.stopPropagation();
                            startFreshRun(w.number);
                          }}
                          className={`px-btn text-[11px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                            unlocked ? '' : 'cursor-not-allowed opacity-45'
                          }`}
                        >
                          <PixelUiIcon name={w.icon} size={13} />
                          <span>W{w.number}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startFreshRun(1);
                    }}
                    className="px-btn px-btn-accent mt-2.5 px-5 py-2 text-xs sm:mt-4 sm:px-6 sm:py-2.5 sm:text-sm [@media(max-height:480px)]:mt-2 [@media(max-height:480px)]:px-4 [@media(max-height:480px)]:py-1.5 [@media(max-height:480px)]:text-xs"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>起飞出击（Wave 1）</span>
                  </button>

                  <p className="mt-1.5 text-[10px] text-slate-400 sm:mt-2.5 sm:text-[11px] [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:text-[10px]">
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      鼠标跟随 / WASD 闪避 · 默认自动开火 · Space / 右键 释放清屏星爆弹
                    </span>
                    <span className="md:hidden [@media(pointer:coarse)]:inline">
                      指尖拖动闪避 · 默认自动开火 · 点击星爆弹按钮清屏
                    </span>
                  </p>
                  </div>
                </div>
              )}

              {/* Pause Overlay */}
              {hud.phase === 'paused' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#0e0c1d]/92 p-2.5 text-center sm:p-4">
                  <div className="px-card m-auto w-full max-w-sm bg-[#0f1024]/96 px-4 py-4 text-center sm:px-5 sm:py-5">
                    <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#131d47] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <Pause className="h-5 w-5 text-cyan-200" />
                    </div>
                    <h3 className="text-lg font-black tracking-wide text-white">游戏已暂停</h3>
                    <p className="mt-1 hidden font-mono text-[10px] font-bold text-slate-300 md:block [@media(pointer:coarse)]:hidden">
                      [P / Space] 继续 · [R] 重开
                    </p>
                    <p className="mt-1 inline-flex flex-wrap items-center justify-center gap-1 text-[11px] text-slate-400">
                      <span>Wave {hud.waveNumber} (</span>
                      <PixelUiIcon name={currentWaveMeta.icon} size={12} />
                      <span>{currentWaveMeta.name}) · 得分 {hud.score.toLocaleString()}</span>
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
                          继续战斗
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P / Space]</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startFreshRun(1);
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
              )}

              {/* Wave 5 Boss Victory Overlay */}
              {hud.phase === 'victory' && (
                <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-[#140a26]/94 p-2.5 text-center sm:p-4">
                  <div className="m-auto flex w-full max-w-md flex-col items-center">
                  <div className="mb-1 flex items-center justify-center gap-2">
                    <PixelUiIcon name="sparkle" size={18} />
                    <div className="flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#36200b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                      <PixelUiIcon name="crown" size={24} />
                    </div>
                    <PixelUiIcon name="sparkle" size={18} />
                  </div>
                  <h3 className="mt-0.5 text-xl font-black text-amber-200 sm:text-2xl">
                    星穹胜利！暗影巨舰母体已击毁！
                  </h3>

                  {/* Honor Grade Medal + New Record Badge */}
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    <div
                      className={`inline-flex items-center gap-1.5 border-2 px-2.5 py-0.5 shadow-[inset_1px_1px_0_rgba(255,255,255,0.22),2px_2px_0_#070412] ${honorGrade.badgeClass}`}
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center border-2 font-mono text-xs font-black leading-none ${honorGrade.letterClass}`}
                      >
                        {honorGrade.grade}
                      </span>
                      <span className="text-xs font-black tracking-wide">
                        评级 {honorGrade.grade} · {honorGrade.title}
                      </span>
                    </div>
                    {hud.isNewRecord && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-2.5 py-0.5 text-xs font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-xs text-slate-300">
                    最终得分 <strong className="text-white">{hud.score.toLocaleString()}</strong> · 最高连击{' '}
                    <strong className="text-pink-300">{hud.maxCombo}x</strong> · 母舰悬赏{' '}
                    <strong className="inline-flex items-center gap-0.5 align-bottom text-amber-300">
                      <span>+{hud.lastRewardCoins}</span>
                      <PixelUiIcon name="honey" size={13} />
                    </strong>
                  </p>
                  {(hud.creditFailed || hud.storageWarning) && (
                    <div
                      role="alert"
                      className="mt-2 border border-rose-400/70 bg-rose-950/75 px-3 py-1.5 text-[11px] font-bold text-rose-200"
                    >
                      × 存储空间不足，{hud.creditFailed ? '部分蜜罐币或最高纪录未能保存' : '本局最高纪录未能保存'}，请释放空间后重试。
                    </div>
                  )}
                  <div className="mt-3.5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        continueEndless();
                      }}
                      className="px-btn px-btn-accent px-4 py-2 text-xs"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>挑战无尽 Wave 6+ (+1命 +1星爆弹)</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startFreshRun(1);
                      }}
                      className="px-btn px-3.5 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>重玩 Wave 1</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClose();
                      }}
                      className="px-btn px-3.5 py-2 text-xs"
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
                  <div className="mb-1 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#3a1220] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <PixelUiIcon name="skull" size={24} />
                  </div>
                  <h3 className="mt-0.5 text-2xl font-black text-rose-200">战机护甲耗尽</h3>

                  {/* Honor Grade Medal + New Record Badge */}
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    <div
                      className={`inline-flex items-center gap-1.5 border-2 px-2.5 py-0.5 shadow-[inset_1px_1px_0_rgba(255,255,255,0.22),2px_2px_0_#070412] ${honorGrade.badgeClass}`}
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center border-2 font-mono text-xs font-black leading-none ${honorGrade.letterClass}`}
                      >
                        {honorGrade.grade}
                      </span>
                      <span className="text-xs font-black tracking-wide">
                        评级 {honorGrade.grade} · {honorGrade.title}
                      </span>
                    </div>
                    {hud.isNewRecord && (
                      <span className="inline-flex items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-[#452807] via-[#5e3809] to-[#452807] px-2.5 py-0.5 text-xs font-black tracking-wide text-amber-200 shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),2px_2px_0_#070412]">
                        ★ 刷新最高纪录!
                      </span>
                    )}
                  </div>

                  <p className="mt-2 inline-flex flex-wrap items-center justify-center gap-1 text-xs text-slate-300">
                    <span>止步于 Wave {hud.waveNumber} (</span>
                    <PixelUiIcon name={currentWaveMeta.icon} size={13} />
                    <span>{currentWaveMeta.name}) · 得分</span>
                    <strong className="text-white">{hud.score.toLocaleString()}</strong>
                    <span>· 最高连击</span>
                    <strong className="text-cyan-300">{hud.maxCombo}x</strong>
                  </p>
                  {hud.sessionCoins > 0 && (
                    <div className="px-plate mt-2 inline-flex items-center gap-1 px-3 py-1 text-xs text-amber-200">
                      <PixelUiIcon name="honey" size={14} />
                      <span>本局共收获 +{hud.sessionCoins} 蜜罐币！</span>
                    </div>
                  )}
                  {(hud.creditFailed || hud.storageWarning) && (
                    <div
                      role="alert"
                      className="mt-2 border border-rose-400/70 bg-rose-950/75 px-3 py-1.5 text-[11px] font-bold text-rose-200"
                    >
                      × 存储空间不足，{hud.creditFailed ? '部分蜜罐币或最高纪录未能保存' : '本局最高纪录未能保存'}，请释放空间后重试。
                    </div>
                  )}
                  <div className="mt-3.5 flex gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startFreshRun(1);
                      }}
                      className="px-btn px-btn-accent px-5 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        再次出击
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [Space / R]</span>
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

          {/* Right Compact HUD Panel */}
          <div className="flex min-h-0 w-full shrink-0 flex-col gap-1.5 overflow-y-auto pr-0.5 max-sm:max-h-[34%] sm:w-[228px] md:w-[252px] [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:w-[196px] [@media(max-height:480px)_and_(min-width:520px)]:!max-h-none [@media(max-height:480px)_and_(min-width:640px)]:w-[240px] [@media(max-height:480px)]:gap-1">
            {/* Score, Lives & Smart Bombs Card */}
            <div className="px-card p-2 [@media(max-height:480px)]:p-1.5">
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
                <span className="text-[11px] font-bold text-pink-300">
                  连击 {hud.combo}x
                </span>
              </div>

              {/* Lives */}
              <div className="mt-1.5 flex items-center justify-between border-t-2 border-[var(--px-ink)] pt-1.5 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:pt-1">
                <span className="text-[11px] font-bold text-[var(--px-muted)]">战机耐久</span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: MAX_LIVES }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className={`h-3.5 w-3.5 transition ${
                        idx < hud.lives ? 'fill-rose-500 text-rose-400' : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Smart Bombs */}
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--px-muted)]">星爆清屏弹</span>
                <button
                  type="button"
                  disabled={hud.phase !== 'playing' || hud.bombs <= 0}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerSmartBomb();
                  }}
                  className="px-btn px-btn-accent min-h-[36px] [@media(max-height:480px)]:min-h-[28px] px-3 py-1 [@media(max-height:480px)]:py-0.5 text-[10px] disabled:opacity-40"
                  title="Space / 右键释放清屏星爆弹"
                >
                  <Zap className="h-3 w-3 fill-current" />
                  <span>x{hud.bombs}</span>
                </button>
              </div>
            </div>

            {/* Active Weapon & Buff Status */}
            <div className="px-card p-2 [@media(max-height:480px)]:p-1.5">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="sword" size={11} />
                  <span>战机武装</span>
                </span>
                <span className="text-[10px] text-[var(--px-muted)]">敌机剩余 {hud.enemiesRemaining}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                <div className="border-2 border-amber-400/60 bg-[var(--px-bg-2)] px-1.5 py-1">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-amber-200">
                      <PixelUiIcon name="bow" size={11} />
                      <span>散射</span>
                    </span>
                    <span className="font-mono text-white">Lv.{hud.shotLevel}/3</span>
                  </div>
                </div>
                <div
                  className={`border-2 px-1.5 py-1 ${
                    hud.hasShield
                      ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                      : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1">
                      <Shield className="h-3 w-3" /> 护盾
                    </span>
                    <span>{hud.hasShield ? '已就绪' : '无'}</span>
                  </div>
                </div>
                <div
                  className={`border-2 px-1.5 py-1 ${
                    hud.laserTimer > 0.05
                      ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200'
                      : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>贯通炮</span>
                    </span>
                    <span className="font-mono">
                      {hud.laserTimer > 0.05 ? `${hud.laserTimer.toFixed(1)}s` : '--'}
                    </span>
                  </div>
                  <div className="px-bar mt-0.5 h-1">
                    <div
                      className="px-bar-fill bg-cyan-400 transition-all duration-100"
                      style={{
                        width: `${clamp((hud.laserTimer / LASER_DURATION_SEC) * 100, 0, 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div
                  className={`border-2 px-1.5 py-1 ${
                    hud.wingmen > 0
                      ? 'border-pink-400 bg-pink-950/60 text-pink-200'
                      : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="paw" size={11} />
                      <span>僚机</span>
                    </span>
                    <span className="font-mono">{hud.wingmen}/2</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Power-Ups Legend */}
            <div className="px-card p-2 [@media(max-height:480px)]:hidden">
              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-slate-300">
                <PixelUiIcon name="chest" size={11} />
                <span>4种星穹掉落</span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px]">
                {POWERUP_LIST.map((kind) => {
                  const p = POWERUP_META[kind];
                  return (
                    <div key={kind} className="border border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1.5 py-0.5">
                      <div className="flex items-center gap-1 font-bold leading-tight" style={{ color: p.light }}>
                        <PixelUiIcon name={p.icon} size={11} />
                        <span>{p.label}</span>
                      </div>
                      <div className="truncate text-[10px] leading-tight text-slate-400">{p.desc}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5-Wave Roadmap */}
            <div className="px-card p-2 [@media(max-height:480px)]:p-1.5">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <PixelUiIcon name="star" size={11} />
                  <span>5大星穹波次</span>
                </span>
                <span className="text-[10px] text-amber-300">最高 Wave {best.maxWave}</span>
              </div>
              <div className="space-y-0.5">
                {WAVES.map((w) => {
                  const activeIdx = (hud.waveNumber - 1) % 5;
                  const isCurrent = w.index === activeIdx;
                  const isCleared = hud.waveNumber > w.number;
                  return (
                    <div
                      key={w.number}
                      className={`flex items-center justify-between gap-1 border px-1.5 py-0.5 text-[10px] font-bold ${
                        isCurrent
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : isCleared
                            ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                            : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-slate-400'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1 truncate">
                        <PixelUiIcon name={w.icon} size={11} />
                        <span className="truncate">
                          W{w.number}. {w.name}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-amber-300">
                        <span>+{w.clearCoins}</span>
                        <PixelUiIcon name="honey" size={10} />
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Controls Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5 text-[11px] text-[var(--px-muted)] [@media(max-height:480px)]:hidden">
          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
            控制：<strong className="text-slate-200">鼠标跟随</strong> /{' '}
            <strong className="text-slate-200">WASD·方向键</strong> ·{' '}
            <strong className="text-amber-300">Space / 右键</strong> 清屏星爆弹 ·{' '}
            <strong className="text-slate-200">P</strong> 暂停 ·{' '}
            <strong className="text-slate-200">R</strong> 重开 ·{' '}
            <strong className="text-slate-200">Esc</strong> 退出
          </span>
          <span className="md:hidden [@media(pointer:coarse)]:inline">
            指尖拖动战机 · 点击星爆弹清屏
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
