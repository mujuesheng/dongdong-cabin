/**
 * pixelfxEngine.ts — High-Performance Procedural Pixel Art VFX Engine
 * Powered by `patch-gg/pixelfx` (MIT License) with pooled offscreen blitting for
 * zero-blur, crisp integer-scaled Canvas 2D rendering across Desktop, Mobile & Offline Android APK.
 */

import {
  PAL,
  clearFrame,
  composite,
  createFrame,
  createFx,
  type PixelFxFrame,
  type PixelFxInstance,
  type PixelFxModule,
} from './pixelfx/core/index.js';
import { pixelfxAudio, type PixelFxSfxId } from './pixelfxAudio';
import { earshotAudio, type EarshotSfxId } from './earshotAudio';

// Melee
import * as fxSwordSlash from './pixelfx/fx/melee/sword-slash.js';
import * as fxDoubleSlash from './pixelfx/fx/melee/double-slash.js';
import * as fxClawSwipe from './pixelfx/fx/melee/claw-swipe.js';
import * as fxHeavyCleave from './pixelfx/fx/melee/heavy-cleave.js';
import * as fxScytheReap from './pixelfx/fx/melee/scythe-reap.js';
import * as fxSpinSlash from './pixelfx/fx/melee/spin-slash.js';
import * as fxUppercut from './pixelfx/fx/melee/uppercut.js';
import * as fxHammerSmash from './pixelfx/fx/melee/hammer-smash.js';
import * as fxThrust from './pixelfx/fx/melee/thrust.js';
import * as fxSpearSweep from './pixelfx/fx/melee/spear-sweep.js';
import * as fxDaggerFlurry from './pixelfx/fx/melee/dagger-flurry.js';
import * as fxWhipCrack from './pixelfx/fx/melee/whip-crack.js';

// Impacts
import * as fxHitSpark from './pixelfx/fx/impacts/hit-spark.js';
import * as fxCritHit from './pixelfx/fx/impacts/crit-hit.js';
import * as fxBluntHit from './pixelfx/fx/impacts/blunt-hit.js';
import * as fxShieldBlock from './pixelfx/fx/impacts/shield-block.js';
import * as fxParry from './pixelfx/fx/impacts/parry.js';

// Elemental, Fire, Explosions, Ice, Nature, Lightning, Arcane
import * as fxFireRing from './pixelfx/fx/fire/fire-ring.js';
import * as fxSmallExplosion from './pixelfx/fx/explosions/small-explosion.js';
import * as fxPlasmaExplosion from './pixelfx/fx/explosions/plasma-explosion.js';
import * as fxFireworkBurst from './pixelfx/fx/explosions/firework-burst.js';
import * as fxFrostNova from './pixelfx/fx/ice/frost-nova.js';
import * as fxIceShatter from './pixelfx/fx/ice/ice-shatter.js';
import * as fxAcidSplash from './pixelfx/fx/nature/acid-splash.js';
import * as fxQuake from './pixelfx/fx/nature/quake.js';
import * as fxZapHit from './pixelfx/fx/lightning/zap-hit.js';
import * as fxThunderclap from './pixelfx/fx/lightning/thunderclap.js';
import * as fxManaBurst from './pixelfx/fx/arcane/mana-burst.js';

// Silhouette-Wrapping Status Auras (pure overlay — zero grey dummy paint!)
import * as fxStatusBurning from './pixelfx/fx/status/burning.js';
import * as fxStatusStunned from './pixelfx/fx/status/stunned.js';
import * as fxStatusHaste from './pixelfx/fx/status/haste.js';

// Shadow, Sci-Fi, Horror, Spawn
import * as fxDarkExplosion from './pixelfx/fx/shadow/dark-explosion.js';
import * as fxGraspingHands from './pixelfx/fx/shadow/grasping-hands.js';
import * as fxCurse from './pixelfx/fx/shadow/curse.js';
import * as fxEmpBlast from './pixelfx/fx/scifi/emp-blast.js';
import * as fxPoof from './pixelfx/fx/spawn/poof.js';

