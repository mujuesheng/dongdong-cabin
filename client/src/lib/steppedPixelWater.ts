/**
 * Stepped 7/9 FPS Integer-Grid Pixel-Art Water Engine for Canvas2D.
 *
 * Adapted from `pixel-water-and-25d-layers` (`pixel_water_25d.gdshader`) for
 * our 2D side/front-facing scenes (Sakura Onsen, Fish Pond, Seaside Ocean,
 * Coral Island Lagoon):
 *   - Strict stepped animation cadence (`7 FPS` calm waves, `3 FPS` serene pool)
 *   - Integer-grid `px` block snapping + 2x2 Bayer ordered dithering
 *   - Multi-band foam crests, subtle aqua caustics, and shore wet-sand swash
 *   - Zero blur filters, zero per-frame allocations
 */

import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export type PixelWaterArchetype = 'onsen' | 'pond' | 'ocean' | 'coral';

export interface SteppedWaterRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Logical pixel block size (default 2px for crisp retro consistency). */
  pxSize?: number;
  archetype: PixelWaterArchetype;
  /** Optional shore swash band height at bottom/top edge in px. */
  swashHeight?: number;
  /** Flow direction: 1 (right), -1 (left), 0 (calm vertical ripple). */
  flowDir?: -1 | 0 | 1;
}

interface WaterPalette {
  foamHi: string;
  foamMid: string;
  caustic: string;
  ripple: string;
  swash: string;
}

const WATER_PALETTES: Record<PixelWaterArchetype, WaterPalette> = {
  onsen: {
    foamHi: 'rgba(248, 252, 255, 0.72)',
    foamMid: 'rgba(210, 240, 246, 0.45)',
    caustic: 'rgba(165, 224, 232, 0.34)',
    ripple: 'rgba(116, 194, 206, 0.28)',
    swash: 'rgba(255, 222, 235, 0.42)',
  },
  pond: {
    foamHi: 'rgba(232, 246, 245, 0.68)',
    foamMid: 'rgba(184, 224, 220, 0.42)',
    caustic: 'rgba(132, 194, 190, 0.34)',
    ripple: 'rgba(86, 154, 158, 0.28)',
    swash: 'rgba(202, 232, 226, 0.38)',
  },
  ocean: {
    foamHi: 'rgba(224, 240, 236, 0.84)',
    foamMid: 'rgba(188, 222, 214, 0.56)',
    caustic: 'rgba(146, 202, 186, 0.40)',
    ripple: 'rgba(128, 186, 170, 0.30)',
    swash: 'rgba(224, 240, 236, 0.64)',
  },
  coral: {
    foamHi: 'rgba(236, 253, 250, 0.80)',
    foamMid: 'rgba(153, 246, 228, 0.52)',
    caustic: 'rgba(94, 234, 212, 0.38)',
    ripple: 'rgba(45, 212, 191, 0.28)',
    swash: 'rgba(204, 251, 241, 0.55)',
  },
};

function bayer2(ix: number, iy: number): number {
  const x = ix & 1;
  const y = iy & 1;
  if (y === 0) return x === 0 ? 0.0 : 0.5;
  return x === 0 ? 0.75 : 0.25;
}

interface WaterCacheEntry {
  canvas: HTMLCanvasElement;
  c: CanvasRenderingContext2D;
  lastStep: number;
}

const waterCache = new Map<string, WaterCacheEntry>();
const MAX_WATER_CACHE = 12;

export function disposeSteppedWaterCache(): void {
  for (const entry of waterCache.values()) {
    entry.canvas.width = 0;
    entry.canvas.height = 0;
  }
  waterCache.clear();
}

