/**
 * 2.5D Oblique / Isometric High-Density Handcrafted Pixel-Art Engine
 * Shared by:
 *   1. 2.5D Seamless 「赤枫古镇」 (mapleTownScene.ts + PixelMapleTown.tsx)
 *   2. 2.5D Seamless 「东东绒谷 · 全景大镇」 (valleyIsoScene.ts + PixelValleyIsoMap.tsx)
 *   3. High-density natural micro-ecology upgrades across all existing towns & valley scenes
 *
 * Strictly pure integer pixel-art rendering: ZERO ctx.shadowBlur, ZERO ctx.strokeRect.
 */

import { hash2d, px, rect, shadeHex } from './pixelRenderer';
import { drawGraniteBoulder } from './newOutdoorScenes';
import type { SceneSkyMode } from './newOutdoorScenes';
import type { TownSeason } from './townSeason';

export type IsoTreeSpecies =
  | 'crimson_maple'
  | 'golden_ginkgo'
  | 'jade_pine'
  | 'sakura_blossom'
  | 'emerald_oak';

export interface IsoPoint {
  readonly x: number;
  readonly y: number;
}

export interface IsoRenderItem {
  readonly sortY: number;
  readonly draw: (ctx: CanvasRenderingContext2D) => void;
}

export interface IsoPalette {
  grassDeep: string;
  grassBase: string;
  grassMid: string;
  grassHi: string;
  ochreDark: string;
  ochreBase: string;
  ochreHi: string;
  stoneDark: string;
  stoneMid: string;
  stoneHi: string;
  stoneTop: string;
  waterDeep: string;
  waterMid: string;
  waterHi: string;
  waterFoam: string;
  shadowTint: string;
  lanternGlow: string;
  ambientOverlay: string;
  ambientAlpha: number;
}

export function getIsoPalette(
  skyMode: SceneSkyMode,
  season: TownSeason = 'autumn'
): IsoPalette {
  const isNight = skyMode === 'night';
  const isSunset = skyMode === 'sunset';

  const baseGrass =
    season === 'winter'
      ? { deep: '#8fa9be', base: '#b8cde0', mid: '#d6e5f2', hi: '#eef6fc' }
      : season === 'autumn'
      ? { deep: '#35541d', base: '#4c7526', mid: '#649231', hi: '#82b03c' }
      : season === 'summer'
      ? { deep: '#245222', base: '#37732d', mid: '#4e913a', hi: '#72b54d' }
      : { deep: '#2f5e24', base: '#488230', mid: '#63a03d', hi: '#86be4e' };

  const dim = isNight ? -0.34 : isSunset ? -0.06 : 0;

  return {
    grassDeep: shadeHex(baseGrass.deep, dim),
    grassBase: shadeHex(baseGrass.base, dim),
    grassMid: shadeHex(baseGrass.mid, dim),
    grassHi: shadeHex(baseGrass.hi, dim),
    ochreDark: shadeHex('#8c5328', isNight ? -0.36 : 0),
    ochreBase: shadeHex('#bc7c44', isNight ? -0.34 : isSunset ? 0.04 : 0),
    ochreHi: shadeHex('#d89c62', isNight ? -0.34 : isSunset ? 0.08 : 0),
    stoneDark: shadeHex('#6b5f50', isNight ? -0.32 : 0),
    stoneMid: shadeHex('#a89a84', isNight ? -0.3 : 0),
    stoneHi: shadeHex('#d2c5ae', isNight ? -0.28 : 0),
    stoneTop: shadeHex('#ebe1cc', isNight ? -0.26 : 0),
    waterDeep: isNight ? '#083344' : isSunset ? '#0e4c5e' : '#0e5c6b',
    waterMid: isNight ? '#0f596b' : isSunset ? '#157485' : '#168796',
    waterHi: isNight ? '#228b99' : isSunset ? '#27a4b0' : '#2bb5bc',
    waterFoam: isNight ? '#99f6e4' : isSunset ? '#fef3c7' : '#e6fffe',
    shadowTint: isNight ? 'rgba(6, 12, 24, 0.44)' : 'rgba(26, 20, 14, 0.28)',
    lanternGlow: isNight ? '#fde047' : '#fbbf24',
    ambientOverlay: isNight ? '#0a142e' : isSunset ? '#c2410c' : '#fef3c7',
    ambientAlpha: isNight ? 0.28 : isSunset ? 0.1 : 0,
  };
}

// ---------------------------------------------------------------------------
// Core Pure-Integer Pixel Geometry Helpers (Zero shadowBlur / Zero strokeRect)
// ---------------------------------------------------------------------------

export function fillIsoEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  const irx = Math.max(1, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = color;
  for (let dy = -iry; dy <= iry; dy++) {
    const ny = dy / iry;
    const hw = Math.round(irx * Math.sqrt(Math.max(0, 1 - ny * ny)));
    if (hw > 0) {
      ctx.fillRect(icx - hw, icy + dy, hw * 2, 1);
    }
  }
}

export function drawIsoCastShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.28
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  fillIsoEllipse(ctx, cx, cy, rx, ry, '#1a140e');
  ctx.restore();
}

export function drawIsoPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
): void {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist));
  const half = Math.floor(thickness * 0.5);
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    ctx.fillRect(x - half, y - half, thickness, thickness);
  }
}

export function drawIsoOutlineBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = '#1e1610'
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  ctx.fillStyle = outline;
  ctx.fillRect(ix, iy, iw, ih);
  if (iw > 2 && ih > 2) {
    ctx.fillStyle = fill;
    ctx.fillRect(ix + 1, iy + 1, iw - 2, ih - 2);
  }
}

// ---------------------------------------------------------------------------
// 1. Textured Lush Meadow Ground, Warm Ochre Meandering Paths & Flagstones
// ---------------------------------------------------------------------------

export function drawIsoMeadowBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pal: IsoPalette,
  seed = 1
): void {
  rect(ctx, 0, 0, w, h, pal.grassBase);

  // Broad subtle organic meadow undulation (soft multi-lobed drifts — zero harsh polka-dot ovals!)
  const driftCols = [
    shadeHex(pal.grassBase, -0.07),
    shadeHex(pal.grassBase, 0.06),
    shadeHex(pal.grassBase, -0.04),
    shadeHex(pal.grassBase, 0.04),
  ];
  const patchCount = Math.round((w * h) / 7600);
  for (let i = 0; i < patchCount; i++) {
    const px0 = Math.round(hash2d(i + seed * 31, 101) * w);
    const py0 = Math.round(hash2d(i + seed * 31, 102) * h);
    const rx = 22 + Math.round(hash2d(i + seed, 103) * 34);
    const ry = 12 + Math.round(hash2d(i + seed, 104) * 18);
    const col = driftCols[i % driftCols.length];
    fillIsoEllipse(ctx, px0, py0, rx, ry, col);
    // Offset companion lobes so patches feel hand-painted & organic instead of circular
    const ox1 = Math.round((hash2d(i + seed, 105) - 0.5) * rx * 1.1);
    const oy1 = Math.round((hash2d(i + seed, 106) - 0.5) * ry * 0.9);
    fillIsoEllipse(ctx, px0 + ox1, py0 + oy1, Math.round(rx * 0.68), Math.round(ry * 0.68), col);
    const ox2 = Math.round((hash2d(i + seed, 107) - 0.5) * rx * 1.2);
    const oy2 = Math.round((hash2d(i + seed, 108) - 0.5) * ry * 0.85);
    fillIsoEllipse(ctx, px0 + ox2, py0 + oy2, Math.round(rx * 0.52), Math.round(ry * 0.55), col);
  }

  // Dense hand-pixelled grass tufts, clover flecks & earthy speckles
  const tuftCount = Math.round((w * h) / 290);
  for (let i = 0; i < tuftCount; i++) {
    const gx = Math.round(hash2d(i + seed * 13, 201) * (w - 4));
    const gy = Math.round(hash2d(i + seed * 13, 202) * (h - 4));
    const kind = i % 6;
    if (kind === 0) {
      rect(ctx, gx, gy, 1, 3, pal.grassHi);
      rect(ctx, gx + 2, gy + 1, 1, 2, pal.grassDeep);
      px(ctx, gx + 1, gy + 2, pal.grassMid);
    } else if (kind === 1) {
      rect(ctx, gx, gy + 1, 2, 1, pal.grassDeep);
      px(ctx, gx + 1, gy, pal.grassHi);
    } else if (kind === 2) {
      rect(ctx, gx, gy, 3, 2, pal.grassMid);
      px(ctx, gx + 1, gy, pal.grassHi);
    } else if (kind === 3) {
      px(ctx, gx, gy, pal.grassDeep);
      px(ctx, gx + 2, gy + 1, pal.grassHi);
    } else if (kind === 4) {
      // Tiny 3-blade clover cluster
      px(ctx, gx, gy + 1, pal.grassHi);
      px(ctx, gx + 1, gy, pal.grassMid);
      px(ctx, gx + 2, gy + 1, pal.grassDeep);
    } else {
      rect(ctx, gx, gy, 2, 1, pal.ochreDark);
    }
  }
}