// Holy, Healing, Pickups & Purification
import * as fxHolyPillar from './pixelfx/fx/holy/holy-pillar.js';
import * as fxHeal from './pixelfx/fx/holy/heal.js';
import * as fxHealAoe from './pixelfx/fx/holy/heal-aoe.js';
import * as fxCollectBurst from './pixelfx/fx/pickups/collect-burst.js';

export type PixelFxId =
  | 'sword_slash'
  | 'double_slash'
  | 'claw_swipe'
  | 'heavy_cleave'
  | 'scythe_reap'
  | 'spin_slash'
  | 'uppercut'
  | 'hammer_smash'
  | 'thrust'
  | 'spear_sweep'
  | 'dagger_flurry'
  | 'whip_crack'
  | 'hit_spark'
  | 'crit_hit'
  | 'blunt_hit'
  | 'shield_block'
  | 'parry'
  | 'fire_ring'
  | 'small_explosion'
  | 'plasma_explosion'
  | 'firework_burst'
  | 'frost_nova'
  | 'ice_shatter'
  | 'acid_splash'
  | 'quake'
  | 'zap_hit'
  | 'thunderclap'
  | 'mana_burst'
  | 'dark_explosion'
  | 'grasping_hands'
  | 'curse'
  | 'emp_blast'
  | 'poof'
  | 'holy_pillar'
  | 'heal'
  | 'heal_aoe'
  | 'collect_burst'
  | 'status_burning'
  | 'status_stunned'
  | 'status_haste';

export type PixelFxPaletteName =
  | 'fire'
  | 'ember'
  | 'lava'
  | 'smoke'
  | 'ice'
  | 'water'
  | 'electric'
  | 'volt'
  | 'poison'
  | 'holy'
  | 'heal'
  | 'arcane'
  | 'shadow'
  | 'blood'
  | 'gold'
  | 'leaf'
  | 'metal'
  | 'neon'
  | 'cyber';

const FX_REGISTRY: Record<PixelFxId, PixelFxModule> = {
  sword_slash: fxSwordSlash as PixelFxModule,
  double_slash: fxDoubleSlash as PixelFxModule,
  claw_swipe: fxClawSwipe as PixelFxModule,
  heavy_cleave: fxHeavyCleave as PixelFxModule,
  scythe_reap: fxScytheReap as PixelFxModule,
  spin_slash: fxSpinSlash as PixelFxModule,
  uppercut: fxUppercut as PixelFxModule,
  hammer_smash: fxHammerSmash as PixelFxModule,
  thrust: fxThrust as PixelFxModule,
  spear_sweep: fxSpearSweep as PixelFxModule,
  dagger_flurry: fxDaggerFlurry as PixelFxModule,
  whip_crack: fxWhipCrack as PixelFxModule,
  hit_spark: fxHitSpark as PixelFxModule,
  crit_hit: fxCritHit as PixelFxModule,
  blunt_hit: fxBluntHit as PixelFxModule,
  shield_block: fxShieldBlock as PixelFxModule,
  parry: fxParry as PixelFxModule,
  fire_ring: fxFireRing as PixelFxModule,
  small_explosion: fxSmallExplosion as PixelFxModule,
  plasma_explosion: fxPlasmaExplosion as PixelFxModule,
  firework_burst: fxFireworkBurst as PixelFxModule,
  frost_nova: fxFrostNova as PixelFxModule,
  ice_shatter: fxIceShatter as PixelFxModule,
  acid_splash: fxAcidSplash as PixelFxModule,
  quake: fxQuake as PixelFxModule,
  zap_hit: fxZapHit as PixelFxModule,
  thunderclap: fxThunderclap as PixelFxModule,
  mana_burst: fxManaBurst as PixelFxModule,
  dark_explosion: fxDarkExplosion as PixelFxModule,
  grasping_hands: fxGraspingHands as PixelFxModule,
  curse: fxCurse as PixelFxModule,
  emp_blast: fxEmpBlast as PixelFxModule,
  poof: fxPoof as PixelFxModule,
  holy_pillar: fxHolyPillar as PixelFxModule,
  heal: fxHeal as PixelFxModule,
  heal_aoe: fxHealAoe as PixelFxModule,
  collect_burst: fxCollectBurst as PixelFxModule,
  status_burning: fxStatusBurning as PixelFxModule,
  status_stunned: fxStatusStunned as PixelFxModule,
  status_haste: fxStatusHaste as PixelFxModule,
};

