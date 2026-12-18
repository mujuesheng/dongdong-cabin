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

/**
 * Renders stepped 7-FPS / 3-FPS crisp pixel-art water ripples, Bayer-dithered
 * caustics, and shore swash foam strictly inside the specified water rect.
 */
export function drawSteppedPixelWaterSurface(
  ctx: CanvasRenderingContext2D,
  rect: SteppedWaterRect,
  timeSec: number
): void {
  const { x, y, w, h, archetype, swashHeight = 0, flowDir = 1 } = rect;
  if (w <= 4 || h <= 4) return;

  const p = Math.max(2, Math.round(rect.pxSize ?? 2));
  const pal = WATER_PALETTES[archetype];
  const calmFps = archetype === 'onsen' || archetype === 'pond' ? 4 : 7;
  const tStep = Math.floor(timeSec * calmFps) / calmFps;

  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  ctx.clip();

  const cols = Math.ceil(w / p);
  const rows = Math.ceil(h / p);
  const drift = flowDir * Math.floor(tStep * (archetype === 'ocean' ? 14 : 7));

  // 1. Stepped horizontal pixel wavelets & Bayer-dithered caustic glints
  for (let r = 1; r < rows - 1; r += 2) {
    const py = Math.floor(y) + r * p;
    const depthFrac = r / Math.max(1, rows);
    const waveFreq = archetype === 'ocean' ? 0.16 : 0.22;
    const phase = tStep * (archetype === 'ocean' ? 4.2 : 2.6) + r * 0.75;

    for (let c = 0; c < cols; c += 2) {
      const px = Math.floor(x) + c * p;
      const u = c + drift;
      const s1 = Math.sin(u * waveFreq + phase);
      const s2 = Math.cos(u * 0.09 - r * 0.45 + tStep * 1.9);
      const val = s1 * 0.6 + s2 * 0.4;
      const bay = bayer2(c >> 1, r >> 1);

      if (val > 0.72 + bay * 0.18) {
        ctx.fillStyle = pal.foamHi;
        const len = (archetype === 'ocean' ? 3 : 2) * p;
        ctx.fillRect(px, py, len, p);
      } else if (val > 0.48 + bay * 0.22) {
        ctx.fillStyle = depthFrac < 0.45 ? pal.foamMid : pal.caustic;
        ctx.fillRect(px, py, 2 * p, p);
      } else if (val < -0.62 && bay < 0.5) {
        ctx.fillStyle = pal.ripple;
        ctx.fillRect(px, py, 2 * p, p);
      }
    }
  }

  // 2. Shore swash / rolling whitewater crest along edge (ocean / coral / onsen rim)
  if (swashHeight > 0) {
    const swashYBase = Math.floor(y + h - swashHeight);
    const swashWave = Math.sin(tStep * 3.1) * (swashHeight * 0.28);
    for (let c = 0; c < cols; c++) {
      const px = Math.floor(x) + c * p;
      const wobble =
        Math.sin(c * 0.28 + tStep * 4.5) * p +
        Math.cos(c * 0.15 - tStep * 2.8) * p;
      const crestY = Math.round((swashYBase + swashWave + wobble) / p) * p;
      if (crestY >= y && crestY < y + h) {
        ctx.fillStyle = pal.foamHi;
        ctx.fillRect(px, crestY, p, p);
        if (bayer2(c, Math.floor(tStep * 7)) < 0.5 && crestY + p < y + h) {
          ctx.fillStyle = pal.swash;
          ctx.fillRect(px, crestY + p, p, p);
        }
      }
    }
  }

  ctx.restore();
}