export function drawIsoSteppingStone(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rw: number,
  rh: number,
  pal: IsoPalette,
  seed: number
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const w = Math.max(8, Math.round(rw));
  const h = Math.max(5, Math.round(rh));
  const hw = Math.floor(w * 0.5);
  const hh = Math.floor(h * 0.5);

  // Subtle sunken earth shadow rim
  fillIsoEllipse(ctx, ix + 1, iy + 2, hw + 1, hh + 1, '#5a3a1e');
  // Dark mineral outline
  fillIsoEllipse(ctx, ix, iy, hw + 1, hh + 1, '#3b2e22');
  // Shaded stone thickness base
  fillIsoEllipse(ctx, ix, iy + 1, hw, hh, pal.stoneDark);
  // Warm weathered sandstone top slab
  fillIsoEllipse(ctx, ix, iy, hw, Math.max(2, hh - 1), pal.stoneHi);
  // Sunlit top-left chamfer highlight
  fillIsoEllipse(
    ctx,
    ix - Math.max(1, Math.round(hw * 0.22)),
    iy - Math.max(1, Math.round(hh * 0.25)),
    Math.max(2, Math.round(hw * 0.52)),
    Math.max(1, Math.round(hh * 0.45)),
    pal.stoneTop
  );
  // Tiny stone crack & mineral speck
  if (hash2d(seed, 71) > 0.35) {
    const cx0 = ix - Math.round(hw * 0.2) + Math.round(hash2d(seed, 72) * hw * 0.4);
    rect(ctx, cx0, iy, Math.max(2, Math.round(hw * 0.4)), 1, pal.stoneMid);
  }
  px(ctx, ix + Math.round((hash2d(seed, 73) - 0.5) * hw), iy, pal.stoneDark);
}

/**
 * Organic meandering warm ochre dirt road with mossy ragged grass edges,
 * trodden sunlit center, tiny pebbles & irregular weathered stepping flagstones.
 */
export function drawIsoOchrePath(
  ctx: CanvasRenderingContext2D,
  points: readonly IsoPoint[],
  halfWidth: number,
  pal: IsoPalette,
  seed = 1,
  withFlagstones = true
): void {
  if (points.length < 2) return;

  const samplePolyline = (stepPx: number): IsoPoint[] => {
    const out: IsoPoint[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.ceil(d / stepPx));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    out.push(points[points.length - 1]);
    return out;
  };

  const samples = samplePolyline(5);

  // Pass 1: Dark mossy verge & earth border
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const wob = (hash2d(i + seed * 17, 1) - 0.5) * 6;
    fillIsoEllipse(ctx, p.x, p.y, halfWidth + 4 + wob, (halfWidth + 4 + wob) * 0.68, pal.grassDeep);
  }
  // Pass 2: Shaded outer ochre soil
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const wob = (hash2d(i + seed * 17, 2) - 0.5) * 5;
    fillIsoEllipse(ctx, p.x, p.y, halfWidth + wob, (halfWidth + wob) * 0.66, pal.ochreDark);
  }
  // Pass 3: Main warm ochre dirt road
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const wob = (hash2d(i + seed * 17, 3) - 0.5) * 4;
    fillIsoEllipse(ctx, p.x, p.y - 1, Math.max(6, halfWidth - 3 + wob), Math.max(4, (halfWidth - 3 + wob) * 0.64), pal.ochreBase);
  }
  // Pass 4: Sunlit trodden warm center ribbon
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    fillIsoEllipse(ctx, p.x, p.y - 1, Math.max(4, halfWidth * 0.58), Math.max(3, halfWidth * 0.36), pal.ochreHi);
  }

  // Pass 5: Scattered gravel flecks & tiny mossy grass edges biting into the dirt
  for (let i = 0; i < samples.length; i += 2) {
    const p = samples[i];
    const ox = (hash2d(i + seed, 11) - 0.5) * halfWidth * 1.4;
    const oy = (hash2d(i + seed, 12) - 0.5) * halfWidth * 0.8;
    rect(ctx, p.x + ox, p.y + oy, 2, 1, i % 4 === 0 ? pal.stoneMid : pal.ochreDark);
    if (i % 6 === 0) {
      const edgeSide = i % 12 === 0 ? 1 : -1;
      rect(ctx, p.x + edgeSide * (halfWidth - 2), p.y + edgeSide * 3, 2, 2, pal.grassMid);
      px(ctx, p.x + edgeSide * (halfWidth - 1), p.y + edgeSide * 2, pal.grassHi);
    }
  }

  // Pass 6: Organic irregular weathered stepping flagstones along the path!
  if (withFlagstones) {
    const stoneSamples = samplePolyline(24);
    for (let i = 1; i < stoneSamples.length - 1; i++) {
      const p = stoneSamples[i];
      const jitX = (hash2d(i + seed * 7, 31) - 0.5) * Math.min(12, halfWidth * 0.45);
      const jitY = (hash2d(i + seed * 7, 32) - 0.5) * Math.min(8, halfWidth * 0.3);
      const sw = 12 + Math.round(hash2d(i + seed * 7, 33) * 10);
      const sh = 7 + Math.round(hash2d(i + seed * 7, 34) * 5);
      drawIsoSteppingStone(ctx, p.x + jitX, p.y + jitY, sw, sh, pal, seed * 100 + i);
      // Companion smaller offset flagstone on wider paths
      if (halfWidth >= 22 && i % 2 === 0) {
        const s2x = p.x - jitX * 0.9 + (i % 4 === 0 ? 11 : -11);
        const s2y = p.y - jitY * 0.8 + (i % 4 === 0 ? -5 : 6);
        drawIsoSteppingStone(ctx, s2x, s2y, 9 + (i % 4), 6 + (i % 3), pal, seed * 200 + i);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Stepped Dry-Stone River Embankments, Cliff Walls, Jade Creek & Waterfall
// ---------------------------------------------------------------------------

/**
 * Staggered, faceted mossy volcanic/granite dry-stone embankment along any line segment.
 */
export function drawIsoDryStoneEmbankment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rows: number,
  seed: number,
  season: TownSeason = 'autumn',
  skyMode: SceneSkyMode = 'day',
  wetBottom = true
): void {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const cols = ['#6b6560', '#78716c', '#8a817c', '#57534e', '#64686d'];
  for (let r = 0; r < rows; r++) {
    const step = 18 + (r % 2) * 3;
    const count = Math.max(1, Math.ceil(dist / step));
    for (let i = 0; i <= count; i++) {
      const t = count === 0 ? 0 : i / count;
      const bx = x1 + (x2 - x1) * t + (r % 2 === 1 ? 7 : 0) - 10;
      const by = y1 + (y2 - y1) * t + r * 11 - 8;
      const bw = 18 + Math.round(hash2d(seed + i * 3 + r * 19, 1) * 10);
      const bh = 13 + Math.round(hash2d(seed + i * 3 + r * 19, 2) * 6);
      const col = cols[(i + r + seed) % cols.length];
      const mossy = r === 0 && hash2d(seed + i, 5) > 0.35;
      const isWet = wetBottom && r === rows - 1;
      drawGraniteBoulder(ctx, bx, by, bw, bh, col, mossy, isWet, seed * 50 + r * 17 + i, season, skyMode);
    }
  }
}

/**
 * Static jade-turquoise creek bed painted onto the cached ground layer (deep bank shadows + layered water + foam rim).
 */
export function drawIsoJadeCreekStatic(
  ctx: CanvasRenderingContext2D,
  points: readonly IsoPoint[],
  halfWidth: number,
  pal: IsoPalette,
  seed = 1
): void {
  if (points.length < 2) return;
  const samples: IsoPoint[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(d / 5));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      samples.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  samples.push(points[points.length - 1]);

  // 1. Dark wet shoreline undercut
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    fillIsoEllipse(ctx, p.x, p.y, halfWidth + 4, (halfWidth + 4) * 0.66, '#09323e');
  }
  // 2. Deep teal water edge
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    fillIsoEllipse(ctx, p.x, p.y, halfWidth, halfWidth * 0.64, pal.waterDeep);
  }
  // 3. Bright turquoise-jade main channel
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const wob = Math.sin(i * 0.35 + seed) * 2;
    fillIsoEllipse(ctx, p.x, p.y + 1, Math.max(6, halfWidth - 7 + wob), Math.max(4, (halfWidth - 7 + wob) * 0.6), pal.waterMid);
  }
  // 4. Shimmering sunlit aqua core
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    fillIsoEllipse(ctx, p.x, p.y + 1, Math.max(4, halfWidth * 0.56), Math.max(3, halfWidth * 0.34), pal.waterHi);
  }
  // 5. Crisp white-aqua shoreline foam pixels hugging the upper bank
  for (let i = 0; i < samples.length; i += 3) {
    const p = samples[i];
    rect(ctx, p.x - halfWidth * 0.4, p.y - halfWidth * 0.52, 6, 1, pal.waterFoam);
    rect(ctx, p.x + halfWidth * 0.25, p.y + halfWidth * 0.44, 5, 1, pal.waterFoam);
  }
}