const FX_EARSHOT_SFX: Partial<Record<PixelFxId, EarshotSfxId>> = {
  acid_splash: 'acid_splash',
  quake: 'quake_slam',
  status_burning: 'status_burn',
  status_stunned: 'status_stun',
  status_haste: 'status_haste',
};

const FX_DEFAULT_SFX: Partial<Record<PixelFxId, PixelFxSfxId | false>> = {
  acid_splash: 'hit_spark',
  quake: 'ground_slam',
  status_burning: false,
  status_stunned: false,
  status_haste: false,
};

/** Compact rounded furry-body silhouette mask so contour-wrapping status FX hug creatures cleanly without drawing a humanoid dummy. */
let cachedCompactActor: {
  mask: { w: number; h: number; data: Uint8Array };
  x: number;
  y: number;
  w: number;
  h: number;
  head: [number, number];
  chest: [number, number];
} | null = null;

function getCompactSilhouetteActor() {
  if (cachedCompactActor) return cachedCompactActor;
  const w = 22;
  const h = 32;
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5 - w / 2) / (w * 0.44);
      const ny = (y + 0.5 - h * 0.52) / (h * 0.46);
      if (nx * nx + ny * ny <= 1.0) {
        data[y * w + x] = 1;
      }
    }
  }
  cachedCompactActor = {
    mask: { w, h, data },
    x: -Math.floor(w / 2),
    y: -h,
    w,
    h,
    head: [0, -h + 6],
    chest: [0, -Math.round(h * 0.5)],
  };
  return cachedCompactActor;
}

export interface PixelFxSpawnOptions {
  /** Scale multiplier when blitting to destination canvas (default 1.0) */
  scale?: number;
  /** Mirror horizontally (default false) */
  flip?: boolean;
  /** Rotation in radians applied when blitting to destination canvas (default 0) */
  rotateRad?: number;
  /** Playback speed multiplier (default 1.0) */
  speed?: number;
  /** Optional hard duration cap in seconds before cleanly fading out (prevents lingering screen clutter) */
  maxDuration?: number;
  /** Named built-in color ramp or custom hex color ramp */
  palette?: PixelFxPaletteName | readonly string[];
  /** Additive glow intensity multiplier (default 0.95) */
  light?: number;
  /** Global draw alpha (default 1.0) */
  alpha?: number;
  /** Deterministic PRNG seed */
  seed?: number;
  /** Play matching 8-bit OGG SFX automatically (default true; pass false to mute or a custom PixelFxSfxId) */
  sfx?: boolean | PixelFxSfxId;
  /** Optional volume multiplier for the matched 8-bit SFX (default 1.0) */
  sfxVolume?: number;
  /** Extra options forwarded directly to the pixelfx effect module */
  extra?: Record<string, unknown>;
}

interface PooledBuffer {
  w: number;
  h: number;
  frame: PixelFxFrame;
  imgData: ImageData;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

interface ActivePixelFx {
  id: PixelFxId;
  instance: PixelFxInstance;
  x: number;
  y: number;
  w: number;
  h: number;
  originX: number;
  originY: number;
  scale: number;
  flip: boolean;
  rotateRad: number;
  speed: number;
  alpha: number;
  stopAfter: number;
  stopped: boolean;
  maxAge: number;
  age: number;
}

let seedCounter = 1;

/**
 * Reusable pooled PixelFx manager for any 2D Canvas game or UI overlay.
 * Renders each active procedural pixel-art VFX into a tight reused offscreen buffer
 * (`imageSmoothingEnabled = false`) so dozens of effects run smoothly at 60fps.
 */
export class PixelFxManager {
  private active: ActivePixelFx[] = [];
  private bufferPool: Map<string, PooledBuffer> = new Map();
  private readonly maxActive: number;

