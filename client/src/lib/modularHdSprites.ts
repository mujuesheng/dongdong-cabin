import {
  BOSS_HD_BBOXES,
  DESTRUCTIBLE_HD_BBOXES,
  MONSTER_HD_BBOXES,
  SINGLE_HD_BBOXES,
  type SpriteBbox,
} from './modularHdBboxes';
import { resolvePublicAssetUrl } from './publicAssetUrl';

// ============================================================================
// Modular HD Pixel-Art Asset Loader & Crisp Ground-Anchored Renderer
// Serves all 270 chroma-keyed modular assets from ./modular_hd/ with:
//   - Relative URLs (100% compatible with localhost, GitHub Pages & Android APK)
//   - Lazy on-demand loading + instant graceful fallback while loading
//   - Pure integer pixel-art rendering (imageSmoothingEnabled = false, zero shadowBlur)
//   - Pixel-tight bounding-box ground alignment & silhouette white hit-flash
// ============================================================================

export type ModularCategory =
  | 'buildings'
  | 'furniture'
  | 'props'
  | 'tilesets'
  | 'destructibles'
  | 'weapons'
  | 'monsters'
  | 'bosses'
  | 'monsters_8f'
  | 'bosses_8f';

// ============================================================================
// True 8-Frame Sheet Hot-Swap Registry (4×2 8-Frame .webp Strips — Zero 404s!)
// Future GPT 8-frame strips drop into:
//   ./modular_hd/monsters_8f/<kind>_<action>.webp
//   ./modular_hd/bosses_8f/<bossId>_<action>.webp
// Only keys explicitly listed below are fetched, guaranteeing zero 404 noise.
// ============================================================================
export type Modular8fAction = 'idle' | 'move' | 'telegraph' | 'attack' | 'hurt' | 'enraged';

export const READY_MONSTER_8F_SHEETS: ReadonlySet<string> = new Set<string>([
  // AUTO-READY-8F-START
  // AUTO-READY-8F-END
]);

export const READY_BOSS_8F_SHEETS: ReadonlySet<string> = new Set<string>([
  // AUTO-READY-8F-START
  // AUTO-READY-8F-END
]);

export interface ModularKineticOpts {
  timeMs: number;
  aiState: 'patrol' | 'telegraph' | 'attack' | 'recover' | 'jump' | 'orbCast';
  vx: number;
  vy: number;
  grounded: boolean;
  hurtFlash?: number;
  enragedPhase?: 1 | 2 | 3;
  accentColor?: string;
  altitudePx?: number; // px above floor for dynamic contact shadow
  phaseSeed?: number; // deterministic per-entity phase offset (breaks robotic lockstep!)
  aiTimerMs?: number; // remaining/elapsed state timer for monotonic windup & recovery curves
}

const IMAGE_CACHE_MAX_ENTRIES = 64;
const imageCache = new Map<string, HTMLImageElement>();

const MODULAR_MAX_RETRIES = 3;
const MODULAR_RETRY_BASE_MS = 2000;
const MAX_FAILED_RETRY_ENTRIES = 256;
interface FailedRetryState {
  retries: number;
  retryAfterMs: number;
}
const failedRetryAt = new Map<string, FailedRetryState>();

const MODULAR_ASSET_VER = '20261216m4_webp';

function nowModularMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function recordModularFailure(key: string, prevRetries: number): void {
  const retries = prevRetries + 1;
  if (failedRetryAt.size >= MAX_FAILED_RETRY_ENTRIES && !failedRetryAt.has(key)) {
    const oldestKey = failedRetryAt.keys().next().value;
    if (oldestKey !== undefined) failedRetryAt.delete(oldestKey);
  }
  failedRetryAt.delete(key);
  failedRetryAt.set(key, {
    retries,
    retryAfterMs: nowModularMs() + MODULAR_RETRY_BASE_MS * Math.pow(2, prevRetries),
  });
}

function getAssetUrl(cat: ModularCategory, name: string): string {
  return resolvePublicAssetUrl(`modular_hd/${cat}/${name}.webp?v=${MODULAR_ASSET_VER}`);
}

export function getModularImage(cat: ModularCategory, name: string): HTMLImageElement | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  const key = `${cat}/${name}`;
  const failed = failedRetryAt.get(key);
  let nextRetries = 0;
  if (failed) {
    if (failed.retries >= MODULAR_MAX_RETRIES || nowModularMs() < failed.retryAfterMs) {
      return null;
    }
    nextRetries = failed.retries;
  }
  let img = imageCache.get(key);
  if (img) {
    // LRU touch: promote recently used entry to MRU tail
    imageCache.delete(key);
    imageCache.set(key, img);
  } else {
    img = new Image();
    img.decoding = 'async';
    const createdImg = img;
    createdImg.onload = () => {
      createdImg.onload = null;
      createdImg.onerror = null;
      if (createdImg.naturalWidth > 0 && createdImg.naturalHeight > 0) {
        failedRetryAt.delete(key);
      } else {
        recordModularFailure(key, nextRetries);
        if (imageCache.get(key) === createdImg) {
          imageCache.delete(key);
        }
      }
    };
    createdImg.onerror = () => {
      createdImg.onload = null;
      createdImg.onerror = null;
      recordModularFailure(key, nextRetries);
      if (imageCache.get(key) === createdImg) {
        imageCache.delete(key);
      }
    };
    const retrySuffix = nextRetries > 0 ? `&retry=${nextRetries}` : '';
    createdImg.src = `${getAssetUrl(cat, name)}${retrySuffix}`;
    imageCache.set(key, createdImg);
    if (imageCache.size > IMAGE_CACHE_MAX_ENTRIES) {
      for (const [evKey, evImg] of imageCache.entries()) {
        if (imageCache.size <= IMAGE_CACHE_MAX_ENTRIES) break;
        if (evKey === key) continue;
        // Only evict already-loaded or errored images so in-flight requests are not aborted
        if (!evImg.complete) continue;
        evImg.onload = null;
        evImg.onerror = null;
        evImg.src = '';
        imageCache.delete(evKey);
      }
    }
  }
  return img.complete && img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null;
}

export function preloadModularAssets(entries: ReadonlyArray<readonly [ModularCategory, string]>): void {
  for (const [cat, name] of entries) {
    getModularImage(cat, name);
  }
}

// Reusable offscreen canvases for crisp white hit-flash & tinted velocity smear ghosts (zero per-frame allocations!)
let flashCanvas: HTMLCanvasElement | null = null;
let flashCtx: CanvasRenderingContext2D | null = null;
let tintCanvas: HTMLCanvasElement | null = null;
let tintCtx: CanvasRenderingContext2D | null = null;

function getFlashedSprite(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!flashCanvas) {
    flashCanvas = document.createElement('canvas');
    flashCtx = flashCanvas.getContext('2d');
    if (!flashCtx) {
      flashCanvas.width = 0;
      flashCanvas.height = 0;
      flashCanvas = null;
      return null;
    }
  }
  if (!flashCanvas || !flashCtx) return null;
  if (flashCanvas.width < sw || flashCanvas.height < sh) {
    flashCanvas.width = Math.max(flashCanvas.width, sw);
    flashCanvas.height = Math.max(flashCanvas.height, sh);
  }
  flashCtx.save();
  try {
    flashCtx.clearRect(0, 0, sw, sh);
    flashCtx.imageSmoothingEnabled = false;
    flashCtx.globalCompositeOperation = 'source-over';
    flashCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    flashCtx.globalCompositeOperation = 'source-atop';
    flashCtx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    flashCtx.fillRect(0, 0, sw, sh);
  } finally {
    flashCtx.restore();
  }
  return flashCanvas;
}