/**
 * Animated sparkling current streaks, drifting lotus pads & koi fish over a jade creek.
 */
export function drawIsoJadeCreekAnimated(
  ctx: CanvasRenderingContext2D,
  points: readonly IsoPoint[],
  halfWidth: number,
  pal: IsoPalette,
  timeMs: number,
  seed = 1
): void {
  if (points.length < 2) return;
  const t = timeMs * 0.001;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const streaks = Math.max(2, Math.floor(d / 34));
    for (let s = 0; s < streaks; s++) {
      const prog = ((t * 0.22 + s / streaks + hash2d(i * 11 + s, seed)) % 1);
      const sx = a.x + (b.x - a.x) * prog + (hash2d(s, i + 7) - 0.5) * halfWidth * 0.85;
      const sy = a.y + (b.y - a.y) * prog + (hash2d(s, i + 17) - 0.5) * halfWidth * 0.45;
      const len = 6 + (s % 3) * 4;
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 3 + s + i);
      rect(ctx, sx, sy, len, 1, pal.waterFoam);
      if (s % 2 === 0) {
        rect(ctx, sx + 2, sy + 2, Math.max(3, len - 3), 1, '#99f6e4');
      }
      ctx.restore();
    }
  }
}

/**
 * Floating green lily pads & blooming pink/cream lotus flowers.
 */
export function drawIsoLotusCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  timeMs: number,
  seed: number,
  withFlower = true
): void {
  const bob = Math.round(Math.sin(timeMs * 0.0024 + seed * 1.9) * 1);
  const ix = Math.round(cx);
  const iy = Math.round(cy + bob);
  // Subtle dark water shadow beneath pad
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillIsoEllipse(ctx, ix + 1, iy + 2, 10, 6, '#082f49');
  ctx.restore();
  // Main notched lily pad
  fillIsoEllipse(ctx, ix, iy, 9, 5, '#14532d');
  fillIsoEllipse(ctx, ix, iy - 1, 8, 4, '#228b22');
  fillIsoEllipse(ctx, ix - 2, iy - 2, 4, 2, '#4ade80');
  // V-notch wedge
  rect(ctx, ix + 3, iy - 1, 5, 2, '#168796');

  // Smaller companion pad
  const p2x = ix + (seed % 2 === 0 ? 11 : -11);
  const p2y = iy + 3;
  fillIsoEllipse(ctx, p2x, p2y, 6, 3, '#14532d');
  fillIsoEllipse(ctx, p2x, p2y - 1, 5, 2, '#2e9e44');
  px(ctx, p2x - 1, p2y - 1, '#86efac');

  if (withFlower) {
    // Layered blooming pink lotus
    rect(ctx, ix - 4, iy - 5, 8, 3, '#f472b6');
    rect(ctx, ix - 3, iy - 7, 6, 3, '#f9a8d4');
    rect(ctx, ix - 2, iy - 8, 4, 2, '#fce7f3');
    rect(ctx, ix - 1, iy - 6, 2, 2, '#fde047'); // golden stamen
    px(ctx, ix, iy - 8, '#ffffff');
  }
}

/**
 * Dramatic plunging cliff waterfall with protruding wet rocks & boiling white foam basin.
 */
export function drawIsoWaterfallCascade(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: IsoPalette,
  timeMs: number,
  season: TownSeason = 'autumn',
  skyMode: SceneSkyMode = 'day'
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  const t = timeMs * 0.001;

  // Flanking craggy cliff rock buttresses
  drawGraniteBoulder(ctx, ix - 24, iy - 6, 32, 30, '#64686d', true, false, 811, season, skyMode);
  drawGraniteBoulder(ctx, ix - 20, iy + Math.round(ih * 0.32), 28, 34, '#57534e', false, true, 812, season, skyMode);
  drawGraniteBoulder(ctx, ix + iw - 8, iy - 4, 34, 32, '#6b6560', true, false, 813, season, skyMode);
  drawGraniteBoulder(ctx, ix + iw - 10, iy + Math.round(ih * 0.36), 30, 36, '#57534e', false, true, 814, season, skyMode);

  // Waterfall curtain base (layered aqua-turquoise-white streams)
  rect(ctx, ix, iy, iw, ih, '#0e7490');
  rect(ctx, ix + 3, iy, iw - 6, ih, '#22d3ee');
  rect(ctx, ix + 7, iy, iw - 14, ih, '#99f6e4');

  // Crest frothy lip at top
  for (let cx0 = ix + 2; cx0 < ix + iw - 4; cx0 += 8) {
    const lipH = 4 + Math.round(Math.sin(t * 6 + cx0) * 1.5);
    rect(ctx, cx0, iy - 1, 6, lipH, '#ffffff');
  }

  // Animated falling white water ribbons & vertical streaks
  const fallOff = Math.floor(timeMs / 48) % 18;
  for (let col = ix + 4; col < ix + iw - 4; col += 7) {
    const colPhase = (col * 13) % 18;
    const isBright = col % 14 < 7;
    for (let sy = iy + ((fallOff + colPhase) % 18); sy < iy + ih - 4; sy += 18) {
      const segH = Math.min(11, iy + ih - sy);
      rect(ctx, col, sy, isBright ? 3 : 2, segH, isBright ? '#ffffff' : '#e0f2fe');
    }
  }

  // Two protruding wet mossy cliff rocks splitting the cascade (just like the reference image!)
  drawGraniteBoulder(ctx, ix + Math.round(iw * 0.16), iy + Math.round(ih * 0.24), 22, 18, '#57534e', true, true, 821, season, skyMode);
  drawGraniteBoulder(ctx, ix + Math.round(iw * 0.44), iy + Math.round(ih * 0.48), 26, 20, '#6b6560', false, true, 822, season, skyMode);
  // White splash crest over the splitting rocks
  rect(ctx, ix + Math.round(iw * 0.17), iy + Math.round(ih * 0.23), 18, 3, '#ffffff');
  rect(ctx, ix + Math.round(iw * 0.46), iy + Math.round(ih * 0.47), 20, 3, '#ffffff');

  // Boiling white foam plunge pool & mist puffs at bottom
  const poolY = iy + ih;
  fillIsoEllipse(ctx, ix + iw * 0.5, poolY + 2, iw * 0.64, 14, pal.waterHi);
  fillIsoEllipse(ctx, ix + iw * 0.5, poolY, iw * 0.54, 10, '#ccfbf1');
  for (let p = 0; p < 7; p++) {
    const pulse = Math.sin(t * 5.2 + p * 1.1);
    const fx = ix + 8 + ((iw - 16) * p) / 6 + Math.round(pulse * 2);
    const fy = poolY - 2 + Math.round(Math.cos(t * 4 + p) * 2);
    fillIsoEllipse(ctx, fx, fy, 9 + Math.round(pulse * 2), 5 + Math.round(pulse), '#ffffff');
  }
  // Rising airborne spray droplets
  for (let d = 0; d < 10; d++) {
    const dp = (t * 1.4 + d * 0.1) % 1;
    const dx = ix + 6 + hash2d(d, 901) * (iw - 12);
    const dy = poolY - Math.sin(dp * Math.PI) * 22;
    ctx.save();
    ctx.globalAlpha = Math.sin(dp * Math.PI) * 0.85;
    rect(ctx, dx, dy, 2, 2, '#ffffff');
    ctx.restore();
  }
}

/**
 * Tiny mossy islet inside the waterfall pool featuring a pierced Taihu scholar's rock & mini lantern.
 */
export function drawIsoWaterfallIslet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pal: IsoPalette,
  skyMode: SceneSkyMode,
  timeMs: number,
  season: TownSeason = 'autumn'
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);

  // White water foam ring lapping around islet
  fillIsoEllipse(ctx, ix, iy + 5, 36, 17, pal.waterFoam);
  fillIsoEllipse(ctx, ix, iy + 3, 33, 15, '#1e293b');
  // Sculpted wet base stones
  drawGraniteBoulder(ctx, ix - 30, iy - 2, 24, 16, '#57534e', false, true, 841, season, skyMode);
  drawGraniteBoulder(ctx, ix + 6, iy - 1, 24, 16, '#64686d', false, true, 842, season, skyMode);
  drawGraniteBoulder(ctx, ix - 12, iy + 4, 26, 15, '#6b6560', false, true, 843, season, skyMode);
  // Lush emerald moss mound cap
  fillIsoEllipse(ctx, ix, iy - 1, 27, 11, pal.grassDeep);
  fillIsoEllipse(ctx, ix, iy - 2, 24, 9, pal.grassMid);
  fillIsoEllipse(ctx, ix - 3, iy - 4, 16, 6, pal.grassHi);
  // Pierced Taihu scholar's rock in center
  drawGraniteBoulder(ctx, ix - 12, iy - 26, 22, 24, '#78716c', true, false, 845, season, skyMode);
  // Iconic hollow Taihu rock hole
  fillIsoEllipse(ctx, ix - 1, iy - 15, 3, 3, '#1c1917');
  px(ctx, ix - 2, iy - 16, '#94a3b8');
  // Miniature stone lantern beside the rock
  drawIsoStoneToro(ctx, ix + 15, iy - 1, skyMode, timeMs, 0.72);
  // Dainty orange-gold wildflowers on islet
  drawIsoWildflowerClump(ctx, ix - 17, iy - 4, '#f97316', '#fde047', 846);
}