  constructor(maxActive = 12) {
    this.maxActive = Number.isFinite(maxActive) ? Math.max(4, Math.floor(maxActive)) : 12;
  }

  private getBuffer(w: number, h: number): PooledBuffer | null {
    if (typeof document === 'undefined') return null;
    const key = `${w}x${h}`;
    const cached = this.bufferPool.get(key);
    if (cached) {
      // Refresh LRU recency so active FX sizes remain hot without reallocation
      this.bufferPool.delete(key);
      this.bufferPool.set(key, cached);
      return cached;
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.width = 0;
      canvas.height = 0;
      return null;
    }
    ctx.imageSmoothingEnabled = false;

    const buf: PooledBuffer = {
      w,
      h,
      frame: createFrame(w, h, 0, 0),
      imgData: ctx.createImageData(w, h),
      canvas,
      ctx,
    };
    // Cap pool map to 48 distinct sizes (covers all 38+ distinct FX [w, h] sizes without thrashing)
    if (this.bufferPool.size >= 48) {
      const oldestKey = this.bufferPool.keys().next().value;
      if (oldestKey !== undefined) {
        const evicted = this.bufferPool.get(oldestKey);
        this.bufferPool.delete(oldestKey);
        if (evicted) {
          evicted.canvas.width = 0;
          evicted.canvas.height = 0;
        }
      }
    }
    this.bufferPool.set(key, buf);
    return buf;
  }

  /**
   * Spawn a procedural pixel-art VFX at (x, y).
   * Coordinates can be world-space (drawn via `render(ctx, camX, camY, zoom)`)
   * or direct canvas coordinates (drawn via `render(ctx)`).
   */
  spawn(id: PixelFxId, x: number, y: number, opts: PixelFxSpawnOptions = {}): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const mod = FX_REGISTRY[id];
    if (!mod) return;

    const [rawW, rawH] = mod.meta?.size ?? [128, 128];
    const [rawOx, rawOy] = mod.meta?.origin ?? [Math.round(rawW * 0.5), Math.round(rawH * 0.5)];
    // Cap oversized frames softly if ever needed, while keeping original aspect crisp
    const w = Math.max(32, Math.min(320, Math.round(rawW)));
    const h = Math.max(32, Math.min(280, Math.round(rawH)));
    const originX = Math.min(w - 1, Math.max(0, Math.round(rawOx)));
    const originY = Math.min(h - 1, Math.max(0, Math.round(rawOy)));
    const placedOriginX = opts.flip ? Math.max(0, Math.min(w - 1, w - originX)) : originX;
    const safeLight =
      typeof opts.light === 'number' && Number.isFinite(opts.light)
        ? Math.max(0, opts.light)
        : 0.95;

    const fxOpts: Record<string, unknown> = {
      ...(opts.extra ?? {}),
      x: placedOriginX,
      y: originY,
      flip: Boolean(opts.flip),
      light: safeLight,
      seed: opts.seed ?? ((seedCounter = (seedCounter * 1664525 + 1013904223) >>> 0) % 99991) + 1,
    };

    if (
      (id === 'status_burning' || id === 'status_stunned' || id === 'status_haste') &&
      !fxOpts.actor
    ) {
      fxOpts.actor = getCompactSilhouetteActor();
    }

    if (opts.palette) {
      const ramp = typeof opts.palette === 'string' ? PAL[opts.palette] : opts.palette;
      if (ramp && ramp.length > 0) {
        fxOpts.palette = [...ramp];
      }
    }