function getTintedSprite(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  tintColor: string,
  tintStrength = 0.78
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!tintCanvas) {
    tintCanvas = document.createElement('canvas');
    tintCtx = tintCanvas.getContext('2d');
    if (!tintCtx) {
      tintCanvas.width = 0;
      tintCanvas.height = 0;
      tintCanvas = null;
      return null;
    }
  }
  if (!tintCanvas || !tintCtx) return null;
  if (tintCanvas.width < sw || tintCanvas.height < sh) {
    tintCanvas.width = Math.max(tintCanvas.width, sw);
    tintCanvas.height = Math.max(tintCanvas.height, sh);
  }
  tintCtx.save();
  try {
    tintCtx.clearRect(0, 0, sw, sh);
    tintCtx.imageSmoothingEnabled = false;
    tintCtx.globalCompositeOperation = 'source-over';
    tintCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    tintCtx.globalCompositeOperation = 'source-atop';
    tintCtx.globalAlpha = tintStrength;
    tintCtx.fillStyle = tintColor;
    tintCtx.fillRect(0, 0, sw, sh);
  } finally {
    tintCtx.restore();
  }
  return tintCanvas;
}

// ============================================================================
// Continuous 60fps Kinetic Sub-Frame Synthesizer & True 4×2 8-Frame Sheet Slicer
// Strictly ZERO shadowBlur, imageSmoothingEnabled = false, integer pixel coords
// ============================================================================

interface KineticPose8 {
  step8: number;
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
  tiltRad: number;
  headDx: number;
  torsoDx: number;
  legsDx: number;
  useBandShear: boolean;
  smearActive: boolean;
  smearDirX: number;
  smearDirY: number;
  smearSpreadPx: number;
  rimPulseAlpha: number;
  rimColor: string;
  telegraphCharge: number;
}

function getDefaultKineticOpts(frameIdx: 0 | 1 | 2 | 3, flash: boolean, isBoss: boolean): ModularKineticOpts {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    timeMs: now,
    aiState: frameIdx === 1 ? 'telegraph' : frameIdx === 2 ? 'attack' : 'patrol',
    vx: 0,
    vy: 0,
    grounded: true,
    hurtFlash: flash || (!isBoss && frameIdx === 3) ? 1 : 0,
    enragedPhase: isBoss && frameIdx === 3 ? 2 : 1,
    altitudePx: 0,
  };
}