// ---------------------------------------------------------------------------
// 3. 2.5D Diagonal Carved Stone & Vermilion-Railing Arch Bridge (Split Layers!)
// ---------------------------------------------------------------------------

export interface IsoBridgeSpec {
  /** Center of bridge deck */
  readonly cx: number;
  readonly cy: number;
  /** Half-length along walking axis (NW -> SE) */
  readonly halfLen: number;
  /** Half-width perpendicular to walking axis */
  readonly halfWid: number;
  /** Normalized walking direction vector (default NW->SE: dx=0.86, dy=0.51) */
  readonly dirX?: number;
  readonly dirY?: number;
}

function getBridgeBasis(spec: IsoBridgeSpec) {
  const rawDx = spec.dirX ?? 0.87;
  const rawDy = spec.dirY ?? 0.49;
  const len = Math.hypot(rawDx, rawDy) || 1;
  const ux = rawDx / len;
  const uy = rawDy / len;
  // Perpendicular pointing SW (front-left) vs NE (back-right)
  const vx = -uy;
  const vy = ux;
  return { ux, uy, vx, vy };
}

function bridgeDeckPoint(
  spec: IsoBridgeSpec,
  u: number, // -1..1 along length
  v: number // -1..1 across width (-1 = back/NE rail, +1 = front/SW rail)
): { x: number; y: number; archLift: number } {
  const { ux, uy, vx, vy } = getBridgeBasis(spec);
  const archLift = Math.round((1 - u * u) * 14);
  const x = spec.cx + ux * (u * spec.halfLen) + vx * (v * spec.halfWid);
  const y = spec.cy + uy * (u * spec.halfLen) + vy * (v * spec.halfWid) - archLift;
  return { x, y, archLift };
}

function drawBridgeRailingSegment(
  ctx: CanvasRenderingContext2D,
  spec: IsoBridgeSpec,
  sideV: -1 | 1,
  skyMode: SceneSkyMode,
  timeMs: number
): void {
  // Dense length-adaptive sampling so the carved balustrade is 100% continuous at any bridge length!
  const steps = Math.max(52, Math.ceil(spec.halfLen * 1.4));
  const railH = 19;
  const dim = skyMode === 'night' ? -0.26 : 0;
  const railDeep = shadeHex('#421410', dim);
  const railCol = shadeHex('#6b221b', dim);
  const railMid = shadeHex('#963126', dim);
  const railHi = shadeHex('#c24838', dim);
  const stoneTrim = shadeHex('#e8dec9', dim);
  const stoneMid = shadeHex('#cfc2aa', dim);
  const stoneSh = shadeHex('#9b8d78', dim);

  // Pass 1: Continuous solid carved stone curb beam along bridge edge
  for (let i = 0; i <= steps; i++) {
    const u = -1 + (2 * i) / steps;
    const p = bridgeDeckPoint(spec, u, sideV);
    rect(ctx, p.x - 3, p.y - 3, 6, 7, '#291e17');
    rect(ctx, p.x - 2, p.y - 2, 4, 3, stoneTrim);
    rect(ctx, p.x - 2, p.y + 1, 4, 2, stoneSh);
  }

  // Pass 2: Continuous carved vermilion fretwork balustrade panel (sculpted timber + lattice cutouts)
  for (let i = 0; i <= steps; i++) {
    const u = -1 + (2 * i) / steps;
    const p = bridgeDeckPoint(spec, u, sideV);
    // Lower vermilion timber rail & upper vermilion timber rail (100% continuous!)
    rect(ctx, p.x - 2, p.y - 7, 5, 4, railDeep);
    rect(ctx, p.x - 2, p.y - 6, 4, 2, railMid);
    rect(ctx, p.x - 2, p.y - railH + 3, 5, 4, railDeep);
    rect(ctx, p.x - 2, p.y - railH + 4, 4, 2, railHi);

    // Rhythmic vertical carved balusters & geometric lattice fretwork
    const phase = i % 7;
    if (phase === 0 || phase === 1) {
      // Sculpted vertical vermilion post
      rect(ctx, p.x - 2, p.y - railH + 3, 4, railH - 6, railDeep);
      rect(ctx, p.x - 1, p.y - railH + 4, 2, railH - 8, railCol);
      px(ctx, p.x - 1, p.y - railH + 5, railHi);
    } else if (phase === 3 || phase === 4) {
      // Carved middle horizontal fretwork & diamond motif
      rect(ctx, p.x - 2, p.y - 12, 4, 4, railDeep);
      rect(ctx, p.x - 1, p.y - 11, 2, 2, railHi);
    } else {
      // Narrow vertical lattice strut
      rect(ctx, p.x - 1, p.y - 13, 3, 6, railCol);
    }

    // Continuous top beveled sandstone coping handrail
    rect(ctx, p.x - 3, p.y - railH - 1, 6, 5, '#291e17');
    rect(ctx, p.x - 2, p.y - railH, 4, 2, stoneTrim);
    rect(ctx, p.x - 2, p.y - railH + 2, 4, 1, stoneMid);
  }

  // Pass 3: 4 Carved stone balustrade newel posts (two glowing pagoda-cap lantern posts at ends + 2 mid posts)
  const postUs = [-0.98, -0.34, 0.34, 0.98];
  for (let pi = 0; pi < postUs.length; pi++) {
    const p = bridgeDeckPoint(spec, postUs[pi], sideV);
    const isEnd = pi === 0 || pi === postUs.length - 1;
    const ph = isEnd ? 24 : 21;
    // Stone pillar body
    drawIsoOutlineBox(ctx, p.x - 4, p.y - ph, 8, ph + 3, stoneMid, '#291e17');
    rect(ctx, p.x - 3, p.y - ph + 1, 3, ph, stoneTrim);
    rect(ctx, p.x + 1, p.y - ph + 1, 2, ph, stoneSh);
    if (isEnd) {
      // Warm glowing stone lantern cap atop each end pillar!
      const ly = p.y - ph - 8;
      drawIsoOutlineBox(ctx, p.x - 4, ly, 8, 8, '#fde68a', '#291e17');
      const flick = Math.sin(timeMs * 0.005 + pi * 1.7 + sideV) > -0.3;
      rect(ctx, p.x - 2, ly + 2, 4, 4, flick ? '#fef9c3' : '#fbbf24');
      // Pagoda cap roof
      rect(ctx, p.x - 6, ly - 2, 12, 3, '#3b332b');
      rect(ctx, p.x - 4, ly - 4, 8, 2, '#6b5e51');
      rect(ctx, p.x - 1, ly - 6, 2, 2, '#a89a84');
      if (skyMode !== 'day') {
        ctx.save();
        ctx.globalAlpha = skyMode === 'night' ? 0.24 : 0.14;
        fillIsoEllipse(ctx, p.x, ly + 4, 16, 12, '#fde047');
        ctx.restore();
      }
    } else {
      // Carved lotus stone finial cap
      rect(ctx, p.x - 5, p.y - ph - 2, 10, 3, '#3b332b');
      rect(ctx, p.x - 3, p.y - ph - 4, 6, 2, stoneTrim);
    }
  }
}

/**
 * Draws the UNDER-ACTOR half of the 2.5D diagonal stone arch bridge:
 * 100% solid stone arch side facade + dark water arch shadow + solid paved sandstone deck + back (NE) railing.
 */