    try {
      const instance = createFx(mod, fxOpts);
      // Pre-step 1 tiny tick so frame 0 immediately has visible impact punch
      instance.update(0.016);

      if (this.active.length >= this.maxActive) {
        this.active.shift();
      }
      if (opts.sfx !== false) {
        const earshotId = typeof opts.sfx !== 'string' ? FX_EARSHOT_SFX[id] : undefined;
        const playedEarshot = earshotId ? earshotAudio.play(earshotId, opts.sfxVolume ?? 0.92) : false;
        if (!playedEarshot) {
          const defaultSfx = FX_DEFAULT_SFX[id];
          const sfxId: PixelFxSfxId | false =
            typeof opts.sfx === 'string'
              ? opts.sfx
              : defaultSfx !== undefined
              ? defaultSfx
              : (id as PixelFxSfxId);
          if (sfxId !== false) {
            pixelfxAudio.play(sfxId, opts.sfxVolume ?? 0.92);
          }
        }
      }
      const naturalDur = Math.max(0.45, Math.min(4.2, (mod.meta?.duration ?? 1.4) + 0.15));
      const hasMaxDur =
        typeof opts.maxDuration === 'number' &&
        Number.isFinite(opts.maxDuration) &&
        opts.maxDuration > 0;
      const stopAfter = hasMaxDur ? Math.max(0.2, opts.maxDuration!) : Infinity;
      const maxAge = hasMaxDur ? Math.min(naturalDur, opts.maxDuration! + 0.32) : naturalDur;
      const safeScale =
        typeof opts.scale === 'number' && Number.isFinite(opts.scale)
          ? Math.max(0.05, opts.scale)
          : 1;
      const safeRotateRad =
        typeof opts.rotateRad === 'number' && Number.isFinite(opts.rotateRad)
          ? opts.rotateRad
          : 0;
      const safeSpeed =
        typeof opts.speed === 'number' && Number.isFinite(opts.speed)
          ? Math.min(4.0, Math.max(0.35, opts.speed))
          : 1.15;
      const safeAlpha =
        typeof opts.alpha === 'number' && Number.isFinite(opts.alpha)
          ? Math.max(0, Math.min(1, opts.alpha))
          : 1;
      this.active.push({
        id,
        instance,
        x,
        y,
        w,
        h,
        originX: placedOriginX,
        originY,
        scale: safeScale,
        flip: Boolean(opts.flip),
        rotateRad: safeRotateRad,
        speed: safeSpeed,
        alpha: safeAlpha,
        stopAfter,
        stopped: false,
        maxAge,
        age: 0.016,
      });
    } catch {
      // Fail-safe: never crash game loop if an option mismatch occurs
    }
  }