function computeKineticPose8(
  kinetic: ModularKineticOpts,
  facing: -1 | 1,
  flash: boolean,
  isBoss: boolean
): KineticPose8 {
  const safeTimeBase = typeof kinetic.timeMs === 'number' && Number.isFinite(kinetic.timeMs) ? kinetic.timeMs : 0;
  const phaseSeed =
    typeof kinetic.phaseSeed === 'number' && Number.isFinite(kinetic.phaseSeed) ? kinetic.phaseSeed : 0;
  const rawTimeSum = safeTimeBase + phaseSeed * 137;
  const timeMs = Number.isFinite(rawTimeSum) ? rawTimeSum : safeTimeBase;
  const vx = typeof kinetic.vx === 'number' && Number.isFinite(kinetic.vx) ? kinetic.vx : 0;
  const vy = typeof kinetic.vy === 'number' && Number.isFinite(kinetic.vy) ? kinetic.vy : 0;
  const absVx = Math.abs(vx);
  const hurtFlash =
    typeof kinetic.hurtFlash === 'number' && Number.isFinite(kinetic.hurtFlash)
      ? Math.max(0, kinetic.hurtFlash)
      : undefined;
  const enragedPhase =
    typeof kinetic.enragedPhase === 'number' && Number.isFinite(kinetic.enragedPhase)
      ? kinetic.enragedPhase
      : 1;
  const aiTimerMs =
    typeof kinetic.aiTimerMs === 'number' && Number.isFinite(kinetic.aiTimerMs) && kinetic.aiTimerMs >= 0
      ? kinetic.aiTimerMs
      : undefined;
  const _altitudePx =
    typeof kinetic.altitudePx === 'number' && Number.isFinite(kinetic.altitudePx)
      ? Math.max(0, kinetic.altitudePx)
      : 0;
  void _altitudePx;
  const bandMult = isBoss ? 1.45 : 1;
  const defaultAccent = isBoss
    ? enragedPhase >= 3
      ? '#f43f5e'
      : '#f59e0b'
    : '#38bdf8';
  const rimColor = kinetic.accentColor || defaultAccent;

  // 1) Damped Elastic Hurt Knockback Recoil (60fps smooth spring instead of discrete step snap)
  if (flash || (hurtFlash ?? 0) > 0) {
    const rawHurt = hurtFlash ?? (flash ? 140 : 0);
    const hurtNorm = rawHurt > 2 ? Math.min(1, rawHurt / 180) : Math.max(0, Math.min(1, rawHurt));
    const springOsc = Math.cos((1 - hurtNorm) * Math.PI * 2.5) * hurtNorm;
    const squash = 1 - (isBoss ? 0.08 : 0.11) * hurtNorm;
    const stretch = 1 / Math.sqrt(squash);
    const recoil = Math.round((-2.6 * hurtNorm + 0.8 * springOsc) * bandMult);
    const step8 = Math.min(7, Math.floor((1 - hurtNorm) * 7));
    return {
      step8,
      scaleX: stretch,
      scaleY: squash,
      offsetX: -facing * Math.round((isBoss ? 2.4 : 2.0) * hurtNorm),
      offsetY: 0,
      tiltRad: -facing * (isBoss ? 0.045 : 0.065) * hurtNorm,
      headDx: recoil - 1,
      torsoDx: Math.round(recoil * 0.6),
      legsDx: 0,
      useBandShear: true,
      smearActive: false,
      smearDirX: -facing,
      smearDirY: 0,
      smearSpreadPx: 0,
      rimPulseAlpha: 0.44 * Math.max(0.45, hurtNorm),
      rimColor: '#ffffff',
      telegraphCharge: 0,
    };
  }

  // 2) Continuous Monotonic Telegraph Windup (smooth coil-back + rear lean + ramping micro-tremor + charge ring)
  if (kinetic.aiState === 'telegraph') {
    const windowMs = isBoss ? (enragedPhase >= 2 ? 520 : 660) : 520;
    const charge =
      aiTimerMs !== undefined
        ? Math.max(0, Math.min(1, 1 - aiTimerMs / windowMs))
        : 0.5 + 0.5 * Math.sin(timeMs * 0.011);
    const eased = 1 - (1 - charge) * (1 - charge); // smooth easeOutQuad coil
    const rageBoost = enragedPhase >= 2 ? 1.035 : 1.0;
    const sy = (1.0 - 0.13 * eased) / rageBoost;
    const sx = (1.0 + 0.13 * eased) * rageBoost;
    const trembleAmp = (0.5 + eased * (isBoss ? 2.1 : 1.6)) * (enragedPhase >= 2 ? 1.2 : 1);
    const tremble = Math.round(Math.sin(timeMs * 0.055) * trembleAmp);
    const rearCoil = -(0.6 + 1.8 * eased) * bandMult;
    const pulseWave = 0.5 + 0.5 * Math.sin(timeMs * (0.022 + eased * 0.02));
    const rimPulseAlpha = (0.16 + eased * 0.36) * (0.65 + 0.35 * pulseWave);
    return {
      step8: Math.min(7, Math.floor(charge * 7.99)),
      scaleX: sx,
      scaleY: sy,
      offsetX: tremble - facing * Math.round(eased * (isBoss ? 2.2 : 1.4)),
      offsetY: 0,
      tiltRad: -facing * (0.02 + eased * (isBoss ? 0.048 : 0.062)),
      headDx: Math.round(rearCoil),
      torsoDx: Math.round(rearCoil * 0.5),
      legsDx: 0,
      useBandShear: true,
      smearActive: false,
      smearDirX: -facing,
      smearDirY: 0,
      smearSpreadPx: 0,
      rimPulseAlpha,
      rimColor: kinetic.accentColor || '#f43f5e',
      telegraphCharge: charge,
    };
  }

  // 3) Smooth Explosive Attack / OrbCast Lunge (continuous easeOutQuart lunge + dynamic lean + 2-step velocity smear)
  if (kinetic.aiState === 'attack' || kinetic.aiState === 'orbCast') {
    const windowMs = isBoss ? 480 : 380;
    const progress =
      aiTimerMs !== undefined
        ? Math.max(0, Math.min(1, 1 - aiTimerMs / windowMs))
        : ((((timeMs % 420) + 420) % 420) / 420);
    // Peak burst early (progress 0..0.35), smooth elastic decay to neutral (0.35..1.0)
    const burst =
      progress < 0.28
        ? Math.sin((progress / 0.28) * (Math.PI * 0.5))
        : Math.pow(Math.max(0, 1 - (progress - 0.28) / 0.72), 1.6);
    const lungeDir = absVx > 0.35 ? (vx >= 0 ? 1 : -1) : facing;
    const lungePx = Math.round(burst * (isBoss ? 6.2 : 4.6));
    const sx = 1.0 + burst * (isBoss ? 0.14 : 0.16);
    const sy = 1.0 / Math.sqrt(sx);
    const smearSpread = Math.max(
      isBoss ? 7 : 5,
      Math.min(isBoss ? 15 : 10, Math.round((isBoss ? 7 : 5) + absVx * 1.3 + burst * 3))
    );
    return {
      step8: Math.min(7, Math.floor(progress * 7.99)),
      scaleX: sx,
      scaleY: sy,
      offsetX: lungeDir * lungePx,
      offsetY: burst > 0.55 ? -1 : 0,
      tiltRad: lungeDir * burst * (isBoss ? 0.055 : 0.075),
      headDx: Math.round(burst * 2.2 * bandMult),
      torsoDx: Math.round(burst * 1.1 * bandMult),
      legsDx: Math.round(-burst * 0.6 * bandMult),
      useBandShear: true,
      smearActive: burst > 0.25,
      smearDirX: -lungeDir,
      smearDirY: Math.abs(vy) > 1.2 ? -Math.sign(vy) * 0.35 : 0,
      smearSpreadPx: smearSpread,
      rimPulseAlpha: burst > 0.45 ? 0.38 * burst : 0,
      rimColor,
      telegraphCharge: 0,
    };
  }

  // 4) Continuous Airborne / Jump Physics (smooth velocity-proportional squash/stretch + seeded apex hover)
  if (!kinetic.grounded || kinetic.aiState === 'jump') {
    const step8 = Math.floor(timeMs / 82) & 7;
    const vyNorm = Math.abs(vy) > 15 ? vy / 160 : vy / 4.2;
    const clampedVy = Math.max(-1.4, Math.min(1.4, vyNorm));
    if (Math.abs(clampedVy) > 0.14) {
      // Ascending (vy < 0) stretches vertically; descending (vy > 0) prepares landing squash
      const stretchY = Math.max(0.87, Math.min(1.16, 1.0 - clampedVy * 0.12));
      const scaleX = 1 / Math.sqrt(stretchY);
      const leanDir = absVx > 0.3 ? (vx >= 0 ? 1 : -1) : facing;
      return {
        step8,
        scaleX,
        scaleY: stretchY,
        offsetX: 0,
        offsetY: 0,
        tiltRad: absVx > 0.3 ? leanDir * Math.min(0.055, Math.abs(clampedVy) * 0.04) : 0,
        headDx: Math.round((clampedVy < 0 ? 1 : 0) * bandMult),
        torsoDx: 0,
        legsDx: Math.round((clampedVy < 0 ? -1 : 1) * bandMult),
        useBandShear: true,
        smearActive: clampedVy < -0.75,
        smearDirX: absVx > 0.4 ? -Math.sign(vx) * 0.5 : 0,
        smearDirY: 1,
        smearSpreadPx: isBoss ? 7 : 5,
        rimPulseAlpha: enragedPhase >= 2 ? 0.22 : 0,
        rimColor,
        telegraphCharge: 0,
      };
    }
    // Aerial hover / jump apex: silky 60fps per-entity sine hover wave + enraged afterimage trail
    const hoverWave = Math.sin(timeMs * 0.0068);
    const hoverSy = 1.0 + hoverWave * 0.03;
    const moveLean = absVx > 0.3 ? Math.round(1 * bandMult) : 0;
    const bossEnragedMove = isBoss && enragedPhase >= 2 && (absVx > 0.55 || Math.abs(vy) > 0.55);
    return {
      step8,
      scaleX: 1.0 / hoverSy,
      scaleY: hoverSy,
      offsetX: 0,
      offsetY: Math.round(hoverWave * (isBoss ? 2.8 : 2.1)),
      tiltRad: absVx > 0.3 ? (vx >= 0 ? 1 : -1) * 0.032 : hoverWave * 0.014,
      headDx: moveLean,
      torsoDx: 0,
      legsDx: -moveLean,
      useBandShear: moveLean !== 0,
      smearActive: bossEnragedMove,
      smearDirX: absVx > 0.3 ? -Math.sign(vx) : -facing,
      smearDirY: Math.abs(vy) > 0.4 ? -Math.sign(vy) * 0.5 : 0,
      smearSpreadPx: bossEnragedMove ? (enragedPhase >= 3 ? 11 : 8) : 0,
      rimPulseAlpha: enragedPhase >= 2 ? 0.24 + 0.14 * Math.abs(hoverWave) : 0,
      rimColor,
      telegraphCharge: 0,
    };
  }

  // 5) Smooth Elastic Recover Settle (damped spring return from Attack into Idle)
  if (kinetic.aiState === 'recover') {
    const tNorm =
      aiTimerMs !== undefined
        ? Math.max(0, Math.min(1, 1 - aiTimerMs / 450))
        : ((((timeMs % 500) + 500) % 500) / 500);
    const settle = Math.exp(-tNorm * 3.8) * Math.cos(tNorm * Math.PI * 2.2);
    const sx = 1.0 + 0.055 * settle;
    const sy = 1.0 / sx;
    const moving = absVx > 0.28;
    const strideSin = Math.sin(timeMs * 0.015);
    return {
      step8: Math.min(7, Math.floor(tNorm * 7.99)),
      scaleX: sx,
      scaleY: sy,
      offsetX: 0,
      offsetY: moving ? Math.round(Math.max(0, -strideSin) * -1.8) : 0,
      tiltRad: facing * 0.025 * settle,
      headDx: moving ? Math.round(Math.sin(timeMs * 0.015 + 0.6) * 0.9 * bandMult) : Math.round(settle),
      torsoDx: 0,
      legsDx: moving ? Math.round(Math.sin(timeMs * 0.015) * 1.2 * bandMult) : 0,
      useBandShear: moving || Math.abs(settle) > 0.35,
      smearActive: false,
      smearDirX: -facing,
      smearDirY: 0,
      smearSpreadPx: 0,
      rimPulseAlpha: enragedPhase >= 2 ? 0.18 : 0,
      rimColor,
      telegraphCharge: 0,
    };
  }

  // 6) Grounded Patrol / Walk / Run Stride (continuous 60fps sinusoidal stride + velocity lean + secondary motion!)
  if (absVx > 0.22) {
    // Handles both px/frame (~0.4..5.5) and px/sec (~25..330)
    const speedMetric = absVx > 15 ? absVx / 90 : absVx / 1.45;
    const speedNorm = Math.min(2.3, Math.max(0.65, speedMetric));
    const stepMs = Math.max(48, Math.round(105 / speedNorm));
    const step8 = Math.floor(timeMs / stepMs) & 7;
    const stridePhase = (timeMs / (stepMs * 8)) * Math.PI * 2;
    const strideSin = Math.sin(stridePhase * 2); // 2 smooth hops per full stride cycle
    const hopPx = Math.round(Math.max(0, -strideSin) * (isBoss ? -3.0 : -2.3));
    const sy = 1.0 + strideSin * (isBoss ? 0.044 : 0.054);
    const sx = 1.0 / sy;
    const moveDir = vx >= 0 ? 1 : -1;
    const fastRun = speedNorm >= 1.45;
    const bossEnragedTrail = isBoss && enragedPhase >= 2 && absVx > 0.65;
    // Continuous phase-lagged secondary motion (legs lead, torso follows, head trails smoothly!)
    const legsWave = Math.sin(stridePhase);
    const torsoWave = Math.sin(stridePhase - 0.55);
    const headWave = Math.sin(stridePhase - 1.1);
    return {
      step8,
      scaleX: sx,
      scaleY: sy,
      offsetX: 0,
      offsetY: hopPx,
      tiltRad: moveDir * Math.min(0.052, 0.022 * speedNorm + Math.max(0, strideSin) * 0.012),
      headDx: Math.round((0.8 + headWave * 0.85) * bandMult),
      torsoDx: Math.round((0.45 + torsoWave * 0.55) * bandMult),
      legsDx: Math.round(legsWave * 1.75 * bandMult),
      useBandShear: true,
      smearActive: bossEnragedTrail || (fastRun && Math.abs(legsWave) > 0.82),
      smearDirX: -moveDir,
      smearDirY: 0,
      smearSpreadPx: bossEnragedTrail ? (enragedPhase >= 3 ? 11 : 8) : isBoss ? 8 : 5,
      rimPulseAlpha: enragedPhase >= 2 ? 0.22 + 0.16 * Math.abs(Math.sin(stridePhase)) : 0,
      rimColor,
      telegraphCharge: 0,
    };
  }

  // 7) Grounded Idle Breathing (silky 60fps per-entity out-of-phase breathing + gentle alive sway)
  const breatheRate = enragedPhase >= 2 ? 0.0072 : 0.0046;
  const breatheWave = Math.sin(timeMs * breatheRate);
  const swayWave = Math.sin(timeMs * breatheRate * 0.5 + 0.8);
  const step8 = Math.floor(timeMs / (enragedPhase >= 2 ? 108 : 142)) & 7;
  const amp = enragedPhase >= 2 ? 0.048 : 0.034;
  const sy = 1.0 + breatheWave * amp;
  const sx = 1.0 / sy;
  return {
    step8,
    scaleX: sx,
    scaleY: sy,
    offsetX: 0,
    offsetY: 0,
    tiltRad: swayWave * (enragedPhase >= 2 ? 0.018 : 0.011),
    headDx: 0,
    torsoDx: 0,
    legsDx: 0,
    useBandShear: false,
    smearActive: false,
    smearDirX: -facing,
    smearDirY: 0,
    smearSpreadPx: 0,
    rimPulseAlpha: enragedPhase >= 2 ? 0.18 + 0.16 * Math.max(0, breatheWave) : 0,
    rimColor,
    telegraphCharge: 0,
  };
}