export function drawIsoArchBridgeBack(
  ctx: CanvasRenderingContext2D,
  spec: IsoBridgeSpec,
  skyMode: SceneSkyMode,
  timeMs: number
): void {
  const dim = skyMode === 'night' ? -0.26 : 0;
  const wallDark = shadeHex('#8f826d', dim);
  const wallMid = shadeHex('#b8aa93', dim);
  const wallLight = shadeHex('#cfc2aa', dim);
  const wallRing = shadeHex('#ebe1cc', dim);
  const deckBase = shadeHex('#dfd3bc', dim);
  const deckHi = shadeHex('#ebe1cc', dim);
  const deckMid = shadeHex('#d3c4aa', dim);
  const deckSeam = shadeHex('#9c8e78', dim);

  // 1. 100% Solid Stone Arch Side Wall & Dark Arched Vault Shadow over the jade stream (front/SW side)
  // Pass 1A: Dark arch shadow & outer dark-stone silhouette so column borders NEVER overwrite sandstone masonry!
  const archSteps = Math.max(64, Math.ceil(spec.halfLen * 2.2));
  for (let i = 0; i <= archSteps; i++) {
    const u = -1 + (2 * i) / archSteps;
    const pf = bridgeDeckPoint(spec, u, 1.03);
    const baseLift = Math.round((1 - u * u) * 14);
    const archCurve = Math.abs(u) < 0.62 ? Math.round(Math.cos((u / 0.62) * Math.PI * 0.5) * 20) : 0;
    const wallTop = Math.round(pf.y);
    const wallBot = Math.round(pf.y + 25 + baseLift * 0.25 - archCurve);
    const h = Math.max(5, wallBot - wallTop);

    // Dark arch opening shadow beneath vault
    if (archCurve > 3) {
      ctx.save();
      ctx.globalAlpha = 0.52;
      rect(ctx, pf.x - 2, wallBot, 5, archCurve + 3, '#062630');
      ctx.restore();
    }
    rect(ctx, pf.x - 2, wallTop, 5, h + 1, '#2c241d');
  }
  // Pass 1B: Sunlit warm sandstone ashlar masonry wall, mortar courses & bright voussoir arch ring!
  for (let i = 0; i <= archSteps; i++) {
    const u = -1 + (2 * i) / archSteps;
    const pf = bridgeDeckPoint(spec, u, 1.03);
    const baseLift = Math.round((1 - u * u) * 14);
    const archCurve = Math.abs(u) < 0.62 ? Math.round(Math.cos((u / 0.62) * Math.PI * 0.5) * 20) : 0;
    const wallTop = Math.round(pf.y);
    const wallBot = Math.round(pf.y + 25 + baseLift * 0.25 - archCurve);
    const h = Math.max(5, wallBot - wallTop);

    const blockIdx = Math.floor(i / 10);
    const colTone = blockIdx % 3 === 0 ? wallMid : blockIdx % 3 === 1 ? wallLight : shadeHex(wallLight, -0.05);
    rect(ctx, pf.x - 1, wallTop + 1, 3, Math.max(2, h - 2), colTone);
    // Upper cornice highlight beneath bridge curb
    rect(ctx, pf.x - 1, wallTop + 1, 3, 2, wallRing);
    // Horizontal ashlar masonry course lines
    if (h > 11) {
      rect(ctx, pf.x - 1, wallTop + 7, 3, 1, wallDark);
    }
    if (h > 19) {
      rect(ctx, pf.x - 1, wallTop + 14, 3, 1, wallDark);
    }
    // Periodic vertical stone mortar joints
    if (i % 10 === 0 && h > 7) {
      rect(ctx, pf.x, wallTop + 2, 1, h - 5, wallDark);
    }
    // Sculpted pale sandstone arch voussoir ring along the bottom arch rim
    rect(ctx, pf.x - 1, wallBot - 3, 3, 2, wallRing);
    rect(ctx, pf.x - 1, wallBot - 1, 3, 1, '#2c241d');
  }

  // 2. Mathematically 100% Solid Sandstone Deck Base Polygon (ZERO water pixel can EVER bleed through!)
  const polySteps = Math.max(36, Math.ceil(spec.halfLen * 0.8));
  ctx.save();
  ctx.fillStyle = '#2c241d';
  ctx.beginPath();
  for (let i = 0; i <= polySteps; i++) {
    const u = -1 + (2 * i) / polySteps;
    const p = bridgeDeckPoint(spec, u, -1.03);
    if (i === 0) ctx.moveTo(Math.round(p.x), Math.round(p.y));
    else ctx.lineTo(Math.round(p.x), Math.round(p.y));
  }
  for (let i = polySteps; i >= 0; i--) {
    const u = -1 + (2 * i) / polySteps;
    const p = bridgeDeckPoint(spec, u, 1.03);
    ctx.lineTo(Math.round(p.x), Math.round(p.y));
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = deckBase;
  ctx.beginPath();
  for (let i = 0; i <= polySteps; i++) {
    const u = -1 + (2 * i) / polySteps;
    const p = bridgeDeckPoint(spec, u, -0.98);
    if (i === 0) ctx.moveTo(Math.round(p.x), Math.round(p.y));
    else ctx.lineTo(Math.round(p.x), Math.round(p.y));
  }
  for (let i = polySteps; i >= 0; i--) {
    const u = -1 + (2 * i) / polySteps;
    const p = bridgeDeckPoint(spec, u, 0.98);
    ctx.lineTo(Math.round(p.x), Math.round(p.y));
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3. Textured Handcrafted Sandstone Paver Grid & Mortar Seams over the solid deck
  const slabUCount = Math.max(12, Math.round((spec.halfLen * 2) / 14));
  const slabVCount = Math.max(4, Math.round((spec.halfWid * 2) / 13));
  // Subtle flagstone tone variations
  for (let su = 0; su < slabUCount; su++) {
    const uMid = -0.96 + ((su + 0.5) * 1.92) / slabUCount;
    for (let sv = 0; sv < slabVCount; sv++) {
      const vMid = -0.88 + ((sv + 0.5) * 1.76) / slabVCount;
      const p = bridgeDeckPoint(spec, uMid, vMid);
      const tone = (su + sv) % 3 === 0 ? deckHi : (su + sv) % 2 === 0 ? deckBase : deckMid;
      rect(ctx, p.x - 4, p.y - 3, 9, 6, tone);
      if ((su * 3 + sv) % 4 === 0) {
        px(ctx, p.x - 2, p.y - 1, deckHi);
      }
    }
  }
  // Crisp transverse & staggered longitudinal stone mortar lines
  for (let su = 1; su < slabUCount; su++) {
    const u = -0.96 + (su * 1.92) / slabUCount;
    const pA = bridgeDeckPoint(spec, u, -0.94);
    const pB = bridgeDeckPoint(spec, u, 0.94);
    drawIsoPixelLine(ctx, pA.x, pA.y, pB.x, pB.y, 1, deckSeam);
  }
  for (let su = 0; su < slabUCount; su++) {
    const u0 = -0.96 + (su * 1.92) / slabUCount;
    const u1 = -0.96 + ((su + 1) * 1.92) / slabUCount;
    const stagger = (su % 2) * 0.28;
    for (let sv = 1; sv < slabVCount; sv++) {
      const v = Math.max(-0.88, Math.min(0.88, -0.92 + (sv * 1.84) / slabVCount + (stagger - 0.14)));
      const pA = bridgeDeckPoint(spec, u0, v);
      const pB = bridgeDeckPoint(spec, u1, v);
      drawIsoPixelLine(ctx, pA.x, pA.y, pB.x, pB.y, 1, deckSeam);
    }
  }

  // Scattered crimson autumn maple leaves resting on the sunlit sandstone deck
  for (let l = 0; l < 8; l++) {
    const lu = -0.78 + hash2d(l, 611) * 1.56;
    const lv = -0.68 + hash2d(l, 612) * 1.36;
    const lp = bridgeDeckPoint(spec, lu, lv);
    rect(ctx, lp.x, lp.y, 3, 2, l % 3 === 0 ? '#f97316' : '#dc2626');
    px(ctx, lp.x + 1, lp.y, '#fde047');
  }

  // 4. Back (NE, sideV = -1) balustrade railing sits BEHIND characters on the bridge
  drawBridgeRailingSegment(ctx, spec, -1, skyMode, timeMs);
}

/**
 * Draws the OVER-ACTOR half of the 2.5D diagonal stone arch bridge:
 * front (SW, sideV = +1) balustrade railing & end lantern pillars for authentic 2.5D depth occlusion!
 */
export function drawIsoArchBridgeFront(
  ctx: CanvasRenderingContext2D,
  spec: IsoBridgeSpec,
  skyMode: SceneSkyMode,
  timeMs: number
): void {
  drawBridgeRailingSegment(ctx, spec, 1, skyMode, timeMs);
}

// ---------------------------------------------------------------------------
// 4. Hero 2.5D Oblique Botanical Trees & Bamboo Groves
// ---------------------------------------------------------------------------

const TREE_PALETTES: Record<
  IsoTreeSpecies,
  { deep: string; dark: string; mid: string; hi: string; spec: string; bark: string; barkHi: string }
> = {
  crimson_maple: {
    deep: '#4a080d',
    dark: '#881118',
    mid: '#d6241f',
    hi: '#f25c19',
    spec: '#fbbf24',
    bark: '#42291c',
    barkHi: '#6e4731',
  },
  golden_ginkgo: {
    deep: '#61340a',
    dark: '#a1530b',
    mid: '#d98a11',
    hi: '#f5be18',
    spec: '#fef08a',
    bark: '#4d3726',
    barkHi: '#7a593f',
  },
  jade_pine: {
    deep: '#0a2b1e',
    dark: '#144a34',
    mid: '#20724f',
    hi: '#379c6a',
    spec: '#7ee0a8',
    bark: '#4c2c1c',
    barkHi: '#7d4d32',
  },
  sakura_blossom: {
    deep: '#78264c',
    dark: '#be4679',
    mid: '#f472b6',
    hi: '#fbcfe8',
    spec: '#fff1f2',
    bark: '#472a23',
    barkHi: '#73483c',
  },
  emerald_oak: {
    deep: '#143314',
    dark: '#25571e',
    mid: '#3e8028',
    hi: '#64ab37',
    spec: '#a6d959',
    bark: '#452b1b',
    barkHi: '#704930',
  },
};

function drawSerratedLeafCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  pal: { deep: string; dark: string; mid: string; hi: string; spec: string },
  seed: number
): void {
  const irx = Math.max(4, Math.round(rx));
  const iry = Math.max(3, Math.round(ry));
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  // Outer dark botanical outline & serrated leaf edge
  for (let dy = -iry - 1; dy <= iry + 1; dy++) {
    const ny = dy / (iry + 1);
    const baseHw = Math.sqrt(Math.max(0, 1 - ny * ny)) * (irx + 1);
    const notch = Math.round((hash2d(seed + dy * 7, 13) - 0.5) * 3.5);
    const hw = Math.max(1, Math.round(baseHw + notch));
    rect(ctx, icx - hw, icy + dy, hw * 2, 1, '#1a120d');
  }
  // Deep shaded canopy base
  for (let dy = -iry; dy <= iry; dy++) {
    const ny = dy / iry;
    const baseHw = Math.sqrt(Math.max(0, 1 - ny * ny)) * irx;
    const notch = Math.round((hash2d(seed + dy * 7, 13) - 0.5) * 3);
    const hw = Math.max(1, Math.round(baseHw + notch));
    rect(ctx, icx - hw, icy + dy, hw * 2, 1, dy > iry * 0.25 ? pal.deep : pal.dark);
  }
  // Midtone leaf puffs (offset slightly up-left toward sun)
  const subPuffs = 5;
  for (let p = 0; p < subPuffs; p++) {
    const ang = (p / subPuffs) * Math.PI * 2 + seed * 0.7;
    const ox = Math.round(Math.cos(ang) * irx * 0.42 - 1);
    const oy = Math.round(Math.sin(ang) * iry * 0.36 - iry * 0.16);
    const prx = Math.max(3, Math.round(irx * (0.42 + hash2d(seed + p, 21) * 0.18)));
    const pry = Math.max(2, Math.round(iry * (0.42 + hash2d(seed + p, 22) * 0.18)));
    fillIsoEllipse(ctx, icx + ox, icy + oy, prx, pry, pal.mid);
    // Sunlit top-left leaf crown
    if (oy <= 1) {
      fillIsoEllipse(
        ctx,
        icx + ox - 1,
        icy + oy - 2,
        Math.max(2, Math.round(prx * 0.65)),
        Math.max(1, Math.round(pry * 0.58)),
        pal.hi
      );
    }
  }
  // Crisp sunlit leaf-tip pixel speckles & dark interior crevices
  const flecks = Math.max(8, Math.round((irx * iry) / 14));
  for (let k = 0; k < flecks; k++) {
    const fx = icx + Math.round((hash2d(seed + k, 41) - 0.52) * irx * 1.45);
    const fy = icy + Math.round((hash2d(seed + k, 42) - 0.56) * iry * 1.4);
    const col =
      fy < icy - iry * 0.15
        ? k % 3 === 0
          ? pal.spec
          : pal.hi
        : fy > icy + iry * 0.2
        ? pal.deep
        : k % 2 === 0
        ? pal.dark
        : pal.mid;
    rect(ctx, fx, fy, 2, 1, col);
  }
}

/**
 * Museum-grade 2.5D oblique hero tree (anchored at trunk base x, y).
 * Supports crimson maple, golden ginkgo, jade mountain pine, sakura & emerald oak.
 */
export function drawIsoHeroTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  species: IsoTreeSpecies,
  scale = 1,
  seed = 1,
  skyMode: SceneSkyMode = 'day'
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const s = scale;
  const rawPal = TREE_PALETTES[species];
  const dim = skyMode === 'night' ? -0.32 : skyMode === 'sunset' ? -0.04 : 0;
  const pal = {
    deep: shadeHex(rawPal.deep, dim),
    dark: shadeHex(rawPal.dark, dim),
    mid: shadeHex(rawPal.mid, dim),
    hi: shadeHex(rawPal.hi, dim),
    spec: shadeHex(rawPal.spec, dim),
    bark: shadeHex(rawPal.bark, dim),
    barkHi: shadeHex(rawPal.barkHi, dim),
  };

  // 1. Wide dappled oblique cast shadow on ground
  drawIsoCastShadow(ctx, ix + Math.round(6 * s), iy + Math.round(3 * s), Math.round(34 * s), Math.round(16 * s), 0.3);

  // 2. Gnarled flared roots & textured bark trunk
  const trunkH = Math.round((species === 'jade_pine' ? 54 : 38) * s);
  const trunkW = Math.max(6, Math.round(11 * s));
  // Flared roots
  rect(ctx, ix - Math.round(trunkW * 0.9), iy - 3, Math.round(trunkW * 1.8), 5, '#1c120b');
  rect(ctx, ix - Math.round(trunkW * 0.78), iy - 2, Math.round(trunkW * 1.56), 3, pal.bark);
  rect(ctx, ix - Math.round(trunkW * 0.5), iy - 2, Math.round(trunkW * 0.55), 2, pal.barkHi);
  // Curved/tapered trunk shaft
  for (let row = 0; row < trunkH; row++) {
    const t = row / Math.max(1, trunkH);
    const sway = Math.round(Math.sin(t * 2.4 + seed) * 2.5 * s);
    const rw = Math.max(4, Math.round(trunkW * (1 - t * 0.28)));
    const rx0 = ix - Math.floor(rw * 0.5) + sway;
    const ry0 = iy - row - 2;
    rect(ctx, rx0 - 1, ry0, rw + 2, 1, '#1c120b');
    rect(ctx, rx0, ry0, rw, 1, pal.bark);
    rect(ctx, rx0 + 1, ry0, Math.max(2, Math.floor(rw * 0.4)), 1, pal.barkHi);
    if (row % 5 === 0) {
      px(ctx, rx0 + Math.floor(rw * 0.5), ry0, '#24150d');
    }
  }
  // Exposed dark forked boughs reaching into the canopy
  const crownY = iy - trunkH;
  drawIsoPixelLine(ctx, ix, crownY + Math.round(12 * s), ix - Math.round(18 * s), crownY - Math.round(6 * s), Math.max(2, Math.round(4 * s)), '#1c120b');
  drawIsoPixelLine(ctx, ix, crownY + Math.round(11 * s), ix - Math.round(17 * s), crownY - Math.round(6 * s), Math.max(2, Math.round(3 * s)), pal.bark);
  drawIsoPixelLine(ctx, ix, crownY + Math.round(10 * s), ix + Math.round(19 * s), crownY - Math.round(4 * s), Math.max(2, Math.round(4 * s)), '#1c120b');
  drawIsoPixelLine(ctx, ix, crownY + Math.round(9 * s), ix + Math.round(18 * s), crownY - Math.round(4 * s), Math.max(2, Math.round(3 * s)), pal.bark);

  // 3. Layered high-density serrated pixel leaf clusters
  if (species === 'jade_pine') {
    // Classic spreading oriental mountain pine tiers (like top-left of reference image!)
    const tiers: ReadonlyArray<readonly [number, number, number, number]> = [
      [-22, 6, 22, 11],
      [20, 4, 21, 10],
      [-14, -8, 24, 12],
      [16, -10, 22, 11],
      [-2, -20, 26, 13],
      [2, -30, 18, 10],
    ];
    for (let i = 0; i < tiers.length; i++) {
      const [ox, oy, rx, ry] = tiers[i];
      drawSerratedLeafCluster(
        ctx,
        ix + Math.round(ox * s),
        crownY + Math.round(oy * s),
        Math.round(rx * s),
        Math.round(ry * s),
        pal,
        seed * 31 + i
      );
    }
  } else {
    // Lush billowing maple / golden ginkgo / sakura / oak multi-cluster crown
    const clusters: ReadonlyArray<readonly [number, number, number, number]> = [
      [-20, 4, 19, 15],
      [20, 5, 19, 14],
      [0, 8, 20, 14],
      [-14, -10, 21, 16],
      [15, -9, 20, 15],
      [-2, -20, 22, 16],
      [1, -4, 18, 13],
    ];
    for (let i = 0; i < clusters.length; i++) {
      const [ox, oy, rx, ry] = clusters[i];
      drawSerratedLeafCluster(
        ctx,
        ix + Math.round(ox * s),
        crownY + Math.round(oy * s),
        Math.round(rx * s),
        Math.round(ry * s),
        pal,
        seed * 43 + i
      );
    }
  }
}