  /** Advance all active effects by `dt` seconds. */
  update(dt: number): void {
    if (this.active.length === 0) return;
    const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const item = this.active[i];
      const itemSpeed = Number.isFinite(item.speed)
        ? Math.min(4.0, Math.max(0.35, item.speed))
        : 1.15;
      const step = safeDt * itemSpeed;
      if (step <= 0) continue;
      item.age += step;
      if (!Number.isFinite(item.age)) {
        this.active.splice(i, 1);
        continue;
      }
      if (!item.stopped && item.age >= item.stopAfter) {
        item.stopped = true;
        try {
          item.instance.stop();
        } catch {
          // ignore
        }
      }
      try {
        item.instance.update(step);
      } catch {
        this.active.splice(i, 1);
        continue;
      }
      if (item.instance.done() || item.age >= item.maxAge) {
        this.active.splice(i, 1);
      }
    }
  }

  /**
   * Render all active effects onto `ctx`.
   * Pass `camX = 0, camY = 0, zoom = 1` for screen/logical-canvas space,
   * or camera offsets for scrolling world canvases.
   */
  render(
    ctx: CanvasRenderingContext2D,
    camX = 0,
    camY = 0,
    zoom = 1
  ): void {
    if (this.active.length === 0) return;
    const safeCamX = Number.isFinite(camX) ? camX : 0;
    const safeCamY = Number.isFinite(camY) ? camY : 0;
    const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
    ctx.save();
    try {
      ctx.imageSmoothingEnabled = false;
      const canvasW = ctx.canvas?.width ?? 0;
      const canvasH = ctx.canvas?.height ?? 0;
      const xform =
        canvasW > 0 && canvasH > 0 && typeof ctx.getTransform === 'function'
          ? ctx.getTransform()
          : null;
      const canCull =
        Boolean(xform) &&
        Number.isFinite(xform!.a) &&
        Number.isFinite(xform!.b) &&
        Number.isFinite(xform!.c) &&
        Number.isFinite(xform!.d) &&
        Number.isFinite(xform!.e) &&
        Number.isFinite(xform!.f);

      for (const item of this.active) {
        if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) continue;

        const sx = (item.x - safeCamX) * safeZoom;
        const sy = (item.y - safeCamY) * safeZoom;
        const effScale = item.scale * safeZoom;
        const drawW = item.w * effScale;
        const drawH = item.h * effScale;
        const pivotX = item.originX;
        const pivotY = item.originY;

        if (canCull && xform) {
          const lx0 = -pivotX * effScale;
          const ly0 = -pivotY * effScale;
          const lx1 = lx0 + drawW;
          const ly1 = ly0 + drawH;
          const tx = Math.round(sx);
          const ty = Math.round(sy);
          let c0x: number;
          let c0y: number;
          let c1x: number;
          let c1y: number;
          let c2x: number;
          let c2y: number;
          let c3x: number;
          let c3y: number;
          if (item.rotateRad !== 0) {
            const cos = Math.cos(item.rotateRad);
            const sin = Math.sin(item.rotateRad);
            c0x = tx + lx0 * cos - ly0 * sin;
            c0y = ty + lx0 * sin + ly0 * cos;
            c1x = tx + lx1 * cos - ly0 * sin;
            c1y = ty + lx1 * sin + ly0 * cos;
            c2x = tx + lx1 * cos - ly1 * sin;
            c2y = ty + lx1 * sin + ly1 * cos;
            c3x = tx + lx0 * cos - ly1 * sin;
            c3y = ty + lx0 * sin + ly1 * cos;
          } else {
            c0x = tx + lx0;
            c0y = ty + ly0;
            c1x = tx + lx1;
            c1y = ty + ly0;
            c2x = tx + lx1;
            c2y = ty + ly1;
            c3x = tx + lx0;
            c3y = ty + ly1;
          }
          const s0x = xform.a * c0x + xform.c * c0y + xform.e;
          const s0y = xform.b * c0x + xform.d * c0y + xform.f;
          const s1x = xform.a * c1x + xform.c * c1y + xform.e;
          const s1y = xform.b * c1x + xform.d * c1y + xform.f;
          const s2x = xform.a * c2x + xform.c * c2y + xform.e;
          const s2y = xform.b * c2x + xform.d * c2y + xform.f;
          const s3x = xform.a * c3x + xform.c * c3y + xform.e;
          const s3y = xform.b * c3x + xform.d * c3y + xform.f;
          const minX = Math.min(s0x, s1x, s2x, s3x);
          const maxX = Math.max(s0x, s1x, s2x, s3x);
          const minY = Math.min(s0y, s1y, s2y, s3y);
          const maxY = Math.max(s0y, s1y, s2y, s3y);
          if (maxX < 0 || minX > canvasW || maxY < 0 || minY > canvasH) {
            continue;
          }
        }

        const buf = this.getBuffer(item.w, item.h);
        if (!buf) continue;

        clearFrame(buf.frame);
        try {
          item.instance.draw(buf.frame);
        } catch {
          continue;
        }
        composite(buf.frame, buf.imgData.data, null, 1);
        buf.ctx.putImageData(buf.imgData, 0, 0);

        ctx.save();
        try {
          if (item.alpha < 0.999) {
            ctx.globalAlpha *= item.alpha;
          }
          ctx.translate(Math.round(sx), Math.round(sy));
          if (item.rotateRad !== 0) {
            ctx.rotate(item.rotateRad);
          }
          ctx.drawImage(
            buf.canvas,
            Math.round(-pivotX * effScale),
            Math.round(-pivotY * effScale),
            Math.round(drawW),
            Math.round(drawH)
          );
        } finally {
          ctx.restore();
        }
      }
    } finally {
      ctx.restore();
    }
  }

  get count(): number {
    return this.active.length;
  }

  clear(): void {
    this.active = [];
  }

  dispose(): void {
    this.active = [];
    for (const buf of this.bufferPool.values()) {
      buf.canvas.width = 0;
      buf.canvas.height = 0;
    }
    this.bufferPool.clear();
  }
}

export { PAL as PIXELFX_PALETTES };