function getOrCreateWaterCache(key: string, cw: number, ch: number): WaterCacheEntry | null {
  if (typeof document === 'undefined') return null;
  const existing = waterCache.get(key);
  if (existing && existing.canvas.width === cw && existing.canvas.height === ch) {
    waterCache.delete(key);
    waterCache.set(key, existing);
    return existing;
  }
  if (existing) {
    waterCache.delete(key);
    existing.canvas.width = 0;
    existing.canvas.height = 0;
  }
  if (waterCache.size >= MAX_WATER_CACHE) {
    const oldest = waterCache.keys().next().value;
    if (oldest !== undefined) {
      const evicted = waterCache.get(oldest);
      waterCache.delete(oldest);
      if (evicted) {
        evicted.canvas.width = 0;
        evicted.canvas.height = 0;
      }
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const c = canvas.getContext('2d');
  if (!c) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;
  const entry: WaterCacheEntry = { canvas, c, lastStep: Number.NaN };
  waterCache.set(key, entry);
  return entry;
}

/**
 * Renders stepped 7-FPS / 4-FPS crisp pixel-art water ripples, Bayer-dithered
 * caustics, and shore swash foam strictly inside the specified water rect.
 *
 * Cached onto a per-rect offscreen canvas keyed by the quantized 7/4-FPS step,
 * turning ~800 fillRect + fillStyle switches/frame into a single drawImage on
 * 88% of 60fps frames with batched color buckets on step transitions.
 */
export function drawSteppedPixelWaterSurface(
  ctx: CanvasRenderingContext2D,
  rect: SteppedWaterRect,
  timeSec: number
): void {
  const { x, y, w, h, archetype, swashHeight = 0, flowDir = 1 } = rect;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w <= 4 ||
    h <= 4
  ) {
    return;
  }

  const rx = Math.floor(x);
  const ry = Math.floor(y);
  const rw = Math.ceil(w);
  const rh = Math.ceil(h);
  if (rw <= 0 || rh <= 0 || rw > 2048 || rh > 2048) return;
  const rawPx = rect.pxSize ?? 2;
  const p = Math.max(2, Math.round(Number.isFinite(rawPx) ? rawPx : 2));
  const safeSwashHeight = Number.isFinite(swashHeight) ? Math.max(0, swashHeight) : 0;
  const safeFlowDir = Number.isFinite(flowDir) ? flowDir : 1;
  const pal = Object.prototype.hasOwnProperty.call(WATER_PALETTES, archetype)
    ? WATER_PALETTES[archetype]
    : WATER_PALETTES.ocean;
  const calmFps = archetype === 'onsen' || archetype === 'pond' ? 4 : 7;
  const safeTimeSec = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
  const stepIdx = isPixelcoreReducedMotion() ? 0 : Math.floor(safeTimeSec * calmFps);
  const tStep = isPixelcoreReducedMotion() ? 0 : stepIdx / calmFps;

  const cacheKey = `${archetype}|${rw}x${rh}|${p}|${safeSwashHeight}|${safeFlowDir}`;
  const entry = getOrCreateWaterCache(cacheKey, rw, rh);

  if (entry) {
    if (entry.lastStep !== stepIdx) {
      entry.lastStep = stepIdx;
      const c2 = entry.c;
      c2.clearRect(0, 0, rw, rh);

      const cols = Math.ceil(rw / p);
      const rows = Math.ceil(rh / p);
      const drift = safeFlowDir * Math.floor(tStep * (archetype === 'ocean' ? 14 : 7));
      const waveFreq = archetype === 'ocean' ? 0.16 : 0.22;
      const hiLen = (archetype === 'ocean' ? 3 : 2) * p;
      const segLen = 2 * p;

      // Batch into 5 color buckets so fillStyle switches only 5 times instead of ~800 times!
      const foamHiPts: number[] = [];
      const foamMidPts: number[] = [];
      const causticPts: number[] = [];
      const ripplePts: number[] = [];
      const swashPts: number[] = [];

      for (let r = 1; r < rows - 1; r += 2) {
        const py = r * p;
        const depthFrac = r / Math.max(1, rows);
        const phase = tStep * (archetype === 'ocean' ? 4.2 : 2.6) + r * 0.75;
        const rHalf = r >> 1;

        for (let c = 0; c < cols; c += 2) {
          const px = c * p;
          const u = c + drift;
          const val = Math.sin(u * waveFreq + phase) * 0.6 + Math.cos(u * 0.09 - r * 0.45 + tStep * 1.9) * 0.4;
          const bay = bayer2(c >> 1, rHalf);

          if (val > 0.72 + bay * 0.18) {
            foamHiPts.push(px, py);
          } else if (val > 0.48 + bay * 0.22) {
            if (depthFrac < 0.45) foamMidPts.push(px, py);
            else causticPts.push(px, py);
          } else if (val < -0.62 && bay < 0.5) {
            ripplePts.push(px, py);
          }
        }
      }

      if (ripplePts.length > 0) {
        c2.fillStyle = pal.ripple;
        for (let i = 0; i < ripplePts.length; i += 2) c2.fillRect(ripplePts[i], ripplePts[i + 1], segLen, p);
      }
      if (causticPts.length > 0) {
        c2.fillStyle = pal.caustic;
        for (let i = 0; i < causticPts.length; i += 2) c2.fillRect(causticPts[i], causticPts[i + 1], segLen, p);
      }
      if (foamMidPts.length > 0) {
        c2.fillStyle = pal.foamMid;
        for (let i = 0; i < foamMidPts.length; i += 2) c2.fillRect(foamMidPts[i], foamMidPts[i + 1], segLen, p);
      }
      if (foamHiPts.length > 0) {
        c2.fillStyle = pal.foamHi;
        for (let i = 0; i < foamHiPts.length; i += 2) c2.fillRect(foamHiPts[i], foamHiPts[i + 1], hiLen, p);
      }

      // 2. Shore swash / rolling whitewater crest along edge
      if (safeSwashHeight > 0) {
        const swashYBase = Math.floor(rh - safeSwashHeight);
        const swashWave = Math.sin(tStep * 3.1) * (safeSwashHeight * 0.28);
        const swashHiPts: number[] = [];
        const step7 = Math.floor(tStep * 7);
        for (let c = 0; c < cols; c++) {
          const px = c * p;
          const wobble = Math.sin(c * 0.28 + tStep * 4.5) * p + Math.cos(c * 0.15 - tStep * 2.8) * p;
          const crestY = Math.round((swashYBase + swashWave + wobble) / p) * p;
          if (crestY >= 0 && crestY < rh) {
            swashHiPts.push(px, crestY);
            if (bayer2(c, step7) < 0.5 && crestY + p < rh) {
              swashPts.push(px, crestY + p);
            }
          }
        }
        if (swashHiPts.length > 0) {
          c2.fillStyle = pal.foamHi;
          for (let i = 0; i < swashHiPts.length; i += 2) c2.fillRect(swashHiPts[i], swashHiPts[i + 1], p, p);
        }
        if (swashPts.length > 0) {
          c2.fillStyle = pal.swash;
          for (let i = 0; i < swashPts.length; i += 2) c2.fillRect(swashPts[i], swashPts[i + 1], p, p);
        }
      }
    }

    if (!ctx.canvas || ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;
    ctx.drawImage(entry.canvas, rx, ry, rw, rh);
    return;
  }
}