/** Crisp stepped dark-ink pixel contact shadow anchored cleanly to floor (ZERO shadowBlur, ZERO ellipses!) */
function drawPixelContactShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  shadowBottomY: number,
  baseWidthPx: number,
  altitudePx: number,
  scaleX: number,
  accentColor?: string,
  highlightPulse = false
): void {
  const alt = Number.isFinite(altitudePx) ? Math.max(0, altitudePx) : 0;
  const altScale = Math.max(0.36, 1 - alt / 150);
  const rw = Math.max(10, Math.round(baseWidthPx * altScale * (0.86 + 0.14 * scaleX)));
  const halfW = Math.round(rw / 2);
  const rx = Math.round(cx);
  const ry = Math.round(shadowBottomY);

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    // 3-step crisp pixel oval shadow (outer soft rim + core dark ink + inner center)
    ctx.fillStyle = 'rgba(8, 6, 16, 0.24)';
    ctx.fillRect(rx - halfW, ry - 2, rw, 2);
    ctx.fillStyle = 'rgba(8, 6, 16, 0.42)';
    const midW = Math.max(6, rw - 4);
    ctx.fillRect(rx - Math.round(midW / 2), ry - 3, midW, 4);
    if (rw >= 16) {
      ctx.fillStyle = 'rgba(8, 6, 16, 0.26)';
      const coreW = Math.max(4, rw - 10);
      ctx.fillRect(rx - Math.round(coreW / 2), ry - 2, coreW, 2);
    }
    // Optional crisp 1px stepped pixel perimeter accent during telegraph/enraged peak
    if (highlightPulse && accentColor) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = accentColor;
      ctx.fillRect(rx - halfW - 1, ry - 1, 2, 1);
      ctx.fillRect(rx + halfW - 1, ry - 1, 2, 1);
      ctx.fillRect(rx - Math.round(midW / 2), ry - 4, midW, 1);
      ctx.fillRect(rx - Math.round(midW / 2), ry + 1, midW, 1);
    }
  } finally {
    ctx.restore();
  }
}

/** Draw a sprite bbox with 3-Band Horizontal Row-Sliced Pixel Shear (zero seams!) or crisp single draw */
function drawSlicedOrSolidSprite(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
  pose: KineticPose8
): void {
  const halfDw = Math.round(dw / 2);
  if (!pose.useBandShear || dh < 12 || sh < 12) {
    ctx.drawImage(source, sx, sy, sw, sh, -halfDw, -dh, dw, dh);
    return;
  }

  // Exact integer source splits: Head (0..40%), Torso (40..72%), Legs (72..100%)
  const sHeadH = Math.max(1, Math.round(sh * 0.4));
  const sTorsoEnd = Math.max(sHeadH + 1, Math.round(sh * 0.72));
  const sTorsoH = Math.max(1, sTorsoEnd - sHeadH);
  const sLegsH = Math.max(1, sh - sTorsoEnd);

  // Exact integer destination splits summing to dh with ZERO 1px seam gaps!
  const dHeadH = Math.max(1, Math.round(dh * 0.4));
  const dTorsoEnd = Math.max(dHeadH + 1, Math.round(dh * 0.72));
  const dTorsoH = Math.max(1, dTorsoEnd - dHeadH);
  const dLegsH = Math.max(1, dh - dTorsoEnd);

  const dHeadY = -dh;
  const dTorsoY = -dh + dHeadH;
  const dLegsY = -dh + dTorsoEnd;

  // Draw bottom-to-top (Legs -> Torso -> Head) so forward head lean sits cleanly over torso
  ctx.drawImage(
    source,
    sx,
    sy + sTorsoEnd,
    sw,
    sLegsH,
    -halfDw + pose.legsDx,
    dLegsY,
    dw,
    dLegsH
  );
  ctx.drawImage(
    source,
    sx,
    sy + sHeadH,
    sw,
    sTorsoH,
    -halfDw + pose.torsoDx,
    dTorsoY,
    dw,
    dTorsoH
  );
  ctx.drawImage(
    source,
    sx,
    sy,
    sw,
    sHeadH,
    -halfDw + pose.headDx,
    dHeadY,
    dw,
    dHeadH
  );
}