/**
 * Dense segmented jade-green bamboo grove with dark node rings & arching pixel leaf clusters.
 */
export function drawIsoBambooGrove(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  stalkCount: number,
  height: number,
  timeMs: number,
  seed: number,
  skyMode: SceneSkyMode = 'day'
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const dim = skyMode === 'night' ? -0.3 : 0;
  const stalkDark = shadeHex('#284b18', dim);
  const stalkMid = shadeHex('#4d7c23', dim);
  const stalkHi = shadeHex('#84cc16', dim);
  const leafDark = shadeHex('#1f4c1a', dim);
  const leafMid = shadeHex('#3f7d24', dim);
  const leafHi = shadeHex('#78b833', dim);

  drawIsoCastShadow(ctx, ix + 4, iy + 2, stalkCount * 5 + 8, 7, 0.25);

  for (let i = 0; i < stalkCount; i++) {
    const sx = ix + (i - (stalkCount - 1) * 0.5) * 7 + Math.round((hash2d(seed + i, 1) - 0.5) * 4);
    const sy = iy + Math.round((hash2d(seed + i, 2) - 0.5) * 6);
    const sh = Math.round(height * (0.76 + hash2d(seed + i, 3) * 0.34));
    const sway = Math.round(Math.sin(timeMs * 0.0018 + seed + i * 0.9) * 1.5);

    for (let row = 0; row < sh; row++) {
      const t = row / Math.max(1, sh);
      const cx0 = Math.round(sx + sway * t * t);
      const cy0 = sy - row;
      rect(ctx, cx0 - 1, cy0, 4, 1, '#16280d');
      rect(ctx, cx0, cy0, 2, 1, row % 11 === 0 ? stalkDark : stalkMid);
      if (row % 11 !== 0) px(ctx, cx0, cy0, stalkHi);
    }

    // Arching bamboo leaf sprays near upper two-thirds
    const topX = Math.round(sx + sway);
    const topY = sy - sh;
    for (let b = 0; b < 3; b++) {
      const by = topY + b * 10 + 2;
      const side = (i + b) % 2 === 0 ? 1 : -1;
      rect(ctx, topX + side * 2, by, 7 * side, 2, leafDark);
      rect(ctx, topX + side * 3, by - 1, 6 * side, 2, leafMid);
      rect(ctx, topX + side * 5, by - 2, 4 * side, 1, leafHi);
      rect(ctx, topX + side * 8, by + 1, 4 * side, 1, leafMid);
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Reference-Grade 2.5D Architectural & Garden Props
// ---------------------------------------------------------------------------

/**
 * Curved dark-tile eave roadside stone shrine with 3 steps & smoking bronze incense burner.
 */
export function drawIsoRoadsideShrine(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  skyMode: SceneSkyMode,
  timeMs: number
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);

  drawIsoCastShadow(ctx, ix + 4, iy + 4, 24, 12, 0.3);

  // 3-step granite entry stairs descending front-right
  for (let s = 0; s < 3; s++) {
    const sx = ix - 11 + s * 2;
    const sy = iy + 2 + s * 4;
    const sw = 22 - s * 1;
    drawIsoOutlineBox(ctx, sx, sy, sw, 5, '#b8ab96', '#261e17');
    rect(ctx, sx + 1, sy + 1, sw - 2, 2, '#e3d8c3');
  }

  // Stone shrine plinth & niche walls
  drawIsoOutlineBox(ctx, ix - 15, iy - 22, 30, 26, '#a89c88', '#241c16');
  rect(ctx, ix - 14, iy - 21, 13, 24, '#c8bca7');
  rect(ctx, ix + 2, iy - 21, 12, 24, '#8b7f6d');
  // Recessed dark sanctuary alcove with warm glowing offering candle
  drawIsoOutlineBox(ctx, ix - 8, iy - 19, 16, 18, '#291c14', '#1a120d');
  const flick = Math.sin(timeMs * 0.007) > -0.2;
  rect(ctx, ix - 4, iy - 14, 8, 10, '#78350f');
  rect(ctx, ix - 2, iy - 12, 4, 6, flick ? '#fde047' : '#f59e0b');
  px(ctx, ix, iy - 11, '#ffffff');
  if (skyMode !== 'day') {
    ctx.save();
    ctx.globalAlpha = skyMode === 'night' ? 0.28 : 0.14;
    fillIsoEllipse(ctx, ix, iy - 9, 18, 12, '#fde047');
    ctx.restore();
  }

  // Curved dark-blue-slate kawara tiled roof with upturned eaves & ridge finials
  rect(ctx, ix - 22, iy - 24, 44, 5, '#1e293b');
  rect(ctx, ix - 20, iy - 27, 40, 4, '#334155');
  rect(ctx, ix - 16, iy - 31, 32, 5, '#475569');
  rect(ctx, ix - 11, iy - 34, 22, 4, '#64748b');
  // Ribbed tile lines
  for (let rx0 = ix - 18; rx0 <= ix + 16; rx0 += 5) {
    rect(ctx, rx0, iy - 30, 2, 8, '#1e293b');
    px(ctx, rx0 + 1, iy - 29, '#94a3b8');
  }
  // Upturned eaves tips & ridge beam
  rect(ctx, ix - 23, iy - 26, 4, 3, '#475569');
  rect(ctx, ix + 19, iy - 26, 4, 3, '#475569');
  rect(ctx, ix - 12, iy - 35, 24, 2, '#cbd5e1');

  // Bronze incense burner & rising thin pixel smoke
  drawIsoOutlineBox(ctx, ix - 5, iy - 2, 10, 7, '#78502c', '#1e140c');
  rect(ctx, ix - 3, iy - 1, 6, 2, '#d97706');
  const sm = (timeMs * 0.0012) % 1;
  ctx.save();
  ctx.globalAlpha = (1 - sm) * 0.65;
  px(ctx, ix + Math.round(Math.sin(sm * 6) * 2), iy - 4 - Math.round(sm * 12), '#e2e8f0');
  ctx.restore();
}

/**
 * 2.5D angled wooden notice board under a curved dark-slate tiled roof with parchment flyers.
 */
export function drawIsoNoticeBoard(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);

  drawIsoCastShadow(ctx, ix + 5, iy + 3, 22, 9, 0.28);

  // Twin stout timber posts
  drawIsoOutlineBox(ctx, ix - 15, iy - 24, 5, 26, '#5c3a21', '#1f140c');
  drawIsoOutlineBox(ctx, ix + 10, iy - 20, 5, 26, '#5c3a21', '#1f140c');

  // Angled framed bulletin board
  for (let dx = -15; dx <= 14; dx++) {
    const skew = Math.round(dx * 0.14);
    rect(ctx, ix + dx, iy - 26 + skew, 1, 18, '#26170e');
    if (dx > -14 && dx < 13) {
      rect(ctx, ix + dx, iy - 24 + skew, 1, 14, '#9a683b');
      if (dx % 4 === 0) px(ctx, ix + dx, iy - 22 + skew, '#7a4f2b');
    }
  }
  // 3 pinned cream parchment flyers
  drawIsoOutlineBox(ctx, ix - 11, iy - 24, 7, 9, '#fef3c7', '#452b18');
  rect(ctx, ix - 9, iy - 21, 3, 1, '#92400e');
  rect(ctx, ix - 9, iy - 19, 4, 1, '#92400e');
  drawIsoOutlineBox(ctx, ix - 2, iy - 22, 6, 8, '#fde68a', '#452b18');
  rect(ctx, ix, iy - 19, 3, 1, '#92400e');
  drawIsoOutlineBox(ctx, ix + 5, iy - 21, 6, 9, '#fef9c3', '#452b18');
  rect(ctx, ix + 7, iy - 18, 2, 1, '#b45309');

  // Slanted curved dark-slate tiled roof hood
  for (let dx = -20; dx <= 20; dx++) {
    const skew = Math.round(dx * 0.14);
    rect(ctx, ix + dx, iy - 33 + skew, 1, 8, '#1e293b');
    rect(ctx, ix + dx, iy - 32 + skew, 1, 5, dx % 4 === 0 ? '#334155' : '#475569');
    px(ctx, ix + dx, iy - 32 + skew, '#94a3b8');
  }
}

/**
 * 2.5D oblique carved mahogany/cedar wooden bench with scrolled armrests & slatted backrest.
 */
export function drawIsoCarvedBench(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);

  drawIsoCastShadow(ctx, ix + 3, iy + 3, 21, 9, 0.28);

  // Legs
  drawIsoOutlineBox(ctx, ix - 15, iy - 7, 4, 10, '#3b2113', '#1c0f08');
  drawIsoOutlineBox(ctx, ix + 11, iy - 3, 4, 10, '#3b2113', '#1c0f08');
  drawIsoOutlineBox(ctx, ix - 10, iy - 12, 3, 10, '#2e180d', '#1c0f08');
  drawIsoOutlineBox(ctx, ix + 14, iy - 8, 3, 10, '#2e180d', '#1c0f08');

  // Oblique slatted backrest
  for (let dx = -15; dx <= 15; dx++) {
    const skew = Math.round(dx * 0.16);
    rect(ctx, ix + dx, iy - 20 + skew, 1, 9, '#24120a');
    rect(ctx, ix + dx, iy - 19 + skew, 1, 3, '#8f4726');
    rect(ctx, ix + dx, iy - 15 + skew, 1, 3, '#70351a');
  }
  // Oblique slatted seat
  for (let dx = -16; dx <= 16; dx++) {
    const skew = Math.round(dx * 0.16);
    rect(ctx, ix + dx, iy - 10 + skew, 1, 7, '#24120a');
    rect(ctx, ix + dx, iy - 9 + skew, 1, 3, '#b55d34');
    rect(ctx, ix + dx, iy - 6 + skew, 1, 2, '#7c3a1d');
  }
  // Curved armrests on ends
  drawIsoOutlineBox(ctx, ix - 17, iy - 15, 4, 8, '#6e3419', '#1c0f08');
  drawIsoOutlineBox(ctx, ix + 13, iy - 10, 4, 8, '#6e3419', '#1c0f08');
}