/** Master kinetic sprite renderer: contact shadow + 2-step velocity smear ghost + 3-band sheared crisp sprite + telegraph rim pulse */
function drawKineticBboxSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  bbox: SpriteBbox,
  cx: number,
  bottomY: number,
  baseDestW: number,
  baseDestH: number,
  facing: -1 | 1,
  flash: boolean,
  bobY: number,
  kinetic: ModularKineticOpts,
  isBoss: boolean,
  shadowFootOffset: number
): void {
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const pose = computeKineticPose8(kinetic, facing, flash, isBoss);

  const dw = Math.max(1, Math.round(baseDestW * pose.scaleX));
  const dh = Math.max(1, Math.round(baseDestH * pose.scaleY));
  const rx = Math.round(cx + pose.offsetX);
  const ry = Math.round(bottomY + bobY + pose.offsetY + shadowFootOffset);

  // 1) Dynamic Ground Contact Shadow (anchored to floor using altitudePx!)
  const rawAlt =
    typeof kinetic.altitudePx === 'number' && Number.isFinite(kinetic.altitudePx)
      ? Math.max(0, kinetic.altitudePx)
      : 0;
  const effectiveAlt = kinetic.grounded ? rawAlt : Math.max(rawAlt, 8);
  const shadowFloorY = Math.round(bottomY + effectiveAlt);
  const shadowBaseW = Math.max(isBoss ? 34 : 18, Math.round(baseDestW * (isBoss ? 0.68 : 0.72)));
  drawPixelContactShadow(
    ctx,
    cx,
    shadowFloorY,
    shadowBaseW,
    effectiveAlt,
    pose.scaleX,
    pose.rimColor,
    pose.rimPulseAlpha > 0
  );

  // 2) 2-Step Tinted Velocity Afterimage / Smear Ghost (Attack burst / fast dash / upward leap)
  if (pose.smearActive && pose.smearSpreadPx > 0) {
    const tinted = getTintedSprite(img, x0, y0, sw, sh, pose.rimColor, 0.8);
    const ghostSrc: HTMLImageElement | HTMLCanvasElement = tinted ?? img;
    const gsx = tinted ? 0 : x0;
    const gsy = tinted ? 0 : y0;
    const ghostAlphas: readonly [number, number] = [0.17, 0.34];
    const ghostSteps: readonly [number, number] = [2, 1];
    for (let g = 0; g < 2; g++) {
      const mult = ghostSteps[g];
      const gx = Math.round(rx + pose.smearDirX * pose.smearSpreadPx * mult);
      const gy = Math.round(ry + pose.smearDirY * pose.smearSpreadPx * mult);
      const gdw = Math.max(1, Math.round(dw * (g === 0 ? 1.04 : 1.02)));
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha *= ghostAlphas[g];
        ctx.translate(gx, gy);
        if (facing < 0) ctx.scale(-1, 1);
        ctx.drawImage(ghostSrc, gsx, gsy, sw, sh, -Math.round(gdw / 2), -dh, gdw, dh);
      } finally {
        ctx.restore();
      }
    }
  }

  // 3) Subtle 1px Stepped Pixel Rim Accent Pulse during Telegraph / Enraged peaks (ZERO shadowBlur!)
  if (!flash && pose.rimPulseAlpha > 0) {
    const rimCanvas = getTintedSprite(img, x0, y0, sw, sh, pose.rimColor, 0.92);
    if (rimCanvas) {
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha *= pose.rimPulseAlpha;
        ctx.translate(rx, ry);
        if (Math.abs(pose.tiltRad) > 0.002) ctx.rotate(pose.tiltRad);
        if (facing < 0) ctx.scale(-1, 1);
        const halfDw = Math.round(dw / 2);
        ctx.drawImage(rimCanvas, 0, 0, sw, sh, -halfDw - 1, -dh, dw, dh);
        ctx.drawImage(rimCanvas, 0, 0, sw, sh, -halfDw + 1, -dh, dw, dh);
        ctx.drawImage(rimCanvas, 0, 0, sw, sh, -halfDw, -dh - 1, dw, dh);
      } finally {
        ctx.restore();
      }
    }
  }

  // 4) Main Crisp Ground-Anchored Pixel Sprite (with smooth 60fps tilt + 3-Band Pixel Shear + Hit-Flash)
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(rx, ry);
    if (Math.abs(pose.tiltRad) > 0.002) ctx.rotate(pose.tiltRad);
    if (facing < 0) ctx.scale(-1, 1);

    if (flash) {
      const fc = getFlashedSprite(img, x0, y0, sw, sh);
      if (fc) {
        drawSlicedOrSolidSprite(ctx, fc, 0, 0, sw, sh, dw, dh, pose);
        return;
      }
    }
    drawSlicedOrSolidSprite(ctx, img, x0, y0, sw, sh, dw, dh, pose);
  } finally {
    ctx.restore();
  }

  // 5) Crisp Stepped-Pixel Attack Telegraph Spark Glint (high-clarity combat windup readability!)
  if (!flash && pose.telegraphCharge > 0.25) {
    const glintX = Math.round(rx + facing * (dw * 0.34));
    const glintY = Math.round(ry - dh * 0.58);
    const armLen = Math.round((isBoss ? 5 : 3) + pose.telegraphCharge * (isBoss ? 6 : 4));
    ctx.save();
    try {
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = Math.min(0.95, 0.35 + pose.telegraphCharge * 0.65);
      ctx.fillStyle = pose.rimColor;
      ctx.fillRect(glintX - armLen, glintY, armLen * 2 + 1, 1);
      ctx.fillRect(glintX, glintY - armLen, 1, armLen * 2 + 1);
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(glintX - 1, glintY - 1, 3, 3);
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// True 8-Frame Sheet (4×2 Grid) Ground-Anchored Bbox Cache & Hot-Swap Drawer
// ============================================================================
const MAX_BBOX_CACHE = 512;
const sheet8fBboxCache = new Map<string, readonly SpriteBbox[]>();
let scan8fCanvas: HTMLCanvasElement | null = null;
let scan8fCtx: CanvasRenderingContext2D | null = null;

function put8fBboxCache(cacheKey: string, bboxes: readonly SpriteBbox[]): void {
  if (sheet8fBboxCache.has(cacheKey)) {
    sheet8fBboxCache.delete(cacheKey);
  } else if (sheet8fBboxCache.size >= MAX_BBOX_CACHE) {
    const oldestKey = sheet8fBboxCache.keys().next().value;
    if (oldestKey !== undefined) sheet8fBboxCache.delete(oldestKey);
  }
  sheet8fBboxCache.set(cacheKey, bboxes);
}

function get8fSheetFrameBboxes(cacheKey: string, img: HTMLImageElement): readonly SpriteBbox[] {
  const existing = sheet8fBboxCache.get(cacheKey);
  if (existing) {
    sheet8fBboxCache.delete(cacheKey);
    sheet8fBboxCache.set(cacheKey, existing);
    return existing;
  }

  const cellW = Math.max(1, Math.floor(img.naturalWidth / 4));
  const cellH = Math.max(1, Math.floor(img.naturalHeight / 2));
  const fallback: SpriteBbox[] = [];
  for (let i = 0; i < 8; i++) {
    const col = i & 3;
    const row = (i >> 2) & 1;
    fallback.push([col * cellW, row * cellH, (col + 1) * cellW, (row + 1) * cellH] as const);
  }

  if (typeof document === 'undefined') {
    put8fBboxCache(cacheKey, fallback);
    return fallback;
  }

  try {
    if (!scan8fCanvas) {
      scan8fCanvas = document.createElement('canvas');
      scan8fCtx = scan8fCanvas.getContext('2d', { willReadFrequently: true });
      if (!scan8fCtx) {
        scan8fCanvas.width = 0;
        scan8fCanvas.height = 0;
        scan8fCanvas = null;
        put8fBboxCache(cacheKey, fallback);
        return fallback;
      }
    }
    if (!scan8fCanvas || !scan8fCtx) {
      put8fBboxCache(cacheKey, fallback);
      return fallback;
    }
    scan8fCanvas.width = cellW;
    scan8fCanvas.height = cellH;
    const tight: SpriteBbox[] = [];
    for (let i = 0; i < 8; i++) {
      const col = i & 3;
      const row = (i >> 2) & 1;
      const ox = col * cellW;
      const oy = row * cellH;
      scan8fCtx.clearRect(0, 0, cellW, cellH);
      scan8fCtx.drawImage(img, ox, oy, cellW, cellH, 0, 0, cellW, cellH);
      const data = scan8fCtx.getImageData(0, 0, cellW, cellH).data;
      let minX = cellW;
      let minY = cellH;
      let maxX = -1;
      let maxY = -1;
      for (let py = 0; py < cellH; py++) {
        const rowOff = py * cellW * 4;
        for (let px = 0; px < cellW; px++) {
          if (data[rowOff + px * 4 + 3] > 20) {
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
      if (maxX >= minX && maxY >= minY) {
        tight.push([ox + minX, oy + minY, ox + maxX + 1, oy + maxY + 1] as const);
      } else {
        tight.push(fallback[i]);
      }
    }
    put8fBboxCache(cacheKey, tight);
    return tight;
  } catch {
    put8fBboxCache(cacheKey, fallback);
    return fallback;
  }
}

function resolve8fActionOrder(
  kinetic: ModularKineticOpts,
  frameIdx: 0 | 1 | 2 | 3,
  flash: boolean,
  isBoss: boolean
): readonly Modular8fAction[] {
  const safeHurtFlash =
    typeof kinetic.hurtFlash === 'number' && Number.isFinite(kinetic.hurtFlash)
      ? kinetic.hurtFlash
      : 0;
  const safeEnragedPhase =
    typeof kinetic.enragedPhase === 'number' && Number.isFinite(kinetic.enragedPhase)
      ? kinetic.enragedPhase
      : 1;
  const safeVx = typeof kinetic.vx === 'number' && Number.isFinite(kinetic.vx) ? kinetic.vx : 0;
  if (!isBoss && (flash || safeHurtFlash > 0 || frameIdx === 3)) {
    return ['hurt', 'idle'];
  }
  if (kinetic.aiState === 'telegraph' || frameIdx === 1) {
    return ['telegraph', 'idle'];
  }
  if (kinetic.aiState === 'attack' || kinetic.aiState === 'orbCast' || kinetic.aiState === 'jump' || frameIdx === 2) {
    return ['attack', 'idle'];
  }
  if (isBoss && (safeEnragedPhase >= 2 || frameIdx === 3)) {
    return Math.abs(safeVx) > 0.22 ? ['enraged', 'move', 'idle'] : ['enraged', 'idle'];
  }
  if (Math.abs(safeVx) > 0.22 && kinetic.grounded) {
    return ['move', 'idle'];
  }
  return ['idle'];
}

function tryDrawTrue8fSheet(
  ctx: CanvasRenderingContext2D,
  cat: 'monsters_8f' | 'bosses_8f',
  readySet: ReadonlySet<string>,
  entityId: string,
  cx: number,
  bottomY: number,
  targetH: number,
  scaleMult: number,
  frameIdx: 0 | 1 | 2 | 3,
  facing: -1 | 1,
  flash: boolean,
  bobY: number,
  kinetic: ModularKineticOpts,
  isBoss: boolean,
  footOffset: number
): boolean {
  if (readySet.size === 0) return false;
  const actions = resolve8fActionOrder(kinetic, frameIdx, flash, isBoss);
  let matchedSheetKey: string | null = null;
  for (const act of actions) {
    const candidate = `${entityId}_${act}`;
    if (readySet.has(candidate)) {
      matchedSheetKey = candidate;
      break;
    }
  }
  if (!matchedSheetKey) return false;

  const img = getModularImage(cat, matchedSheetKey);
  if (!img) return false;

  const cacheKey = `${cat}/${matchedSheetKey}`;
  const bboxes = get8fSheetFrameBboxes(cacheKey, img);
  const pose = computeKineticPose8(kinetic, facing, flash, isBoss);
  const frame8 = pose.step8 & 7;
  const refBbox = bboxes[0];
  const bbox = bboxes[frame8] ?? refBbox;
  const refH = Math.max(1, refBbox[3] - refBbox[1]);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  const pxScale = (targetH * scaleMult) / refH;
  const dw = Math.max(1, Math.round(sw * pxScale));
  const dh = Math.max(1, Math.round(sh * pxScale));

  const rawAlt =
    typeof kinetic.altitudePx === 'number' && Number.isFinite(kinetic.altitudePx)
      ? Math.max(0, kinetic.altitudePx)
      : 0;
  const effectiveAlt = kinetic.grounded ? rawAlt : Math.max(rawAlt, 8);
  const shadowFloorY = Math.round(bottomY + effectiveAlt);
  drawPixelContactShadow(
    ctx,
    cx,
    shadowFloorY,
    Math.max(isBoss ? 34 : 18, Math.round(dw * (isBoss ? 0.68 : 0.72))),
    effectiveAlt,
    1,
    pose.rimColor,
    pose.rimPulseAlpha > 0
  );

  // Preserve crisp 2-step velocity smear ghosts during attack bursts even on true 8f sheets!
  const rx = Math.round(cx);
  const ry = Math.round(bottomY + bobY + footOffset);
  if (pose.smearActive && pose.smearSpreadPx > 0) {
    const tinted = getTintedSprite(img, bbox[0], bbox[1], sw, sh, pose.rimColor, 0.8);
    const ghostSrc: HTMLImageElement | HTMLCanvasElement = tinted ?? img;
    const gsx = tinted ? 0 : bbox[0];
    const gsy = tinted ? 0 : bbox[1];
    for (let g = 0; g < 2; g++) {
      const mult = g === 0 ? 2 : 1;
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha *= g === 0 ? 0.17 : 0.34;
        ctx.translate(
          Math.round(rx + pose.smearDirX * pose.smearSpreadPx * mult),
          Math.round(ry + pose.smearDirY * pose.smearSpreadPx * mult)
        );
        if (facing < 0) ctx.scale(-1, 1);
        ctx.drawImage(ghostSrc, gsx, gsy, sw, sh, -Math.round(dw / 2), -dh, dw, dh);
      } finally {
        ctx.restore();
      }
    }
  }

  drawBboxSprite(ctx, img, bbox, rx, ry, dw, dh, facing < 0, flash, 1);
  return true;
}

function drawBboxSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  bbox: SpriteBbox,
  cx: number,
  bottomY: number,
  destW: number,
  destH: number,
  flipX = false,
  flash = false,
  alpha = 1
): void {
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const dw = Math.max(1, Math.round(destW));
  const dh = Math.max(1, Math.round(destH));
  const rx = Math.round(cx);
  const ry = Math.round(bottomY);
  const safeAlpha = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    if (safeAlpha < 1) ctx.globalAlpha *= safeAlpha;
    ctx.translate(rx, ry);
    if (flipX) ctx.scale(-1, 1);

    if (flash) {
      const fc = getFlashedSprite(img, x0, y0, sw, sh);
      if (fc) {
        ctx.drawImage(fc, 0, 0, sw, sh, -Math.round(dw / 2), -dh, dw, dh);
        return;
      }
    }
    ctx.drawImage(img, x0, y0, sw, sh, -Math.round(dw / 2), -dh, dw, dh);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 1. Buildings, Landmarks, Furniture & Props (Ground-Anchored or Center-Rotated)
// ============================================================================
export function drawModularSpriteBottom(
  ctx: CanvasRenderingContext2D,
  cat: 'buildings' | 'furniture' | 'props',
  name: string,
  cx: number,
  bottomY: number,
  maxW: number,
  maxH: number,
  opts?: { flipX?: boolean; alpha?: number; stretch?: boolean }
): boolean {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(bottomY) ||
    !Number.isFinite(maxW) ||
    !Number.isFinite(maxH) ||
    maxW <= 0 ||
    maxH <= 0
  ) {
    return false;
  }
  const img = getModularImage(cat, name);
  if (!img) return false;
  const bbox = SINGLE_HD_BBOXES[`${cat}/${name}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  let dw = maxW;
  let dh = maxH;
  if (!opts?.stretch) {
    const scale = Math.min(maxW / sw, maxH / sh);
    dw = sw * scale;
    dh = sh * scale;
  }
  const safeAlpha =
    opts?.alpha !== undefined && Number.isFinite(opts.alpha)
      ? Math.max(0, Math.min(1, opts.alpha))
      : 1;
  drawBboxSprite(ctx, img, bbox, cx, bottomY, dw, dh, Boolean(opts?.flipX), false, safeAlpha);
  return true;
}

/** Draw a sprite centered at (cx, cy) with optional live rotation (e.g., spinning windmill blades!) */
export function drawModularSpriteCentered(
  ctx: CanvasRenderingContext2D,
  cat: 'buildings' | 'furniture' | 'props',
  name: string,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  opts?: { rotation?: number; flipX?: boolean; alpha?: number }
): boolean {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(maxW) ||
    !Number.isFinite(maxH) ||
    maxW <= 0 ||
    maxH <= 0
  ) {
    return false;
  }
  const img = getModularImage(cat, name);
  if (!img) return false;
  const bbox = SINGLE_HD_BBOXES[`${cat}/${name}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const scale = Math.min(maxW / sw, maxH / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  const safeAlpha =
    opts?.alpha !== undefined && Number.isFinite(opts.alpha)
      ? Math.max(0, Math.min(1, opts.alpha))
      : 1;
  const safeRotation =
    opts?.rotation !== undefined && Number.isFinite(opts.rotation) ? opts.rotation : 0;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    if (safeAlpha < 1) ctx.globalAlpha *= safeAlpha;
    ctx.translate(Math.round(cx), Math.round(cy));
    if (safeRotation) ctx.rotate(safeRotation);
    if (opts?.flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, x0, y0, sw, sh, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
  } finally {
    ctx.restore();
  }
  return true;
}

// ============================================================================
// 2. Dungeon Destructibles (18 Intact + Persistent Broken Rubble Pairs)
// ============================================================================
export function drawModularDestructible(
  ctx: CanvasRenderingContext2D,
  variant: string,
  cx: number,
  bottomY: number,
  targetH: number,
  broken: boolean,
  flipDir: 1 | -1 = 1,
  flash = false
): boolean {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(bottomY) ||
    !Number.isFinite(targetH) ||
    targetH <= 0
  ) {
    return false;
  }
  const key = `dest_${variant}`;
  const img = getModularImage('destructibles', key);
  if (!img) return false;
  const pair = DESTRUCTIBLE_HD_BBOXES[key];
  if (!pair) return false;
  const bbox = broken ? pair[1] : pair[0];
  const intactBbox = pair[0];
  const intactH = Math.max(1, intactBbox[3] - intactBbox[1]);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  // Scale broken rubble using the SAME pixel scale as the intact sprite so proportions match 1:1!
  const pxScale = (targetH * 1.24) / intactH;
  const dw = sw * pxScale;
  const dh = sh * pxScale;
  drawBboxSprite(ctx, img, bbox, cx, bottomY + 1, dw, dh, flipDir < 0, flash, 1);
  return true;
}

// ============================================================================
// 3. Dungeon Monsters (28 Species — True 8F Sheet Hot-Swap + 8-Frame Kinetic Synthesizer)
// ============================================================================
export function drawModularMonster(
  ctx: CanvasRenderingContext2D,
  kind: string,
  cx: number,
  bottomY: number,
  targetH: number,
  frameIdx: 0 | 1 | 2 | 3,
  facing: -1 | 1,
  flash = false,
  bobY = 0,
  kinetic?: ModularKineticOpts
): boolean {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(bottomY) ||
    !Number.isFinite(targetH) ||
    targetH <= 0
  ) {
    return false;
  }
  const safeBobY = Number.isFinite(bobY) ? bobY : 0;
  const effectiveKinetic = kinetic ?? getDefaultKineticOpts(frameIdx, flash, false);

  // 1) Hot-swap true 4×2 8-frame sheet if registered & loaded (zero 404s!)
  if (
    tryDrawTrue8fSheet(
      ctx,
      'monsters_8f',
      READY_MONSTER_8F_SHEETS,
      kind,
      cx,
      bottomY,
      targetH,
      1.42,
      frameIdx,
      facing,
      flash,
      safeBobY,
      effectiveKinetic,
      false,
      1
    )
  ) {
    return true;
  }

  // 2) Fallback to 4-pose HD sheet upgraded with 8-frame kinetic sub-frame synthesizer!
  const key = `mob_${kind}`;
  const img = getModularImage('monsters', key);
  if (!img) return false;
  const frames = MONSTER_HD_BBOXES[key];
  if (!frames) return false;
  const idleBbox = frames[0];
  const bbox = frames[frameIdx] ?? idleBbox;
  const idleH = Math.max(1, idleBbox[3] - idleBbox[1]);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  // Lock consistent pixel scale to idle frame height so crouching/lunging never shrinks or balloons!
  const pxScale = (targetH * 1.42) / idleH;
  drawKineticBboxSprite(
    ctx,
    img,
    bbox,
    cx,
    bottomY,
    sw * pxScale,
    sh * pxScale,
    facing,
    flash,
    safeBobY,
    effectiveKinetic,
    false,
    1
  );
  return true;
}

// ============================================================================
// 4. Dungeon Bosses (55 Bosses — True 8F Sheet Hot-Swap + 8-Frame Kinetic Synthesizer)
// ============================================================================
export function drawModularBoss(
  ctx: CanvasRenderingContext2D,
  bossId: string,
  cx: number,
  bottomY: number,
  targetH: number,
  frameIdx: 0 | 1 | 2 | 3,
  facing: -1 | 1,
  flash = false,
  bobY = 0,
  kinetic?: ModularKineticOpts
): boolean {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(bottomY) ||
    !Number.isFinite(targetH) ||
    targetH <= 0
  ) {
    return false;
  }
  const safeBobY = Number.isFinite(bobY) ? bobY : 0;
  const effectiveKinetic = kinetic ?? getDefaultKineticOpts(frameIdx, flash, true);

  // 1) Hot-swap true 4×2 8-frame sheet if registered & loaded (zero 404s!)
  if (
    tryDrawTrue8fSheet(
      ctx,
      'bosses_8f',
      READY_BOSS_8F_SHEETS,
      bossId,
      cx,
      bottomY,
      targetH,
      1.56,
      frameIdx,
      facing,
      flash,
      safeBobY,
      effectiveKinetic,
      true,
      2
    )
  ) {
    return true;
  }

  // 2) Fallback to 4-state HD boss sheet upgraded with 8-frame kinetic sub-frame synthesizer!
  const key = `boss_${bossId}`;
  const img = getModularImage('bosses', key);
  if (!img) return false;
  const frames = BOSS_HD_BBOXES[key];
  if (!frames) return false;
  const idleBbox = frames[0];
  const bbox = frames[frameIdx] ?? idleBbox;
  const idleH = Math.max(1, idleBbox[3] - idleBbox[1]);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  const pxScale = (targetH * 1.56) / idleH;
  drawKineticBboxSprite(
    ctx,
    img,
    bbox,
    cx,
    bottomY,
    sw * pxScale,
    sh * pxScale,
    facing,
    flash,
    safeBobY,
    effectiveKinetic,
    true,
    2
  );
  return true;
}

// ============================================================================
// 5. Dungeon Weapons (37 Weapon Shapes — In-Hand Aimed & Pedestal Icons)
// ============================================================================
export function drawModularEquippedWeapon(
  ctx: CanvasRenderingContext2D,
  weaponShape: string,
  px: number,
  py: number,
  aimAngle: number,
  targetLen: number,
  recoil = 0,
  swingOffset = 0,
  _rarityColor?: string,
  attackStyle?: 'melee' | 'ranged' | 'mage' | 'summon'
): boolean {
  if (
    !Number.isFinite(px) ||
    !Number.isFinite(py) ||
    !Number.isFinite(aimAngle) ||
    !Number.isFinite(targetLen) ||
    targetLen <= 0
  ) {
    return false;
  }
  const safeRecoil = Number.isFinite(recoil) ? recoil : 0;
  const safeSwingOffset = Number.isFinite(swingOffset) ? swingOffset : 0;
  const key = `wpn_${weaponShape}`;
  const img = getModularImage('weapons', key);
  if (!img) return false;
  const bbox = SINGLE_HD_BBOXES[`weapons/${key}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const scale = targetLen / Math.max(sw, sh);
  const dw = Math.max(8, Math.round(sw * scale));
  const dh = Math.max(8, Math.round(sh * scale));

  // Match drawHiResEquippedWeapon exact hand anchor (px, py - 18) & aim/flip/swing transform order!
  const handX = Math.round(px);
  const handY = Math.round(py - 18);
  const aimingLeft = Math.cos(aimAngle) < 0;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(handX, handY);
    ctx.rotate(aimAngle);
    if (aimingLeft) ctx.scale(1, -1);

    if (attackStyle === 'melee') {
      ctx.rotate(-0.32 + safeSwingOffset);
    } else if (weaponShape === 'whip') {
      ctx.rotate(-0.28 + safeSwingOffset * 1.15);
    } else if (attackStyle === 'summon') {
      ctx.rotate(-0.14 + safeSwingOffset * 0.65);
    } else if (attackStyle === 'mage') {
      ctx.rotate(safeSwingOffset * 0.45);
    } else if (safeSwingOffset) {
      ctx.rotate(safeSwingOffset);
    }

    // Outward hand reach (+8px from body center along aim axis, minus recoil) so weapon sits cleanly in-hand!
    const isCompactHeld =
      weaponShape === 'ball' ||
      weaponShape === 'fruit' ||
      weaponShape === 'orb' ||
      weaponShape === 'book' ||
      weaponShape === 'tome' ||
      weaponShape === 'flask' ||
      weaponShape === 'whistle';
    const gripX = isCompactHeld
      ? Math.round(11 - safeRecoil - dw * 0.2)
      : Math.round(8 - safeRecoil - dw * 0.22);
    const gripY = -Math.round(dh * 0.5);

    ctx.drawImage(img, x0, y0, sw, sh, gripX, gripY, dw, dh);
  } finally {
    ctx.restore();
  }
  return true;
}

export function drawModularWeaponIcon(
  ctx: CanvasRenderingContext2D,
  weaponShape: string,
  cx: number,
  cy: number,
  maxSize: number
): boolean {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(maxSize) || maxSize <= 0) {
    return false;
  }
  const key = `wpn_${weaponShape}`;
  const img = getModularImage('weapons', key);
  if (!img) return false;
  const bbox = SINGLE_HD_BBOXES[`weapons/${key}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const scale = maxSize / Math.max(sw, sh);
  const dw = Math.max(6, Math.round(sw * scale));
  const dh = Math.max(6, Math.round(sh * scale));
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, x0, y0, sw, sh, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh);
  } finally {
    ctx.restore();
  }
  return true;
}

// ============================================================================
// 6. Dungeon 24-Biome Tilesets (Left 128×128 = Solid Platform, Right 128×128 = Bg Wall)
// ============================================================================
const BIOME_STYLE_TO_TILE_ID: Record<string, string> = {
  forest: 'forest',
  temple: 'temple',
  snow: 'snowfield',
  snowfield: 'snowfield',
  fungal: 'mushroom',
  mushroom: 'mushroom',
  swamp: 'swamp',
  candy: 'candy',
  sakura: 'sakura',
  toybox: 'secret_toybox',
  secret_toybox: 'secret_toybox',
  castle: 'castle',
  crystal: 'crystal',
  school: 'school',
  office: 'office',
  prison: 'prison',
  pyramid: 'pyramid',
  steampunk: 'steampunk',
  library: 'secret_library',
  secret_library: 'secret_library',
  volcano: 'volcano',
  alien: 'alien',
  cyber: 'cyber',
  ocean: 'ocean',
  astral: 'astral',
  graveyard: 'graveyard',
  palace: 'palace',
  matrix: 'secret_matrix',
  secret_matrix: 'secret_matrix',
};

const TILE_SLICE_CACHE_MAX_ENTRIES = 32;
const tileSliceCache = new Map<string, HTMLCanvasElement>();

export function disposeModularSpriteScratch(): void {
  if (flashCanvas) {
    flashCanvas.width = 0;
    flashCanvas.height = 0;
    flashCanvas = null;
    flashCtx = null;
  }
  if (tintCanvas) {
    tintCanvas.width = 0;
    tintCanvas.height = 0;
    tintCanvas = null;
    tintCtx = null;
  }
  if (scan8fCanvas) {
    scan8fCanvas.width = 0;
    scan8fCanvas.height = 0;
    scan8fCanvas = null;
    scan8fCtx = null;
  }
  for (const c of tileSliceCache.values()) {
    c.width = 0;
    c.height = 0;
  }
  tileSliceCache.clear();
}

function getTileSlice(
  biomeStyleOrId: string,
  kind: 'platform' | 'bgWall',
  tilePx: number
): HTMLCanvasElement | null {
  if (!Number.isFinite(tilePx) || tilePx <= 0) return null;
  const tileId = BIOME_STYLE_TO_TILE_ID[biomeStyleOrId] ?? biomeStyleOrId;
  const img = getModularImage('tilesets', `biome_${tileId}`);
  if (!img) return null;
  const cacheKey = `${tileId}_${kind}_${tilePx}`;
  const cached = tileSliceCache.get(cacheKey);
  if (cached) {
    // LRU touch
    tileSliceCache.delete(cacheKey);
    tileSliceCache.set(cacheKey, cached);
    return cached;
  }
  if (typeof document === 'undefined') return null;

  const halfW = Math.floor(img.naturalWidth / 2);
  const fullH = img.naturalHeight;
  if (halfW <= 0 || fullH <= 0) return null;
  const sx = kind === 'platform' ? 0 : halfW;

  const c = document.createElement('canvas');
  c.width = tilePx;
  c.height = tilePx;
  const g = c.getContext('2d');
  if (!g) {
    c.width = 0;
    c.height = 0;
    return null;
  }
  g.imageSmoothingEnabled = false;
  g.drawImage(img, sx, 0, halfW, fullH, 0, 0, tilePx, tilePx);
  tileSliceCache.set(cacheKey, c);
  while (tileSliceCache.size > TILE_SLICE_CACHE_MAX_ENTRIES) {
    const oldestKey = tileSliceCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldCanvas = tileSliceCache.get(oldestKey);
    if (oldCanvas) {
      oldCanvas.width = 0;
      oldCanvas.height = 0;
    }
    tileSliceCache.delete(oldestKey);
  }
  return c;
}

/** Tile a crisp biome solid platform rectangle with top-cap alignment and dark pixel bevel outline. */
export function drawModularBiomePlatform(
  ctx: CanvasRenderingContext2D,
  biomeStyleOrId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  oneWay = false
): boolean {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w <= 0 ||
    h <= 0
  ) {
    return false;
  }
  const tilePx = 48;
  const slice = getTileSlice(biomeStyleOrId, 'platform', tilePx);
  if (!slice) return false;

  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(1, Math.round(w));
  const rh = Math.max(1, Math.round(h));

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    if (oneWay) {
      // Draw the top biome-capped strip of the platform tile for crisp thin one-way ledges!
      const drawH = Math.min(rh, tilePx);
      for (let tx = rx; tx < rx + rw; tx += tilePx) {
        const segW = Math.min(tilePx, rx + rw - tx);
        ctx.drawImage(slice, 0, 0, segW, drawH, tx, ry, segW, drawH);
      }
    } else {
      // Row 0 uses full tile (with top biome grass/frost/icing/rim cap); deeper rows tile the lower body!
      const capH = Math.min(tilePx, rh);
      for (let tx = rx; tx < rx + rw; tx += tilePx) {
        const segW = Math.min(tilePx, rx + rw - tx);
        ctx.drawImage(slice, 0, 0, segW, capH, tx, ry, segW, capH);
      }
      if (rh > tilePx) {
        const bodySrcY = Math.round(tilePx * 0.25);
        const bodySrcH = tilePx - bodySrcY;
        for (let ty = ry + tilePx; ty < ry + rh; ty += bodySrcH) {
          const segH = Math.min(bodySrcH, ry + rh - ty);
          for (let tx = rx; tx < rx + rw; tx += tilePx) {
            const segW = Math.min(tilePx, rx + rw - tx);
            ctx.drawImage(slice, 0, bodySrcY, segW, segH, tx, ty, segW, segH);
          }
        }
      }
    }
  } finally {
    ctx.restore();
  }

  // Crisp 1px pixel-art border frame so platforms pop clearly against background walls!
  ctx.save();
  try {
    ctx.fillStyle = 'rgba(8, 10, 20, 0.72)';
    ctx.fillRect(rx, ry, rw, 1);
    ctx.fillRect(rx, ry + rh - 1, rw, 1);
    ctx.fillRect(rx, ry + 1, 1, Math.max(0, rh - 2));
    ctx.fillRect(rx + rw - 1, ry + 1, 1, Math.max(0, rh - 2));
  } finally {
    ctx.restore();
  }
  return true;
}

const bgWallPatternCache = new WeakMap<
  CanvasRenderingContext2D,
  WeakMap<HTMLCanvasElement, CanvasPattern>
>();

/** Tile a subtle recessed dark biome background wall texture across the dungeon chamber. */
export function drawModularBiomeBgWall(
  ctx: CanvasRenderingContext2D,
  biomeStyleOrId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.42
): boolean {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w <= 0 ||
    h <= 0
  ) {
    return false;
  }
  const safeAlpha = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0.42;
  const tilePx = 64;
  const slice = getTileSlice(biomeStyleOrId, 'bgWall', tilePx);
  if (!slice) return false;

  let ctxMap = bgWallPatternCache.get(ctx);
  if (!ctxMap) {
    ctxMap = new WeakMap();
    bgWallPatternCache.set(ctx, ctxMap);
  }
  let pat = ctxMap.get(slice);
  if (!pat) {
    const created = ctx.createPattern(slice, 'repeat');
    if (!created) return false;
    pat = created;
    ctxMap.set(slice, pat);
  }
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha *= safeAlpha;
    ctx.fillStyle = pat;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  } finally {
    ctx.restore();
  }
  return true;
}