/**
 * Carved mossy granite stone tōrō garden lantern with flickering warm amber chamber.
 */
export function drawIsoStoneToro(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  skyMode: SceneSkyMode,
  timeMs: number,
  scale = 1
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const s = scale;
  const r = (v: number) => Math.max(1, Math.round(v * s));

  drawIsoCastShadow(ctx, ix + r(3), iy + r(2), r(10), r(5), 0.28);

  // Hexagonal base plinth
  drawIsoOutlineBox(ctx, ix - r(7), iy - r(4), r(14), r(6), '#8a817c', '#241e1a');
  rect(ctx, ix - r(6), iy - r(3), r(8), r(2), '#c8bfb2');
  // Carved pedestal shaft
  drawIsoOutlineBox(ctx, ix - r(3), iy - r(16), r(6), r(13), '#9c9286', '#241e1a');
  rect(ctx, ix - r(2), iy - r(15), r(2), r(11), '#cfc5b4');
  // Mid shelf
  drawIsoOutlineBox(ctx, ix - r(6), iy - r(19), r(12), r(4), '#a89f91', '#241e1a');
  // Firebox chamber with glowing warm candle
  drawIsoOutlineBox(ctx, ix - r(5), iy - r(27), r(10), r(9), '#3b332b', '#1e1915');
  const flick = Math.sin(timeMs * 0.006 + ix) > -0.35;
  rect(ctx, ix - r(3), iy - r(25), r(6), r(5), flick ? '#fef08a' : '#fbbf24');
  px(ctx, ix, iy - r(23), '#ffffff');
  // Sweeping pagoda cap + lotus orb finial
  drawIsoOutlineBox(ctx, ix - r(9), iy - r(30), r(18), r(4), '#78716c', '#241e1a');
  rect(ctx, ix - r(7), iy - r(32), r(14), r(3), '#a89f91');
  rect(ctx, ix - r(4), iy - r(34), r(8), r(2), '#d6cbb8');
  rect(ctx, ix - r(1), iy - r(36), r(2), r(2), '#e7decb');

  if (skyMode !== 'day') {
    ctx.save();
    ctx.globalAlpha = skyMode === 'night' ? 0.3 : 0.16;
    fillIsoEllipse(ctx, ix, iy - r(22), r(22), r(15), '#fde047');
    ctx.restore();
  }
}

/**
 * Timber roadside hanging lantern post (like bottom-right of reference image!).
 */
export function drawIsoHangingLampPost(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  skyMode: SceneSkyMode,
  timeMs: number
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);

  drawIsoCastShadow(ctx, ix + 4, iy + 2, 10, 5, 0.28);
  // Vertical cedar post
  drawIsoOutlineBox(ctx, ix - 3, iy - 42, 6, 44, '#6b3e21', '#1f120a');
  rect(ctx, ix - 2, iy - 41, 2, 42, '#9c5f36');
  // Cantilevered upper arm + diagonal brace
  drawIsoOutlineBox(ctx, ix - 2, iy - 40, 22, 4, '#6b3e21', '#1f120a');
  drawIsoPixelLine(ctx, ix + 2, iy - 30, ix + 11, iy - 37, 2, '#4a2a15');
  // Swaying hanging warm amber lantern
  const sway = Math.round(Math.sin(timeMs * 0.0028 + ix) * 1.4);
  const lx = ix + 16 + sway;
  const ly = iy - 32;
  rect(ctx, lx, iy - 36, 1, 5, '#1c1917');
  drawIsoOutlineBox(ctx, lx - 4, ly, 9, 11, '#f59e0b', '#261409');
  rect(ctx, lx - 2, ly + 2, 5, 7, '#fef08a');
  rect(ctx, lx - 1, ly + 4, 3, 3, '#ffffff');
  rect(ctx, lx - 3, ly - 1, 7, 2, '#29170c');
  rect(ctx, lx - 2, ly + 11, 5, 2, '#29170c');

  if (skyMode !== 'day') {
    ctx.save();
    ctx.globalAlpha = skyMode === 'night' ? 0.34 : 0.18;
    fillIsoEllipse(ctx, lx, ly + 5, 26, 18, '#fbbf24');
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 6. High-Density Micro-Ecology Accents (Wildflowers, Ferns, Fallen Leaves)
// ---------------------------------------------------------------------------

export function drawIsoWildflowerClump(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  petalCol: string,
  centerCol = '#fef08a',
  seed = 1
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  // Leafy rosette base
  rect(ctx, ix - 5, iy, 10, 3, '#1f4d1a');
  rect(ctx, ix - 4, iy - 1, 8, 2, '#3d8029');
  rect(ctx, ix - 3, iy - 2, 6, 2, '#65a838');
  // 3 tiny crisp pixel blossoms
  const offsets: ReadonlyArray<readonly [number, number]> = [
    [-3, -3],
    [2, -4],
    [0, -1],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [ox, oy] = offsets[i];
    const jitter = (seed + i) % 2 === 0 ? 0 : -1;
    rect(ctx, ix + ox - 1, iy + oy + jitter, 3, 3, petalCol);
    px(ctx, ix + ox, iy + oy + 1 + jitter, centerCol);
  }
}

export function drawIsoFernTuft(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  seed = 1,
  skyMode: SceneSkyMode = 'day'
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const dim = skyMode === 'night' ? -0.3 : 0;
  const cDark = shadeHex('#194218', dim);
  const cMid = shadeHex('#357826', dim);
  const cHi = shadeHex('#6bb338', dim);
  // Arching pixel fern fronds
  rect(ctx, ix - 6, iy - 1, 5, 2, cDark);
  rect(ctx, ix - 5, iy - 3, 4, 2, cMid);
  rect(ctx, ix - 3, iy - 5, 3, 3, cHi);
  rect(ctx, ix + 1, iy - 1, 6, 2, cDark);
  rect(ctx, ix + 1, iy - 3, 5, 2, cMid);
  rect(ctx, ix + 1, iy - 5, 3, 2, cHi);
  if (seed % 2 === 0) {
    rect(ctx, ix - 1, iy - 7, 2, 4, cHi);
  }
}

export function drawIsoFallenLeaves(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  count: number,
  radius: number,
  colors: readonly string[],
  seed: number
): void {
  for (let i = 0; i < count; i++) {
    const ang = hash2d(seed + i, 501) * Math.PI * 2;
    const dist = Math.sqrt(hash2d(seed + i, 502)) * radius;
    const lx = Math.round(cx + Math.cos(ang) * dist);
    const ly = Math.round(cy + Math.sin(ang) * dist * 0.65);
    const col = colors[i % colors.length];
    rect(ctx, lx, ly, i % 3 === 0 ? 3 : 2, i % 2 === 0 ? 2 : 1, col);
    if (i % 4 === 0) px(ctx, lx + 1, ly, '#fde047');
  }
}

// ---------------------------------------------------------------------------
// 7. Smooth Integer-Snapped 2.5D Camera Controller
// ---------------------------------------------------------------------------

export interface IsoCamera {
  x: number;
  y: number;
}

export function updateIsoCamera(
  cam: IsoCamera,
  targetX: number,
  targetY: number,
  viewW: number,
  viewH: number,
  worldW: number,
  worldH: number,
  dt: number,
  snap = false
): void {
  const maxCamX = Math.max(0, worldW - viewW);
  const maxCamY = Math.max(0, worldH - viewH);
  const desiredX = Math.max(0, Math.min(maxCamX, targetX - viewW * 0.5));
  const desiredY = Math.max(0, Math.min(maxCamY, targetY - viewH * 0.5));
  if (snap) {
    cam.x = desiredX;
    cam.y = desiredY;
  } else {
    const alpha = 1 - Math.exp(-Math.min(0.05, dt) * 7.5);
    cam.x += (desiredX - cam.x) * alpha;
    cam.y += (desiredY - cam.y) * alpha;
  }
}
